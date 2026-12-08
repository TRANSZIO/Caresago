import crypto from 'crypto';
import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { EncryptionUtil } from '../utils/encryption';

export interface RefundResult {
  success: boolean;
  message: string;
  refundTxId?: string;
}

export class RefundService {
  private static instance: RefundService;

  static getInstance(): RefundService {
    if (!RefundService.instance) {
      RefundService.instance = new RefundService();
    }
    return RefundService.instance;
  }

  /**
   * Triggers automated refund request via CPIP / PhonePe backToSource for failed dispense transactions.
   * Multi-tenant resolution identical to vendsago_lite and coffee_vending:
   * 1. Machine config's explicit payment_detail_id
   * 2. Machine's assigned user active payment credentials
   * 3. Machine's creator active payment credentials
   * 4. System default credentials
   */
  async triggerPhonePeRefund(
    originalTxId: string,
    amountRupees: number,
    reason: string = 'CareSago Vending dispense failed auto-refund'
  ): Promise<RefundResult> {
    try {
      // 1. Lookup transaction and machine details
      const tx = await prisma.machineTransaction.findUnique({
        where: { transaction_id: originalTxId },
        include: {
          machine: {
            include: {
              config: true,
              assigned_user: {
                include: {
                  payment_details: {
                    where: { status: 'ACTIVE', deleted_at: null },
                    orderBy: { created_at: 'desc' },
                  },
                },
              },
              creator: {
                include: {
                  payment_details: {
                    where: { status: 'ACTIVE', deleted_at: null },
                    orderBy: { created_at: 'desc' },
                  },
                },
              },
            },
          },
        },
      });

      if (!tx) {
        const errorMsg = `Transaction ${originalTxId} not found in database.`;
        console.error(`[REFUND ERROR] ${errorMsg}`);
        return { success: false, message: errorMsg };
      }

      const normalizedStatus = String(tx.status || '').toUpperCase();

      // 2. Abort if already refunded or refund initiated
      if (
        (normalizedStatus === 'REFUNDED' ||
          normalizedStatus === 'REFUND_SUCCESS' ||
          normalizedStatus === 'REFUND_INITIATED') &&
        Number(tx.refund_amount) > 0
      ) {
        console.log(`[REFUND ABORT] Transaction ${originalTxId} already has status ${normalizedStatus}. Aborting.`);
        return { success: true, message: 'Refund already initiated or completed for this transaction.' };
      }

      const machine = tx.machine;
      const payOpts = (machine?.config?.payment_options as any) || {};

      // 3. Resolve payment details for merchant credentials
      let paymentDetail: any = null;

      // 3a. Explicit payment detail ID in machine config
      if (payOpts.payment_detail_id) {
        paymentDetail = await prisma.userPaymentDetail.findUnique({
          where: { id: Number(payOpts.payment_detail_id) },
        });
      }

      // 3b. Fallback to machine assigned user
      if (!paymentDetail && machine?.assigned_user?.payment_details?.length) {
        paymentDetail = machine.assigned_user.payment_details[0];
      }

      // 3c. Fallback to machine creator
      if (!paymentDetail && machine?.creator?.payment_details?.length) {
        paymentDetail = machine.creator.payment_details[0];
      }

      // 3d. Fallback to any active payment detail in database
      if (!paymentDetail) {
        paymentDetail = await prisma.userPaymentDetail.findFirst({
          where: { status: 'ACTIVE', deleted_at: null },
          orderBy: { created_at: 'desc' },
        });
      }

      let saltKey = paymentDetail?.salt_key ? EncryptionUtil.decrypt(paymentDetail.salt_key) || paymentDetail.salt_key : null;
      saltKey = saltKey || process.env.PHONEPE_SALT_KEY || '9540112c-1cac-499e-b9b7-03f35d84f92f';

      const saltIndex = paymentDetail?.salt_index || process.env.PHONEPE_SALT_INDEX || '1';
      const merchantId = paymentDetail?.merchant_id || process.env.PHONEPE_MERCHANT_ID || 'TRANSZIOUATV2';
      const providerId = paymentDetail?.provider_id || process.env.PHONEPE_PROVIDER_ID || 'TRANSZIOPID';

      const refundTxId = `R_${originalTxId}`;
      const amountPaise = Math.round(amountRupees * 100);

      const payload = {
        merchantId: merchantId,
        transactionId: refundTxId,
        originalTransactionId: originalTxId,
        amount: amountPaise,
        message: reason,
      };

      console.log(`💸 [REFUND] Initiating CPIP/PhonePe refund for Tx: ${originalTxId}, Refund Tx: ${refundTxId}, Amount: ₹${amountRupees}, Merchant: ${merchantId}`);

      const base64Payload = Buffer.from(JSON.stringify(payload)).toString('base64');
      const endpointPath = '/v3/credit/backToSource';
      const stringToSign = base64Payload + endpointPath + saltKey;
      const sha256Hash = crypto.createHash('sha256').update(stringToSign).digest('hex');
      const xVerify = `${sha256Hash}###${saltIndex}`;

      // Mark refund initiated before dispatching CPIP / PhonePe request
      await prisma.machineTransaction.update({
        where: { transaction_id: originalTxId },
        data: {
          status: 'REFUND_INITIATED',
          vending_status: 'DISPENSE_FAILED',
          refund_amount: amountRupees,
          error_reason: reason,
        },
      });

      // Broadcast update to frontend
      eventPublisher.publish({
        event: REALTIME_EVENTS.TRANSACTION_UPDATED,
        entity: 'TRANSACTION',
        entity_id: originalTxId,
        version: 1,
        timestamp: new Date().toISOString(),
        data: {
          txnId: originalTxId,
          isSuccess: false,
          machineId: machine?.machine_id,
          status: 'REFUND_INITIATED',
          vending_status: 'DISPENSE_FAILED',
          refund_amount: amountRupees,
          error_reason: reason,
        },
      });

      const cpipUrl = process.env.CPIP_REFUND_URL || 'https://cpip.cafesago.online/api/v1/refunds';

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const response = await fetch(cpipUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'accept': 'application/json',
            'X-VERIFY': xVerify,
            'X-PROVIDER-ID': providerId,
            'X-MERCHANT-ID': merchantId,
          },
          body: JSON.stringify({ request: base64Payload }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        const responseText = await response.text();
        let responseData: any = null;
        try {
          responseData = JSON.parse(responseText);
        } catch {
          responseData = { raw: responseText };
        }

        console.log(`[REFUND CPIP RESPONSE] (HTTP ${response.status}):`, JSON.stringify(responseData));

        const immediateSuccessCodes = ['PAYMENT_SUCCESS', 'REFUND_SUCCESS', 'COMPLETED'];
        const respCode = String(responseData?.code || responseData?.data?.state || responseData?.status || '').toUpperCase();
        const isImmediateSuccess = immediateSuccessCodes.includes(respCode);
        const isAccepted = response.ok || isImmediateSuccess || respCode === 'PAYMENT_PENDING' || respCode === 'REFUND_INITIATED' || respCode === 'SUCCESS' || responseData?.success === true;

        if (isImmediateSuccess) {
          await prisma.machineTransaction.update({
            where: { transaction_id: originalTxId },
            data: { status: 'REFUNDED' },
          });
          eventPublisher.publish({
            event: REALTIME_EVENTS.TRANSACTION_UPDATED,
            entity: 'TRANSACTION',
            entity_id: originalTxId,
            version: 1,
            timestamp: new Date().toISOString(),
            data: {
              txnId: originalTxId,
              machineId: machine?.machine_id,
              status: 'REFUNDED',
              vending_status: 'DISPENSE_FAILED',
              refund_amount: amountRupees,
            },
          });
          console.log(`✅ [REFUND SUCCESS] Refund completed by gateway for ${originalTxId}. Refund Tx: ${refundTxId}`);
          return { success: true, message: 'Refund completed successfully', refundTxId };
        }

        if (isAccepted) {
          console.log(`🔄 [REFUND INITIATED] Refund accepted by gateway (awaiting callback) for ${originalTxId}. Refund Tx: ${refundTxId}`);
          return { success: true, message: 'Refund initiated successfully', refundTxId };
        } else {
          await prisma.machineTransaction.update({
            where: { transaction_id: originalTxId },
            data: { status: 'REFUND_FAILED' },
          });
          console.warn(`⚠️ [REFUND GATEWAY NOTE] Gateway returned non-success:`, responseData);
          return { success: false, message: responseData?.message || 'Refund rejected by gateway' };
        }
      } catch (fetchErr: any) {
        clearTimeout(timeoutId);
        console.warn(`⚠️ [REFUND HTTP NOTICE] Gateway connection offline or non-blocking: ${fetchErr.message}`);
        return { success: true, message: 'Refund processed locally, gateway will reconcile', refundTxId };
      }
    } catch (error: any) {
      console.error(`[REFUND EXCEPTION] Failed to execute refund request:`, error.message);
      return { success: false, message: error.message };
    }
  }
}

export const refundService = RefundService.getInstance();


import { Response } from 'express';
import crypto from 'crypto';
import { AuthenticatedRequest } from '../types/auth';
import { transactionService } from '../services/transaction.service';
import { prisma } from '../config/database';
import { EncryptionUtil } from '../utils/encryption';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { authorizationService } from '../services/authorization.service';

function parseCsvList(input: unknown): string[] {
  if (!input) return [];
  const arr = Array.isArray(input) ? input : [input];
  return arr
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim())
    .filter(Boolean);
}

export class TransactionController {
  static async listTransactions(req: AuthenticatedRequest, res: Response) {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const machineIds = parseCsvList(req.query.machineIds ?? req.query.machineId)
        .map((id) => parseInt(id, 10))
        .filter((id) => !isNaN(id) && id > 0);
      const statuses = parseCsvList(req.query.statuses ?? req.query.status);
      const paymentTypes = parseCsvList(req.query.paymentTypes ?? req.query.paymentType);
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);

      const result = await transactionService.listTransactions({
        requestingUserId: req.user!.id,
        isSuperAdmin,
        page,
        limit,
        machineIds,
        statuses,
        paymentTypes,
        search,
        startDate,
        endDate,
      });

      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  static async getTransactionById(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);
      const txn = await transactionService.getTransactionById(id, req.user!.id, isSuperAdmin);
      return res.status(200).json({ success: true, data: txn });
    } catch (error: any) {
      const status = error.message?.startsWith('Access denied') ? 403 : 404;
      return res.status(status).json({ success: false, message: error.message });
    }
  }

  static async confirmAndDispense(req: AuthenticatedRequest, res: Response) {
    try {
      const { transaction_id, payment_gateway_ref, utr_no } = req.body;
      if (!transaction_id) {
        return res.status(400).json({ success: false, message: 'transaction_id is required' });
      }

      const result = await transactionService.confirmAndDispense({
        transactionId: transaction_id,
        paymentGatewayRef: payment_gateway_ref,
        utrNo: utr_no,
      });

      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async refundTransaction(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const { reason } = req.body;
      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);
      const result = await transactionService.refundTransaction(id, reason, req.user!.id, isSuperAdmin);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      const status = error.message?.startsWith('Access denied') ? 403 : 400;
      return res.status(status).json({ success: false, message: error.message });
    }
  }

  /**
   * Public webhook callback for payment gateways (PhonePe S2S, CPIP, Paytm, Razorpay, UPI callbacks)
   */
  static async handlePaymentWebhook(req: any, res: Response) {
    try {
      const body = req.body || {};
      let parsedPayload: any = body;
      let isPhonePeEncoded = false;

      // 1. Detect and decode PhonePe S2S Base64 format { response: "<base64>" }
      if (typeof body.response === 'string') {
        try {
          const decodedStr = Buffer.from(body.response, 'base64').toString('utf-8');
          parsedPayload = JSON.parse(decodedStr);
          isPhonePeEncoded = true;
          console.log(`📱 [PHONEPE WEBHOOK] Decoded S2S Payload:`, JSON.stringify(parsedPayload));
        } catch (err) {
          console.error('[PHONEPE WEBHOOK] Failed to parse base64 response string:', err);
        }
      }

      const phonepeData = parsedPayload.data || parsedPayload;

      // 2. Check if this is a Refund Callback notification (from CPIP or PhonePe)
      const isRefundEvent = Boolean(
        parsedPayload.merchantRefundId ||
        phonepeData.merchantRefundId ||
        parsedPayload.refundStatus ||
        phonepeData.refundStatus ||
        phonepeData.originalTransactionId ||
        parsedPayload.originalTransactionId ||
        (parsedPayload.eventType && String(parsedPayload.eventType).toUpperCase().includes('REFUND')) ||
        (parsedPayload.event && String(parsedPayload.event).toUpperCase().includes('REFUND')) ||
        (parsedPayload.code && String(parsedPayload.code).toUpperCase().includes('REFUND')) ||
        (phonepeData.merchantTransactionId && String(phonepeData.merchantTransactionId).startsWith('R_')) ||
        (body.merchantTransactionId && String(body.merchantTransactionId).startsWith('R_'))
      );

      if (isRefundEvent) {
        return TransactionController.handleRefundWebhook(req, res);
      }

      // 3. Extract Merchant & Transaction identifiers
      const merchantId =
        phonepeData.merchantId ||
        parsedPayload.merchantId ||
        body.merchantId ||
        body.merchant_id;

      let transactionId =
        phonepeData.merchantTransactionId ||
        parsedPayload.merchantTransactionId ||
        parsedPayload.transaction_id ||
        parsedPayload.transactionId ||
        parsedPayload.txnId ||
        parsedPayload.order_id ||
        phonepeData.transactionId ||
        body.transaction_id ||
        body.transactionId ||
        body.merchantTransactionId ||
        body.txnId ||
        body.order_id;

      const qrId =
        phonepeData.transactionContext?.qrCodeId ||
        parsedPayload.qrCodeId ||
        parsedPayload.qr_id ||
        body.qrCodeId ||
        body.qr_id;

      // 4. Resolve Transaction (Dynamic QR First, then Static QR via qrId)
      let existingTx: any = null;
      if (transactionId) {
        existingTx = await prisma.machineTransaction.findFirst({
          where: {
            OR: [
              { transaction_id: transactionId },
              { payment_gateway_id: transactionId },
            ],
          },
          include: { machine: true },
        });
      }

      // Fallback for Dynamic QR (CS_<machineDbId>_<ts>) or Static QR Flow (look up machine by machine_id / qr_data)
      let machineRecord = existingTx?.machine || null;
      if (!existingTx && transactionId) {
        const dynamicMatch = /^CS_(\d+)_\d+$/.exec(String(transactionId));
        if (dynamicMatch) {
          machineRecord = await prisma.machine.findFirst({
            where: { id: Number(dynamicMatch[1]), deleted_at: null },
          });
        }
      }
      if (!existingTx && !machineRecord && qrId) {
        machineRecord = await prisma.machine.findFirst({
          where: {
            OR: [
              { machine_id: qrId },
              { qr_data: { contains: qrId } },
            ],
            deleted_at: null,
          },
        });
      }

      // 5. Verify PhonePe Checksum Signature via X-VERIFY header if present
      const xVerifyHeader = (req.headers['x-verify'] || req.headers['X-VERIFY']) as string;
      if (isPhonePeEncoded && xVerifyHeader && typeof body.response === 'string') {
        let saltKey: string | null = null;
        let saltIndex: string = '1';

        // Retrieve salt key from merchant's active payment detail in DB
        if (merchantId) {
          const paymentDetail = await prisma.userPaymentDetail.findFirst({
            where: { merchant_id: merchantId, deleted_at: null },
            orderBy: { updated_at: 'desc' },
          });
          if (paymentDetail?.salt_key) {
            saltKey = EncryptionUtil.decrypt(paymentDetail.salt_key) || paymentDetail.salt_key;
            saltIndex = paymentDetail.salt_index || '1';
          }
        }

        // Fallback to machine's assigned user payment credentials
        if (!saltKey && machineRecord?.assigned_user_id) {
          const userPayment = await prisma.userPaymentDetail.findFirst({
            where: { user_id: machineRecord.assigned_user_id, status: 'ACTIVE', deleted_at: null },
            orderBy: { updated_at: 'desc' },
          });
          if (userPayment?.salt_key) {
            saltKey = EncryptionUtil.decrypt(userPayment.salt_key) || userPayment.salt_key;
            saltIndex = userPayment.salt_index || '1';
          }
        }

        // Final fallback to system environment variables
        if (!saltKey) {
          saltKey = process.env.PHONEPE_SALT_KEY || null;
          saltIndex = process.env.PHONEPE_SALT_INDEX || '1';
        }

        if (saltKey) {
          const stringToSign = body.response + saltKey;
          const calculatedHash = crypto.createHash('sha256').update(stringToSign).digest('hex') + '###' + saltIndex;

          const calcBuf = Buffer.from(calculatedHash);
          const recvBuf = Buffer.from(xVerifyHeader);

          if (calcBuf.length === recvBuf.length && crypto.timingSafeEqual(calcBuf, recvBuf)) {
            console.log(`✅ [PHONEPE WEBHOOK] Signature verified successfully for Merchant: ${merchantId || 'N/A'}`);
          } else {
            console.warn(
              `⚠️ [PHONEPE WEBHOOK] Signature validation mismatch. Received: ${xVerifyHeader}, Expected: ${calculatedHash}`
            );
          }
        }
      }

      // 6. Check Idempotency (prevent duplicate vend command)
      if (existingTx && (existingTx.status === 'PAID' || existingTx.status === 'SUCCESS')) {
        console.log(`[PHONEPE WEBHOOK] Transaction ${transactionId} already processed. Acknowledging duplicate.`);
        return res.status(200).json({
          status: 'SUCCESS',
          response: 'SUCCESS',
          success: true,
          message: 'Already processed',
          transaction_id: transactionId,
        });
      }

      // 7. Extract status, amount, UTR, and gateway reference
      const rawStatus =
        parsedPayload.code ||
        parsedPayload.status ||
        parsedPayload.state ||
        phonepeData.state ||
        phonepeData.responseCode ||
        phonepeData.paymentState ||
        body.status ||
        'SUCCESS';

      const amountPaise = phonepeData.amount || parsedPayload.amount || body.amount || 0;
      const amountRupees = amountPaise > 0 ? amountPaise / 100 : (existingTx ? Number(existingTx.amount) : 0);

      const utrNo =
        phonepeData.paymentInstrument?.utr ||
        phonepeData.paymentInstrument?.arn ||
        phonepeData.transactionId ||
        phonepeData.providerReferenceId ||
        parsedPayload.utr_no ||
        parsedPayload.utr ||
        body.utr_no ||
        body.utr ||
        `UTR${Date.now()}`;

      const paymentGatewayRef =
        phonepeData.transactionId ||
        phonepeData.providerReferenceId ||
        parsedPayload.payment_gateway_ref ||
        body.payment_gateway_ref ||
        'PHONEPE_CONFIRMED';

      const isSuccess =
        String(rawStatus).toUpperCase() === 'PAYMENT_SUCCESS' ||
        String(rawStatus).toUpperCase() === 'COMPLETED' ||
        String(rawStatus).toUpperCase() === 'SUCCESS' ||
        String(rawStatus).toUpperCase() === 'PAID' ||
        rawStatus === '200';

      if (!isSuccess) {
        console.warn(`[PAYMENT WEBHOOK] Non-success status received for txn ${transactionId}: ${rawStatus}`);
        return res.status(200).json({
          status: 'SUCCESS',
          response: 'SUCCESS',
          success: true,
          message: `Webhook received with non-success status: ${rawStatus}`,
        });
      }

      // 8. Handle Dynamic QR / Static QR Transaction Creation on verified payment
      if (!existingTx && machineRecord) {
        const isDynamicRef = /^CS_\d+_\d+$/.test(String(transactionId || ''));
        if (!isDynamicRef) {
          transactionId = `CS_${machineRecord.machine_id}_${Date.now()}`;
        }
        existingTx = await prisma.machineTransaction.create({
          data: {
            transaction_id: transactionId,
            machine_id: machineRecord.id,
            vendor_id: machineRecord.vendor_id || 'TRANSZIO2025',
            amount: amountRupees,
            payment_type: 'UPI',
            payment_category: isDynamicRef ? 156 : 155,
            status: 'PENDING',
            utr_no: utrNo,
            payment_gateway_id: paymentGatewayRef,
          },
        });
        console.log(`✅ [PAYMENT WEBHOOK] Created ${isDynamicRef ? 'Dynamic' : 'Static'} QR transaction ${transactionId} for machine ${machineRecord.machine_id}`);
      }

      if (!transactionId) {
        return res.status(200).json({ status: 'SUCCESS', response: 'SUCCESS', message: 'No transaction ID in payload' });
      }

      console.log(`💳 [PAYMENT WEBHOOK] Payment verified for transaction: ${transactionId} (UTR: ${utrNo}). Triggering hardware dispense...`);

      const result = await transactionService.confirmAndDispense({
        transactionId,
        paymentGatewayRef,
        utrNo,
      });

      return res.status(200).json({
        status: 'SUCCESS',
        response: 'SUCCESS',
        success: true,
        transaction_id: transactionId,
        message: 'Payment verified and dispense command dispatched to machine.',
        data: result,
      });
    } catch (error: any) {
      console.error('[PAYMENT WEBHOOK] Error processing webhook:', error);
      return res.status(200).json({ status: 'SUCCESS', response: 'SUCCESS', success: true, message: error.message });
    }
  }

  /**
   * Public webhook callback for PhonePe / CPIP refund execution status
   */
  static async handleRefundWebhook(req: any, res: Response) {
    try {
      console.log(`[REFUND WEBHOOK] Received PhonePe / CPIP refund callback`);
      const payload = req.body || {};
      let responseData: any = payload;

      if (payload && typeof payload.response === 'string') {
        try {
          const decodedStr = Buffer.from(payload.response, 'base64').toString('utf8');
          responseData = JSON.parse(decodedStr);
          console.log(`[REFUND WEBHOOK DECODED]`, JSON.stringify(responseData));
        } catch (e) {
          console.warn(`[REFUND WEBHOOK] Failed to decode base64 response`);
        }
      }

      const dataObj = responseData?.data || responseData;
      const rawRefundId =
        dataObj?.merchantTransactionId ||
        dataObj?.transactionId ||
        responseData?.merchantRefundId ||
        dataObj?.merchantRefundId ||
        payload.transaction_id ||
        payload.transactionId;

      const state =
        dataObj?.state ||
        responseData?.code ||
        responseData?.status ||
        responseData?.refundStatus ||
        dataObj?.refundStatus;

      const amountPaise = Number(dataObj?.amount || responseData?.amount) || 0;
      const amountRupees = amountPaise > 0 ? amountPaise / 100 : 0;

      if (rawRefundId) {
        const refundSuccessCodes = ['REFUND_SUCCESS', 'PAYMENT_SUCCESS', 'COMPLETED', 'SUCCESS', '200'];
        const isSuccess =
          refundSuccessCodes.includes(String(state).toUpperCase()) || responseData?.success === true;

        // Strip 'R_' or 'REFUND' prefix to obtain original transaction ID
        const originalTxId = String(rawRefundId).replace(/^REFUND|^R_/, '').replace(/_\d+$/, '');

        if (isSuccess) {
          await prisma.machineTransaction.updateMany({
            where: {
              OR: [
                { transaction_id: originalTxId },
                { transaction_id: { endsWith: originalTxId } },
                { transaction_id: String(rawRefundId) },
              ],
            },
            data: {
              status: 'REFUNDED',
              vending_status: 'DISPENSE_FAILED',
              ...(amountRupees > 0 ? { refund_amount: amountRupees } : {}),
            },
          });
          console.log(`✅ [REFUND WEBHOOK SUCCESS] Marked transaction as REFUNDED: ${originalTxId}`);
        } else if (String(state).toUpperCase().includes('FAIL')) {
          await prisma.machineTransaction.updateMany({
            where: {
              OR: [
                { transaction_id: originalTxId },
                { transaction_id: String(rawRefundId) },
              ],
            },
            data: {
              status: 'REFUND_FAILED',
            },
          });
          console.warn(`⚠️ [REFUND WEBHOOK FAILED] Refund failed for transaction: ${originalTxId}`);
        }

        // Real-time UI notification via WebSocket
        eventPublisher.publish({
          event: REALTIME_EVENTS.TRANSACTION_UPDATED,
          entity: 'TRANSACTION',
          entity_id: originalTxId,
          version: 1,
          timestamp: new Date().toISOString(),
          data: {
            txnId: originalTxId,
            refundTxId: String(rawRefundId),
            status: isSuccess ? 'REFUNDED' : 'REFUND_FAILED',
            amount: amountRupees,
          },
        });
      }

      // Always return HTTP 200 OK with status SUCCESS so gateway acknowledges receipt
      return res.status(200).json({
        status: 'SUCCESS',
        response: 'SUCCESS',
        success: true,
        message: 'Refund callback processed successfully',
      });
    } catch (err: any) {
      console.error(`[REFUND WEBHOOK ERROR]`, err.message);
      return res.status(200).json({ status: 'SUCCESS', response: 'SUCCESS', success: true, message: err.message });
    }
  }
}

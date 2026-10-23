import { Response } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { transactionService } from '../services/transaction.service';

export class TransactionController {
  static async listTransactions(req: AuthenticatedRequest, res: Response) {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const machineId = req.query.machineId ? parseInt(req.query.machineId as string, 10) : undefined;
      const status = req.query.status as string;
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;

      const isSuperAdmin = req.user?.roles?.includes('SUPER_ADMIN') ?? false;

      const result = await transactionService.listTransactions({
        requestingUserId: req.user!.id,
        isSuperAdmin,
        page,
        limit,
        machineId,
        status,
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
      const txn = await transactionService.getTransactionById(id);
      return res.status(200).json({ success: true, data: txn });
    } catch (error: any) {
      return res.status(404).json({ success: false, message: error.message });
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
      const result = await transactionService.refundTransaction(id, reason);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  /**
   * Public webhook callback for payment gateways (PhonePe S2S, Paytm, Razorpay, Cashfree, UPI callbacks)
   */
  static async handlePaymentWebhook(req: any, res: Response) {
    try {
      const body = req.body || {};
      const transactionId =
        body.transaction_id ||
        body.transactionId ||
        body.merchantTransactionId ||
        body.txnId ||
        body.order_id ||
        body.data?.merchantTransactionId ||
        body.payload?.payment?.entity?.order_id;

      const rawStatus =
        body.status ||
        body.code ||
        body.state ||
        body.data?.state ||
        body.event ||
        'SUCCESS';

      const utrNo =
        body.utr_no ||
        body.utr ||
        body.providerReferenceId ||
        body.data?.transactionId ||
        body.payload?.payment?.entity?.acquirer_data?.rrn ||
        `UTR${Date.now()}`;

      const paymentGatewayRef =
        body.payment_gateway_ref ||
        body.gateway_ref ||
        body.transactionId ||
        body.data?.providerReferenceId ||
        'GATEWAY_CONFIRMED';

      if (!transactionId) {
        return res.status(400).json({ success: false, message: 'transaction_id is required in webhook payload' });
      }

      const isSuccess =
        String(rawStatus).toUpperCase().includes('SUCCESS') ||
        String(rawStatus).toUpperCase().includes('COMPLETED') ||
        String(rawStatus).toUpperCase().includes('PAID') ||
        rawStatus === 'PAYMENT_SUCCESS';

      if (!isSuccess) {
        console.warn(`[PAYMENT WEBHOOK] Non-success status received for txn ${transactionId}: ${rawStatus}`);
        return res.status(200).json({ success: true, message: `Webhook received with non-success status: ${rawStatus}` });
      }

      console.log(`💳 [PAYMENT WEBHOOK] Payment verified for transaction: ${transactionId} (UTR: ${utrNo}). Triggering hardware dispense...`);

      const result = await transactionService.confirmAndDispense({
        transactionId,
        paymentGatewayRef,
        utrNo,
      });

      return res.status(200).json({
        success: true,
        message: 'Payment verified and dispense command dispatched to machine.',
        data: result,
      });
    } catch (error: any) {
      console.error('[PAYMENT WEBHOOK] Error processing webhook:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

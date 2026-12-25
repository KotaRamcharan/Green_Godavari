import Bull from 'bull';
import { logger } from '../lib/logger';

type QueueLike = {
  add: (data: any, opts?: any) => Promise<any>;
};

const noopQueue: QueueLike = {
  add: async () => null,
};

const queuesEnabled = process.env.ENABLE_QUEUES === 'true' && Boolean(process.env.REDIS_URL?.trim());

let payslipQueue: QueueLike = noopQueue;
let reportEmailQueue: QueueLike = noopQueue;
let invoicePdfQueue: QueueLike = noopQueue;
let fcmQueue: QueueLike = noopQueue;

if (queuesEnabled) {
  const redisUrl = process.env.REDIS_URL!.trim();
  const redisOpts = redisUrl.startsWith('rediss://') ? { redis: { tls: {} } } : undefined;

  const _payslip = new Bull('payslip-generation', redisUrl, redisOpts);
  const _report = new Bull('report-email', redisUrl, redisOpts);
  const _invoice = new Bull('invoice-pdf', redisUrl, redisOpts);
  const _fcm = new Bull('push-notification', redisUrl, redisOpts);

  _payslip.process(async (job) => {
    const { staffId, month, year } = job.data;
    logger.info(`Generating payslip for ${staffId} (${month}/${year})`);
    const { generatePayslipPdf } = await import('./processors/payslip');
    return generatePayslipPdf(staffId, month, year);
  });

  _report.process(async (job) => {
    const { type, businessId, recipients, format } = job.data;
    logger.info(`Sending ${type} report to ${recipients.length} recipients`);
    const { sendReport } = await import('./processors/reports');
    return sendReport(type, businessId, recipients, format);
  });

  _invoice.process(async (job) => {
    const { invoiceId } = job.data;
    logger.info(`Generating invoice PDF: ${invoiceId}`);
    const { generateInvoicePdf } = await import('./processors/invoice');
    return generateInvoicePdf(invoiceId);
  });

  _fcm.process(async (job) => {
    const { userId, title, body, data } = job.data;
    logger.info(`Sending FCM to user: ${userId}`);
    const { sendPushNotification } = await import('./processors/fcm');
    return sendPushNotification(userId, title, body, data);
  });

  [_payslip, _report, _invoice, _fcm].forEach((q) => {
    q.on('failed', (job, err) => logger.error(`Queue ${q.name} job #${job.id} failed: ${err.message}`));
    q.on('completed', (job) => logger.debug(`Queue ${q.name} job #${job.id} completed`));
  });

  payslipQueue = _payslip;
  reportEmailQueue = _report;
  invoicePdfQueue = _invoice;
  fcmQueue = _fcm;
  logger.info('Bull background queues enabled');
} else {
  // Keeps Upstash free-tier Redis quota safe from idle Bull polling connections
  logger.info('Bull background queues disabled (set ENABLE_QUEUES=true to activate)');
}

export { payslipQueue, reportEmailQueue, invoicePdfQueue, fcmQueue };

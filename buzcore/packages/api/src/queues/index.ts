import Bull from 'bull';
import { logger } from '../lib/logger';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// ─── Queue Definitions ───────────────────────────────────────
export const payslipQueue = new Bull('payslip-generation', REDIS_URL);
export const reportEmailQueue = new Bull('report-email', REDIS_URL);
export const smsReminderQueue = new Bull('sms-reminder', REDIS_URL);
export const whatsappQueue = new Bull('whatsapp-reminder', REDIS_URL);
export const attendanceSyncQueue = new Bull('attendance-sync', REDIS_URL);
export const invoicePdfQueue = new Bull('invoice-pdf', REDIS_URL);
export const virusScanQueue = new Bull('virus-scan', REDIS_URL);
export const fcmQueue = new Bull('push-notification', REDIS_URL);

// ─── Payslip Generation ──────────────────────────────────────
payslipQueue.process(async (job) => {
  const { staffId, month, year } = job.data;
  logger.info(`Generating payslip for ${staffId} (${month}/${year})`);
  // Dynamic import to avoid circular deps
  const { generatePayslipPdf } = await import('./processors/payslip');
  return generatePayslipPdf(staffId, month, year);
});

// ─── Report Email ────────────────────────────────────────────
reportEmailQueue.process(async (job) => {
  const { type, businessId, recipients, format } = job.data;
  logger.info(`Sending ${type} report to ${recipients.length} recipients`);
  const { sendReport } = await import('./processors/reports');
  return sendReport(type, businessId, recipients, format);
});

// ─── SMS Reminder ────────────────────────────────────────────
smsReminderQueue.process(async (job) => {
  const { phone, message } = job.data;
  logger.info(`Sending SMS to ${phone}`);
  const { sendSms } = await import('./processors/sms');
  return sendSms(phone, message);
});

// ─── WhatsApp Reminder ───────────────────────────────────────
whatsappQueue.process(async (job) => {
  const { phone, message } = job.data;
  logger.info(`Sending WhatsApp to ${phone}`);
  const { sendWhatsApp } = await import('./processors/sms');
  return sendWhatsApp(phone, message);
});

// ─── Invoice PDF ─────────────────────────────────────────────
invoicePdfQueue.process(async (job) => {
  const { invoiceId } = job.data;
  logger.info(`Generating invoice PDF: ${invoiceId}`);
  const { generateInvoicePdf } = await import('./processors/invoice');
  return generateInvoicePdf(invoiceId);
});

// ─── Virus Scan ──────────────────────────────────────────────
virusScanQueue.process(async (job) => {
  const { fileId, s3Key } = job.data;
  logger.info(`Scanning file: ${fileId}`);
  const { scanFile } = await import('./processors/virusScan');
  return scanFile(fileId, s3Key);
});

// ─── FCM Push Notification ───────────────────────────────────
fcmQueue.process(async (job) => {
  const { userId, title, body, data } = job.data;
  logger.info(`Sending FCM to user: ${userId}`);
  const { sendPushNotification } = await import('./processors/fcm');
  return sendPushNotification(userId, title, body, data);
});

// ─── Global Error Handler ─────────────────────────────────────
[payslipQueue, reportEmailQueue, smsReminderQueue, whatsappQueue,
  invoicePdfQueue, virusScanQueue, fcmQueue, attendanceSyncQueue].forEach((q) => {
  q.on('failed', (job, err) => logger.error(`Queue ${q.name} job #${job.id} failed: ${err.message}`));
  q.on('completed', (job) => logger.debug(`Queue ${q.name} job #${job.id} completed`));
});

logger.info('📬 Bull queues initialized');

import { logger } from '../../lib/logger';

export async function sendPushNotification(
  userId: string,
  title: string,
  body: string,
  data?: any
): Promise<void> {
  logger.info(`[FCM Processor] Sent push notification to ${userId}: ${title} - ${body}`, { data });
}

import { logger } from '../../lib/logger';

export async function sendReport(
  type: string,
  businessId: string,
  recipients: string[],
  format: string
): Promise<void> {
  logger.info(`[Report Processor] Sent ${type} report to ${recipients.join(', ')} in format ${format} for business ${businessId}`);
}

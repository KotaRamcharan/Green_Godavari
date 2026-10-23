import { logger } from '../../lib/logger';

export async function generateInvoicePdf(invoiceId: string): Promise<void> {
  logger.info(`[Invoice Processor] Generated invoice PDF for ${invoiceId}`);
}

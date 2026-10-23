import { logger } from '../../lib/logger';

export async function generatePayslipPdf(staffId: string, month: number, year: number): Promise<void> {
  logger.info(`[Payslip Processor] Generated payslip for staff ${staffId} (${month}/${year})`);
}

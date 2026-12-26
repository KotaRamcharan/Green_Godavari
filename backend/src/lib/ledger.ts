/**
 * Recomputes running balance across every ledger entry for a customer in
 * chronological order and persists the updated final balance on Customer.
 */
export async function recomputeCustomerBalances(tx: any, customerId: string): Promise<number> {
  const entries = await tx.ledgerEntry.findMany({
    where: { customerId },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, type: true, amount: true },
  });
  let running = 0;
  for (const e of entries) {
    running = Math.round((running + (e.type === 'CREDIT' ? e.amount : -e.amount)) * 100) / 100;
    await tx.ledgerEntry.update({
      where: { id: e.id },
      data: { balance: running },
    });
  }
  await tx.customer.update({
    where: { id: customerId },
    data: { balance: running },
  });
  return running;
}

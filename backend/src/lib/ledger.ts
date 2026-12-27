/**
 * Recomputes running balance across every ledger entry for a customer in
 * chronological order, writing only entries whose stored balance changed
 * in small parallel batches, then persists the final balance on Customer.
 */
export async function recomputeCustomerBalances(tx: any, customerId: string): Promise<number> {
  const entries = await tx.ledgerEntry.findMany({
    where: { customerId },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, type: true, amount: true, balance: true },
  });

  let running = 0;
  const dirty: Array<{ id: string; balance: number }> = [];
  for (const e of entries) {
    running = Math.round((running + (e.type === 'CREDIT' ? e.amount : -e.amount)) * 100) / 100;
    if (Math.abs((e.balance ?? 0) - running) > 0.001) {
      dirty.push({ id: e.id, balance: running });
    }
  }

  const BATCH_SIZE = 20;
  for (let i = 0; i < dirty.length; i += BATCH_SIZE) {
    await Promise.all(
      dirty.slice(i, i + BATCH_SIZE).map((u) =>
        tx.ledgerEntry.update({ where: { id: u.id }, data: { balance: u.balance } }),
      ),
    );
  }

  await tx.customer.update({
    where: { id: customerId },
    data: { balance: running },
  });
  return running;
}

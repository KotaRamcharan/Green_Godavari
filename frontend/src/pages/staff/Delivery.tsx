import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ledgerApi } from '@/lib';

type Row = { name: string; pieces: number; rate: string; last?: number };
const rows = (d: any): any[] => (Array.isArray(d) ? d : d?.data ?? []);
const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;
// The server keeps items only as text, e.g. "Puri: 100 pcs (@ ₹5) · …"
const itemsOf = (d = '') => Array.from(d.matchAll(/([^·|:]+): (\d+) pcs(?: \(@ ₹([\d.]+)\))?/g), (m) => ({ name: m[1].trim(), pieces: Number(m[2]), rate: m[3] ?? '' }));
const today = () => new Date().toLocaleDateString('en-CA');

export default function Delivery() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [cust, setCust] = useState<any>(null);
  const [items, setItems] = useState<Row[]>([]);
  const [paid, setPaid] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const customers = useQuery({ queryKey: ['delivery', 'customers'], queryFn: () => ledgerApi.getCustomers().then((r) => rows(r.data)) });
  const entries = useQuery({ queryKey: ['delivery', 'entries'], queryFn: () => ledgerApi.list({ limit: 500 }).then((r) => rows(r.data)) });
  const bills = (entries.data ?? []).filter((e: any) => e.type === 'DEBIT').sort((a: any, b: any) => String(b.date).localeCompare(String(a.date)));
  const done = new Set(bills.filter((e: any) => String(e.date).startsWith(today())).map((e: any) => e.customer?.name));

  const open = (c: any) => {
    const last = bills.find((e: any) => e.customer?.name === c.name && itemsOf(e.description).length);
    setItems(last ? itemsOf(last.description).map((i) => ({ ...i, pieces: 0, last: i.pieces }))
      : ['Puri', 'Parota', 'Chapathi'].map((name) => ({ name, pieces: 0, rate: '' })));
    setCust(c); setPaid(''); setMsg('');
  };
  const set = (i: number, v: Partial<Row>) => setItems((all) => all.map((r, n) => (n === i ? { ...r, ...v } : r)));
  const sold = items.filter((r) => r.pieces > 0);
  const total = sold.reduce((s, r) => s + r.pieces * (Number(r.rate) || 0), 0);
  const money_in = Number(paid) || 0;
  const missing = sold.find((r) => !r.name.trim() || !(Number(r.rate) > 0));

  const save = async () => {
    setBusy(true); setMsg('');
    const base = { customerName: cust.name, category: cust.category, date: today() };
    let billSaved = false;
    try {
      if (total > 0) {
        const note = sold.map((r) => `${r.name}: ${r.pieces} pcs (@ ₹${r.rate})`).join(' · ');
        await ledgerApi.create({ ...base, type: 'DEBIT', amount: total, note, description: note,
          items: sold.map((r) => ({ name: r.name.trim(), pieces: r.pieces, rate: Number(r.rate), total: r.pieces * Number(r.rate) })),
          totalPieces: sold.reduce((s, r) => s + r.pieces, 0) });
        billSaved = true;
        setItems((all) => all.map((r) => ({ ...r, pieces: 0 })));
      }
      if (money_in > 0) {
        const note = `Payment received on ${base.date}`;
        await ledgerApi.create({ ...base, type: 'CREDIT', amount: money_in, note, description: note });
      }
      setCust(null); setSearch(''); setMsg(`Saved for ${cust.name}`);
    } catch {
      setMsg(billSaved ? 'Delivery saved, but the payment was not. Press Save again for the payment only.' : 'Not saved. Check your connection, then check this customer’s entries before retrying.');
    } finally {
      setBusy(false); qc.invalidateQueries({ queryKey: ['delivery'] }); qc.invalidateQueries({ queryKey: ['ledger'] });
    }
  };

  if (!cust) {
    const list = (customers.data ?? []).filter((c: any) => c.name.toLowerCase().includes(search.toLowerCase()))
      .sort((a: any, b: any) => Number(done.has(a.name)) - Number(done.has(b.name)));
    return (
      <div className="page-body gg-deliver">
        {msg && <motion.p className="gg-ok" initial={{ scale: 0.6 }} animate={{ scale: 1 }}>✓ {msg}</motion.p>}
        <h2>Who did you deliver to?</h2>
        <input className="input" placeholder="Search hotel or shop" value={search} onChange={(e) => setSearch(e.target.value)} />
        {customers.isLoading ? <p>Loading customers…</p> : customers.isError ? <button className="btn btn-outline" onClick={() => customers.refetch()}>Couldn’t load. Try again</button>
          : !list.length && <p>No customer found. Add them from Customers.</p>}
        {list.map((c: any, i: number) => (
          <motion.button key={c.id ?? c.name} className="gg-cust" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }} onClick={() => open(c)}>
            <b>{c.name}</b><span>{done.has(c.name) ? '✓ Delivered' : c.balance < 0 ? `Due ${money(-c.balance)}` : ''}</span>
          </motion.button>
        ))}
      </div>
    );
  }
  return (
    <div className="page-body gg-deliver">
      <button className="btn btn-outline" onClick={() => setCust(null)}>← Customers</button>
      <h2>{cust.name}</h2>
      {done.has(cust.name) && <p>Already delivered today. Saving adds another bill.</p>}
      {items.map((r, i) => (
        <div className="stat-card gg-item" key={i}>
          <input className="input" aria-label="Item name" placeholder="Item name" value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
          <input className="input" aria-label="Price per piece" placeholder="₹ each" inputMode="decimal" value={r.rate} onChange={(e) => set(i, { rate: e.target.value })} />
          <div className="gg-step">
            <button className="btn btn-outline" onClick={() => set(i, { pieces: Math.max(0, r.pieces - 10) })}>−10</button>
            <input className="input" aria-label="Pieces" inputMode="numeric" value={r.pieces || ''} placeholder="0" onChange={(e) => set(i, { pieces: parseInt(e.target.value, 10) || 0 })} />
            <button className="btn btn-outline" onClick={() => set(i, { pieces: r.pieces + 10 })}>+10</button>
            {!!r.last && <button className="btn btn-outline" onClick={() => set(i, { pieces: r.last! })}>Last: {r.last}</button>}
          </div>
        </div>
      ))}
      <button className="btn btn-outline" onClick={() => setItems([...items, { name: '', pieces: 0, rate: '' }])}>+ Another item</button>
      <label>Money collected</label>
      <div className="gg-step">
        <input className="input" inputMode="decimal" placeholder="0" value={paid} onChange={(e) => setPaid(e.target.value)} />
        {total > 0 && <button className="btn btn-outline" onClick={() => setPaid(String(total))}>Full {money(total)}</button>}
      </div>
      {msg && <p role="alert">{msg}</p>}
      {missing && <p role="alert">Add a name and price for every item you delivered.</p>}
      <button className="btn btn-primary gg-save" disabled={busy || !!missing || (!total && !money_in)} onClick={save}>
        {busy ? 'Saving…' : `Save · bill ${money(total)}, collected ${money(money_in)}`}
      </button>
    </div>
  );
}

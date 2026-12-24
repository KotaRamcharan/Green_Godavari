import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { dashboardApi } from '@/lib';

const fmt = (n = 0) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function OwnerDashboard() {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: () => dashboardApi.overview().then((r) => r.data),
    refetchInterval: 120_000,
  });
  if (isLoading) return <div className="page-body"><div className="skeleton" style={{ height: 180 }} /></div>;
  if (isError) return <div className="page-body">Couldn’t load the dashboard. <button className="btn btn-outline" onClick={() => refetch()}>Try again</button></div>;

  const inc = data?.finance?.monthRevenue ?? 0;
  const exp = data?.finance?.monthExpenses ?? 0;
  const rows: [string, string | number, string?][] = [
    ['Staff present today', `${data?.staff?.presentToday ?? 0} of ${data?.staff?.total ?? 0}`, '/owner/attendance'],
    ['Items low on stock', data?.inventory?.lowStockItems ?? 0, '/owner/inventory'],
    ['Invoices awaiting payment', data?.finance?.openInvoices ?? 0, '/owner/ledger'],
    ['Pending leave requests', data?.leaves?.pending ?? 0, '/owner/attendance'],
    ['Unread messages', data?.messages?.unread ?? 0],
  ];
  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
        <section className="river">
          Net profit this month
          <strong>{fmt(data?.finance?.netProfit)}</strong>
          <div className="flow"><i style={{ width: `${inc + exp ? (inc / (inc + exp)) * 100 : 50}%` }} /></div>
          Revenue {fmt(inc)}, expenses {fmt(exp)}
        </section>
        {rows.map(([label, value, to]) => (
          <button key={label} className="row" disabled={!to} onClick={() => to && navigate(to)}>
            <span>{label}</span><b>{value}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

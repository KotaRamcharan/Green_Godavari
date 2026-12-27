import { Capacitor } from '@capacitor/core';
import { ledgerApi } from './api';

export type Period = 'month' | 'last' | 'all';
const W = 1240;
const H = 1754;
const M = 70;
const GREEN = '#1E6B4F';

const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const due = (b: number) => (b > 0 ? `${money(b)} adv` : money(Math.abs(b)));
const day = (d: Date) => d.toLocaleDateString('en-CA');
const show = (s: string) =>
  new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

// Pages are drawn on canvas so that ₹ and Telugu text render accurately without broken PDF fonts
export async function downloadReport(customerId: string, period: Period) {
  const { data } = await ledgerApi.statement(customerId);
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - (period === 'last' ? 1 : 0), 1);
  const from = period === 'all' ? '0000' : day(first);
  const to = period === 'last' ? day(new Date(now.getFullYear(), now.getMonth(), 0)) : day(now);
  const delta = (e: any) => (e.type === 'CREDIT' ? e.amount : -e.amount);

  let balance = data.entity.balance - data.entries.reduce((s: number, e: any) => s + delta(e), 0);
  const rows: any[] = [];
  let opening = balance;

  for (const e of data.entries) {
    const d = String(e.date).slice(0, 10);
    balance += delta(e);
    if (d < from) opening = balance;
    else if (d <= to) rows.push({ ...e, running: balance });
  }

  const total = (t: string) => rows.filter((r) => r.type === t).reduce((s, r) => s + r.amount, 0);
  const closing = opening + rows.reduce((s, r) => s + delta(r), 0);

  const logo = new Image();
  logo.src = '/green_godavari_transparent.png';
  await logo.decode().catch(() => {});

  const pages: CanvasRenderingContext2D[] = [];
  let g!: CanvasRenderingContext2D;
  let y = 0;

  const text = (
    s: string,
    x: number,
    top: number,
    size = 22,
    color = '#1F2A24',
    bold = false,
    align: CanvasTextAlign = 'left',
  ) => {
    g.font = `${bold ? 700 : 400} ${size}px Inter, "Noto Sans Telugu", sans-serif`;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, top);
  };

  const box = (x: number, top: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, top, w, h);
  };

  const head = () => {
    box(M, y, W - 2 * M, 52, GREEN);
    text('Date', M + 16, y + 34, 20, '#fff', true);
    text('Details', 260, y + 34, 20, '#fff', true);
    [['Bill', 840], ['Paid', 990], ['Due', W - M - 16]].forEach(([s, x]) =>
      text(String(s), Number(x), y + 34, 20, '#fff', true, 'right'),
    );
    y += 52;
  };

  const page = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    g = c.getContext('2d')!;
    pages.push(g);
    box(0, 0, W, H, '#fff');
    box(0, 0, W, 14, GREEN);
    y = M;
  };

  page();
  if (logo.width) g.drawImage(logo, M, y, 340, (340 * logo.height) / logo.width);
  text('ACCOUNT STATEMENT', W - M, y + 30, 30, GREEN, true, 'right');
  text(
    rows.length ? `${show(rows[0].date)} to ${show(rows[rows.length - 1].date)}` : 'No entries in this period',
    W - M,
    y + 68,
    22,
    '#5B6B61',
    false,
    'right',
  );

  y += 170;
  text(data.entity.name, M, y, 42, '#1F2A24', true);
  text([data.entity.phone, data.entity.address].filter(Boolean).join(' · ').slice(0, 90), M, y + 38, 22, '#5B6B61');

  y += 70;
  [
    ['Opening due', due(opening)],
    ['Billed', money(total('DEBIT'))],
    ['Collected', money(total('CREDIT'))],
    [closing > 0 ? 'Advance' : 'Balance due', money(Math.abs(closing))],
  ].forEach(([label, value], i) => {
    const x = M + i * 280;
    box(x, y, 260, 110, i === 3 ? GREEN : '#EFF5F1');
    text(label, x + 18, y + 38, 20, i === 3 ? '#DCEFE5' : '#5B6B61');
    text(value, x + 18, y + 84, 30, i === 3 ? '#fff' : '#1F2A24', true);
  });

  y += 150;
  head();
  rows.forEach((r, n) => {
    g.font = '400 21px Inter, "Noto Sans Telugu", sans-serif';
    const lines = [''];
    String(r.description || '').split(' ').forEach((w) => {
      const next = `${lines[lines.length - 1]} ${w}`.trim();
      if (g.measureText(next).width > 440 && lines[lines.length - 1]) lines.push(w);
      else lines[lines.length - 1] = next;
    });
    const h = 24 + 30 * Math.min(lines.length, 6);
    if (y + h > H - 110) {
      page();
      head();
    }
    if (n % 2) box(M, y, W - 2 * M, h, '#F6F9F7');
    text(show(r.date), M + 16, y + 36, 20);
    lines.slice(0, 6).forEach((l, i) => text(l, 260, y + 36 + i * 30, 21));
    if (r.type === 'DEBIT') text(money(r.amount), 840, y + 36, 21, '#1F2A24', false, 'right');
    else text(money(r.amount), 990, y + 36, 21, GREEN, true, 'right');
    text(due(r.running), W - M - 16, y + 36, 21, '#1F2A24', true, 'right');
    y += h;
  });

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'px', format: [W, H], compress: true });
  pages.forEach((p, i) => {
    g = p;
    text(`Generated ${show(now.toISOString())}`, M, H - 50, 18, '#7A877F');
    text(`Page ${i + 1} of ${pages.length}`, W - M, H - 50, 18, '#7A877F', false, 'right');
    if (i) doc.addPage([W, H]);
    doc.addImage(p.canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, H);
  });

  const name = `${String(data.entity.name).replace(/[\\/:*?"<>|\s]+/g, '-')}-${day(now)}.pdf`;
  if (!Capacitor.isNativePlatform()) {
    doc.save(name);
    return;
  }

  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const { uri } = await Filesystem.writeFile({
    path: name,
    data: doc.output('datauristring').split(',')[1],
    directory: Directory.Cache,
  });
  await Share.share({ files: [uri] });
}

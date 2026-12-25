import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Mic, X } from 'lucide-react';
import api from '@/lib/api';
import { ledgerApi } from '@/lib';

type Turn = { role: 'user' | 'assistant'; content: string };

export default function VoiceAgent() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [lang, setLang] = useState('te-IN');
  const [state, setState] = useState<'idle' | 'listening' | 'busy'>('idle');
  const [p, setP] = useState<any>(null);
  const say = (content: string) => {
    setTurns((t) => [...t, { role: 'assistant', content }]);
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(content); u.lang = 'te-IN'; speechSynthesis.speak(u);
    }
  };
  const ask = async (q: string) => {
    if (!q.trim()) return;
    setText(''); setP(null); setState('busy');
    setTurns((t) => [...t, { role: 'user', content: q }]);
    try {
      const { data } = await api.post('/agent', { text: q.slice(0, 500), history: turns.slice(-8).map((t) => ({ ...t, content: t.content.slice(0, 1500) })) });
      say(data.reply); setP(data.proposal);
    } catch (e: any) { say(e?.response?.data?.error ?? 'కనెక్షన్ లేదు. మళ్లీ ప్రయత్నించండి.'); }
    setState('idle');
  };
  const listen = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return say('ఈ ఫోన్‌లో మైక్ పని చేయదు. కీబోర్డ్ మైక్ వాడండి లేదా టైప్ చేయండి.');
    const rec = new SR(); rec.lang = lang;
    rec.onresult = (e: any) => ask(e.results[0][0].transcript);
    rec.onend = () => setState((s) => (s === 'listening' ? 'idle' : s));
    setState('listening'); rec.start();
  };
  const bill = p ? p.items.reduce((s: number, i: any) => s + i.pieces * i.rate, 0) : 0;
  const save = async () => {
    setState('busy');
    const base = { customerName: p.name, category: p.category, date: new Date().toLocaleDateString('en-CA') };
    let billSaved = false;
    try {
      if (bill > 0) {
        const note = p.items.map((i: any) => `${i.name}: ${i.pieces} pcs (@ ₹${i.rate})`).join(' · ');
        await ledgerApi.create({ ...base, type: 'DEBIT', amount: bill, note, description: note,
          items: p.items.map((i: any) => ({ ...i, total: i.pieces * i.rate })), totalPieces: p.items.reduce((s: number, i: any) => s + i.pieces, 0) });
        billSaved = true; setP({ ...p, items: [] });
      }
      if (p.paid > 0) {
        const note = `Payment received on ${base.date}`;
        await ledgerApi.create({ ...base, type: 'CREDIT', amount: p.paid, note, description: note });
      }
      setP(null); say(`${p.name} ఎంట్రీ సేవ్ అయింది.`);
    } catch {
      say(billSaved ? 'బిల్ సేవ్ అయింది, పేమెంట్ కాలేదు. మళ్లీ సేవ్ నొక్కండి.' : 'సేవ్ కాలేదు. మళ్లీ ప్రయత్నించే ముందు కస్టమర్ ఎంట్రీలు చూడండి.');
    }
    setState('idle'); qc.invalidateQueries({ queryKey: ['delivery'] }); qc.invalidateQueries({ queryKey: ['ledger'] });
  };
  if (!open) return <motion.button className="gg-mic" aria-label="Voice assistant" whileTap={{ scale: 0.9 }} onClick={() => setOpen(true)}><Mic /></motion.button>;
  return (
    <motion.section className="gg-agent" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <header>
        <div className="gg-choice">
          {[['te-IN', 'తెలుగు'], ['en-IN', 'English']].map(([v, l]) => <button key={v} aria-pressed={lang === v} onClick={() => setLang(v)}>{l}</button>)}
        </div>
        <button className="btn btn-outline" aria-label="Close" onClick={() => setOpen(false)}><X size={16} /></button>
      </header>
      <div className="gg-turns" aria-live="polite">
        {!turns.length && <p>మైక్ నొక్కి అడగండి: “ఒక కస్టమర్ బాకీ ఎంత?”</p>}
        {turns.map((t, i) => <p key={i} data-me={t.role === 'user'}>{t.content}</p>)}
        {state === 'busy' && <p>…</p>}
      </div>
      {p && (
        <div className="stat-card">
          <b>{p.name}</b>
          {p.items.map((i: any, n: number) => <div key={n}>{i.name}: {i.pieces} × ₹{i.rate}</div>)}
          <div>బిల్ ₹{bill}, వసూలు ₹{p.paid}</div>
          <button className="btn btn-primary gg-save" disabled={state === 'busy'} onClick={save}>సేవ్ చేయి (Save)</button>
          <button className="btn btn-outline" disabled={state === 'busy'} onClick={() => setP(null)}>వద్దు (Cancel)</button>
        </div>
      )}
      <motion.button className="gg-talk" aria-label="Speak" disabled={state !== 'idle'} onClick={listen}
        animate={state === 'listening' ? { scale: [1, 1.2, 1] } : { scale: 1 }} transition={{ repeat: state === 'listening' ? Infinity : 0, duration: 0.9 }}><Mic size={28} /></motion.button>
      <input className="input" placeholder="లేదా టైప్ చేయండి" value={text} disabled={state === 'busy'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(text)} />
    </motion.section>
  );
}

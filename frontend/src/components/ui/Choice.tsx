import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';

/** Tap-to-pick replacement for <select>. A hidden native select keeps form and onChange behaviour. */
const Choice = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ children, className: _c, style: _s, ...props }, ref) => {
    const el = useRef<HTMLSelectElement>(null);
    const [opts, setOpts] = useState<{ v: string; t: string; off: boolean }[]>([]);
    const [value, setValue] = useState('');
    const [q, setQ] = useState('');
    useImperativeHandle(ref, () => el.current!);
    useEffect(() => {
      const s = el.current!;
      const next = Array.from(s.options, (o) => ({ v: o.value, t: o.text, off: o.disabled }));
      if (JSON.stringify(next) !== JSON.stringify(opts)) setOpts(next);
      if (s.value !== value) setValue(s.value);
    });
    const pick = (v: string) => {
      const s = el.current!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(s, v);
      s.dispatchEvent(new Event('change', { bubbles: true }));
      setValue(s.value);
    };
    const shown = opts.filter((o) => !(o.v === '' && /^(select|choose|-|—)/i.test(o.t)) && o.t.toLowerCase().includes(q.toLowerCase()));
    return (
      <div className="gg-pick">
        <select {...props} ref={el} className="gg-native" tabIndex={-1}>{children}</select>
        {opts.length > 7 && (
          <input className="gg-search-input plain" placeholder="Search..." aria-label="Search choices" value={q}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
        )}
        <div className="gg-choice" role="group" aria-label={props['aria-label'] ?? props.name}>
          {shown.map((o) => (
            <button type="button" key={o.v} disabled={props.disabled || o.off} aria-pressed={o.v === value} onClick={() => pick(o.v)}>{o.t}</button>
          ))}
        </div>
      </div>
    );
  }
);
export default Choice;

// Spring feedback on tap
document.addEventListener('pointerdown', (e) => {
  const b = (e.target as HTMLElement).closest?.('.btn, .gg-choice button, .gg-tile, .row');
  b?.animate([{ scale: '0.93' }, { scale: '1' }], { duration: 350, easing: 'cubic-bezier(.3,1.8,.5,1)' });
});
// Label table cells so rows can stack as cards on phones
new MutationObserver(() => {
  document.querySelectorAll('.table-container:not(.desktop-only) table').forEach((t) => {
    const heads = Array.from(t.querySelectorAll('thead th'), (h) => h.textContent?.trim() ?? '');
    if (!heads.length) return;
    t.classList.add('gg-cards');
    t.querySelectorAll('tbody tr').forEach((r) => Array.from(r.children).forEach((c, i) =>
      c.setAttribute('data-label', (c as HTMLTableCellElement).colSpan > 1 ? '' : heads[i] ?? '')));
  });
}).observe(document.documentElement, { childList: true, subtree: true });

// Spring feedback on tap
document.addEventListener('pointerdown', (e) => {
  const b = (e.target as HTMLElement).closest?.('.btn, .gg-choice button, .gg-tile, .row');
  b?.animate([{ scale: '0.93' }, { scale: '1' }], { duration: 350, easing: 'cubic-bezier(.3,1.8,.5,1)' });
});

// Label table cells so rows can stack as cards on phones — batched per frame and only when tables change
function labelTables() {
  document.querySelectorAll('.table-container:not(.desktop-only) table').forEach((t) => {
    const heads = Array.from(t.querySelectorAll('thead th'), (h) => h.textContent?.trim() ?? '');
    if (!heads.length) return;
    if (!t.classList.contains('gg-cards')) t.classList.add('gg-cards');
    t.querySelectorAll('tbody tr').forEach((r) => {
      Array.from(r.children).forEach((c, i) => {
        const next = (c as HTMLTableCellElement).colSpan > 1 ? '' : (heads[i] ?? '');
        if (c.getAttribute('data-label') !== next) c.setAttribute('data-label', next);
      });
    });
  });
}

let pendingLabelFrame = 0;
const scheduleLabelTables = () => {
  if (pendingLabelFrame) return;
  pendingLabelFrame = requestAnimationFrame(() => {
    pendingLabelFrame = 0;
    labelTables();
  });
};

const mightContainTable = (node: Node): boolean => {
  if (node.nodeType !== 1) return false;
  const el = node as HTMLElement;
  return (
    el.tagName === 'TABLE' ||
    el.tagName === 'TR' ||
    el.tagName === 'TBODY' ||
    el.classList?.contains('table-container') ||
    Boolean(el.querySelector?.('.table-container table'))
  );
};

new MutationObserver((mutations) => {
  for (const m of mutations) {
    for (let i = 0; i < m.addedNodes.length; i++) {
      if (mightContainTable(m.addedNodes[i])) {
        scheduleLabelTables();
        return;
      }
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', scheduleLabelTables, { once: true });
} else {
  scheduleLabelTables();
}

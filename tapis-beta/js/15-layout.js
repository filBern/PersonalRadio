/* PeakRun · Mise en page en colonnes */
/* Regroupe chaque titre (h2) avec ce qui le suit, pour la mise en page en colonnes sur iPad et ordinateur. */
(function () {
  const IDS = ['t-race', 't-mus', 't-hist', 't-set', 't-gear'];
  const mq = window.matchMedia('(min-width:700px)');
  function group(sec) {
    if (!sec) return;
    const kids = [...sec.childNodes].filter(n => !(n.nodeType === 3 && !n.textContent.trim()));
    if (kids.length && kids.every(n => n.classList && n.classList.contains('blk'))) return;
    obs.disconnect();
    const blocks = []; let cur = null;
    for (const n of kids) {
      if (n.classList && n.classList.contains('blk')) { blocks.push(n); cur = null; continue; }
      if (!cur || (n.tagName === 'H2')) { cur = document.createElement('div'); cur.className = 'blk'; blocks.push(cur); }
      cur.appendChild(n);
    }
    for (const b of blocks) { sec.appendChild(b); const h = b.querySelector('h2'); const t = h ? h.textContent : '';
      // pleine largeur : ce qui contient un grand graphique ou un tableau large
      b.classList.toggle('wide', !h && blocks.indexOf(b) === 0); }
    obs.observe(sec, { childList: true });
    IDS.forEach(id => { const s = document.getElementById(id); if (s && s !== sec) obs.observe(s, { childList: true }); });
  }
  const obs = new MutationObserver(ms => { const seen = new Set(); for (const m of ms) if (!seen.has(m.target)) { seen.add(m.target); group(m.target); } });
  function apply() { IDS.forEach(id => { const s = document.getElementById(id); if (!s) return; s.classList.toggle('lay2', mq.matches); group(s); }); }
  IDS.forEach(id => { const s = document.getElementById(id); if (s) obs.observe(s, { childList: true }); });
  (mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply)); apply();
})();

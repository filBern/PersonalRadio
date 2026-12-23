/* PeakRun · Expérience coureur : pouls cible, vue géante, bilan, radio, énergie, ambiance */
/* ================= Expérience coureur =================
   Pouls cible (vitesse ajustée pour rester dans une zone), vue géante, fantôme en séance, bilan avec courbes,
   radio de La Cabane à Bestiole, énergie et attaques en course, choix de l'ambiance 3D.
   Le pilotage passe toujours par setTarget (bornes clampS / clampI) et STOP reste à un geste. */

/* ---------- Zones de pouls ---------- */
const HZ_DEF = [['Récupération', 0.5, 0.68, '#6aa0ff'], ['Endurance', 0.68, 0.78, '#4cc38a'], ['Tempo', 0.78, 0.87, '#f2c14e'], ['Seuil', 0.87, 0.93, '#ff8a3d'], ['Maximum', 0.93, 1.05, '#ff5a5a']];
const hzMax = () => { const h = settings.hr || {}; return +h.max || (hrCfg().cap ? Math.round(hrCfg().cap + 8) : 190); };
const hzZones = () => { const M = hzMax(); return HZ_DEF.map(([n, a, b, c], k) => ({ k, n, lo: Math.round(M * a), hi: Math.round(M * b), c })); };
const hzOf = bpm => { if (!bpm) return null; const Z = hzZones(); return Z.find(z => bpm < z.hi) || Z[Z.length - 1]; };
const hzCfg = () => Object.assign({ zone: 1, lo: null, hi: null, auto: false }, settings.hz || {});
const hzRange = () => { const c = hzCfg(), z = hzZones()[c.zone] || hzZones()[1]; return { lo: c.lo || z.lo, hi: c.hi || z.hi, n: c.lo ? 'Zone perso' : z.n }; };
const HZS = { ema: 0, hiT: 0, loT: 0, said: 0 };
function hzTick(dt) {
  if (!run.hz || !run.w || run.paused || ctl.bike) return;
  const s = curSeg(); if (!s || isRep(s) || s.d < 60) return; // jamais pendant une répétition ni un segment court
  const b = hrNow(); if (!b) return;
  HZS.ema = HZS.ema ? HZS.ema + (b - HZS.ema) * Math.min(1, dt / 8) : b;
  const { lo, hi } = run.hz;
  if (HZS.ema > hi) { HZS.hiT += dt; HZS.loT = 0; } else if (HZS.ema < lo) { HZS.loT += dt; HZS.hiT = 0; } else { HZS.hiT = 0; HZS.loT = 0; }
  if (isDemo()) { // sans tapis : l'app ne pilote rien, elle te le dit
    if ((HZS.hiT >= 15 || HZS.loT >= 25) && Date.now() - HZS.said > 45000) { HZS.said = Date.now(); safe(() => Voice.say(HZS.hiT ? 'Au-dessus de ta zone : ralentis un peu.' : 'Sous ta zone : tu peux accélérer un peu.')); }
    return;
  }
  if ((performance.now() - (run.spdT || 0)) / 1000 < SPEED_GAP || queue.length) return; // au moins 20 s entre deux changements
  const a = run.hzAdj || 0; let step = 0;
  if (HZS.hiT >= 15 && a > -2.5) step = HZS.ema > hi + 6 ? -0.5 : -0.3;
  else if (HZS.loT >= 25 && a < 1.5) step = 0.2;
  if (!step) return;
  const base = s.s + run.adjS + (run.ivAdj || 0); let na = Math.round((a + step) * 10) / 10;
  if (base + na < 3) na = Math.round((3 - base) * 10) / 10; if (clampS(base + na) < base + na) na = Math.round((clampS(base + na) - base) * 10) / 10;
  if (na === a) return;
  run.hzAdj = na; run.spdT = performance.now(); HZS.hiT = 0; HZS.loT = 0;
  log('pouls cible : ' + Math.round(HZS.ema) + ' bpm (zone ' + lo + '–' + hi + ') → ' + (na > 0 ? '+' : '') + na + ' km/h');
  queue.push(() => setTarget(segSpeed(curSeg()), null));
  if (Date.now() - HZS.said > 60000) { HZS.said = Date.now(); safe(() => Voice.ok() && Voice.say(step < 0 ? 'Pouls au-dessus de ta zone : on ralentit un peu.' : 'Pouls sous ta zone : on accélère un peu.')); }
}
function hzSheet() {
  let sh = $('hzSheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'hzSheet'; sh.className = 'sheet hide'; sh.innerHTML = '<div class="sheetBox" id="hzBox"></div>'; document.body.appendChild(sh); }
  const c = hzCfg(), Z = hzZones(), R = hzRange();
  $('hzBox').innerHTML = `<h3 style="margin:0 0 6px">❤ Pouls cible</h3>
    <p class="hint" style="margin:0 0 10px">Le tapis ajuste la vitesse pour te garder dans la zone : il ralentit si ton pouls reste au-dessus 15 s, il accélère un peu s'il reste en dessous 25 s. Au moins ${SPEED_GAP} s entre deux changements, jamais pendant une répétition rapide. Il faut la ceinture cardio.</p>
    <label class="ql">Fréquence cardiaque maximale</label><input id="hzMaxIn" type="number" inputmode="numeric" min="140" max="230" value="${hzMax()}" style="width:100%">
    <label class="ql">Zone visée</label><div class="rdList">${Z.slice(0, 4).map(z => `<button data-z="${z.k}" class="${!c.lo && c.zone === z.k ? 'primary' : ''}"><i style="width:12px;height:12px;border-radius:50%;background:${z.c};flex:none"></i><span>${z.n}<small>${z.lo} à ${z.hi} bpm</small></span></button>`).join('')}</div>
    <label class="ql">Ou ta zone à toi (bpm)</label><div class="row"><input id="hzLo" type="number" inputmode="numeric" placeholder="min" value="${c.lo || ''}"><input id="hzHi" type="number" inputmode="numeric" placeholder="max" value="${c.hi || ''}"></div>
    <label class="ql" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="hzAuto" style="width:auto" ${c.auto ? 'checked' : ''}> L'activer tout seul sur les séances sans répétitions rapides (faciles, longues, marche en côte)</label>
    <div class="row" style="margin-top:12px">${run.w ? `<button class="primary" id="hzGo">${run.hz ? 'Mettre à jour' : 'Activer pour cette séance'}</button>${run.hz ? '<button id="hzOff">Couper</button>' : ''}` : ''}<button id="hzClose">${run.w ? 'Fermer' : 'Enregistrer'}</button></div>
    <div class="stats" style="margin-top:8px">Zone actuelle : ${R.n}, ${R.lo} à ${R.hi} bpm.</div>`;
  const save = () => { const mx = +$('hzMaxIn').value, lo = +$('hzLo').value, hi = +$('hzHi').value;
    settings.hr = { ...(settings.hr || {}), max: mx >= 140 && mx <= 230 ? mx : undefined };
    settings.hz = { ...hzCfg(), lo: lo > 60 && hi > lo ? lo : null, hi: lo > 60 && hi > lo ? hi : null, auto: $('hzAuto').checked }; saveSettings(); };
  $('hzBox').querySelectorAll('[data-z]').forEach(b => b.onclick = () => { settings.hz = { ...hzCfg(), zone: +b.dataset.z, lo: null, hi: null }; $('hzLo').value = ''; $('hzHi').value = ''; saveSettings(); hzSheet(); });
  $('hzClose').onclick = () => { save(); sh.classList.add('hide'); render(); };
  if ($('hzGo')) $('hzGo').onclick = () => { save(); hzStart(true); sh.classList.add('hide'); };
  if ($('hzOff')) $('hzOff').onclick = () => { hzStop(); sh.classList.add('hide'); };
  sh.classList.remove('hide');
}
function hzStart(say) {
  const R = hzRange(); run.hz = { lo: R.lo, hi: R.hi }; HZS.ema = 0; HZS.hiT = 0; HZS.loT = 0;
  if (say) { toast(`❤ Pouls cible : ${R.lo} à ${R.hi} bpm. ${HR.dev ? '' : 'Connecte ta ceinture cardio pour qu\'il agisse.'}`, 5000); safe(() => Voice.ok() && Voice.say('Pouls cible activé.')); }
  render();
}
function hzStop() { const had = run.hzAdj; run.hz = null; run.hzAdj = 0; if (had && run.w) { run.spdT = performance.now(); queue.push(() => setTarget(segSpeed(curSeg()), null)); } toast('Pouls cible coupé : retour aux vitesses prévues.'); render(); }

/* ---------- Fantôme en séance : ta dernière fois sur la même séance ---------- */
function ghostFor(w) {
  const h = store.get('history', []), tr = store.get('tracks', {});
  const p = h.find(x => !x.est && !x.bike && ((w.id && x.id === w.id) || x.name === w.name) && tr[x.date] && tr[x.date].length > 3);
  return p ? { date: p.date, pts: tr[p.date] } : null;
}
function ghostDist(g, t) { // distance (m) de la dernière fois au même temps écoulé
  const P = g.pts; if (t <= P[0][0]) return P[0][1]; if (t >= P[P.length - 1][0]) return P[P.length - 1][1];
  let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m][0] <= t) a = m; else b = m; }
  const f = (t - P[a][0]) / Math.max(1, P[b][0] - P[a][0]); return P[a][1] + (P[b][1] - P[a][1]) * f;
}
function ghostTxt() {
  if (!run.ghost || !run.w || run.total < 20) return '';
  const diff = run.dist * 1000 - ghostDist(run.ghost, run.total);
  if (Math.abs(diff) < 15) return '👻 À égalité avec ta dernière fois';
  return `👻 ${Math.round(Math.abs(diff))} m ${diff > 0 ? 'd\'avance sur' : 'de retard sur'} ta dernière fois`;
}

/* ---------- Démarrage d'une séance : fantôme, pouls cible automatique ---------- */
(function () {
  extend('startWorkout', 'fantôme de la dernière fois et pouls cible automatique', async function (sw0, w) {
    const was = run.w; const r = await sw0(); if (was || !run.w) return r;
    run.hzAdj = 0; run.hz = null; run.ghost = run.w.bike ? null : safe2(() => ghostFor(run.w)) || null; run.ghostSaid = 0;
    if (!run.w.bike && hzCfg().auto && !run.w.segs.some(isRep)) hzStart(false);
    return r;
  });
})();

/* ---------- Vue géante ---------- */
function giantEl() {
  let g = $('giant'); if (g) return g;
  g = document.createElement('div'); g.id = 'giant'; g.className = 'hide';
  g.innerHTML = `<div class="gTop"><span id="gSeg"></span><button id="gExit">Vue normale</button></div>
    <div class="gMain"><div class="gBig" id="gLeft">0:00</div><div class="gLbl" id="gLeftL">reste dans ce segment</div></div>
    <div class="gRow"><div><b id="gSpd">0,0</b><span id="gSpdL"></span></div><div><b id="gHr">--</b><span id="gHrL">❤ pouls</span></div></div>
    <div class="gNext" id="gNext"></div>
    <div class="gCtl"><button id="gPause">Pause</button><button class="danger" id="gStop">STOP</button></div>`;
  document.body.appendChild(g);
  $('gExit').onclick = () => { run.giant = false; settings.giant = false; saveSettings(); render(); };
  $('gStop').onclick = () => $('btnStop').click();
  $('gPause').onclick = () => $('btnPause').click();
  return g;
}
function giantRender() {
  const on = !!(run.w && run.giant && !w3.on), g = on ? giantEl() : $('giant'); if (!g) return;
  g.classList.toggle('hide', !on); document.body.classList.toggle('giantOn', on); if (!on) return;
  const s = curSeg(), n = run.w.segs[run.idx + 1], left = s ? Math.max(0, s.d - run.segT) : 0;
  $('gSeg').textContent = (s ? s.n || '' : '') + (run.paused ? ' · en pause' : '');
  $('gLeft').textContent = fmtTime(Math.ceil(left));
  const v = ctl.speed || 0; $('gSpd').textContent = fmt1(toDisp(v)); $('gSpdL').textContent = uS() + (v >= 3 ? ' · ' + paceTxt(3600, v) : '') + ' · ' + fmt1(ctl.incline) + ' %';
  const b = hrNow(), z = hzOf(b); $('gHr').textContent = b || '--';
  $('gHrL').textContent = b ? (z ? z.n : '') + (run.hz ? ` · cible ${run.hz.lo}–${run.hz.hi}` : '') : (HR.dev ? 'pas de signal' : '❤ pouls');
  g.style.background = z ? `radial-gradient(120% 90% at 50% 30%, ${z.c}55, transparent 70%), #0d0f12` : '#0d0f12';
  $('gNext').textContent = [n ? 'Ensuite : ' + (n.n || '') + ' · ' + fmt1(toDisp(segSpeed(n))) + ' ' + uS() + (segInc(n) ? ' · ' + fmt1(segInc(n)) + ' %' : '') : 'Dernier segment', ghostTxt()].filter(Boolean).join('   ·   ');
  $('gPause').textContent = run.paused ? 'Reprendre' : 'Pause';
}

/* ---------- Boutons sur l'écran de course ---------- */
function xpRowEl() {
  let r = $('xpRow'); if (r) return r;
  const f = $('btnFocus'); if (!f) return null;
  r = document.createElement('div'); r.id = 'xpRow'; r.className = 'xpRow hide';
  r.innerHTML = '<button id="xpGiant">🔍 Vue géante</button><button id="xpHz">❤ Pouls cible</button><button id="xpRadio">📻 Radio</button>';
  f.after(r);
  const gl = document.createElement('div'); gl.id = 'ghostLine'; const sn = $('segNext'); if (sn) sn.after(gl);
  $('xpGiant').onclick = () => { run.giant = true; settings.giant = true; saveSettings(); render(); };
  $('xpHz').onclick = hzSheet; $('xpRadio').onclick = () => radioOpen();
  return r;
}
(function () {
  extend('render', 'boutons Vue géante, Pouls cible, Radio ; écart avec le fantôme', function (r0) {
    const out = r0();
    safe(() => {
      const r = xpRowEl(); if (r) r.classList.toggle('hide', !run.w);
      if (run.w && run.giant == null) run.giant = !!settings.giant;
      const hb = $('xpHz'); if (hb) { hb.classList.toggle('on', !!run.hz); hb.textContent = run.hz ? `❤ ${run.hz.lo}–${run.hz.hi}${run.hzAdj ? ' (' + (run.hzAdj > 0 ? '+' : '') + fmt1(toDisp(run.hzAdj)) + ')' : ''}` : '❤ Pouls cible'; }
      const gl = $('ghostLine'); if (gl) gl.textContent = ghostTxt();
      giantRender();
    });
    return out;
  });
})();

/* ---------- Bilan : courbes et comparaison avec la dernière fois ---------- */
function xpSeries(pts) { // [t, m, alt, hr, kmh?, inc?] → séries lissées
  if (!pts || pts.length < 3) return null;
  const out = [];
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dt = Math.max(1, b[0] - a[0]);
    const v = b[4] != null ? b[4] : (b[1] - a[1]) / dt * 3.6, inc = b[5] != null ? b[5] : null;
    out.push({ t: b[0], v: Math.max(0, Math.min(25, v)), hr: b[3] || 0, inc }); }
  return out;
}
function xpChartHTML(cur, prev) {
  const S = xpSeries(cur); if (!S) return '';
  const P = prev ? xpSeries(prev) : null, T = Math.max(S[S.length - 1].t, P ? P[P.length - 1].t : 0), W = 600, H = 150;
  const vMax = Math.max(8, ...S.map(p => p.v)) * 1.1, hrs = S.map(p => p.hr).filter(Boolean).concat(P ? P.map(p => p.hr).filter(Boolean) : []);
  const hLo = hrs.length ? Math.min(...hrs) - 8 : 80, hHi = hrs.length ? Math.max(...hrs) + 5 : 190, iMax = 15;
  const X = t => (t / T * W).toFixed(1), Yv = v => (H - v / vMax * (H - 10)).toFixed(1), Yh = h => (H - (h - hLo) / (hHi - hLo) * (H - 10)).toFixed(1), Yi = i => (H - i / iMax * H * 0.45).toFixed(1);
  const line = (L, f, k) => L.filter(p => k === 'hr' ? p.hr : true).map((p, j) => (j ? 'L' : 'M') + X(p.t) + ' ' + f(p[k])).join(' ');
  const inc = S.some(p => p.inc != null) ? `<path d="M0 ${H} ${S.filter(p => p.inc != null).map(p => 'L' + X(p.t) + ' ' + Yi(p.inc)).join(' ')} L${X(S[S.length - 1].t)} ${H} Z" fill="rgba(140,150,160,.28)"/>` : '';
  const hasHr = S.some(p => p.hr), hasPh = P && P.some(p => p.hr);
  return `<div class="xpChart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${inc}
    ${hasPh ? `<path d="${line(P, Yh, 'hr')}" fill="none" stroke="#ff6b6b" stroke-width="1.5" stroke-dasharray="5 5" opacity=".55" vector-effect="non-scaling-stroke"/>` : ''}
    ${hasHr ? `<path d="${line(S, Yh, 'hr')}" fill="none" stroke="#ff6b6b" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}
    <path d="${line(S, Yv, 'v')}" fill="none" stroke="#ff8a3d" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
    <div class="xpLeg"><span><i style="background:#ff8a3d"></i>Vitesse</span>${hasHr ? '<span><i style="background:#ff6b6b"></i>Pouls</span>' : ''}${hasPh ? '<span><i style="background:#ff6b6b;opacity:.5"></i>Pouls la dernière fois</span>' : ''}${inc ? '<span><i style="background:rgba(140,150,160,.6)"></i>Pente</span>' : ''}</div></div>`;
}
function xpCompare(cur, prevPts, prevH) {
  const eff = pts => { const L = pts.filter(p => p[3] > 0); if (L.length < 6) return null; const t = pts[pts.length - 1][0] - pts[0][0], m = pts[pts.length - 1][1] - pts[0][1]; const hr = L.reduce((a, p) => a + p[3], 0) / L.length; return t > 120 && m > 200 ? { mpb: m / (hr * t / 60), hr: Math.round(hr) } : null; };
  const a = eff(cur), b = prevPts ? eff(prevPts) : null; if (!a) return '';
  const fmtM = x => x.toFixed(2).replace('.', ',');
  if (!b) return `<div class="endNote">❤ Ton cœur : ${fmtM(a.mpb)} m par battement en moyenne (${a.hr} bpm). La prochaine fois sur cette séance, je te dirai si ça s'améliore.</div>`;
  const d = (a.mpb / b.mpb - 1) * 100, when = prevH ? ' (' + new Date(prevH).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' }) + ')' : '';
  return `<div class="endNote">❤ ${fmtM(a.mpb)} m par battement, contre ${fmtM(b.mpb)} la dernière fois${when}. ${Math.abs(d) < 2 ? 'Même efficacité : régulier.' : d > 0 ? `+${Math.round(d)} % : ton cœur travaille moins pour la même course, tu progresses 💪` : `${Math.round(d)} % : journée plus difficile (fatigue, chaleur, sommeil ?). Rien d'inquiétant sur une séance.`} <span class="stats" style="font-size:12px">(pouls moyen ${a.hr} contre ${b.hr})</span></div>`;
}
(function () {
  extend('showEndSheet', 'bilan : courbes et mètres par battement', function (se0, w, res, prev) {
    const out = se0();
    safe(() => {
      const tr = store.get('tracks', {}), pp = prev && tr[prev.date] ? tr[prev.date] : null;
      const html = xpChartHTML(res.pts, pp) + xpCompare(res.pts || [], pp, prev && prev.date);
      if (!html) return;
      const anchor = $('endBox').querySelector('.kpis'); if (anchor) anchor.insertAdjacentHTML('afterend', html); else $('endBox').insertAdjacentHTML('beforeend', html);
    });
    return out;
  });
})();

/* ---------- Radio de La Cabane à Bestiole ---------- */
const RADIO_MOODS = [
  { k: 'facile', nm: 'Facile et longues sorties', why: 'Doux et régulier, pour rester en endurance', cats: ['Folk & Fireside', 'Indie & Dreamy', 'Jazz & Soul'] },
  { k: 'cotes', nm: 'Côtes et tempo', why: 'Du rock qui pousse dans les montées', cats: ['Classic Rock', 'Made in Québec'] },
  { k: 'sprint', nm: 'Sprints et relances', why: 'Groove et rythmes des îles pour les efforts courts', cats: ['Groove & Disco', 'Caribbean & Martinique'] }
];
let RADIO = { data: null, list: null };
async function radioData() {
  if (RADIO.data) return RADIO.data;
  const r = await fetch('../data.json', { cache: 'no-store' }); if (!r.ok) throw new Error('liste introuvable');
  return (RADIO.data = await r.json());
}
function radioTracks(D, mood) {
  const all = [...(D.mesMix || []).flatMap(m => m.pistes || []), ...(D.playlists || []).flatMap(p => p.pistes || [])];
  const seen = new Set(), L = all.filter(p => p && p.yt && mood.cats.includes(p.categorie) && !seen.has(p.yt) && seen.add(p.yt));
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return L.slice(0, 40);
}
async function radioOpen() {
  let sh = $('radioSheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'radioSheet'; sh.className = 'sheet hide'; sh.innerHTML = '<div class="sheetBox" id="radioBox"></div>'; document.body.appendChild(sh); }
  $('radioBox').innerHTML = '<h3 style="margin:0 0 6px">📻 Radio</h3><p class="hint">Chargement des listes de La Cabane à Bestiole…</p>';
  sh.classList.remove('hide');
  let D; try { D = await radioData(); } catch (e) { $('radioBox').innerHTML = '<h3>📻 Radio</h3><p class="hint">Je n\'arrive pas à charger les listes (pas de réseau ?).</p><div class="row"><button id="rdClose">Fermer</button></div>'; $('rdClose').onclick = () => sh.classList.add('hide'); return; }
  const pls = (D.playlists || []).filter(p => (p.pistes || []).some(x => x.yt));
  $('radioBox').innerHTML = `<h3 style="margin:0 0 6px">📻 Radio</h3><p class="hint" style="margin:0 0 6px">Tes listes de La Cabane à Bestiole, classées selon l'effort. La musique joue en petit en haut de l'écran.</p>
    <div class="rdList">${RADIO_MOODS.map(m => `<button data-m="${m.k}"><span>${m.k === 'facile' ? '🌿' : m.k === 'cotes' ? '⛰' : '⚡'}</span><span><b>${m.nm}</b><small>${m.why}</small></span></button>`).join('')}
    ${pls.length ? '<div class="stats" style="margin-top:12px;font-weight:700">Listes de la semaine</div>' + pls.map((p, k) => `<button data-p="${k}"><span style="width:12px;height:12px;border-radius:50%;background:${esc(p.couleur || '#888')};flex:none"></span><span><b>${esc(p.nom)}</b><small>${esc(p.humeur || '')}</small></span></button>`).join('') : ''}</div>
    <div class="row" style="margin-top:12px">${$('radioBar') && !$('radioBar').classList.contains('hide') ? '<button id="rdStop">Arrêter la radio</button>' : ''}<button id="rdClose">Fermer</button></div>`;
  $('rdClose').onclick = () => sh.classList.add('hide');
  if ($('rdStop')) $('rdStop').onclick = () => { radioStop(); sh.classList.add('hide'); };
  $('radioBox').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const m = RADIO_MOODS.find(x => x.k === b.dataset.m); radioPlay(m.nm, radioTracks(D, m)); sh.classList.add('hide'); });
  $('radioBox').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const p = pls[+b.dataset.p]; radioPlay(p.nom, p.pistes.filter(x => x.yt)); sh.classList.add('hide'); });
}
function radioPlay(name, tracks) {
  if (!tracks.length) return toast('Cette liste est vide pour l\'instant.');
  safe(() => { if (typeof MUS !== 'undefined' && MUS.open) musicPanel(false); }); // une seule musique à la fois
  let bar = $('radioBar'); if (!bar) { bar = document.createElement('div'); bar.id = 'radioBar'; bar.className = 'hide'; document.body.appendChild(bar); }
  const ids = tracks.map(t => t.yt), first = ids[0];
  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(first)}?autoplay=1&playsinline=1&rel=0&playlist=${ids.slice(1, 50).map(encodeURIComponent).join(',')}`;
  bar.innerHTML = `<iframe src="${src}" allow="autoplay; encrypted-media" title="Radio"></iframe><div class="rbT"><b>📻 ${esc(name)}</b><span>${ids.length} titres · ${esc(tracks[0].artiste || '')}</span></div><button id="rbList" title="Changer de liste">☰</button><button id="rbStop" title="Arrêter">✕</button>`;
  bar.classList.remove('hide'); document.body.classList.add('radioOn');
  $('rbStop').onclick = radioStop; $('rbList').onclick = () => radioOpen();
}
function radioStop() { const b = $('radioBar'); if (b) { b.innerHTML = ''; b.classList.add('hide'); } document.body.classList.remove('radioOn'); }
function radioButtons() {
  const sb = $('setupBar');
  if (sb && !$('sbRadio')) { const r = document.createElement('div'); r.className = 'sbRow'; r.innerHTML = '<span class="sbIco">📻</span><div class="sbTx"><b>Radio</b><span>Listes de La Cabane à Bestiole</span></div><button id="sbRadio">Ouvrir</button>'; sb.appendChild(r); $('sbRadio').onclick = () => radioOpen(); }
  const top = $('aMus') || $('aCam'); if (top && !$('aRadio')) { const b = document.createElement('button'); b.className = 'glass'; b.id = 'aRadio'; b.title = 'Radio'; b.style.cssText = 'color:#fff;font-size:18px;padding:8px 11px'; b.textContent = '📻'; top.after(b); b.onclick = () => radioOpen(); }
}
setTimeout(() => safe(radioButtons), 50);

/* ---------- Courses : énergie et attaques ---------- */
const ATK = { sec: 30, boost: 1.5, cost: 30, min: 35 };
function enTick(dt) {
  if (!race.active || race.state !== 'run' || race.paused || race.o.kind === 'session') return;
  if (race.en == null) race.en = 100;
  const sdt = dt * XRATE, b = hrNow(), cap = hrCfg().cap || hzMax() - 8;
  let eff; const g = Race.gradeAt(race.course, Math.min(race.d, race.course.D - 1)); // effort : pouls par rapport au seuil, sinon vitesse « à plat » par rapport à ton allure de course
  if (b) eff = b / cap * 1.06; else eff = (race.v || 0) * (1 + 0.045 * Math.max(0, g)) / Math.max(5, settings.p.race);
  let d = eff > 1 ? -Math.min(3, (eff - 1) * 30) : eff < 0.94 ? Math.min(1.2, (0.94 - eff) * 12 + 0.25) : 0.05;
  const SM = race.smO === race.o ? race.sm : (race.smO = race.o, race.sm = typeof cmStatMul === 'function' ? safe2(cmStatMul) : null); // tes stats de coureur
  if (SM) d *= d < 0 ? (g >= 3 ? SM.climb : SM.flat) : SM.regen;
  if (race.atk) d = Math.min(0, d) - 0.9; // pendant une attaque, on ne récupère pas
  race.en = Math.max(0, Math.min(100, race.en + d * sdt));
  if (race.en < 15 && !race.redSaid) { race.redSaid = true; toast('🔋 Énergie dans le rouge : relâche un peu pour récupérer.', 5000); safe(() => Voice.ok() && Voice.say('Tu es dans le rouge : relâche un peu.')); }
  if (race.en > 40) race.redSaid = false;
  if (race.atk && race.t >= race.atk.until) atkEnd();
}
function atkStart() {
  if (!race.active || race.state !== 'run' || race.paused || race.atk) return; // permise même à vide : la jauge sert à te comprendre, pas à t'empêcher
  const base = ctl.mode === 2 && ctl.target ? ctl.target : race.setS, v = clampS(base + ATK.boost);
  if (v <= base + 0.2) return toast('Tu es déjà à la vitesse maximale du tapis.');
  const pos0 = [race.d, ...race.cpus.map(c => c.d)].sort((a, b) => b - a).indexOf(race.d) + 1;
  const fin = race.course.D - race.d <= 800;
  race.atk = { until: fin ? Infinity : race.t + ATK.sec * XRATE, prev: base, pos0, fin }; race.en = Math.max(0, (race.en ?? 100) - ATK.cost * (race.sm ? race.sm.atk : 1));
  const g = Race.gradeAt(race.course, Math.min(race.d + 8, race.course.D - 1));
  race.setS = v; race.manual = { b: apBucket(g), g, t: race.t, v, learned: true }; race.lastSentS = v; race.lastSendT = race.t;
  queue.push(() => setTarget(v, null)); beep();
  safe(() => Voice.say(fin ? 'Sprint final ! Jusqu\'à la ligne.' : 'Attaque ! Trente secondes.', true)); raceHUD();
}
function atkEnd() {
  const A = race.atk; race.atk = null; if (!A || !race.active) return;
  const pos = [race.d, ...race.cpus.map(c => c.d)].sort((a, b) => b - a).indexOf(race.d) + 1, gain = A.pos0 - pos;
  if (AP.on) { race.manual = null; race.lastSendT = race.t - SPEED_GAP * XRATE; } // le pilote reprend tout de suite
  else { race.setS = clampS(A.prev); race.lastSentS = race.setS; race.lastSendT = race.t; queue.push(() => setTarget(race.setS, null)); }
  toast(gain > 0 ? `⚡ Attaque réussie : ${gain} place${gain > 1 ? 's' : ''} gagnée${gain > 1 ? 's' : ''} !` : '⚡ Fin de l\'attaque : récupère.', 4000);
  safe(() => Voice.say(gain > 0 ? 'Attaque réussie. Récupère maintenant.' : 'Fin de l\'attaque. Récupère.', true));
}
function atkBtn() {
  const after = $('aPlus'); if (!after) return null;
  let b = $('aAtk'); if (!b) { b = document.createElement('button'); b.id = 'aAtk'; b.textContent = '⚡ Attaque'; after.after(b); b.onclick = atkStart; }
  return b;
}
(function () {
  extend('raceTick', 'énergie en course', function (t0, dt) { const r = t0(); safe(() => enTick(dt)); return r; });
  extend('raceHUD', 'énergie, attaque et fantôme dans le panneau de course', function (h0) {
    const r = h0();
    safe(() => {
      if (!arena.open || arena.mode !== 'race' || !race.active) return;
      const inf = $('aInfo'), sess = race.o && race.o.kind === 'session', E = race.en ?? 100;
      if (inf && race.state === 'run' && !sess) {
        const col = E > 60 ? '#4cc38a' : E > 30 ? '#f2c14e' : '#ff5a5a';
        inf.insertAdjacentHTML('beforeend', `<div style="margin-top:4px">🔋 Énergie <b>${Math.round(E)}</b>${race.atk ? (race.atk.fin ? ' · 🏁 sprint final' : ' · ⚡ attaque ' + Math.max(0, Math.ceil((race.atk.until - race.t) / XRATE)) + ' s') : ''}<div class="enBar"><i style="width:${E}%;background:${col}"></i></div></div>`);
      }
      if (inf && race.ghost && race.state === 'run') { const gd = Race.ghostAt(race.ghost.track, race.t); if (gd != null) { const diff = race.d - gd, sec = Math.round(Math.abs(diff) / Math.max(1.2, (race.v || 8) / 3.6)); inf.insertAdjacentHTML('beforeend', `<div>👻 <b style="color:${diff >= 0 ? '#4cc38a' : '#ff8a8a'}">${diff >= 0 ? '−' : '+'}${fmtTime(sec)}</b> ${diff >= 0 ? 'd\'avance' : 'de retard'} · ${race.ghost.last ? 'ta dernière fois' : race.ghost.who ? esc(race.ghost.who) : 'ton record'}</div>`); } }
      const b = atkBtn(); if (b) { b.classList.toggle('hide', sess || race.o.kind === 'pacer'); b.disabled = race.state !== 'run' || race.paused || !!race.atk; const finZ = race.course && race.course.D - race.d <= 800; b.textContent = race.atk ? (race.atk.fin ? '🏁 Sprint !' : '⚡ ' + Math.max(0, Math.ceil((race.atk.until - race.t) / XRATE)) + ' s') : finZ ? '🏁 Sprint final' : E < 20 ? '⚡ Attaque (à vide)' : '⚡ Attaque'; }
    });
    return r;
  });
  extend('startRace', 'énergie pleine au départ', async function (s0) { race.en = 100; race.atk = null; race.redSaid = false; return s0(); });
})();

/* ---------- Ambiance 3D au choix ---------- */
const AMB = { auto: ['🎲', 'Au hasard (météo de la course)'], jour: ['☀️', 'Grand soleil'], coucher: ['🌇', 'Coucher de soleil'], nuit: ['🔦', 'Nuit, lampe frontale'], pluie: ['🌧', 'Pluie'], brouillard: ['🌫', 'Brouillard'], neige: ['❄️', 'Neige'] };
const AMB_WX = { jour: { sky: 'clear', tod: 'day' }, coucher: { sky: 'clear', tod: 'sunset' }, nuit: { sky: 'clear', tod: 'night' }, pluie: { sky: 'rain', tod: 'day' }, brouillard: { sky: 'fog', tod: 'dawn' }, neige: { sky: 'snow', tod: 'day' } };
(function () { extend('openArena', 'ambiance 3D choisie dans les réglages', function (o0, course, runners, focus, mode, wx) { const a = settings.amb; return o0(course, runners, focus, mode, a && AMB_WX[a] ? { ...AMB_WX[a] } : wx); }); })();
function ambSelectHTML(id) { return `<select id="${id}">${Object.entries(AMB).map(([k, [i, n]]) => `<option value="${k}" ${(settings.amb || 'auto') === k ? 'selected' : ''}>${i} ${n}</option>`).join('')}</select>`; }
function ambBind(id) { const s = $(id); if (s) s.onchange = e => { settings.amb = e.target.value; saveSettings(); document.querySelectorAll('.ambSel').forEach(x => { if (x !== e.target) x.value = settings.amb; }); toast('Ambiance des courses et séances 3D : ' + AMB[settings.amb][1] + '.'); }; }
(function () {
  const lp = $('sLoop'); const card = lp && lp.closest('.card');
  if (card && !$('sAmb')) { card.insertAdjacentHTML('afterend', `<div class="card" style="font-size:14px"><b>🌤 Ambiance 3D</b><div class="stats" style="margin:4px 0 8px">Pour les courses et les séances en 3D. « Au hasard » garde la météo propre à chaque course.</div>${ambSelectHTML('sAmb')}<label style="display:flex;gap:10px;align-items:center;margin-top:10px;color:inherit"><input type="checkbox" id="sGfx" style="width:auto" ${settings.gfx === 'simple' ? 'checked' : ''} onchange="settings.gfx=this.checked?'simple':'hq';saveSettings()"> <span>Décors simples<br><span class="stats">Sans ombres ni petits décors, pour un appareil qui peine. L'app le fait aussi toute seule si l'image saccade.</span></span></label></div>`); $('sAmb').classList.add('ambSel'); ambBind('sAmb'); }
  extend('renderRaces', "choix de l'ambiance en haut de l'onglet Courses", function (r0) {
    const r = r0();
    safe(() => { const t = $('t-race'); if (!t || $('rAmb')) return; t.insertAdjacentHTML('afterbegin', `<div class="card" style="display:flex;gap:10px;align-items:center;font-size:14px;margin-bottom:10px"><span style="flex:none">🌤 Ambiance</span>${ambSelectHTML('rAmb')}</div>`); $('rAmb').classList.add('ambSel'); ambBind('rAmb'); });
    return r;
  });
})();
safe(() => { renderAll(); render(); });

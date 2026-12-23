/* PeakRun · Carte de saison */
/* ================= Carte de saison =================
   Chaque saison de carrière devient une carte à embranchements : tu choisis ta route d'étape en étape
   (épreuves, élite, entraînement, stage, boutique, imprévus, repos) jusqu'à la grande finale, une longue course.
   Les étapes « Entraînement » se franchissent avec tes vraies séances du programme. Les épreuves que tu ne prends pas
   se courent sans toi (le classement continue). Le pilotage du tapis ne change pas. */
const CMT = {
  start: ['🏠', 'Départ', '#7d8a96'], race: ['🏁', 'Épreuve', '#2f6fd6'], elite: ['⭐', 'Élite', '#d6a21f'], run: ['🏃', 'Entraînement', '#2f9e66'], boss: ['🏆', 'Course d\'étape', '#8e44ad'],
  camp: ['⛺', 'Stage', '#7a5bd6'], final: ['👑', 'Grande finale', '#c0392b']
};
const CPERK = {
  grimpeur: ['⛰', 'Grimpeur', '+15 % de points sur les parcours à fort D+'],
  tresor: ['💰', 'Trésor', '+25 % d\'argent à chaque course'],
  finisseur: ['🏁', 'Finisseur', '+20 % de points à la grande finale'],
  frais: ['🔋', 'Récupération éclair', 'la fatigue ne réduit plus tes points'],
  pret: ['💪', 'Toujours prêt', 'chaque course compte au moins +1 forme']
};
let crMapFocus = null;

/* ---------- Construction ---------- */
function crFinaleKm() { // la longue course de fin de saison suit la plus longue sortie du programme
  let mx = 0;
  safe(() => { if (!PLAN) return; for (let w = 1; w <= Math.min(PLAN.WEEKS, 60); w++) for (let k = 0; k < 7; k++) { const s = PLAN.session(w, k); if (s && s.segs) mx = Math.max(mx, s.km || s.segs.reduce((a, x) => a + x.s * x.d / 3600, 0)); } });
  return Math.max(21, Math.min(42, mx * 1.1 || 21));
}
// entraînements de course pure : chaque case propose une séance précise du catalogue de trail
const CMRUN = {
  facile: ['🏃', 'Sortie facile', ['t-strides', 't-rh'], 'Endurance de base, à l\'aise'],
  cotes: ['⛰', 'Côtes', ['t-sprint', 't-3min', 't-4min', 't-jerk', 't-acc'], 'Force et puissance en montée'],
  fract: ['⚡', 'Fractionné', ['t-norv', 't-3030', 't-31', 't-pyra'], 'Cardio et VO2 max'],
  seuil: ['🔥', 'Seuil', ['t-uptempo', 't-escal', 't-rhr'], 'Tenir un effort soutenu longtemps'],
  vallons: ['〰️', 'Vallons', ['t-vallons', 't-relance', 't-hikejog'], 'Relances et changements de pente'],
  longue: ['🌲', 'Sortie longue', ['t-rhlong', 't-prog', 't-fastfin'], 'Le temps sur les pieds : +2 forme']
};
const CMACT = ['Les sentiers', 'Les crêtes', 'La grande finale'];
function crMapBuild(C, act = 0, keep) {
  const s = C.season, r = k => crnd('map' + s + ':' + C.cur.div + ':' + act + ':' + k);
  const evs = C.cur.evs.slice().sort((a, b) => a.i - b.i), tgt = crFinaleKm();
  const cand = evs.filter(e => e.km >= 20 && e.fmt === 'std'), fin = keep && keep.fin != null ? evs.find(e => e.i === keep.fin) : (cand.length ? cand : evs).slice().sort((a, b) => Math.abs(a.km - tgt) - Math.abs(b.km - tgt))[0];
  const rest = evs.filter(e => e !== fin), sz = [4, 4, rest.length - 8], chunk = rest.slice(sz.slice(0, act).reduce((a, b) => a + b, 0), sz.slice(0, act + 1).reduce((a, b) => a + b, 0)).filter(e => !C.cur.res[e.i]);
  let boss = null; if (act < 2 && chunk.length) { boss = chunk.slice().sort((a, b) => b.km - a.km)[0]; chunk.splice(chunk.indexOf(boss), 1); }
  // surtout des entraînements ; quelques épreuves facultatives par étape
  const TPL = [
    [['run', 'run', 'race'], ['run', 'run', 'run'], ['run', 'camp', 'race'], ['run', 'run', 'run'], ['run', 'run', 'run'], ['run', 'run', 'run']],
    [['run', 'run', 'run'], ['run', 'race', 'run'], ['run', 'run', 'run'], ['elite', 'run', 'run'], ['run', 'camp', 'run'], ['run', 'run', 'race']],
    [['run', 'run', 'race'], ['run', 'run', 'run'], ['elite', 'run', 'run'], ['run', 'run', 'run'], ['run', 'camp', 'run'], ['run', 'run', 'run']]
  ][act];
  const AD = typeof crAdapt === 'function' ? safe2(() => crAdapt(C)) || {} : {};
  if (AD.stuck) { let c2 = 0; TPL.forEach(col => col.forEach((t, k) => { if (t === 'race' && !c2) { col[k] = 'camp'; c2 = 1; } })); } // tu bloques : une épreuve imposée de moins, un stage de plus
  if (AD.strong) { let e = 0; [1, 3].forEach(c => { const k = TPL[c].indexOf('run'); if (k >= 0 && e < 2) { TPL[c][k] = 'elite'; e++; } }); }
  const neck = r('nk') < 0.35 ? 3 + Math.floor(r('nkc') * 2) : -1; // goulot : toutes les routes passent par une même case
  const cols = [[{ t: 'start' }]];
  TPL.forEach((tp, c) => {
    let L = tp.slice();
    if (c === neck) L = ['run'];
    else if (r('n' + c) < 0.3) { const j = Math.floor(r('d' + c) * 3); L = L.filter((x, k) => k !== j); }
    L = L.map((t, k) => [t, r('o' + c + k)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    cols.push(L.map(t => ({ t })));
  });
  cols.push([act < 2 ? { t: 'boss', ev: boss ? boss.i : null } : { t: 'final', ev: fin ? fin.i : null }]);
  const kinds = Object.keys(CMRUN).filter(k => k !== 'longue'), W = kinds.map(k => (AD.weak || []).includes(k) ? 3 : 1);
  const wpick = (x, avoid) => { const ks = kinds.map((k, j) => avoid.includes(k) ? 0 : W[j]), tot = ks.reduce((a, b) => a + b, 0); let u = x * tot; for (let j = 0; j < kinds.length; j++) { u -= ks[j]; if (u <= 0 && ks[j]) return kinds[j]; } return kinds[0]; };
  cols.forEach((L, c) => { let lg = false; L.forEach((n, k) => {
    n.id = c + '-' + k;
    if (n.t === 'race' || n.t === 'elite') { const e = chunk.shift(); if (e) n.ev = e.i; else n.t = 'run'; }
    if (n.t === 'boss' && n.ev == null) n.t = 'run';
    if (n.t === 'run') { n.kind = wpick(r('kd' + c + k), L.filter(o => o !== n && o.kind).map(o => o.kind)); if (!lg && (c === 3 || c >= 5) && r('lg' + c + k) < 0.6) { n.kind = 'longue'; lg = true; } const L2 = CMRUN[n.kind][2]; n.lib = L2[Math.floor(r('lib' + c + k) * L2.length)]; }
    if (n.t === 'camp') n.camp = CCAMP[Math.floor(r('cp' + c) * CCAMP.length)].id;
    n.x = c / (cols.length - 1); n.y = (k + 1) / (L.length + 1) + (r('y' + c + k) - 0.5) * 0.06; n.l = [];
  }); });
  for (let c = 0; c < cols.length - 1; c++) {
    const A = cols[c], B = cols[c + 1], a = A.length, b = B.length, has = new Set();
    A.forEach((n, j) => { const base = a === 1 ? null : j * (b - 1) / (a - 1);
      const T = base == null ? B.map((_, k) => k) : [Math.round(base)];
      if (base != null && r('l' + c + j) < 0.45) { const alt = Math.round(base) === Math.floor(base) ? Math.ceil(base + 0.01) : Math.floor(base); if (alt >= 0 && alt < b && !T.includes(alt)) T.push(alt); }
      T.forEach(k => { n.l.push(B[k].id); has.add(k); }); });
    B.forEach((m, k) => { if (!has.has(k)) { const j = a === 1 ? 0 : Math.round(k * (a - 1) / Math.max(1, b - 1)); A[j].l.push(m.id); } });
  }
  return { v: 4, s, act, cols, adapt: AD, pos: '0-0', path: ['0-0'], sel: null, form: keep ? keep.form : 0, perks: keep ? keep.perks : [], done: {}, fin: fin ? fin.i : null, restAt: keep && keep.restAt };
}
function crMap(C) {
  if (!C || !C.cur) return null;
  if (!C.cur.map || C.cur.map.s !== C.season || C.cur.map.v < 2) { C.cur.map = crMapBuild(C, 0); crSave(C); }
  const Mg = C.cur.map;
  if (Mg.v < 4) { // seulement des entraînements, des stages et des courses
    const ks = Object.keys(CMRUN).filter(k => k !== 'longue'); let j = 0;
    Mg.cols.forEach(L => L.forEach(n => { if (['event', 'shop', 'rest', 'mentor', 'treasure'].includes(n.t) && !Mg.done[n.id]) { n.t = 'run'; n.kind = ks[j++ % ks.length]; const L2 = CMRUN[n.kind][2]; n.lib = L2[j % L2.length]; delete n.evt; } }));
    if (Mg.sel) { const sn = Mg.cols.flat().find(n => n.id === Mg.sel.id); if (sn && sn.t === 'run' && !sn.since) Mg.sel.since = Mg.sel.since || new Date().toISOString(); }
    Mg.v = 4; crSave(C);
  }
  return C.cur.map;
}
// séance proposée pour une case d'entraînement (plus longue au fil des étapes)
function cmRunSess(M, n) {
  if (typeof trailBuild !== 'function' || !n.lib) return null;
  const T = TRAIL.find(x => x.id === n.lib); if (!T) return null;
  const k = Math.round(T.n[1] + (T.n[0] - T.n[1]) * (0.4 + M.act * 0.3) + (T.n[2] - T.n[0]) * Math.max(0, M.act - 1) * 0.3);
  const b = trailBuild(n.lib, k); return b ? { id: 'p-' + b.id, name: '⛰ ' + b.name, segs: b.segs, why: b.why } : null;
}
const cmNode = (M, id) => { for (const L of M.cols) for (const n of L) if (n.id === id) return n; return null; };
const cmCol = id => +String(id).split('-')[0];
const cmNext = M => { const p = cmNode(M, M.pos); return p ? p.l.map(id => cmNode(M, id)) : []; };
const cmStep = M => cmCol(M.pos);
const cmNodeName = n => n.t === 'run' ? CMRUN[n.kind][0] + ' ' + CMRUN[n.kind][1] : CMT[n.t][0] + ' ' + CMT[n.t][1];

/* ---------- Progression ---------- */
function crMapPick(C, id) {
  const M = crMap(C), n = cmNode(M, id); if (!n || !cmNext(M).includes(n)) return;
  if (isDemo()) toast('Mode démo : la carte n\'est pas enregistrée.');
  M.sel = { id, since: new Date().toISOString() }; crMapFocus = id;
  if (n.t === 'camp') { const cp = CCAMP.find(x => x.id === n.camp); C.camp = { id: cp.id, since: M.sel.since, wid: 'camp-' + cp.id }; }
  crSave(C); crMapRefresh();
}
function crMapClear(C, id, why) {
  const M = crMap(C), n = cmNode(M, id); if (!n) return;
  M.done[id] = new Date().toISOString(); M.pos = id; M.path.push(id); M.sel = null; crMapFocus = null;
  // les épreuves de la colonne qu'on n'a pas prises se courent sans toi
  for (const o of M.cols[cmCol(id)]) if (o !== n && o.ev != null && !C.cur.res[o.ev]) safe(() => crSimEvent(C, o.ev));
  if (n.t === 'final') { for (const e of C.cur.evs) if (!C.cur.res[e.i]) crSimEvent(C, e.i); crNews(C, `👑 Grande finale bouclée : la saison ${C.season} est terminée. Place à la cérémonie !`); }
  else if (n.t === 'boss') { for (const e of C.cur.evs) if (e.i < n.ev && !C.cur.res[e.i] && e.i !== M.fin) crSimEvent(C, e.i);
    C.cur.map = crMapBuild(C, M.act + 1, M); crNews(C, `🏆 Étape ${M.act + 1} bouclée ! Nouvelle carte : Étape ${M.act + 2}, ${CMACT[M.act + 1]}.`); crMapFocus = null; }
  else if (why) crNews(C, why);
  crSave(C);
}
function crPerkGive(C) {
  const M = crMap(C), left = Object.keys(CPERK).filter(k => !M.perks.includes(k)); if (!left.length) return null;
  const k = left[Math.floor(crnd('pk' + C.season + M.path.length) * left.length)]; M.perks.push(k); return k;
}
const cmForm = (M, n) => { M.form = Math.max(0, Math.min(3, (M.form || 0) + n)); };
// étapes d'entraînement et de stage : franchies par tes vraies séances
function crMapSync(C) {
  const M = crMap(C); if (!M || !M.sel) return false; const n = cmNode(M, M.sel.id); if (!n) return false;
  const since = M.sel.since, h = store.get('history', []), ml = safe2(() => musLog()) || [];
  if (n.t === 'run') {
    const minS = n.kind === 'longue' ? 2700 : 900;
    const x = h.find(x => x.date > since && !x.rank && !x.bike && (x.sec || 0) >= minS); // course seulement : ni vélo ni muscu
    if (!x) return false;
    const f = n.kind === 'longue' ? 2 : 1, cash = Math.round((n.kind === 'longue' ? 200 : 130) * CDIV[C.cur.div].cash); C.cash += cash; cmForm(M, f);
    crMapClear(C, n.id, `${cmNodeName(n)} faite (${x.name}) : +${cMoney(cash)} et +${f} forme.`);
    setTimeout(() => safe(() => gamePop(n.kind ? CMRUN[n.kind][0] : '🏃', 'Case franchie', '+' + cMoney(cash) + ' · +' + f + ' forme')), 500); return true;
  }
  if (n.t === 'camp') {
    const ok = !C.camp || h.some(x => x.id === 'camp-' + n.camp && x.date > since); if (!ok) return false;
    if (C.camp && C.camp.id === n.camp) safe(() => crCheckCamp(C));
    crMapClear(C, n.id, '⛺ Étape Stage franchie : le bonus de stage est actif.'); return true;
  }
  return false;
}
function crRunNode(n) {
  if (!ctl.ready) return toast('Connecte d\'abord le tapis (ou lance le mode démo).');
  if (run.w || race.active) return toast('Une séance est déjà en cours.');
  const C = crGet(), M = crMap(C), ev = C.cur.evs.find(e => e.i === n.ev); if (!ev) return;
  const fat = M.perks.includes('frais') || (M.restAt && crFatigue(C) && (C.all || []).every(x => x.date < M.restAt)) ? null : crFatigue(C);
  if (fat && !confirm(`Tu as couru ${fmt1(fat.km)} km il y a peu (${fat.nm}). Récupération conseillée : encore ${fat.left} jour${fat.left > 1 ? 's' : ''}.\nTes points de championnat seront réduits de 25 %. Courir quand même ?`)) return;
  const elite = n.t === 'elite', course = crCourse(ev), d2 = Math.min(CDIV.length - 1, C.cur.div + 1);
  const field = elite && d2 > C.cur.div ? C.cast.filter(c => c.div === d2 && !c.ret) : crField(C), boost = elite && d2 === C.cur.div ? 1.04 : 1;
  const seed = Race.hash('cr' + C.season + ':' + ev.i + n.id) % 1000000;
  const cpus = field.map(c => Race.makeCPU({ id: c.id, name: c.nm, arch: c.arch, color: c.col }, c.v * boost, seed + Race.hash(c.id)));
  const wx = ev.fmt === 'night' ? { ...wxPick('cr' + C.season + ':' + ev.i), tod: 'night' } : wxPick('cr' + C.season + ':' + ev.i);
  const obj = elite ? { k: 'top', x: 8 } : crObj(C, ev);
  const gh = safe2(() => (store.get('evGhost', {}) || {})[crEvKey(ev)]);
  startRace({ kind: 'career', elim: ev.fmt === 'elim', career: { s: C.season, i: ev.i, obj, fat: !!fat, node: n.id, elite, final: n.t === 'final', boss: n.t === 'boss' }, wx, ghostOther: gh && gh.track ? { time: gh.time, track: gh.track, who: 'toi, saison ' + gh.s } : null, title: 'Saison ' + C.season + ' · ' + (elite ? '⭐ Élite · ' : n.t === 'final' ? '👑 Grande finale · ' : n.t === 'boss' ? '🏆 Course d\'étape · ' : '') + ev.nm, course, cpus, ghostKey: course.key, startKmh: clampS(settings.p.race), duel: obj.k === 'rival' ? obj.id : null });
}

/* ---------- Dessin ---------- */
function crMapSVG(C, M) {
  const W = Math.max(960, M.cols.length * 140), H = 400, P = 46, X = n => P + n.x * (W - 2 * P), Y = n => 30 + n.y * (H - 60);
  const mo = new Date().getMonth(), winter = mo <= 2 || mo === 11, bg = winter ? ['#eef5f8', '#dbe9ef'] : ['#eef4e4', '#dce9cf'], tree = winter ? '#2e5d4b' : '#3c7a3a';
  const rnd = k => crnd('deco' + C.season + k), nexts = new Set(cmNext(M).map(n => n.id)), onPath = new Set(M.path);
  let deco = '';
  for (let k = 0; k < 46; k++) { const x = rnd('x' + k) * W, y = rnd('y' + k) * H; if (M.cols.some(L => L.some(n => Math.hypot(X(n) - x, Y(n) - y) < 40))) continue;
    const s = 7 + rnd('s' + k) * 7; deco += `<path d="M${x.toFixed(0)} ${(y - s * 1.6).toFixed(0)} l${s} ${(s * 1.6).toFixed(0)} h${-2 * s} Z" fill="${tree}" opacity=".55"/>`; }
  for (let k = 0; k < 4; k++) { const x = (k + 0.3 + rnd('mx' + k) * 0.4) * W / 4; deco += `<path d="M${x - 70} ${H} L${x} ${H - 70 - rnd('mh' + k) * 30} L${x + 70} ${H} Z" fill="${winter ? '#c9d8e0' : '#c5d6b6'}" opacity=".7"/>`; }
  let links = '';
  M.cols.forEach(L => L.forEach(n => n.l.forEach(id => { const m = cmNode(M, id), walked = onPath.has(n.id) && (onPath.has(id) && M.path.indexOf(id) === M.path.indexOf(n.id) + 1), open = n.id === M.pos && nexts.has(id), sel = M.sel && n.id === M.pos && id === M.sel.id;
    links += `<line x1="${X(n)}" y1="${Y(n)}" x2="${X(m)}" y2="${Y(m)}" stroke="${walked || sel ? '#2f6fd6' : open ? '#2f6fd6' : '#9aa7b1'}" stroke-width="${walked || sel ? 6 : open ? 4 : 3}" ${open && !sel ? 'stroke-dasharray="10 8"' : ''} stroke-linecap="round" opacity="${walked || open || sel ? 1 : 0.45}"/>`; })));
  let nodes = '';
  M.cols.forEach(L => L.forEach(n => {
    const T = n.t === 'run' ? [CMRUN[n.kind][0], CMRUN[n.kind][1], CMT.run[2]] : CMT[n.t], done = !!M.done[n.id] || n.id === '0-0', here = n.id === M.pos, sel = M.sel && M.sel.id === n.id, avail = nexts.has(n.id) && !M.sel, foc = crMapFocus === n.id;
    const r = n.t === 'final' || n.t === 'boss' ? 30 : 23, past = cmCol(n.id) <= cmStep(M) && !here;
    nodes += `<g class="cmN${sel ? ' cmSel' : ''}" data-cmn="${n.id}" opacity="${past && !onPath.has(n.id) ? 0.4 : 1}">
      ${avail || sel ? `<circle class="ring" cx="${X(n)}" cy="${Y(n)}" r="${r + 6}" fill="none" stroke="${T[2]}" stroke-width="5" stroke-opacity=".8"/>` : ''}
      <circle cx="${X(n)}" cy="${Y(n)}" r="${r}" fill="#fff" stroke="${foc ? '#111' : T[2]}" stroke-width="${foc ? 4 : 3}"/>
      <text x="${X(n)}" y="${Y(n) + (n.t === 'final' || n.t === 'boss' ? 9 : 7)}" text-anchor="middle" font-size="${n.t === 'final' || n.t === 'boss' ? 26 : 20}">${T[0]}</text>
      ${done && !here ? `<circle cx="${X(n) + r * 0.7}" cy="${Y(n) - r * 0.7}" r="8" fill="#2f9e66"/><text x="${X(n) + r * 0.7}" y="${Y(n) - r * 0.7 + 4}" text-anchor="middle" font-size="11" fill="#fff">✓</text>` : ''}
      ${here ? `<text x="${X(n)}" y="${Y(n) - r - 8}" text-anchor="middle" font-size="24">🏃</text>` : ''}
      <text x="${X(n)}" y="${Y(n) + r + 17}" text-anchor="middle" font-size="12" font-weight="700" fill="#29343d" stroke="#f4f8fa" stroke-width="4" paint-order="stroke">${n.t === 'start' ? (M.act ? 'Étape ' + (M.act + 1) : 'Départ') : n.t === 'final' ? 'Finale' : T[1]}</text></g>`;
  }));
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Carte de la saison"><defs><linearGradient id="cmBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#cmBg)"/>${deco}${links}${nodes}</svg>`;
}
function crNodeInfo(C, M, n) {
  const T = n.t === 'run' ? [CMRUN[n.kind][0], 'Entraînement · ' + CMRUN[n.kind][1]] : CMT[n.t], ev = n.ev != null ? C.cur.evs.find(e => e.i === n.ev) : null, m = CDIV[C.cur.div].cash;
  const sel = M.sel && M.sel.id === n.id, avail = cmNext(M).includes(n) && !M.sel, done = M.done[n.id], dis = !ctl.ready || run.w || race.active ? 'disabled' : '';
  let d = '', act = '';
  const evTxt = ev ? `<div class="stats">${CCAT[ev.cat][0]} · ${fmt1(toDisp(ev.km))} ${uD()} · ${Math.round(crCourse(ev).dplus)} m D+${C.cur.res[ev.i] && !C.cur.res[ev.i].me ? ' · courue sans toi' : ''}</div>` : '';
  if (n.t === 'start') d = 'Le début de ta saison. Choisis ta première étape parmi les chemins qui partent d\'ici.';
  else if (n.t === 'race') d = `Épreuve du championnat : <b>${esc(ev ? ev.nm : '')}</b>.${evTxt}<div class="stats">🎯 ${esc(crObjTxt(safe2(() => crObj(C, ev)) || { k: 'top', x: 10 }))}</div>`;
  else if (n.t === 'elite') d = `Rivaux de la division supérieure sur <b>${esc(ev ? ev.nm : '')}</b>. Argent doublé et un atout pour la saison.${evTxt}<div class="stats">🎯 Finis dans le top 8</div>`;
  else if (n.t === 'final') d = `La longue course de fin de saison : <b>${esc(ev ? ev.nm : '')}</b>. Points +10 et argent ×1,5.${evTxt}<div class="stats">Sa distance suit ta plus longue sortie du programme.</div>`;
  else if (n.t === 'run') { const K = CMRUN[n.kind], w = cmRunSess(M, n), f = n.kind === 'longue' ? 2 : 1; d = `${K[3]}.${w ? ` Séance proposée : <b>${esc(w.name.replace('⛰ ', ''))}</b> (${fmtDur(w.segs.reduce((a, x) => a + x.d, 0))}).<div class="stats">💡 ${esc(w.why)}</div>` : ''}<div class="stats">N'importe quelle course de ${n.kind === 'longue' ? '45' : '15'} min et plus la franchit aussi, y compris ta séance du programme (pas le vélo ni la muscu). +${cMoney((n.kind === 'longue' ? 200 : 130) * m)} et +${f} forme.</div>`; }
  else if (n.t === 'boss') d = `La course qui clôt l'étape : <b>${esc(ev ? ev.nm : '')}</b>. Points +5 et argent ×1,25, puis place à l'étape suivante.${evTxt}`;
  else if (n.t === 'camp') { const cp = CCAMP.find(x => x.id === n.camp); d = `Stage gratuit : <b>${esc(cp.nm)}</b>, une séance guidée sur le tapis. ${esc(cp.why)}.`; }
  if (sel) {
    if (['race', 'elite', 'final', 'boss'].includes(n.t)) act = `<button class="primary" data-cmgo="run" ${dis}>▶ Courir</button>`;
    else if (n.t === 'run') { const w = cmRunSess(M, n), nt = safe2(() => nextTapisSession()); act = (w ? `<button class="primary" data-cmgo="lib" ${dis}>Démarrer « ${esc(w.name.replace('⛰ ', ''))} »</button>` : '') + (nt && nt.s && nt.off === 0 ? `<button data-cmgo="train" ${dis}>Ou ta séance du jour : ${esc(nt.s.title)}</button>` : ''); }
    else if (n.t === 'camp') act = `<button class="primary" data-cmgo="camp" ${dis}>Faire le stage</button>`;
    act += '<button data-cmgo="back">Changer de route</button>';
  } else if (avail) act = `<button class="primary" data-cmpick="${n.id}">Prendre cette route</button>`;
  const st = done ? '<span class="stats" style="color:#2f9e66">✓ franchie</span>' : sel ? '<span class="stats" style="color:var(--acc)">● case en cours</span>' : avail ? '<span class="stats">disponible</span>' : '';
  return `<div class="cmInfo"><h4>${T[0]} ${T[1]} ${st}</h4><div class="stats" style="color:var(--tx)">${d}</div>${act ? `<div class="row">${act}</div>` : ''}</div>`;
}
function crMapHTML(C) {
  const M = crMap(C); if (!M) return '';
  safe(() => crMapSync(C));
  const opts = cmNext(M), sel = M.sel && cmNode(M, M.sel.id), foc = cmNode(M, crMapFocus) || sel || (opts.length === 1 ? opts[0] : null);
  const steps = M.cols.length - 1, at = cmStep(M), actTxt = `Étape ${M.act + 1} sur 3 · ${CMACT[M.act]} · case ${at} sur ${steps}`;
  const chips = !M.sel && opts.length > 1 ? `<div class="cmChips">${opts.map(n => `<button data-cmn="${n.id}" class="${crMapFocus === n.id ? 'on' : ''}">${cmNodeName(n)}</button>`).join('')}</div>` : '';
  const perks = M.perks.length ? ' · ' + M.perks.map(k => CPERK[k][0] + ' ' + CPERK[k][1]).join(', ') : '';
  const ad = M.adapt || {}, adTxt = [ad.weak && ad.weak.length ? '🎯 Ta carte insiste sur : ' + ad.weak.map(k => CMRUN[k][0] + ' ' + CMRUN[k][1]).join(', ') + (ad.why ? ' (' + ad.why + ')' : '') : '', ad.stuck ? '⛺ Tu es dans cette division depuis ' + ad.stuck + ' saisons : une épreuve imposée de moins et un stage de plus.' : '', ad.strong ? '⭐ Tu domines : plus d\'élites sur ta route.' : ''].filter(Boolean);
  return `<div class="stats" style="margin-top:4px">${actTxt} · 💪 Forme ${M.form || 0}/3${perks}</div>${adTxt.map(x => `<div class="stats" style="margin-top:2px">${esc(x)}</div>`).join('')}
    ${sel ? '' : opts.length ? '<div class="stats" style="margin-top:4px">Choisis ta route : touche une case cerclée sur la carte.</div>' : ''}${chips}
    <div class="cmWrap" id="cmWrap">${crMapSVG(C, M)}</div>
    <div class="cmLeg">${Object.values(CMRUN).map(K => `<span>${K[0]} ${K[1]}</span>`).join('')}${['race', 'elite', 'boss', 'final', 'camp'].map(k => `<span>${CMT[k][0]} ${CMT[k][1]}</span>`).join('')}</div>
    ${foc ? crNodeInfo(C, M, foc) : ''}`;
}
function crMapCardHTML(C) {
  const M = crMap(C); if (!M) return '';
  return `<div class="gcard gwide gnext cmCard"><div class="glabel">🗺 Saison ${C.season} · Étape ${M.act + 1} sur 3 · ${CDIV[C.cur.div].ic} Division ${CDIV[C.cur.div].nm}</div>${crMapHTML(C)}</div>`;
}
function crMapScroll() { document.querySelectorAll('.cmWrap').forEach(w => { const C = crGet(), M = C.cur.map; if (!M) return; const svg = w.querySelector('svg'); if (!svg) return; const W = +svg.getAttribute('width'), x = 46 + cmStep(M) / (M.cols.length - 1) * (W - 92); w.scrollLeft = Math.max(0, x - w.clientWidth * 0.35); }); }
function crMapRefresh() { safe(renderHome); safe(renderRaces); safe(renderProgram); setTimeout(crMapScroll, 0); }

/* ---------- Interactions (délégation) ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-cmn],[data-cmpick],[data-cmgo],[data-cmmap]'); if (!t) return;
  const C = crGet(), M = crMap(C); if (!M) return;
  if (t.dataset.cmmap != null) { goTab('car'); setTimeout(() => { const c = document.querySelector('.cmCard'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); crMapScroll(); }, 80); return; }
  if (t.dataset.cmn) { crMapFocus = t.dataset.cmn; const wraps = [...document.querySelectorAll('.cmWrap')].map(w => w.scrollLeft); crMapRefresh(); setTimeout(() => document.querySelectorAll('.cmWrap').forEach((w, k) => { if (wraps[k] != null) w.scrollLeft = wraps[k]; }), 0); return; }
  if (t.dataset.cmpick) return crMapPick(C, t.dataset.cmpick);
  const g = t.dataset.cmgo, n = M.sel && cmNode(M, M.sel.id); if (!n) return;
  if (g === 'back') { if (n.t === 'camp' && C.camp && C.camp.id === n.camp && !C.camp.paid) C.camp = null; M.sel = null; crSave(C); return crMapRefresh(); }
  if (g === 'run') return crRunNode(n);
  if (g === 'train') { const nt = safe2(() => nextTapisSession()); if (nt && nt.s) startWorkout(nt.s); return; }
  if (g === 'lib') { const w = cmRunSess(M, n); if (w) startWorkout(w); return; }
  if (g === 'camp') { const cp = CCAMP.find(x => x.id === n.camp); return startWorkout({ id: 'camp-' + cp.id, name: cp.nm, segs: crCampSegs(cp.id) }); }
});

/* ---------- Branchements dans la carrière existante ---------- */
(function () {
  // nouvelle saison : nouvelle carte
  extend('crStartSeason', 'nouvelle saison : nouvelle carte', function (ss0, C) { const r = ss0(); safe(() => { C.cur.map = crMapBuild(C); }); return r; });
  // les courses se lancent depuis la carte
  extend('crRun', 'carte : les épreuves se lancent depuis leur case', function (run0, i) {
    const C = crGet(), M = crMap(C), n = M && M.sel && cmNode(M, M.sel.id);
    if (n && n.ev === i && ['race', 'elite', 'final', 'boss'].includes(n.t)) return crRunNode(n);
    if (M) { crTab = 'map'; toast('🗺 Choisis d\'abord cette épreuve comme étape sur la carte de la saison.', 4500); return crMapRefresh(); }
    return run0();
  });
  extend('crSkip', "carte : pas de saut d'épreuve (elles se courent sans toi)", function (sk0) { if (crGet().cur.map) return toast('🗺 Sur la carte, les épreuves que tu ne prends pas se courent sans toi.'); return sk0(); });
  // fatigue effacée par une étape Repos
  extend('crFatigue', 'carte : fatigue effacée par une ancienne case Repos', function (fa0, C) { const f = fa0(), M = C && C.cur && C.cur.map; if (f && M && M.restAt && (C.all || []).every(x => x.date < M.restAt)) return null; return f; });
  // fin d'une course de la carte : forme, atouts, élite, finale
  extend('careerFinish', "carte : forme, atouts, élite, course d'étape, finale", function (cf0, rows, me, myTime) {
    const k = race.o && race.o.career; let html = cf0();
    if (!k || !k.node || isDemo()) return html;
    const C = crGet(), M = C.cur.map, r = C.cur.res[k.i]; if (!M || !r || !r.me) return html;
    const notes = []; let pts = r.me.pts, cash = 0;
    const ev = C.cur.evs.find(e => e.i === k.i), crs = safe2(() => crCourse(ev));
    const form = Math.max(M.form || 0, M.perks.includes('pret') ? 1 : 0);
    if (form) { const a = Math.round(pts * 0.05 * form); pts += a; notes.push(`💪 Forme ${form}/3 : +${a} pts`); M.form = 0; }
    if (M.perks.includes('grimpeur') && crs && crs.dplus / Math.max(1, ev.km) >= 25) { const a = Math.round(pts * 0.15); pts += a; notes.push('⛰ Atout Grimpeur : +' + a + ' pts'); }
    if (M.perks.includes('tresor')) { const a = Math.round(r.me.cash * 0.25); cash += a; notes.push('💰 Atout Trésor : +' + cMoney(a)); }
    if (k.elite) { cash += r.me.cash; const pk = crPerkGive(C); notes.push('⭐ Élite : argent doublé' + (pk ? ' et atout ' + CPERK[pk][0] + ' ' + CPERK[pk][1] + ' (' + CPERK[pk][2] + ')' : '')); }
    if (k.boss) { cash += Math.round(r.me.cash * 0.25); pts += 5; notes.push('🏆 Course d\'étape : +5 pts et argent ×1,25. Une nouvelle carte t\'attend.'); }
    if (k.final) { cash += Math.round(r.me.cash * 0.5); pts += 10; if (M.perks.includes('finisseur')) { const a = Math.round(pts * 0.2); pts += a; notes.push('🏁 Atout Finisseur : +' + a + ' pts'); } notes.push('👑 Grande finale : +10 pts et argent ×1,5'); }
    r.me.pts = pts; r.me.cash += cash; C.cash += cash;
    crMapClear(C, k.node);
    if (notes.length) html += `<div class="rbox" style="padding:10px 12px;margin:8px 0;background:#ffffff08"><b>🗺 Carte de la saison</b>${notes.map(n => `<div class="stats" style="color:var(--tx)">${esc(n)}</div>`).join('')}</div>`;
    return html;
  });
  // accueil : la carte remplace la carte « prochaine épreuve »
  extend('renderHome', "carte de la saison sur l'accueil Carrière", function (rh0) {
    safe(() => { const C = crGet(); if (crMapSync(C)) {} });
    const r = rh0();
    safe(() => { const C = crGet(); if (crNext(C) == null) return; const top = $('gTop'), g = top && top.querySelector('.gnext:not(.cmCard)'); if (g) { g.outerHTML = crMapCardHTML(C); setTimeout(crMapScroll, 0); } });
    return r;
  });
  // programme : où tu en es sur la carte
  extend('renderProgram', 'où tu en es sur la carte, dans Programme', function (rp0) {
    const r = rp0();
    safe(() => {
      const C = crGet(); if (!C.cur || crNext(C) == null) return; const M = crMap(C); if (!M) return;
      let el = $('cmMini'); const ref = $('aiCard') || $('planHead'); if (!ref) return;
      if (!el) { el = document.createElement('div'); el.id = 'cmMini'; ref.parentNode.insertBefore(el, ref); }
      const n = M.sel && cmNode(M, M.sel.id), opts = cmNext(M);
      const txt = n ? (n.t === 'run' ? 'Case en cours : ' + cmNodeName(n) + '. Ta prochaine course (ou la séance proposée) la franchit.' : n.t === 'camp' ? 'Case en cours : ⛺ stage à faire sur le tapis.' : 'Case en cours : ' + cmNodeName(n) + '.') : 'Choisis ta prochaine case : ' + opts.map(cmNodeName).join(', ') + '.';
      el.innerHTML = `<div class="card" style="margin-bottom:10px;display:flex;gap:10px;align-items:center"><span style="font-size:24px">🗺</span><div style="flex:1"><b>Saison ${C.season} · étape ${M.act + 1} sur 3 · case ${cmStep(M)} sur ${M.cols.length - 1}</b><div class="stats" style="font-size:13px">${esc(txt)}</div></div><button data-cmmap>Voir la carte</button></div>`;
    });
    return r;
  });
})();
// onglet de la carrière : la carte en premier
crTab = 'map';
safe(() => { renderAll(); });

/* PeakRun · Carte de saison */
/* ================= Carte de saison = le programme d'entraînement =================
   Chaque saison est une carte à embranchements : à chaque case tu choisis ta prochaine séance
   (course, muscu, stage, épreuve) jusqu'à la grande finale, une longue course.
   Les séances proposées viennent du plan de Claude s'il y en a un, sinon du catalogue de trail,
   à la durée de ton profil. Les épreuves que tu ne prends pas se courent sans toi. Le pilotage du tapis ne change pas. */
const CMT = {
  start: ['🏠', 'Départ', '#7d8a96'], race: ['🏁', 'Épreuve', '#2f6fd6'], elite: ['⭐', 'Élite', '#d6a21f'], run: ['🏃', 'Entraînement', '#2f9e66'], mus: ['🏋️', 'Muscu', '#c46a1d'], test: ['⏱', 'Test', '#0f7c8c'], boss: ['🏆', 'Course d\'étape', '#8e44ad'],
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
function crFinaleKm() { // la longue course de fin de saison : la distance de ton objectif, sinon la plus longue sortie du programme
  const gk = safe2(() => { const R = store.get('aiReq', {}) || {}, q = store.get('quest', null) || {}; const m = /(\d{1,2}(?:[.,]\d)?)\s*km/i.exec((R.req || '') + ' ' + (q.goalText || '')); return m ? +m[1].replace(',', '.') : 0; });
  if (gk >= 5 && cmGoal()) return Math.max(10, Math.min(42, gk));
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
  const cand = evs.filter(e => e.km >= Math.min(20, tgt * 0.9) && e.fmt === 'std'), fin = keep && keep.fin != null ? evs.find(e => e.i === keep.fin) : (cand.length ? cand : evs).slice().sort((a, b) => Math.abs(a.km - tgt) - Math.abs(b.km - tgt))[0];
  const rest = evs.filter(e => e !== fin), sz = [4, 4, rest.length - 8], chunk = rest.slice(sz.slice(0, act).reduce((a, b) => a + b, 0), sz.slice(0, act + 1).reduce((a, b) => a + b, 0)).filter(e => !C.cur.res[e.i]);
  let boss = null; if (act < 2 && chunk.length) { boss = chunk.slice().sort((a, b) => b.km - a.km)[0]; chunk.splice(chunk.indexOf(boss), 1); }
  // chaque colonne = une séance : surtout de la course, de la muscu au choix, quelques épreuves facultatives
  const PH = cmPhase(act);
  const TPL = PH === 'taper' ? [['run', 'run'], ['run', 'mus'], ['run', 'run', 'race'], ['run', 'mus'], ['run', 'run']] : [
    [['run', 'run', 'race'], ['run', 'mus', 'run'], ['run', 'run', 'mus'], ['run', 'camp', 'race'], ['mus', 'run', 'run'], ['run', 'run', 'run'], ['run', 'mus', 'run'], ['run', 'run', 'run']],
    [['run', 'mus', 'run'], ['run', 'race', 'run'], ['mus', 'run', 'run'], ['elite', 'run', 'mus'], ['run', 'run', 'run'], ['run', 'camp', 'mus'], ['run', 'run', 'run'], ['run', 'run', 'race']],
    [['run', 'run', 'race'], ['mus', 'run', 'run'], ['elite', 'run', 'mus'], ['run', 'run', 'run'], ['run', 'mus', 'camp'], ['run', 'run', 'run'], ['mus', 'run', 'run'], ['run', 'run', 'run']]
  ][act];
  if (PH !== 'taper') TPL.unshift(['test']); // chaque étape commence par un test de référence
  const AD = typeof crAdapt === 'function' ? safe2(() => crAdapt(C)) || {} : {};
  if (AD.stuck) { let c2 = 0; TPL.forEach(col => col.forEach((t, k) => { if (t === 'race' && !c2) { col[k] = 'camp'; c2 = 1; } })); } // tu bloques : une épreuve imposée de moins, un stage de plus
  if (AD.strong) { let e = 0; [1, 3].forEach(c => { const k = TPL[c].indexOf('run'); if (k >= 0 && e < 2) { TPL[c][k] = 'elite'; e++; } }); }
  const neck = r('nk') < 0.35 ? 3 + Math.floor(r('nkc') * 2) : -1; // goulot : toutes les routes passent par une même case
  const cols = [[{ t: 'start' }]];
  TPL.forEach((tp, c) => {
    let L = tp.slice();
    if (c === neck) L = ['run'];
    else if (L.length > 2 && r('n' + c) < 0.3) { const j = Math.floor(r('d' + c) * 3); L = L.filter((x, k) => k !== j); }
    L = L.map((t, k) => [t, r('o' + c + k)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    cols.push(L.map(t => ({ t })));
  });
  cols.push([act < 2 ? { t: 'boss', ev: boss ? boss.i : null } : { t: 'final', ev: fin ? fin.i : null }]);
  const PK = cmPlanKinds(), kinds = Object.keys(CMRUN).filter(k => k !== 'longue'), W = kinds.map(k => ((AD.weak || []).includes(k) ? 3 : 1) * (PK ? 0.3 + 3 * (PK[k] || 0) : 1) * ((CMPH[PH] || CMPH.base).w[k] || 1)); // plan de Claude et phase orientent les cases
  let nm = act * 3; const MR = (CMPH[PH] || CMPH.base).mus;
  const wpick = (x, avoid) => { const ks = kinds.map((k, j) => avoid.includes(k) ? 0 : W[j]), tot = ks.reduce((a, b) => a + b, 0); let u = x * tot; for (let j = 0; j < kinds.length; j++) { u -= ks[j]; if (u <= 0 && ks[j]) return kinds[j]; } return kinds[0]; };
  cols.forEach((L, c) => { let lg = false; L.forEach((n, k) => {
    n.id = c + '-' + k;
    if (n.t === 'race' || n.t === 'elite') { const e = chunk.shift(); if (e) n.ev = e.i; else n.t = 'run'; }
    if (n.t === 'boss' && n.ev == null) n.t = 'run';
    if (n.t === 'run') { n.kind = wpick(r('kd' + c + k), L.filter(o => o !== n && o.kind).map(o => o.kind)); if (!lg && PH !== 'taper' && (c === 4 || c === 7) && r('lg' + c + k) < 0.7) { n.kind = 'longue'; lg = true; } const L2 = CMRUN[n.kind][2]; n.lib = L2[Math.floor(r('lib' + c + k) * L2.length)]; }
    if (n.t === 'run' && typeof cmChalFor === 'function' && r('ch' + c + k) < 0.2) { const L3 = cmChalFor(n.kind); n.ch = L3[Math.floor(r('chk' + c + k) * L3.length)]; }
    if (n.t === 'mus') n.mus = MR[nm++ % MR.length];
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
  return { v: 5, s, act, ph: PH, cols, adapt: AD, pos: '0-0', path: ['0-0'], sel: null, form: keep ? keep.form : 0, perks: keep ? keep.perks : [], done: {}, fin: fin ? fin.i : null, restAt: keep && keep.restAt };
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
  if (Mg.v < 5) { // la muscu entre dans la carte : une case au choix dans une colonne sur deux devant toi
    const at = cmCol(Mg.pos) + (Mg.sel ? 1 : 0); let j = Mg.act * 3;
    Mg.cols.forEach((L, c) => { if (c <= at || c % 2 || L.length < 2 || L.some(n => n.t === 'boss' || n.t === 'final')) return;
      const n = L.find(x => x.t === 'run' && x.kind !== 'longue' && !Mg.done[x.id]); if (n) { n.t = 'mus'; n.mus = CMMUS[j++ % CMMUS.length]; delete n.kind; delete n.lib; } });
    Mg.v = 5; crSave(C);
  }
  return C.cur.map;
}
// effort de chaque case : alterner dur et facile rapporte de la forme
const CMEFF = { facile: ['#2f9e66', 'Facile'], modere: ['#d6a21f', 'Modéré'], dur: ['#c0392b', 'Dur'] };
function cmEff(n) {
  if (!n) return null;
  if (n.t === 'run') return { facile: 'facile', longue: 'modere', vallons: 'modere', cotes: 'dur', fract: 'dur', seuil: 'dur' }[n.kind] || 'modere';
  if (n.t === 'mus') return /^(jtrail|jforce|plyo)$/.test(n.mus) ? 'dur' : 'facile';
  if (n.t === 'camp') return 'modere';
  if (n.t === 'start') return null;
  return 'dur'; // test et épreuves
}
// défis facultatifs sur certaines cases : un bonus, jamais un blocage
const CMCH = {
  nopause: ['⏸', 'Sans pause', 'fais toute la séance sans la mettre en pause'],
  full: ['✅', 'Jusqu\'au bout', 'termine la séance sans jamais baisser la vitesse'],
  plus: ['⏫', 'Un cran plus vite', 'après 5 min, monte de 0,3 km/h ou plus et garde-le jusqu\'à la fin'],
  incl: ['⛰', 'Plus raide', 'après 5 min, ajoute 1 % d\'inclinaison ou plus et garde-le jusqu\'à la fin'],
  hr: ['❤', 'Cœur calme', 'garde ton pouls moyen sous 80 % de ton seuil (ceinture cardio)']
};
function cmChalFor(kind) {
  const L = ['nopause', 'full'];
  if (['facile', 'longue', 'seuil'].includes(kind)) L.push('plus');
  if (['cotes', 'vallons'].includes(kind)) L.push('incl');
  if (['facile', 'longue'].includes(kind) && (store.get('history', []) || []).some(x => x.hr && Date.now() - Date.parse(x.date) < 30 * 864e5) && hrCfg().cap) L.push('hr');
  return L;
}
// séances de muscu proposées sur la carte (rotation), remplacées par celles du plan de Claude quand il en a
const CMMUS = ['jtrail', 'haut', 'jforce', 'haut2'];
// phases vers ton objectif (date du profil ou du plan de Claude) ; sans date, une par étape
const CMPH = {
  base: { nm: 'Base', txt: 'endurance et force générale', w: { facile: 1.5, cotes: 1.3, vallons: 1, seuil: 0.7, fract: 0.5 }, mus: ['jforce', 'haut', 'jtrail', 'haut2'] },
  force: { nm: 'Force', txt: 'côtes et puissance', w: { cotes: 1.6, fract: 1.3, seuil: 1, facile: 1, vallons: 0.8 }, mus: ['jtrail', 'haut', 'jforce', 'haut2'] },
  spec: { nm: 'Spécifique', txt: 'l\'effort de ta course : vallons et seuil', w: { vallons: 1.6, seuil: 1.4, fract: 1, cotes: 1, facile: 1 }, mus: ['jtrail', 'plyo', 'haut', 'core'] },
  taper: { nm: 'Affûtage', txt: 'moins de volume, on garde du rythme', w: { facile: 2, fract: 0.7, seuil: 0.6, cotes: 0.5, vallons: 0.5 }, mus: ['haut', 'core', 'mobi'] }
};
function cmGoal() { const d = safe2(() => typeof aiGoalDate === 'function' ? aiGoalDate() : (store.get('quest', null) || {}).goalDate); const t = d ? Date.parse(d + 'T12:00') : NaN; return isNaN(t) ? null : t; }
function cmPhase(act) {
  const g = cmGoal(), W = g ? (g - Date.now()) / (7 * 864e5) : null;
  if (W == null || W < 0) return ['base', 'force', 'spec'][act] || 'spec';
  return W <= 2 ? 'taper' : W <= 5 ? 'spec' : W <= 12 ? 'force' : 'base';
}
// type d'une séance du plan de Claude, dans les familles de la carte
function cmKindOf(s) {
  const t = s.type, x = (s.title || '') + ' ' + (s.detail || '');
  if (t === 'longue') return 'longue';
  if (t === 'interval') return /seuil|tempo|allure|soutenu/i.test(x) ? 'seuil' : 'fract';
  if (t === 'dplus') return /vallon|relance|rouleu/i.test(x) ? 'vallons' : 'cotes';
  if (t === 'course') return 'seuil';
  return 'facile';
}
// séances à venir du plan de Claude (cette semaine et les suivantes), pas encore faites
function cmPlanSess(weeks = 2) {
  if (!PLAN || PLAN.kind !== 'ai') return [];
  const out = [];
  for (let w = Math.max(1, todayWK.w); w < todayWK.w + weeks && w <= PLAN.WEEKS; w++) for (let k = 0; k < 7; k++) {
    if (w === todayWK.w && k < todayWK.k - 2) continue;
    const x = PLAN.session(w, k); if (x && !done[x.id] && (x.segs || x.mus)) out.push(x);
  }
  return out;
}
function cmPlanKinds() { // part de chaque famille dans le plan de Claude des 4 prochaines semaines
  const L = cmPlanSess(4).filter(x => x.segs && x.type !== 'longue'); if (!L.length) return null;
  const o = {}; L.forEach(x => { const k = cmKindOf(x); o[k] = (o[k] || 0) + 1 / L.length; }); return o;
}
const cmMaxMin = () => { const q = safe2(() => store.get('quest', null)); return Math.max(20, (q && q.maxMin) || 60); };
// séance proposée pour une case d'entraînement : celle du plan de Claude, sinon le catalogue à la durée de ton profil (plus longue au fil des étapes)
function cmRunSess(M, n) {
  const ps = cmPlanSess().find(x => x.segs && cmKindOf(x) === n.kind);
  if (ps) return { id: ps.id, name: ps.title, segs: ps.segs, why: String(ps.note || ps.why || '').replace(/^💡 /, '') || CMRUN[n.kind][3], plan: true, cmKind: n.kind };
  if (typeof trailBuild !== 'function' || !n.lib) return null;
  const T = TRAIL.find(x => x.id === n.lib); if (!T) return null;
  const f = (n.kind === 'longue' ? Math.min(1, 0.7 + 0.15 * M.act) : Math.min(0.85, 0.5 + 0.15 * M.act)) * (M.ph === 'taper' ? 0.6 : 1), lim = Math.max(20 * 60, cmMaxMin() * 60 * f);
  let k = T.n[2], b = trailBuild(n.lib, k);
  while (b && k > T.n[1] && b.segs.reduce((a, x) => a + x.d, 0) > lim) b = trailBuild(n.lib, --k);
  return b ? { id: 'p-' + b.id, name: '⛰ ' + b.name, segs: b.segs, why: b.why, cmKind: n.kind } : null;
}
// séance de muscu d'une case : la prochaine du plan de Claude, sinon celle de la case
function cmMusSess(M, n) {
  if (typeof MSESS === 'undefined') return null;
  const ps = cmPlanSess().find(x => x.mus && MSESS.some(m => m.id === x.mus));
  return MSESS.find(m => m.id === (ps ? ps.mus : n.mus)) || MSESS[0];
}
const cmNode = (M, id) => { for (const L of M.cols) for (const n of L) if (n.id === id) return n; return null; };
const cmCol = id => +String(id).split('-')[0];
const cmNext = M => { const p = cmNode(M, M.pos); return p ? p.l.map(id => cmNode(M, id)) : []; };
const cmStep = M => cmCol(M.pos);
const cmNodeName = n => n.t === 'run' ? CMRUN[n.kind][0] + ' ' + CMRUN[n.kind][1] : n.t === 'mus' ? '🏋️ ' + cmMusName(n) : n.t === 'test' ? '⏱ Test 12 min' : CMT[n.t][0] + ' ' + CMT[n.t][1];
const CMMUSN = { jtrail: 'Jambes trail', jforce: 'Jambes force', haut: 'Haut du corps', haut2: 'Haut du corps B', plyo: 'Explosivité', core: 'Gainage', mobi: 'Mobilité' };
const cmMusName = n => CMMUSN[n.mus] || 'Muscu';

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
  if (n.t === 'run' || n.t === 'test') {
    const minS = n.kind === 'longue' ? 2700 : 900, hs = h.filter(x => x.date > since && !x.rank && !x.bike && (x.sec || 0) >= minS);
    const x = n.t === 'test' ? hs.find(x => x.id === 'cm-test') : hs[hs.length - 1]; // course seulement : ni vélo ni muscu
    if (!x) return false;
    safe(() => cmAug(x, h));
    const st = x.st || (x.est ? 2 : 1), lg = n.kind === 'longue', f = lg ? 2 : 1, m = CDIV[C.cur.div].cash;
    let cash = Math.round([0, 70, 110, 160][st] * (lg ? 1.5 : 1) * m); const notes = [];
    if (n.ch && (x.chs || []).includes(n.ch)) { const b = Math.round(120 * m); cash += b; cmForm(M, 1); notes.push(`🎯 Défi « ${CMCH[n.ch][1]} » réussi : +${cMoney(b)} et +1 forme`); }
    else if (n.ch) notes.push(`🎯 Défi « ${CMCH[n.ch][1]} » manqué`);
    if (n.t === 'test') notes.push(x.test ? `⏱ ${fmt1(toDisp(x.test))} ${uS()} sur 12 min` + (x.testF && Math.abs(x.testF - 1) >= 0.01 ? ` : allures ${x.testF > 1 ? '+' : ''}${Math.round((x.testF - 1) * 100)} %` : ' : allures confirmées') : '⏱ Test incomplet : allures inchangées');
    C.cash += cash; cmForm(M, f);
    crMapClear(C, n.id, `${cmNodeName(n)} faite${n.t === 'test' ? '' : ' (' + x.name + ')'} : ${'★'.repeat(st)}${'☆'.repeat(3 - st)}, +${cMoney(cash)} et +${f} forme.${notes.length ? ' ' + notes.join('. ') + '.' : ''}`);
    setTimeout(() => safe(() => gamePop(n.t === 'test' ? '⏱' : CMRUN[n.kind][0], '★'.repeat(st) + '☆'.repeat(3 - st), '+' + cMoney(cash) + ' · +' + f + ' forme' + (notes.length ? ' · ' + notes[0] : ''))), 500); return true;
  }
  if (n.t === 'mus') {
    const L = safe2(() => musLog()) || [], x = L.find(x => x.date > since && x.id !== 'pilates' && (x.sets || 0) > 0); if (!x) return false;
    const pr = safe2(() => musPRs(x, L)) || [], m = CDIV[C.cur.div].cash, cash = Math.round((110 + 40 * pr.length) * m); C.cash += cash; cmForm(M, 1);
    const prT = pr.length ? ` 🏅 ${pr.length} record${pr.length > 1 ? 's' : ''} (${pr.slice(0, 3).map(id => typeof MX !== 'undefined' && MX[id] ? MX[id].nm : id).join(', ')}) : Puissance en hausse.` : '';
    crMapClear(C, n.id, `🏋️ Muscu faite (${x.name}) : +${cMoney(cash)} et +1 forme.${prT}`);
    setTimeout(() => safe(() => gamePop('🏋️', pr.length ? '🏅 ' + pr.length + ' record' + (pr.length > 1 ? 's' : '') : 'Case franchie', '+' + cMoney(cash) + ' · +1 forme')), 500); return true;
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
  const W = Math.max(960, M.cols.length * 120), H = 380, P = 62, X = n => P + n.x * (W - 2 * P), Y = n => 30 + n.y * (H - 60);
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
    const T = n.t === 'run' ? [CMRUN[n.kind][0], CMRUN[n.kind][1], CMT.run[2]] : n.t === 'mus' ? ['🏋️', cmMusName(n), CMT.mus[2]] : n.t === 'test' ? ['⏱', 'Test 12 min', CMT.test[2]] : CMT[n.t], done = !!M.done[n.id] || n.id === '0-0', here = n.id === M.pos, sel = M.sel && M.sel.id === n.id, avail = nexts.has(n.id) && !M.sel, foc = crMapFocus === n.id;
    const r = n.t === 'final' || n.t === 'boss' ? 30 : 23, past = cmCol(n.id) <= cmStep(M) && !here;
    nodes += `<g class="cmN${sel ? ' cmSel' : ''}" data-cmn="${n.id}" opacity="${past && !onPath.has(n.id) ? 0.4 : 1}">
      ${avail || sel ? `<circle class="ring" cx="${X(n)}" cy="${Y(n)}" r="${r + 6}" fill="none" stroke="${T[2]}" stroke-width="5" stroke-opacity=".8"/>` : ''}
      <circle cx="${X(n)}" cy="${Y(n)}" r="${r}" fill="#fff" stroke="${foc ? '#111' : T[2]}" stroke-width="${foc ? 4 : 3}"/>
      <text x="${X(n)}" y="${Y(n) + (n.t === 'final' || n.t === 'boss' ? 9 : 7)}" text-anchor="middle" font-size="${n.t === 'final' || n.t === 'boss' ? 26 : 20}">${T[0]}</text>
      ${done && !here ? `<circle cx="${X(n) + r * 0.7}" cy="${Y(n) - r * 0.7}" r="8" fill="#2f9e66"/><text x="${X(n) + r * 0.7}" y="${Y(n) - r * 0.7 + 4}" text-anchor="middle" font-size="11" fill="#fff">✓</text>` : ''}
      ${here ? `<text x="${X(n)}" y="${Y(n) - r - 8}" text-anchor="middle" font-size="24">🏃</text>` : ''}
      ${cmEff(n) && !done ? `<circle cx="${X(n) - r * 0.72}" cy="${Y(n) + r * 0.72}" r="6" fill="${CMEFF[cmEff(n)][0]}" stroke="#fff" stroke-width="2"/>` : ''}
      ${n.ch && !done ? `<text x="${X(n) + r * 0.78}" y="${Y(n) + r * 0.95}" text-anchor="middle" font-size="14">🎯</text>` : ''}
      <text x="${X(n)}" y="${Y(n) + r + 17}" text-anchor="middle" font-size="14" font-weight="700" fill="#29343d" stroke="#f4f8fa" stroke-width="4" paint-order="stroke">${n.t === 'start' ? (M.act ? 'Étape ' + (M.act + 1) : 'Départ') : n.t === 'final' ? 'Finale' : T[1]}</text></g>`;
  }));
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Carte de la saison"><defs><linearGradient id="cmBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#cmBg)"/>${deco}${links}${nodes}</svg>`;
}
function crNodeInfo(C, M, n) {
  const T = n.t === 'run' ? [CMRUN[n.kind][0], 'Entraînement · ' + CMRUN[n.kind][1]] : n.t === 'mus' ? ['🏋️', 'Muscu · ' + cmMusName(n)] : CMT[n.t], ev = n.ev != null ? C.cur.evs.find(e => e.i === n.ev) : null, m = CDIV[C.cur.div].cash;
  const sel = M.sel && M.sel.id === n.id, avail = cmNext(M).includes(n) && !M.sel, done = M.done[n.id], dis = !ctl.ready || run.w || race.active ? 'disabled' : '';
  let d = '', act = '';
  const evTxt = ev ? `<div class="stats">${CCAT[ev.cat][0]} · ${fmt1(toDisp(ev.km))} ${uD()} · ${Math.round(crCourse(ev).dplus)} m D+${C.cur.res[ev.i] && !C.cur.res[ev.i].me ? ' · courue sans toi' : ''}</div>` : '';
  if (n.t === 'start') d = 'Le début de ta saison. Choisis ta première étape parmi les chemins qui partent d\'ici.';
  else if (n.t === 'race') d = `Épreuve du championnat : <b>${esc(ev ? ev.nm : '')}</b>.${evTxt}<div class="stats">🎯 ${esc(crObjTxt(safe2(() => crObj(C, ev)) || { k: 'top', x: 10 }))}</div>`;
  else if (n.t === 'elite') d = `Rivaux de la division supérieure sur <b>${esc(ev ? ev.nm : '')}</b>. Argent doublé et un atout pour la saison.${evTxt}<div class="stats">🎯 Finis dans le top 8</div>`;
  else if (n.t === 'final') d = `La longue course de fin de saison : <b>${esc(ev ? ev.nm : '')}</b>. Points +10 et argent ×1,5.${evTxt}<div class="stats">Sa distance suit ta plus longue sortie du programme.</div>`;
  else if (n.t === 'run') { const K = CMRUN[n.kind], w = cmRunSess(M, n), f = n.kind === 'longue' ? 2 : 1; d = `${K[3]}.${w ? ` ${w.plan ? '🤖 Séance de ton plan de Claude' : 'Séance proposée'} : <b>${esc(w.name.replace('⛰ ', ''))}</b> (${fmtDur(w.segs.reduce((a, x) => a + x.d, 0))}).<div class="stats">💡 ${esc(w.why)}</div>` : ''}<div class="stats">N'importe quelle course de ${n.kind === 'longue' ? '45' : '15'} min et plus la franchit aussi (pas le vélo ni la muscu). +${cMoney(70 * m * (n.kind === 'longue' ? 1.5 : 1))} à +${cMoney(160 * m * (n.kind === 'longue' ? 1.5 : 1))} selon tes étoiles, et +${f} forme.</div>`; }
  else if (n.t === 'mus') { const ms = cmMusSess(M, n); d = ms ? `<b>${esc(ms.nm)}</b> (≈ ${ms.min} min), dans l'onglet Muscu.<div class="stats">💡 ${esc(ms.why)}</div><div class="stats">+${cMoney(110 * m)} et +1 forme</div>` : ''; }
  else if (n.t === 'test') { const T = store.get('cmTests', []) || [], l = T[T.length - 1]; d = `Le contre-la-montre de début d'étape : 12 min le plus vite possible, en ajustant la vitesse avec + et −. Le résultat recale tes allures, et donc toutes les séances qui suivent.${l ? `<div class="stats">Dernier test : ${fmt1(toDisp(l.kmh))} ${uS()} (${new Date(l.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })})</div>` : ''}<div class="stats">Seul le test franchit cette case. +${cMoney(70 * m)} à +${cMoney(160 * m)} selon tes étoiles, et +1 forme.</div>`; }
  else if (n.t === 'boss') d = `La course qui clôt l'étape : <b>${esc(ev ? ev.nm : '')}</b>. Points +5 et argent ×1,25, puis place à l'étape suivante.${evTxt}`;
  else if (n.t === 'camp') { const cp = CCAMP.find(x => x.id === n.camp); d = `Stage gratuit : <b>${esc(cp.nm)}</b>, une séance guidée sur le tapis. ${esc(cp.why)}.`; }
  if (sel) {
    if (['race', 'elite', 'final', 'boss'].includes(n.t)) act = `<button class="primary" data-cmgo="run" ${dis}>▶ Courir</button>`;
    else if (n.t === 'run') { const w = cmRunSess(M, n); act = w ? `<button class="primary" data-cmgo="lib" ${dis}>Démarrer « ${esc(w.name.replace('⛰ ', ''))} »</button>` : ''; }
    else if (n.t === 'test') act = `<button class="primary" data-cmgo="test" ${dis}>Démarrer le test</button>`;
    else if (n.t === 'mus') act = `<button class="primary" data-cmgo="mus" ${run.w || race.active ? 'disabled' : ''}>Ouvrir la séance de muscu</button>`;
    else if (n.t === 'camp') act = `<button class="primary" data-cmgo="camp" ${dis}>Faire le stage</button>`;
    act += '<button data-cmgo="back">Changer de route</button>';
  } else if (avail) act = `<button class="primary" data-cmpick="${n.id}">Prendre cette route</button>`;
  d += safe2(() => cmNodeExtra(M, n)) || '';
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
  return `<div class="stats" style="margin-top:4px">${actTxt} · 💪 Forme ${M.form || 0}/3${perks}</div>${safe2(() => cmHeadHTML(M)) || ''}${adTxt.map(x => `<div class="stats" style="margin-top:2px">${esc(x)}</div>`).join('')}
    ${sel ? '' : opts.length ? '<div class="stats" style="margin-top:4px">Choisis ta route : touche une case cerclée sur la carte.</div>' : ''}${chips}
    <div class="cmWrap${store.get('cmZoom', false) ? '' : ' fit'}">${crMapSVG(C, M)}</div><div class="cmZoomRow"><button class="glink" data-cmzoom>${store.get('cmZoom', false) ? '🔍 Voir toute la carte' : '🔍 Agrandir la carte'}</button></div>
    <div class="cmLeg">${Object.values(CMEFF).map(E => `<span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${E[0]}"></i> ${E[1]}</span>`).join('')}<span>🎯 Défi</span>${Object.values(CMRUN).map(K => `<span>${K[0]} ${K[1]}</span>`).join('')}${['test', 'mus', 'race', 'elite', 'boss', 'final', 'camp'].map(k => `<span>${CMT[k][0]} ${CMT[k][1]}</span>`).join('')}</div>
    ${foc ? crNodeInfo(C, M, foc) : ''}`;
}
// la séance du jour selon la carte : la case en cours, ou les routes au choix
function cmTodayHTML() {
  const C = crGet(), M = C && C.cur ? crMap(C) : null; if (!M) return '';
  safe(() => crMapSync(C));
  const n = M.sel && cmNode(M, M.sel.id), dis = !ctl.ready || run.w || race.active ? 'disabled' : '', link = '<button class="glink" data-cmprog>Voir la carte du programme ›</button>';
  if (!n) { const o = cmNext(M); return `<div class="gtitle homeTrainTitle">Choisis ta prochaine case</div><div class="stats">${o.map(x => esc(cmNodeName(x))).join(' · ')}</div>${link}`; }
  let t = cmNodeName(n), st = '', go = '';
  if (n.t === 'run') { const w = cmRunSess(M, n); if (w) { t = w.name.replace('⛰ ', ''); st = cmNodeName(n) + ' · ' + fmtDur(w.segs.reduce((a, x) => a + x.d, 0)) + (w.plan ? ' · 🤖 plan de Claude' : ''); go = `<button class="primary homeTrainAction" data-cmgo="lib" ${dis}>Démarrer la séance</button>`; } }
  else if (n.t === 'mus') { const m = cmMusSess(M, n); t = m ? m.nm : t; st = '🏋️ Muscu' + (m ? ' · ≈ ' + m.min + ' min' : ''); go = `<button class="primary homeTrainAction" data-cmgo="mus" ${run.w || race.active ? 'disabled' : ''}>Ouvrir la muscu</button>`; }
  else if (n.t === 'test') { t = '⏱ Test 12 min'; st = 'Test de référence · ≈ 25 min'; go = `<button class="primary homeTrainAction" data-cmgo="test" ${dis}>Démarrer le test</button>`; }
  else if (n.t === 'camp') { const cp = CCAMP.find(x => x.id === n.camp); t = cp ? cp.nm : t; st = '⛺ Stage'; go = `<button class="primary homeTrainAction" data-cmgo="camp" ${dis}>Faire le stage</button>`; }
  else { const ev = C.cur.evs.find(e => e.i === n.ev); t = ev ? ev.nm : t; st = cmNodeName(n) + (ev ? ' · ' + fmt1(toDisp(ev.km)) + ' ' + uD() : ''); go = `<button class="primary homeTrainAction" data-cmgo="run" ${dis}>▶ Courir</button>`; }
  return `<div class="gtitle homeTrainTitle">${esc(t)}</div><div class="stats">Case ${cmCol(n.id)} sur ${M.cols.length - 1} · ${esc(st)}</div>${go}${link}`;
}
function crMapCardHTML(C) {
  const M = crMap(C); if (!M) return '';
  return `<div class="gcard gwide gnext cmCard"><div class="glabel">🗺 Saison ${C.season} · Étape ${M.act + 1} sur 3 · ${CDIV[C.cur.div].ic} Division ${CDIV[C.cur.div].nm}</div>${crMapHTML(C)}</div>`;
}
function crMapScroll() { document.querySelectorAll('.cmWrap').forEach(w => { const C = crGet(), M = C.cur.map; if (!M) return; const svg = w.querySelector('svg'); if (!svg) return; const W = +svg.getAttribute('width'), k = svg.getBoundingClientRect().width / W || 1, x = (62 + cmStep(M) / (M.cols.length - 1) * (W - 124)) * k; w.scrollLeft = Math.max(0, x - w.clientWidth * 0.35); }); }
function crMapRefresh() { safe(renderHome); safe(renderRaces); safe(renderProgram); safe(renderToday); setTimeout(crMapScroll, 0); }

/* ---------- Interactions (délégation) ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-cmn],[data-cmpick],[data-cmgo],[data-cmmap],[data-cmprog],[data-cmzoom]'); if (!t) return;
  if (t.dataset.cmzoom != null) { store.set('cmZoom', !store.get('cmZoom', false)); crMapRefresh(); return; }
  if (t.dataset.cmprog != null) { goTab('prog'); const tb = $('tabs'); if (tb) tb.scrollIntoView({ behavior: 'smooth' }); setTimeout(crMapScroll, 80); return; }
  const C = crGet(), M = crMap(C); if (!M) return;
  if (t.dataset.cmmap != null) { goTab('car'); setTimeout(() => { const c = document.querySelector('.cmCard'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); crMapScroll(); }, 80); return; }
  if (t.dataset.cmn) { crMapFocus = t.dataset.cmn; const wraps = [...document.querySelectorAll('.cmWrap')].map(w => w.scrollLeft); crMapRefresh(); setTimeout(() => document.querySelectorAll('.cmWrap').forEach((w, k) => { if (wraps[k] != null) w.scrollLeft = wraps[k]; }), 0); return; }
  if (t.dataset.cmpick) return crMapPick(C, t.dataset.cmpick);
  const g = t.dataset.cmgo, n = M.sel && cmNode(M, M.sel.id); if (!n) return;
  if (g === 'back') { if (n.t === 'camp' && C.camp && C.camp.id === n.camp && !C.camp.paid) C.camp = null; M.sel = null; crSave(C); return crMapRefresh(); }
  if (g === 'run') return crRunNode(n);
  if (g === 'test') return startWorkout(cmTestSess());
  if (g === 'mus') { const m = cmMusSess(M, n); if (m) { goTab('mus'); musStart(m.id); } return; }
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
    safe(() => { const tr = document.querySelector('.homeTraining'), h = tr && cmTodayHTML(); if (h) { tr.innerHTML = `<div class="glabel">Entraînement du jour</div>${h}`; } });
    safe(() => { const C = crGet(); if (crNext(C) == null) return; const top = $('gTop'), g = top && top.querySelector('.gnext:not(.cmCard)'); if (g) { g.outerHTML = crMapCardHTML(C); setTimeout(crMapScroll, 0); } });
    return r;
  });
  // Programme : la carte de la saison est le programme (le calendrier reste seulement sans saison)
  extend('renderProgram', 'Programme : la carte de la saison remplace le calendrier', function (rp0) {
    const r = rp0();
    safe(() => {
      const sec = $('t-prog'), ph = $('planHead'); if (!sec || !ph) return;
      const C = crGet(), M = C && C.cur ? crMap(C) : null;
      sec.querySelectorAll(':scope > #planBars, :scope > .wk, :scope > #days, :scope > p.hint').forEach(e => e.classList.toggle('hide', !!M));
      let el = $('progMap'); if (!M) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('div'); el.id = 'progMap'; }
      ph.after(el); const ai = $('aiCard'); if (ai) el.after(ai);
      const jx = ph.querySelector('.jx'), src = PLAN && PLAN.kind === 'ai' ? '🤖 Séances de ton plan de Claude, « ' + PLAN.title + ' »' : 'Séances du catalogue trail, à la durée de ton profil (' + cmMaxMin() + ' min max)';
      ph.innerHTML = `<div><b>Programme · saison ${C.season} ${jx ? jx.outerHTML : ''}</b><span>Chaque case de la carte est une séance : choisis ta route. ${esc(src)}.</span></div><button id="btnEditQ">Profil</button>`;
      $('btnEditQ').onclick = () => openQuest(PID);
      el.innerHTML = crMapCardHTML(C).replace('gnext cmCard', 'cmCard cmProg');
      setTimeout(crMapScroll, 0);
    });
    return r;
  });
  // séance du jour (accueil et onglet Séance) : la case en cours de la carte
  extend('renderToday', 'séance du jour : la case en cours de la carte', function (rt0) {
    const r = rt0();
    safe(() => { const box = $('todayBox'); if (!box || !ctl.ready || box.querySelector('#rrGo,#rsGo')) return; const h = cmTodayHTML(); if (h) box.innerHTML = `<div class="tbox">${h}</div>`; });
    return r;
  });
})();
// onglet de la carrière : la carte en premier
crTab = 'map';
safe(() => { renderAll(); });

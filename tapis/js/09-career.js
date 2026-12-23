/* PeakRun · Carrière : saisons, divisions, rivaux, épreuves, boutique */
/* ================= Mode carrière : saisons, divisions, rivaux =================
   Saisons ouvertes (1, 2, 3…), chacune avec un calendrier de 12 épreuves de 5 km à l'ultra (et quelques formats spéciaux).
   On court les épreuves dans l'ordre, à son rythme : la prochaine ou l'une des deux suivantes ; celles qu'on saute se courent
   sans nous (simulées). Un seul objectif par épreuve. Un peloton de rivaux nommés (fictifs) vieillit, progresse,
   prend sa retraite, et de nouveaux talents arrivent. Classement par division, montées et descentes en fin de saison.
   Tout est gardé dans le profil (clé « career2 ») ; l'ancienne carrière (clé « career ») est convertie sans être effacée.
   Rien n'est enregistré en mode démo. Aucun bonus ne touche la vitesse du tapis : récompenses en points, en argent fictif et en équipement. */

/* ---------- Ancienne carrière (lecture seule, pour la conversion et l'équipement déjà gagné) ---------- */
const carGet = () => Object.assign({ res: [], sp: null, spDone: {}, spAll: [] }, store.get('career', {}));
const CAR_OLD_TIERS = ['loc', 'reg', 'demi', 'mont', 'ultra'];
function carOldTier(C) { // palier atteint dans l'ancienne carrière
  let t = 0; for (const r of C.res || []) { const i = CAR_OLD_TIERS.indexOf(String(r.ev || '').split(':')[0]); if (i > t) t = i; } return t;
}

/* ---------- Données de base ---------- */
const CDIV = [ // divisions : plage de niveau (km/h équivalent à plat) au départ
  { nm: 'Régionale', ic: '🌲', lo: 7.6, hi: 11.4, cash: 1 },
  { nm: 'Nationale', ic: '🍁', lo: 9.6, hi: 13.4, cash: 2 },
  { nm: 'Élite', ic: '⭐', lo: 11.6, hi: 15.2, cash: 4 },
  { nm: 'Pro', ic: '🏆', lo: 13.4, hi: 17.4, cash: 8 }
];
const CDIV_N = 16; // coureurs CPU par division
const CFN = ['Mathis', 'Léa', 'Olivier', 'Rosalie', 'Jérémie', 'Florence', 'Xavier', 'Béatrice', 'Antoine', 'Juliette', 'Samuel', 'Mégane', 'Félix-Olivier', 'Noémie', 'Gabriel', 'Laurence', 'Vincent', 'Ariane', 'Maxime', 'Charlotte', 'Thomas', 'Justine', 'Nicolas', 'Élodie', 'Raphaël', 'Camille', 'Hugo', 'Sarah-Maude', 'Loïc', 'Anaïs', 'Zacharie', 'Alexia', 'Benjamin', 'Marianne', 'Émile', 'Clara', 'Jacob', 'Océane', 'Édouard', 'Maëlle', 'William', 'Eve', 'Philippe', 'Coralie', 'Simon', 'Lou', 'Étienne', 'Victoria'];
const CLN = 'ABCDEFGHIJKLMNOPRSTUVWY';
const CARCH = ['regulier', 'grimpeur', 'descendeur', 'partant', 'finisseur', 'veteran', 'elite', 'debutant'];
const CPTS = [30, 25, 21, 18, 16, 14, 12, 10, 8, 6, 5, 4, 3, 2, 1];
const CPURSE = [400, 250, 180, 140, 110, 90, 75, 60, 50, 40];
// catégories de distance : [libellé, multiplicateur de points, jours de récupération conseillés]
const CCAT = { '5': ['5 km', 1, 2], '10': ['10 km', 1, 3], '15': ['15 km', 1, 4], '21': ['Demi', 1.25, 6], '28': ['25–30 km', 1.25, 9], '42': ['Marathon', 1.5, 14], '50': ['Ultra', 2, 21] };
const CPOOL = {
  '5': [['f_bosses'], ['g_coups'], ['bromont5'], ['g_lucioles'], ['f_russes', 5], ['duch25', 5]],
  '10': [['f_dragon'], ['pioui'], ['loups'], ['f_cretes'], ['quebec21', 10], ['uthc20', 10], ['f_cent', 10]],
  '15': [['f_ultra'], ['chicchocs15'], ['duch25', 15], ['qmt30', 15], ['uthc28', 15]],
  '21': [['f_demi'], ['quebec21'], ['uthc20'], ['duchesnay']],
  '28': [['duch25'], ['uthc28'], ['qmt30'], ['albert23']],
  '42': [['g_sommets'], ['quebec42'], ['montreal42'], ['uthc42']],
  '50': [['duch48'], ['qmt50'], ['uthc65']],
  kom: [['g_orignal'], ['cygnes'], ['chouenne'], ['f_escalier']],
  elim: [['f_cretes', 8], ['f_pyramides'], ['f_russes']],
  night: [['loups'], ['f_dragon'], ['pioui'], ['duchesnay']]
};
// le calendrier d'une saison : de court à long, avec les formats spéciaux au milieu
const CPLAN = ['5', '10', 'kom', '15', '10', 'elim', '21', 'night', '28', '5', '42', '50'];
const CFMT = { kom: ['⛰', 'Course de côtes', '#ffd84a'], elim: ['✂', 'Élimination', '#ff6b6b'], night: ['🌙', 'Nocturne', '#8fc1ff'] };
const CSHOP = [ // équipement décoratif (aucun effet sur la vitesse)
  { id: 'sarcelle', k: 'shirt', v: '#00a6a6', nm: 'Maillot sarcelle', $: 600 },
  { id: 'rose', k: 'shirt', v: '#ff4f9a', nm: 'Maillot rose éclair', $: 900 },
  { id: 'jaune', k: 'shoes', v: '#ffe14d', nm: 'Souliers jaune vif', $: 700 },
  { id: 'carbone', k: 'shoes', v: '#2a2a2a', nm: 'Souliers carbone', $: 1500 },
  { id: 'ultra', k: 'vest', v: '#1e6b52', nm: 'Veste ultra', $: 2000 },
  { id: 'nuit', k: 'vest', v: '#232b4a', nm: 'Veste nocturne', $: 2500 }
];
const CCAMP = [ // stages : une séance guidée à faire ; le bonus porte sur les points carrière seulement
  { id: 'alt', nm: 'Stage en altitude', $: 1200, mult: 1.15, n: 3, why: '+15 % de points carrière sur tes 3 prochaines épreuves' },
  { id: 'vit', nm: 'Stage de vitesse', $: 800, mult: 1.1, n: 2, why: '+10 % de points carrière sur tes 2 prochaines épreuves' }
];
const CSPONS = [ // commanditaires inventés (aucune vraie marque) ; un seul objectif par saison
  ['racine', 'Racine & Roc', '👟'], ['seve', 'Sève Turbo', '🍁'], ['brume', 'Brumevent', '🧥'], ['sommet', 'Altimètre Sommet', '⌚'],
  ['lievre', 'Lièvre Boréal', '🐇'], ['caribou', 'Caribou Cardio', '🦌'], ['bouleau', 'Pic & Bouleau', '🌳']
];
const CGOALS = {
  win1: ['Gagne une épreuve', R => R.some(r => r.rank === 1)],
  top5x3: ['Fais 3 top 5', R => R.filter(r => r.rank && r.rank <= 5).length >= 3],
  long2: ['Termine 2 épreuves de 21 km et plus', R => R.filter(r => r.km >= 21).length >= 2],
  obj5: ['Réussis 5 objectifs d\'épreuve', R => R.filter(r => r.met).length >= 5],
  run8: ['Cours 8 épreuves de la saison', R => R.length >= 8],
  pod2: ['Monte 2 fois sur le podium', R => R.filter(r => r.rank && r.rank <= 3).length >= 2],
  final5: ['Finis la saison dans le top 5 du classement', null]
};

/* ---------- Petits outils ---------- */
const crnd = s => (Race.hash(String(s)) % 100000) / 100000;
const cNm = id => { const c = crCast(id); return c ? c.nm : id === 'me' ? 'Toi' : '?'; };
const cMoney = n => Math.round(n).toLocaleString('fr-CA') + ' $';
let CR_CACHE = null;
function crGet() {
  const pid = typeof PID !== 'undefined' ? PID : '';
  if (CR_CACHE && CR_CACHE.pid === pid) return CR_CACHE.v;
  let v = store.get('career2', null);
  if (!v || v.v !== 2) v = crNew(); // pas encore commencée (ou conversion de l'ancienne carrière) : enregistrée au premier geste
  CR_CACHE = { pid, v }; return v;
}
let UNT_SAVE = false; // vrai pendant l'enregistrement d'une séance faite sans tapis
function crSave(C) { if (isDemo() && !UNT_SAVE) return false; store.set('career2', C); CR_CACHE = { pid: typeof PID !== 'undefined' ? PID : '', v: C }; return true; }
function crCast(id) { return crGet().cast.find(c => c.id === id); }

/* ---------- Création et conversion ---------- */
function crTalent(C, div, young, seedS) {
  const r = k => crnd(seedS + k), D = CDIV[div], used = new Set(C.cast.filter(c => !c.ret).map(c => c.nm));
  let nm = ''; for (let k = 0; k < 80 && (!nm || used.has(nm)); k++) nm = CFN[Math.floor(r('f' + k) * CFN.length)] + ' ' + CLN[Math.floor(r('l' + k) * CLN.length)] + '.';
  const lo = D.lo * (1 + 0.006 * (C.season - 1)), hi = D.hi * (1 + 0.006 * (C.season - 1));
  const v = +(young ? lo + (hi - lo) * (0.15 + 0.45 * r('v')) : lo + (hi - lo) * r('v')).toFixed(2);
  const id = 'c' + (++C.nid);
  return { id, nm, arch: CARCH[Math.floor(r('a') * CARCH.length)], v, age: young ? 0 : Math.floor(r('g') * 8), div, col: 'hsl(' + Math.round(r('c') * 360) + ',60%,60%)', from: C.season, vh: [[C.season, v]] };
}
function crNew() {
  const old = carGet(), hadOld = (old.res || []).length > 0, t = carOldTier(old);
  const C = { v: 2, season: 1, div: hadOld ? (t >= 4 ? 2 : t >= 2 ? 1 : 0) : 0, cash: 0, owned: [], camp: null, bonus: null, nid: 0, cast: [], news: [], hall: [], champs: [], prs: {}, h2h: {}, spWon: [], all: [] };
  for (let d = 0; d < CDIV.length; d++) for (let k = 0; k < CDIV_N; k++) C.cast.push(crTalent(C, d, false, 'cast' + d + ':' + k));
  if (hadOld) { // conversion douce : courses, palier et commanditaires de l'ancienne carrière
    const pts = old.res.length * 25 + (old.spAll || []).length * 100;
    C.cash = pts * 5; C.legacy = { pts, tier: t, n: old.res.length }; C.spWon = (old.spAll || []).slice();
    C.news.push({ s: 1, txt: 'Tes ' + old.res.length + ' courses de l\'ancienne carrière comptent : tu débutes en division ' + CDIV[C.div].nm + ' avec ' + cMoney(C.cash) + '.' });
  }
  crStartSeason(C);
  return C;
}
function crPickRoute(cat, s, i) {
  const P = (CPOOL[cat] || []).filter(([rk]) => Program.ROUTES[rk]); if (!P.length) return null;
  return P[Race.hash('ev' + s + ':' + i + cat) % P.length];
}
function crStartSeason(C) {
  const s = C.season, evs = [];
  CPLAN.forEach((cat, i) => {
    const p = crPickRoute(cat, 'd' + C.div, i); if (!p) return; // mêmes épreuves d'une saison à l'autre dans une division : on peut se comparer
    const [rk, cut] = p, r = Program.ROUTES[rk], km = cut || r.km, fmt = CFMT[cat] ? cat : 'std';
    const dcat = fmt === 'std' ? cat : km <= 6 ? '5' : km <= 12 ? '10' : km <= 17 ? '15' : km <= 23 ? '21' : '28';
    const objs = fmt === 'kom' ? ['kom'] : fmt === 'elim' ? ['top'] : ['time', 'top', 'rival'];
    evs.push({ i, key: rk + (cut ? '@' + cut : '') + ':' + fmt, cat: dcat, fmt, rk, cut: cut || null, km: +(+km).toFixed(1), obj: objs[Race.hash('ob' + s + i) % objs.length], nm: (fmt !== 'std' ? CFMT[fmt][1] + ' · ' : '') + r.name + (cut ? ' (' + cut + ' km)' : '') });
  });
  const pool = CSPONS.slice().sort((a, b) => Race.hash(s + a[0]) - Race.hash(s + b[0])), gk = Object.keys(CGOALS), offers = [];
  pool.slice(0, 3).forEach((sp, k) => offers.push({ id: sp[0], goal: gk[Race.hash('g' + s + sp[0] + k) % gk.length], $: Math.round((1500 + 500 * k) * CDIV[C.div].cash / 100) * 100 }));
  C.cur = { s, div: C.div, evs, res: {}, offers, sp: null, spDone: false, start: new Date().toISOString(), evV: 2 };
}

/* ---------- Simulation (épreuves sans toi) ---------- */
const crRefCache = {};
function crCourse(ev) { const r = Program.ROUTES[ev.rk]; return ev.cut ? Race.courseFromRoute(r, ev.rk, ev.cut, 1, true) : Race.courseFromRoute(r, ev.rk); }
function crRef(course) { // temps d'un coureur régulier à 10 km/h, avec l'inclinaison max du tapis
  const k = course.key + ':' + maxI(); if (crRefCache[k]) return crRefCache[k];
  const r = Race.makeCPU({ id: 'ref', name: 'ref', arch: 'regulier' }, 10, 1); r.a = { ...Race.ARCH.regulier, noise: 0 };
  Race.finishAll([r], course, maxI(), 0); return (crRefCache[k] = r.time);
}
function crSimTime(c, course, ev, s) {
  const hill = Math.min(1, course.dplus / course.D * 20), len = Math.min(2.5, course.D / 21000);
  const A = { grimpeur: 1 - 0.035 * hill + 0.01, descendeur: 1 + 0.015 * hill - 0.008, partant: 1 + 0.02 * len, finisseur: 0.995, veteran: 1 + 0.01 - 0.012 * len, elite: 0.99, debutant: 1 + 0.025 * len, regulier: 1 }[c.arch] || 1;
  return crRef(course) * 10 / c.v * A * (1 + (crnd('t' + s + ':' + ev.i + c.id) - 0.5) * 0.04);
}
function crField(C) { return C.cast.filter(c => c.div === C.cur.div && !c.ret); }
function crNews(C, txt) { C.news.unshift({ s: C.season, txt }); C.news = C.news.slice(0, 60); }
function crSimEvent(C, i) {
  const ev = C.cur.evs.find(e => e.i === i), course = crCourse(ev), f = crField(C);
  const rows = f.map(c => [c.id, crSimTime(c, course, ev, C.season)]).sort((a, b) => a[1] - b[1]).map(([id], k) => [id, k + 1]);
  C.cur.res[i] = { rows, skip: true };
  const w = C.cast.find(c => c.id === rows[0][0]);
  crNews(C, `${ev.nm} : victoire de ${w ? w.nm : '?'} (tu n'y étais pas).`);
}
const crNext = C => C.cur.evs.map(e => e.i).find(i => !C.cur.res[i]);

/* ---------- Points, classement ---------- */
function crEvPts(ev, rank) { return rank && rank <= CPTS.length ? Math.round(CPTS[rank - 1] * CCAT[ev.cat][1]) : 0; }
function crTable(C) {
  const T = {}; crField(C).forEach(c => T[c.id] = { id: c.id, nm: c.nm, arch: c.arch, col: c.col, pts: 0, wins: 0, n: 0 });
  T.me = { id: 'me', nm: 'Toi', pts: 0, wins: 0, n: 0, me: true, col: '#ff8a3d' };
  for (const ev of C.cur.evs) { const r = C.cur.res[ev.i]; if (!r) continue;
    for (const [id, rank] of r.rows) { const t = T[id]; if (!t) continue; t.pts += crEvPts(ev, rank); t.n++; if (rank === 1) t.wins++; }
    if (r.me) { T.me.pts += r.me.pts; T.me.n++; if (r.me.rank === 1) T.me.wins++; } }
  return Object.values(T).sort((a, b) => b.pts - a.pts || b.wins - a.wins || (a.me ? -1 : b.me ? 1 : 0));
}
function crRank(C) { const t = crTable(C); return { rank: t.findIndex(x => x.me) + 1, of: t.length, t }; }
const crMyRes = C => C.cur.evs.map(e => C.cur.res[e.i] && C.cur.res[e.i].me ? { ...C.cur.res[e.i].me, km: e.km } : null).filter(Boolean);

/* ---------- Objectif d'une épreuve (un seul) ---------- */
// némésis de la saison : le rival présent qui t'a battu au moins deux fois, plus souvent que toi
function crNem(C) {
  const H = C.h2h || {}, f = crField(C);
  const n = f.map(c => [c, H[c.id]]).filter(([, h]) => h && h.s === C.season && h.sl >= 2 && h.sl > h.sw).sort((a, b) => (b[1].sl - b[1].sw) - (a[1].sl - a[1].sw))[0];
  return n ? n[0] : null;
}
function crObj(C, ev) {
  const course = crCourse(ev), me = getRating(), f = crField(C).slice().sort((a, b) => b.v - a.v);
  if (ev.obj === 'time') return { k: 'time', t: Math.round(crRef(course) * 10 / (me * (1.004 + 0.006 * C.cur.div)) / 5) * 5 };
  if (ev.obj === 'kom') return { k: 'kom', x: 3 };
  if (ev.obj === 'rival') { const n = crNem(C); if (n && n.v < me * 1.12) return { k: 'rival', id: n.id, nm: n.nm, nem: 1 }; }
  if (ev.obj === 'rival') { const above = f.filter(c => c.v > me).pop() || f[f.length - 1]; return { k: 'rival', id: above.id, nm: above.nm }; }
  const exp = 1 + f.filter(c => c.v > me * 1.005).length, x = [1, 3, 5, 8, 10, 12, 15].find(n => n >= Math.max(1, Math.round(exp * 0.8))) || 15;
  return { k: 'top', x };
}
function crObjTxt(o) {
  return o.k === 'time' ? 'Finis en moins de ' + fmtTime(o.t) : o.k === 'top' ? (o.x === 1 ? 'Gagne la course' : 'Finis dans le top ' + o.x) : o.k === 'kom' ? 'Top ' + o.x + ' de la montée chronométrée' : 'Finis devant ' + o.nm + (o.nem ? ' (ta némésis)' : '');
}

/* ---------- Fatigue : récupération après une épreuve ---------- */
function crFatigue(C) {
  const last = (C.all || []).slice().sort((a, b) => (b.date > a.date ? 1 : -1))[0]; if (!last) return null;
  const rec = CCAT[last.cat] ? CCAT[last.cat][2] : 3, days = (Date.now() - Date.parse(last.date)) / 864e5;
  return days < rec ? { left: Math.ceil(rec - days), rec, km: last.km, nm: last.nm } : null;
}

/* ---------- Lancer une épreuve ---------- */
function crRun(i) {
  if (!ctl.ready) return toast('Connecte d\'abord le tapis (ou lance le mode démo).');
  const C = crGet(), ev = C.cur.evs.find(e => e.i === i), nx = crNext(C);
  if (nx == null || i < nx || i > nx + 2) return;
  const fat = crFatigue(C);
  if (fat && !confirm(`Tu as couru ${fmt1(fat.km)} km il y a peu (${fat.nm}). Récupération conseillée : encore ${fat.left} jour${fat.left > 1 ? 's' : ''}.\nTes points de championnat seront réduits de 25 %. Courir quand même ?`)) return;
  const course = crCourse(ev), f = crField(C), seed = Race.hash('cr' + C.season + ':' + i) % 1000000;
  const cpus = f.map(c => Race.makeCPU({ id: c.id, name: c.nm, arch: c.arch, color: c.col }, c.v, seed + Race.hash(c.id)));
  const wx = ev.fmt === 'night' ? { ...wxPick('cr' + C.season + ':' + i), tod: 'night' } : wxPick('cr' + C.season + ':' + i);
  const obj = crObj(C, ev);
  startRace({ kind: 'career', elim: ev.fmt === 'elim', career: { s: C.season, i, obj, fat: !!fat }, wx, title: 'Saison ' + C.season + ' · ' + ev.nm, course, cpus, ghostKey: course.key, startKmh: clampS(settings.p.race), duel: obj.k === 'rival' ? obj.id : null });
}
function crSkip(i) {
  if (isDemo()) return toast('Mode démo : rien n\'est enregistré.');
  const C = crGet(); if (crNext(C) !== i) return; crSimEvent(C, i); crSave(C); renderRaces();
}
const crSpNm = id => { const s = CSPONS.find(x => x[0] === id); return s ? s[2] + ' ' + s[1] : id; };
// fin de course : enregistrement et texte du bilan
function careerFinish(rows, me, myTime) {
  const k = race.o.career, C = crGet(); if (!C.cur || C.cur.s !== k.s) return '';
  const ev = C.cur.evs.find(e => e.i === k.i), o = k.obj;
  let met = false;
  if (o.k === 'time') met = myTime <= o.t;
  else if (o.k === 'top') met = !!me.rank && me.rank <= o.x;
  else if (o.k === 'rival') { const r = rows.find(x => x.id === o.id); met = !!me.rank && (!r || !r.rank || r.rank > me.rank); }
  else if (o.k === 'kom') { const kb = safe2(() => komBoard()) || []; const p = kb.findIndex(x => x.id === 'me') + 1; met = p > 0 && p <= o.x; }
  let pts = crEvPts(ev, me.rank) + (met ? 5 : 0); const notes = [];
  if (k.fat) { pts = Math.round(pts * 0.75); notes.push('😮‍💨 Pas assez récupéré : points ×0,75.'); }
  const bon = C.bonus && C.bonus.left > 0 ? C.bonus : null; if (bon) { pts = Math.round(pts * bon.mult); notes.push('🏕 Bonus de stage : points ×' + String(bon.mult).replace('.', ',') + '.'); }
  const cash = Math.round(((me.rank && me.rank <= 10 ? CPURSE[me.rank - 1] : 20) + (met ? 100 : 0)) * CDIV[C.cur.div].cash * (1 + ev.km / 42));
  const before = crRank(C);
  if (isDemo()) return crFinishHTML(ev, o, met, pts, cash, null, before, ['Mode démo : rien n\'est enregistré.']);
  for (const e of C.cur.evs) if (e.i < k.i && !C.cur.res[e.i]) crSimEvent(C, e.i); // celles qu'on a sautées se courent sans toi
  const date = new Date().toISOString();
  C.cur.res[k.i] = { rows: rows.filter(r => r.id !== 'me').map(r => [r.id, r.rank || 99]), me: { rank: me.rank, t: Math.round(myTime), met, pts, cash, obj: o, date } };
  C.cash += cash; if (bon) { bon.left--; if (bon.left <= 0) C.bonus = null; }
  C.all = (C.all || []).concat([{ date, cat: ev.cat, km: ev.km, nm: ev.nm, rank: me.rank, met, wx: race.o.wx || null }]).slice(-200);
  for (const r of rows) { // face-à-face avec chaque rival présent
    if (r.id === 'me' || !C.cast.some(c => c.id === r.id)) continue;
    const h = C.h2h[r.id] = C.h2h[r.id] || { w: 0, l: 0, sw: 0, sl: 0, s: C.season };
    if (h.s !== C.season) { h.sw = 0; h.sl = 0; h.s = C.season; }
    const wasNem = h.nem === C.season, beat = me.rank && (!r.rank || r.rank > me.rank);
    if (beat) { h.w++; h.sw++; } else { h.l++; h.sl++; }
    if (!beat && !wasNem && h.sl >= 2 && h.sl > h.sw) { h.nem = C.season; crNews(C, `${cNm(r.id)} t'a encore devancé : c'est ta némésis de la saison ${C.season}. Le Journal promet une revanche.`); }
    if (beat && wasNem) crNews(C, `Revanche ! Tu finis devant ta némésis ${cNm(r.id)} (${h.sw}–${h.sl} cette saison).`);
  }
  const pr = C.prs[ev.cat]; if (!pr || myTime < pr.t) { C.prs[ev.cat] = { t: Math.round(myTime), nm: ev.nm, s: C.season }; if (pr) notes.push('⚡ Record ' + CCAT[ev.cat][0] + ' en carrière !'); }
  const w = rows.find(r => r.rank === 1), wn = w ? (w.id === 'me' ? 'toi' : cNm(w.id)) : '?';
  crNews(C, me.rank === 1 ? `${ev.nm} : tu l'emportes${met ? ' et tu réussis ton objectif' : ''} ! ${cMoney(cash)} en poche.` : `${ev.nm} : ${wn} gagne, tu termines ${ord(me.rank || 0)}${met ? ' (objectif réussi)' : ''}.`);
  if (o.k === 'rival') crNews(C, met ? `Duel gagné face à ${o.nm}.` : `${o.nm} garde l'avantage dans votre duel.`);
  const after = crRank(C);
  if (after.rank < before.rank) crNews(C, `Tu grimpes au ${ord(after.rank)} rang de la division ${CDIV[C.cur.div].nm}.`);
  const sp = C.cur.sp; if (sp && !C.cur.spDone && CGOALS[sp.goal][1] && CGOALS[sp.goal][1](crMyRes(C))) { C.cur.spDone = true; C.cash += sp.$; if (!C.spWon.includes(sp.id)) C.spWon.push(sp.id); notes.push('🤝 Objectif du commanditaire réussi : +' + cMoney(sp.$)); crNews(C, crSpNm(sp.id) + ' salue ta saison : contrat rempli.'); }
  crSave(C);
  return crFinishHTML(ev, o, met, pts, cash, after, before, notes);
}
function crFinishHTML(ev, o, met, pts, cash, after, before, notes) {
  return `<div class="rbox" style="padding:10px 12px;margin:8px 0;background:#ffffff08"><b>🏆 Carrière · ${esc(ev.nm)}</b>
    <div class="stats">🎯 ${esc(crObjTxt(o))} : ${met ? '<b style="color:#3ddc84">réussi</b>' : '<b style="color:#ff8080">manqué</b>'}</div>
    <div class="stats">+${pts} points de championnat · +${cMoney(cash)}${after ? ` · classement : ${ord(after.rank)} sur ${after.of}${after.rank < before.rank ? ' <span style="color:#3ddc84">▲' + (before.rank - after.rank) + '</span>' : ''}` : ''}</div>
    ${notes.map(n => `<div class="stats" style="color:var(--tx)">${esc(n)}</div>`).join('')}</div>`;
}

/* ---------- Fin de saison : classement, prix, montées/descentes, vieillissement ---------- */
function crEndSeason(C) {
  for (const e of C.cur.evs) if (!C.cur.res[e.i]) crSimEvent(C, e.i);
  const s = C.season, { rank, of, t } = crRank(C), div = C.cur.div, me = t.find(x => x.me);
  const finals = {}; // classement final de chaque division (les autres sont simulées)
  for (let d = 0; d < CDIV.length; d++) {
    if (d === div) { finals[d] = t.filter(x => !x.me).map(x => x.id); continue; }
    finals[d] = C.cast.filter(c => c.div === d && !c.ret).map(c => [c.id, c.v * (1 + (crnd('fs' + s + c.id) - 0.5) * 0.05)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }
  for (let d = 0; d < CDIV.length; d++) { const top = d === div && rank === 1 ? null : C.cast.find(c => c.id === finals[d][0]); C.champs.push({ s, div: d, nm: top ? top.nm : 'Toi' }); }
  const prize = Math.round([3000, 2000, 1500, 1000, 800][rank - 1] || 300) * CDIV[div].cash;
  C.cash += prize;
  if (C.cur.sp && !C.cur.spDone && C.cur.sp.goal === 'final5' && rank <= 5) { C.cur.spDone = true; C.cash += C.cur.sp.$; if (!C.spWon.includes(C.cur.sp.id)) C.spWon.push(C.cur.sp.id); }
  const up = rank <= 3 && div < CDIV.length - 1, down = !up && rank >= of - 2 && div > 0;
  C.hall.push({ s, div, rank, of, pts: me.pts, wins: me.wins, n: me.n, prize, up, down, sp: C.cur.sp ? C.cur.sp.id : null, spDone: C.cur.spDone });
  crNews(C, `Fin de la saison ${s}. Champions : ${CDIV.map((D, d) => D.nm + ', ' + C.champs.find(x => x.s === s && x.div === d).nm).join(' · ')}`.replace(/\.?$/, '.'));
  crNews(C, `Tu termines ${ord(rank)} de la division ${CDIV[div].nm} (${me.pts} pts) : ${cMoney(prize)} de prix.${up ? ' Montée en ' + CDIV[div + 1].nm + ' !' : down ? ' Descente en ' + CDIV[div - 1].nm + '.' : ''}`);
  for (let d = 0; d < CDIV.length; d++) { const L = finals[d]; // CPU : 3 premiers montent, 3 derniers descendent
    if (d < CDIV.length - 1) L.slice(0, 3).forEach(id => { const c = C.cast.find(x => x.id === id); if (c) c.div = d + 1; });
    if (d > 0) L.slice(-3).forEach(id => { const c = C.cast.find(x => x.id === id); if (c) c.div = d - 1; }); }
  C.div = up ? div + 1 : down ? div - 1 : div;
  const retired = []; // vieillissement : les jeunes progressent, les vétérans ralentissent puis prennent leur retraite
  for (const c of C.cast) { if (c.ret) continue; c.age++;
    const g = c.age <= 3 ? 0.02 + 0.025 * crnd('gr' + s + c.id) : c.age <= 7 ? 0.004 * crnd('gr' + s + c.id) : -0.01 - 0.012 * crnd('gr' + s + c.id);
    c.v = +(c.v * (1 + g)).toFixed(2); c.vh = (c.vh || []).concat([[s + 1, c.v]]).slice(-12);
    if ((c.age >= 10 && crnd('rt' + s + c.id) < 0.35) || c.v < 7) { c.ret = s; retired.push(c); } }
  { // trophées de fin de saison : révélation (meilleure progression) et rival de l'année (plus de duels)
    const prog = C.cast.filter(c => !c.ret && (c.vh || []).length > 1).map(c => [c, c.vh[c.vh.length - 1][1] - c.vh[c.vh.length - 2][1]]).sort((a, b) => b[1] - a[1])[0];
    const riv = Object.entries(C.h2h || {}).filter(([, h]) => h.s === s && h.sw + h.sl > 0).sort((a, b) => (b[1].sw + b[1].sl) - (a[1].sw + a[1].sl))[0];
    const aw = [];
    if (prog && prog[1] > 0) aw.push(`révélation : ${prog[0].nm} (+${fmt1(toDisp(prog[1]))} ${uS()})`);
    if (riv) aw.push(`rival de l'année : ${cNm(riv[0])} (${riv[1].sw}–${riv[1].sl})`);
    if (aw.length) { crNews(C, `🏅 Trophées de la saison ${s} · ${aw.join(' · ')}.`); C.hall[C.hall.length - 1].aw = aw; }
  }
  if (retired.length) crNews(C, ('Retraite : ' + retired.slice(0, 4).map(c => c.nm).join(', ') + (retired.length > 4 ? ' et ' + (retired.length - 4) + ' autres' : '')).replace(/\.?$/, '. Merci pour les souvenirs !'));
  C.season = s + 1;
  // rééquilibrer : 16 par division (les plus forts montent, les plus faibles descendent), puis nouveaux talents
  for (let d = CDIV.length - 1; d >= 0; d--) { let f = C.cast.filter(c => c.div === d && !c.ret).sort((a, b) => b.v - a.v); while (f.length > CDIV_N && d > 0) { f.pop().div = d - 1; } }
  for (let d = 0; d < CDIV.length - 1; d++) { let f = C.cast.filter(c => c.div === d && !c.ret).sort((a, b) => b.v - a.v); while (f.length > CDIV_N) { f.shift().div = d + 1; } }
  const fresh = [];
  for (let d = 0; d < CDIV.length; d++) { let n = C.cast.filter(c => c.div === d && !c.ret).length; while (n < CDIV_N) { const x = crTalent(C, d, true, 'tal' + C.season + ':' + d + ':' + n); C.cast.push(x); fresh.push(x); n++; } }
  if (fresh.length) crNews(C, 'Nouveaux talents : ' + fresh.slice(0, 4).map(c => c.nm + ' (' + CDIV[c.div].nm + ')').join(', ') + '. À surveiller !');
  C.cast = C.cast.filter(c => !c.ret || c.ret >= s - 3); // on garde les retraités récents pour les face-à-face
  crStartSeason(C);
}

/* ---------- Stages, boutique, équipement ---------- */
function crCampSegs(id) {
  const P = settings.p, r1 = v => Math.round(v * 10) / 10, wu = { d: 480, s: r1(P.facile * 0.85), i: 1, n: 'Échauffement' }, cd = { d: 300, s: r1(P.hike * 0.85), i: 0, n: 'Retour au calme' }, R = (n, a) => [].concat(...Array(n).fill(a));
  return id === 'alt' ? [wu, ...R(6, [{ d: 180, s: r1(P.hike), i: 8, n: 'Montée en altitude' }, { d: 120, s: r1(P.facile * 0.8), i: 1, n: 'Récup' }]), cd]
    : [wu, ...R(8, [{ d: 60, s: r1(P.inter), i: 1, n: 'Vite' }, { d: 90, s: r1(P.facile * 0.8), i: 1, n: 'Récup' }]), cd];
}
function crCheckCamp(C) { // le stage compte une fois la séance guidée terminée (elle est au journal)
  if (!C.camp || !C.camp.wid) return false;
  const h = store.get('history', []).find(x => x.id === C.camp.wid && x.date > C.camp.since); if (!h) return false;
  const cp = CCAMP.find(x => x.id === C.camp.id); C.bonus = { mult: cp.mult, left: cp.n, nm: cp.nm }; C.camp = null;
  crNews(C, cp.nm + ' terminé : ' + cp.why + '.'); return true;
}
const crOwned = id => { try { return crGet().owned.includes(id); } catch (e) { return false; } };
const carSpOwned = id => { try { return carGet().spAll.includes(id) || crGet().spWon.includes(id); } catch (e) { return false; } };
const carChamp = () => { try { return crGet().hall.some(h => h.rank === 1); } catch (e) { return false; } };
const carDivMax = () => { try { const C = crGet(); return Math.max(C.div, ...C.hall.map(h => h.div)); } catch (e) { return 0; } };
const carNight = () => { try { return carGet().res.some(r => r.wx && r.wx.tod === 'night') || (crGet().all || []).some(r => r.wx && r.wx.tod === 'night'); } catch (e) { return false; } };
function carGearHook(GEAR, ACH) {
  for (const it of CSHOP) { ACH['shop_' + it.id] = ['Achète-le dans la boutique de la carrière', () => crOwned(it.id)]; GEAR[it.k].push(['shop_' + it.id, it.v, it.nm]); }
  ACH.crchamp = ['Gagne le championnat d\'une division en carrière', carChamp]; GEAR.shirt.push(['crchamp', '#c9a227', 'Maillot de champion']);
}
function carXP() { let x = 0; try { x += carGet().res.length * 20; const C = store.get('career2', null); if (C) x += (C.all || []).length * 20 + (C.all || []).filter(r => r.met).length * 20 + (C.hall || []).length * 150; } catch (e) {} return x; }

/* ---------- Le hub dans l'onglet Courses ---------- */
let crTab = 'cal', crFilt = 'all';
function careerHTML(compact) {
  const C = crGet(); if (crCheckCamp(C)) crSave(C);
  const D = CDIV[C.cur.div], R = crRank(C), nx = crNext(C), fat = crFatigue(C), sp = C.cur.sp, my = R.t[R.rank - 1];
  const head = `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <div style="width:56px;height:56px;border-radius:16px;background:linear-gradient(135deg,#ff8a3d,#e8c547);display:flex;align-items:center;justify-content:center;font-size:26px">${D.ic}</div>
      <div style="flex:1;min-width:180px"><b style="font-size:18px">Saison ${C.season} · Division ${D.nm}</b>
        <div class="stats">${Object.keys(C.cur.res).length ? ord(R.rank) + ' sur ' + R.of : 'Saison à lancer · ' + R.of + ' coureurs'} · ${my.pts} pts · ${my.wins} victoire${my.wins > 1 ? 's' : ''} · 💰 ${cMoney(C.cash)}${sp ? ' · ' + crSpNm(sp.id) : ''}</div>
        <div class="stats">${fat ? `😮‍💨 Récupération : encore ${fat.left} jour${fat.left > 1 ? 's' : ''} après ${esc(fat.nm)}` : '💪 Frais pour courir'}${C.bonus ? ' · 🏕 ' + esc(C.bonus.nm) + ' actif (' + C.bonus.left + ')' : ''}</div></div></div>`;
  let note = '';
  const fit = crPlanFit(C, nx);
  if (fit) note = `<div class="stats" style="margin:8px 0 0">💡 « ${esc(fit.s.title)} » (≈ ${fmt1(toDisp(fit.km))} ${uD()}) est prévue aujourd'hui. ${fit.ev ? `L'épreuve ${fit.ev.i + 1} (${esc(fit.ev.nm)}) a presque la même distance : elle peut la remplacer si c'est une sortie continue (pas pour des intervalles).` : 'Aucune épreuve ouverte n\'a cette distance : une épreuve de carrière ne la remplace pas. Garde la carrière pour un jour libre ou à la place d\'une sortie facile.'}</div>`;
  const tabs = [['map', '🗺 Carte'], ['evs', '📈 Épreuves'], ['cal', '📅 Calendrier'], ['tab', '📊 Classement'], ['riv', '⚔ Rivaux'], ['news', '📰 Journal'], ['goals', '🎯 Objectifs'], ['shop', '🛒 Boutique'], ['hall', '🏅 Palmarès']];
  const nav = `<div class="chips" style="margin:12px 0 8px">${tabs.map(([k, l]) => `<button class="chip ${crTab === k ? 'on' : ''}" data-crt="${k}">${l}</button>`).join('')}</div>`;
  const body = { map: C => typeof crMapHTML === 'function' ? crMapHTML(C) : '', evs: C => typeof crEvsHTML === 'function' ? crEvsHTML(C) : '', cal: crCalHTML, tab: crTabHTML, riv: crRivHTML, news: crNewsHTML, goals: C => crGoalsHTML(C), shop: crShopHTML, hall: crHallHTML }[crTab](C, R, nx);
  return `<h2>Carrière</h2><div class="card" id="crHub">${compact ? '' : head + note}${crSpHTML(C)}${nav}${body}</div>`;
}
function crSpHTML(C) {
  const sp = C.cur.sp;
  if (sp) return `<div class="stats" style="margin-top:8px">🤝 ${crSpNm(sp.id)} : ${esc(CGOALS[sp.goal][0])} → ${cMoney(sp.$)}${C.cur.spDone ? ' <b style="color:#3ddc84">✓ réussi</b>' : ''}</div>`;
  return `<div style="margin-top:10px;padding:10px;border-radius:12px;background:#ffffff08"><b>🤝 Commanditaire de la saison</b><div class="stats">Choisis une offre : un seul objectif, une prime si tu le réussis.</div>
    ${C.cur.offers.map(o => `<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><span style="flex:1">${crSpNm(o.id)} · ${esc(CGOALS[o.goal][0])} · <b>${cMoney(o.$)}</b></span><button data-crsp="${o.id}">Signer</button></div>`).join('')}</div>`;
}
// séance prévue aujourd'hui au programme, et l'épreuve ouverte dont la distance s'en approche le plus (±30 %)
function crPlanFit(C, nx) {
  try {
    if (!PLAN || !(todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS)) return null;
    const s = PLAN.session(todayWK.w, todayWK.k); if (!s || !s.segs || done[s.id]) return null;
    const km = s.segs.reduce((a, x) => a + x.s * x.d / 3600, 0);
    const ev = nx == null ? null : C.cur.evs.filter(e => e.i >= nx && e.i <= nx + 2 && !C.cur.res[e.i] && e.fmt !== 'elim').map(e => [e, Math.abs(e.km - km) / km]).filter(x => x[1] <= 0.3).sort((a, b) => a[1] - b[1])[0];
    return { s, km, ev: ev ? ev[0] : null };
  } catch (e) { return null; }
}
function crCalHTML(C, R, nx) {
  const F = [['all', 'Toutes'], ['short', '5–10 km'], ['mid', '15–21 km'], ['long', '25–42 km'], ['ultra', 'Ultra'], ['sp', 'Spéciales']];
  const ok = ev => crFilt === 'all' || (crFilt === 'short' && ['5', '10'].includes(ev.cat)) || (crFilt === 'mid' && ['15', '21'].includes(ev.cat)) || (crFilt === 'long' && ['28', '42'].includes(ev.cat)) || (crFilt === 'ultra' && ev.cat === '50') || (crFilt === 'sp' && ev.fmt !== 'std');
  const dis = !ctl.ready || run.w || race.active ? 'disabled' : '';
  const fit = crPlanFit(C, nx);
  const rows = C.cur.evs.filter(ok).map(ev => {
    const r = C.cur.res[ev.i], wx = ev.fmt === 'night' ? { ...wxPick('cr' + C.season + ':' + ev.i), tod: 'night' } : wxPick('cr' + C.season + ':' + ev.i), win = nx != null && ev.i >= nx && ev.i <= nx + 2;
    const o = r && r.me ? r.me.obj : safe2(() => crObj(C, ev)) || { k: 'top', x: 10 }, w = r && r.rows[0] ? cNm(r.rows[0][0]) : '';
    const st = r ? (r.me ? `<b>${r.me.rank === 1 ? '🥇' : r.me.rank === 2 ? '🥈' : r.me.rank === 3 ? '🥉' : ord(r.me.rank || 0)}</b> ${fmtTime(r.me.t)}<br><span class="stats">+${r.me.pts} pts ${r.me.met ? '🎯✓' : '🎯✗'}</span>` : `<span class="stats">sans toi<br>${esc(w)} gagne</span>`)
      : win ? `<button class="${ev.i === nx ? 'primary' : ''}" data-crrun="${ev.i}" ${dis}>Courir</button>${ev.i === nx ? `<br><button data-crskip="${ev.i}" style="margin-top:4px;padding:6px 10px;font-size:13px">Passer</button>` : ''}` : '<span class="stats">plus tard</span>';
    return `<div class="ev" style="align-items:center${ev.i === nx ? ';background:#4cc38a14;border-radius:10px;padding:9px 8px' : ''}"><div style="flex:1;min-width:0"><b>${ev.i + 1}. ${ev.fmt !== 'std' ? CFMT[ev.fmt][0] + ' ' : ''}${esc(ev.nm)}</b>
      <div class="stats">${CCAT[ev.cat][0]} · ${fmt1(toDisp(ev.km))} ${uD()} · ${Math.round(crCourse(ev).dplus)} m D+ · ${WX_SKY[wx.sky][0]}${WX_TOD[wx.tod][0]}${CCAT[ev.cat][1] > 1 ? ' · points ×' + String(CCAT[ev.cat][1]).replace('.', ',') : ''}</div>
      <div class="stats" style="color:var(--tx)">🎯 ${esc(crObjTxt(o))}</div>${fit && fit.ev && fit.ev.i === ev.i ? `<div class="stats" style="color:#3ddc84">✅ Même distance que ta séance du jour</div>` : ''}</div><div class="res" style="text-align:right">${st}</div></div>`;
  }).join('');
  const my = R.t[R.rank - 1], div = C.cur.div;
  const end = nx == null ? `<div style="margin-top:12px;padding:12px;border-radius:12px;background:#e8c54718"><b>Saison ${C.season} terminée : ${ord(R.rank)} sur ${R.of} (${my.pts} pts)</b><div class="stats">${R.rank <= 3 && div < CDIV.length - 1 ? '⬆ Montée en division ' + CDIV[div + 1].nm + ' !' : R.rank >= R.of - 2 && div > 0 ? '⬇ Descente en division ' + CDIV[div - 1].nm + '.' : 'Tu restes en division ' + CDIV[div].nm + '.'}</div><button class="primary" id="crNextS" style="margin-top:8px">Remise des prix et saison ${C.season + 1}</button></div>` : '';
  return `<p class="stats" style="margin:0 0 6px">Pas de dates : le calendrier avance dans l'ordre, à ton rythme. Cours la prochaine épreuve ou l'une des deux suivantes, ou passe-la (elle se court sans toi). Choisis les distances qui collent à ton entraînement. À la fin : les 3 premiers montent, les 3 derniers descendent.</p>
    <div class="chips" style="margin-bottom:4px">${F.map(([k, l]) => `<button class="chip ${crFilt === k ? 'on' : ''}" data-crf="${k}">${l}</button>`).join('')}</div>${rows || '<div class="stats">Aucune épreuve dans ce filtre.</div>'}${end}
    ${nx != null ? '<div class="row" style="margin-top:10px"><button id="crEndNow">Terminer la saison maintenant</button></div>' : ''}`;
}
function crTabHTML(C, R) {
  const n = R.t.length, div = C.cur.div;
  return `<table class="stand">${R.t.map((x, k) => `<tr class="${x.me ? 'me' : ''}" style="${k < 3 && div < CDIV.length - 1 ? 'box-shadow:inset 3px 0 #3ddc84' : k >= n - 3 && div > 0 ? 'box-shadow:inset 3px 0 #ff8080' : ''}"><td>${k + 1}</td><td><i style="background:${x.col}"></i>${esc(x.nm)}${x.arch ? ` <small>${esc(Race.ARCH[x.arch].label)}</small>` : ''}</td><td>${x.wins ? x.wins + ' 🥇 · ' : ''}${x.pts} pts</td></tr>`).join('')}</table>
    <div class="stats">${div < CDIV.length - 1 ? '<span style="color:#3ddc84">▌</span> montée · ' : ''}${div > 0 ? '<span style="color:#ff8080">▌</span> descente · ' : ''}Points : 30, 25, 21, 18… jusqu'au 15e ; ×1,25 au demi et aux trails de 25–30 km, ×1,5 au marathon, ×2 en ultra ; +5 pour ton objectif réussi.</div>`;
}
function crRivHTML(C) {
  const f = crField(C), H = C.h2h, s = C.season;
  const nem = f.map(c => [c, H[c.id]]).filter(([, h]) => h && h.s === s && h.sl >= 2 && h.sl > h.sw).sort((a, b) => (b[1].sl - b[1].sw) - (a[1].sl - a[1].sw))[0];
  const top = Object.entries(H).map(([id, h]) => [C.cast.find(c => c.id === id), h]).filter(([c]) => c).sort((a, b) => (b[1].w + b[1].l) - (a[1].w + a[1].l)).slice(0, 8);
  const prog = c => { const vh = c.vh || []; return vh.length > 1 ? (vh[vh.length - 1][1] >= vh[0][1] ? '+' : '') + fmt1(toDisp(vh[vh.length - 1][1] - vh[0][1])) + ' ' + uS() + ' depuis la saison ' + vh[0][0] : 'nouveau'; };
  const young = f.filter(c => c.age <= 2).sort((a, b) => b.v - a.v).slice(0, 3);
  return `${nem ? `<div style="padding:10px;border-radius:12px;background:#ff808018;margin-bottom:8px"><b>😈 Ta némésis : ${esc(nem[0].nm)}</b><div class="stats">${esc(Race.ARCH[nem[0].arch].label)} · ${nem[1].sw}–${nem[1].sl} cette saison. ${esc(nem[0].nm.split(' ')[0])} t'a devancé ${nem[1].sl} fois : la prochaine fois, c'est ton tour.</div></div>` : '<div class="stats" style="margin-bottom:8px">Pas encore de némésis cette saison : il faut te faire battre deux fois par le même coureur.</div>'}
    ${top.length ? `<b>Face-à-face en carrière</b><table class="stand">${top.map(([c, h]) => `<tr><td><i style="background:${c.col}"></i>${esc(c.nm)} <small>${esc(Race.ARCH[c.arch].label)} · ${esc(CDIV[c.div].nm)}${c.ret ? ' · retraité' : ''}</small></td><td>${h.w}–${h.l}</td><td><small>${prog(c)}</small></td></tr>`).join('')}</table>` : '<div class="stats">Tes face-à-face apparaîtront après ta première épreuve.</div>'}
    ${young.length ? `<b>Talents à surveiller</b>${young.map(c => `<div class="stats">🌱 ${esc(c.nm)} · ${esc(Race.ARCH[c.arch].label)} · ${fmt1(toDisp(c.v))} ${uS()} · ${prog(c)}</div>`).join('')}` : ''}
    <div class="stats" style="margin-top:8px">Les rivaux progressent avec l'âge, ralentissent en fin de carrière puis prennent leur retraite : pour rester devant, il faut continuer à t'améliorer.</div>`;
}
function crNewsHTML(C) {
  return `<div style="font-weight:800;font-size:15px;margin-bottom:4px">📰 Le Journal du trail</div>${C.news.length ? C.news.slice(0, 25).map(n => `<div class="hrow"><div class="t" style="white-space:normal"><span>Saison ${n.s}</span><b style="white-space:normal;font-weight:600">${esc(n.txt)}</b></div></div>`).join('') : '<div class="stats">Les nouvelles arriveront après la première épreuve.</div>'}`;
}
function crShopHTML(C) {
  const camp = C.camp ? CCAMP.find(x => x.id === C.camp.id) : null;
  return `<div class="stats">💰 Budget : <b style="color:var(--tx)">${cMoney(C.cash)}</b>, gagné avec tes résultats, tes objectifs et tes commanditaires.</div>
    <b style="display:block;margin-top:10px">Équipement (décoratif)</b>${CSHOP.map(it => `<div class="hrow"><div class="t"><b>${esc(it.nm)}</b><span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${it.v};margin-right:6px"></i>${cMoney(it.$)}</span></div>${C.owned.includes(it.id) ? '<span class="stats">✓ à toi</span>' : `<button data-crbuy="${it.id}" ${C.cash < it.$ ? 'disabled' : ''}>Acheter</button>`}</div>`).join('')}
    <b style="display:block;margin-top:10px">Stages d'entraînement</b>
    ${camp ? `<div class="stats">${esc(camp.nm)} acheté : fais la séance guidée pour activer le bonus.</div><button class="primary" id="crCampGo" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>Faire le stage</button>` : CCAMP.map(cp => `<div class="hrow"><div class="t"><b>${esc(cp.nm)}</b><span>${esc(cp.why)} · ${cMoney(cp.$)}</span></div><button data-crcamp="${cp.id}" ${C.cash < cp.$ || C.bonus ? 'disabled' : ''}>Acheter</button></div>`).join('')}
    <div class="stats" style="margin-top:6px">Un stage est une vraie séance guidée sur le tapis. Son bonus porte seulement sur les points de championnat, jamais sur la vitesse.</div>`;
}
function crHallHTML(C) {
  const order = ['5', '10', '15', '21', '28', '42', '50'];
  return `<b>Tes saisons</b>${C.hall.length ? `<table class="stand">${C.hall.slice().reverse().map(h => `<tr><td>Saison ${h.s}</td><td>${CDIV[h.div].ic} ${CDIV[h.div].nm}</td><td>${h.rank <= 3 ? ['🥇', '🥈', '🥉'][h.rank - 1] + ' ' : ''}${ord(h.rank)}/${h.of} · ${h.pts} pts${h.up ? ' ⬆' : h.down ? ' ⬇' : ''}</td></tr>${h.aw ? `<tr><td colspan="3" class="stats" style="padding-top:0;white-space:normal;text-align:left">🏅 ${esc(h.aw.join(' · '))}</td></tr>` : ''}`).join('')}</table>` : '<div class="stats">Ta première saison n\'est pas encore terminée.</div>'}
    ${C.legacy ? `<div class="stats">Avant les saisons : ${C.legacy.n} courses de l'ancienne carrière.</div>` : ''}
    <b style="display:block;margin-top:10px">Records par distance (carrière)</b>${order.filter(k => C.prs[k]).map(k => `<div class="stats">${CCAT[k][0]} : <b style="color:var(--tx)">${fmtTime(C.prs[k].t)}</b> · ${esc(C.prs[k].nm)} (saison ${C.prs[k].s})</div>`).join('') || '<div class="stats">Aucun encore.</div>'}
    <b style="display:block;margin-top:10px">Temple de la renommée</b>${C.champs.length ? C.champs.slice(-12).reverse().map(x => `<div class="stats">Saison ${x.s} · ${CDIV[x.div].ic} ${CDIV[x.div].nm} : ${esc(x.nm)}</div>`).join('') : '<div class="stats">Les champions de chaque division apparaîtront ici.</div>'}`;
}
function bindCareer(box) {
  const C = crGet(), re = () => renderRaces(), demoNo = () => { if (isDemo()) { toast('Mode démo : rien n\'est enregistré.'); return true; } return false; };
  box.querySelectorAll('[data-crt]').forEach(b => b.onclick = () => { crTab = b.dataset.crt; re(); setTimeout(() => { const h = $('crHub'); if (h) h.scrollIntoView({ block: 'start' }); }, 0); });
  box.querySelectorAll('[data-crf]').forEach(b => b.onclick = () => { crFilt = b.dataset.crf; re(); setTimeout(() => { const h = $('crHub'); if (h) h.scrollIntoView({ block: 'start' }); }, 0); });
  box.querySelectorAll('[data-crrun]').forEach(b => b.onclick = () => crRun(+b.dataset.crrun));
  box.querySelectorAll('[data-crskip]').forEach(b => b.onclick = () => crSkip(+b.dataset.crskip));
  box.querySelectorAll('[data-crsp]').forEach(b => b.onclick = () => { if (demoNo()) return; const o = C.cur.offers.find(x => x.id === b.dataset.crsp); C.cur.sp = o; crNews(C, crSpNm(o.id) + ' te commandite pour la saison ' + C.season + '.'); crSave(C); re(); });
  box.querySelectorAll('[data-crbuy]').forEach(b => b.onclick = () => { if (demoNo()) return; const it = CSHOP.find(x => x.id === b.dataset.crbuy); if (C.cash < it.$) return; C.cash -= it.$; C.owned.push(it.id); crSave(C); if (typeof gamePop === 'function') gamePop('🎁', it.nm + ' : à toi !', 'Mets-le dans Vestiaire › Équipement.'); else toast(it.nm + ' : à toi !'); re(); });
  box.querySelectorAll('[data-crcamp]').forEach(b => b.onclick = () => { if (demoNo()) return; const cp = CCAMP.find(x => x.id === b.dataset.crcamp); if (C.cash < cp.$) return; C.cash -= cp.$; C.camp = { id: cp.id, since: new Date().toISOString(), wid: 'camp-' + cp.id }; crSave(C); re(); });
  const cg = box.querySelector('#crCampGo'); if (cg) cg.onclick = () => { const cp = CCAMP.find(x => x.id === C.camp.id); startWorkout({ id: C.camp.wid, name: cp.nm, segs: crCampSegs(cp.id) }); };
  const ns = box.querySelector('#crNextS'); if (ns) ns.onclick = () => { if (demoNo()) return; if (typeof showCeremony === 'function') return showCeremony(); crEndSeason(C); crSave(C); crTab = 'hall'; re(); toast('Saison ' + C.season + ' : nouveau calendrier, nouveaux rivaux !'); };
  const en = box.querySelector('#crEndNow'); if (en) en.onclick = () => { if (demoNo()) return; if (!confirm('Terminer la saison maintenant ? Les épreuves restantes se courent sans toi.')) return; for (const e of C.cur.evs) if (!C.cur.res[e.i]) crSimEvent(C, e.i); crSave(C); re(); };
}


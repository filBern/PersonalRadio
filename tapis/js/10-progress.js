/* PeakRun · Progression : XP, badges, défis, lièvres, allures adaptatives, cardio */
/* ================= Progression façon jeu : XP, niveaux, équipement, badges, défis, lièvres, « pas à 100 % », cardio =================
   Inspiré de ce que font bien Zwift (XP, déblocages, RoboPacers, défis de la semaine), Peloton (points, séries, badges),
   Runna (« Not Feeling 100% », allures qui s'adaptent) et iFIT (SmartAdjust, cardio). Tout est calculé à partir de l'historique :
   rien n'est perdu et les séances passées comptent. */

/* ---------- XP et niveaux ---------- */
const XP_LEVEL = n => Math.round(120 * Math.pow(Math.max(0, n - 1), 1.6)); // XP cumulée pour atteindre le niveau n
function xpOf(h) { return Math.round(20 + (h.km || 0) * 12 + (h.dplus || 0) * 0.15 + Math.min(60, (h.sec || 0) / 120)); }
function totalXP() {
  const h = store.get('history', []), rh = store.get('raceHistory', []), ch = store.get('chal', {});
  let xp = h.reduce((a, x) => a + xpOf(x), 0);
  for (const r of rh) if (r.rank) xp += r.rank === 1 ? 80 : r.rank <= 3 ? 40 : r.rank <= 10 ? 15 : 0, xp += Math.max(0, (r.of || 0) - (r.rank || 0)) * 2;
  xp += Object.values(ch).filter(Boolean).length * 150;
  xp += Object.keys(store.get('cotw', {})).length * 100; // course de la semaine
  try { xp += carXP(); } catch (e) {} // carrière
  xp += rh.filter(r => r.duel && r.duel.won).length * 30; // duels de ligue gagnés
  xp += store.get('muscu', []).length * 40; // séances de renforcement
  xp += badgeList().filter(b => b.ok).length * 50;
  return xp;
}
function levelOf(xp) { let n = 1; while (xp >= XP_LEVEL(n + 1)) n++; return { n, cur: xp - XP_LEVEL(n), need: XP_LEVEL(n + 1) - XP_LEVEL(n), xp }; }

/* ---------- Équipement à débloquer ---------- */
const GEAR = {
  shirt: [[1, '#ff8a3d', 'Orange'], [2, '#3a7bd5', 'Bleu'], [4, '#2e7d4f', 'Vert forêt'], [7, '#8e44ad', 'Mauve'], [11, '#111111', 'Noir'], [15, '#d4af37', 'Or'], [20, '#c0392b', 'Rouge Coureur des Bois']],
  hat: [[1, '', 'Aucun'], [3, 'casquette', 'Casquette'], [5, 'tuque', 'Tuque à pompon'], [8, 'bandeau', 'Bandeau']],
  shoes: [[1, '#f2f2f2', 'Blancs'], [6, '#ff6b1a', 'Orange fluo'], [9, '#4cd964', 'Vert lime'], [13, '#111111', 'Noirs']],
  vest: [[1, '', 'Aucune'], [10, '#2b2f36', 'Veste de trail']],
  lamp: [[1, false, 'Aucune'], [12, true, 'Frontale']]
};
// équipement gagné par un exploit (plutôt que par le niveau)
const ACH = {
  kom: ['Signe le meilleur temps d\'une montée chronométrée', () => store.get('komWins', 0) >= 1],
  podium: ['Finis dans le top 3 d\'une course', () => store.get('raceHistory', []).some(r => r.rank && r.rank <= 3 && r.kind !== 'pacer')],
  remi: ['Bats Rémi G. dans une course', () => store.get('raceHistory', []).some(r => (r.beat || []).includes('remi'))],
  sprint: ['Signe le meilleur temps d\'un sprint chronométré', () => store.get('sprWins', 0) >= 1],
  champion: ['Termine une saison de ligue sur le podium', () => store.get('seasons', []).some(x => x.rank <= 3)]
};
GEAR.shirt.push(['kom', '#f7d117', 'Jaune du grimpeur'], ['sprint', '#2fb4ff', 'Bleu éclair']);
// équipement des commanditaires de la carrière (contrat rempli)
for (const [id, k, v, l] of [['racine', 'shoes', '#7a5230', 'Racine & Roc'], ['seve', 'vest', '#c0712b', 'Sève Turbo'], ['brume', 'shirt', '#2e5e8c', 'Brumevent'], ['sommet', 'shirt', '#4a2e6e', 'Altimètre Sommet']]) {
  ACH['sp_' + id] = ['Remplis le contrat du commanditaire ' + l + ' (Carrière)', () => { try { return carSpOwned(id); } catch (e) { return false; } }];
  GEAR[k].push(['sp_' + id, v, l]);
} GEAR.shoes.push(['podium', '#d4af37', 'Dorés']); GEAR.vest.push(['remi', '#7a1f1f', 'Veste du tombeur']); GEAR.hat.push(['champion', 'couronne', 'Couronne de champion']);
try { carGearHook(GEAR, ACH); } catch (e) {} // boutique et titre de la carrière
const gearLocked = (lv0, n) => typeof lv0 === 'string' ? !(ACH[lv0] && ACH[lv0][1]()) : n < lv0;
const GEAR_LBL = { shirt: 'Maillot', hat: 'Couvre-chef', shoes: 'Souliers', vest: 'Veste', lamp: 'Lampe' };
function avatar() { return Object.assign({ shirt: '#ff8a3d', hat: '', shoes: '#f2f2f2', vest: '', lamp: false }, store.get('avatar', {})); }
function playerDef() { const a = avatar(); return { id: 'me', name: 'Toi', color: a.shirt, player: true, gear: { hat: a.hat, hatColor: a.hat === 'tuque' ? '#c0392b' : a.hat === 'bandeau' ? '#ffffff' : a.hat === 'couronne' ? '#e8c547' : '#222222', shoes: a.shoes, vest: a.vest, lamp: a.lamp } }; }
function unlocksAt(n) { const o = []; for (const k in GEAR) for (const [lv, , lbl] of GEAR[k]) if (lv === n && lv > 1) o.push(GEAR_LBL[k] + ' : ' + lbl); return o; }

/* ---------- Badges (calculés à partir de l'historique) ---------- */
function badgeList() {
  const h = store.get('history', []), rh = store.get('raceHistory', []), lg = store.get('league', { results: [] }), st = typeof streaks === 'function' ? streaks(h) : { days: 0, weeks: 0 };
  const km = h.reduce((a, x) => a + (x.km || 0), 0), dp = h.reduce((a, x) => a + (x.dplus || 0), 0), maxKm = Math.max(0, ...h.map(x => x.km || 0)), maxSec = Math.max(0, ...h.map(x => x.sec || 0));
  const beatRemi = (lg.results || []).some(r => { const me = r.rows.find(x => x.id === 'me'), re = r.rows.find(x => x.id === 'remi'); return me && me.rank && re && (!re.rank || me.rank < re.rank); });
  const seasons = store.get('seasonsDone', 0), pacer = store.get('pacerBest', 0), chal = Object.values(store.get('chal', {})).filter(Boolean).length;
  return [
    ['👟', 'Premier pas', 'Termine une séance', h.length >= 1],
    ['5️⃣', '5 km d\'un coup', 'Une séance de 5 km ou plus', maxKm >= 5],
    ['🔟', '10 km d\'un coup', 'Une séance de 10 km ou plus', maxKm >= 10],
    ['🥈', 'Demi-marathon', '21,1 km d\'un coup', maxKm >= 21.1],
    ['⏱', 'Une heure', 'Une heure d\'effort sans arrêter', maxSec >= 3600],
    ['⌛', 'Deux heures', 'Deux heures d\'effort', maxSec >= 7200],
    ['🛣', '100 km', '100 km cumulés sur le tapis', km >= 100],
    ['🌍', '500 km', '500 km cumulés', km >= 500],
    ['⛰', 'Grimpeur', '1000 m de D+ cumulés', dp >= 1000],
    ['🏔', 'Everest maison', '8849 m de D+ cumulés', dp >= 8849],
    ['🏁', 'Première course', 'Termine une course contre le peloton', rh.length >= 1],
    ['🥉', 'Podium', 'Finis dans le top 3', rh.some(r => r.rank && r.rank <= 3)],
    ['🏆', 'Victoire', 'Gagne une course', rh.some(r => r.rank === 1)],
    ['⚡', 'Tombeur de Rémi', 'Bats Rémi G. dans une épreuve de la ligue', beatRemi],
    ['🔥', 'Série de 7', '7 jours actifs de suite', st.days >= 7],
    ['📆', '4 semaines', '4 semaines actives d\'affilée', st.weeks >= 4],
    ['🐇', 'Collé au lièvre', 'Reste 90 % du temps avec un lièvre', pacer >= 0.9],
    ['🎯', 'Défi relevé', 'Réussis un défi de la semaine', chal >= 1],
    ['🤖', 'Pilote dressé', '10 préférences apprises par le pilote auto', (typeof AP !== 'undefined' ? AP.n : 0) >= 10],
    ['🏅', 'Saison bouclée', 'Termine une saison de ligue', seasons >= 1 || (lg.results || []).length >= 5],
    ['👑', 'Roi de la montagne', 'Signe le meilleur temps d\'une montée chronométrée', store.get('komWins', 0) >= 1],
    ['✂', 'Survivant', 'Finis dans le top 3 d\'une course à élimination', rh.some(r => r.elim && r.rank && r.rank <= 3)],
    ['⚔', 'Duelliste', 'Gagne 5 duels de ligue', rh.filter(r => r.duel && r.duel.won).length >= 5],
    ['🏁', 'Carrière lancée', 'Monte en division Nationale en carrière', (() => { try { return carDivMax() >= 1; } catch (e) { return false; } })()],
    ['🏔️', 'Élite', 'Monte en division Élite en carrière', (() => { try { return carDivMax() >= 2; } catch (e) { return false; } })()],
    ['👑', 'Champion', 'Gagne le championnat d\'une division en carrière', (() => { try { return carChamp(); } catch (e) { return false; } })()],
    ['🦉', 'Coureur de nuit', 'Termine une course carrière de nuit à la frontale', (() => { try { return carNight(); } catch (e) { return false; } })()],
    ['📅', 'Semaine parfaite', 'Fais toutes les séances de tapis d\'une semaine du programme', (() => { try { const dn = store.get('done', {}); for (let w = 1; w <= PLAN.WEEKS; w++) { let nT = 0, nD = 0; for (let k = 0; k < 7; k++) { const x = PLAN.session(w, k); if (x && x.segs) { nT++; if (dn[x.id]) nD++; } } if (nT && nD === nT) return true; } } catch (e) {} return false; })()]
  ].map(([ic, nm, ds, ok]) => ({ ic, nm, ds, ok: !!ok }));
}

/* ---------- Défi de la semaine ---------- */
const mondayKey = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
function weekChallenge() {
  const wk = mondayKey(new Date()), hv = Race.hash(wk) % 6, rkeys = Object.keys(Program.ROUTES).filter(k => Program.ROUTES[k].km <= 30 && !k.startsWith('g_'));
  const since = Date.parse(wk + 'T00:00'), h = store.get('history', []).filter(x => Date.parse(x.date) >= since), rh = store.get('raceHistory', []).filter(x => Date.parse(x.date) >= since);
  const lad = Race.ladder(getRating()), me = lad.findIndex(x => x.me), rival = lad[Math.max(0, me - 1)];
  const route = Program.ROUTES[rkeys[Race.hash(wk + 'r') % rkeys.length]];
  const C = [
    { t: 'Cours 15 km cette semaine', p: h.reduce((a, x) => a + x.km, 0), goal: 15, u: 'km' },
    { t: 'Cumule 500 m de D+ cette semaine', p: h.reduce((a, x) => a + (x.dplus || 0), 0), goal: 500, u: 'm' },
    { t: 'Fais 3 séances cette semaine', p: h.length, goal: 3, u: 'séances' },
    { t: 'Termine une course sur « ' + route.name + ' » (complet ou les premiers km)', p: rh.some(x => x.title && x.title.includes(route.name)) ? 1 : 0, goal: 1, u: '', route },
    { t: 'Reste 80 % du temps avec un lièvre sur au moins 5 km', p: store.get('pacerWeek', {})[wk] || 0, goal: 1, u: '' },
    { t: 'Bats ' + (rival && !rival.me ? rival.name : 'un coureur plus rapide que toi') + ' dans une course', p: rh.some(x => (x.beat || []).includes(rival && rival.id)) ? 1 : 0, goal: 1, u: '' }
  ];
  // à partir du 14 décembre 2026 : deux défis de plus (la semaine en cours garde son défi)
  C.push({ t: 'Signe le meilleur temps d\'une montée chronométrée', p: rh.some(x => x.komRank === 1) ? 1 : 0, goal: 1, u: '' },
    { t: 'Finis dans le top 3 d\'une course à élimination', p: rh.some(x => x.elim && x.rank && x.rank <= 3) ? 1 : 0, goal: 1, u: '' });
  const c = C[wk >= '2026-12-14' ? Race.hash(wk) % C.length : hv]; c.wk = wk; c.done = c.p >= c.goal;
  if (c.done && !isDemo()) { const ch = store.get('chal', {}); if (!ch[wk]) { ch[wk] = true; store.set('chal', ch); setTimeout(() => { toast('🎯 Défi de la semaine réussi : +150 XP !', 5000); safe(() => Voice.say('Défi de la semaine réussi !')); }, 600); } }
  return c;
}

/* ---------- Annonce des gains après une activité ---------- */
function afterActivity(untethered) {
  if (isDemo() && !untethered) return;
  if (!untethered) setTimeout(() => safe(() => stravaSync()), 1500);
  setTimeout(() => {
    const lv = levelOf(totalXP()), prev = store.get('lastLevel', null), seen = new Set(store.get('badgesSeen', [])), nb = badgeList().filter(b => b.ok && !seen.has(b.nm));
    if (prev != null && lv.n > prev) { const un = []; for (let n = prev + 1; n <= lv.n; n++) un.push(...unlocksAt(n)); toast('⬆️ Niveau ' + lv.n + ' !' + (un.length ? ' Débloqué : ' + un.join(', ') + '.' : ''), 8000); safe(() => gamePop('⬆️', 'Niveau ' + lv.n + ' !', un.length ? 'Débloqué : ' + un.join(', ') : 'Continue comme ça.', 5000)); safe(() => Voice.say('Niveau ' + lv.n + ' atteint !')); }
    else if (nb.length) toast('🏅 Nouveau badge : ' + nb.map(b => b.nm).join(', '), 6000);
    try { const be = bestEfforts(store.get('history', [])), seen = store.get('bestSeen', null), now = {}, nw = [];
      for (const [D, l] of BEST_D) if (be[D]) { now[D] = Math.round(be[D].t); if (seen && (!seen[D] || now[D] < seen[D])) nw.push(l + ' en ' + fmtTime(now[D])); }
      store.set('bestSeen', now); if (nw.length) setTimeout(() => { toast('⚡ Nouveau meilleur temps : ' + nw.join(', ') + ' !', 7000); safe(() => Voice.say('Nouveau meilleur temps sur ' + nw[0].split(' en ')[0] + ' !')); }, 2000); } catch (e) {}
    try { const seenA = store.get('achSeen', null), okA = Object.keys(ACH).filter(k => ACH[k][1]()); if (seenA) { const nw = okA.filter(k => !seenA.includes(k)); if (nw.length) setTimeout(() => toast('🏆 Équipement gagné : ' + nw.map(k => { for (const g in GEAR) for (const it of GEAR[g]) if (it[0] === k) return it[2]; return k; }).join(', ') + ' (onglet Courses › Équipement)', 7000), 3500); } store.set('achSeen', okA); } catch (e) {}
    store.set('lastLevel', lv.n); store.set('badgesSeen', badgeList().filter(b => b.ok).map(b => b.nm));
    setTimeout(() => safe(() => { if (typeof crTrainSync === 'function') crTrainSync(); }), 2600); // bourse d'entraînement de la carrière
    renderAll();
  }, 300);
}

/* ---------- Lièvres (meneurs d'allure, comme les RoboPacers) ---------- */
const PACERS = [[7.5, 'Tortue'], [8.5, 'Renard'], [9.5, 'Chevreuil'], [10.5, 'Lynx'], [11.5, 'Loup'], [12.5, 'Orignal'], [13.5, 'Caribou'], [15, 'Faucon']];
function startPacerRun() {
  const rk = $('pcRoute').value, r = Program.ROUTES[rk], v0 = +$('pcPace').value, dv = $('pcDist').value, cut = dv === 'full' ? null : +dv;
  const course = cut ? Race.courseFromRoute(r, rk, cut, 1, true) : Race.courseFromRoute(r, rk);
  const nm = (PACERS.find(p => p[0] === v0) || [0, 'Lièvre'])[1];
  const pacer = Race.makeCPU({ id: 'pacer', name: '🐇 ' + nm + ' ' + fmt1(toDisp(v0)), arch: 'regulier', color: '#ffd84a' }, v0, 7);
  pacer.a = { ...pacer.a, noise: 0, fat: 0 };
  const names = ['Alex', 'Camille', 'Sam', 'Léa', 'Nicolas'], cpus = [pacer];
  for (let k = 0; k < 4; k++) { const c = Race.makeCPU({ id: 'pg' + k, name: names[k], arch: 'regulier', color: ['#6ea0d6', '#5ea883', '#e66e60', '#b07cc6'][k] }, v0 * (0.995 + k * 0.004), 11 + k); c.a = { ...c.a, fat: 0.01, noise: 0.01 }; cpus.push(c); }
  startRace({ kind: 'pacer', pacerV: v0, title: 'Avec le lièvre ' + nm + ' · ' + r.name + (cut ? ' (' + cut + ' km)' : ''), course, cpus, ghostKey: null, startKmh: clampS(v0 * 0.95) });
}
function pacerTick(sdt) { if (race.o.kind !== 'pacer') return; const p = race.cpus[0]; race.groupT = (race.groupT || 0) + (Math.abs(race.d - p.d) <= 15 ? sdt : 0); }
function pacerLine() {
  if (race.o.kind !== 'pacer' || race.state !== 'run') return '';
  const p = race.cpus[0], gap = race.d - p.d, pct = race.t > 0 ? Math.round(100 * (race.groupT || 0) / race.t) : 100;
  return `<div style="margin-top:4px;font-weight:700;color:${Math.abs(gap) <= 15 ? '#3ddc84' : '#ffb27a'}">${Math.abs(gap) <= 15 ? '🐇 Dans le groupe' : gap < 0 ? '🐇 Décroché : ' + gapTxt(gap, race.v).replace('▼ ', '') + ' derrière' : '🐇 Devant le lièvre : ' + gapTxt(gap, race.v).replace('▲ ', '')} · ${pct} %</div>`;
}
function pacerResult() {
  if (race.o.kind !== 'pacer') return '';
  const pct = race.t > 0 ? (race.groupT || 0) / race.t : 0;
  if (!isDemo()) { if (pct > store.get('pacerBest', 0)) store.set('pacerBest', +pct.toFixed(3)); if (pct >= 0.8 && race.course.D >= 4900) { const pw = store.get('pacerWeek', {}); pw[mondayKey(new Date())] = 1; store.set('pacerWeek', pw); } }
  return `<p>🐇 Tu es resté dans le groupe du lièvre <b>${Math.round(pct * 100)} %</b> du temps.${pct >= 0.9 ? ' Collé comme de la gomme !' : pct >= 0.6 ? ' Belle constance.' : ' Essaie un lièvre un cran plus lent la prochaine fois.'}</p>`;
}

/* ---------- « Pas à 100 % » (comme Runna) ---------- */
const NOT100 = [
  ['fatigue', '😴 Fatigué', 'Séance raccourcie d\'un quart, allures et pentes un peu plus douces'],
  ['temps', '⏰ Peu de temps', 'Moitié moins longue, même intensité'],
  ['bobo', '🩹 Petit bobo', '30 min max, tout en douceur et à plat. Si ça fait mal, arrête.']
];
function adaptSegs(segs, mode) {
  const isWarm = s => /chauffement|retour au calme|calme/i.test(s.n || '');
  if (mode === 'bobo') { const tot = Math.min(1800, segs.reduce((a, s) => a + s.d, 0)), v = Math.max(5, settings.p.facile - 1.5); return [{ d: 300, s: 5, i: 0, n: 'Marche douce' }, { d: Math.max(300, tot - 600), s: v, i: 0, n: 'Jogging très facile (arrête si ça fait mal)' }, { d: 300, s: 4.8, i: 0, n: 'Retour au calme' }]; }
  return segs.map(s => isWarm(s) ? { ...s } : mode === 'temps' ? { ...s, d: Math.max(20, Math.round(s.d * 0.5 / 5) * 5) } : { ...s, d: Math.max(20, Math.round(s.d * 0.75 / 5) * 5), s: +(s.s * 0.95).toFixed(2), i: +(s.i * 0.8).toFixed(1) });
}
function openNot100(s) {
  $('questBox').innerHTML = `<h3>Pas à 100 % aujourd'hui ?</h3><div class="qh">On adapte « ${esc(s.title)} ». Elle comptera quand même comme faite dans ton plan, et la suite ne change pas.</div>
    ${NOT100.map(([k, t, d]) => `<button class="nb" data-m="${k}" style="display:block;width:100%;text-align:left;margin-top:10px"><b>${t}</b><div class="qh" style="margin:2px 0 0">${d}</div></button>`).join('')}
    <div class="row" style="margin-top:14px"><button id="n1Cancel">Annuler</button></div>`;
  $('questSheet').classList.remove('hide');
  $('n1Cancel').onclick = () => $('questSheet').classList.add('hide');
  $('questBox').querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const m = b.dataset.m, lbl = NOT100.find(x => x[0] === m)[1].replace(/^\S+ /, '');
    $('questSheet').classList.add('hide');
    startWorkout({ id: s.id, name: s.name + ' (' + lbl.toLowerCase() + ')', segs: adaptSegs(s.segs, m) });
  });
}

/* ---------- Allures qui s'adaptent au ressenti (comme Runna / SmartAdjust) ---------- */
function paceAdvice() {
  const h = store.get('history', []).filter(x => x.feel != null && x.id).slice(0, 5), last = store.get('adaptAt', 0);
  if (h.length < 3 || (h[0] && Date.parse(h[0].date) <= last)) return raceAdvice();
  const avg = h.reduce((a, x) => a + x.feel, 0) / h.length;
  if (avg >= 2.3) return { f: 0.97, txt: 'Tes ' + h.length + ' dernières séances t\'ont semblé dures. On baisse tes allures de 3 % pour la suite ?' };
  if (avg <= 0.4) return { f: 1.02, txt: 'Tes ' + h.length + ' dernières séances t\'ont semblé faciles. On monte tes allures de 2 % ?' };
  return raceAdvice();
}
// tes courses contre le peloton mesurent ta forme : si elle s'écarte nettement de tes allures, on propose d'ajuster
function raceAdvice() {
  try {
    const rh = store.get('raceHistory', []).filter(r => !['session', 'pacer'].includes(r.kind)), last = store.get('adaptAt', 0), rating = store.get('rating', null);
    if (rh.length < 3 || !rating || Date.parse(rh[0].date) <= last) return null;
    const f = rating / (settings.p.race * 1.08); if (Math.abs(f - 1) < 0.04) return null;
    const ff = +Math.max(0.95, Math.min(1.05, f)).toFixed(3), pc = Math.round(Math.abs(ff - 1) * 100);
    return { f: ff, txt: 'Tes ' + rh.length + ' courses montrent une forme ' + (ff > 1 ? 'meilleure' : 'un peu moins bonne') + ' que tes allures actuelles (niveau ' + fmt1(toDisp(rating)) + ' ' + uS() + '). On ' + (ff > 1 ? 'monte' : 'baisse') + ' tes allures de ' + pc + ' % ?' };
  } catch (e) { return null; }
}
function applyAdvice(f) { for (const k of ['facile', 'race', 'tempo', 'inter', 'sprint']) settings.p[k] = +(settings.p[k] * f).toFixed(2); saveSettings(); store.set('adaptAt', Date.now()); rebuildProgram(); applyUnits(); toast('Allures ajustées : le programme est recalculé.'); }

/* ---------- Calibrage cardio après la séance ----------
   À la fin d'une séance faite avec la ceinture, on regarde le pouls sur les portions stables
   (allure facile, allure course, tempo), corrigé pour la pente, et on le compare à la zone visée
   par rapport au seuil du profil. Les allures s'ajustent un peu (au plus 3 % par séance, la moitié
   de l'écart mesuré) : le programme suit ton cœur au fil des semaines. */
const HRZ = { inter: { c: 1.0, lo: 0.96, hi: 1.04, nm: 'intervalles' }, facile: { c: 0.80, lo: 0.75, hi: 0.85, nm: 'facile' }, race: { c: 0.89, lo: 0.86, hi: 0.92, nm: 'allure course' }, tempo: { c: 0.95, lo: 0.92, hi: 0.98, nm: 'tempo' } };
function hrCalibrate(w, pts) {
  const cap = hrCfg().cap; if (!cap || !w || !w.segs || !pts || pts.length < 10) return null;
  if (hrCfg().auto === false) return null;
  const withHR = pts.filter(q => q[3] > 0).length / pts.length; if (withHR < 0.7) return { skip: 'pouls capté seulement ' + Math.round(withHR * 100) + ' % du temps' };
  // découpe en segments prévus
  let t0 = 0; const acc = {};
  for (const s of w.segs) {
    const t1 = t0 + s.d, gf = typeof gradeFactor === 'function' ? gradeFactor(s.i || 0) : 1;
    // allure visée par ce segment : d'abord sa vitesse telle quelle, sinon sa vitesse ramenée à plat (sorties en côte)
    let key = null, best = 0.07;
    for (const cand of [s.s, s.s / gf]) { for (const k of ['facile', 'race', 'tempo']) { const e = Math.abs(cand / settings.p[k] - 1); if (e < best) { best = e; key = k; } } if (key) break; }
    const minD = key === 'facile' ? 180 : 120;
    if (key && s.d >= minD) {
      const from = t0 + Math.min(90, s.d * 0.35), win = pts.filter(q => q[0] >= from && q[0] <= t1 && q[3] > 0);
      if (win.length >= 4) {
        const a = win[0], b = win[win.length - 1], dt = b[0] - a[0];
        if (dt >= 40) {
          const v = (b[1] - a[1]) / dt * 3.6, hr = win.reduce((x, q) => x + q[3], 0) / win.length;
          // ratio vitesse réelle / vitesse prévue : tient compte des boutons +/− et du régulateur
          if (v > 2) { const A = acc[key] = acc[key] || { t: 0, hr: 0, rv: 0 }; A.t += dt; A.hr += hr * dt; A.rv += Math.max(0.7, Math.min(1.3, v / s.s)) * dt; }
        }
      }
    }
    t0 = t1;
  }
  // répétitions d'intervalles : pouls maximal de chaque répétition (jusqu'à 20 s après)
  { let t = 0; const reps = [];
    for (const s of w.segs) { const t1 = t + s.d;
      if (typeof isRep === 'function' && isRep(s) && s.d >= 60) { const win = pts.filter(q => q[0] >= t && q[0] <= t1 + 20 && q[3] > 0), run2 = pts.filter(q => q[0] >= t && q[0] <= t1);
        if (win.length >= 3 && run2.length >= 2) { const v = (run2[run2.length - 1][1] - run2[0][1]) / Math.max(1, run2[run2.length - 1][0] - run2[0][0]) * 3.6; reps.push({ pk: Math.max(...win.map(q => q[3])), rv: Math.max(0.7, Math.min(1.3, v / s.s)) }); } }
      t = t1; }
    if (reps.length >= 3) { const late = reps.slice(1); // la 1re répétition sert d'échauffement cardio
      acc.inter = { t: 9999, hr: late.reduce((x, r) => x + r.pk, 0) / late.length * 9999, rv: late.reduce((x, r) => x + r.rv, 0) / late.length * 9999, reps: reps.length }; } }
  const out = [];
  for (const [k, A] of Object.entries(acc)) {
    if (A.t < 360) continue;
    const hr = A.hr / A.t, rv = A.rv / A.t, r = hr / cap, Z = HRZ[k];
    // facteur d'allure qui aurait placé le pouls au centre de la zone (pouls ~ proportionnel à la vitesse dans cette plage)
    const vt = rv * (1 - (r - Z.c) * 1.1);
    let f = 1; if (r > Z.hi || r < Z.lo) f = 1 + 0.5 * (vt - 1); else if (Math.abs(r - Z.c) > 0.02) f = 1 + 0.3 * (vt - 1);
    f = Math.max(0.97, Math.min(1.03, f));
    out.push({ k, hr: Math.round(hr), pct: Math.round(r * 100), zone: Math.round(Z.lo * cap) + '–' + Math.round(Z.hi * cap), min: Math.round(A.t / 60), reps: A.reps, f: +f.toFixed(3), from: settings.p[k], to: +(settings.p[k] * f).toFixed(2) });
  }
  return out.length ? { items: out } : { skip: 'pas assez de portions stables (au moins 6 min à allure facile, course ou tempo)' };
}
function hrCalibApply(c) {
  if (!c || !c.items) return;
  const before = { ...settings.p }, ch = c.items.filter(x => Math.abs(x.f - 1) >= 0.005);
  if (!ch.length) return;
  for (const x of ch) {
    settings.p[x.k] = x.to;
    if (x.k === 'inter') settings.p.sprint = +(settings.p.sprint * (1 + (x.f - 1) * 0.5)).toFixed(2);
    if (x.k === 'tempo') for (const k2 of ['inter', 'sprint']) settings.p[k2] = +(settings.p[k2] * (1 + (x.f - 1) * 0.5)).toFixed(2);
    if (x.k === 'facile') settings.p.hike = +(settings.p.hike * (1 + (x.f - 1) * 0.5)).toFixed(2);
  }
  saveSettings(); store.set('hrCalibUndo', { at: Date.now(), p: before });
  const log = store.get('hrCalibLog', []); log.unshift({ date: new Date().toISOString(), items: ch.map(x => ({ k: x.k, hr: x.hr, pct: x.pct, from: x.from, to: x.to })) }); store.set('hrCalibLog', log.slice(0, 60));
  safe(rebuildProgram); safe(applyUnits);
}
function hrCalibUndo() { const u = store.get('hrCalibUndo', null); if (!u) return; settings.p = u.p; saveSettings(); store.set('hrCalibUndo', null); const l = store.get('hrCalibLog', []); l.shift(); store.set('hrCalibLog', l); safe(rebuildProgram); safe(applyUnits); toast('Allures remises comme avant la séance.'); }
function hrCalibHTML(c) {
  if (!c) return '';
  if (c.skip) return `<div class="endNote">❤ Calibrage cardio : rien ajusté (${esc(c.skip)}).</div>`;
  const rows = c.items.map(x => { const Z = HRZ[x.k], d = x.to - x.from;
    return `<div>❤ <b>${Z.nm}</b> : ${x.reps ? x.hr + ' bpm au maximum des répétitions en moyenne (' + x.reps + ' répétitions' : x.hr + ' bpm en moyenne sur ' + x.min + ' min ('}${x.reps ? ', ' : ''}${x.pct} % de ton seuil, zone visée ${x.zone}). ${Math.abs(x.f - 1) < 0.005 ? 'Pile dans la zone : allure gardée.' : (d < 0 ? 'Un peu haut' : 'Un peu bas') + ' : allure ' + fmt1(toDisp(x.from)) + ' → <b>' + fmt1(toDisp(x.to)) + ' ' + uS() + '</b>.'}</div>`; }).join('');
  const changed = c.items.some(x => Math.abs(x.f - 1) >= 0.005);
  return `<div class="endNote" style="line-height:1.5">${rows}${changed ? '<div class="stats" style="margin-top:4px">Le programme utilise déjà ces allures. <a href="#" id="hrCalUndo">Annuler</a></div>' : ''}</div>`;
}

/* ---------- Ceinture cardio Bluetooth (affichage seulement) ---------- */
const HR = { bpm: 0, dev: null, sum: 0, n: 0, max: 0 };
async function connectHR() {
  if (!navigator.bluetooth) return toast('Bluetooth non disponible dans ce navigateur (utilise Bluefy).');
  try {
    // la dernière ceinture, sans repasser par la liste si le navigateur le permet (getDevices) ; sinon la liste habituelle
    let dev = null; const last = gstore.get('hrLast', null);
    if (last && last.id && navigator.bluetooth.getDevices && !HR.dev) { try { dev = (await navigator.bluetooth.getDevices()).find(d => d.id === last.id) || null; if (dev) log('cardio : dernière ceinture retrouvée (' + (dev.name || '?') + ')'); } catch (e) { dev = null; } }
    if (dev) { try { await hrAttach(dev); } catch (e) { log('cardio : dernière ceinture injoignable, choix dans la liste'); dev = null; } }
    if (!dev) dev = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    gstore.set('hrLast', { id: dev.id || '', name: dev.name || '' });
    HR.dev = dev; HR.first = false; HR.want = true; HR.everDev = true; HR.sim = null;
    dev.addEventListener('gattserverdisconnected', hrLost);
    if (!dev.gatt.connected) await hrAttach(dev);
    toast('Ceinture cardio connectée : ' + (dev.name || '')); log('ceinture cardio connectée : ' + (dev.name || '?'));
  } catch (e) { if (e && e.name !== 'NotFoundError') { toast('Connexion cardio impossible : ' + (e.message || e)); log('cardio : ' + (e.message || e)); } if (HR.dev && !HR.dev.gatt.connected) HR.dev = null; }
  paintHR(); safe2(renderHRCard);
}
async function hrAttach(dev) {
  const ch = await (await (await dev.gatt.connect()).getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
  ch.addEventListener('characteristicvaluechanged', e => {
    const v = e.target.value; if (!v || v.byteLength < 2) return;
    const f = v.getUint8(0), b = (f & 1) && v.byteLength >= 3 ? v.getUint16(1, true) : v.getUint8(1);
    if (!b) return; // 0 = la ceinture ne capte pas encore le cœur
    HR.bpm = b; HR.t = Date.now();
    if (!HR.first) { HR.first = true; log('cardio : premier battement reçu (' + b + ' bpm)'); }
    if (run.w || race.active) { HR.sum += b; HR.n++; HR.max = Math.max(HR.max, b); }
    paintHR();
  });
  await ch.startNotifications();
}
async function hrLost() {
  HR.bpm = 0; paintHR(); if (!HR.want || !HR.dev) return;
  log('ceinture cardio déconnectée, reconnexion…');
  for (let k = 0; k < 5 && HR.dev && HR.want; k++) {
    await new Promise(r => setTimeout(r, 2000));
    try { await hrAttach(HR.dev); log('ceinture cardio reconnectée'); return; } catch (e) {}
  }
  toast('Ceinture cardio déconnectée. Reconnecte-la avec ❤.'); HR.dev = null; paintHR();
}
function paintHR() { safe2(renderSetup); const t = HR.bpm ? '❤ ' + HR.bpm : ''; document.querySelectorAll('.hrChip').forEach(el => { el.textContent = t; el.classList.toggle('hide', !HR.bpm); }); const a = document.getElementById('aHR'); if (a) a.classList.toggle('hide', !!HR.dev || (isDemo() && !!HR.bpm)); const bt = document.getElementById('btnHR'); if (bt) bt.textContent = HR.dev ? '❤ Connectée' + (HR.bpm ? ' · ' + HR.bpm + ' bpm' : ' · en attente du pouls') : 'Connecter une ceinture cardio'; }
function renderHRCard() {
  const el = $('hrCard'); if (!el) return; const c = hrCfg();
  el.innerHTML = `<div class="stats">Ta fréquence cardiaque s'affiche pendant les séances et les courses. Avec un seuil, elle peut aussi régler ta vitesse.</div>
    <div class="row" style="margin-top:8px"><button id="btnHR">${HR.dev ? '❤ Connectée' + (HR.bpm ? ' · ' + HR.bpm + ' bpm' : '') : 'Connecter une ceinture cardio'}</button></div>
    <h4 style="margin:14px 0 4px;font-size:14px">Régulateur cardio</h4>
    <div class="set"><div><label>Seuil de ${esc(PROFILE.name)} (bpm)</label><input id="hrCap" type="number" inputmode="numeric" min="100" max="220" placeholder="Aucun" value="${c.cap || ''}"></div>
      <div><label>S'applique</label><label style="display:flex;gap:6px;align-items:center;color:var(--tx)"><input type="checkbox" id="hrRace" style="width:auto" ${c.race ? 'checked' : ''}> En course</label><label style="display:flex;gap:6px;align-items:center;color:var(--tx);margin-top:4px"><input type="checkbox" id="hrRun" style="width:auto" ${c.run ? 'checked' : ''}> En séance</label></div></div>
    <label style="display:flex;gap:8px;align-items:center;color:var(--tx);margin-top:10px"><input type="checkbox" id="hrAuto" style="width:auto" ${c.auto !== false ? 'checked' : ''}> Ajuster mes allures selon mon pouls après chaque séance</label>
    <div class="stats" style="margin-top:4px">Avec la ceinture et un seuil, l'app compare ton pouls sur les portions faciles, à allure course et tempo à la zone visée (facile ≈ 75–85 % du seuil, course ≈ 86–92 %, tempo ≈ 92–98 %, sommet des répétitions d'intervalles ≈ 96–104 %). Tes allures bougent d'au plus 3 % par séance. Pendant les intervalles, si ton pouls reste nettement sous ton seuil, les répétitions suivantes accélèrent de 0,3 km/h (au plus +1 km/h), et ralentissent s'il le dépasse nettement.${(store.get('hrCalibLog', []) || []).length ? '<br>Derniers ajustements : ' + store.get('hrCalibLog', []).slice(0, 3).map(l => new Date(l.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) + ' (' + l.items.map(i => HRZ[i.k].nm + ' ' + fmt1(toDisp(i.from)) + '→' + fmt1(toDisp(i.to))).join(', ') + ')').join(' · ') : ''}</div>
    <div class="stats" style="margin-top:8px">Si ton pouls reste au-dessus du seuil environ 8 secondes, la vitesse baisse de 0,3 km/h, puis encore toutes les 10 secondes s'il le faut (jusqu'à −4 km/h). Quand il redescend 5 bpm sous le seuil, elle remonte doucement jusqu'à ta vitesse prévue. Le régulateur ne fait jamais accélérer au-delà de ce qui est prévu. C'est toi qui choisis ton seuil : ce n'est pas un avis médical.</div>`;
  $('btnHR').onclick = connectHR;
  const save = () => { const v = parseInt($('hrCap').value, 10); settings.hr = { cap: v >= 100 && v <= 220 ? v : null, race: $('hrRace').checked, run: $('hrRun').checked, auto: $('hrAuto').checked }; saveSettings(); };
  $('hrCap').onchange = () => { save(); if ($('hrCap').value && !hrCfg().cap) toast('Seuil entre 100 et 220 bpm.'); };
  $('hrRace').onchange = save; $('hrRun').onchange = save; $('hrAuto').onchange = save;
}
/* ---------- Régulateur cardio : baisse la vitesse si le pouls dépasse le seuil du profil ---------- */
const HRG = { ema: 0, hiT: 0, loT: 0, cool: 0, adj: 0, said: 0 };
function hrCfg() { return Object.assign({ cap: null, race: true, run: true }, settings.hr || {}); }
function hrNow() { return HR.bpm && Date.now() - (HR.t || 0) < 10000 ? HR.bpm : 0; }
function hrReset() { Object.assign(HRG, { ema: 0, hiT: 0, loT: 0, cool: 0, adj: 0 }); }
function hrSimTick(dt) { // en démo seulement, et seulement si aucune ceinture n'a jamais été connectée : pouls simulé pour essayer le régulateur
  if (!isDemo() || HR.dev || HR.everDev || gstore.get('hrLast', null)) return;
  const target = 62 + (ctl.speed || 0) * 8.5 + Math.max(0, ctl.incline) * 4;
  HR.sim = (HR.sim || 70) + (target - (HR.sim || 70)) * Math.min(1, dt / 25); HR.bpm = Math.round(HR.sim); HR.t = Date.now(); paintHR();
}
function hrGovern(dt, kind) {
  const c = hrCfg();
  if (isDemo()) { // sans tapis (démo) : l'app ne peut pas te ralentir, elle t'avertit avec ta vraie ceinture
    const cap = c.cap || 180, bpm = HR.dev ? hrNow() : 0; if (!bpm) { HRG.hiT = 0; return 0; }
    HRG.ema = HRG.ema ? HRG.ema + (bpm - HRG.ema) * Math.min(1, dt / 6) : bpm;
    HRG.hiT = HRG.ema > cap ? HRG.hiT + dt : 0;
    if (HRG.hiT >= 6 && Date.now() - (HRG.warn || 0) > 30000) {
      HRG.warn = Date.now(); log('cardio : ' + Math.round(HRG.ema) + ' bpm au-dessus du seuil ' + cap);
      toast('❤ Pouls trop haut : ' + bpm + ' bpm (seuil ' + cap + '). Ralentis' + (ctl.bike ? ' ou baisse la résistance.' : '.') + (c.cap ? '' : ' Règle ton seuil dans Réglages.'), 7000);
      safe(() => { beep(); Voice.say('Pouls trop haut : ralentis.', true); });
    }
    return 0;
  } if (!c.cap || !c[kind]) { HRG.adj = 0; return 0; }
  const bpm = hrNow(); if (!bpm) return HRG.adj; // signal perdu : on garde la correction actuelle
  HRG.ema = HRG.ema ? HRG.ema + (bpm - HRG.ema) * Math.min(1, dt / 6) : bpm;
  HRG.cool -= dt;
  if (HRG.ema > c.cap) { HRG.hiT += dt; HRG.loT = 0; } else if (HRG.ema < c.cap - 5) { HRG.loT += dt; HRG.hiT = 0; } else { HRG.hiT = 0; HRG.loT = 0; }
  if (HRG.hiT >= 8 && HRG.cool <= 0 && HRG.adj > -4) {
    HRG.adj = +(HRG.adj - 0.3).toFixed(1); HRG.cool = 10; log('régulateur cardio : ' + Math.round(HRG.ema) + ' bpm > ' + c.cap + ' → ' + HRG.adj + ' km/h');
    if (Date.now() - HRG.said > 90000) { HRG.said = Date.now(); safe(() => Voice.say('Pouls au-dessus de ton seuil : on ralentit un peu.')); }
  } else if (HRG.loT >= 15 && HRG.adj < 0 && HRG.cool <= 0) { HRG.adj = Math.min(0, +(HRG.adj + 0.2).toFixed(1)); HRG.cool = 15; log('régulateur cardio : retour vers la vitesse prévue (' + HRG.adj + ')'); }
  return HRG.adj;
}
const hrApply = (base, adj) => adj < 0 ? Math.round(Math.max(Math.min(base, 4.5), base + adj) * 10) / 10 : base;
function hrLine() { const c = hrCfg(), b = hrNow(); if (!b) return HR.dev ? '<div style="font-size:13px;margin-top:2px;color:#ff6b6b">❤ -- · pas de signal (mouille les électrodes)</div>' : ''; return `<div style="font-size:13px;margin-top:2px;color:${HRG.adj < 0 ? '#ffb27a' : '#ff6b6b'}">❤ ${b}${c.cap ? ' / ' + c.cap : ''}${HRG.adj < 0 ? ' · ralenti de ' + fmt1(toDisp(-HRG.adj)) : ''}${isDemo() && !HR.dev && !HR.everDev ? ' (simulé)' : ''}${isDemo() && HR.dev && b > (c.cap || 180) ? ' · <b>trop haut : ralentis</b>' : ''}</div>`; }

/* ---------- Carte « jeu » en haut de l'onglet Courses ---------- */
function renderGameCard() {
  const el = $('gx'); if (!el) return;
  const lv = levelOf(totalXP()), bl = badgeList(), got = bl.filter(b => b.ok).length, c = weekChallenge(), a = avatar();
  const nextUn = (() => { for (let n = lv.n + 1; n < lv.n + 30; n++) { const u = unlocksAt(n); if (u.length) return 'Niveau ' + n + ' : ' + u.join(', '); } return 'Tout est débloqué !'; })();
  const vx = $('vxCard'); if (vx) vx.innerHTML = `<h2 class="gh2">⬆️ Niveau, équipement et badges</h2><div class="card">
    <div style="display:flex;align-items:center;gap:12px"><div style="width:46px;height:46px;border-radius:50%;background:${a.shirt};display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:900;color:#fff;border:3px solid #fff3">${lv.n}</div>
      <div style="flex:1"><b>Niveau ${lv.n}</b> <span class="stats">· ${lv.xp} XP</span><div class="bar" style="margin:6px 0 2px"><i style="width:${Math.round(100 * lv.cur / lv.need)}%;background:linear-gradient(90deg,#3ddc84,#ff8a3d)"></i></div><div class="stats">${lv.need - lv.cur} XP avant le niveau ${lv.n + 1} · ${esc(nextUn)}</div></div></div>
    <div class="row" style="margin-top:10px"><button id="btnAvatar">🎽 Équipement</button><button id="btnBadges">🏅 Badges ${got}/${bl.length}</button></div>
    <div id="gxPanel"></div></div>`;
  el.innerHTML = `<h2>Défi de la semaine</h2><div class="card"><div style="display:flex;gap:10px;align-items:center"><div style="font-size:26px">${c.done ? '✅' : '🎯'}</div><div style="flex:1"><b>${esc(c.t)}</b><div class="stats">${c.goal > 1 ? Math.min(c.goal, Math.round(c.p)) + ' / ' + c.goal + ' ' + c.u + ' · ' : ''}${c.done ? 'Réussi : +150 XP' : '+150 XP · se termine dimanche soir'}</div>${c.goal > 1 ? `<div class="bar"><i style="width:${Math.min(100, Math.round(100 * c.p / c.goal))}%"></i></div>` : ''}</div></div></div>
  <h2>Courir avec un lièvre</h2><div class="card set">
    <div class="full stats">Un meneur d'allure à vitesse constante (ajustée selon la pente) et son petit groupe. Reste avec eux le plus longtemps possible.</div>
    <div><label>Lièvre</label><select id="pcPace">${PACERS.map(([v, n]) => `<option value="${v}" ${Math.abs(v - getRating()) < 0.6 ? 'selected' : ''}>${n} · ${fmt1(toDisp(v))} ${uS()}</option>`).join('')}</select></div>
    <div><label>Distance</label><select id="pcDist"><option value="5">5 km</option><option value="10" selected>10 km</option><option value="21.1">21,1 km</option><option value="full">Parcours complet</option></select></div>
    <div class="full"><label>Tracé</label><select id="pcRoute">${RCATS.map(([cat, lbl]) => `<optgroup label="${lbl}">${Object.entries(Program.ROUTES).filter(([, r]) => r.cat === cat).map(([k, r]) => `<option value="${k}" ${k === 'montreal42' ? 'selected' : ''}>${esc(r.name)} · ${r.km} km</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="full"><button class="primary" id="btnPacer" style="width:100%" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>Partir avec le lièvre</button></div></div>`;
  $('btnPacer').onclick = startPacerRun;
  if ($('btnBadges')) $('btnBadges').onclick = () => { const p = $('gxPanel'); if (p.dataset.v === 'b') { p.innerHTML = ''; p.dataset.v = ''; return; } p.dataset.v = 'b'; p.innerHTML = `<div class="bgrid">${bl.map(b => `<div class="bdg ${b.ok ? '' : 'off'}"><div class="i">${b.ic}</div><b>${esc(b.nm)}</b><span>${esc(b.ds)}</span></div>`).join('')}</div>`; };
  if ($('btnAvatar')) $('btnAvatar').onclick = () => {
    const p = $('gxPanel'); if (p.dataset.v === 'a') { p.innerHTML = ''; p.dataset.v = ''; return; } p.dataset.v = 'a';
    p.innerHTML = Object.entries(GEAR).map(([k, items]) => `<div style="margin-top:10px"><div class="stats">${GEAR_LBL[k]}</div><div class="chips">${items.map(([lv0, val, lbl]) => { const lk = gearLocked(lv0, lv.n), ach = typeof lv0 === 'string'; return `<button class="chip ${String(a[k]) === String(val) ? 'on' : ''}" data-k="${k}" data-v="${val}" ${lk ? 'disabled' : ''} ${ach ? `title="${esc(ACH[lv0][0])}"` : ''}>${k === 'shirt' || k === 'shoes' ? `<i style="background:${val}"></i>` : ''}${ach ? '🏆 ' : ''}${esc(lbl)}${lk ? ' 🔒' + (ach ? '' : lv0) : ''}</button>`; }).join('')}</div></div>`).join('') + `<div class="stats" style="margin-top:8px">Ton équipement apparaît sur ton coureur en 3D. Les pièces 🏆 se gagnent par un exploit :</div><div class="stats">${Object.entries(ACH).map(([, [d, f]]) => (f() ? '✅ ' : '🔒 ') + esc(d)).join('<br>')}</div>`;
    p.querySelectorAll('.chip').forEach(b => b.onclick = () => { const av = avatar(), k = b.dataset.k; av[k] = k === 'lamp' ? b.dataset.v === 'true' : b.dataset.v; store.set('avatar', av); if ($('t-gear') && !$('t-gear').classList.contains('hide')) { safe(renderGear); } else renderGameCard(); $('btnAvatar').click(); });
  };
}

renderHRCard();


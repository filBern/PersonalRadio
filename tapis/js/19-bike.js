/* PeakRun · Vélo ProForm / NordicTrack iFit */
/* ===================== Vélo ProForm / NordicTrack iFit (Bluetooth) =====================
   Même protocole FitPro que le tapis, mais l'appareil vélo répond sous le numéro 7 (8 sur les plus récents).
   Champs lus : 2 résistance (0 à 10 000), 3 watts, 5 cadence, 12 mode ; champ 1 : inclinaison du vélo (× 100).
   Sources : pilote ProForm vélo de QZ (qdomyos-zwift), trames de résistance et d'inclinaison « Tour de France ».
   La vitesse affichée et utilisée en course est virtuelle : calculée à partir de tes watts et de la pente. */
const FP_DEVS = [2, 7, 8];
const BK = { ftp: () => +(settings.bikeFtp || 0) || 180, kg: () => +(settings.bikeKg || 0) || 75, ergT: 0, ergW: 0, res: 30, resSet: null, base: 30, incSet: 0, incT: 0, resT: 0, wSum: 0, wN: 0, hasInc: false, lastW: 0 };
let FP_BIKE_DEV = 7;
// vitesse sur route (km/h) pour une puissance et une pente données : P = v·(m·g·(Crr·cos + sin) + ½·ρ·CdA·v²)
function bikeV(P, g, kg) {
  const m = (kg || BK.kg()) + 9, th = Math.atan((g || 0) / 100), F0 = m * 9.81 * (0.005 * Math.cos(th) + Math.sin(th)), k = 0.5 * 1.2 * 0.32;
  P = Math.max(0, P || 0);
  let lo = 0, hi = 25; // m/s
  for (let i = 0; i < 50; i++) { const v = (lo + hi) / 2, need = v * (F0 + k * v * v); if (need > P) hi = v; else lo = v; }
  return Math.min(70, Math.max(0, lo * 3.6));
}
// CPU en course vélo : leur niveau de course à pied devient une puissance, autour de la tienne
function bikeCpuSpeed(c, course, g, t, frac) {
  const a = c.a, rel = c.v0 / Math.max(6, getRating());
  let P = BK.ftp() * 0.8 * Math.pow(rel, 1.15);
  if (g > 2 && c.arch === 'grimpeur') P *= 1.07;
  if (g < -2 && c.arch === 'descendeur') P *= 1.2;
  const lenF = Math.min(2, Math.max(0.5, course.D / 25000));
  P *= 1 - a.fat * lenF * frac * frac;
  if (a.start && frac < 0.2) P *= 1 + a.start * (1 - frac / 0.2);
  if (a.kick && frac > 0.85) P *= 1 + a.kick * 1.5 * (frac - 0.85) / 0.15;
  P *= 1 + a.noise * (Math.sin(t / 37 + c.p1) + 0.6 * Math.sin(t / 11 + c.p2)) / 1.6;
  return bikeV(P, g);
}
// un parcours de course à pied devient un parcours vélo : même profil, 2,5 fois plus long
function bikeCourse(c) {
  if (!c || c.bike) return c;
  const secs = c.sections.map(s => ({ len: s.len * 2.5, g: s.g, n: s.n }));
  const meta = { ...c }; delete meta.sections; delete meta.D; delete meta.dplus; delete meta.ravitos; delete meta.key; delete meta.name;
  return Race.makeCourse((c.key || c.name) + ':velo', '🚴 ' + c.name, secs, { ...meta, bike: true });
}
const bikeAvgW = () => BK.wN ? Math.round(BK.wSum / BK.wN) : undefined;
const resPct = () => Math.round(BK.res);
const bkAdj = () => (run.adjS || 0) / (settings.stepKmh || 0.5) * 20; // chaque appui sur +/- = 20 W

/* ---------- Connexion ---------- */
class BikeSim extends DemoTransport { // vélo simulé : pédale tout seul à 85 tr/min
  async open() { this.bikeSim = true; log('Mode démo : vélo simulé'); }
  async write() {}
  close() {}
}
async function connectBike(demo) {
  ctl.t = null;
  Object.assign(ctl, { asm: new FitPro.Assembler(), pending: null, ready: false, failed: false, armed: true, owned: true, mode: 3, bike: true, watts: 0, cad: 0, speed: 0, actual: 0, target: 0, incline: 0 });
  ctl.lim = { minS: 0, maxS: 99, minI: -10, maxI: 20 };
  Object.assign(BK, { res: 30, resSet: null, base: 30, incSet: 0, ergW: 0, wSum: 0, wN: 0, hasInc: false });
  setStatus('Connexion…', 'busy');
  try {
    if (demo) { ctl.t = new BikeSim(); await ctl.t.open(); }
    else {
      if (!navigator.bluetooth) { toast("Ce navigateur ne gère pas le Bluetooth. Sur iPhone/iPad, ouvre cette page dans l'app Bluefy.", 8000); setStatus('Déconnecté', 'err'); return; }
      ctl.t = new BleTransport(); await ctl.t.open(onChunk, () => fail('Bluetooth déconnecté'));
      await bikeHandshake();
    }
    await pollBike();
    ctl.ready = true;
    setStatus(demo ? 'Vélo démo' : 'Vélo connecté', 'ok');
    safe(() => gstore.set('tmLast', demo ? gstore.get('tmLast', 'ifit') : 'bike'));
    onConnected(!!demo);
    toast(demo ? 'Vélo simulé : séances et courses vélo en démo (rien n\'est enregistré).' : 'Vélo connecté. Va dans Entraînement › Vélo, ou lance une course libre en vélo.', 6000);
    loop();
  } catch (e) {
    log('Échec de connexion du vélo : ' + (e && e.message || e));
    setStatus('Déconnecté', 'err'); ctl.bike = false;
    toast(e && e.name === 'NotFoundError' ? 'Aucun appareil choisi.' : 'Connexion au vélo impossible : ' + (e && e.message || e), 8000);
    try { ctl.t && ctl.t.close(); } catch (x) {}
  }
}
async function bikeHandshake() {
      const d = await tx(2, 0x81, [], false, 'infos appareil');
      FP_BIKE_DEV = d[0] === 8 ? 8 : 7;
      try { await tx(FP_BIKE_DEV, 0x80, [], false, 'appareils'); } catch (e) { log('vélo : ' + e.message); ctl.failed = false; }
      const s = await tx(2, 0x82, [0, 0, 0], false, 'infos système'), v = await tx(2, 0x84, [0, 0], false, 'version');
      log('<< ' + hex(d)); log('<< ' + hex(s)); log('<< ' + hex(v));
      const un = FitPro.computeUnlock(d, s, v);
      if (un.length) { try { await tx(FP_BIKE_DEV, 0x90, un, false, 'déverrouillage'); } catch (e) { log('vélo : déverrouillage refusé (' + e.message + ')'); ctl.failed = false; } }
      // l'inclinaison n'existe pas sur tous les vélos : on essaie une fois
      try { const f = await tx(FP_BIKE_DEV, 2, FitPro.readFields([1, 2, 3, 5, 12])); BK.hasInc = !!FitPro.decodeFields(f, [1, 2, 3, 5, 12]); } catch (e) { BK.hasInc = false; ctl.failed = false; }
      log('vélo : inclinaison ' + (BK.hasInc ? 'disponible' : 'absente'));
}
async function bikeResume() { // reconnexion automatique du vélo (retour d'une autre app, coupure Bluetooth)
  setStatus('Reconnexion…', 'busy');
  Object.assign(ctl, { failed: false, pending: null }); ctl.asm.reset();
  await ctl.t.reopen();
  await bikeHandshake(); await pollBike();
  ctl.ready = true; setStatus('Vélo connecté', 'ok'); log('vélo reconnecté');
  if (run.w) run.paused = false; if (race.active) race.paused = false;
  toast('Vélo reconnecté.', 3000); loop();
}

/* ---------- Lecture et commandes ---------- */
function bikeGrade() { return race.active && race.state === 'run' && race.course ? Race.gradeAt(race.course, Math.min(race.d, race.course.D - 1)) : (BK.hasInc ? ctl.incline : 0); }
async function pollBike() {
  if (ctl.t && ctl.t.bikeSim) {
    const t = performance.now() / 1000, cad = 85 + 4 * Math.sin(t / 9);
    if (BK.resSet != null) BK.res += Math.sign(BK.resSet - BK.res) * Math.min(Math.abs(BK.resSet - BK.res), 4);
    ctl.cad = Math.round(cad); ctl.watts = Math.round((25 + BK.res * 3.1) * Math.pow(cad / 85, 1.5) * (1 + Math.max(0, ctl.incline) * 0.02));
    if (BK.hasIncSim !== false) ctl.incline = BK.incSet;
  } else {
    const ids = BK.hasInc ? [1, 2, 3, 5, 12] : [2, 3, 5, 12];
    const fr = await tx(FP_BIKE_DEV, 2, FitPro.readFields(ids)), v = FitPro.decodeFields(fr, ids);
    if (fr[0] === 7 || fr[0] === 8) FP_BIKE_DEV = fr[0];
    if (!v) throw new Error('données du vélo illisibles : ' + hex(fr));
    BK.res = v[2] / 100; ctl.watts = v[3] > 3000 ? 0 : v[3]; ctl.cad = v[5];
    if (BK.hasInc) ctl.incline = FitPro.signedHundredths(v[1]);
  }
  ctl.mode = ctl.cad > 0 ? 2 : 3; ctl.owned = true; ctl.armed = true;
  const g = bikeGrade();
  ctl.speed = ctl.cad > 0 ? bikeV(ctl.watts, g) : 0; ctl.actual = ctl.speed;
  if (race.active && race.state === 'run') ctl.incline = g; // le D+ de la course suit le parcours
  if (ctl.mode === 2 && (run.w || race.active)) { BK.wSum += ctl.watts; BK.wN++; }
  safe(bikeAuto);
}
const bikeRes = pct => { pct = Math.max(1, Math.min(100, pct)); BK.resSet = pct; if (ctl.t && ctl.t.bikeSim) return; queue.push(() => tx(FP_BIKE_DEV, 2, FitPro.writeFields({ 2: Math.round(pct * 100) }), true, 'résistance ' + Math.round(pct) + ' %')); };
const bikeInc = g => { g = Math.max(-10, Math.min(20, Math.round(g * 2) / 2)); BK.incSet = g; BK.incT = performance.now(); if (ctl.t && ctl.t.bikeSim) return; if (!BK.hasInc) return; queue.push(() => tx(FP_BIKE_DEV, 2, FitPro.writeFields({ 1: FitPro.wireHundredths(g) }), true, 'inclinaison ' + g + ' %')); };
// séance : la cible arrive en watts (premier argument) ; en course, la vitesse demandée par le jeu ne sert pas
async function bikeTarget(w, inc) {
  if (run.w && !race.active) { BK.ergW = Math.max(40, (w || 0) - (run.adjS || 0) + bkAdj()); BK.ergT = 0; if (inc != null && BK.hasInc !== false) bikeInc(inc); }
}
async function bikeStop() { BK.ergW = 0; }
// toutes les quelques secondes : séance = la résistance suit tes watts cibles ; course = la pente fait varier la résistance et l'inclinaison
function bikeAuto() {
  const now = performance.now();
  if (BK.resSet != null && Math.abs(BK.res - BK.resSet) > 4 && now - BK.resT > 6000 && !(ctl.t && ctl.t.bikeSim)) { BK.base += BK.res - BK.resSet; BK.resSet = BK.res; } // tu as changé de vitesse au guidon : on garde ton choix
  if (run.w && !race.active && BK.ergW && ctl.cad >= 50 && now - BK.ergT > 3000) {
    BK.ergT = now; const err = (BK.ergW - ctl.watts) / BK.ergW;
    if (Math.abs(err) > 0.05) { BK.resT = now; bikeRes((BK.resSet != null ? BK.resSet : BK.res) + Math.max(-12, Math.min(12, err * 40))); }
  }
  if (race.active && race.state === 'run' && race.course && now - BK.resT > 3000) {
    const ahead = Race.gradeAt(race.course, Math.min(race.d + 15, race.course.D - 1));
    const want = Math.max(3, Math.min(95, BK.base + 4 * ahead));
    if (BK.resSet == null || Math.abs(want - BK.resSet) >= 3) { BK.resT = now; bikeRes(want); }
    if (Math.abs(ahead - BK.incSet) >= 0.5 && now - BK.incT > 3000) bikeInc(ahead);
  }
}

/* ---------- Séances vélo (puissance en % de ton FTP) ----------
   Pensées pour un coureur de trail : endurance sans impact, force en côte à basse cadence, seuil, VO2 max, vélocité. */
const BKW = (() => {
  const S = (min, p, n, c, i) => ({ d: Math.round(min * 60), p, n, c, i: i || 0 });
  const wu = [S(5, 0.5, 'Échauffement', 85), S(3, 0.65, 'Échauffement', 90)], cd = [S(5, 0.45, 'Retour au calme', 85)];
  const rep = (k, a, b) => Array.from({ length: k }, (_, j) => [...a, ...(j < k - 1 ? b : [])]).flat();
  return [
    { id: 'bk-endu45', grp: 'Endurance', name: 'Endurance 45 min', why: 'Volume aérobie sans impact pour les jambes. Zone 2 : tu peux parler.', segs: [...wu, S(32, 0.65, 'Endurance', 90), ...cd] },
    { id: 'bk-endu75', grp: 'Endurance', name: 'Sortie longue 70 min', why: 'Remplace une sortie longue de course quand tes jambes ont besoin de repos.', segs: [...wu, S(25, 0.65, 'Endurance', 90), S(10, 0.75, 'Tempo doux', 88), S(22, 0.65, 'Endurance', 90), ...cd] },
    { id: 'bk-recup', grp: 'Endurance', name: 'Récupération 30 min', why: 'Le lendemain d\'une grosse course : on fait circuler sans fatiguer.', segs: [S(30, 0.5, 'Récupération', 90)] },
    { id: 'bk-tempo', grp: 'Seuil', name: 'Tempo 3 × 10 min', why: 'Endurance musculaire au rythme d\'une course de 10 à 20 km.', segs: [...wu, ...rep(3, [S(10, 0.85, 'Tempo', 90)], [S(4, 0.55, 'Récupération', 90)]), ...cd] },
    { id: 'bk-sweet', grp: 'Seuil', name: 'Sweet spot 2 × 15 min', why: 'Juste sous le seuil : le meilleur rapport fatigue / progrès.', segs: [...wu, S(15, 0.9, 'Sweet spot', 90), S(5, 0.55, 'Récupération', 90), S(15, 0.9, 'Sweet spot', 90), ...cd] },
    { id: 'bk-seuil', grp: 'Seuil', name: 'Seuil 4 × 8 min', why: 'Repousser ton seuil : le rythme d\'une heure de course.', segs: [...wu, ...rep(4, [S(8, 1.0, 'Seuil', 92)], [S(4, 0.55, 'Récupération', 90)]), ...cd] },
    { id: 'bk-vo2', grp: 'VO2 max', name: 'VO2 max 5 × 3 min', why: 'Augmente ton moteur. Dur, mais court.', segs: [...wu, ...rep(5, [S(3, 1.15, 'VO2 max', 95)], [S(3, 0.5, 'Récupération', 85)]), ...cd] },
    { id: 'bk-3030', grp: 'VO2 max', name: '30/30 × 12', why: 'Intervalles courts : beaucoup de temps près de ta VO2 max, sans finir à plat.', segs: [...wu, ...rep(12, [S(0.5, 1.25, 'Effort', 100)], [S(0.5, 0.5, 'Souffle', 85)]), ...cd] },
    { id: 'bk-sprint', grp: 'VO2 max', name: 'Sprints 8 × 20 s', why: 'Puissance et coordination, bon rappel avant une course.', segs: [...wu, S(5, 0.65, 'Endurance', 90), ...rep(8, [S(1 / 3, 1.6, 'Sprint', 105)], [S(2 + 2 / 3, 0.5, 'Récupération', 85)]), ...cd] },
    { id: 'bk-force', grp: 'Force en côte', name: 'Force 5 × 5 min à 60 tr/min', why: 'Comme une longue montée de trail : grosse force, cadence basse. Reste assis, dos gainé.', segs: [...wu, ...rep(5, [S(5, 0.85, 'Force, 60 tr/min', 60, 4)], [S(3, 0.55, 'Récupération', 90)]), ...cd] },
    { id: 'bk-cote', grp: 'Force en côte', name: 'Côtes enchaînées 40 min', why: 'Simule les montées de Duchesnay : la pente du vélo monte, la puissance suit.', segs: [...wu, ...rep(4, [S(4, 0.8, 'Montée 4 %', 75, 4), S(3, 0.9, 'Montée 7 %', 68, 7)], [S(3, 0.5, 'Descente', 90, -2)]), ...cd] },
    { id: 'bk-velo', grp: 'Vélocité', name: 'Vélocité 6 × 2 min à 105 tr/min', why: 'Jambes rapides et souples : se transfère à la cadence de course.', segs: [...wu, ...rep(6, [S(2, 0.7, 'Cadence 105', 105)], [S(2, 0.55, 'Facile', 85)]), ...cd] },
    { id: 'bk-pyra', grp: 'Vélocité', name: 'Pyramide 45 min', why: '1-2-3-4-3-2-1 min de plus en plus fort, puis on redescend.', segs: [...wu, ...[1, 2, 3, 4, 3, 2, 1].flatMap((m, j, a) => [S(m, 0.8 + 0.08 * Math.min(j, a.length - 1 - j), 'Palier ' + m + ' min', 92), ...(j < a.length - 1 ? [S(2, 0.55, 'Récupération', 88)] : [])]), ...cd] },
    { id: 'bk-ftp', grp: 'Test', name: 'Test FTP 20 min', why: 'Le plus fort possible pendant 20 min, régulier. Ton FTP = 95 % de ta moyenne : l\'app le propose à la fin.', segs: [...wu, S(5, 1.05, 'Réveil', 95), S(5, 0.5, 'Récupération', 88), S(20, 1.05, 'Test : à fond, régulier', 90), ...cd], ftpTest: true }
  ];
})();
function bikeSegs(w) { const F = BK.ftp(); return w.segs.map(s => ({ d: s.d, s: Math.round(s.p * F), i: s.i, n: s.n, c: s.c, p: s.p })); }
function bikeStart(id) {
  const w = BKW.find(x => x.id === id); if (!w) return;
  if (!ctl.ready || !ctl.bike) { toast('Connecte d\'abord le vélo (ou essaie le vélo en démo) dans la zone de connexion.', 6000); const c = $('connectCard'); if (c) { c.classList.remove('hide'); c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (run.w || race.active) return toast('Termine d\'abord ce qui roule.');
  BK.wSum = 0; BK.wN = 0;
  startWorkout({ id: w.id, name: '🚴 ' + w.name, segs: bikeSegs(w), bike: true, ftpTest: !!w.ftpTest });
}
function renderBike() {
  const el = $('t-bike'); if (!el) return;
  const F = BK.ftp(), hist = store.get('history', []).filter(x => x.bike), wk = hist.filter(x => Date.now() - Date.parse(x.date) < 7 * 864e5);
  const mins = s => s.reduce((a, x) => a + x.d, 0) / 60, grp = [...new Set(BKW.map(w => w.grp))];
  el.innerHTML = `<div class="card"><h2 style="margin-top:0">Vélo</h2>
    <p class="hint" style="margin:0 0 10px">Séances guidées en watts : la résistance du vélo s'ajuste toute seule pour tenir la puissance cible. Respecte surtout la cadence indiquée.</p>
    <div class="row" style="gap:10px;flex-wrap:wrap;align-items:end">
      <label style="flex:1;min-width:130px">FTP (watts)<input id="bkFtp" type="number" min="60" max="500" step="5" value="${F}"></label>
      <label style="flex:1;min-width:130px">Ton poids (kg)<input id="bkKg" type="number" min="35" max="160" step="1" value="${BK.kg()}"></label>
    </div>
    <p class="stats" style="margin:8px 0 0">Ton FTP, c'est la puissance que tu peux tenir environ une heure. Inconnu ? Fais le « Test FTP 20 min ». Le poids sert à la vitesse virtuelle en course.</p>
    ${hist.length ? `<p class="stats" style="margin:6px 0 0">Cette semaine : ${wk.length} sortie${wk.length > 1 ? 's' : ''}, ${Math.round(wk.reduce((a, x) => a + (x.sec || 0), 0) / 60)} min.</p>` : ''}
    ${ctl.bike ? '' : '<div class="row" style="margin-top:10px;gap:8px"><button class="primary" id="bkConn">Connecter le vélo</button><button id="bkDemo">Essayer en démo</button></div>'}</div>
    ${grp.map(g => `<h2>${esc(g)}</h2>${BKW.filter(w => w.grp === g).map(w => { const m = Math.round(mins(w.segs)), pk = Math.max(...w.segs.map(s => s.p)); return `<div class="card" style="padding:14px 16px">
      <div style="display:flex;gap:10px;align-items:center;justify-content:space-between"><div style="min-width:0"><b>${esc(w.name)}</b><div class="stats">${m} min, jusqu'à ${Math.round(pk * F)} W</div></div>
      <button class="${ctl.bike ? 'primary' : ''}" data-bk="${w.id}" style="flex:none">▶ Démarrer</button></div>
      <div class="hint" style="margin:6px 0 0">${esc(w.why)}</div>
      <div class="bkbars" aria-hidden="true">${w.segs.map(s => `<i style="flex:${s.d};height:${Math.max(10, Math.min(100, s.p * 70))}%;background:${s.p >= 1.05 ? '#c0392b' : s.p >= 0.88 ? '#d9822b' : s.p >= 0.7 ? '#2f8f83' : '#8fb3ad'}"></i>`).join('')}</div></div>`; }).join('')}`).join('')}`;
  const sv = () => { settings.bikeFtp = Math.max(60, Math.min(500, +$('bkFtp').value || 180)); settings.bikeKg = Math.max(35, Math.min(160, +$('bkKg').value || 75)); store.set('settings', settings); };
  $('bkFtp').onchange = () => { sv(); renderBike(); }; $('bkKg').onchange = sv;
  el.querySelectorAll('[data-bk]').forEach(b => b.onclick = () => bikeStart(b.dataset.bk));
  if ($('bkConn')) $('bkConn').onclick = () => connectBike(false);
  if ($('bkDemo')) $('bkDemo').onclick = () => connectBike(true);
}

/* ---------- Affichage : watts et cadence à la place de la vitesse et de l'inclinaison ---------- */
(function () {
  extend('render', "vélo : watts, cadence et cibles en watts à l'écran", function (r0) {
    r0();
    if (!ctl.bike) return;
    const lab = (sel, txt) => { const e = document.querySelector(sel); if (e && e.firstChild && e.firstChild.nodeType === 3) e.firstChild.textContent = txt; };
    lab('.m.sp .l', 'Puissance '); lab('.m.in .l', 'Cadence');
    $('vSpeed').textContent = Math.round(ctl.watts || 0); $('vInc').textContent = Math.round(ctl.cad || 0);
    const us = document.querySelector('.m.sp .unitS'), ui = document.querySelector('.m.in .v small'); if (us) us.textContent = 'W'; if (ui) ui.textContent = 'tr/min';
    $('vPace').textContent = (ctl.speed || 0) >= 1 ? '· ' + fmt1(toDisp(ctl.speed)) + ' ' + uS() : '';
    const sb = document.querySelector('#setupBar .sbRow b'); if (sb) sb.textContent = 'Vélo';
    if ($('spUp')) { $('spUp').textContent = '+ 20 W'; $('spDown').textContent = '− 20 W'; }
    if ($('inUp') && !BK.hasInc && !(ctl.t && ctl.t.bikeSim)) { $('inUp').classList.add('hide'); $('inDown').classList.add('hide'); }
    const s = curSeg();
    if (run.w && s) {
      const tw = Math.round(BK.ergW || s.s);
      $('segTarget').innerHTML = `<b>${tw} W</b>${s.c ? '<br>' + s.c + ' tr/min' : ''}${s.i ? '<br>pente ' + fmt1(s.i) + ' %' : ''}` + (typeof hrLine === 'function' ? hrLine() : '');
      const n = run.w.segs[run.idx + 1];
      $('segNext').textContent = n ? 'Ensuite : ' + (n.n ? n.n + ', ' : '') + fmtTime(n.d) + ' à ' + Math.round(n.s + bkAdj()) + ' W' + (n.c ? ', ' + n.c + ' tr/min' : '') : 'Dernier segment';
      const pr = $('prof'); if (pr && !pr.dataset.bk) { pr.innerHTML = pr.innerHTML.replace(/Vitesse/g, 'Puissance').split(' ' + uS() + '<').join(' W<'); }
      for (const id of ['upNext', 'upNext2']) { const up = $(id); if (!up) continue; let k = run.idx + 1;
        up.querySelectorAll(':scope > div').forEach(row => { const sp = row.querySelectorAll('span'), x = run.w.segs[k]; if (sp.length < 2 || !x || !row.querySelector('b')) return; sp[sp.length - 1].textContent = fmtTime(x.d) + ' · ' + Math.round(x.s + bkAdj()) + ' W' + (x.c ? ' · ' + x.c + ' tr/min' : ''); k++; }); }
    }
  });
})();
(function () { // course : watts et cadence dans le panneau, +/- = résistance
  extend('raceHUD', 'vélo : watts, cadence et résistance dans le panneau de course', function (h0) {
    h0();
    if (!ctl.bike || !race.active) return;
    const el = $('aInfo'); if (!el || !el.firstElementChild) return;
    el.firstElementChild.innerHTML = `<b>${fmt1(toDisp(race.v || 0))}</b> ${uS()} · <b>${Math.round(ctl.watts || 0)}</b> W · ${Math.round(ctl.cad || 0)} tr/min`;
    const l2 = el.children[1]; if (l2) l2.innerHTML = l2.innerHTML.replace('tapis', 'résistance ' + resPct() + ' % · vélo');
    const sp = $('aSpeed'); if (sp) { sp.textContent = resPct(); const u = sp.parentElement && sp.parentElement.querySelector('span'); if (u) u.textContent = 'résistance %'; }
    const au = $('aAuto'); if (au) au.classList.add('hide');
  });
  const m0 = $('aMinus').onclick, p0 = $('aPlus').onclick;
  $('aMinus').onclick = () => { if (!ctl.bike) return m0(); BK.base = Math.max(3, BK.base - 5); BK.resT = 0; toast('Plus facile : résistance de base ' + Math.round(BK.base) + ' %', 1500); };
  $('aPlus').onclick = () => { if (!ctl.bike) return p0(); BK.base = Math.min(90, BK.base + 5); BK.resT = 0; toast('Plus dur : résistance de base ' + Math.round(BK.base) + ' %', 1500); };
})();
(function () { // course libre en vélo : parcours vélo, pas d'échauffement à pied, carrière réservée à la course à pied
  extend('startRace', "vélo : parcours vélo, pas d'échauffement à pied, carrière réservée à la course", async function (s0, o) {
    if (ctl.bike) { if (o.career) return toast('La carrière se court à pied. Avec le vélo, lance une course libre.', 6000); o.course = bikeCourse(o.course); o.bike = true; BK.wSum = 0; BK.wN = 0; BK.base = 30; BK.resSet = null; }
    const r = await s0(o);
    if (ctl.bike && race.active && race.state === 'warm') safe(endWarm);
    return r;
  });
  extend('endWorkout', 'vélo : test FTP, nouveau FTP proposé', function (e0, ok) { // test FTP : on propose le nouveau FTP
    const w = run.w, avg = bikeAvgW(), r = e0(ok);
    if (ok && w && w.ftpTest && avg && !isDemo()) { const f = Math.round(avg * 0.95 / 5) * 5; setTimeout(() => { if (confirm('Test FTP : moyenne ' + avg + ' W. Nouveau FTP estimé : ' + f + ' W. L\'enregistrer ?')) { settings.bikeFtp = f; store.set('settings', settings); safe(renderBike); } }, 1500); }
    return r;
  });
})();
$('btnBike').onclick = () => connectBike(false);
$('btnBikeDemo').onclick = () => connectBike(true);

(function () { // annonces vocales des séances vélo : watts et cadence
  extend('segSpeech', 'vélo : annonces en watts et cadence', function (v0, s, first) {
    if (!ctl.bike) return v0(s, first);
    return (first ? 'C\'est parti. ' : '') + (s.n ? s.n + '. ' : '') + sayDur(s.d) + ' à ' + Math.round(s.s + bkAdj()) + ' watts' + (s.c ? ', cadence ' + s.c : '');
  });
})();

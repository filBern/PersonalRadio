/* PeakRun · Moments forts en course
   Dépassement (+1 place), rival qui revient sur toi, dernier kilomètre, arrivée vue de côté au ralenti.
   Une bannière et un petit son sur l'iPad, la même bannière sur le projecteur. Le pilotage du tapis ne change pas. */
const RM = { rank: null, cand: null, candT: 0, seen: {}, lastKm: false, fin: false, lastT: 0 };
function rmTone(notes) { // petit son (pas de fichier) : suite de notes [fréquence, durée]
  try {
    const C = RM.ac || (RM.ac = new (window.AudioContext || window.webkitAudioContext)()); if (C.state === 'suspended') C.resume();
    let t = C.currentTime + 0.02;
    for (const [f, d] of notes) { const o = C.createOscillator(), g = C.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(C.destination); o.start(t); o.stop(t + d + 0.03); t += d * 0.85; }
  } catch (e) {}
}
const RM_SND = { up: [[660, 0.12], [880, 0.18]], down: [[440, 0.14], [330, 0.2]], warn: [[520, 0.1], [520, 0.1]], km: [[587, 0.12], [740, 0.12], [880, 0.22]], fin: [[523, 0.14], [659, 0.14], [784, 0.14], [1047, 0.35]] };
function rmShow(a, b, kind, force) {
  const now = performance.now(); if (!force && now - RM.lastT < 5000) return; RM.lastT = now;
  if (typeof CAST !== 'undefined') CAST.moment = { a, b, t: now }; // le projecteur l'affiche aussi
  const A = $('arena'); if (!A) return;
  let el = $('aMoment'); if (!el) { el = document.createElement('div'); el.id = 'aMoment'; A.appendChild(el); }
  el.className = 'aMoment ' + (kind || ''); el.innerHTML = `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}`;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(RM.hide); RM.hide = setTimeout(() => el.classList.add('hide'), 2800);
  if (RM_SND[kind]) rmTone(RM_SND[kind]);
}
const rmOrd = n => n === 1 ? '1er' : n + 'e';
extend('startRace', 'moments forts : remise à zéro', function (next) { Object.assign(RM, { lap: null, rank: null, cand: null, seen: {}, lastKm: false, fin: false, lastT: 0 }); return next(); });
extend('raceTick', 'moments forts : dépassements, rival qui revient, dernier kilomètre, arrivée', function (next) {
  const r = next();
  safe(() => {
    if (!race.active || !race.course || !race.cpus || race.o.kind === 'pacer') return;
    if (race.state === 'done') { if (!RM.fin) { RM.fin = true; if (arena.world && arena.world.finishCam) arena.world.finishCam(5000); rmShow('🏁 Arrivée', race.finalRank ? (race.finalRank === 1 ? '1re' : race.finalRank + 'e') + ' place' : '', 'fin', true); } return; }
    if (race.state !== 'run' || race.t < 4 || race.elim) return;
    const now = performance.now(), rank = 1 + race.cpus.filter(c => c.d > race.d).length;
    if (RM.rank == null) RM.rank = rank;
    if (rank !== RM.rank) { // changement de place confirmé après 1,2 s (pas de clignotement au coude à coude)
      if (RM.cand !== rank) { RM.cand = rank; RM.candT = now; }
      else if (now - RM.candT > 1200) {
        const up = rank < RM.rank, n = Math.abs(rank - RM.rank);
        if (up) rmShow(`⬆ +${n} place${n > 1 ? 's' : ''}`, rmOrd(rank), 'up');
        else { const by = race.cpus.filter(c => c.d > race.d).sort((a, b) => a.d - b.d)[0]; rmShow('⬇ Dépassé', by ? by.name + ' · tu es ' + rmOrd(rank) : rmOrd(rank), 'down'); }
        RM.rank = rank; RM.cand = null;
      }
    } else RM.cand = null;
    // un rival qui revient vite par derrière
    const back = race.cpus.filter(c => c.time == null && race.d - c.d > 3 && race.d - c.d < 15 && (c.v || 0) > (race.v || 0) + 0.6);
    for (const c of back) if (!RM.seen[c.id] || now - RM.seen[c.id] > 90000) { RM.seen[c.id] = now; rmShow(`👀 ${c.name}`, 'revient sur toi', 'warn'); break; }
    // nouveau tour : on annonce le sens
    if (race.course.loop && race.course.lapLen) { const lap = Math.floor(race.d / race.course.lapLen);
      if (RM.lap == null) RM.lap = lap;
      else if (lap > RM.lap && lap < race.course.laps) { RM.lap = lap; const rev = race.course.revAlt && lap % 2 === 1; rmShow(`🔁 Tour ${lap + 1}/${race.course.laps}`, rev ? 'en sens inverse : tu croises les autres' : 'retour dans le sens normal', 'km', true); } }
    // dernier kilomètre
    if (!RM.lastKm && race.course.D >= 2500 && race.course.D - race.d <= 1000) { RM.lastKm = true; rmShow('🔔 Dernier kilomètre', 'tout donner maintenant', 'km', true); }
  });
  return r;
});

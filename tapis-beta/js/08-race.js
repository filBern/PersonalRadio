/* PeakRun · Mode course : arène 3D, formats, pilote auto, stratège, lancement, onglet Courses */
/* ================= Mode course (CPU, fantôme, saison) et vue 3D ================= */
const SPEED_GAP = 20; // secondes minimum entre deux changements de vitesse automatiques
const XRATE = +(new URLSearchParams(location.search).get('x') || 1); // accélère la simulation (tests en démo)
const getRating = () => store.get('rating', null) || +(settings.p.race * 1.08).toFixed(2);
let frSel = (typeof settings !== 'undefined' && settings.free && settings.free.route) || 'f_cretes';
let league = store.get('league', null) || { season: 1, baseline: null, results: [] };
const ghosts = store.get('ghosts', {});
const raceHist = store.get('raceHistory', []);
const isDemo = () => typeof DemoTransport !== 'undefined' && ctl.t instanceof DemoTransport && !ctl.t.audio && !ctl.t.real; // real : autre tapis Bluetooth (FTMS, WalkingPad…) présenté comme une console FitPro
// circuits en rotation : 1 sentiers, 2 courses officielles, 3 coupe des raidillons, puis on recommence
// (une saison déjà commencée garde toujours son circuit : on le reconnaît à ses résultats)
const SEASON_SETS = () => [[Race.SEASON, 'Ligue des sentiers'], [Race.SEASON2, 'Circuit des courses officielles'], [Race.SEASON3, 'Coupe des raidillons']];
function seasonSet() {
  const sets = SEASON_SETS(), r0 = league.results[0];
  if (r0) { const f = sets.find(([evs]) => evs.some(e => e.id === r0.eventId)); if (f) return f; }
  if (league.season <= 2) return sets[(league.season + 1) % 2];
  return sets[(league.season - 1) % 3];
}
const seasonEvents = () => seasonSet()[0];
const RCATS = [['fictif', 'Courses fictives (relief varié 0–10 %)'], ['parc', 'Sentiers des parcs nationaux'], ['trail', 'Courses de trail officielles'], ['route', 'Courses sur route officielles']];

/* ---------- Arène 3D (superposée à l'app) ---------- */
const arena = { open: false, world: null, mode: null };
function whenWorld() { return window.World3D ? Promise.resolve() : new Promise((res, rej) => { addEventListener('world3d-ready', res, { once: true }); setTimeout(() => rej(new Error('Le moteur 3D ne s\'est pas chargé.')), 8000); }); }
/* ---------- Météo et heure de la journée (3D) : effet léger sur les CPU seulement, jamais sur le tapis ---------- */
const WX_SKY = { clear: ['☀️', 'Dégagé'], cloudy: ['☁️', 'Nuageux'], rain: ['🌧️', 'Pluie'], fog: ['🌫️', 'Brouillard'], snow: ['❄️', 'Neige'] };
const WX_TOD = { dawn: ['🌅', 'Aube'], day: ['🌞', 'Jour'], sunset: ['🌇', 'Coucher de soleil'], night: ['🌙', 'Nuit (frontale)'] };
function wxPick(seedStr) { // tirage (déterministe si seedStr) : la neige surtout l'hiver
  const r = seedStr != null ? (k => (Race.hash(seedStr + k) % 1000) / 1000) : () => Math.random(), m = new Date().getMonth(), winter = m <= 2 || m === 11;
  const skies = winter ? [['clear', 3], ['cloudy', 3], ['snow', 3], ['fog', 1], ['rain', 1]] : [['clear', 5], ['cloudy', 3], ['rain', 2], ['fog', 1]];
  const pick = (L, x) => { const tot = L.reduce((a, b) => a + b[1], 0); let v = x * tot; for (const [k, w] of L) { if ((v -= w) < 0) return k; } return L[0][0]; };
  return { sky: pick(skies, r('s')), tod: pick([['dawn', 2], ['day', 5], ['sunset', 2], ['night', 2]], r('t')) };
}
function wxFactor(wx) { // ralentissement des CPU (pas du joueur)
  if (!wx) return 1; let f = 1;
  f *= { rain: 0.98, snow: 0.975, fog: 0.99 }[wx.sky] || 1;
  if (wx.tod === 'night') f *= 0.99;
  const m = new Date().getMonth(); if (wx.tod === 'day' && wx.sky === 'clear' && m >= 5 && m <= 7) f *= 0.99; // chaleur de midi en été
  return f;
}
const wxTxt = wx => wx ? WX_SKY[wx.sky][0] + ' ' + WX_SKY[wx.sky][1] + ' · ' + WX_TOD[wx.tod][0] + ' ' + WX_TOD[wx.tod][1] : '';
function arenaLoader(c) { // écran de chargement pendant la construction de la carte
  const V = MAPV[c.mapV] || MAPV.fete, el = document.createElement('div'); el.id = 'aLoad';
  const tips = ['Les descentes restent à 0 % sur le tapis : profites-en pour relâcher.', 'Touche l\'écran pendant la vue d\'ensemble pour l\'abréger.', 'Le bouton STOP du tapis marche toujours, même si l\'app décroche.', 'Dans les rampes enchaînées, garde de la marge pour la dernière.'];
  el.innerHTML = `<div class="ldIn"><svg viewBox="0 0 64 64" width="56" height="56"><path d="M32 5 61 58H3Z" fill="#d6f36b"/><path d="M12 58 28 30l6 9 7-12 15 31Z" fill="#13251c"/><path d="M28 30l-4 7 4-2 3 3Z" fill="#f1efe4"/></svg>
    <div class="ldK">Préparation du circuit</div><div class="ldT">${esc(V.nm.replace(/^\S+\s/, ''))}<span>.</span></div>
    <div class="ldS">${c.laps > 1 ? c.laps + ' tours de ' + fmt1(toDisp(c.lapLen / 1000)) + ' ' + uD() : '1 grand tour de ' + fmt1(toDisp(c.D / 1000)) + ' ' + uD()} · ${Math.round(c.dplus)} m D+${c.stairs > 1 ? ' · jusqu\'à ' + c.stairs + ' rampes enchaînées' : ''}</div>
    <div class="ldBar"><i></i></div><div class="ldTip">💡 ${tips[Math.floor(Math.random() * tips.length)]}</div></div>`;
  $('arena').appendChild(el); return el;
}
async function openArena(course, runners, focus, mode, wx) {
  try { await whenWorld(); } catch (e) { toast(e.message, 6000); return false; }
  $('arena').classList.remove('hide'); document.body.classList.add('noscroll');
  if (arena.world) arena.world.dispose();
  arena.world = new World3D($('arenaView'), { ...(wx ? { wx } : {}), loop: !!course.loop, bike: !!course.bike, hq: settings.gfx !== 'simple' });
  arena.world.camMode = settings.cam || 0;
  $('aCam').onclick = () => { settings.cam = ((settings.cam || 0) + 1) % 3; saveSettings(); if (arena.world) arena.world.camMode = settings.cam; toast(['Caméra : derrière toi', 'Caméra : vue large', 'Caméra : par-dessus l\'épaule'][settings.cam], 1500); };
  const ld = course.loop ? arenaLoader(course) : null;
  if (ld) await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 60)))); // laisse l'écran de chargement s'afficher
  const t0 = performance.now();
  try { arena.world.setCourse(course); } catch (e) { if (ld) ld.remove(); throw e; }
  arena.world.setRunners(runners); arena.world.update([{ id: focus, d: 0, v: 0 }], focus);
  if (ld) { await new Promise(ok => setTimeout(ok, Math.max(0, 1100 - (performance.now() - t0)))); ld.classList.add('out'); setTimeout(() => ld.remove(), 600); }
  if (course.loop) arena.world.intro(4500); // vue d'ensemble du circuit, puis zoom vers toi
  arena.open = true; arena.mode = mode; arena.course = course;
  drawStrip(course); safe(drawMiniMap);
  $('aResults').classList.add('hide'); $('aCount').classList.add('hide'); $('aNext').classList.add('hide');
  $('aRaceCtl').classList.toggle('hide', mode !== 'race'); $('aWorkCtl').classList.toggle('hide', mode !== 'workout'); $('aAuto').classList.toggle('hide', mode !== 'race'); safe2(() => { paintHR(); });
  return true;
}
function closeArena() {
  { const rv = document.getElementById('aRv'); if (rv) rv.remove(); } race.rvHold = false;
  if ($('aTip')) $('aTip').remove();
  if (arena.world) arena.world.dispose(); arena.world = null; arena.open = false;
  $('arena').classList.add('hide'); document.body.classList.remove('noscroll'); renderAll(); render();
}
function drawStrip(c) {
  const N = 160, ys = []; for (let k = 0; k <= N; k++) ys.push(Race.elevAt(c, c.D * k / N));
  const lo = Math.min(...ys), hi = Math.max(...ys, lo + 20);
  const pts = ys.map((y, k) => (k / N * 1000).toFixed(1) + ',' + (56 - (y - lo) / (hi - lo) * 46).toFixed(1)).join(' ');
  const Yy = y => (56 - (y - lo) / (hi - lo) * 46).toFixed(1), X = d => (d / c.D * 1000).toFixed(1);
  const segs = c.sections.map(s => `<line x1="${X(s.d0)}" y1="${Yy(s.y0)}" x2="${X(s.d0 + s.len)}" y2="${Yy(s.y0 + s.len * s.g / 100)}" stroke="${gradeColor(s.g)}" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('');
  $('aStrip').innerHTML = `<svg viewBox="0 0 1000 60" preserveAspectRatio="none"><polygon points="0,60 ${pts} 1000,60" fill="rgba(255,255,255,.14)"/>${segs}${(() => { const k = arena.mode === 'race' && race.active && race.kom; return k ? `<rect x="${X(k.a)}" y="0" width="${(k.len / c.D * 1000).toFixed(1)}" height="60" fill="rgba(255,216,74,.16)"/><line x1="${X(k.a)}" x2="${X(k.a)}" y1="0" y2="60" stroke="#ffd84a" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><line x1="${X(k.b)}" x2="${X(k.b)}" y1="0" y2="60" stroke="#ffd84a" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''; })()}${arena.mode === 'race' && race.active && race.elim ? race.elim.cps.map(x => `<line x1="${X(x)}" x2="${X(x)}" y1="0" y2="60" stroke="#ff6b6b" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('') : ''}${(() => { const k = arena.mode === 'race' && race.active && race.spr; return k ? `<rect x="${X(k.a)}" y="0" width="${(k.len / c.D * 1000).toFixed(1)}" height="60" fill="rgba(127,212,255,.18)"/>` : ''; })()}${(c.ravitos || []).map(x => `<line x1="${X(x)}" x2="${X(x)}" y1="0" y2="60" stroke="#4ea1ff" stroke-width="2" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('')}<rect id="aDone" x="0" y="0" width="0" height="60" fill="rgba(0,0,0,.35)"/><g id="aDots"></g></svg>`;
  arena.strip = { lo, hi };
}
/* ---------- Fantômes des autres profils de l'appareil ---------- */
// fantôme de ta dernière fois sur ce parcours, à partir de la trace enregistrée au journal
function lastGhost(title) {
  const h = store.get('history', []).find(x => x.name === title), P = h && store.get('tracks', {})[h.date];
  if (!P || P.length < 3 || !(h.sec > 0)) return null;
  const track = []; let j = 1;
  for (let t = 0; t <= h.sec + 5; t += 5) { while (j < P.length - 1 && P[j][0] < t) j++; const a = P[j - 1], b = P[j], f = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 1; track.push(Math.round(a[1] + (b[1] - a[1]) * f)); }
  return { time: h.sec, track, who: 'Dernière fois', last: true, date: h.date };
}
function otherGhosts(key) {
  const out = [];
  for (const p of (typeof profiles !== 'undefined' ? profiles : [])) {
    if (p.id === PID) continue;
    try { const g = JSON.parse(localStorage.getItem(pfxOf(p.id) + 'ghosts') || '{}')[key]; if (g && g.track && g.time) out.push({ id: p.id, name: p.name, g }); } catch (e) {}
  }
  return out;
}

/* ---------- Format élimination : à chaque point de contrôle, le dernier coureur encore en course est éliminé ---------- */
function elimSetup(c, n) {
  const K = Math.max(1, Math.min(n, Math.floor(c.D / 300))), cps = [];
  for (let i = 1; i <= K; i++) cps.push(Math.round(c.D * i / (K + 1)));
  return { cps, next: 0, out: [] }; // out : [{id, at (m), t}] dans l'ordre d'élimination
}
const isOut = id => race.elim && race.elim.out.some(o => o.id === id);
function elimTick() {
  const E = race.elim; if (!E || E.next >= E.cps.length) return;
  const x = E.cps[E.next], alive = [{ id: 'me', d: race.d, name: 'Toi' }, ...race.cpus.map(c => ({ id: c.id, d: c.d, name: c.name }))].filter(r => !isOut(r.id));
  if (alive.length <= 1) { E.next = E.cps.length; return; }
  const behind = alive.filter(r => r.d < x);
  if (behind.length > 1) {
    const lastR = alive.reduce((m, r) => r.d < m.d ? r : m, alive[0]);
    if (lastR.id === 'me' && x - race.d < 200 && E.warned !== E.next && Voice.ok() && performance.now() - Voice.last > 3000) { E.warned = E.next; safe(() => Voice.say('Attention, tu es dernier ! Élimination dans ' + Math.max(50, Math.round((x - race.d) / 50) * 50) + ' mètres.')); }
    return;
  }
  // plusieurs passages dans le même pas de temps : le dernier arrivé au point est celui qui est le moins loin
  const v = behind.length ? behind[0] : alive.reduce((m, r) => r.d < m.d ? r : m, alive[0]); E.out.push({ id: v.id, at: x, t: race.t, rank: alive.length }); E.next++;
  if (v.id === 'me') { toast('✂ Éliminé au ' + ord(alive.length) + ' rang ! Continue jusqu\'à l\'arrivée pour ton entraînement.', 7000); safe(() => Voice.say('Tu es éliminé, au ' + sayOrd(alive.length) + ' rang. Continue jusqu\'à l\'arrivée pour ton entraînement.', true)); }
  else if (!isOut('me')) { toast('✂ ' + v.name + ' est éliminé · ' + (alive.length - 1) + ' encore en course', 3500); if (Voice.ok() && performance.now() - Voice.last > 3000) safe(() => Voice.say(v.name.split(' ')[0] + ' est éliminé. Encore ' + (alive.length - 1) + ' en course.')); }
  elimTick(); // deux points très proches : on règle tout de suite
}
// avant le départ : le parcours en une ligne et le temps prévu par le pilote
function briefHTML() {
  if (race.briefTxt == null) {
    const c = race.course, k = race.kom, T = race.apMode === 'race' && AP.on ? planRemain(c, 0) / (race.goal === 'finish' ? 0.9 : 1) : null;
    race.briefTxt = `📋 ${fmt1(toDisp(c.D / 1000))} ${uD()} · ${Math.round(c.dplus)} m D+${k ? ` · <span style="color:#ffd84a">⏱ montée au ${uD()} ${fmt1(toDisp(k.a / 1000))}</span>` : ''}${race.spr ? ` · <span style="color:#7fd4ff">⚡ sprint au ${uD()} ${fmt1(toDisp(race.spr.a / 1000))}</span>` : ''}${race.elim ? ` · <span style="color:#ff6b6b">✂ ${race.elim.cps.length} éliminations</span>` : ''}${T ? ` · temps prévu ≈ ${fmtTime(Math.round(T / 30) * 30)}` : ''}${race.ghost ? ` · record ${fmtTime(race.ghost.time)}` : ''}${race.o.wx ? ' · ' + wxTxt(race.o.wx) : ''}${race.o.career && race.o.career.obj ? ' · <b style="color:#ffd84a">🎯 ' + esc(crObjTxt(race.o.career.obj)) + '</b>' : ''}`;
  }
  return race.briefTxt;
}
function elimUrgent() { // point d'élimination proche, ou tu es dernier : on garde l'info à l'écran
  const E = race.elim; if (!E || isOut('me') || E.next >= E.cps.length) return false;
  const alive = race.cpus.filter(c => !isOut(c.id)); return E.cps[E.next] - race.d < 300 || alive.every(c => c.d > race.d);
}
function elimHUD() {
  const E = race.elim; if (!E || race.state !== 'run') return '';
  if (isOut('me')) { const o = E.out.find(x => x.id === 'me'); return `<span style="color:#ff8080">✂ Éliminé (${ord(o.rank)})</span> · fin dans ${fmtM(race.course.D - race.d)}`; }
  if (E.next >= E.cps.length) return `<span style="color:#ffd84a">🏆 Plus d'élimination</span> : sprint jusqu'à l'arrivée !`;
  const x = E.cps[E.next], alive = [race.d, ...race.cpus.filter(c => !isOut(c.id)).map(c => c.d)].sort((a, b) => a - b);
  const last = alive[0] === race.d, gap = last ? (alive[1] - race.d) : race.d - alive[0];
  return `<span style="color:${last ? '#ff6b6b' : '#ffd84a'}">✂ Élimination dans ${fmtM(Math.max(0, x - race.d))}</span> · ${last ? 'tu es dernier' + (gap > 1 ? ' (' + fmtM(gap) + ' de retard)' : '') + ' !' : fmtM(gap) + ' d\'avance sur le dernier'}`;
}
function elimRows(rows) { // survivants au temps, puis éliminés du plus tard au plus tôt
  const E = race.elim; if (!E) return rows;
  const outIds = E.out.map(o => o.id), surv = rows.filter(r => !outIds.includes(r.id)), gone = E.out.slice().reverse().map(o => rows.find(r => r.id === o.id)).filter(Boolean);
  const ok = surv.filter(r => r.time != null).sort((a, b) => a.time - b.time), dnf = surv.filter(r => r.time == null);
  return [...ok, ...gone, ...dnf].map((r, i) => ({ ...r, rank: r.time == null && !outIds.includes(r.id) ? null : i + 1, out: outIds.includes(r.id) }));
}

/* ---------- Montée chronométrée : la plus grosse côte du parcours, chronométrée pour tout le monde ---------- */
function komOf(c) {
  let best = null, cur = null;
  const close = () => { if (cur && cur.gain >= 12 && cur.b - cur.a >= 150 && (!best || cur.gain > best.gain)) best = cur; cur = null; };
  for (const s of c.sections) {
    if (s.g >= 2.5) { if (!cur) cur = { a: s.d0, b: s.d0, gain: 0 }; cur.b = s.d0 + s.len; cur.gain += s.len * s.g / 100; }
    else if (cur && s.g >= 0 && s.len <= 60) { cur.b = s.d0 + s.len; } // petit replat au milieu : la montée continue
    else close();
  }
  close();
  if (!best || best.a > c.D - 50) return null;
  if (best.b - best.a > 2500) { best.a = best.b - 2500; best.gain = Race.elevAt(c, best.b) - Race.elevAt(c, best.a); } // longue montée : on chronomètre les 2,5 derniers km
  best.len = best.b - best.a; best.avg = best.gain / best.len * 100; return best;
}
function komCross(id, d0, d1, t0, t1) { // enregistre le passage au pied et au sommet
  const k = race.kom; if (!k || d1 <= d0) return;
  const at = x => t0 + (t1 - t0) * (x - d0) / (d1 - d0), r = race.komT[id] = race.komT[id] || {};
  if (r.s == null && d0 <= k.a && d1 >= k.a) r.s = at(k.a);
  if (r.s != null && r.e == null && d0 < k.b && d1 >= k.b) { r.e = at(k.b); return r.e - r.s; }
  return null;
}
/* ---------- Sprint chronométré : les 300 m les plus plats après le premier tiers du parcours ---------- */
function sprintOf(c, kom) {
  if (c.D < 2500) return null;
  const L = 300; let best = null;
  for (let a = c.D * 0.35; a + L <= c.D * 0.95; a += 50) {
    if (kom && a < kom.b + 100 && a + L > kom.a - 100) continue; // pas collé à la montée
    let mx = 0; for (let x = a; x < a + L; x += 25) mx = Math.max(mx, Math.abs(Race.gradeAt(c, x)));
    if (mx <= 3 && (!best || mx < best.mx - 0.01)) best = { a, b: a + L, mx, len: L };
  }
  return best;
}
function sprCross(id, d0, d1, t0, t1) {
  const k = race.spr; if (!k || d1 <= d0) return null;
  const at = x => t0 + (t1 - t0) * (x - d0) / (d1 - d0), r = race.sprT[id] = race.sprT[id] || {};
  if (r.s == null && d0 <= k.a && d1 >= k.a) r.s = at(k.a);
  if (r.s != null && r.e == null && d0 < k.b && d1 >= k.b) { r.e = at(k.b); return r.e - r.s; }
  return null;
}
function sprBoard() { return Object.entries(race.sprT || {}).filter(([, r]) => r.e != null).map(([id, r]) => ({ id, s: r.e - r.s })).sort((a, b) => a.s - b.s); }
function sprHUD() {
  const k = race.spr; if (!k || race.state !== 'run') return '';
  const r = (race.sprT || {}).me || {};
  if (race.d < k.a && k.a - race.d <= 300) return `<span style="color:#7fd4ff">⚡ Sprint chronométré</span> dans ${fmtM(k.a - race.d)} <small>(${k.len} m${k.mx >= 1 ? ', pente ≤ ' + Math.round(k.mx) + ' %' : ' à plat'})</small>`;
  if (r.s != null && r.e == null) return `<span style="color:#7fd4ff">⚡ Sprint ${fmtTime(race.t - r.s)}</span> · encore ${fmtM(k.b - race.d)} : vas-y !`;
  return '';
}
function stepCPUsK(t, dt) {
  const prev = race.kom || race.spr ? race.cpus.map(c => c.d) : null;
  Race.stepCPUs(race.cpus, race.course, maxI(), t, dt);
  if (prev) try { race.cpus.forEach((c, i) => { komCross(c.id, prev[i], c.d, t, t + dt); sprCross(c.id, prev[i], c.d, t, t + dt); }); } catch (e) {}
}
function finishAllK() { let tt = race.t; while (race.cpus.some(c => c.time == null) && tt < race.t + 6 * 3600) { stepCPUsK(tt, 1); tt += 1; } }
function komBoard() { // temps de montée de tout le monde (null si pas faite)
  return Object.entries(race.komT || {}).filter(([, r]) => r.e != null).map(([id, r]) => ({ id, s: r.e - r.s })).sort((a, b) => a.s - b.s);
}
function komHUD() {
  const k = race.kom; if (!k || race.state !== 'run') return '';
  const r = (race.komT || {}).me || {};
  if (race.d < k.a && k.a - race.d <= 400) return `<span style="color:#ffd84a">⏱ Montée chronométrée</span> dans ${fmtM(k.a - race.d)} <small>(${fmtM(k.len)} à ${Math.round(k.avg)} %)</small>`;
  if (r.s != null && r.e == null) {
    const el = race.t - r.s, proj = el + (k.b - race.d) / Math.max(0.5, (race.v || 1) / 3.6), done = komBoard(), pr = done.filter(x => x.s < proj).length + 1;
    return `<span style="color:#ffd84a">⏱ Montée ${fmtTime(el)}</span> · encore ${fmtM(k.b - race.d)}${el > 20 && done.length ? ` · rythme du ${ord(pr)} temps` : ''}${race.komBest ? ` <small>(record ${fmtTime(race.komBest)})</small>` : ''}`;
  }
  return '';
}
function komResult() {
  const k = race.kom, me = (race.komT || {}).me; if (!k || !me || me.e == null) return '';
  const b = komBoard(), pos = b.findIndex(x => x.id === 'me') + 1, my = me.e - me.s, rec = race.komBestOld;
  return `<p>⏱ <b>Montée chronométrée</b> (${fmtM(k.len)} à ${Math.round(k.avg)} %) : <b>${fmtTime(my)}</b> · ${pos === 1 ? '<b style="color:#ffd84a">meilleur temps, roi de la montagne !</b>' : ord(pos) + ' temps sur ' + b.length}${rec ? (my < rec ? ' · nouveau record (' + fmtTime(rec) + ' avant)' : ' · ton record : ' + fmtTime(rec)) : ''}</p>`;
}

// relief à venir : la côte (ou le replat) qui s'en vient et ce qui reste de la pente actuelle
function gradeRunFrom(c, d) { // pente moyenne et longueur de la portion homogène qui commence à d
  const S = c.sections; let i = S.indexOf(Race.secAt(c, d)), g0 = S[i].g, len = 0, gs = 0;
  for (let k = i; k < S.length && Math.abs(S[k].g - g0) <= 1.5; k++) { const l = k === i ? S[k].d0 + S[k].len - d : S[k].len; len += l; gs += l * S[k].g; }
  return { g: len ? gs / len : g0, len };
}
function gradeAhead(c, d, look = 800) {
  if (d >= c.D - 5) return null;
  const S = c.sections, cur = gradeRunFrom(c, d), gN = Race.gradeAt(c, d);
  let nx = null;
  for (let k = S.indexOf(Race.secAt(c, d)) + 1; k < S.length && S[k].d0 - d <= look; k++) if (Math.abs(S[k].g - gN) >= 2) { nx = { in: S[k].d0 - d, ...gradeRunFrom(c, S[k].d0 + 0.01) }; break; }
  return { cur, next: nx };
}
const fmtM = m => isMph() ? (m >= 400 ? (m / 1609.344).toFixed(2) + ' mi' : Math.round(m * 3.28084 / 10) * 10 + ' pi') : (m >= 1000 ? (Math.round(m / 100) / 10).toFixed(1) + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m');
const gTxt = g => Math.round(Math.min(g, 99)) + ' %';
function aheadHTML(c, d) {
  const a = gradeAhead(c, d); if (!a) return '';
  if (c.D - d <= 500) return `<span style="color:#3ddc84">🏁 Arrivée dans ${fmtM(c.D - d)}</span>${a.cur.g >= 2 ? ` · pente ${gTxt(Math.min(a.cur.g, maxI()))}` : ''}`;
  const cap = maxI(), parts = [];
  if (a.cur.g >= 2) parts.push(`Pente <span style="color:${gradeColor(a.cur.g)}">${gTxt(Math.min(a.cur.g, cap))}</span> encore ${fmtM(a.cur.len)}`);
  if (a.next) { const n = a.next; parts.push(n.g >= 2 ? `<span style="color:${gradeColor(n.g)}">▲ Côte de ${gTxt(Math.min(n.g, cap))}</span> dans ${fmtM(n.in)} <small>(${fmtM(n.len)})</small>` : n.g <= -1 ? `<span style="color:#7fd4ff">▼ Descente</span> dans ${fmtM(n.in)}` : `<span style="color:#cfd5db">▬ Replat</span> dans ${fmtM(n.in)}`); }
  else if (a.cur.g < 2) parts.push(`<span style="color:#cfd5db">▬ ${a.cur.g <= -1 ? 'Descente' : 'Plat'}</span> pour ${fmtM(Math.min(a.cur.len, c.D - d))}`);
  return parts.join(' · ');
}
// annonce vocale une fois par côte importante
function climbCue() {
  if (!Voice.ok() || race.state !== 'run') return;
  const a = gradeAhead(race.course, race.d, 260); if (!a || !a.next) return;
  const n = a.next, key = Math.round(race.d + n.in);
  if (n.g >= 4 && n.len >= 150 && n.in <= 220 && n.in >= 60 && race.climbSaid !== key && performance.now() - Voice.last > 4000) {
    race.climbSaid = key; Voice.say('Côte de ' + Math.round(Math.min(n.g, maxI())) + ' pour cent dans ' + (Math.round(n.in / 50) * 50) + ' mètres, sur ' + (n.len >= 1000 ? (Math.round(n.len / 100) / 10).toString().replace('.', ',') + ' kilomètre' : Math.round(n.len / 50) * 50 + ' mètres') + '.');
  }
}
// mini-carte vue de haut (iPad à l'horizontale) : le tracé et les coureurs
function drawMiniMap() {
  const W = arena.world, P = W && W.P, el = $('aMap'); if (!P || !el) return;
  const n = P.n, step = Math.max(1, Math.floor(n / 220)), pts = [];
  for (let i = 0; i < n; i += step) pts.push([P.x[i], P.z[i]]); pts.push([P.x[n - 1], P.z[n - 1]]);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const S = 140, sc = (S - 16) / Math.max(1, x1 - x0, z1 - z0), ox = (S - (x1 - x0) * sc) / 2, oz = (S - (z1 - z0) * sc) / 2;
  arena.map = { f: (x, z) => [(ox + (x - x0) * sc).toFixed(1), (S - oz - (z - z0) * sc).toFixed(1)] };
  const line = pts.map(([x, z]) => arena.map.f(x, z).join(',')).join(' '), a = arena.map.f(pts[0][0], pts[0][1]), b = arena.map.f(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  el.innerHTML = `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}"><polyline points="${line}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${a[0]}" cy="${a[1]}" r="3" fill="#3ddc84"/><rect x="${+b[0] - 3}" y="${+b[1] - 3}" width="6" height="6" fill="#fff"/><g id="aMapDots"></g></svg>`;
}
function mapDots(list) {
  const g = $('aMapDots'), W = arena.world; if (!g || !arena.map || !W) return;
  g.innerHTML = list.map(o => { const p = W.at(Math.max(0, o.d)), [x, y] = arena.map.f(p.x, p.z); return `<circle cx="${x}" cy="${y}" r="${o.me ? 5 : 2.6}" fill="${o.color}" stroke="${o.me ? '#fff' : 'none'}" stroke-width="1.5"/>`; }).join('');
}
function stripDots(list) { // [{d,color,me}]
  safe(() => mapDots(list));
  const c = arena.course, s = arena.strip; if (!c || !s) return;
  const me = list.find(o => o.me); if (me && $('aDone')) $('aDone').setAttribute('width', Math.min(1000, me.d / c.D * 1000).toFixed(1));
  $('aDots').innerHTML = list.map(o => { const x = Math.min(1000, o.d / c.D * 1000), y = 56 - (Race.elevAt(c, o.d) - s.lo) / (s.hi - s.lo) * 46; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${o.me ? 7 : 4.5}" fill="${o.color}" stroke="${o.me ? '#fff' : 'none'}" stroke-width="2" vector-effect="non-scaling-stroke"/>`; }).join('');
}
const ord = n => n === 1 ? '1er' : n + 'e';
const gapTxt = (dm, v) => { const s = Math.abs(dm) / Math.max(1.2, (v || 8) / 3.6); if (s < 1) return 'à côté'; return (dm > 0 ? '▲ ' : '▼ ') + (s >= 60 ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : Math.round(s) + ' s'); };

/* ---------- Pilote automatique : vitesse selon la pente, qui apprend de tes corrections ---------- */
const AP_BUCKETS = [['Descente', -99, -0.5], ['0–2 %', -0.5, 2], ['2–4 %', 2, 4], ['4–6 %', 4, 6], ['6–8 %', 6, 8], ['8–10 %', 8, 10], ['10 % et +', 10, 99]];
const apDefault = () => ({ on: true, n: 0, race: { f: 1, m: [1, 1, 1, 1, 1, 1, 1] }, easy: { f: 1, m: [1, 1, 1, 1, 1, 1, 1] } });
let AP = Object.assign(apDefault(), store.get('autopace', {}));
const apSave = () => store.set('autopace', AP);
const apBucket = g => AP_BUCKETS.findIndex(([, lo, hi]) => g >= lo && g < hi);

/* ---------- Ravitos (courses de 10 km et plus) ---------- */
function rvTick() {
  const R = race.course.ravitos; if (!R || race.rvIdx >= R.length) return;
  const nx = R[race.rvIdx], left = nx - race.d;
  if (left <= 500 && left > 0 && race.rvSaid !== race.rvIdx) { race.rvSaid = race.rvIdx; safe(() => Voice.say('Ravito dans 500 mètres.' + (settings.rvWalk !== false ? ' Le tapis va marcher, tu repartiras quand tu veux.' : ''))); }
  if (race.d >= nx) {
    race.rvIdx++; race.rvCount = (race.rvCount || 0) + 1;
    if (settings.rvWalk !== false && race.apMode === 'race') { race.rvHold = true; race.rvAt = race.t; rvPanel(); safe(() => Voice.say('Ravito ! Le tapis marche. Bois, mange, prends ton temps. Touche Repartir quand tu es prêt.')); }
    else safe(() => Voice.say('Ravito ! Bois quelques gorgées sans t\'arrêter.'));
  }
}
// arrêt au ravito : le tapis marche jusqu'à ce que tu touches « Repartir » ; « Pause » arrête la courroie (toilette, etc.)
function rvPanel() {
  let el = $('aRv'); if (!el) { el = document.createElement('div'); el.id = 'aRv'; $('arena').appendChild(el); }
  if (!race.rvHold || !race.active) { el.remove(); return; }
  el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:6;background:rgba(14,22,32,.92);border:2px solid #4ea1ff;border-radius:18px;padding:18px 20px;width:min(440px,92vw);text-align:center;color:#fff';
  el.innerHTML = `<div style="font-size:30px">💧</div><div style="font-size:21px;font-weight:800">Ravito ${race.rvIdx}/${race.course.ravitos.length}</div>
    <div style="color:#cfd5db;margin:6px 0 12px">${race.paused ? 'Tapis en pause : prends ton temps. Touche Reprendre (en bas) puis Repartir.' : 'Le tapis marche à ' + fmt1(toDisp(settings.p.hike)) + ' ' + uS() + '. Bois, mange, prends ton temps.'}</div>
    <button id="rvGo" style="width:100%;padding:16px;font-size:19px;font-weight:800;background:#3ddc84;color:#06210f;border:0;border-radius:12px">▶ Repartir</button>
    ${race.paused ? '' : '<button id="rvStop" style="width:100%;margin-top:8px;padding:12px;font-size:16px;border-radius:12px">⏸ Arrêter le tapis (toilette, repas…)</button>'}
    <div style="color:#9aa3ad;font-size:12px;margin-top:8px">Le chrono continue en marchant, comme dans une vraie course. Il s'arrête seulement si le tapis est en pause.</div>`;
  $('rvGo').onclick = () => { if (race.paused) return toast('Touche d\'abord Reprendre pour relancer le tapis.'); race.rvHold = false; el.remove(); safe(() => Voice.say('On repart !')); };
  if ($('rvStop')) $('rvStop').onclick = () => { racePause(); rvPanel(); };
}
function rvLine() {
  const R = race.course.ravitos; if (!R || !R.length) return '';
  if (race.rvHold) return `<div style="color:#7fc4ff">💧 Ravito : ${race.paused ? 'en pause' : 'marche ' + fmtTime(race.t - (race.rvAt || race.t))} · touche Repartir</div>`;
  if (race.rvIdx >= R.length) return '';
  const left = R[race.rvIdx] - race.d;
  return `<div style="color:#7fc4ff">💧 Ravito ${race.rvIdx + 1}/${R.length} dans ${left >= 1000 ? fmt1(toDisp(left / 1000)) + ' ' + uD() : Math.round(isMph() ? left * 1.0936 : left) + (isMph() ? ' vg' : ' m')}</div>`;
}
/* ---------- Stratège de course ----------
   1. allure selon la distance (Riegel) à partir de ta forme réelle
   2. effort constant en pente (coût énergétique de Minetti, adouci)
   3. anticipation des changements de pente
   4. objectif de course (record, top 10, podium, victoire, finir)
   5. petite réserve puis sprint final
   6. apprentissage lissé entre pentes voisines + forme mise à jour avec le pouls
   7. fatigue prévue sur les longues courses */
const GOALS = { auto: 'Effort optimal', ghost: 'Battre mon record', duel: 'Gagner mon duel (ligue)', top10: 'Top 10', podium: 'Podium', win: 'Gagner', finish: 'Juste finir (facile)' };
const minetti = g => { g = Math.max(-0.3, Math.min(0.3, g)); return 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6; };
// facteur de vitesse pour une pente (sur le tapis : les descentes sont à plat, on y va un peu plus vite pour suivre le peloton)
function gradeFactor(g) {
  if (g <= -0.5) return 1 + Math.min(0.07, 0.008 * -g);
  const ge = Math.max(0, Math.min(g, maxI()));
  return Math.pow(3.6 / minetti(ge / 100), 0.75);
}
const realRaces = () => raceHist.filter(r => !['session', 'pacer'].includes(r.kind)).length;
// vitesse à plat tenable sur 10 km : ta forme mesurée si tu as couru, sinon ton allure de course réglée
const v10 = () => realRaces() ? getRating() : settings.p.race * 1.05;
const vForDist = D => v10() * Math.pow(10 / Math.max(1, Math.min(50, D / 1000)), 0.06);
const fadeAt = (D, frac) => D > 8000 ? 1 - 0.02 * Math.min(2.5, D / 10000) * frac * frac : 1;
function apSpeed(mode, g, withLearn = true, D = 10000, frac = 0) {
  const pr = AP[mode], b = apBucket(g);
  const base = mode === 'race' ? vForDist(D) * fadeAt(D, frac) : settings.p.facile;
  let v = base * gradeFactor(g) * (withLearn ? pr.f * pr.m[b] : 1);
  v = Math.max(v, (mode === 'race' ? settings.p.hike : settings.p.hike - 0.3) * (withLearn ? pr.m[b] : 1));
  const cl = ctl.lim ? clampS(v) : Math.min(settings.maxKmh, Math.max(1, v));
  return Math.round(cl * 10) / 10;
}
// temps prévu (s) pour finir depuis d à effort 1
function planRemain(c, d) {
  let T = 0; for (let x = d; x < c.D; x += 50) { const l = Math.min(50, c.D - x), g = Race.gradeAt(c, x + l / 2); T += l / (apSpeed('race', g, true, c.D, (x + l / 2) / c.D) / 3.6); } return T;
}
// temps visé selon l'objectif (null = pas de cible chiffrée)
function goalTarget() {
  const goal = race.goal;
  if (goal === 'ghost') return race.ghost ? race.ghost.time : null;
  if (goal === 'duel') { const c = race.o.duel && race.cpus.find(x => x.id === race.o.duel); if (!c) return null; return (c.time != null ? c.time : race.t + (race.course.D - c.d) / (Math.max(1, race.t > 30 ? (c.d / race.t) * 3.6 : c.v || 8) / 3.6)) - 3; }
  const K = { win: 1, podium: 3, top10: 10 }[goal]; if (!K || !race.cpus.length) return null;
  const proj = race.cpus.map(c => c.time != null ? c.time : race.t + (race.course.D - c.d) / (Math.max(1, race.t > 30 ? (c.d / race.t) * 3.6 : c.v || 8) / 3.6)).sort((a, b) => a - b);
  return proj[Math.min(K, proj.length) - 1] - 3;
}
// multiplicateur d'effort, mis à jour toutes les 5 s
function strategyTick() {
  if (race.goal === 'finish') { race.goalM = 0.9; race.goalTxt = 'Rythme facile'; return; }
  if (race.t - (race.goalT || -99) < 5 * XRATE) return; race.goalT = race.t;
  const T = goalTarget(); let want = 1;
  if (T != null && race.d > 150) {
    const avail = T - race.t, need = planRemain(race.course, race.d);
    want = avail > 5 ? need / avail : 1.08;
    const raw = want; want = Math.max(0.92, Math.min(1.08, want));
    const gap = Math.round(avail - need), lbl = GOALS[race.goal];
    race.goalTxt = raw > 1.08 ? lbl + ' : hors de portée, on donne le max raisonnable' : raw < 0.92 ? lbl + ' : large avance, on gère' : lbl + (gap >= 0 ? ' : ' + gap + ' s de marge' : ' : ' + (-gap) + ' s à reprendre');
    if (raw > 1.08 && !race.goalWarned) { race.goalWarned = true; safe(() => Voice.say('Objectif difficile. On garde un rythme soutenable.')); }
  } else race.goalTxt = race.goal === 'auto' || T == null ? 'Effort optimal' : GOALS[race.goal];
  race.goalM = (race.goalM || 1) + (want - (race.goalM || 1)) * 0.35;
}
// vitesse complète du pilote en course
function raceAutoSpeed(g) {
  const c = race.course, frac = race.d / c.D, left = c.D - race.d;
  let v = apSpeed(race.apMode, g, true, c.D, frac);
  if (race.apMode !== 'race') return v;
  let m = race.goalM || 1;
  if (race.goal !== 'finish') {
    if (left > 600) m *= 0.99; // petite réserve
    else { const thr = hrCfg().cap, b = hrNow(); if (!thr || !b || b < thr * 0.97) { m *= 1 + 0.06 * Math.min(1, (600 - left) / 400); if (!race.kickSaid) { race.kickSaid = true; safe(() => Voice.say('Sprint final, on accélère !')); } } }
  }
  return Math.round(clampS(Math.max(v * m, settings.p.hike * 0.95)) * 10) / 10;
}
// apprend : après une correction tenue quelques secondes, on retient le ratio voulu pour cette pente
function apLearn(mode, g, wanted) {
  const pr = AP[mode], b = apBucket(g), model = (race.active && race.lastAuto) || apSpeed(mode, g);
  if (!(wanted > 0) || !(model > 0) || isDemo()) return null;
  const ratio = Math.max(0.75, Math.min(1.3, wanted / model));
  pr.m[b] = +Math.max(0.7, Math.min(1.45, pr.m[b] * (1 + 0.45 * (ratio - 1)))).toFixed(4);
  // les pentes voisines suivent à moitié (sauf la descente, à part)
  for (const nb of [b - 1, b + 1]) if (nb >= 1 && nb < pr.m.length && b >= 1) pr.m[nb] = +Math.max(0.7, Math.min(1.45, pr.m[nb] * (1 + 0.2 * (ratio - 1)))).toFixed(4);
  pr.f = +Math.max(0.8, Math.min(1.25, pr.f * (1 + 0.08 * (ratio - 1)))).toFixed(4);
  AP.n++; apSave(); log('pilote auto : ' + mode + ' ' + AP_BUCKETS[b][0] + ' → x' + pr.m[b] + ' (global x' + pr.f + ')');
  return b;
}

/* ---------- Circuit en boucle (style piste de jouet) ----------
   La course devient N tours d'une boucle. Même distance et même D+ que le parcours d'origine :
   chaque tour a ses montées (ponts), ses passerelles et ses descentes. Les descentes restent à 0 % sur le tapis. */
const LOOPC = new Map();
function loopOn() { return settings.loop3d !== false; }
// les cartes de circuit : longueur visée d'un tour, et combien de montées s'enchaînent sans redescendre
const MAPV = {
  fete: { nm: '🎡 Fête foraine', lap: 1500, steps: [1, 2], blocks: [1, 2] },
  foret: { nm: '🌲 Grande forêt', lap: 2500, steps: [2, 3], blocks: [2, 3] },
  cote: { nm: '⛵ Côte du phare', lap: 5000, steps: [2, 3], blocks: [1, 3] },
  sommets: { nm: '🏔 Vallée des sommets', lap: 10000, steps: [3, 5], blocks: [1, 2] }
};
function mapPick(c) { const v = settings.mapV; if (v && MAPV[v]) return v; const ks = Object.keys(MAPV); return ks[Race.hash('mv' + (c.key || c.name)) % ks.length]; }
function loopCourse(c, vk) {
  if (!c || c.loop || c.D < 800) return c;
  vk = vk || mapPick(c); const V = MAPV[vk];
  const ck = vk + ':' + (c.key || c.name) + ':' + Math.round(c.D) + ':' + Math.round(c.dplus);
  if (LOOPC.has(ck)) return LOOPC.get(ck);
  const r = (k => () => (Race.hash(ck + 'L' + (k++)) % 10000) / 10000)(0), ri = ([a, b]) => a + Math.floor(r() * (b - a + 1));
  const laps = Math.max(1, Math.min(40, Math.max(Math.ceil(c.D / 10000), Math.round(c.D / V.lap)))), Lp = c.D / laps, H = c.dplus / laps;
  let up = 0, upL = 0, gmax = 0; for (const s of c.sections) if (s.g > 0.5) { up += s.len * s.g; upL += s.len; gmax = Math.max(gmax, s.g); }
  const gC = upL ? up / upL : 2, cap = Math.max(4, Math.min(15, gmax || 6));
  const nB = H < 1 ? 0 : H < 8 ? 1 : ri(V.blocks);
  let w = Array.from({ length: nB }, () => 0.6 + r()), ws = w.reduce((a, b) => a + b, 0); w = w.map(x => x / ws);
  // chaque bloc : plusieurs rampes d'affilée avec de courts paliers, un sommet, puis la descente
  const bl = w.map(x => { const h = H * x, ns = h < 4 ? 1 : ri(V.steps); let sw = Array.from({ length: ns }, () => 0.6 + r()); const ss = sw.reduce((a, b) => a + b, 0);
    const steps = sw.map(y => ({ h: h * y / ss, g: Math.max(1, Math.min(cap, gC * (0.8 + r() * 0.45))), pal: 20 + r() * 50 }));
    return { h, steps, top: 30 + r() * 70, gd: Math.min(12, Math.max(3, gC * 0.9)) }; });
  const len = () => bl.reduce((a, b) => a + b.steps.reduce((s, x, k) => s + x.h / x.g * 100 + (k < b.steps.length - 1 ? x.pal : 0), 0) + b.top + b.h / b.gd * 100, 0);
  // s'il manque de place : on raccourcit d'abord les descentes (gratuites sur le tapis), puis les montées
  for (let k = 0; k < 50 && len() > Lp * 0.85; k++) bl.forEach(b => { if (b.gd < 15) b.gd = Math.min(15, b.gd * 1.15); else b.steps.forEach(x => { x.g = Math.min(20, x.g * 1.1); }); b.top *= 0.92; b.steps.forEach(x => { x.pal *= 0.92; }); });
  const rest = Math.max(0, Lp - len()), fw = Array.from({ length: nB + 1 }, (_, k) => k === 0 ? 1.4 : 0.6 + r()), fs = fw.reduce((a, b) => a + b, 0);
  const lap = [];
  fw.forEach((x, k) => {
    lap.push({ len: rest * x / fs, g: 0, n: k === 0 ? 'Ligne droite' : 'Plat' });
    const b = bl[k]; if (!b) return;
    b.steps.forEach((s, j) => { lap.push({ len: s.h / s.g * 100, g: Math.round(s.g * 10) / 10, n: b.steps.length > 1 ? `Rampe ${j + 1}/${b.steps.length}` : 'Rampe' }); if (j < b.steps.length - 1) lap.push({ len: s.pal, g: 0, n: 'Palier' }); });
    lap.push({ len: b.top, g: 0, n: b.h > 25 ? 'Sommet' : 'Passerelle' }, { len: b.h / b.gd * 100, g: -Math.round(b.gd * 10) / 10, n: 'Descente' });
  });
  // corrige l'arrondi des pentes pour que chaque tour finisse exactement au sol
  const net = lap.reduce((a, s) => a + s.len * s.g / 100, 0), last = [...lap].reverse().find(s => s.g < 0); if (last) last.len += net / (-last.g) * 100;
  const tot = lap.reduce((a, s) => a + s.len, 0); lap.forEach(s => { s.len *= Lp / tot; });
  // un tour sur deux en sens inverse : on croise les autres, les descentes deviennent les montées (même distance, même D+)
  const fw1 = lap.filter(s => s.len > 0.5), rev1 = [...fw1].reverse().map(s => ({ ...s, g: -s.g, n: s.g > 0 ? 'Descente' : s.g < 0 ? 'Rampe' : s.n }));
  const revOk = laps > 1 && settings.loopRev !== false; // à l'envers : les descentes deviennent des montées plus courtes et plus raides (le tapis plafonne à son maximum)
  const secs = []; for (let k = 0; k < laps; k++) (revOk && k % 2 ? rev1 : fw1).forEach(s => secs.push({ ...s }));
  const meta = { ...c }; delete meta.sections; delete meta.D; delete meta.dplus; delete meta.ravitos; delete meta.key; delete meta.name;
  const L = Race.makeCourse(c.key, c.name, secs, { ...meta, loop: true, laps, lapLen: Lp, revAlt: revOk, baseDplus: c.dplus, mapV: vk, stairs: Math.max(0, ...bl.map(b => b.steps.length)) });
  LOOPC.set(ck, L); return L;
}
function lapLine() {
  const c = race.course; if (!c || !c.loop || c.laps < 2) return '';
  const k = Math.min(c.laps, Math.floor(race.d / c.lapLen) + 1);
  if (race.state === 'run' && race.lapSaid !== k) { if (race.lapSaid != null) toast(k === c.laps ? '🔔 Dernier tour !' : `🔁 Tour ${k} sur ${c.laps}`, 2500); race.lapSaid = k; }
  return `<div>🔁 Tour <b>${k}</b>/${c.laps}</div>`;
}

/* ---------- État de la course ---------- */
const race = { active: false };
function safe2(f) { try { return f() || ''; } catch (e) { try { log('extra : ' + (e && e.message)); } catch (e2) {} return ''; } }
function maxI() { return ctl.lim ? Math.min(ctl.lim.maxI, 15) : 10; }
async function startRace(o) {
  if (!ctl.ready) return toast('Connecte d\'abord le tapis (ou lance le mode démo).');
  if (run.w || race.active) return toast('Une séance est déjà en cours.');
  safe(musicAutoStart);
  if (loopOn() && !['session', 'pacer'].includes(o.kind)) o.course = loopCourse(o.course);
  const ghost = o.ghostOther ? o.ghostOther : o.ghostKey && ghosts[o.ghostKey] ? ghosts[o.ghostKey] : null;
  Object.assign(race, { active: true, state: 'count', o, course: o.course, cpus: o.cpus, ghost, t: 0, d: 0, v: 0, cd: 5, track: [], lastInc: -1, lastIncT: -99, setS: o.startKmh, paused: false, dplus: 0, apMode: o.kind === 'session' ? 'easy' : 'race', goal: o.kind === 'session' ? 'auto' : (settings.raceGoal || 'auto'), goalM: 1, goalT: -99, goalTxt: '', goalWarned: false, kickSaid: false, lastAuto: 0, manual: null, lastSentS: null, lastSendT: -99, walkWas: false, learned: 0, waterSaid: 0, cdSaid: null, kmSaid: null, posSaid: null, posT: 0, lastKmSaid: false, finalRank: null, climbSaid: null, komT: {}, briefTxt: null, groupT: 0, hrWas: false, sprBestOld: null, duelAhead: undefined, duelT: 0, nem: nemOf(o), lapSaid: null, nemSaid: false, nemPassed: false, nemAhead: undefined });
  if (o.wx && !o.wxDone) { o.wxDone = true; const f = wxFactor(o.wx); if (f !== 1) o.cpus.forEach((c, k) => { if (c.id !== 'pacer') c.v0 *= f * (1 + ((Race.hash(c.id + 'wx') % 7) - 3) / 1000); }); }
  race.kom = ['session', 'pacer'].includes(o.kind) ? null : safe2(() => komOf(o.course)) || null;
  race.elim = o.elim ? elimSetup(o.course, o.cpus.length) : null;
  o.course.ravitos = ['session', 'pacer'].includes(o.kind) ? [] : Race.ravitos(o.course); race.rvIdx = 0; race.rvHold = false; race.rvSaid = -1;
  race.komBest = race.kom ? (store.get('komBest', {})[o.course.key] || null) : null; race.komBestOld = race.komBest;
  race.spr = race.kom !== undefined && !['session', 'pacer'].includes(o.kind) ? safe2(() => sprintOf(o.course, race.kom)) || null : null; race.sprT = {};
  Voice.unlock(); HR.sum = 0; HR.n = 0; HR.max = 0; hrReset(); safe(recStart);
  if (AP.on) race.setS = race.apMode === 'race' ? Math.round(clampS(apSpeed('race', Race.gradeAt(o.course, 8), true, o.course.D, 0) * (race.goal === 'finish' ? 0.9 : 0.99)) * 10) / 10 : apSpeed(race.apMode, Race.gradeAt(o.course, 8));
  const runners = [playerDef(), ...o.cpus.map(c => ({ id: c.id, name: (o.duel === c.id ? '⚔ ' : '') + (c.id === race.nem ? '😈 ' : '') + c.name, color: c.color, nem: c.id === race.nem })), ...(ghost ? [{ id: 'ghost', name: ghost.last ? 'Ta dernière fois' : ghost.who ? 'Record de ' + ghost.who : 'Ton record', ghost: true, lane: 0.25 }] : [])];
  if (!await openArena(o.course, runners, 'me', 'race', o.wx)) { race.active = false; return; }
  $('aTitle').textContent = o.title; wake(true);
  safe(arenaTip);
  const wm = o.kind === 'session' ? 0 : (settings.warmMin ?? 5);
  if (wm > 0) {
    race.state = 'warm'; race.warmLeft = wm * 60; race.warmTot = wm * 60; race.warmStep = 0;
    $('aWarm').classList.remove('hide'); warmHUD();
    queue.push(async () => { await startBelt(); await setTarget(warmSpeed(0), 1); race.lastSentS = warmSpeed(0); lastT = performance.now(); });
  } else { $('aCount').classList.remove('hide'); $('aCount').textContent = '3'; }
}
// échauffement : marche rapide puis jogging facile, à plat
const warmSpeed = step => step === 0 ? Math.max(4.5, Math.min(6, settings.p.facile - 2.5)) : clampS(Math.max(5.5, settings.p.facile - 0.8));
function warmHUD() { $('aWarmT').textContent = fmtTime(Math.max(0, race.warmLeft)); $('aWarmS').textContent = race.warmStep === 0 ? 'Marche rapide, respire bien' : 'Jogging facile, détends les épaules'; }
function endWarm() {
  if (race.state !== 'warm') return;
  race.state = 'count'; race.cd = 3; $('aWarm').classList.add('hide');
  $('aCount').classList.remove('hide'); $('aCount').textContent = '3';
  safe(() => Voice.say('Échauffement terminé. Départ dans 3 secondes.', true));
  queue.push(() => setTarget(race.setS, incAt(0)));
}
function raceTick(dt) {
  if (!race.active) return;
  if (race.state === 'warm') {
    if (ctl.mode === 2 && ctl.owned) {
      race.warmLeft -= dt * XRATE;
      if (race.warmStep === 0 && race.warmLeft < race.warmTot * 0.55) { race.warmStep = 1; const v = warmSpeed(1); race.lastSentS = v; queue.push(() => setTarget(v, 1)); safe(() => Voice.say('On accélère un peu : jogging facile.', true)); }
      if (race.warmLeft <= 0) endWarm();
    }
    warmHUD(); raceHUD(); return;
  }
  if (race.state === 'count') {
    race.cd -= dt; $('aCount').textContent = Math.max(1, Math.ceil(race.cd));
    const cdi = Math.max(1, Math.ceil(race.cd)); if (cdi <= 3 && race.cdSaid !== cdi && race.cd > 0) { race.cdSaid = cdi; safe(() => Voice.say(String(cdi), true)); }
    if (race.cd <= 0) {
      race.state = 'start'; $('aCount').textContent = 'GO'; Voice.say('Partez !', true); setTimeout(() => $('aCount').classList.add('hide'), 900);
      queue.push(async () => { if (!(ctl.mode === 2 && ctl.owned)) await startBelt(); const inc = incAt(0); await setTarget(race.setS, inc); race.lastInc = inc; race.lastSentS = race.setS; race.lastSendT = 0; race.state = 'run'; lastT = performance.now(); });
    }
  } else if (race.state === 'run') {
    const moving = ctl.mode === 2 && ctl.owned && !race.paused;
    if (moving) {
      const sdt = dt * XRATE, v = ctl.speed || 0, d0 = race.d, t0 = race.t;
      race.t += sdt; race.v = v; const dd = v / 3.6 * sdt; race.d += dd; race.dplus += dd * Math.max(0, ctl.incline) / 100;
      safe(() => recTick(race.t, Math.min(race.d, race.course.D), Race.elevAt(race.course, race.d)));
      // pas d'une seconde au plus pour les CPU (utile après un retour d'arrière-plan)
      for (let tt = t0; tt < race.t - 1e-6; tt += 1) stepCPUsK(tt, Math.min(1, race.t - tt));
      safe(elimTick); safe(nemesisCue); safe(duelCue);
      safe(() => { const had = race.sprT.me && race.sprT.me.s != null, st = sprCross('me', d0, race.d, t0, race.t);
        if (!had && race.sprT.me && race.sprT.me.s != null && race.sprT.me.e == null && Voice.ok()) Voice.say('Sprint chronométré, trois cents mètres. Vas-y !');
        if (st != null) { const b = sprBoard(), pos = b.findIndex(x => x.id === 'me') + 1; toast('⚡ Sprint bouclé en ' + fmtTime(st) + (pos ? ' · ' + ord(pos) + ' temps' : ''), 4000); } });
      safe(() => { const hadS = race.komT.me && race.komT.me.s != null, kt = komCross('me', d0, race.d, t0, race.t);
        if (!hadS && race.komT.me && race.komT.me.s != null && race.komT.me.e == null && Voice.ok()) safe(() => Voice.say('Début de la montée chronométrée. ' + (race.kom.len >= 1000 ? (Math.round(race.kom.len / 100) / 10).toString().replace('.', ',') + ' kilomètre' : Math.round(race.kom.len / 50) * 50 + ' mètres') + ' à ' + Math.round(race.kom.avg) + ' pour cent.')); if (kt != null) safe(() => { const b = komBoard(), pos = b.findIndex(x => x.id === 'me') + 1; toast('⏱ Montée bouclée en ' + fmtTime(kt) + (pos ? ' · ' + ord(pos) + ' temps' : ''), 5000); if (Voice.ok()) Voice.say('Montée bouclée en ' + sayDur(kt) + (pos === 1 ? '. Meilleur temps !' : pos ? '. ' + sayOrd(pos) + ' temps.' : '.')); }); });
      safe(() => pacerTick(sdt));
      while (race.track.length < Math.floor(race.t / 5) + 1) { const tk = race.track.length * 5; race.track.push(Math.round(d0 + (race.d - d0) * Math.max(0, Math.min(1, (tk - t0) / Math.max(1e-6, race.t - t0))))); }
      // anticipation : le tapis met du temps à changer d'inclinaison (~0,5 %/s + latence)
      const gNow = Race.gradeAt(race.course, Math.min(race.d, race.course.D - 1)), probe = Race.gradeAt(race.course, Math.min(race.d + 25, race.course.D - 1));
      const la = Math.max(6, Math.min(30, (Math.max(0.5, v) / 3.6) * (1 + Math.abs(Math.min(probe, maxI()) - Math.min(Math.max(0, ctl.incline), maxI())) / 0.5)));
      const inc = incAt(race.d + la), gLook = Race.gradeAt(race.course, Math.min(race.d + la, race.course.D - 1));
      const gAhead = gLook > gNow ? gLook : gNow, bNow = apBucket(gAhead); // on ralentit avant une côte, on n'accélère qu'une fois en haut
      safe(strategyTick);
      // une vitesse changée sur la console compte comme une correction
      if (race.lastSentS != null && queue.length === 0 && race.t - race.lastSendT > 4 * XRATE && Math.abs(ctl.target - race.lastSentS) > 0.15 && (!race.manual || Math.abs(ctl.target - race.manual.v) > 0.15)) {
        race.manual = { b: bNow, g: gAhead, t: race.t, v: ctl.target, learned: false }; race.setS = ctl.target;
      }
      if (race.manual) {
        if (!race.manual.learned && race.t - race.manual.t > 6 * XRATE && (race.course.D - race.d <= 1500 || race.atk || (race.en ?? 100) < 25)) { race.manual.learned = true; race.manual.keep = true; } // sprint ou fatigue : ta vitesse vaut pour maintenant, pas pour la suite
        else if (!race.manual.learned && race.t - race.manual.t > 6 * XRATE && AP.on && !(HRG.adj < 0)) { if (apLearn(race.apMode, race.manual.g, ctl.target || race.setS) != null) race.learned++; race.manual.learned = true; toast(isDemo() ? 'Pilote auto : en démo, rien n\'est appris.' : 'Pilote auto : préférence retenue pour ' + AP_BUCKETS[race.manual.b][0] + '.', 2500); }
        if (bNow !== race.manual.b && race.manual.learned && !(race.manual.keep && race.course.D - race.d <= 1500)) race.manual = null; // nouvelle pente : le pilote reprend (sauf au sprint final)
      }
      let wantS = null;
      const hadj = (() => { try { hrSimTick(dt); return hrGovern(dt, 'race'); } catch (e) { return 0; } })();
      safe(rvTick);
      const walkR = !!race.rvHold;
      const autoOn = AP.on && !race.manual, base0 = autoOn ? (race.lastAuto = raceAutoSpeed(gAhead)) : race.setS, base = walkR ? Math.min(base0, settings.p.hike) : base0, des = hrApply(base, hadj);
      if (autoOn || hadj < 0 || race.hrWas) { if (Math.abs(des - (race.lastSentS || 0)) >= 0.25) wantS = des; }
      // au moins 20 s entre deux changements de vitesse automatiques. Exceptions : ralentir parce que le pouls est trop haut, ou un ravito
      const urgent = walkR !== !!race.walkWas || (hadj < 0 && wantS != null && wantS < (race.lastSentS || 0));
      if (wantS != null && !urgent && race.t - race.lastSendT < SPEED_GAP * XRATE) wantS = null;
      race.walkWas = walkR; race.hrWas = hadj < 0;
      const incChange = Math.abs(inc - race.lastInc) >= 0.5;
      if ((incChange || wantS != null) && race.t - race.lastIncT > 4 * XRATE && queue.length === 0) {
        race.lastIncT = race.t; if (incChange) race.lastInc = inc;
        if (wantS != null) { race.setS = wantS; race.lastSentS = wantS; race.lastSendT = race.t; }
        queue.push(() => setTarget(wantS, incChange ? inc : null));
      }
      safe(() => raceCues(dt)); if (dt <= 2.5) safe(climbCue);
      safe(saveRaceSnap);
      if (race.d >= race.course.D) finishRace();
    } else if (!race.paused && ctl.mode !== 2 && queue.length === 0) { race.paused = true; toast('Le tapis s\'est arrêté : course en pause.'); }
  }
  raceHUD();
}
function raceCues(dt) {
  if (dt > 2.5) return;
  if (settings.water && race.course.D >= 8000) { const wm = Math.floor(race.t / XRATE / 1200); if (wm > (race.waterSaid || 0)) { race.waterSaid = wm; toast('💧 Pense à boire quelques gorgées.', 6000); Voice.say('Pense à boire quelques gorgées.'); return; } }
  if (!Voice.ok()) return;
  const u = Math.floor(toDisp(race.d / 1000)), leftKm = (race.course.D - race.d) / 1000, now = performance.now();
  if (race.kmSaid == null) race.kmSaid = u;
  if (u > race.kmSaid) {
    race.kmSaid = u;
    const all = [race.d, ...race.cpus.map(c => c.d)].sort((a, b) => b - a), pos = all.indexOf(race.d) + 1;
    let gh = '';
    try { const gd = race.ghost ? Race.ghostAt(race.ghost.track, race.t) : null; if (gd != null) { const sec = Math.round(Math.abs(race.d - gd) / Math.max(1.2, (race.v || 8) / 3.6)); if (sec >= 2) gh = ' ' + sayDur(sec) + (race.d >= gd ? " d'avance sur ton record." : ' de retard sur ton record.'); } } catch (e) {}
    Voice.say(u + (isMph() ? ' mille' + (u > 1 ? 's' : '') : ' kilomètre' + (u > 1 ? 's' : '')) + '. Tu es ' + (pos === 1 ? 'premier' : 'au ' + sayOrd(pos) + ' rang') + '.' + gh);
    race.posSaid = pos; race.posT = now; return;
  }
  if (!race.lastKmSaid && leftKm <= 1 && race.course.D > 2500) { race.lastKmSaid = true; Voice.say('Dernier kilomètre, donne tout !'); race.posT = now; return; }
  const all = [race.d, ...race.cpus.map(c => c.d)].sort((a, b) => b - a), pos = all.indexOf(race.d) + 1;
  if (race.posSaid == null) { race.posSaid = pos; race.posT = now; return; }
  if (pos !== race.posSaid && now - (race.posT || 0) > 20000 && now - Voice.last > 4000) {
    Voice.say(pos < race.posSaid ? (pos === 1 ? 'Tu prends la tête !' : 'Tu passes au ' + sayOrd(pos) + ' rang.') : 'Tu glisses au ' + sayOrd(pos) + ' rang.');
    race.posSaid = pos; race.posT = now;
  }
}
const incAt = d => Math.round(Math.max(0, Math.min(maxI(), Race.gradeAt(race.course, Math.min(d, race.course.D - 1)))) * 2) / 2;
function raceHUD() {
  if (!arena.open || arena.mode !== 'race') return;
  const me = { id: 'me', name: 'Toi', d: race.d, color: '#ff8a3d', me: true };
  const all = [me, ...race.cpus.map(c => ({ id: c.id, name: c.name, d: c.d, v: c.v, color: c.color, arch: c.archLabel, done: c.time != null }))];
  all.sort((a, b) => b.d - a.d);
  const meOut = !!race.elim && isOut('me'), L = race.elim ? all.filter(x => x.me ? !meOut : !isOut(x.id)) : all;
  const pos = race.state === 'done' && race.finalRank ? race.finalRank : meOut ? race.elim.out.find(o => o.id === 'me').rank : L.findIndex(x => x.me) + 1;
  const gd = race.ghost ? Race.ghostAt(race.ghost.track, race.t) : null;
  arena.world.update([{ id: 'me', d: race.d, v: race.paused ? 0 : race.v, paused: race.paused }, ...race.cpus.map(c => ({ id: c.id, d: c.d, v: c.time != null ? 0 : c.v })), ...(gd != null ? [{ id: 'ghost', d: gd, v: race.v }] : [])], 'me');
  $('aClock').textContent = fmtTime(race.t);
  $('aPos').innerHTML = race.o.kind === 'pacer' ? `<b>🐇</b><span>${Math.abs(race.d - race.cpus[0].d) <= 15 ? 'avec' : 'seul'}</span>` : `<b>${meOut && race.state !== 'done' ? '<small style="font-size:.6em">✂</small>' : ''}${ord(pos)}</b><span>/ ${race.elim && race.state !== 'done' && !meOut ? L.length : all.length}</span>`;
  const left = Math.max(0, race.course.D - race.d);
  $('aInfo').innerHTML = `<div><b>${fmt1(toDisp(race.v))}</b> ${uS()}${race.v >= 3 ? ` <small style="color:#cfd5db">· ${paceTxt(3600, race.v)}</small>` : ''}</div><div><b>${fmt1(Race.gradeAt(race.course, race.d))} %</b> pente · tapis ${fmt1(ctl.incline)} %</div><div><b>${(toDisp(left / 1000)).toFixed(2)}</b> ${uD()} restants · D+ ${Math.round(race.dplus)} m</div>` + (safe2(lapLine) || '') + (safe2(rvLine) || '') + safe2(hrLine) + safe2(() => { const c = race.o.duel && race.cpus.find(x => x.id === race.o.duel); return c ? `<div>⚔ Duel · ${esc(c.name)} : ${c.time != null ? 'arrivé' : gapTxt(race.d - c.d, race.v)}</div>` : ''; }) + (safe2(nemLine) || '') + (gd != null ? `<div>${race.ghost.who ? esc(race.ghost.who) : 'Record'} : ${gapTxt(race.d - gd, race.v)}</div>` : '') + safe2(pacerLine);
  const BL = race.elim && race.state !== 'done' ? L : all, k = meOut ? 0 : BL.findIndex(x => x.me), near = BL.slice(Math.max(0, k - 2), Math.min(BL.length, Math.max(0, k - 2) + 5));
  $('aBoard').innerHTML = near.map(x => `<div class="${x.me ? 'me' : ''}"><span>${BL.indexOf(x) + 1}</span><i style="background:${x.color}"></i><span class="nm">${race.o.duel === x.id ? '⚔ ' : ''}${esc(x.name)}${x.arch ? `<small>${esc(x.arch)}</small>` : ''}</span><span class="gp">${x.me ? '' : (x.done ? 'arrivé' : gapTxt(x.d - race.d, race.v))}</span></div>`).join('');
  stripDots([...all.filter(x => !x.me).map(x => ({ d: x.d, color: race.elim && isOut(x.id) ? 'rgba(255,255,255,.22)' : x.color })), ...(gd != null ? [{ d: gd, color: 'rgba(255,255,255,.6)' }] : []), { d: race.d, color: '#ff8a3d', me: true }]);
  const ah = race.state === 'done' ? '' : (race.state === 'warm' || race.state === 'count') ? safe2(briefHTML) : (race.elim && (safe2(elimUrgent) || Math.floor(performance.now() / 6000) % 2 === 0) ? safe2(elimHUD) : '') || safe2(komHUD) || safe2(sprHUD) || safe2(() => aheadHTML(race.course, race.d)); $('aNext').innerHTML = ah; $('aNext').classList.toggle('hide', !ah);
  $('aSpeed').textContent = fmt1(toDisp(ctl.mode === 2 ? ctl.target : race.setS || 0));
  $('aAuto').classList.toggle('on', AP.on); $('aAuto').innerHTML = AP.on ? (race.manual ? '✋ Manuel<small>le pilote reprend à la prochaine pente</small>' : '🤖 Pilote auto<small>' + esc(race.goalTxt || 'vitesse selon la pente') + '</small>') : 'Pilote auto coupé<small>touche pour l\'activer</small>';
  $('aPause').textContent = race.paused ? 'Reprendre' : 'Pause'; $('aPause').classList.toggle('go', !!race.paused);
  $('aQuit').textContent = race.elim && race.state === 'run' && isOut('me') ? 'Terminer ici' : 'Quitter';
}
function raceSpeed(delta) {
  if (race.active && race.state === 'warm' && ctl.mode === 2) { const v = clampS(ctl.target + delta); race.lastSentS = v; queue.push(() => setTarget(v, null)); $('aSpeed').textContent = fmt1(toDisp(v)); return; }
  if (!race.active || race.state !== 'run' || race.paused) return;
  const base = race.manual || !AP.on ? race.setS : (ctl.mode === 2 ? ctl.target - (HRG.adj || 0) : race.setS); race.setS = clampS(base + delta);
  const g = Race.gradeAt(race.course, Math.min(race.d + 8, race.course.D - 1));
  race.manual = { b: apBucket(g), g, t: race.t, v: race.setS, learned: false }; race.lastSentS = race.setS; race.lastSendT = race.t;
  queue.push(() => setTarget(race.setS, null)); $('aSpeed').textContent = fmt1(toDisp(race.setS));
}
function racePause() {
  if (!race.active || race.state !== 'run') return;
  setTimeout(() => safe(() => { if (race.rvHold) rvPanel(); }), 50);
  if (!race.paused) { race.paused = true; queue.push(() => stopBelt(true)); }
  else { race.paused = false; queue.push(async () => { if (!await waitBeltStill(() => race.active && !race.paused && race.state === 'run')) return; await startBelt(); await setTarget(race.rvHold ? Math.min(race.setS, settings.p.hike) : race.setS, incAt(race.d + 8)); race.lastInc = incAt(race.d + 8); lastT = performance.now(); }); }
  raceHUD();
}
// première course en 3D : petit mode d'emploi (une seule fois sur l'appareil)
function arenaTip() {
  if (gstore.get('arenaTip', false)) return;
  const d = document.createElement('div'); d.className = 'glass'; d.id = 'aTip';
  d.style.cssText = 'position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 200px);transform:translateX(-50%);width:min(420px,92vw);z-index:3;font-size:15px;line-height:1.45;padding:14px 16px';
  d.innerHTML = `<b style="font-size:17px">Comment ça marche</b><div style="margin-top:6px">⛰ L'inclinaison suit le relief toute seule (0 à ${maxI()} %).<br>🤖 Le pilote auto règle la vitesse selon la pente ; − et + pour corriger, il retient ta préférence.<br>📈 En bas : le profil du parcours, ta position et ce qui s'en vient.<br>🎥 Change la caméra en haut à gauche.<br>🛑 Le bouton STOP du tapis marche toujours.</div><button style="margin-top:10px;width:100%;background:rgba(255,255,255,.16);color:#fff;font-weight:700">Compris !</button>`;
  d.querySelector('button').onclick = () => { gstore.set('arenaTip', true); d.remove(); };
  $('arena').append(d); setTimeout(() => { if (d.isConnected) { gstore.set('arenaTip', true); d.remove(); } }, 20000);
}

/* ---------- Reprise d'une course après un rechargement de la page ----------
   On garde un instantané toutes les 10 s. À la reprise, la course revient EN PAUSE :
   le tapis ne redémarre que quand tu touches « Reprendre ». */
let snapT = 0;
function saveRaceSnap() {
  if (!race.active || race.state !== 'run' || isDemo()) return;
  const now = Date.now(); if (now - snapT < 10000) return; snapT = now;
  const o = { ...race.o, cpus: race.cpus };
  store.set('raceResume', { at: now, o, t: race.t, d: race.d, dplus: race.dplus, track: race.track, setS: race.setS, goal: race.goal, apMode: race.apMode, komT: race.komT, kom: race.kom, spr: race.spr, sprT: race.sprT, komBest: race.komBest, elim: race.elim, kickSaid: race.kickSaid, lastKmSaid: race.lastKmSaid, rec: REC.pts });
}
function clearRaceSnap() { if (store.get('raceResume', null)) store.set('raceResume', null); }
function pendingRace() { const r = store.get('raceResume', null); if (!r || !r.o || !r.o.course || Date.now() - r.at > 45 * 60 * 1000 || r.d >= r.o.course.D) return null; return r; }
async function resumeRace() {
  const sn = pendingRace(); if (!sn || !ctl.ready || run.w || race.active) return;
  clearRaceSnap();
  const o = sn.o, ghost = o.ghostOther ? o.ghostOther : o.ghostKey && ghosts[o.ghostKey] ? ghosts[o.ghostKey] : null;
  Object.assign(race, { active: true, state: 'run', o, course: o.course, cpus: o.cpus, ghost, t: sn.t, d: sn.d, v: 0, cd: 0, track: sn.track || [], lastInc: -1, lastIncT: -99, setS: sn.setS, paused: true, dplus: sn.dplus || 0, apMode: sn.apMode, goal: sn.goal, goalM: 1, goalT: -99, goalTxt: '', goalWarned: true, kickSaid: !!sn.kickSaid, lastAuto: 0, manual: null, lastSentS: null, lastSendT: -99, learned: 0, waterSaid: Math.floor(sn.t / XRATE / 1200), cdSaid: null, kmSaid: null, posSaid: null, posT: 0, lastKmSaid: !!sn.lastKmSaid, finalRank: null, climbSaid: null, komT: sn.komT || {}, briefTxt: '', nem: nemOf(o), lapSaid: null, nemSaid: false, nemPassed: false, nemAhead: undefined, kom: sn.kom || null, spr: sn.spr || null, sprT: sn.sprT || {}, komBest: sn.komBest || null, komBestOld: sn.komBest || null, elim: sn.elim || null });
  race.rvIdx = (o.course.ravitos || []).filter(x => x <= sn.d).length; race.rvHold = false; race.rvSaid = -1;
  HR.sum = 0; HR.n = 0; HR.max = 0; safe(hrReset); recStart(); REC.pts = sn.rec || []; REC.lastT = REC.pts.length ? REC.pts[REC.pts.length - 1][0] : -99;
  const runners = [playerDef(), ...o.cpus.map(c => ({ id: c.id, name: (o.duel === c.id ? '⚔ ' : '') + (c.id === race.nem ? '😈 ' : '') + c.name, color: c.color, nem: c.id === race.nem })), ...(ghost ? [{ id: 'ghost', name: ghost.last ? 'Ta dernière fois' : ghost.who ? 'Record de ' + ghost.who : 'Ton record', ghost: true, lane: 0.25 }] : [])];
  if (!await openArena(o.course, runners, 'me', 'race', o.wx)) { race.active = false; return; }
  $('aTitle').textContent = o.title; wake(true); raceHUD();
  toast('Course reprise en pause à ' + fmt1(toDisp(race.d / 1000)) + ' ' + uD() + '. Touche « Reprendre » quand tu es prêt.', 7000);
}

function raceQuit() {
  clearRaceSnap();
  if (!race.active) return closeArena();
  if (race.state === 'done') { race.active = false; return closeArena(); }
  if (race.state === 'warm' || race.state === 'count') { // pas encore parti : on annule sans résultat
    if (!confirm('Annuler la course ?')) return;
    race.active = false; wake(false); queue.length = 0; queue.push(() => stopBelt(false)); $('aWarm').classList.add('hide'); return closeArena();
  }
  if (race.elim && isOut('me') && race.state === 'run') { // éliminé : on peut s'arrêter là, le rang est gardé
    const o = race.elim.out.find(x => x.id === 'me');
    if (!confirm('Terminer ici ? Tu gardes ton rang d\'élimination (' + ord(o.rank) + ') et ta séance va au journal.')) return;
    race.active = false; wake(false); queue.length = 0; queue.push(() => stopBelt(false));
    safe(() => { if (isDemo()) return; const rows = finishRows(null), me = rows.find(r => r.id === 'me'), dt = new Date().toISOString();
      raceHist.unshift({ date: dt, title: race.o.title, kind: race.o.kind, km: +(race.d / 1000).toFixed(1), time: Math.round(race.t), rank: me.rank, of: rows.length, dplus: Math.round(race.dplus), beat: rows.filter(r => r.id !== 'me' && (!r.rank || r.rank > me.rank)).map(r => r.id), lost: rows.filter(r => r.id !== 'me' && r.rank && r.rank < me.rank).map(r => r.id), elim: true, hr: HR.n ? Math.round(HR.sum / HR.n) : undefined }); store.set('raceHistory', raceHist.slice(0, 100));
      if (race.d >= 300) { const h = store.get('history', []); h.unshift({ date: dt, bike: race.o.bike ? 1 : undefined, name: race.o.title + ' (éliminé)', sec: Math.round(race.t), km: +(race.d / 1000).toFixed(2), dplus: Math.round(race.dplus), hr: HR.n ? Math.round(HR.sum / HR.n) : undefined, rank: me.rank, of: rows.length }); store.set('history', h.slice(0, 300)); recSave(dt, race.t, race.d, Race.elevAt(race.course, race.d)); }
      setTimeout(() => safe(afterActivity), 50); });
    toast('Course terminée : ' + ord(o.rank) + ' à l\'élimination.', 5000);
    return closeArena();
  }
  if (!confirm('Abandonner la course ? Elle comptera comme non terminée.')) return;
  race.active = false; wake(false); queue.length = 0; queue.push(() => stopBelt(false));
  if (race.o.kind === 'league' && !isDemo()) { league.results.push({ eventId: race.o.event.id, date: new Date().toISOString(), rows: finishRows(null) }); store.set('league', league); }
  closeArena();
}
function finishRows(myTime) {
  finishAllK();
  const ranked = Race.rank([{ id: 'me', name: 'Toi', time: myTime }, ...race.cpus.map(c => ({ id: c.id, name: c.name, time: c.time, arch: c.archLabel, color: c.color }))]);
  const mult = race.o.kind === 'league' ? race.o.event.mult : 0;
  if (race.elim) return elimRows(ranked).map(r => ({ id: r.id, name: r.name, time: r.time, rank: r.rank, arch: r.arch, color: r.color, pts: 0, out: r.out }));
  const rows = ranked.map(r => ({ id: r.id, name: r.name, time: r.time, rank: r.rank, arch: r.arch, color: r.color, pts: r.rank && r.rank <= 10 ? Race.POINTS[r.rank - 1] * mult : 0 }));
  // ligue : prime de la montagne, +3 points au meilleur temps de la montée chronométrée
  if (mult && race.spr) safe(() => { const w = sprBoard().find(x => x.id !== 'me' || myTime != null), row = w && rows.find(r => r.id === w.id); if (row && row.rank) { row.pts += 2; row.spr = true; } });
  if (mult && race.kom) safe(() => { const w = komBoard().find(x => x.id !== 'me' || myTime != null), row = w && rows.find(r => r.id === w.id); if (row && row.rank) { row.pts += 3; row.kom = true; } });
  return rows;
}
function finishRace() {
  const over = race.d - race.course.D, myTime = race.t - (race.v > 0 ? over / (race.v / 3.6) : 0);
  race.state = 'done'; race.d = race.course.D; wake(false); safe(clearRaceSnap);
  setTimeout(() => safe(afterActivity), 50);
  queue.length = 0; queue.push(() => setTarget(Math.min(4, clampS(4)), 0));
  beep(); setTimeout(beep, 400);
  const rows = finishRows(myTime), me = rows.find(r => r.id === 'me'); race.finalRank = me.rank;
  safe(() => Voice.say('Arrivée ! Tu termines ' + (me.rank === 1 ? 'premier' : 'au ' + sayOrd(me.rank) + ' rang') + ', en ' + sayDur(myTime) + '.', true));
  // ton niveau : vitesse à plat équivalente
  const old = getRating(), eq = Race.equivalentV0(race.course, myTime, maxI());
  let newRating = old;
  const ladBefore = Race.ladder(old).map(x => x.id);
  if (!['session', 'pacer'].includes(race.o.kind) && !isDemo()) { let eqH = eq; try { const thr = hrCfg().cap, avg = HR.n > 60 ? HR.sum / HR.n : 0; if (thr && avg) eqH = eq * Math.max(0.97, Math.min(1.03, 1 + (thr * 0.93 - avg) / thr * 0.4)); } catch (e) {} newRating = +(0.6 * old + 0.4 * eqH).toFixed(2); store.set('rating', newRating); const rh = store.get('ratingHist', []); if (!rh.length) rh.push({ d: Date.now() - 1, v: old }); rh.push({ d: Date.now(), v: newRating }); store.set('ratingHist', rh.slice(-120)); }
  const ladAfter = Race.ladder(newRating), pb4 = ladBefore.indexOf('me'), pa = ladAfter.findIndex(x => x.me);
  const passed = pa < pb4 ? ladAfter.slice(pa + 1, pb4 + 1).map(x => x.name) : [], fell = pa > pb4 ? ladAfter.slice(pb4, pa).map(x => x.name) : [];
  // fantôme / record
  let pb = false;
  if (race.o.ghostKey && !isDemo()) { const g = ghosts[race.o.ghostKey]; if (!g || myTime < g.time) { ghosts[race.o.ghostKey] = { time: Math.round(myTime), track: race.track, date: new Date().toISOString() }; store.set('ghosts', ghosts); pb = !!g || true; } }
  const prevG = race.ghost;
  safe(() => { const m = race.spr && race.sprT.me; if (m && m.e != null && !isDemo()) { const sb = store.get('sprBest', {}), v = Math.round((m.e - m.s) * 10) / 10; race.sprBestOld = sb[race.course.key] || null; if (!sb[race.course.key] || v < sb[race.course.key]) { sb[race.course.key] = v; store.set('sprBest', sb); } if (sprBoard()[0] && sprBoard()[0].id === 'me') store.set('sprWins', store.get('sprWins', 0) + 1); } });
  safe(() => { if (race.o.cotw && !isDemo()) { const cw = store.get('cotw', {}); if (!cw[race.o.cotw] || myTime < cw[race.o.cotw]) { cw[race.o.cotw] = Math.round(myTime); store.set('cotw', cw); } } });
  safe(() => { const m = race.kom && race.komT.me; if (m && m.e != null && !isDemo()) { const kb = store.get('komBest', {}), v = Math.round(m.e - m.s); if (!kb[race.course.key] || v < kb[race.course.key]) { kb[race.course.key] = v; store.set('komBest', kb); } if (komBoard()[0] && komBoard()[0].id === 'me') store.set('komWins', store.get('komWins', 0) + 1); } });
  let hd = null; const carHTML = race.o.kind === 'career' ? safe2(() => careerFinish(rows, me, myTime)) : '';
  if (isDemo()) {} else {
  if (race.o.kind === 'league') { league.results.push({ eventId: race.o.event.id, date: new Date().toISOString(), rows }); store.set('league', league); }
  if (race.o.kind === 'session' && race.o.sessionId) { done[race.o.sessionId] = new Date().toISOString(); store.set('done', done); }
  raceHist.unshift({ date: new Date().toISOString(), title: race.o.title, kind: race.o.kind, km: +(race.course.D / 1000).toFixed(1), time: Math.round(myTime), rank: race.o.kind === 'pacer' ? null : me.rank, of: rows.length, dplus: Math.round(race.dplus), beat: rows.filter(r => r.id !== 'me' && (!r.rank || (me.rank && r.rank > me.rank))).map(r => r.id), lost: rows.filter(r => r.id !== 'me' && r.rank && (!me.rank || r.rank < me.rank)).map(r => r.id), elim: race.elim ? true : undefined, duel: race.o.duel ? { id: race.o.duel, won: safe2(() => { const d = rows.find(r => r.id === race.o.duel); return !!(me.rank && (!d.rank || d.rank > me.rank)); }) === true } : undefined, komRank: safe2(() => { const m = race.kom && race.komT.me; return m && m.e != null ? komBoard().findIndex(x => x.id === 'me') + 1 : 0; }) || undefined, hr: HR.n ? Math.round(HR.sum / HR.n) : undefined }); store.set('raceHistory', raceHist.slice(0, 100));
  const h = store.get('history', []); hd = new Date().toISOString(); h.unshift({ date: hd, bike: race.o.bike ? 1 : undefined, name: race.o.title, sec: Math.round(myTime), km: +(race.course.D / 1000).toFixed(2), dplus: Math.round(race.dplus), hr: HR.n ? Math.round(HR.sum / HR.n) : undefined, rank: race.o.kind === 'pacer' ? undefined : me.rank || undefined, of: race.o.kind === 'pacer' ? undefined : rows.length }); store.set('history', h.slice(0, 300));
  safe(() => recSave(hd, myTime, race.course.D, Race.elevAt(race.course, race.course.D)));
  }
  // écran de résultats
  const lines = rows.map(r => `<tr class="${r.id === 'me' ? 'me' : ''}"><td>${r.rank || '–'}</td><td><i style="background:${r.id === 'me' ? '#ff8a3d' : r.color}"></i>${esc(r.name)}${r.kom ? ' <span title="Prime de la montagne">⏱</span>' : ''}${r.spr ? ' <span title="Prime du sprint">⚡</span>' : ''}${r.arch ? ` <small>${esc(r.arch)}</small>` : ''}</td><td>${r.out ? '✂ ' + (r.id === 'me' || r.time != null ? fmtTime(r.time) : '') : r.time != null ? fmtTime(r.time) : 'abandon'}</td>${race.o.kind === 'league' ? `<td>${r.pts ? '+' + r.pts : ''}</td>` : ''}</tr>`).join('');
  $('aResults').innerHTML = `<div class="rbox"><h3>${race.o.kind === 'pacer' ? 'Sortie avec le lièvre terminée' : me.rank === 1 ? 'Victoire !' : ord(me.rank) + ' sur ' + rows.length}</h3>
    <p>${esc(race.o.title)} · ${fmtTime(myTime)} · ${fmt1(toDisp(race.course.D / 1000))} ${uD()} · D+ ${Math.round(race.dplus)} m</p>
    ${prevG && prevG.last ? `<p>${myTime < prevG.time ? 'Mieux que ta dernière fois de ' + fmtTime(prevG.time - myTime) + ' !' : 'Ta dernière fois était plus rapide de ' + fmtTime(myTime - prevG.time) + '.'}</p>` : ''}${prevG && prevG.who && !prevG.last ? `<p>${myTime < prevG.time ? 'Tu bats le record de ' + esc(prevG.who) + ' de ' + fmtTime(prevG.time - myTime) + ' !' : esc(prevG.who) + ' garde l\'avantage : ' + fmtTime(prevG.time) + ' (' + fmtTime(myTime - prevG.time) + ' de plus pour toi).'}</p>` : ''}    ${prevG && !prevG.who ? `<p>${myTime < prevG.time ? 'Nouveau record, ' + fmtTime(prevG.time - myTime) + ' de mieux que ton fantôme !' : 'Ton fantôme garde son record de ' + fmtTime(prevG.time) + ' (' + fmtTime(myTime - prevG.time) + ' de plus).'}</p>` : (race.o.ghostKey && !isDemo() ? '<p>Premier passage : tu affronteras ce temps comme fantôme la prochaine fois.</p>' : '')}
    ${safe2(pacerResult)}${!['session', 'pacer'].includes(race.o.kind) ? `<p>Ton niveau : ${fmt1(toDisp(old))} → <b>${fmt1(toDisp(newRating))}</b> ${uS()} équivalent à plat.${passed.length ? ` Tu dépasses ${esc(passed.join(', '))} dans l'échelle du peloton !` : ''}${fell.length ? ` ${esc(fell.join(', '))} repasse${fell.length > 1 ? 'nt' : ''} devant toi.` : ''}${PLAN && PLAN.kind === 'tq' && !isDemo() ? safe2(() => { const a = predictTime('duchesnay', old), b = predictTime('duchesnay', newRating); return Math.abs(a - b) >= 20 ? ` Coureur des Bois estimé : ${fmtHM(a)} → <b>${fmtHM(b)}</b>.` : ''; }) : ''}</p>` : ''}
    ${race.elim ? safe2(() => { const o = race.elim.out.find(x => x.id === 'me'); return `<p>✂ ${o ? `Éliminé au ${fmt1(toDisp(o.at / 1000))} ${uD()}, au ${ord(o.rank)} rang. Tu as quand même couru jusqu'au bout !` : race.finalRank === 1 ? 'Dernier survivant : tu gagnes l\'élimination !' : 'Tu as survécu à toutes les éliminations !'} (${race.elim.out.length} élimination${race.elim.out.length > 1 ? 's' : ''})</p>`; }) : ''}
    ${race.o.duel ? safe2(() => { const d = rows.find(r => r.id === race.o.duel); if (!d) return ''; const won = me.rank && (!d.rank || d.rank > me.rank); return `<p>⚔ Duel contre <b>${esc(d.name)}</b> : ${won ? '<b style="color:#3ddc84">gagné !</b>' + (isDemo() ? '' : ' +30 XP') : 'perdu (' + ord(d.rank) + ' contre ' + ord(me.rank || 0) + '). Revanche à la prochaine épreuve !'}</p>`; }) : ''}
    ${race.o.kind === 'league' ? safe2(() => { const before = Race.standings(isDemo() ? league : { ...league, results: league.results.slice(0, -1) }), after = Race.standings(isDemo() ? { ...league, results: [...league.results, { eventId: race.o.event.id, rows }] } : league), b = before.findIndex(x => x.me) + 1, a = after.findIndex(x => x.me) + 1, m = after[a - 1]; return `<p>🏆 Classement de la saison : <b>${ord(a)}</b>${a < b ? ' <span style="color:#3ddc84">▲' + (b - a) + '</span>' : a > b ? ' <span style="color:#ff8080">▼' + (a - b) + '</span>' : ''} · ${m.pts} pts${isDemo() ? ' (démo : non enregistré)' : ''}</p>`; }) : ''}
    ${safe2(() => { const prev = raceHist.find((x, i) => x.title === race.o.title && x.km === +(race.course.D / 1000).toFixed(1) && (isDemo() || i > 0)); return prev ? `<p class="small">La dernière fois ici (${new Date(prev.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })}) : ${prev.rank ? ord(prev.rank) + ' sur ' + prev.of + ', ' : ''}${fmtTime(prev.time)} (${myTime < prev.time ? '<span style="color:#3ddc84">' + fmtTime(prev.time - myTime) + ' de mieux</span>' : fmtTime(myTime - prev.time) + ' de plus'}).</p>` : ''; })}
    ${safe2(() => { const k = rows.find(r => r.kom), p = rows.find(r => r.spr); return (k ? `<p>⏱ Prime de la montagne : <b>${k.id === 'me' ? 'toi' : esc(k.name)}</b> (+3 pts au classement)</p>` : '') + (p ? `<p>⚡ Prime du sprint : <b>${p.id === 'me' ? 'toi' : esc(p.name)}</b> (+2 pts)</p>` : ''); })}
    ${HR.n > 30 && !(isDemo() && !HR.dev) ? `<p>❤ Pouls moyen <b>${Math.round(HR.sum / HR.n)}</b>${HR.max ? ' · max ' + HR.max : ''}</p>` : ''}
    ${carHTML}
    ${safe2(komResult)}${safe2(() => { const m = race.spr && race.sprT.me; if (!m || m.e == null) return ''; const b = sprBoard(), pos = b.findIndex(x => x.id === 'me') + 1, my = m.e - m.s; return `<p>⚡ <b>Sprint chronométré</b> (${race.spr.len} m) : <b>${fmtTime(my)}</b> · ${pos === 1 ? '<b style="color:#7fd4ff">meilleur temps !</b>' : ord(pos) + ' temps sur ' + b.length} · ${fmt1(toDisp(race.spr.len / my * 3.6))} ${uS()}${race.sprBestOld ? (my < race.sprBestOld ? ' · nouveau record (' + fmtTime(race.sprBestOld) + ' avant)' : ' · ton record : ' + fmtTime(race.sprBestOld)) : ''}</p>`; })}
    ${['league', 'free', 'career'].includes(race.o.kind) ? safe2(() => rivalsResult(rows, me)) : ''}
    ${safe2(() => splitsHTML(race.track, myTime, race.course, prevG))}
    <table>${lines}</table>
    ${race.learned ? `<p class="small">Pilote auto : ${race.learned} préférence${race.learned > 1 ? 's' : ''} apprise${race.learned > 1 ? 's' : ''} pendant cette course.</p>` : ''}${isDemo() ? '<p class="small">Mode démo : rien n\'est enregistré (niveau, saison, record).</p>' : ''}<p class="small">Le tapis ralentit à 4 km/h pour la récupération.</p>
    <div class="row"><button id="aShare">📣 Partager</button>${['free', 'pacer'].includes(race.o.kind) ? '<button id="aAgain">🔁 Revanche</button>' : ''}${hd ? '<button id="aTcx">⇪ Strava (TCX)</button>' : ''}</div>
    <div class="row rAct"><button id="aStopBelt">Arrêter le tapis</button><button class="primary" id="aClose">Fermer</button></div></div>`;
  const shareTxt = `🏃 ${race.o.title} : ${race.o.kind === 'pacer' ? '' : (me.rank ? ord(me.rank) + ' sur ' + rows.length + ', ' : '')}${fmtTime(myTime)} pour ${fmt1(toDisp(race.course.D / 1000))} ${uD()} et ${Math.round(race.dplus)} m de D+ sur mon tapis.${prevG && myTime < prevG.time ? ' Nouveau record !' : ''}${safe2(() => { const m = race.kom && race.komT.me; if (!m || m.e == null) return ''; const p = komBoard().findIndex(x => x.id === 'me') + 1; return p === 1 ? ' ⏱ Roi de la montagne !' : p ? ' ⏱ ' + ord(p) + ' temps dans la montée.' : ''; })}`;
  $('aShare').onclick = async () => { try { if (navigator.share) { await navigator.share({ text: shareTxt }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(shareTxt); toast('Résultat copié : colle-le dans un message.'); } catch (e) { toast(shareTxt, 8000); } };
  if ($('aAgain')) $('aAgain').onclick = () => { const o = { ...race.o, cpus: race.o.cpus.map(c => ({ ...c, d: 0, v: 0, time: null })) }; race.active = false; closeArena(); setTimeout(() => safe(() => startRace(o)), 300); };
  if ($('aTcx')) $('aTcx').onclick = () => { const x = store.get('history', []).find(y => y.date === hd); if (x) shareFile(tcxOf(x), 'tapis-' + dayKey(x.date) + '.tcx', 'application/vnd.garmin.tcx+xml'); };
  $('aResults').classList.remove('hide');
  $('aStopBelt').onclick = () => { queue.push(() => stopBelt(false)); toast('Arrêt du tapis.'); };
  $('aClose').onclick = () => { race.active = false; queue.push(() => stopBelt(false)); closeArena(); };
}

/* ---------- Rivalités : ton bilan face à chaque coureur du peloton ---------- */
const RIV = Object.fromEntries(Race.RIVALS.map(r => [r.id, r]));
function rivalryStats(hist) {
  const st = {};
  for (const h of hist) { if (['session', 'pacer'].includes(h.kind)) continue;
    for (const id of h.beat || []) if (RIV[id]) (st[id] = st[id] || { id, w: 0, l: 0 }).w++;
    for (const id of h.lost || []) if (RIV[id]) (st[id] = st[id] || { id, w: 0, l: 0 }).l++; }
  return st;
}
const rivTxt = (x) => `<i style="background:${RIV[x.id].color}"></i>${esc(RIV[x.id].name)} <b>${x.w}–${x.l}</b>`;
function rivalsResult(rows, me) {
  const cur = { kind: race.o.kind, beat: rows.filter(r => r.id !== 'me' && (!r.rank || (me.rank && r.rank > me.rank))).map(r => r.id), lost: rows.filter(r => r.id !== 'me' && r.rank && (!me.rank || r.rank < me.rank)).map(r => r.id) };
  const st = rivalryStats(isDemo() ? [cur, ...raceHist] : raceHist), k = rows.indexOf(me);
  const near = [rows[k - 1], rows[k + 1]].filter(r => r && RIV[r.id] && st[r.id]);
  if (!near.length) return '';
  return `<p class="small">⚔ Bilan face à tes voisins d'arrivée (victoires–défaites) : ${near.map(r => rivTxt(st[r.id])).join(' · ')}</p>`;
}
// en course : petit moment de gloire quand tu dépasses ta bête noire
function duelCue() {
  const id = race.o.duel; if (!id || race.state !== 'run') return;
  const c = race.cpus.find(x => x.id === id); if (!c || c.time != null) return;
  const ahead = c.d > race.d; if (race.duelAhead === undefined) { race.duelAhead = ahead; return; }
  if (ahead !== race.duelAhead && race.d > 150 && performance.now() - (race.duelT || 0) > 30000) {
    race.duelT = performance.now();
    if (!ahead) { toast('⚔ Tu passes devant ' + c.name + ' (duel) !', 4000); if (Voice.ok()) safe(() => Voice.say('Tu passes devant ' + c.name.split(' ')[0] + '. Duel en ta faveur !')); }
    else { toast('⚔ ' + c.name + ' repasse devant (duel).', 4000); if (Voice.ok() && performance.now() - Voice.last > 4000) safe(() => Voice.say(c.name.split(' ')[0] + ' repasse devant toi.')); }
  }
  race.duelAhead = ahead;
}
function nemOf(o) { // ta némésis : en carrière, celle de la saison ; ailleurs, ta bête noire de la ligue
  if (!o || !o.cpus) return null;
  if (o.career) { const n = safe2(() => crNem(crGet())); return n && o.cpus.some(c => c.id === n.id) ? n.id : null; }
  const st = Object.values(safe2(() => rivalryStats(raceHist)) || {}).filter(x => x.l > x.w && o.cpus.some(c => c.id === x.id)).sort((a, b) => (b.l - b.w) - (a.l - a.w));
  return st[0] ? st[0].id : null;
}
function nemLine() {
  const c = race.nem && race.nem !== race.o.duel && race.cpus.find(x => x.id === race.nem); if (!c) return '';
  let t; if (c.time != null) t = 'déjà arrivée';
  else { const s = Math.abs(race.d - c.d) / Math.max(1.2, (race.v || 8) / 3.6), d = s >= 60 ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : Math.round(s) + ' s';
    t = s < 1 ? 'à côté de toi' : race.d >= c.d ? `tu as ${d} d'avance` : `${d} devant toi`; }
  return `<div style="color:#ff9b9b">😈 ${esc(c.name)} : <b>${t}</b></div>`;
}
function nemesisCue() {
  if (!['free', 'league', 'career'].includes(race.o.kind) || race.state !== 'run') return;
  if (race.nem === undefined) race.nem = nemOf(race.o);
  if (!race.nem) return;
  const c = race.cpus.find(x => x.id === race.nem); if (!c) return;
  const ahead = c.d > race.d; if (race.nemAhead === undefined) { race.nemAhead = ahead; return; }
  if (!race.nemAhead && ahead && !race.nemPassed && race.d > 200 && c.time == null) { race.nemPassed = true; toast('😈 ' + c.name + ' te dépasse !', 4500); }
  if (race.nemSaid) { race.nemAhead = ahead; return; }
  if (race.nemAhead && !ahead && race.d > 200) { race.nemSaid = true; toast('⚔ Tu dépasses ta bête noire, ' + c.name + ' !', 5000); if (Voice.ok()) safe(() => Voice.say('Tu dépasses ta bête noire, ' + c.name.split(' ')[0] + ' ! Tiens bon.')); }
  race.nemAhead = ahead;
}
// records de parcours (fantômes) : on peut en retirer un faussé (ex. ennui de tapis)
function recordsCard() {
  const rows = Object.entries(ghosts).map(([key, g]) => { const m = /^r:([^:]+):(\d+):\d+(c?)$/.exec(key), r = m && Program.ROUTES[m[1]]; return r ? { key, g, name: r.name + (m[3] ? ' (' + (+m[2] / 10) + ' km)' : ''), km: +m[2] / 10 } : null; }).filter(Boolean).sort((a, b) => (b.g.date || '').localeCompare(a.g.date || '')).slice(0, 12);
  if (!rows.length) return '';
  return `<h2 style="margin-top:16px">Tes records de parcours</h2><table class="stand">${rows.map(x => `<tr><td>${esc(x.name)}<br><small>${x.g.date ? new Date(x.g.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) : ''}</small></td><td>${fmtTime(x.g.time)}<br><small>${paceTxt(x.g.time, x.km)}</small></td><td style="width:40px"><button class="x" data-delg="${esc(x.key)}" aria-label="Retirer ce record" style="background:none;color:var(--mut);padding:4px 8px">✕</button></td></tr>`).join('')}</table>`;
}
function komCard() {
  const kb = Object.entries(store.get('komBest', {})); if (!kb.length) return '';
  const rows = kb.map(([key, sec]) => { const m = /^r:([^:]+):(\d+):\d+(c?)$/.exec(key), r = m && Program.ROUTES[m[1]]; if (!r) return null; const c = Race.courseFromRoute(r, m[1], m[3] ? +m[2] / 10 : null, 1, !!m[3]), k = komOf(c); return k ? { name: r.name + (m[3] ? ' (' + (+m[2] / 10) + ' km)' : ''), sec, k } : null; }).filter(Boolean).sort((a, b) => b.k.gain - a.k.gain).slice(0, 6);
  if (!rows.length) return '';
  return `<h2 style="margin-top:16px">Tes montées chronométrées</h2><table class="stand">${rows.map(x => `<tr><td>${esc(x.name)}<br><small>${fmtM(x.k.len)} à ${Math.round(x.k.avg)} %</small></td><td>${fmtTime(x.sec)}<br><small>${fmt1(toDisp(x.k.len / x.sec * 3.6))} ${uS()} · ${Math.round(x.k.gain / x.sec * 3600)} m D+/h</small></td></tr>`).join('')}</table>`;
}
function rivalsCard() {
  const st = Object.values(rivalryStats(raceHist)).filter(x => x.w + x.l >= 2);
  if (!st.length) return '';
  const top = st.sort((a, b) => (b.w + b.l) - (a.w + a.l) || Math.abs(a.w - a.l) - Math.abs(b.w - b.l)).slice(0, 5);
  const nem = st.filter(x => x.l > x.w).sort((a, b) => (b.l - b.w) - (a.l - a.w))[0];
  return `<h2 style="margin-top:16px">Tes rivaux</h2><table class="stand">${top.map(x => `<tr><td>${rivTxt(x).replace(/ <b>.*/, '')} <small>${esc(Race.ARCH[RIV[x.id].arch].label)}</small></td><td>${x.w > x.l ? 'tu mènes' : x.w < x.l ? 'tu es derrière' : 'égalité'} <b>${x.w}–${x.l}</b></td></tr>`).join('')}</table>
    ${nem ? `<div class="stats">Ta bête noire : <b>${esc(RIV[nem.id].name)}</b> (${nem.w}–${nem.l}).</div>` : ''}`;
}

/* ---------- Temps de passage (km ou mille) : allure, pente moyenne, écart avec le record ---------- */
function crossTimes(track, T, D, U) { // temps où la trace (un point aux 5 s) franchit chaque unité
  const pts = track.map((d, k) => [k * 5, d]).filter(p => p[0] < T); pts.push([T, D]);
  const out = []; let u = U;
  for (let k = 1; k < pts.length && u <= D + 1e-6; k++) { const [t0, d0] = pts[k - 1], [t1, d1] = pts[k]; while (u <= d1 + 1e-6 && u <= D + 1e-6) { out.push(d1 > d0 ? t0 + (t1 - t0) * (u - d0) / (d1 - d0) : t1); u += U; } }
  return out;
}
function splitsHTML(track, T, course, ghost) {
  if (!track || track.length < 3 || !(T > 0)) return '';
  const U = isMph() ? 1609.344 : 1000, D = course.D, ts = crossTimes(track, T, D, U);
  if (D - ts.length * U > U * 0.15) ts.push(T); // dernier bout partiel
  if (ts.length < 2) return '';
  const gts = ghost && ghost.track ? crossTimes(ghost.track, ghost.time, D, U) : null;
  const rows = ts.map((t, k) => {
    const a = k * U, b = Math.min(D, (k + 1) * U), dt = t - (k ? ts[k - 1] : 0), len = b - a;
    let gs = 0; for (let x = a; x < b; x += 25) gs += Race.gradeAt(course, Math.min(x + 12.5, D - 1)) * Math.min(25, b - x); const g = gs / len;
    const up = (Race.elevAt(course, b) - Race.elevAt(course, a));
    return { k, t, dt, len, g, v: len / dt * 3.6, up, gh: gts && gts[k] != null ? t - gts[k] : null };
  });
  const vs = rows.map(r => r.v), vmax = Math.max(...vs), vmin = Math.min(...vs) * 0.85, best = rows.filter(r => r.len > U * 0.9).reduce((m, r) => !m || r.dt < m.dt ? r : m, null);
  const W = 300, H = 70, bw = W / rows.length;
  const bars = rows.map((r, k) => { const h = 8 + (r.v - vmin) / Math.max(0.1, vmax - vmin) * (H - 22); return `<rect x="${(k * bw + 1.5).toFixed(1)}" y="${(H - 12 - h).toFixed(1)}" width="${Math.max(2, bw - 3).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${gradeColor(r.g)}"/>` + (rows.length <= 25 ? `<text x="${(k * bw + bw / 2).toFixed(1)}" y="${H - 2}" fill="#9aa3ac" font-size="8" text-anchor="middle">${k + 1}</text>` : ''); }).join('');
  const pace = (dt, len) => { const s = Math.round(dt / (len / U)); return Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0'); };
  return `<details class="splits"><summary>Temps de passage par ${uD()} (${rows.length})</summary>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin-top:6px">${bars}</svg>
    <div class="small" style="margin-bottom:4px">Hauteur = vitesse, couleur = pente moyenne du ${uD()}.</div>
    <table><tr style="color:#9aa3ac"><td>${uD()}</td><td>Temps</td><td>Allure</td><td>Pente</td>${gts ? '<td>Record</td>' : ''}</tr>${rows.map(r => `<tr${best && r === best ? ' style="color:#3ddc84"' : ''}><td>${r.len < U * 0.9 ? '+' + fmt1(toDisp(r.len / 1000)) : r.k + 1}</td><td>${fmtTime(r.t)}</td><td>${pace(r.dt, r.len)}/${uD()}</td><td><span style="color:${gradeColor(r.g)}">${fmt1(r.g)} %</span></td>${gts ? `<td>${r.gh == null ? '' : (r.gh <= 0 ? '−' : '+') + fmtTime(Math.abs(r.gh))}</td>` : ''}</tr>`).join('')}</table>
    ${best ? `<div class="small">En vert : ton ${uD()} le plus rapide.</div>` : ''}</details>`;
}

/* ---------- Lancement : saison, course libre, séance du programme ---------- */
function nextEvent() { const doneIds = new Set(league.results.map(r => r.eventId)); return seasonEvents().findIndex(e => !doneIds.has(e.id)); }
function startLeagueRace() {
  const idx = nextEvent(); if (idx < 0) return;
  const ev = seasonEvents()[idx], r = Program.ROUTES[ev.route];
  const course = Race.courseFromRoute(r, ev.route);
  // duel : le coureur juste devant toi au classement (ou dans l'échelle des niveaux en début de saison)
  const duel = safe2(() => { const st = Race.standings(league), mi = st.findIndex(x => x.me); if (league.results.length) return (st[mi - 1] || st[mi + 1] || {}).id; const lad = Race.ladder(getRating()), li = lad.findIndex(x => x.me); return (lad[li - 1] || lad[li + 1] || {}).id; }) || null;
  startRace({ kind: 'league', wx: wxPick('lg' + league.season + ev.id), event: ev, title: ev.title, course, cpus: Race.leagueField(idx), ghostKey: course.key, startKmh: clampS(settings.p.race), duel });
}
/* profil de dénivelé d'un parcours (SVG), coloré selon la pente */
function gradeColor(g) { return g < 1 ? '#5b6b7a' : g < 4 ? '#4cc38a' : g < 6 ? '#e8c547' : g < 8 ? '#ff9b42' : '#ff5c5c'; }
function profileSVG(course) {
  if (loopOn()) course = loopCourse(course);
  const W = 600, H = 170, padL = 50, padB = 20, padT = 10, w = W - padL - 8, h = H - padB - padT, D = course.D;
  const pts = [[0, course.sections[0].y0]]; for (const s of course.sections) pts.push([s.d0 + s.len, s.y0 + s.len * s.g / 100]);
  let lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]));
  if (hi - lo < 30) hi = lo + 30; const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const X = d => padL + d / D * w, Y = y => padT + h - (y - lo) / (hi - lo) * h, f = v => v.toFixed(1), base = lo + pad;
  // grille horizontale façon graphique boursier
  const span = hi - lo, st = [10, 20, 25, 50, 100, 200, 250, 500].find(s => span / s <= 5) || 1000; let grid = '';
  for (let r = Math.ceil((lo - base) / st) * st; r + base <= hi; r += st) { const v = r + base, y = f(Y(v)); grid += `<line x1="${padL}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#ffffff1c" stroke-dasharray="3 4"/><text x="${padL - 6}" y="${+y + 4}" fill="#cfd5db" font-size="11" text-anchor="end">${Math.round(v - base)} m</text>`; }
  const km = D / 1000, step = km <= 4 ? 0.5 : km <= 10 ? 1 : km <= 25 ? 5 : 10; let ticks = '';
  for (let k = 0; k <= km + 1e-6; k += step) ticks += `<text x="${f(X(k * 1000))}" y="${H - 4}" fill="#cfd5db" font-size="11" text-anchor="middle">${+k.toFixed(1)}${k === 0 ? ' km' : ''}</text>`;
  const line = pts.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ');
  const area = `${f(X(0))},${f(padT + h)} ${line} ${f(X(D))},${f(padT + h)}`;
  let segs = ''; course.sections.forEach((s, i) => { segs += `<line x1="${f(X(pts[i][0]))}" y1="${f(Y(pts[i][1]))}" x2="${f(X(pts[i + 1][0]))}" y2="${f(Y(pts[i + 1][1]))}" stroke="${gradeColor(s.g)}" stroke-width="2.6" stroke-linecap="round"/>`; });
  const top = pts.reduce((m, p) => p[1] > m[1] ? p : m, pts[0]), end = pts[pts.length - 1];
  const mx = Math.max(...course.sections.map(s => s.g));
  const legend = [[0, '0 %'], [2, '1–3 %'], [5, '4–5 %'], [7, '6–7 %'], [9, '8 % +']].map(([g, t]) => `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px"><i style="width:12px;height:3px;border-radius:2px;background:${gradeColor(g)};display:inline-block"></i>${t}</span>`).join('');
  const kom = safe2(() => komOf(course)) || null, kb = kom ? store.get('komBest', {})[course.key] : null, spr = safe2(() => sprintOf(course, kom)) || null, sbst = spr ? store.get('sprBest', {})[course.key] : null;
  const komBand = kom ? `<rect x="${f(X(kom.a))}" y="${padT}" width="${f(X(kom.b) - X(kom.a))}" height="${h}" fill="#ffd84a18"/><text x="${f((X(kom.a) + X(kom.b)) / 2)}" y="${padT + 11}" fill="#ffd84a" font-size="10" text-anchor="middle">⏱</text>` : '';
  const sprBand = spr ? `<rect x="${f(X(spr.a))}" y="${padT}" width="${f(X(spr.b) - X(spr.a))}" height="${h}" fill="#7fd4ff22"/><text x="${f((X(spr.a) + X(spr.b)) / 2)}" y="${padT + 11}" fill="#7fd4ff" font-size="10" text-anchor="middle">⚡</text>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:#00000030;border-radius:10px">${komBand}${sprBand}
    <defs><linearGradient id="pgF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd4ff" stop-opacity=".28"/><stop offset="1" stop-color="#7fd4ff" stop-opacity="0"/></linearGradient></defs>
    ${grid}<polygon points="${area}" fill="url(#pgF)"/>${segs}
    ${(D >= 10000 ? Race.ravitos(course) : []).map(d => `<line x1="${f(X(d))}" x2="${f(X(d))}" y1="${padT}" y2="${padT + h}" stroke="#4ea1ff" stroke-width="1.5" stroke-dasharray="2 3"/><text x="${f(X(d))}" y="${padT + 12}" font-size="13" text-anchor="middle">💧</text>`).join('')}
    <circle cx="${f(X(top[0]))}" cy="${f(Y(top[1]))}" r="3.5" fill="#fff"/><circle cx="${f(X(end[0]))}" cy="${f(Y(end[1]))}" r="3.5" fill="#fff"/>${ticks}</svg>
    <div class="stats" style="margin-top:6px;font-size:12px">${legend}</div>
    <div class="stats" style="font-size:12px;margin-top:2px">${(D / 1000).toFixed(1)} km · ${Math.round(course.dplus)} m D+ · pente max ${Math.round(Math.min(mx, maxI()))} %${D >= 10000 ? ' · 💧 ' + Race.ravitos(course).length + ' ravito' + (Race.ravitos(course).length > 1 ? 's' : '') : ''}${course.sections.some(s => s.g < 0) ? ' · les descentes se font tapis à plat' : ''}</div>${kom ? `<div class="stats" style="font-size:12px;margin-top:2px"><span style="color:#ffd84a">⏱ Montée chronométrée</span> : ${fmtM(kom.len)} à ${Math.round(kom.avg)} % (du km ${fmt1(toDisp(kom.a / 1000))} au km ${fmt1(toDisp(kom.b / 1000))})${kb ? ' · ton record : ' + fmtTime(kb) : ''}</div>` : ''}${spr ? `<div class="stats" style="font-size:12px;margin-top:2px"><span style="color:#7fd4ff">⚡ Sprint chronométré</span> : 300 m au km ${fmt1(toDisp(spr.a / 1000))}${sbst ? ' · ton record : ' + fmtTime(sbst) : ''}</div>` : ''}`;
}
function startFreeRace() {
  const rk = $('frRoute').value, r = Program.ROUTES[rk], dv = $('frDist').value, mode = $('frDiff').value, n = +$('frN').value;
  const cutKm = dv === 'full' ? null : +dv.slice(1);
  const course = cutKm ? Race.courseFromRoute(r, rk, cutKm, 1, true) : Race.courseFromRoute(r, rk), me = getRating(), seed = Math.floor(Math.random() * 1e6);
  const [lo, hi] = ({ near: [me - 1.6, me + 1.6], all: [0, 99], slow: [0, me], fast: [me, 99], elite: [13, 99] })[mode] || [0, 99];
  let cpus = Race.pickField(lo, hi, n, seed);
  if (mode === 'rivals') { // tes rivaux (les plus souvent croisés) + des coureurs de ton niveau pour compléter
    const st = Object.values(rivalryStats(raceHist)).sort((a, b) => (b.w + b.l) - (a.w + a.l)).slice(0, Math.min(n, 10)).map(x => x.id);
    const near = Race.pickField(me - 1.6, me + 1.6, n, seed).filter(c => !st.includes(c.id));
    cpus = [...st.map(id => Race.makeCPU(RIV[id], RIV[id].v0, seed + Race.hash(id))), ...near].slice(0, n);
  }
  if (!cpus.length) return toast('Aucun coureur dans cette plage : choisis un autre peloton.');
  const elim = $('frFmt') && $('frFmt').value === 'elim';
  const gv = $('frGhostP') ? $('frGhostP').value : '', gp = gv === '__last' ? safe2(() => { const g = lastGhost(r.name + (cutKm ? ' (' + cutKm + ' premiers km)' : '')); return g ? { name: g.who, g } : null; }) || null : gv ? safe2(() => otherGhosts(course.key).find(x => x.id === gv)) : null;
  const wv = $('frWx') ? $('frWx').value : 'rand', wx = wv === 'rand' ? wxPick() : wv === 'now' ? null : { sky: wv.split(':')[0], tod: wv.split(':')[1] };
  startRace({ kind: 'free', elim, wx, title: (elim ? 'Élimination · ' : '') + r.name + (cutKm ? ' (' + cutKm + ' premiers km)' : ''), course, cpus, ghostOther: gp ? { ...gp.g, who: gp.name } : null, ghostKey: $('frGhost').checked || gp ? course.key : null, startKmh: clampS(settings.p.race) });
}
/* ---------- Course de la semaine : même parcours et même peloton pour toute la semaine ---------- */
function cotwInfo() {
  const wk = mondayKey(new Date()), keys = Object.keys(Program.ROUTES).filter(k => ['fictif', 'parc'].includes(Program.ROUTES[k].cat) && Program.ROUTES[k].km <= 12).sort();
  const rk = keys[Race.hash(wk + 'cotw') % keys.length];
  return { wk, rk, r: Program.ROUTES[rk], seed: Race.hash(wk + 'field') % 1000000, best: store.get('cotw', {})[wk] || null };
}
function startCotw() {
  const c = cotwInfo(), course = Race.courseFromRoute(c.r, c.rk);
  startRace({ kind: 'free', cotw: c.wk, title: 'Course de la semaine · ' + c.r.name, course, cpus: Race.pickField(0, 99, 12, c.seed), ghostKey: course.key, startKmh: clampS(settings.p.race) });
}
function cotwHTML() {
  const c = cotwInfo(), crs = Race.courseFromRoute(c.r, c.rk), k = komOf(crs);
  return `<h2>Course de la semaine</h2><div class="card"><div style="display:flex;gap:10px;align-items:center"><div style="font-size:26px">${c.best ? '✅' : '📅'}</div><div style="flex:1"><b>${esc(c.r.name)}</b><div class="stats">${c.r.km} km · ${Math.round(crs.dplus)} m D+${k ? ' · ⏱ montée de ' + fmtM(k.len) : ''} · même peloton de 12 toute la semaine</div>
    <div class="stats">${c.best ? 'Ton meilleur temps cette semaine : <b style="color:var(--tx)">' + fmtTime(c.best) + '</b> · refais-la pour l\'améliorer' : '+100 XP la première fois · se renouvelle lundi'}</div></div></div>
    <div class="row" style="margin-top:10px"><button class="primary" id="btnCotw" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>Courir la course de la semaine</button></div></div>`;
}
function startSessionRace(s) {
  const course = Race.courseFromRoute(s.route, Object.keys(Program.ROUTES).find(k => Program.ROUTES[k] === s.route), s.km, s.gf || 1);
  const lvl = getRating() * settings.p.facile / settings.p.race;
  startRace({ kind: 'session', sessionId: s.id, title: s.name + ' en groupe', course, cpus: Race.easyField(lvl, Race.hash(s.id)), ghostKey: course.key, startKmh: clampS(settings.p.facile) });
}

/* ---------- Séance du programme en 3D (le programme pilote le tapis) ---------- */
const w3 = { on: false };
async function startWorkout3D(w) {
  if (!ctl.ready) return toast('Connecte d\'abord le tapis (ou lance le mode démo).');
  Voice.unlock();
  const course = Race.courseFromSegs('w:' + (w.id || w.name), w.name, w.segs);
  const gtrack = store.get('wtrack:' + (w.id || w.name), null);
  const mates = [{ id: 'm1', name: 'Julie B.', color: '#6ea0d6', f: -0.02 }, { id: 'm2', name: 'Denis F.', color: '#c9a27a', f: 0.015 }, { id: 'm3', name: 'Émilie G.', color: '#f08bb5', f: -0.045 }];
  Object.assign(w3, { on: true, w, course, gtrack, mates, track: [], cum: [] });
  let acc = 0; for (const s of w.segs) { w3.cum.push(acc); acc += s.s * s.d / 3600 * 1000; }
  const ok = await openArena(course, [playerDef(), ...mates, ...(gtrack ? [{ id: 'ghost', name: 'Ta dernière fois', ghost: true, lane: 0.25 }] : [])], 'me', 'workout');
  if (!ok) { w3.on = false; return; }
  $('aTitle').textContent = w.name;
  startWorkout(w);
}
function plannedDist(t) { // distance prévue par le plan après t secondes
  const S = w3.w.segs; let acc = 0;
  for (let k = 0; k < S.length; k++) { if (t < acc + S[k].d) return w3.cum[k] + S[k].s / 3.6 * (t - acc); acc += S[k].d; }
  return w3.cum[S.length - 1] + S[S.length - 1].s / 3.6 * S[S.length - 1].d;
}
function workout3DTick() {
  if (!w3.on || !arena.open) return;
  const t = run.total, pd = plannedDist(t), v = ctl.speed || 0;
  if (w3.track.length < Math.floor(t / 5) + 1) w3.track.push(Math.round(run.dist * 1000));
  const gd = w3.gtrack ? Race.ghostAt(w3.gtrack, t) : null;
  const md = w3.mates.map((m, k) => ({ id: m.id, d: Math.max(0, pd * (1 + m.f) + Math.sin(t / 23 + k * 2) * 4), v: curSeg() ? curSeg().s : 0 }));
  arena.world.update([{ id: 'me', d: run.dist * 1000, v, paused: run.paused }, ...md, ...(gd != null ? [{ id: 'ghost', d: gd, v }] : [])], 'me');
  $('aClock').textContent = fmtTime(t);
  const s = curSeg(), n = run.w && run.w.segs[run.idx + 1];
  $('aPos').innerHTML = s ? `<b style="font-size:32px;${s.d - run.segT <= 5.5 && n ? 'color:#ff8a3d' : ''}">${fmtTime(s.d - run.segT)}</b><span>${run.idx + 1}/${run.w.segs.length}</span>` : '';
  $('aInfo').innerHTML = s ? `<div><b>${esc(s.n || '')}</b></div><div>Cible ${fmt1(toDisp(clampS(segSpeed(s))))} ${uS()} · ${fmt1(clampI(segInc(s)))} %</div><div>${fmt1(toDisp(v))} ${uS()} · ${(toDisp(run.dist)).toFixed(2)} ${uD()} · D+ ${Math.round(run.dplus)} m</div>${n ? `<div class="small">Ensuite : ${esc(n.n || '')} · ${fmtTime(n.d)}</div>` : ''}${safe2(hrLine)}` : '';
  $('aBoard').innerHTML = gd != null ? `<div><span></span><i style="background:#ddd"></i><span class="nm">Ta dernière fois</span><span class="gp">${gapTxt(gd - run.dist * 1000, v)}</span></div>` : '';
  stripDots([...md.map((m, k) => ({ d: m.d, color: w3.mates[k].color })), ...(gd != null ? [{ d: gd, color: 'rgba(255,255,255,.6)' }] : []), { d: run.dist * 1000, color: '#ff8a3d', me: true }]);
  safe(() => { // prochain changement, bien visible en bas de l'écran
    const left = s ? s.d - run.segT : 0, nx = n ? `${n.i > (s.i || 0) + 0.5 ? '▲' : n.i < (s.i || 0) - 0.5 ? '▼' : n.s > s.s + 0.2 ? '⏩' : n.s < s.s - 0.2 ? '⏪' : '▬'} <span style="color:${left <= 10 ? '#ff8a3d' : '#fff'}">${esc(n.n || 'Segment suivant')}</span> dans ${fmtTime(left)} <small>(${fmtTime(n.d)} · ${fmt1(toDisp(clampS(segSpeed(n))))} ${uS()} · ${fmt1(clampI(segInc(n)))} %)</small>` : s ? `🏁 Dernier segment : ${fmtTime(left)}` : '';
    $('aNext').innerHTML = nx; $('aNext').classList.toggle('hide', !nx); });
  $('aWPause').textContent = run.paused ? 'Reprendre' : 'Pause';
}
function endWorkout3D(ok) {
  if (!w3.on) return;
  if (ok && !isDemo()) store.set('wtrack:' + (w3.w.id || w3.w.name), w3.track);
  w3.on = false;
  $('aResults').innerHTML = `<div class="rbox"><h3>${ok ? 'Séance terminée' : 'Séance arrêtée'}</h3><p>${esc(w3.w.name)} · ${fmtTime(run.total)} · ${fmt1(toDisp(run.dist))} ${uD()} · D+ ${Math.round(run.dplus)} m</p>${ok ? '<p>Ton passage servira de fantôme la prochaine fois.</p>' : ''}<div class="row"><button class="primary" id="aClose">Fermer</button></div></div>`;
  $('aResults').classList.remove('hide'); $('aClose').onclick = closeArena;
}

/* ---------- Onglet Courses ---------- */
function renderRaces() {
  renderAutoCard();
  const box = $('t-race'); if (!box) return;
  const idx = nextEvent(), st = Race.standings(league), meRank = st.findIndex(x => x.me) + 1;
  const prevRank = {}; if (league.results.length > 1) Race.standings({ ...league, results: league.results.slice(0, -1) }).forEach((x, k) => prevRank[x.id] = k); // évolution depuis la dernière épreuve
  const evHTML = seasonEvents().map((e, k) => {
    const r = Program.ROUTES[e.route], res = league.results.find(x => x.eventId === e.id), my = res && res.rows.find(x => x.id === 'me');
    return `<div class="ev ${k === idx ? 'next' : ''}"><div><b>${k + 1}. ${esc(e.title)}</b>${e.mult > 1 ? ' <span class="tag interval">points ×2</span>' : ''}<div class="stats">${esc(r.name)} · ${r.km} km · ${r.dplus} m D+${PLAN && PLAN.kind === 'tq' && e.week ? ' · ' + esc(e.week) : ''}</div></div><div class="res">${res ? (my && my.rank ? ord(my.rank) + (my.pts ? ' · +' + my.pts : '') : 'abandon') : (k === idx ? 'à courir' : '🔒')}</div></div>`;
  }).join('');
  const ev = idx >= 0 ? seasonEvents()[idx] : null;
  box.innerHTML = `<div id="gx"></div>${safe2(cotwHTML)}
  <h2>Saison ${league.season} · ${seasonSet()[1]}</h2>
  <div class="card">
    ${ev ? `<div class="stats">Prochaine épreuve</div><div style="font-size:19px;font-weight:700;margin:2px 0 4px">${esc(ev.title)}</div>
      <div class="stats">${esc(Program.ROUTES[ev.route].place)} · ${Program.ROUTES[ev.route].km} km · ${Program.ROUTES[ev.route].dplus} m D+${ghosts[Race.courseFromRoute(Program.ROUTES[ev.route], ev.route).key] ? ' · fantôme disponible' : ''}</div><div class="stats">Météo prévue : ${wxTxt(wxPick('lg' + league.season + ev.id))}</div>
      ${safe2(() => { const st = Race.standings(league), mi = st.findIndex(x => x.me), lad = Race.ladder(getRating()), li = lad.findIndex(x => x.me), d = league.results.length ? (st[mi - 1] || st[mi + 1]) : (lad[li - 1] || lad[li + 1]); return d ? `<div class="stats" style="margin-top:4px">⚔ Duel de l'épreuve : <b style="color:var(--tx)">${esc(d.name)}</b>${league.results.length ? ' (juste ' + (st[mi - 1] ? 'devant' : 'derrière') + ' toi au classement)' : ' (juste au-dessus de ton niveau)'} · +30 XP si tu finis devant</div>` : ''; })}
      <details style="margin-top:8px"><summary>Profil du parcours</summary><div style="margin-top:6px">${safe2(() => profileSVG(Race.courseFromRoute(Program.ROUTES[ev.route], ev.route)))}</div></details>
      <div class="set" style="margin-top:8px;padding:0"><div><label>Objectif du pilote</label><select class="raceGoal">${Object.entries(GOALS).map(([k, l]) => `<option value="${k}" ${(settings.raceGoal || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <div class="row" style="margin-top:10px"><button class="primary" id="btnLeague" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>Courir l'épreuve</button></div>`
      : `<div style="font-size:19px;font-weight:700">Saison terminée : ${ord(meRank)} au classement final !</div>${safe2(() => awardsHTML(st))}<div class="row" style="margin-top:10px"><button class="primary" id="btnNewSeason">Nouvelle saison</button></div>`}
    <h2 style="margin-top:16px">Classement</h2>
    <table class="stand">${st.map((x, k) => ({ x, k })).filter(({ x, k }) => k < 5 || Math.abs(k - (meRank - 1)) <= 3).map(({ x, k }, j, arr) => (j > 0 && arr[j - 1].k !== k - 1 ? '<tr><td></td><td style="color:var(--mut)">…</td><td></td></tr>' : '') + `<tr class="${x.me ? 'me' : ''}"><td>${k + 1}</td><td><i style="background:${x.color}"></i>${esc(x.name)} ${x.arch ? `<small>${esc(x.arch)}</small>` : ''}${(() => { const p = prevRank[x.id]; if (p == null || p === k) return ''; return p > k ? ` <small style="color:#3ddc84">▲${p - k}</small>` : ` <small style="color:#ff8080">▼${k - p}</small>`; })()}</td><td>${x.pts} pts</td></tr>`).join('')}</table>${safe2(() => { const c = {}; for (const r of league.results) for (const x of r.rows) if (x.kom) c[x.id] = (c[x.id] || 0) + 1; const b = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; if (!b) return ''; const nm = b[0] === 'me' ? 'Toi' : (st.find(x => x.id === b[0]) || {}).name; return `<div class="stats">⏱ Meilleur grimpeur de la saison : <b style="color:#ffd84a">${esc(nm || '')}</b> (${b[1]} prime${b[1] > 1 ? 's' : ''} de la montagne)</div>`; })}<div class="stats">${st.length} coureurs au classement.${(() => { if (!league.results.length || meRank < 2) return meRank === 1 && league.results.length ? ' <b style="color:var(--acc)">Tu mènes la saison !</b>' : ''; const a = st[meRank - 2], m = st[meRank - 1], left = seasonEvents().length - league.results.filter(r => seasonEvents().some(e => e.id === r.eventId)).length; return ` Tu es à <b style="color:var(--tx)">${a.pts - m.pts} pt${a.pts - m.pts > 1 ? 's' : ''}</b> de ${esc(a.name)}${left > 0 ? ' · ' + left + ' épreuve' + (left > 1 ? 's' : '') + ' à courir.' : a.name.endsWith('.') ? '' : '.'}`; })()}</div>
    <h2 style="margin-top:16px">Calendrier</h2>${evHTML}${safe2(palmaresHTML)}
  </div>
  ${safe2(() => { const C = crGet(), nx = crNext(C), ev = nx != null ? C.cur.evs.find(e => e.i === nx) : null; return `<h2>Carrière</h2><div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>${CDIV[C.cur.div].ic} Saison ${C.season} · Division ${CDIV[C.cur.div].nm}</b><div class="stats">${ev ? 'Prochaine épreuve : ' + esc(ev.nm) : 'Saison terminée : la cérémonie t\'attend'}</div></div><button class="primary" id="btnGoCar">Ouvrir la carrière</button></div>`; })}
  <h2>Course libre</h2>
  <div class="card set">
    <div class="full"><label>Tracé (${Object.keys(Program.ROUTES).length} parcours)</label><select id="frRoute">${RCATS.map(([c, lbl]) => `<optgroup label="${lbl}">${Object.entries(Program.ROUTES).filter(([, r]) => r.cat === c).sort((a, b) => a[1].km - b[1].km).map(([k, r]) => `<option value="${k}" ${k === frSel ? 'selected' : ''}>${esc(r.name)} · ${r.km} km · ${r.dplus} m D+</option>`).join('')}</optgroup>`).join('')}</select><div class="stats" id="frInfo" style="margin-top:4px"></div><div id="frProf" style="margin-top:8px"></div></div>
    <div><label>Distance</label><select id="frDist"></select></div>
    <div><label>Peloton</label><select id="frDiff"><option value="near" selected>Autour de mon niveau</option><option value="all">Tout le monde (7–16)</option><option value="fast">Plus rapides que moi</option><option value="slow">Plus lents que moi</option><option value="elite">Élite (13–16 km/h)</option>${Object.keys(safe2(() => rivalryStats(raceHist)) || {}).length ? '<option value="rivals">Mes rivaux</option>' : ''}</select></div>
    <div><label>Adversaires (max)</label><select id="frN"><option>8</option><option selected>15</option><option>30</option></select></div>
    <div><label>Échauffement</label><select id="frWarm">${[0, 3, 5, 10].map(m => `<option value="${m}" ${(settings.warmMin ?? 5) === m ? 'selected' : ''}>${m ? m + ' min' : 'Aucun'}</option>`).join('')}</select></div>
    <div><label>Fantôme</label><label style="display:flex;gap:8px;align-items:center;color:var(--tx);padding-top:8px"><input type="checkbox" id="frGhost" checked style="width:auto"> Mon record</label></div>
    <div><label>Ravitos (10 km et +)</label><label style="display:flex;gap:8px;align-items:center;color:var(--tx);padding-top:8px"><input type="checkbox" class="rvWalk" ${settings.rvWalk !== false ? 'checked' : ''} style="width:auto"> M'arrêter au ravito (je repars quand je veux)</label></div>
    <div class="full" id="frGPbox" style="display:none"><label>Autre fantôme</label><select id="frGhostP"></select></div>
    <div><label>Météo et heure</label><select id="frWx"><option value="rand">🎲 Aléatoire</option><option value="now">Selon l'heure réelle</option>${Object.entries(WX_SKY).map(([k, [ic, l]]) => `<optgroup label="${ic} ${l}">${Object.entries(WX_TOD).map(([t, [ic2, l2]]) => `<option value="${k}:${t}">${ic} ${l} · ${ic2} ${l2}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div><label>Carte du circuit</label><select id="frMap"><option value="auto">🎲 Selon le parcours</option>${Object.entries(MAPV).map(([k, v]) => `<option value="${k}">${v.nm} · tour d'env. ${v.lap >= 1000 ? Math.round(v.lap / 1000) + ' km' : v.lap + ' m'}</option>`).join('')}</select></div>
    <div><label>Format</label><select id="frFmt"><option value="classic">Classique</option><option value="elim">Élimination : le dernier saute</option></select></div>
    <div><label>Objectif du pilote</label><select class="raceGoal">${Object.entries(GOALS).map(([k, l]) => `<option value="${k}" ${(settings.raceGoal || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="full"><button class="primary" id="btnFree" style="width:100%" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>Lancer la course</button></div>
    <div class="full"><button id="btnRandom" style="width:100%" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>🎲 Surprends-moi (parcours et format au hasard)</button></div>
  </div>
  <h2>Ta progression</h2>
  <div class="card">${levelCard()}</div>
  <p class="hint">En course, l'inclinaison suit le relief automatiquement (0 à ${maxI()} %) : c'est toi qui choisis la vitesse avec les boutons − et +, ou sur la console.</p>`;
  safe(renderGameCard);
  safe(() => { // raccourcis vers les sections (la page est longue)
    const hs = [...box.querySelectorAll(':scope > h2, #gx > h2')].filter(h => !h.closest('.card'));
    const nav = document.createElement('div'); nav.className = 'chips secnav';
    const short = t => t.replace(/^Saison \d+ · /, 'Saison : ').replace('Courir avec un lièvre', 'Lièvre').replace('Ta progression', 'Progression').replace('Course de la semaine', 'De la semaine').replace('Défi de la semaine', 'Défi');
    hs.forEach(h => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = short(h.textContent); b.onclick = () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }); nav.append(b); });
    box.prepend(nav); });
  if ($('btnLeague')) $('btnLeague').onclick = startLeagueRace;
  if ($('btnCotw')) $('btnCotw').onclick = startCotw;
  safe(() => bindCareer(box));
  if ($('btnGoCar')) $('btnGoCar').onclick = () => { goTab('car'); $('tabs').scrollIntoView({ behavior: 'smooth' }); };
  safe(() => { if ($('t-car') && !$('t-car').classList.contains('hide')) renderHome(); if ($('t-gear') && !$('t-gear').classList.contains('hide')) renderGear(); });
  if ($('btnRandom')) $('btnRandom').onclick = () => { // parcours fictif de 4 à 10 km, élimination une fois sur quatre
    const keys = Object.keys(Program.ROUTES).filter(k => Program.ROUTES[k].cat === 'fictif' && Program.ROUTES[k].km >= 4 && Program.ROUTES[k].km <= 10), rk = keys[Math.floor(Math.random() * keys.length)], r = Program.ROUTES[rk];
    const course = Race.courseFromRoute(r, rk), me = getRating(), elim = Math.random() < 0.25;
    toast('🎲 ' + r.name + (elim ? ' en élimination' : '') + ' !', 3000);
    startRace({ kind: 'free', elim, title: (elim ? 'Élimination · ' : '') + r.name, course, cpus: Race.pickField(me - 1.6, me + 1.6, 12, Math.floor(Math.random() * 1e6)), ghostKey: course.key, startKmh: clampS(settings.p.race) }); };
  if ($('btnRehearse')) $('btnRehearse').onclick = () => { const r = Program.ROUTES.duchesnay, course = Race.courseFromRoute(r, 'duchesnay'), me = getRating(); startRace({ kind: 'free', title: r.name, course, cpus: Race.pickField(me - 1.6, me + 1.6, 15, Math.floor(Math.random() * 1e6)), ghostKey: course.key, startKmh: clampS(settings.p.race) }); };
  document.querySelectorAll('.rvWalk').forEach(c => c.onchange = () => { settings.rvWalk = c.checked; store.set('settings', settings); });
  document.querySelectorAll('.raceGoal').forEach(s => s.onchange = () => { settings.raceGoal = s.value; store.set('settings', settings); document.querySelectorAll('.raceGoal').forEach(o => o.value = s.value); });
  if ($('btnFree')) $('btnFree').onclick = startFreeRace;
  if ($('frWarm')) $('frWarm').onchange = e => { settings.warmMin = +e.target.value; saveSettings(); };
  const fillDist = () => {
    const r = Program.ROUTES[$('frRoute').value]; frSel = $('frRoute').value;
    const opts = [['full', 'Parcours complet (' + r.km + ' km)']]; for (const k of [5, 10, 15, 21.1]) if (k < r.km - 1) opts.push(['c' + k, 'Les ' + k + ' premiers km']);
    $('frDist').innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    $('frInfo').textContent = r.place + ' · source : ' + r.src + (Race.courseFromRoute(r, frSel).key in ghosts ? ' · ton record : ' + fmtTime(ghosts[Race.courseFromRoute(r, frSel).key].time) : '');
    drawProf();
  };
  const drawProf = () => safe(() => { const rk = $('frRoute').value, r = Program.ROUTES[rk], dv = $('frDist').value, cut = dv && dv !== 'full' ? +dv.slice(1) : null;
    const crs = cut ? Race.courseFromRoute(r, rk, cut, 1, true) : Race.courseFromRoute(r, rk);
    $('frProf').innerHTML = profileSVG(crs);
    const og = safe2(() => otherGhosts(crs.key)) || [], cur = $('frGhostP').value, lg = safe2(() => lastGhost(r.name + (cut ? ' (' + cut + ' premiers km)' : ''))) || null;
    $('frGPbox').style.display = og.length || lg ? '' : 'none';
    $('frGhostP').innerHTML = '<option value="">Personne (mon record seulement)</option>' + (lg ? `<option value="__last">Ma dernière fois · ${fmtTime(lg.time)} (${new Date(lg.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })})</option>` : '') + og.map(x => `<option value="${esc(x.id)}">Record de ${esc(x.name)} · ${fmtTime(x.g.time)}</option>`).join('');
    if (og.some(x => x.id === cur)) $('frGhostP').value = cur; });
  $('frRoute').onchange = fillDist; $('frDist').onchange = drawProf; fillDist();
  if ($('frMap')) { $('frMap').value = MAPV[settings.mapV] ? settings.mapV : 'auto'; $('frMap').onchange = () => { settings.mapV = $('frMap').value === 'auto' ? null : $('frMap').value; saveSettings(); drawProf(); }; }
  // on se souvient des derniers choix de course libre
  safe(() => { const F = settings.free || {}; if (!Program.ROUTES[frSel]) { frSel = 'f_cretes'; $('frRoute').value = frSel; fillDist(); }
    for (const [id, k] of [['frDist', 'dist'], ['frDiff', 'diff'], ['frN', 'n'], ['frFmt', 'fmt'], ['frWx', 'wx']]) if (F[k] != null && [...$(id).options].some(o => o.value === String(F[k]))) $(id).value = String(F[k]);
    if (F.ghost != null) $('frGhost').checked = !!F.ghost; drawProf();
    const save = () => { settings.free = { route: $('frRoute').value, dist: $('frDist').value, diff: $('frDiff').value, n: $('frN').value, fmt: $('frFmt').value, wx: $('frWx').value, ghost: $('frGhost').checked }; saveSettings(); };
    for (const id of ['frRoute', 'frDist', 'frDiff', 'frN', 'frFmt', 'frWx', 'frGhost']) $(id).addEventListener('change', save); });
  if ($('btnNewSeason')) $('btnNewSeason').onclick = () => {
    safe(() => { if (league.results.length && !isDemo()) { const stF = Race.standings(league), mi = stF.findIndex(x => x.me); const arc = store.get('seasons', []); arc.push({ season: league.season, rank: mi + 1, of: stF.length, pts: stF[mi].pts, wins: stF[mi].wins, top: stF.slice(0, 3).map(x => x.name), date: new Date().toISOString() }); store.set('seasons', arc); store.set('seasonsDone', store.get('seasonsDone', 0) + 1); } });
    league = { season: league.season + 1, baseline: null, results: [] }; store.set('league', league); renderRaces(); };
  document.querySelectorAll('#t-race button[data-delg]').forEach(b => b.onclick = () => { const k = b.dataset.delg; if (!ghosts[k] || !confirm('Retirer ce record (' + fmtTime(ghosts[k].time) + ') ? Ton fantôme sur ce parcours sera effacé.')) return; delete ghosts[k]; store.set('ghosts', ghosts); renderRaces(); });
  document.querySelectorAll('#t-race tr[data-rdet]').forEach(tr => tr.onclick = () => safe(() => showSessionDetail(tr.dataset.rdet)));
  $('btnResetLevel').onclick = () => { if (confirm('Repartir de ton allure course (Réglages) et effacer l\'historique de niveau ?')) { store.set('rating', null); store.set('ratingHist', []); renderRaces(); } };
  $('btnResetSeason').onclick = () => { if (confirm('Effacer les résultats de la saison en cours ?')) { league = { season: league.season, baseline: null, results: [] }; store.set('league', league); renderRaces(); } };
}

/* ---------- Temps estimé sur la course objectif (Duchesnay) à partir de ton niveau ---------- */
const predCache = {};
function predictTime(rk, rating) {
  if (!predCache[rk]) { const c = Race.courseFromRoute(Program.ROUTES[rk], rk), r = Race.makeCPU({ id: 'ref', name: 'ref', arch: 'regulier' }, 10, 1); r.a = { ...Race.ARCH.regulier, noise: 0 }; Race.finishAll([r], c, 25, 0); predCache[rk] = r.time; }
  return predCache[rk] * 10 / Math.max(3, rating);
}
const fmtHM = s => { s = Math.round(s / 60); return Math.floor(s / 60) + ' h ' + String(s % 60).padStart(2, '0'); };
// plan de course au km pour le jour J (modèle du peloton, pentes réelles, à ton niveau actuel)
function racePlanHTML(rk, rating) {
  const c = Race.courseFromRoute(Program.ROUTES[rk], rk), r = Race.makeCPU({ id: 'ref', name: 'ref', arch: 'regulier' }, rating, 1); r.a = { ...Race.ARCH.regulier, noise: 0 };
  const cross = []; let t = 0, nextK = 1000;
  while (r.time == null && t < 6 * 3600) { const d0 = r.d; Race.stepCPUs([r], c, 25, t, 1); while (nextK <= Math.min(r.d, c.D) + 1e-6) { cross.push(t + (nextK - d0) / Math.max(0.1, r.d - d0)); nextK += 1000; } t += 1; }
  if (r.time != null && c.D - (cross.length * 1000) > 50) cross.push(r.time);
  const rows = cross.map((T, k) => { const a = k * 1000, b = Math.min(c.D, a + 1000), up = Math.max(0, Race.elevAt(c, b) - Race.elevAt(c, a)), down = Math.max(0, Race.elevAt(c, a) - Race.elevAt(c, b)); let dp = 0; for (let x = a; x < b; x += 20) { const g = Race.gradeAt(c, x); if (g > 0) dp += Math.min(20, b - x) * g / 100; } return { k, T, dt: T - (k ? cross[k - 1] : 0), len: b - a, dp }; });
  return `<details style="margin-top:6px"><summary style="font-size:14px">Plan de course au km</summary><table class="stand">${rows.map(x => `<tr><td>${x.len < 990 ? fmt1(x.k + x.len / 1000) : x.k + 1} km</td><td>${Math.floor(x.dt / (x.len / 1000) / 60)}:${String(Math.round(x.dt / (x.len / 1000) % 60)).padStart(2, '0')} /km${x.dp >= 15 ? ` <small>D+ ${Math.round(x.dp)} m</small>` : ''}</td><td>${fmtTime(x.T)}</td></tr>`).join('')}</table><div class="stats" style="font-size:12px">Allure par km et temps de passage cumulé, à effort régulier. Pars un peu en dedans : les côtes coûtent cher.</div></details>`;
}
function goalPredHTML() {
  if (!(typeof PLAN !== 'undefined' && PLAN && PLAN.kind === 'tq')) return '';
  const now = predictTime('duchesnay', getRating()), rh = store.get('ratingHist', []), first = rh.length > 1 ? predictTime('duchesnay', rh[0].v) : null;
  return `<div class="hrow" style="margin-top:10px;border-top:1px solid var(--line)"><div style="font-size:24px">🏁</div><div class="t"><b>Coureur des Bois 18 km : ${fmtHM(now)}</b><span>Temps estimé le jour de la course, à ton niveau actuel (relief réel, ${Program.ROUTES.duchesnay.dplus} m D+)${first && Math.abs(first - now) >= 30 ? ' · ' + (now < first ? '−' : '+') + fmtDur(Math.abs(first - now)) + ' depuis ta première course' : ''}.</span>${safe2(() => racePlanHTML('duchesnay', getRating()))}<div class="row" style="margin-top:8px"><button id="btnRehearse" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>🏁 Répétition sur le vrai parcours</button></div></div></div>`;
}

/* ---------- Fin de saison : podium, prix et palmarès ---------- */
function awardsHTML(st) {
  const evs = seasonEvents(), res = league.results.filter(r => evs.some(e => e.id === r.eventId));
  if (!res.length) return '';
  const med = ['🥇', '🥈', '🥉'], nm = x => x.me ? '<b style="color:#ffb27a">Toi</b>' : esc(x.name);
  const pod = st.slice(0, 3).map((x, k) => `<div style="flex:1;text-align:center;padding:8px 4px;border-radius:12px;background:#ffffff0d${x.me ? ';outline:2px solid #ff8a3d' : ''}"><div style="font-size:28px">${med[k]}</div><div style="font-size:14px">${nm(x)}</div><div class="stats">${x.pts} pts · ${x.wins} victoire${x.wins > 1 ? 's' : ''}</div></div>`).join('');
  const prizes = [];
  // roi des sommets : vainqueur de l'épreuve la plus exigeante en D+
  const hardest = res.map(r => ({ r, dp: (Program.ROUTES[(evs.find(e => e.id === r.eventId) || {}).route] || {}).dplus || 0 })).sort((a, b) => b.dp - a.dp)[0];
  if (hardest) { const w = hardest.r.rows.find(x => x.rank === 1); if (w) prizes.push(['🏔', 'Roi des sommets', (w.id === 'me' ? '<b style="color:#ffb27a">Toi</b>' : esc(w.name)) + ' · ' + esc((evs.find(e => e.id === hardest.r.eventId) || {}).title || '')]); }
  // régularité : meilleur rang moyen parmi ceux qui ont fini toutes les épreuves
  const avg = {}; for (const r of res) for (const x of r.rows) { const a = avg[x.id] = avg[x.id] || { id: x.id, name: x.name, s: 0, n: 0 }; if (x.rank) { a.s += x.rank; a.n++; } }
  const reg = Object.values(avg).filter(a => a.n === res.length).sort((a, b) => a.s / a.n - b.s / b.n);
  const regNoTop = reg.find(a => a.id !== (st[0] && st[0].id)) || reg[0];
  if (regNoTop) prizes.push(['🎯', 'Prix de la régularité', (regNoTop.id === 'me' ? '<b style="color:#ffb27a">Toi</b>' : esc(regNoTop.name)) + ' · rang moyen ' + fmt1(regNoTop.s / regNoTop.n).replace('.', ',')]);
  // ta meilleure course
  const mine = res.map(r => ({ r, me: r.rows.find(x => x.id === 'me') })).filter(x => x.me && x.me.rank).sort((a, b) => a.me.rank - b.me.rank)[0];
  if (mine) prizes.push(['⭐', 'Ta meilleure course', ord(mine.me.rank) + ' · ' + esc((evs.find(e => e.id === mine.r.eventId) || {}).title || '')]);
  const meA = avg.me; if (meA && meA.n) prizes.push(['📈', 'Ton rang moyen', fmt1(meA.s / meA.n).replace('.', ',') + ' sur ' + res.length + ' épreuve' + (res.length > 1 ? 's' : '')]);
  return `<h2 style="margin-top:14px">Remise des prix</h2><div style="display:flex;gap:8px;margin:8px 0">${pod}</div>
    <div>${prizes.map(([ic, t, v]) => `<div class="hrow"><div style="font-size:22px;width:30px;text-align:center">${ic}</div><div class="t"><b>${t}</b><span>${v}</span></div></div>`).join('')}</div>
    <div class="stats">Une nouvelle saison archive ce classement dans ton palmarès.</div>`;
}
function palmaresHTML() {
  const arc = store.get('seasons', []); if (!arc.length) return '';
  return `<h2 style="margin-top:16px">Palmarès</h2><table class="stand">${arc.slice().reverse().map(a => `<tr><td>Saison ${a.season}</td><td>${a.rank <= 3 ? ['🥇', '🥈', '🥉'][a.rank - 1] + ' ' : ''}${ord(a.rank)} / ${a.of} · ${a.pts} pts</td></tr>`).join('')}</table>`;
}
function levelCard() {
  const me = getRating(), lad = Race.ladder(me), pos = lad.findIndex(x => x.me), above = lad[pos - 1], below = lad[pos + 1];
  const hist = store.get('ratingHist', []);
  const pct = v => Math.max(0, Math.min(100, (v - 6.5) / (16.5 - 6.5) * 100));
  const spark = hist.length > 1 ? (() => { const vs = hist.map(h => h.v), lo = Math.min(...vs) - 0.2, hi = Math.max(...vs) + 0.2; const pts = vs.map((v, k) => (k / (vs.length - 1) * 300).toFixed(1) + ',' + (38 - (v - lo) / (hi - lo) * 34).toFixed(1)).join(' '); return `<svg viewBox="0 0 300 40" style="width:100%;height:40px;margin-top:8px"><polyline points="${pts}" fill="none" stroke="#ff8a3d" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg><div class="stats">Évolution de ton niveau sur ${hist.length} courses</div>`; })() : '';
  return `<div style="display:flex;align-items:baseline;gap:8px"><div style="font-size:30px;font-weight:800">${fmt1(toDisp(me))}</div><div class="stats">${uS()} équivalent à plat · ${pos + 1}e sur ${lad.length} du peloton</div></div>
    <div style="position:relative;height:34px;margin:12px 0 4px">
      <div style="position:absolute;left:0;right:0;top:14px;height:6px;border-radius:6px;background:linear-gradient(90deg,#3a4048,#5ea883,#f2c14e,#e66e60)"></div>
      ${lad.filter(x => !x.me).map(x => `<i title="${esc(x.name)}" style="position:absolute;top:11px;left:calc(${pct(x.v0)}% - 2px);width:4px;height:12px;border-radius:2px;background:rgba(255,255,255,.55)"></i>`).join('')}
      <i style="position:absolute;top:4px;left:calc(${pct(me)}% - 7px);width:14px;height:26px;border-radius:7px;background:#ff8a3d;border:2px solid #fff"></i>
    </div>
    <div class="stats" style="display:flex;justify-content:space-between"><span>${fmt1(toDisp(7))}</span><span>${fmt1(toDisp(16))} ${uS()}</span></div>
    ${above ? `<p style="margin:12px 0 4px">Prochain coureur à rattraper : <b>${esc(above.name)}</b> <small style="color:var(--mut)">${esc(above.arch)}</small>, ${fmt1(toDisp(above.v0))} ${uS()} (encore ${fmt1(toDisp(above.v0 - me))} ${uS()}).</p>` : '<p style="margin:12px 0 4px"><b>Tu es au sommet du peloton !</b></p>'}
    ${below ? `<div class="stats">Juste derrière toi : ${esc(below.name)}, ${fmt1(toDisp(below.v0))} ${uS()}.</div>` : ''}
    ${spark}${safe2(goalPredHTML)}
    <div class="stats" style="margin-top:8px">Ton niveau se met à jour après chaque course. Les ${lad.length - 1} coureurs du peloton gardent leur vitesse : chaque progrès te fait monter dans l'échelle.</div>
    ${safe2(rivalsCard)}${safe2(komCard)}${safe2(recordsCard)}
    ${raceHist.length ? `<table class="stand" style="margin-top:10px">${raceHist.slice(0, 8).map(h => `<tr${safe2(() => { const t = Date.parse(h.date), hh = store.get('history', []).find(x => Math.abs(Date.parse(x.date) - t) < 15000), tk = hh && store.get('tracks', {})[hh.date]; return tk ? ` data-rdet="${esc(hh.date)}" style="cursor:pointer"` : ''; })}><td>${new Date(h.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })}</td><td>${esc(h.title)}</td><td>${h.rank ? ord(h.rank) + '/' + h.of : ''} · ${fmtTime(h.time)}</td></tr>`).join('')}</table><div class="stats" style="font-size:12px">Touche une course récente pour revoir sa vitesse, son relief et ses temps de passage.</div>` : ''}
    <div class="row" style="margin-top:10px"><button id="btnResetSeason">Recommencer la saison</button><button id="btnResetLevel">Réinitialiser mon niveau</button></div>`;
}

function renderAutoCard() {
  const el = $('apCard'); if (!el) return;
  const rows = AP_BUCKETS.map(([lbl, lo, hi], b) => { const g = b === 0 ? -5 : Math.min(lo + 1, 11); return `<tr><td>${lbl}</td><td>${fmt1(toDisp(apSpeed('race', g)))}</td><td>${fmt1(toDisp(apSpeed('easy', g)))}</td><td>${AP.race.m[b] !== 1 || AP.easy.m[b] !== 1 ? '✓' : ''}</td></tr>`; }).join('');
  el.innerHTML = `<label style="display:flex;gap:10px;align-items:center;font-size:15px"><input type="checkbox" id="apOn" style="width:auto" ${AP.on ? 'checked' : ''}> Pilote automatique de la vitesse en course</label>
    <p class="stats" style="margin:8px 0">La vitesse suit la pente à partir de tes allures. Quand tu la corriges (boutons − / + ou console) et que tu la gardes 6 secondes, le pilote retient ta préférence pour ce type de pente. ${AP.n} correction${AP.n > 1 ? 's' : ''} apprise${AP.n > 1 ? 's' : ''} jusqu'ici.</p>
    <table class="stand"><tr><td style="color:var(--mut)">Pente</td><td style="color:var(--mut)">Course</td><td style="color:var(--mut)">Groupe facile</td><td style="color:var(--mut)">Appris</td></tr>${rows}</table>
    <div class="stats">Vitesses en ${uS()} pour une course de 10 km. Le tapis est à plat dans les descentes.</div>
    <p class="stats" style="margin:8px 0">Ta forme : <b>${fmt1(toDisp(v10()))} ${uS()}</b> à plat sur 10 km (${realRaces() ? 'mesurée sur tes courses' : 'd\'après ton allure de course réglée'}). Le pilote part plus vite sur 3 km (${fmt1(toDisp(vForDist(3000)))}) et plus prudemment sur un demi (${fmt1(toDisp(vForDist(21100)))}). En course, il ralentit un peu avant les côtes, garde une petite réserve, vise ton objectif (choisi avant le départ) et accélère dans les 600 derniers mètres si ton pouls le permet.</p>
    <div class="row" style="margin-top:10px"><button id="apReset">Oublier ce que le pilote a appris</button></div>`;
  $('apOn').onchange = e => { AP.on = e.target.checked; apSave(); };
  $('apReset').onclick = () => { if (confirm('Effacer les préférences apprises par le pilote automatique ?')) { const on = AP.on; AP = apDefault(); AP.on = on; apSave(); renderAutoCard(); } };
}

/* ---------- Boutons de l'arène ---------- */
$('aMinus').onclick = () => raceSpeed(-settings.stepKmh); $('aPlus').onclick = () => raceSpeed(settings.stepKmh);
$('aPause').onclick = racePause;
$('aWarmSkip').onclick = endWarm;
// plein écran (iPad et ordinateur ; l'iPhone ne le permet pas pour une page web)
(() => { const de = document.documentElement, req = de.requestFullscreen || de.webkitRequestFullscreen, exit = document.exitFullscreen || document.webkitExitFullscreen;
  if (!req) { $('aFull').classList.add('hide'); return; }
  $('aFull').onclick = () => { const on = document.fullscreenElement || document.webkitFullscreenElement; try { on ? exit.call(document) : req.call($('arena')); } catch (e) { toast('Plein écran non disponible ici.'); } }; })();
$('aHR').onclick = () => { connectHR(); };
$('aAuto').onclick = () => { AP.on = !AP.on; apSave(); if (race.active) { race.manual = null; race.lastSentS = -1; } raceHUD(); }; $('aQuit').onclick = raceQuit;
$('aWMinus').onclick = () => nudge(-settings.stepKmh, 0); $('aWPlus').onclick = () => nudge(settings.stepKmh, 0);
$('aWPause').onclick = () => $('btnPause').click(); $('aWSkip').onclick = () => $('btnSkip').click();
$('aWStop').onclick = () => { if (run.w && !confirm('Arrêter la séance ?')) return; $('btnStop').click(); endWorkout3D(false); };


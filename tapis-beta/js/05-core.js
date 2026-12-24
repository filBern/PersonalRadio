/* PeakRun · Utilitaires, profils, réglages, onglets, programme, séances, voix, historique, sauvegarde */
/* ---------------- Utilitaires ---------------- */
const $ = id => document.getElementById(id);
const hex = a => Array.from(a).map(x => x.toString(16).padStart(2, '0')).join(' ');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MI = 1.609344;
/* ---------- Profils : chaque coureur a son propre espace de sauvegarde ---------- */
const makeStore = pfx => ({
  get(k, d) { try { const v = localStorage.getItem(pfx + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(pfx + k); else localStorage.setItem(pfx + k, JSON.stringify(v)); } catch (e) {} }
});
const gstore = makeStore('tapis.g.');
const pfxOf = id => id === 'main' ? 'tapis.' : 'tapis.p.' + id + '.';
let profiles = gstore.get('profiles', null) || [{ id: 'main', name: 'Profil 1' }];
{ const m = profiles.find(p => p.id === 'main'); if (m && m.name === '\u0046elix') { m.name = 'Profil 1'; gstore.set('profiles', profiles); } }
let PID = gstore.get('active', 'main'); if (!profiles.some(p => p.id === PID)) PID = 'main';
const store = makeStore(pfxOf(PID));
const PROFILE = profiles.find(p => p.id === PID);
const logLines = [];
function log(s) { const t = new Date().toTimeString().slice(0, 8); logLines.push(t + ' ' + s); if (logLines.length > 600) logLines.shift(); const el = $('log'); el.textContent = logLines.slice(-200).join('\n'); el.scrollTop = el.scrollHeight; }
let toastT;
function toast(msg, ms = 3500) { const t = $('toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hide'), ms); }
function setStatus(txt, cls) {
  $('statusTx').textContent = txt; $('status').className = 'pill ' + (cls || ''); safe(renderSetup);
  // en 3D la pastille d'état est cachée : bandeau bien visible si la connexion saute
  const b = $('aConn'); if (!b) return;
  b.classList.toggle('hide', !(cls === 'err' || (cls === 'busy' && txt.startsWith('Reconnexion'))));
  b.innerHTML = cls === 'busy' ? '🔌 Connexion au tapis perdue : reconnexion…<small>Le bouton STOP du tapis fonctionne toujours.</small>' : '🔌 Tapis déconnecté<small>Si la courroie roule, utilise le bouton STOP du tapis.</small>';
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------------- Réglages ---------------- */
const DEF_P = { facile: 8.5, hike: 5.5, race: 9, tempo: 10.5, inter: 12, sprint: 13.5 };
const settings = Object.assign({ unit: 'kmh', maxKmh: 16, stepKmh: 0.5, voice: false, water: true }, store.get('settings', {}));
settings.p = Object.assign({}, DEF_P, settings.p || {});
const isMph = () => settings.unit === 'mph';
const toDisp = kmh => isMph() ? kmh / MI : kmh;
const fromDisp = v => isMph() ? v * MI : v;
const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1);
const uS = () => isMph() ? 'mi/h' : 'km/h', uD = () => isMph() ? 'mi' : 'km';
function fmtTime(s) { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
function fmtDur(s) { const m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'; }
function parseDur(t) { t = String(t).trim(); if (!t) return 0; if (t.includes(':')) { const [m, s] = t.split(':'); return (+m || 0) * 60 + (+s || 0); } return Math.round(parseFloat(t.replace(',', '.')) * 60) || 0; }
const num = v => parseFloat(String(v).replace(',', '.'));
function saveSettings() { store.set('settings', settings); }
function machineMaxI() { return ctl.lim ? Math.min(ctl.lim.maxI, 15) : 10; }
let PLAN = null, todayWK = { w: 1, k: 0 };
const NO_PLAN = (() => { // aucun plan : que du repos, le temps de créer un plan (Claude ou questionnaire)
  const t = new Date(), u = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()), start = u - ((new Date(u).getUTCDay() + 6) % 7) * 86400000;
  const dateOf = (w, k) => new Date(start + ((w - 1) * 7 + k) * 86400000);
  return { kind: 'none', title: 'Aucun plan', WEEKS: 52, dateOf, phaseOf: () => ({ name: 'Sans plan' }), weekInfo: () => ({ vol: 0 }),
    session: (w, k) => ({ w, k, date: dateOf(w, k), id: 'np-' + w + '-' + k, type: 'repos', title: 'Libre', detail: '', segs: null }),
    weekOfDate: d => { const n = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000); return { w: Math.floor(n / 7) + 1, k: ((n % 7) + 7) % 7 }; } };
})();
function rebuildProgram() {
  Program.setup(settings.p, machineMaxI(), Math.min(settings.maxKmh, ctl.lim ? ctl.lim.maxS : 16));
  const q = store.get('quest', null);
  const ai = store.get('aiPlan', null);
  PLAN = ai && typeof aiMakePlan === 'function' ? aiMakePlan(ai) : q && q.goal && !q.keepTQ ? Coach.makePlan(q, Program) : NO_PLAN;
  todayWK = PLAN.weekOfDate(new Date());
  safe(applyMoves);
}
/* ---------- Déplacer une séance : on échange deux jours du plan (la séance garde son identité) ---------- */
const planSig = () => (PLAN && PLAN.title || '') + ':' + (PLAN && PLAN.WEEKS);
function getMoves() { const m = store.get('moves', null); return m && m.sig === planSig() && Array.isArray(m.pairs) ? m.pairs : []; }
function setMoves(pairs) { store.set('moves', { sig: planSig(), pairs }); rebuildProgram(); }
function applyMoves() {
  const pairs = getMoves(); if (!pairs.length || !PLAN || PLAN.__moved) return;
  const base = PLAN, P = Object.create(base), map = {};
  for (const [a, b] of pairs) { map[a] = b; map[b] = a; }
  P.session = (w, k) => { const a = (w - 1) * 7 + k, src = map[a]; if (src == null) return base.session(w, k); const s = base.session(Math.floor(src / 7) + 1, src % 7); return { ...s, movedFrom: src }; };
  if (base.weekInfo) P.weekInfo = w => { const wi = base.weekInfo(w); if (!wi) return wi; let dk = 0; for (let k = 0; k < 7; k++) { const a = (w - 1) * 7 + k; if (map[a] == null) continue; const n = P.session(w, k), o = base.session(w, k); dk += ((n && n.segs && n.km) || 0) - ((o && o.segs && o.km) || 0); } return dk ? { ...wi, vol: Math.max(0, Math.round(wi.vol + dk)) } : wi; };
  P.__moved = true; PLAN = P;
}
const slotAbs = (w, k) => (w - 1) * 7 + k;
function moveTargets(w, k) { // aujourd'hui jusqu'à la fin de la semaine prochaine
  const pairs = getMoves(), used = new Set(pairs.flat()), t0 = slotAbs(todayWK.w, todayWK.k), from = slotAbs(w, k), out = [];
  if (from < t0 || used.has(from)) return out;
  for (let a = t0; a <= slotAbs(todayWK.w + 1, 6) && a < PLAN.WEEKS * 7; a++) { if (a === from || used.has(a)) continue; const x = PLAN.session(Math.floor(a / 7) + 1, a % 7); if (x && done[x.id]) continue; out.push({ a, x }); }
  return out;
}
let moveOpen = null;
function applyUnits() {
  document.querySelectorAll('.unitS').forEach(e => e.textContent = uS());
  document.querySelectorAll('.unitD').forEach(e => e.textContent = uD());
  $('sVoice').checked = !!settings.voice; $('sWater').checked = !!settings.water; $('sCue').value = settings.cueMode || 'sons';
  $('sLoop').checked = settings.loop3d !== false; if ($('sLoopRev')) $('sLoopRev').checked = settings.loopRev !== false; $('sUnit').value = settings.unit; $('sMax').value = fmt1(toDisp(settings.maxKmh)); $('sStep').value = fmt1(toDisp(settings.stepKmh));
  document.querySelectorAll('[data-p]').forEach(e => e.value = fmt1(toDisp(settings.p[e.dataset.p])));
  renderAll(); render();
}
$('sUnit').onchange = e => { settings.unit = e.target.value; saveSettings(); applyUnits(); };
$('sFootCal').value = Math.round((settings.footCal || 1) * 100);
$('sFootCal').onchange = e => { const v = num(e.target.value) / 100; settings.footCal = v >= 0.8 && v <= 1.2 ? v : 1; e.target.value = Math.round(settings.footCal * 100); saveSettings(); toast('Vitesse du capteur × ' + Math.round(settings.footCal * 100) + ' % (si le tapis affiche 10 et le capteur 9,5, mets 105).', 6000); };
$('btnCompat3').onclick = () => showTmCompat();
$('sMax').onchange = e => { const v = fromDisp(num(e.target.value)); if (v > 0) settings.maxKmh = v; saveSettings(); rebuildProgram(); applyUnits(); };
$('sStep').onchange = e => { const v = fromDisp(num(e.target.value)); if (v > 0 && v <= 3) settings.stepKmh = v; else toast('Pas invalide : entre 0,1 et ' + fmt1(toDisp(3)) + ' ' + uS() + '.'); saveSettings(); applyUnits(); };
document.querySelectorAll('[data-p]').forEach(inp => inp.onchange = () => { const v = fromDisp(num(inp.value)); if (!(v >= 2 && v <= 22)) { applyUnits(); return toast('Allure invalide : entre ' + fmt1(toDisp(2)) + ' et ' + fmt1(toDisp(22)) + ' ' + uS() + '.'); } settings.p[inp.dataset.p] = v; saveSettings(); rebuildProgram(); applyUnits(); toast('Programme recalculé avec tes allures.'); });

/* ---------------- Onglets ---------------- */
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => goTab(b.dataset.t === 'prog' ? trainSub : b.dataset.t));
document.querySelectorAll('#trainNav button').forEach(b => b.onclick = () => goTab(b.dataset.sub));

/* ---------------- Profil (inclinaison dans le temps, couleur = vitesse) ---------------- */
function profileHTML(segs, activeIdx = -1, h = 44) {
  if (!Array.isArray(segs) || !segs.length) return '';
  const total = segs.reduce((a, s) => a + Math.max(0, +s.d || 0), 0);
  if (!total) return '';
  const num = n => Number(n).toLocaleString('fr-CA', { maximumFractionDigits: 1 });
  const tick = s => s >= 60 && s % 60 === 0 ? num(s / 60) + ' min' : fmtTime(s);
  let elapsed = 0;
  const parts = segs.map((s, i) => {
    const start = elapsed; elapsed += Math.max(0, +s.d || 0);
    return { start, end: elapsed, incline: +s.i || 0, speed: toDisp(+s.s || 0), i, name: s.n || '' };
  });
  function plot(key, label, unit, color, fill) {
    const vals = parts.map(p => p[key]);
    const lo = Math.min(0, Math.floor(Math.min(...vals)));
    const hi = Math.max(lo + 1, Math.ceil(Math.max(...vals)));
    const y = v => +(56 - (v - lo) / (hi - lo) * 52).toFixed(2);
    const x = t => +(t / total * 600).toFixed(2);
    let line = '', marks = '', highlight = '';
    parts.forEach((p, i) => {
      const a = x(p.start), b = x(p.end), yy = y(p[key]);
      line += (i ? ' L' : 'M') + a + ' ' + yy + ' L' + b + ' ' + yy;
      if (i) marks += '<path d="M' + a + ' 4 V56" stroke="#a7bdc7" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>';
      if (i === activeIdx) highlight = '<rect x="' + a + '" y="2" width="' + (b - a) + '" height="56" fill="#126c76" opacity=".13"/>';
    });
    const area = line + ' L600 56 L0 56 Z';
    const range = Math.min(...vals) === Math.max(...vals) ? num(vals[0]) : num(Math.min(...vals)) + '–' + num(Math.max(...vals));
    return '<div class="prPlotRow"><div class="prPlotHeading"><b>' + label + '</b><span>' + range + ' ' + unit + '</span></div>' +
      '<div class="prPlotGrid"><div class="prPlotScale"><span>' + num(hi) + '</span><span>' + num(lo) + '</span></div>' +
      '<svg viewBox="0 0 600 60" preserveAspectRatio="none" role="img" aria-label="' + label + ' : ' + range + ' ' + unit + '">' +
      '<path d="M0 4 H600 M0 30 H600 M0 56 H600" stroke="#c4d4dc" vector-effect="non-scaling-stroke"/>' +
      '<path d="' + area + '" fill="' + fill + '"/>' + highlight + marks +
      '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
      '</svg></div></div>';
  }
  const detail = activeIdx < 0 ? '<details class="prPlotDetails"><summary>Détail des segments</summary><div class="prSegmentList">' +
    parts.map(p => '<div><b>' + (p.i + 1) + '. ' + esc(p.name || 'Segment') + '</b><span>' + fmtTime(p.start) + '–' + fmtTime(p.end) +
      ' · ' + num(p.speed) + ' ' + uS() + ' · ' + num(p.incline) + ' %</span></div>').join('') + '</div></details>' : '';
  return '<div class="prProfile"><div class="prProfileHead"><b>Profil de séance</b><span>' +
    (activeIdx >= 0 ? 'Segment ' + (activeIdx + 1) + ' sur ' + parts.length : parts.length + ' segments') + '</span></div>' +
    plot('incline', 'Inclinaison', '%', '#9a571c', '#f6dfc3') +
    plot('speed', 'Vitesse', uS(), '#126c76', '#cce7e8') +
    '<div class="prTimeAxis"><span>' + tick(0) + '</span><span>' + tick(total / 2) + '</span><span>' + tick(total) + '</span></div>' +
    '<div class="prAxisCaption">Temps écoulé</div>' + detail + '</div>';
}

const segKm = segs => segs.reduce((a, s) => a + s.s * s.d / 3600, 0);
const segDplus = segs => segs.reduce((a, s) => a + s.s * s.d / 3600 * 10 * s.i, 0);

/* ---------------- Onglet Programme ---------------- */
const done = store.get('done', {});
let viewW = null;
const openSeg = {};
$('wkPrev').onclick = () => { if (viewW > 1) { viewW--; renderProgram(); } };
$('wkNext').onclick = () => { if (viewW < PLAN.WEEKS) { viewW++; renderProgram(); } };
// pourquoi cette séance ? (une phrase, pour comprendre le plan)
const WHY = { longue: 'Bâtit l\'endurance et habitue les jambes à la durée de la course. Garde une allure où tu peux parler.', dplus: 'Renforce les jambes en montée : c\'est là que se gagne un trail. Marche vite dans les pentes raides, sans honte.', interval: 'Monte ta vitesse et ton cardio (VO2max). Les récupérations comptent autant que les efforts.', facile: 'Récupère tout en ajoutant du volume. Si c\'est trop facile, c\'est parfait.', course: 'Le jour J ou une répétition : pars prudemment, finis fort.' };
const TAGS = { longue: 'Sortie longue', dplus: 'D+', interval: 'Intervalles', facile: 'Facile', muscu: 'Muscu', velo: 'Vélo', repos: 'Repos', course: 'Course' };
// vue d'ensemble : volume de chaque semaine du plan, phases en couleur ; toucher une barre ouvre la semaine
function renderPlanBars() {
  const el = $('planBars'); if (!el || !PLAN || !PLAN.weekInfo) return;
  const N = PLAN.WEEKS, vols = [], phs = [], comp = [];
  for (let w = 1; w <= N; w++) { const wi = PLAN.weekInfo(w); vols.push(wi ? wi.vol : 0); phs.push(PLAN.phaseOf(w).name);
    let nT = 0, nD = 0; if (w <= todayWK.w) for (let k = 0; k < 7; k++) { const x = PLAN.session(w, k); if (x && x.segs) { nT++; if (done[x.id]) nD++; } } comp.push(nT ? nD / nT : null); }
  const names = [...new Set(phs)], COL = ['#78aaa4', '#4ea1ff', '#ff8a3d', '#e66e60', '#3ddc84', '#b07cc6'], mx = Math.max(1, ...vols);
  el.innerHTML = `<div class="pbars" role="group" aria-label="Volume par semaine">${vols.map((v, i) => { const w = i + 1, c = COL[names.indexOf(phs[i]) % COL.length];
      return `<button data-w="${w}" class="${w === viewW ? 'v' : ''}${w === todayWK.w ? ' now' : ''}" aria-label="Semaine ${w} : ${v} km" style="--h:${Math.max(6, Math.round(v / mx * 100))}%;--c:${c};opacity:${w < todayWK.w ? 0.55 : 1}"><i></i>${comp[i] === 1 ? '<em>✓</em>' : ''}</button>`; }).join('')}</div>
    <div class="stats" style="font-size:11px;display:flex;flex-wrap:wrap;gap:2px 10px;margin:2px 2px 8px">${names.map((n, k) => `<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${COL[k % COL.length]};margin-right:4px"></i>${esc(n)}</span>`).join('')}</div>`;
  el.querySelectorAll('button[data-w]').forEach(b => b.onclick = () => { viewW = +b.dataset.w; renderProgram(); });
}
function renderProgram() {
  if (!PLAN) rebuildProgram();
  if (viewW == null || viewW > PLAN.WEEKS) viewW = Math.min(PLAN.WEEKS, Math.max(1, todayWK.w));
  const q = store.get('quest', null);
  const jx = safe2(() => { const g = q && q.goalDate ? new Date(q.goalDate + 'T12:00') : PLAN.dateOf(PLAN.WEEKS, 6), t = new Date(); t.setHours(12, 0, 0, 0);
    const n = Math.round((Date.UTC(g.getUTCFullYear(), g.getUTCMonth(), g.getUTCDate()) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
    return n > 0 ? `<em class="jx" title="Jours avant l'objectif">J-${n}</em>` : n === 0 ? '<em class="jx">C\'est le jour J !</em>' : ''; });
  const streakW = safe2(() => { let n = 0; for (let w = todayWK.w - 1; w >= 1; w--) { let nT = 0, nD = 0; for (let k = 0; k < 7; k++) { const x = PLAN.session(w, k); if (x && x.segs) { nT++; if (done[x.id]) nD++; } } if (!nT) continue; if (nD < nT) break; n++; } return n >= 2 ? ` · 🔥 ${n} semaines complètes d'affilée` : ''; });
  $('planHead').innerHTML = `<div><b>${esc(PLAN.title)} ${jx}</b><span>${esc(PROFILE.name)}${q && q.goalDate ? ' · objectif le ' + new Date(q.goalDate + 'T12:00').toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' }) : ''} · ${todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS ? 'semaine ' + todayWK.w + ' sur ' + PLAN.WEEKS : PLAN.WEEKS + ' semaines'}${streakW}</span></div><button id="btnEditQ">Modifier</button>`;
  $('btnEditQ').onclick = () => openQuest(PID);
  safe(renderPlanBars);
  const ph = PLAN.phaseOf(viewW), d0 = PLAN.dateOf(viewW, 0), d6 = PLAN.dateOf(viewW, 6), wd = PLAN.weekInfo(viewW);
  const fd = d => d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  $('wkTitle').textContent = 'Semaine ' + viewW + (viewW === todayWK.w ? ' · en cours' : '');
  $('wkSub').textContent = ph.name + ' · ' + fd(d0) + ' au ' + fd(d6) + (wd ? ' · ' + wd.vol + ' km prévus' + (wd.deload ? ' · allégée' : '') : '');
  { let nT = 0, nD = 0; for (let k = 0; k < 7; k++) { const x = PLAN.session(viewW, k); if (x.segs) { nT++; if (done[x.id]) nD++; } } if (nT) $('wkSub').textContent += ' · ' + nD + '/' + nT + ' faites' + (nD === nT ? ' ✓' : ''); }
  const box = $('days'); box.innerHTML = ''; const skipped = store.get('skipped', {}), following = Object.keys(done).length > 0;
  { const mh = safe2(missedHTML); if (mh) { const mb = document.createElement('div'); mb.style.marginBottom = '10px'; mb.innerHTML = mh; box.append(mb); safe(bindMissed); } }
  for (let k = 0; k < 7; k++) {
    const s = PLAN.session(viewW, k), date = PLAN.dateOf(viewW, k);
    const isToday = viewW === todayWK.w && k === todayWK.k, isDone = !!done[s.id];
    const el = document.createElement('div'); el.className = 'day' + (isToday ? ' today' : '');
    const dn = date.toLocaleDateString('fr-CA', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
    let h = `<div class="dh"><span class="dn">${esc(dn)}</span><span class="tt">${esc(s.title)}</span><span class="tag ${isDone ? 'done' : s.type}">${isDone ? 'Fait ✓' : esc(TAGS[s.type] || s.type)}</span>${!isDone && s.segs && following && (viewW < todayWK.w || (viewW === todayWK.w && k < todayWK.k)) ? `<span class="tag" style="background:#ffffff12;color:var(--mut)">${skipped[s.id] ? 'Mise de côté' : 'Manquée'}</span>` : ''}${s.movedFrom != null ? `<span class="tag" style="background:#4ea1ff22;color:#8fc1ff">↔ ${esc(PLAN.dateOf(Math.floor(s.movedFrom / 7) + 1, s.movedFrom % 7).toLocaleDateString('fr-CA', { weekday: 'short', timeZone: 'UTC' }))}</span>` : ''}</div>`;
    if (s.detail) h += `<div class="dd">${esc(s.detail)}</div>`;
    h += safe2(() => musDayHTML(s, viewW, date)) || '';
    if (s.segs) {
      h += `<div class="sess"><div class="stats"><b>${fmtDur(s.sec)}</b> · ≈ ${fmt1(toDisp(s.km))} ${uD()} · D+ ≈ <b>${Math.round(s.dplus / 10) * 10} m</b> · max ${Math.max(...s.segs.map(x => x.i))} %</div>`;
      if (s.route) h += `<div class="route">⛰ ${esc(s.route.name)}${s.loops > 1 ? ' × ' + s.loops : ''} · ${esc(s.route.place)} (tracé réel : ${s.route.km} km, ${s.route.dplus} m D+, source ${esc(s.route.src)})${s.gf && s.gf < 0.99 ? ` · pentes à ${Math.round(s.gf * 100)} %` : ''}</div>`;
      if (s.note) h += `<div class="note">${esc(s.note)}</div>`;
      if (WHY[s.type] && (isToday || openSeg[s.id])) h += `<div class="stats" style="font-size:12px;margin-top:4px">💡 ${esc(WHY[s.type])}</div>`;
      h += `<div class="prof">${profileHTML(s.segs)}</div>`;
      h += `<div class="sbtn"><button data-a="see">${openSeg[s.id] ? 'Masquer' : 'Détails'}</button><button data-a="done">${isDone ? 'Pas fait' : 'Marquer fait'}</button><button class="primary" data-a="go" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>Démarrer</button></div><div class="sbtn"><button data-a="go3d" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>▶ En 3D</button>${s.route && s.type === 'longue' ? `<button data-a="race" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>🏁 En course de groupe</button>` : ''}${!isDone && s.movedFrom != null ? '<button data-a="unmove">↩ Remettre à son jour</button>' : !isDone && slotAbs(viewW, k) >= slotAbs(todayWK.w, todayWK.k) ? `<button data-a="move">${moveOpen === s.id ? 'Annuler' : '↔ Déplacer'}</button>` : ''}</div>`;
      if (moveOpen === s.id) { const tg = moveTargets(viewW, k); h += `<div class="movebox"><div class="stats">Échanger avec quel jour ? (le contenu de ce jour prendra la place)</div><div class="chips">${tg.map(({ a, x }) => `<button class="chip" data-to="${a}">${esc(PLAN.dateOf(Math.floor(a / 7) + 1, a % 7).toLocaleDateString('fr-CA', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }))} · ${esc(x.segs ? x.title : (x.title || 'Repos'))}</button>`).join('') || '<span class="stats">Aucun jour libre d\'ici la fin de la semaine prochaine.</span>'}</div></div>`; }
      if (openSeg[s.id]) h += `<div class="seglist">${s.segs.map(x => `<div><span>${fmtTime(x.d)}</span><span>${esc(x.n || '')}</span><span>${fmt1(toDisp(x.s))} ${uS()} · ${x.i} %</span></div>`).join('')}</div>`;
      h += `</div>`;
    }
    el.innerHTML = h;
    el.querySelectorAll('button[data-mgo]').forEach(b => b.onclick = () => musStart(b.dataset.mgo, null, b.dataset.light === '1'));
    el.querySelectorAll('button[data-pila]').forEach(b => b.onclick = () => safe(() => musLogPilates(b.dataset.pila)));
    el.querySelectorAll('button[data-a]').forEach(b => b.onclick = () => {
      if (b.dataset.a === 'see') { openSeg[s.id] = !openSeg[s.id]; renderProgram(); }
      if (b.dataset.a === 'done') { if (done[s.id]) delete done[s.id]; else done[s.id] = new Date().toISOString(); store.set('done', done); renderProgram(); renderToday(); render(); }
      if (b.dataset.a === 'go') startWorkout({ id: s.id, name: s.name, segs: s.segs });
      if (b.dataset.a === 'go3d') startWorkout3D({ id: s.id, name: s.name, segs: s.segs });
      if (b.dataset.a === 'race') startSessionRace(s);
      if (b.dataset.a === 'move') { moveOpen = moveOpen === s.id ? null : s.id; renderProgram(); }
      if (b.dataset.a === 'unmove') { const a = slotAbs(viewW, k); setMoves(getMoves().filter(p => !p.includes(a))); toast('Séance remise à son jour.'); renderAll(); }
    });
    el.querySelectorAll('button[data-to]').forEach(b => b.onclick = () => { const a = slotAbs(viewW, k), to = +b.dataset.to; moveOpen = null; setMoves([...getMoves(), [a, to]]); toast('Séance déplacée au ' + PLAN.dateOf(Math.floor(to / 7) + 1, to % 7).toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', timeZone: 'UTC' }) + '.'); renderAll(); });
    box.append(el);
  }
}

/* ---------------- Séances libres (vitesses en km/h) ---------------- */
function rep(n, segs) { const o = []; for (let i = 0; i < n; i++) o.push(...segs.map(s => ({ ...s }))); return o; }
const PRESETS = [
  { id: 'p-test', name: 'Premier essai (3 min)', segs: [{ d: 60, s: 2.5, i: 0, n: 'Marche lente' }, { d: 60, s: 4, i: 2, n: 'Marche' }, { d: 60, s: 3, i: 0, n: 'Retour au calme' }] },
  { id: 'p-easy', name: 'Endurance facile 30 min', segs: [{ d: 300, s: 5.5, i: 1 }, { d: 1200, s: 8.5, i: 1 }, { d: 300, s: 5.5, i: 0 }] },
  { id: 'p-pyr', name: "Pyramide d'inclinaison 30 min", segs: [{ d: 300, s: 6, i: 0 }, ...[2, 4, 6, 8, 10, 8, 6, 4, 2].map(i => ({ d: 120, s: 6.5, i })), { d: 180, s: 5.5, i: 0 }] }
];
let custom = store.get('workouts', []);
// modèles calculés sur tes allures (Réglages), avec des noms de segment pour les annonces vocales
function pacePresets() {
  const P = settings.p, r1 = v => Math.round(v * 10) / 10, wu = { d: 480, s: r1(P.facile * 0.85), i: 1, n: 'Échauffement' }, cd = { d: 300, s: r1(P.hike * 0.85), i: 0, n: 'Retour au calme' };
  return [
    { id: 'p-free', name: 'Libre : tu contrôles la vitesse', segs: [{ d: 3 * 3600, s: r1(Math.min(5, P.hike)), i: 0, n: 'Libre' }] },
    { id: 'p-cotes', name: 'Côtes 6 × 2 min', segs: [wu, ...rep(6, [{ d: 120, s: r1(P.facile), i: 6, n: 'Côte' }, { d: 120, s: r1(P.hike * 0.85), i: 0, n: 'Récup en marchant' }]), cd] },
    { id: 'p-tempo', name: 'Tempo 3 × 8 min', segs: [{ ...wu, d: 600 }, ...rep(3, [{ d: 480, s: r1(P.tempo), i: 1, n: 'Tempo' }, { d: 120, s: r1(P.facile * 0.8), i: 1, n: 'Récup' }]), cd] },
    { id: 'p-hike', name: 'Marche rapide en côte 40 min', segs: [{ d: 300, s: r1(P.hike * 0.85), i: 2, n: 'Échauffement' }, ...rep(3, [{ d: 480, s: r1(P.hike), i: 8, n: 'Montée' }, { d: 120, s: r1(P.hike * 0.9), i: 3, n: 'Replat' }]), cd] },
    { id: 'p-fart', name: 'Fartlek trail 35 min', segs: [wu, ...rep(4, [{ d: 90, s: r1(P.race), i: 4, n: 'Relance en côte' }, { d: 60, s: r1(P.tempo), i: 0, n: 'Plat rapide' }, { d: 150, s: r1(P.facile * 0.9), i: 1, n: 'Récup' }]), { ...cd, d: 420 }] }
  ];
}
const allWorkouts = () => [...custom, ...PRESETS, ...pacePresets(), ...(typeof trailPresets === 'function' ? safe2(trailPresets) || [] : [])];
function renderList() {
  const el = $('wlist'); el.innerHTML = ''; let grp = null;
  for (const w of allWorkouts()) {
    if ((w.grp || null) !== grp) { grp = w.grp || null; if (grp) { const h = document.createElement('div'); h.className = 'stats'; h.style.cssText = 'font-weight:700;margin:14px 2px 4px'; h.textContent = grp; el.append(h); } }
    const d = document.createElement('div'); d.className = 'w';
    d.innerHTML = `<div class="t"><b></b><span>${fmtDur(w.segs.reduce((a, s) => a + s.d, 0))} · ${fmt1(toDisp(segKm(w.segs)))} ${uD()} · D+ ≈ ${Math.round(segDplus(w.segs))} m</span><div class="prof" style="height:24px">${profileHTML(w.segs)}</div></div>`;
    d.querySelector('b').textContent = w.name; if (w.why) { const y = document.createElement('div'); y.className = 'stats'; y.style.fontSize = '12px'; y.textContent = '💡 ' + w.why; d.querySelector('.t').append(y); }
    const edit = document.createElement('button'); edit.textContent = w.id.startsWith('p-') ? 'Copier' : 'Modifier'; edit.onclick = () => openEditor(w);
    const go = document.createElement('button'); go.className = 'primary'; go.textContent = 'Démarrer'; go.disabled = !ctl.ready || !!run.w; go.onclick = () => startWorkout(w);
    d.append(edit, go); el.append(d);
  }
}
let edW = null;
function openEditor(w) {
  edW = w && !w.id.startsWith('p-') ? JSON.parse(JSON.stringify(w)) : { id: 'u-' + Date.now(), name: w ? w.name + ' (copie)' : 'Mon entraînement', segs: w ? JSON.parse(JSON.stringify(w.segs)) : [{ d: 300, s: 6, i: 1 }] };
  $('edTitle').textContent = custom.some(c => c.id === edW.id) ? 'Modifier' : 'Nouvel entraînement';
  $('edDelete').classList.toggle('hide', !custom.some(c => c.id === edW.id));
  $('edName').value = edW.name; drawRows(); $('editor').classList.remove('hide'); $('editor').scrollIntoView({ behavior: 'smooth' });
}
function drawRows() {
  const tb = $('edRows'); tb.innerHTML = '';
  edW.segs.forEach((s, k) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><input inputmode="numeric" value="${fmtTime(s.d)}"></td><td><input inputmode="decimal" value="${fmt1(toDisp(s.s))}"></td><td><input inputmode="decimal" value="${s.i}"></td><td><button class="ic">✕</button></td>`;
    const [a, b, c] = tr.querySelectorAll('input');
    const tr2 = document.createElement('tr'); tr2.className = 'nmr'; tr2.innerHTML = `<td colspan="4"><input class="nm" placeholder="Nom du segment (optionnel, lu par la voix)" maxlength="40"></td>`;
    const nm = tr2.querySelector('input'); nm.value = s.n || ''; nm.onchange = () => { s.n = nm.value.trim(); if (!s.n) delete s.n; };
    a.onchange = () => { s.d = parseDur(a.value); a.value = fmtTime(s.d); };
    b.onchange = () => { s.s = Math.max(0.5, fromDisp(num(b.value) || 0)); b.value = fmt1(toDisp(s.s)); };
    c.onchange = () => { s.i = Math.min(15, Math.max(0, num(c.value) || 0)); c.value = s.i; };
    tr.querySelector('button').onclick = () => { edW.segs.splice(k, 1); drawRows(); };
    const mx = settings.maxKmh; if (s.s > mx) b.style.borderColor = 'var(--inc)';
    tb.append(tr, tr2);
  });
}
$('btnNew').onclick = () => openEditor(null);
$('edAdd').onclick = () => { const l = edW.segs[edW.segs.length - 1] || { d: 60, s: 6, i: 0 }; edW.segs.push({ ...l }); drawRows(); };
$('edRepeat').onclick = () => { if (edW.segs.length >= 2) { edW.segs.push(...edW.segs.slice(-2).map(s => ({ ...s }))); drawRows(); } };
$('edCancel').onclick = () => $('editor').classList.add('hide');
$('edDelete').onclick = () => { if (!confirm('Supprimer « ' + edW.name + ' » ? C\'est définitif.')) return; custom = custom.filter(c => c.id !== edW.id); store.set('workouts', custom); $('editor').classList.add('hide'); renderList(); };
$('edSave').onclick = () => {
  edW.name = $('edName').value.trim() || 'Mon entraînement'; edW.segs = edW.segs.filter(s => s.d > 0);
  if (!edW.segs.length) return toast('Ajoute au moins un segment.');
  const k = custom.findIndex(c => c.id === edW.id); if (k >= 0) custom[k] = edW; else custom.unshift(edW);
  store.set('workouts', custom); $('editor').classList.add('hide'); renderList(); toast('Entraînement enregistré.');
};
function renderAll() { renderProgram(); renderList(); renderToday(); if (typeof renderRaces === 'function') renderRaces(); }

/* ---------------- Annonces vocales (optionnelles) ---------------- */
// les extras (voix, rappels, sauvegarde de reprise) ne doivent jamais faire planter la boucle du tapis
function safe(f) { try { f(); } catch (e) { try { log('extra : ' + (e && e.message)); } catch (e2) {} } }
/* Sons d'annonce : bips de décompte, « ding » de départ, motifs montants/descendants (plus clairs que la voix de synthèse) */
const Cue = {
  ctx: null,
  unlock() { try { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} },
  tone(f, t0, d, vol = 0.32, type = 'sine') { try { this.unlock(); const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02); } catch (e) {} },
  beep() { this.tone(880, 0, 0.14, 0.3, 'square'); },                       // décompte 3, 2, 1
  ding() { this.tone(1318, 0, 0.9, 0.38); this.tone(2637, 0, 0.5, 0.1); },   // départ d'un segment
  up() { this.tone(660, 0, 0.16); this.tone(880, 0.13, 0.16); this.tone(1175, 0.26, 0.3); },   // ça accélère / ça monte
  down() { this.tone(1175, 0, 0.16); this.tone(880, 0.13, 0.16); this.tone(660, 0.26, 0.3); }, // récup / ça ralentit
  alert() { for (let k = 0; k < 3; k++) this.tone(1046, k * 0.16, 0.1, 0.3, 'triangle'); },      // ravito, attention
  win() { [784, 988, 1175, 1568].forEach((f, k) => this.tone(f, k * 0.11, 0.35, 0.28)); },        // arrivée, record
  info() { this.tone(988, 0, 0.35, 0.25); },
  // devine le son qui correspond à une annonce
  fromText(t) {
    const s = String(t).toLowerCase().trim();
    if (/^[123]\.?$/.test(s)) return this.beep();
    if (/^go\b|^c'est parti|départ|on repart|repartir/.test(s)) return this.ding();
    if (/bravo|record|arrivée|terminé|victoire|badge|gagn|podium|prime/.test(s)) return this.win();
    if (/ravito|boire|gorgée|attention|éliminé|dernier|pouls (est )?haut|trop/.test(s)) return this.alert();
    if (/récup|ralent|repos|marche|descente|plus lent|on relâche/.test(s)) return this.down();
    if (/sprint|accél|plus rapide|côte|monte|effort|répétition|on pousse|pente/.test(s)) return this.up();
    return this.info();
  }
};
const Voice = {
  v: null, last: 0,
  mode() { return settings.cueMode || 'sons'; },               // 'sons' | 'voix' | 'deux'
  ok() { return !!settings.voice; },
  speakOk() { return this.ok() && this.mode() !== 'sons' && 'speechSynthesis' in window; },
  pick() {
    if (this.v || !('speechSynthesis' in window)) return this.v;
    const vs = speechSynthesis.getVoices(), fr = vs.filter(v => /^fr/i.test(v.lang));
    // les voix « améliorées » ou « premium » d'iPadOS sont beaucoup plus naturelles
    this.v = fr.find(v => /^fr[-_]CA/i.test(v.lang) && /premium|enhanced|améliorée/i.test(v.name)) || fr.find(v => /premium|enhanced|améliorée/i.test(v.name)) || fr.find(v => /^fr[-_]CA/i.test(v.lang)) || fr[0] || null;
    return this.v;
  },
  // à appeler pendant un toucher (iOS débloque le son seulement après un geste)
  unlock() { Cue.unlock(); if (!this.speakOk()) return; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {} },
  say(txt, urgent) {
    if (!this.ok() || !txt) return;
    if (this.mode() !== 'voix') Cue.fromText(txt);
    if (!this.speakOk()) return;
    try {
      if (urgent) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(txt); u.lang = 'fr-CA'; const v = this.pick(); if (v) u.voice = v; u.rate = 0.98;
      speechSynthesis.speak(u); this.last = performance.now();
    } catch (e) {}
  }
};
if ('speechSynthesis' in window) try { speechSynthesis.onvoiceschanged = () => { Voice.v = null; Voice.pick(); }; } catch (e) {}
const ORDW = ['', 'premier', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième', 'onzième', 'douzième', 'treizième', 'quatorzième', 'quinzième', 'seizième', 'dix-septième', 'dix-huitième', 'dix-neuvième', 'vingtième', 'vingt et unième', 'vingt-deuxième', 'vingt-troisième', 'vingt-quatrième', 'vingt-cinquième', 'vingt-sixième', 'vingt-septième', 'vingt-huitième', 'vingt-neuvième', 'trentième', 'trente et unième'];
const sayOrd = n => ORDW[n] || n + 'e';
const sayNum = v => String(fmt1(v)).replace('.', ',').replace(/,0$/, '');
const sayS = kmh => sayNum(toDisp(kmh)) + (isMph() ? " milles à l'heure" : ' kilomètres-heure');
function sayDur(sec) { sec = Math.round(sec); const m = Math.floor(sec / 60), x = sec % 60; return (m ? m + (m > 1 ? ' minutes' : ' minute') : '') + (x ? (m ? ' ' : '') + x + ' secondes' : (m ? '' : '0 seconde')); }
function segSpeech(s, first) {
  const sp = clampS(segSpeed(s)), inc = clampI(segInc(s));
  return (first ? 'C\'est parti. ' : '') + (s.n ? s.n + '. ' : '') + sayDur(s.d) + ' à ' + sayS(sp) + (inc > 0 ? ', inclinaison ' + sayNum(inc) + ' pour cent' : ', à plat');
}
// appelée à chaque tic d'une séance (hors course) : compte à rebours, km, hydratation
function workoutCues(dt) {
  if (!run.w || run.paused || dt > 2.5) return;
  const s = curSeg(); if (!s) return;
  const left = s.d - run.segT, n = run.w.segs[run.idx + 1];
  if (n && s.d >= 20 && left <= 3.05 && left > 0) { const c = Math.ceil(left - 0.05); if (c >= 1 && c <= 3 && run.cd !== run.idx * 10 + c) { run.cd = run.idx * 10 + c; Voice.say(String(c), true); if (c === 1 && Voice.ok() && Voice.mode() !== 'voix') setTimeout(() => Cue.ding(), 950); } }
  const u = toDisp(run.dist), k = Math.floor(u);
  if (k > (run.kmSaid || 0)) {
    const lap = run.total - (run.kmT || 0); run.kmSaid = k; run.kmT = run.total;
    if (!(left <= 6 && n)) Voice.say(k + (isMph() ? (k > 1 ? ' milles' : ' mille') : ' kilomètre' + (k > 1 ? 's' : '')) + '. Dernier en ' + sayDur(lap) + '.');
  }
  const tot = run.w.segs.reduce((a, x) => a + x.d, 0);
  if (tot >= 20 * 60) {
    if (!run.halfSaid && run.total >= tot / 2) { run.halfSaid = true; if (left > 8 && run.total < tot / 2 + 30) Voice.say('Mi-parcours. Belle job, continue comme ça.'); }
    if (!run.fiveSaid && tot - run.total <= 300 && tot - run.total > 290) { run.fiveSaid = true; if (left > 8) Voice.say('Encore 5 minutes.'); }
  }
  if (settings.water && tot >= 45 * 60) {
    const m = Math.floor(run.total / 1200);
    if (m > (run.waterSaid || 0) && tot - run.total > 300) { run.waterSaid = m; toast('💧 Pense à boire quelques gorgées.', 6000); Voice.say('Pense à boire quelques gorgées.'); }
  }
}
$('sVoice').onchange = e => { settings.voice = e.target.checked; saveSettings(); if (settings.voice) { Voice.unlock(); Voice.say('Annonces activées.'); if (Voice.mode() !== 'sons' && !('speechSynthesis' in window)) toast("Ce navigateur ne peut pas parler : seuls les sons seront joués."); } };
$('sWater').onchange = e => { settings.water = e.target.checked; saveSettings(); };
$('sCue').onchange = e => { settings.cueMode = e.target.value; saveSettings(); Voice.v = null; Voice.unlock(); cueDemo(); };
function cueDemo() { Cue.unlock(); const st = settings.voice; settings.voice = true; Voice.say('3'); setTimeout(() => Voice.say('2'), 1000); setTimeout(() => Voice.say('1'), 2000); setTimeout(() => { Cue.ding(); if (Voice.mode() !== 'sons') Voice.say('C\'est parti'); }, 3000); setTimeout(() => { Voice.say('Sprint en côte'); settings.voice = st; }, 4300); }
$('btnVoiceTest').onclick = () => { Voice.unlock(); cueDemo(); };

/* ---------------- Historique, séries et fin de séance ---------------- */
const dayKey = d => { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const mondayOf = d => { d = new Date(d); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
function streaks(h) {
  const days = new Set(h.map(x => dayKey(x.date)));
  let dd = 0, c = new Date(); if (!days.has(dayKey(c))) c.setDate(c.getDate() - 1);
  while (days.has(dayKey(c))) { dd++; c.setDate(c.getDate() - 1); }
  const weeks = new Set(h.map(x => dayKey(mondayOf(x.date))));
  let ww = 0, m = mondayOf(new Date()); if (!weeks.has(dayKey(m))) m.setDate(m.getDate() - 7);
  while (weeks.has(dayKey(m))) { ww++; m.setDate(m.getDate() - 7); }
  return { days: dd, weeks: ww };
}
const paceTxt = (sec, km) => { if (!(km > 0.05)) return '–'; const p = sec / toDisp(km); return Math.floor(p / 60) + ':' + String(Math.round(p % 60)).padStart(2, '0') + ' /' + uD(); };
const FEEL = ['Facile', 'Correct', 'Dur', 'Très dur'];
function showEndSheet(w, res, prev) {
  const h = store.get('history', []), st = streaks(h);
  const avg = res.sec > 0 ? res.km / (res.sec / 3600) : 0;
  let cmp = '';
  if (prev && prev.km > 0 && prev.sec > 0) {
    const pv = prev.km / (prev.sec / 3600), dv = avg - pv;
    cmp = `<div class="endNote">La dernière fois (${new Date(prev.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' })}) : ${fmt1(toDisp(prev.km))} ${uD()} en ${fmtTime(prev.sec)}. ${Math.abs(dv) < 0.05 ? 'Même vitesse moyenne.' : dv > 0 ? 'Vitesse moyenne en hausse de ' + fmt1(toDisp(dv)) + ' ' + uS() + ' 💪' : 'Un peu plus relax : ' + fmt1(toDisp(-dv)) + ' ' + uS() + ' de moins en moyenne.'}</div>`;
  }
  const rec = res.recs && res.recs.length ? `<div class="endNote">🏆 Nouveau record : ${res.recs.join(', ')} !</div>` : '';
  $('endBox').innerHTML = `<h3>Bravo ${esc(PROFILE.name)} !</h3><div class="endSub">${esc(w.name)}</div>
    <div class="endBig">${fmt1(toDisp(res.km))} <small style="font-size:20px;color:var(--mut)">${uD()}</small></div>
    <div class="kpis" style="margin-top:12px"><div class="kpi"><b>${fmtTime(res.sec)}</b><span>Durée</span></div><div class="kpi"><b>${paceTxt(res.sec, res.km).replace(' /' + uD(), '')}</b><span>Allure /${uD()}</span></div><div class="kpi"><b>${res.dplus}</b><span>D+ (m)</span></div></div>
    ${rec}${cmp}${safe2(() => wkSplitsHTML(res.pts, res.sec, res.km * 1000))}
    ${res.demo ? '' : `<div class="endNote">Comment tu l'as trouvée ?<div class="sbtn" id="feelBtns">${FEEL.map((f, k) => `<button data-f="${k}">${f}</button>`).join('')}</div></div>`}
    ${res.demo ? '<div class="endNote">Mode démo : rien n\'est enregistré.</div>' : `<div class="endNote">🔥 Série : <b>${st.days}</b> jour${st.days > 1 ? 's' : ''} de suite · <b>${st.weeks}</b> semaine${st.weeks > 1 ? 's' : ''} active${st.weeks > 1 ? 's' : ''} d'affilée</div>`}
    <div class="row" style="margin-top:14px"><button id="endShare">📣 Partager</button><button id="endHist">Voir le journal</button><button class="primary" id="endClose">Fermer</button></div>`;
  safe(() => { if (res.calib) { $('endBox').insertAdjacentHTML('beforeend', hrCalibHTML(res.calib)); const u = $('hrCalUndo'); if (u) u.onclick = e => { e.preventDefault(); hrCalibUndo(); u.parentNode.textContent = 'Allures remises comme avant.'; }; } });
  $('endSheet').classList.remove('hide');
  $('endShare').onclick = async () => { const t = `🏃 ${w.name} : ${fmt1(toDisp(res.km))} ${uD()} en ${fmtTime(res.sec)}, ${res.dplus} m de D+ sur mon tapis.${st.days >= 2 ? ' 🔥 ' + st.days + ' jours de suite !' : ''}`; try { if (navigator.share) { await navigator.share({ text: t }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); toast('Résumé copié : colle-le dans un message.'); } catch (e) { toast(t, 8000); } };
  $('endBox').querySelectorAll('#feelBtns button').forEach(b => b.onclick = () => {
    const hh = store.get('history', []); if (hh[0] && hh[0].date === res.date) { hh[0].feel = +b.dataset.f; store.set('history', hh); }
    $('endBox').querySelectorAll('#feelBtns button').forEach(x => x.classList.toggle('primary', x === b));
  });
  $('endClose').onclick = () => $('endSheet').classList.add('hide');
  $('endHist').onclick = () => { $('endSheet').classList.add('hide'); document.querySelector('#tabs button[data-t=hist]').click(); $('tabs').scrollIntoView({ behavior: 'smooth' }); };
}
/* ---------- Trace des séances (un point aux 10 s) pour l'export Strava (TCX) ---------- */
const REC = { pts: [], lastT: -99 };
function recStart() { REC.pts = []; REC.lastT = -99; }
function recTick(t, dm, alt) {
  if (t - REC.lastT < 10 && REC.pts.length) return; REC.lastT = t;
  let hr = 0; try { hr = hrNow() || 0; } catch (e) {}
  REC.pts.push([Math.round(t), Math.round(dm), Math.round(alt * 10) / 10, hr, Math.round((ctl.speed || 0) * 10) / 10, Math.round((ctl.incline || 0) * 10) / 10]); // vitesse et pente : courbes du bilan
  if (REC.pts.length > 3000) REC.pts = REC.pts.filter((p, k) => k % 2 === 0); // très longue sortie : on garde un point sur deux
}
function recSave(date, t, dm, alt) {
  if (isDemo() || !date || REC.pts.length < 2) return;
  recTick(t + 10, dm, alt); REC.pts[REC.pts.length - 1][0] = Math.round(t);
  const tr = store.get('tracks', {}); tr[date] = REC.pts; REC.pts = [];
  const keys = Object.keys(tr).sort(); while (keys.length > 25) delete tr[keys.shift()]; // les 25 dernières traces
  while (keys.length > 5 && JSON.stringify(tr).length > 1200000) delete tr[keys.shift()]; // on laisse de la place au reste (journal, réglages)
  store.set('tracks', tr);
}
function tcxOf(x) {
  const sec = Math.max(1, x.sec || 0), start = Date.parse(x.date) - sec * 1000, D = (x.km || 0) * 1000;
  const raw = store.get('tracks', {})[x.date];
  const pts = raw && raw.length >= 2 ? raw : [[0, 0, 0, 0], [sec, Math.round(D), x.dplus || 0, x.hr || 0]];
  const iso = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z'), hrs = pts.map(p => p[3]).filter(v => v > 0);
  const hrEl = v => `<HeartRateBpm><Value>${Math.round(v)}</Value></HeartRateBpm>`;
  const avgHr = x.hr || (hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : 0);
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
<Activities><Activity Sport="${x.bike ? 'Biking' : 'Running'}"><Id>${iso(start)}</Id><Lap StartTime="${iso(start)}"><TotalTimeSeconds>${sec}</TotalTimeSeconds><DistanceMeters>${D.toFixed(1)}</DistanceMeters><Calories>0</Calories>${avgHr ? '<AverageHeartRateBpm><Value>' + Math.round(avgHr) + '</Value></AverageHeartRateBpm>' + (hrs.length ? '<MaximumHeartRateBpm><Value>' + Math.max(...hrs) + '</Value></MaximumHeartRateBpm>' : '') : ''}<Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>
${pts.map(p => `<Trackpoint><Time>${iso(start + p[0] * 1000)}</Time><AltitudeMeters>${(+p[2]).toFixed(1)}</AltitudeMeters><DistanceMeters>${(+p[1]).toFixed(1)}</DistanceMeters>${p[3] > 0 ? hrEl(p[3]) : ''}</Trackpoint>`).join('\n')}
</Track></Lap><Notes>${esc(x.name)} (tapis)${x.note ? ' · ' + esc(x.note) : ''}</Notes></Activity></Activities></TrainingCenterDatabase>`;
}
async function shareFile(txt, name, mime) {
  try {
    const file = new File([txt], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: mime })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Fichier créé : ' + name);
}
function histCSV(h) {
  const n = v => v == null ? '' : String(v).replace('.', ','), q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Date', 'Heure', 'Séance', 'Durée', 'Secondes', 'Distance (km)', 'Allure (min/km)', 'D+ (m)', 'FC moy.', 'Ressenti', 'Rang', 'Note'].map(q).join(';')];
  for (const x of h) { const d = new Date(x.date), p = x.km > 0.05 ? x.sec / x.km : 0;
    rows.push([q(dayKey(d)), q(d.toTimeString().slice(0, 5)), q(x.name), q(fmtTime(x.sec)), x.sec, n(x.km), q(p ? Math.floor(p / 60) + ':' + String(Math.round(p % 60)).padStart(2, '0') : ''), x.dplus ?? '', x.hr ?? '', q(x.feel != null ? FEEL[x.feel] || '' : ''), q(x.rank ? x.rank + '/' + x.of : ''), q(x.note || '')].join(';')); }
  return '\ufeff' + rows.join('\r\n');
}
// temps de passage d'une séance à partir de sa trace (un point aux 10 s : [t, d, D+ cumulé, pouls])
function wkSplitsHTML(pts, T, D) {
  if (!pts || pts.length < 4 || D < 1500) return '';
  const U = isMph() ? 1609.344 : 1000, P = pts.concat([[T, D, pts[pts.length - 1][2], 0]]), out = [];
  const at = (u, i) => { const a = P[i - 1], b = P[i], f = b[1] > a[1] ? (u - a[1]) / (b[1] - a[1]) : 1; return [a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]; };
  let u = U, prev = [P[0][0], P[0][2]], i = 1;
  while (u <= D + 1e-6) { while (i < P.length && P[i][1] < u) i++; if (i >= P.length) break; const c = at(u, i); out.push({ len: U, dt: c[0] - prev[0], dp: c[1] - prev[1] }); prev = c; u += U; }
  if (D - (u - U) > U * 0.15) out.push({ len: D - (u - U), dt: T - prev[0], dp: P[P.length - 1][2] - prev[1] });
  if (out.length < 2) return '';
  const pace = r => { const s = Math.round(r.dt / (r.len / U)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const best = out.filter(r => r.len > U * 0.9).reduce((m, r) => !m || r.dt < m.dt ? r : m, null);
  return `<details class="endNote"><summary style="color:var(--tx)">Temps de passage par ${uD()} (${out.length})</summary><table class="stand">${out.map((r, k) => `<tr${r === best ? ' style="color:var(--acc)"' : ''}><td>${r.len < U * 0.9 ? '+' + fmt1(toDisp(r.len / 1000)) : k + 1}</td><td>${pace(r)} /${uD()}</td><td>D+ ${Math.round(r.dp)} m</td></tr>`).join('')}</table></details>`;
}
// détail d'une séance passée : vitesse et relief au fil du temps, temps de passage
function showSessionDetail(date) {
  const x = store.get('history', []).find(y => y.date === date), pts0 = store.get('tracks', {})[date]; if (!x) return;
  const hasT = !!(pts0 && pts0.length >= 3), pts = hasT ? pts0 : [[0, 0, 0, 0], [Math.max(1, x.sec || 1), Math.round((x.km || 0) * 1000), x.dplus || 0, 0], [Math.max(1, x.sec || 1), Math.round((x.km || 0) * 1000), x.dplus || 0, 0]];
  const W = 600, H = 150, T = Math.max(1, pts[pts.length - 1][0]);
  const sp = []; for (let k = 1; k < pts.length; k++) { const dt = pts[k][0] - pts[k - 1][0]; if (dt > 0) sp.push([pts[k][0], (pts[k][1] - pts[k - 1][1]) / dt * 3.6]); }
  // lissage sur ~30 s
  const sm = sp.map((p, k) => { const a = sp.slice(Math.max(0, k - 1), k + 2); return [p[0], a.reduce((s, q) => s + q[1], 0) / a.length]; });
  const vmax = Math.max(4, ...sm.map(p => p[1])) * 1.08, alts = pts.map(p => p[2]), lo = Math.min(...alts), hi = Math.max(lo + 20, ...alts);
  const X = t => (t / T * W).toFixed(1), Ys = v => (H - 4 - v / vmax * (H - 14)).toFixed(1), Ya = a => (H - 2 - (a - lo) / (hi - lo) * (H * 0.55)).toFixed(1);
  const area = `0,${H} ` + pts.map(p => X(p[0]) + ',' + Ya(p[2])).join(' ') + ` ${W},${H}`, line = sm.map(p => X(p[0]) + ',' + Ys(p[1])).join(' ');
  const hrs = pts.filter(p => p[3] > 0), hmax = hrs.length ? Math.max(...hrs.map(p => p[3])) : 0, hmin = hrs.length ? Math.min(...hrs.map(p => p[3])) : 0;
  const hrLineS = hrs.length > 2 ? `<polyline points="${hrs.map(p => X(p[0]) + ',' + (H - 4 - (p[3] - hmin + 5) / (hmax - hmin + 10) * (H - 14)).toFixed(1)).join(' ')}" fill="none" stroke="#a92e39" stroke-width="1.5" stroke-opacity=".8" vector-effect="non-scaling-stroke"/>` : '';
  $('endBox').innerHTML = `<h3>${esc(x.name)}</h3><div class="endSub">${new Date(x.date).toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
    <div class="kpis" style="margin-top:12px"><div class="kpi"><b>${fmt1(toDisp(x.km))}</b><span>${uD()}</span></div><div class="kpi"><b>${fmtTime(x.sec)}</b><span>Durée</span></div><div class="kpi"><b>${x.dplus || 0}</b><span>D+ (m)</span></div></div>
    ${hasT ? '' : '<div class="stats" style="margin-top:10px">Pas de tracé détaillé pour cette séance (enregistré seulement pour les plus récentes).</div><div class="hide">'}<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:150px;margin-top:12px;background:#eaf2f5;border-radius:12px"><polygon points="${area}" fill="#5ea88340"/><polyline points="${line}" fill="none" stroke="#147349" stroke-width="2" vector-effect="non-scaling-stroke"/>${hrLineS}</svg>
    <div class="stats" style="font-size:11px;display:flex;justify-content:space-between;margin-top:2px"><span>0:00</span><span>${fmtTime(T / 2)}</span><span>${fmtTime(T)}</span></div>
    <div class="stats" style="font-size:12px;margin-top:2px"><span style="color:#3ddc84">━</span> vitesse (max ${fmt1(toDisp(Math.max(...sm.map(p => p[1]))))} ${uS()}) · <span style="color:#5ea883">▇</span> relief${hrs.length > 2 ? ` · <span style="color:#ff6b6b">━</span> pouls (${hmin}–${hmax})` : ''}</div>${hasT ? '' : '</div>'}
    ${(() => { const cap = (typeof hrCfg === 'function' && hrCfg().cap) || 0; if (!cap || hrs.length < 3) return ''; let above = 0, tot = 0; for (let k = 1; k < pts.length; k++) if (pts[k][3] > 0) { const dt = pts[k][0] - pts[k - 1][0]; tot += dt; if (pts[k][3] > cap) above += dt; } return tot ? `<div class="endNote">❤ Pouls moyen ${Math.round(hrs.reduce((a, p) => a + p[3], 0) / hrs.length)} · ${above >= 30 ? fmtDur(above) + ' au-dessus de ton plafond (' + cap + ')' : 'toujours sous ton plafond (' + cap + ') 👍'}</div>` : ''; })()}
    ${hasT ? wkSplitsHTML(pts, x.sec, x.km * 1000) : ''}
    <div class="endNote"><label for="detNote" style="color:var(--mut);font-size:13px">Note (souliers, sensations, météo…)</label><textarea id="detNote" rows="2" maxlength="300" style="width:100%;margin-top:4px;background:#fff;color:var(--tx);border:1px solid var(--line);border-radius:10px;padding:8px;font:inherit">${esc(x.note || '')}</textarea></div>
    <div class="row" style="margin-top:14px"><button id="detTcx">⇪ Exporter (TCX)</button><button class="primary" id="endClose">Fermer</button></div>`;
  $('endSheet').classList.remove('hide');
  $('endClose').onclick = () => $('endSheet').classList.add('hide');
  const saveNote = () => { const hh = store.get('history', []), y = hh.find(z => z.date === date), v = $('detNote').value.trim().slice(0, 300) || undefined; if (!y || v === y.note) return; y.note = v; store.set('history', hh); toast('Note enregistrée.'); safe(renderHist); };
  $('detNote').onchange = saveNote; $('endClose').onclick = () => { safe(saveNote); $('endSheet').classList.add('hide'); };
  $('detTcx').onclick = () => shareFile(tcxOf(x), 'tapis-' + dayKey(x.date) + '.tcx', 'application/vnd.garmin.tcx+xml');
}
// meilleurs temps sur 1, 5, 10 et 21,1 km, cherchés n'importe où dans les traces enregistrées
const BEST_D = [[1000, '1 km'], [5000, '5 km'], [10000, '10 km'], [21097, 'Demi-marathon']];
function bestEfforts(h) {
  const tr = store.get('tracks', {}), out = {};
  for (const x of h) { const P = tr[x.date]; if (!P || P.length < 3) continue;
    for (const [D] of BEST_D) { if (P[P.length - 1][1] < D) continue; let i = 0;
      for (let j = 1; j < P.length; j++) { while (i + 1 < j && P[j][1] - P[i + 1][1] >= D) i++; const dd = P[j][1] - P[i][1]; if (dd < D) continue;
        const t = (P[j][0] - P[i][0]) * D / dd; if (!out[D] || t < out[D].t) out[D] = { t, x }; } } }
  return out;
}
function recordsOf(h) {
  const r = { km: null, dplus: null, sec: null };
  for (const x of h) { if (!r.km || x.km > r.km.km) r.km = x; if (!r.dplus || x.dplus > r.dplus.dplus) r.dplus = x; if (!r.sec || x.sec > r.sec.sec) r.sec = x; }
  return r;
}
// bilan de la semaine en cours comparé à la précédente, et respect du plan
function weekSummaryHTML(h) {
  const m0 = mondayOf(new Date()); m0.setHours(0, 0, 0, 0); const m1 = new Date(m0); m1.setDate(m1.getDate() - 7);
  const agg = (a, b) => { const xs = h.filter(x => { const t = Date.parse(x.date); return t >= a && t < b; }); return { n: xs.length, km: xs.reduce((s, x) => s + (x.km || 0), 0), sec: xs.reduce((s, x) => s + (x.sec || 0), 0), dp: xs.reduce((s, x) => s + (x.dplus || 0), 0) }; };
  const cur = agg(+m0, Infinity), prv = agg(+m1, +m0);
  if (!cur.n && !prv.n) return '';
  let plan = '';
  try { if (PLAN && todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS) { let nT = 0, nD = 0, left = []; for (let k = 0; k < 7; k++) { const x = PLAN.session(todayWK.w, k); if (x.segs) { nT++; if (done[x.id]) nD++; else if (k >= todayWK.k) left.push(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][k]); } }
    if (nT) plan = `<div class="stats" style="margin-top:8px">Programme : <b style="color:var(--tx)">${nD}/${nT}</b> séance${nT > 1 ? 's' : ''} de tapis faite${nT > 1 ? 's' : ''} cette semaine${left.length ? ' · encore ' + left.join(', ') : nD === nT ? ' · semaine complète ✓' : ''}.</div>`; } } catch (e) {}
  const d = (a, b, f) => { if (!prv.n) return ''; const x = a - b; if (Math.abs(x) < 1e-6) return '<small style="color:var(--mut)"> =</small>'; return `<small style="color:${x > 0 ? 'var(--acc)' : 'var(--mut)'}"> ${x > 0 ? '▲' : '▼'} ${f(Math.abs(x))}</small>`; };
  return `<h2>Bilan de la semaine</h2><div class="card"><div class="kpis">
    <div class="kpi"><b>${cur.n}</b><span>séance${cur.n > 1 ? 's' : ''}${d(cur.n, prv.n, v => v)}</span></div>
    <div class="kpi"><b>${fmtDur(cur.sec)}</b><span>d'effort${d(cur.sec, prv.sec, v => fmtDur(v))}</span></div>
    <div class="kpi"><b>${Math.round(cur.dp)} m</b><span>D+${d(cur.dp, prv.dp, v => Math.round(v) + ' m')}</span></div></div>
    ${(() => { // charge : 7 derniers jours comparés à la moyenne des 4 dernières semaines (temps d'effort)
      const now = Date.now(), sum = (a, b) => h.filter(x => { const t = Date.parse(x.date); return t > now - b * 864e5 && t <= now - a * 864e5; }).reduce((s, x) => s + (x.sec || 0) + (x.dplus || 0) * 6, 0);
      const acute = sum(0, 7), chronic = sum(0, 28) / 4; if (chronic < 1800 || h.filter(x => now - Date.parse(x.date) < 28 * 864e5).length < 4) return '';
      const r = acute / chronic, lvl = r > 1.5 ? ['#ff8080', 'hausse rapide : garde des séances faciles et dors bien'] : r > 1.25 ? ['#ffd84a', 'en hausse, ça reste raisonnable'] : r < 0.6 ? ['#8fc1ff', 'semaine légère : parfait pour récupérer'] : ['#3ddc84', 'charge stable'];
      return `<div class="stats" style="margin-top:8px">Charge des 7 derniers jours : <b style="color:${lvl[0]}">${Math.round(r * 100)} %</b> de ta moyenne des 4 semaines · ${lvl[1]}.</div>`; })()}
    ${(() => { try { const ml = store.get('muscu', []), c = ml.filter(x => Date.parse(x.date) >= +m0).length, pv = ml.filter(x => { const t = Date.parse(x.date); return t >= +m1 && t < +m0; }).length; return c || pv ? `<div class="stats" style="margin-top:8px">💪 Renforcement : <b style="color:var(--tx)">${c}</b> séance${c > 1 ? 's' : ''} cette semaine (${pv} la semaine passée).</div>` : ''; } catch (e) { return ''; } })()}
    <div class="stats" style="margin-top:8px">Semaine passée : ${prv.n} séance${prv.n > 1 ? 's' : ''} · ${fmt1(toDisp(prv.km))} ${uD()} · ${fmtDur(prv.sec)} · D+ ${Math.round(prv.dp)} m.</div>${plan}
    <div class="row" style="margin-top:8px"><button id="btnWkShare" data-t="${esc(`🏃 Ma semaine sur le tapis : ${cur.n} séance${cur.n > 1 ? 's' : ''}, ${fmt1(toDisp(cur.km))} ${uD()}, ${fmtDur(cur.sec)} d'effort et ${Math.round(cur.dp)} m de D+.`)}">📣 Partager ma semaine</button></div></div>`;
}
let histMetric = 'km';
// calendrier des 12 dernières semaines : une case par jour, plus foncée quand tu as couru plus
function heatHTML(h) {
  const byDay = {}; for (const x of h) { const k = dayKey(x.date); byDay[k] = (byDay[k] || 0) + (x.km || 0); }
  const m0 = mondayOf(new Date()); m0.setDate(m0.getDate() - 7 * 11);
  const mx = Math.max(3, ...Object.values(byDay)), today = dayKey(new Date()); let cols = '';
  for (let w = 0; w < 12; w++) { let c = ''; for (let k = 0; k < 7; k++) { const d = new Date(m0); d.setDate(d.getDate() + w * 7 + k); const key = dayKey(d), v = byDay[key] || 0, fut = key > today;
      c += `<i title="${key} : ${fmt1(toDisp(v))} ${uD()}" style="background:${fut ? 'transparent' : v ? `rgba(61,220,132,${(0.25 + 0.75 * Math.min(1, v / mx)).toFixed(2)})` : '#ffffff10'}${key === today ? ';outline:1.5px solid #fff' : ''}"></i>`; }
    cols += `<div>${c}</div>`; }
  const n = Object.keys(byDay).filter(k => k >= dayKey(m0)).length;
  return `<h2>Tes 12 dernières semaines</h2><div class="card"><div class="heat">${cols}</div><div class="stats" style="font-size:12px;margin-top:6px">${n} jour${n > 1 ? 's' : ''} actif${n > 1 ? 's' : ''} · une colonne par semaine (lundi en haut), plus vert = plus de km.</div></div>`;
}
function renderHist() {
  const el = $('t-hist'); const h = store.get('history', []);
  if (!h.length) { el.innerHTML = `<div class="card empty">Aucune séance enregistrée pour l'instant.<br>Termine une séance (ou une course) avec le tapis connecté et elle apparaîtra ici, avec tes séries et tes records.</div>`; return; }
  const st = streaks(h), m0 = mondayOf(new Date()), weeks = [];
  for (let k = 7; k >= 0; k--) { const a = new Date(m0); a.setDate(a.getDate() - 7 * k); weeks.push({ a: a, km: 0, n: 0, sec: 0, dp: 0 }); }
  for (const x of h) { const m = dayKey(mondayOf(x.date)); const w = weeks.find(w => dayKey(w.a) === m); if (w) { w.km += x.km || 0; w.n++; w.sec += x.sec || 0; w.dp += x.dplus || 0; } }
  const WM = { km: ['Distance', w => w.km, v => fmt1(toDisp(v)), uD()], sec: ['Temps', w => w.sec, v => v ? Math.round(v / 60) + '' : '', 'min'], dp: ['D+', w => w.dp, v => Math.round(v) + '', 'm'] }, wm = WM[histMetric] || WM.km, wmx = Math.max(1, ...weeks.map(wm[1]));
  const mx = Math.max(1, ...weeks.map(w => w.km)), cur = weeks[7], r = recordsOf(h);
  let planVol = 0; try { const wi = PLAN && todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS ? PLAN.weekInfo(todayWK.w) : null; planVol = wi ? wi.vol : 0; } catch (e) {}
  const dshort = d => new Date(d).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }), tks = store.get('tracks', {});
  el.innerHTML = `<div class="card"><div class="kpis"><div class="kpi"><b>${fmt1(toDisp(cur.km))}</b><span>${uD()} cette semaine${planVol ? ' sur ' + fmt1(toDisp(planVol)).replace(/\.0$/, '') + ' prévus' : ''}</span></div><div class="kpi"><b>${st.days}</b><span>jour${st.days > 1 ? 's' : ''} de suite</span></div><div class="kpi"><b>${st.weeks}</b><span>semaine${st.weeks > 1 ? 's' : ''} active${st.weeks > 1 ? 's' : ''}</span></div></div></div>
  ${safe2(() => weekSummaryHTML(h))}
  ${safe2(() => heatHTML(h))}
  <h2>${wm[0]} par semaine (${wm[3]})</h2>
  <div class="card"><div class="chips" style="margin:0 0 6px">${Object.entries(WM).map(([k, v]) => `<button class="chip ${k === histMetric ? 'on' : ''}" data-hm="${k}">${v[0]}</button>`).join('')}</div><div class="wbars">${weeks.map((w, k) => `<div class="${k === 7 ? 'cur' : ''}"><em>${wm[1](w) ? wm[2](wm[1](w)) : ''}</em><i style="height:${Math.round(100 * wm[1](w) / wmx)}%"></i><span>${w.a.getDate() + '/' + (w.a.getMonth() + 1)}</span></div>`).join('')}</div></div>
  <h2>Tes records</h2>
  <div class="card">${[['Plus longue distance', r.km, x => fmt1(toDisp(x.km)) + ' ' + uD()], ['Plus long effort', r.sec, x => fmtTime(x.sec)], ['Plus gros D+', r.dplus, x => x.dplus + ' m']].map(([l, x, f]) => x ? `<div class="hrow"><div class="t"><b>${l}</b><span>${esc(x.name)} · ${dshort(x.date)}</span></div><div class="r" style="color:var(--tx);font-weight:650">${f(x)}</div></div>` : '').join('')}</div>
  ${safe2(() => { const be = bestEfforts(h), rows = BEST_D.filter(([D]) => be[D]); return rows.length ? `<h2>Meilleurs temps (sur le tapis)</h2><div class="card">${rows.map(([D, l]) => `<div class="hrow"><div class="t"><b>${l}</b><span>${esc(be[D].x.name)} · ${dshort(be[D].x.date)}</span></div><div class="r" style="color:var(--tx);font-weight:650">${fmtTime(be[D].t)}<br><small style="color:var(--mut);font-weight:400">${paceTxt(be[D].t, D / 1000)}</small></div></div>`).join('')}<div class="stats" style="font-size:12px;margin-top:6px">Cherchés n'importe où dans tes séances et courses (tes 25 dernières traces).</div></div>` : ''; })}
  <h2>Dernières séances</h2>
  <div class="card">${h.slice(0, 30).map(x => `<div class="hrow"><div class="t" data-det="${esc(x.date)}" role="button" style="cursor:pointer"><b>${esc(x.name)}</b><span>${new Date(x.date).toLocaleDateString('fr-CA', { weekday: 'short', day: 'numeric', month: 'short' })}${x.rank ? ' · 🏁 ' + (x.rank === 1 ? '1er' : x.rank + 'e') + '/' + x.of : ''}${x.feel != null && FEEL[x.feel] ? ' · ' + FEEL[x.feel] : ''} · <span style="color:var(--blue)">${tks[x.date] ? 'détails' : 'note'} ›</span>${x.note ? `<br><i style="font-style:normal">📝 ${esc(x.note.slice(0, 60))}${x.note.length > 60 ? '…' : ''}</i>` : ''}</span></div><div class="r">${fmt1(toDisp(x.km))} ${uD()} · ${fmtTime(x.sec)}<br>${paceTxt(x.sec, x.km)} · D+ ${x.dplus} m</div><button class="x" data-tcx="${esc(x.date)}" aria-label="Exporter pour Strava" title="Exporter (TCX) pour Strava ou Garmin">${tks[x.date] ? '⇪<small>TCX</small>' : '⇪'}</button><button class="x" data-del="${esc(x.date)}" aria-label="Supprimer">✕</button></div>`).join('')}</div>
  <div class="row" style="margin-top:10px"><button id="btnCSV">Exporter le journal (CSV)</button></div>
  <p class="hint">⇪ crée un fichier TCX de la séance (durée, distance, relief et pouls si la ceinture était connectée) à importer dans Strava (Téléverser une activité › Fichier) ou Garmin Connect. Le tracé détaillé est gardé pour tes 25 dernières séances.</p>`;
  el.querySelectorAll('[data-det]').forEach(b => b.onclick = () => safe(() => showSessionDetail(b.dataset.det)));
  if ($('btnWkShare')) $('btnWkShare').onclick = async () => { const t = $('btnWkShare').dataset.t; try { if (navigator.share) { await navigator.share({ text: t }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); toast('Copié : colle-le dans un message.'); } catch (e) { toast(t, 8000); } };
  el.querySelectorAll('button[data-hm]').forEach(b => b.onclick = () => { histMetric = b.dataset.hm; renderHist(); });
  $('btnCSV').onclick = () => shareFile(histCSV(store.get('history', [])), 'journal-tapis-' + dayKey(new Date()) + '.csv', 'text/csv');
  el.querySelectorAll('button[data-tcx]').forEach(b => b.onclick = () => { const x = store.get('history', []).find(y => y.date === b.dataset.tcx); if (!x) return; shareFile(tcxOf(x), 'tapis-' + dayKey(x.date) + '-' + x.name.replace(/[^\w\u00C0-\u017F-]+/g, '_').slice(0, 40) + '.tcx', 'application/vnd.garmin.tcx+xml'); });
  el.querySelectorAll('button[data-del]').forEach(b => b.onclick = () => {
    const hh = store.get('history', []), k = hh.findIndex(x => x.date === b.dataset.del); if (k < 0) return;
    if (!confirm('Retirer « ' + hh[k].name + ' » du journal ?')) return;
    const dd = hh[k].date; hh.splice(k, 1); store.set('history', hh); safe(() => { const tr = store.get('tracks', {}); if (tr[dd]) { delete tr[dd]; store.set('tracks', tr); } }); renderHist();
  });
}

/* ---------------- Sauvegarde : export / import d'un profil ---------------- */
function profileKeys() {
  const pfx = pfxOf(PID), out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k.startsWith(pfx)) continue;
    if (PID === 'main' && (k.startsWith('tapis.g.') || k.startsWith('tapis.p.'))) continue;
    out[k.slice(pfx.length)] = localStorage.getItem(k);
  }
  return out;
}
async function saveJSON(txt, name) {
  gstore.set('lastBackup', new Date().toISOString()); safe(bkLastShow);
  try {
    const file = new File([txt], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Sauvegarde PeakRun' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Fichier de sauvegarde créé.');
}
$('btnExport').onclick = () => saveJSON(JSON.stringify({ app: 'tapis', v: 1, profile: PROFILE.name, date: new Date().toISOString(), data: profileKeys() }), 'peakrun-profil-' + dayKey(new Date()) + '.json');
// sauvegarde complète : tous les profils et les réglages communs (rien hors de l'app, jamais la clé API)
$('btnExportAll').onclick = () => {
  const all = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('tapis.')) all[k] = localStorage.getItem(k); }
  saveJSON(JSON.stringify({ app: 'tapis', v: 2, all: true, profiles: profiles.length, date: new Date().toISOString(), data: all }), 'peakrun-sauvegarde-' + dayKey(new Date()) + '.json');
};
function bkLastShow() {
  const el = $('bkLast'); if (!el) return; const t = gstore.get('lastBackup', null);
  el.textContent = t ? 'Dernière sauvegarde : ' + new Date(t).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' }) + '.' : 'Aucune sauvegarde faite sur cet appareil.';
}
safe(bkLastShow);
// rappel : une fois par semaine au plus, si la dernière sauvegarde date de plus de 30 jours et qu'il y a des séances
setTimeout(() => safe(() => {
  const t = gstore.get('lastBackup', null), nag = gstore.get('backupNag', null), d = t ? Math.floor((Date.now() - Date.parse(t)) / 864e5) : null;
  if ((d === null || d >= 30) && store.get('history', []).length >= 3 && (!nag || Date.now() - Date.parse(nag) > 7 * 864e5)) {
    gstore.set('backupNag', new Date().toISOString());
    toast('💾 ' + (d === null ? 'Tu n\'as encore jamais sauvegardé tes données' : 'Ta dernière sauvegarde date de ' + d + ' jours') + ' : Réglages › Sauvegarde › Tout sauvegarder.', 8000);
  }
}), 9000);
$('btnImport').onclick = () => { if (run.w || race.active) return toast('Termine la séance avant d\'importer.'); $('fImport').click(); };
$('fImport').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch (err) { return toast('Ce fichier n\'est pas une sauvegarde valide.'); }
  if (!d || d.app !== 'tapis' || !d.data || typeof d.data !== 'object') return toast('Ce fichier n\'est pas une sauvegarde de PeakRun.');
  if (d.all) {
    const keys = Object.keys(d.data).filter(k => k.startsWith('tapis.') && typeof d.data[k] === 'string');
    if (!keys.length) return toast('Cette sauvegarde est vide.');
    if (!confirm(`Remplacer TOUTES les données de PeakRun sur cet appareil par la sauvegarde du ${d.date ? new Date(d.date).toLocaleDateString('fr-CA') : '?'} (${d.profiles || '?'} profil(s)) ?\nTous les profils actuels seront écrasés.`)) return;
    const old = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('tapis.')) old.push(k); }
    old.forEach(k => localStorage.removeItem(k)); keys.forEach(k => localStorage.setItem(k, d.data[k]));
    gstore.set('lastBackup', d.date || new Date().toISOString());
    toast('Sauvegarde complète importée. Rechargement…'); setTimeout(() => location.reload(), 900); return;
  }
  const n = Object.keys(d.data).length;
  if (!confirm(`Remplacer les données du profil « ${PROFILE.name} » par la sauvegarde de « ${d.profile || '?'} » (${n} éléments, ${d.date ? new Date(d.date).toLocaleDateString('fr-CA') : 'date inconnue'}) ?\nLes données actuelles de ce profil seront écrasées.`)) return;
  const pfx = pfxOf(PID);
  for (const k of Object.keys(profileKeys())) localStorage.removeItem(pfx + k);
  for (const [k, v] of Object.entries(d.data)) if (typeof v === 'string' && !k.startsWith('g.') && !k.startsWith('p.')) localStorage.setItem(pfx + k, v);
  toast('Sauvegarde importée. Rechargement…'); setTimeout(() => location.reload(), 900);
};

/* ---------------- Séance du jour (carte de départ rapide) ---------------- */
function nextTapisSession() {
  if (!PLAN) return null;
  for (let off = 0; off < 8; off++) {
    let w = todayWK.w, k = todayWK.k + off; w += Math.floor(k / 7); k %= 7;
    if (w < 1 || w > PLAN.WEEKS) continue;
    const s = PLAN.session(w, k);
    if (s && s.segs && !done[s.id]) return { s, off };
  }
  return null;
}
// séances du tapis manquées dans les 6 derniers jours (pas faites, pas mises de côté)
function missedSessions() {
  if (!PLAN) return [];
  // seulement si tu suis le programme (au moins une séance faite dans les 14 derniers jours)
  if (!Object.values(done).some(d => Date.now() - Date.parse(d) < 14 * 864e5)) return [];
  const skip = store.get('skipped', {}), out = [];
  for (let off = 1; off <= 6; off++) {
    let w = todayWK.w, k = todayWK.k - off; while (k < 0) { k += 7; w--; }
    if (w < 1 || w > PLAN.WEEKS) continue;
    const s = PLAN.session(w, k);
    if (s && s.segs && !done[s.id] && !skip[s.id]) out.push({ s, off, w, k });
  }
  return out;
}
// un jour sans séance de tapis d'ici une semaine, où replacer une séance manquée
function freeSlotFor(x) {
  const used = new Set(getMoves().flat()), from = slotAbs(x.w, x.k); if (used.has(from)) return null;
  for (let a = slotAbs(todayWK.w, todayWK.k) + 1; a <= slotAbs(todayWK.w, todayWK.k) + 6 && a < PLAN.WEEKS * 7; a++) { if (used.has(a)) continue; const y = PLAN.session(Math.floor(a / 7) + 1, a % 7); if (y && !y.segs) return { a, y }; }
  return null;
}
function missedHTML() {
  const m = missedSessions(); if (!m.length) return '';
  const x = m[0], s = x.s, day = x.off === 1 ? 'hier' : PLAN.dateOf(x.w, x.k).toLocaleDateString('fr-CA', { weekday: 'long', timeZone: 'UTC' });
  return `<div class="tbox"><div class="lb">${m.length > 1 ? 'Séances manquées (' + m.length + ')' : 'Séance manquée'}</div><div class="nm">${esc(s.title)} <span class="st">· prévue ${esc(day)}</span></div>
    <div class="st">${fmtDur(s.sec)} · ≈ ${fmt1(toDisp(s.km))} ${uD()} · D+ ≈ ${Math.round(s.dplus / 10) * 10} m. Tu peux la rattraper aujourd'hui (à la place de la séance du jour, pas en plus) ou la laisser tomber : le programme continue.</div>
    <div class="sbtn"><button class="primary" id="msGo" ${!ctl.ready || run.w || race.active ? 'disabled' : ''}>La faire maintenant</button><button id="msSkip">Laisser tomber</button></div>${(() => { const f = safe2(() => freeSlotFor(m[0])); return f ? `<div class="sbtn"><button id="msMove" data-to="${f.a}">↔ La replacer ${esc(PLAN.dateOf(Math.floor(f.a / 7) + 1, f.a % 7).toLocaleDateString('fr-CA', { weekday: 'long', timeZone: 'UTC' }))} (${esc(f.y.title || 'repos')})</button></div>` : ''; })()}</div>`;
}
function bindMissed() {
  const m = missedSessions(); if (!m.length || !$('msGo')) return; const s = m[0].s;
  if ($('msMove')) $('msMove').onclick = () => { const to = +$('msMove').dataset.to; setMoves([...getMoves(), [slotAbs(m[0].w, m[0].k), to]]); toast('Séance replacée. Tu peux la remettre à son jour dans le Programme.'); renderAll(); };
  $('msGo').onclick = () => { if (run.w || race.active) return; startWorkout({ id: s.id, name: s.name, segs: s.segs }); };
  $('msSkip').onclick = () => { const sk = store.get('skipped', {}); sk[s.id] = new Date().toISOString(); store.set('skipped', sk); toast('C\'est noté, on passe à la suite.'); renderProgram(); };
}
function renderToday() {
  const box = $('todayBox'); if (!ctl.ready) { box.innerHTML = ''; return; }
  const rr = !run.w && !race.active && typeof pendingRace === 'function' && pendingRace();
  if (rr) {
    box.innerHTML = `<div class="tbox"><div class="lb">Course interrompue</div><div class="nm">${esc(rr.o.title)}</div><div class="st">Arrêtée à ${fmt1(toDisp(rr.d / 1000))} ${uD()} sur ${fmt1(toDisp(rr.o.course.D / 1000))} (${fmtTime(rr.t)}). Elle reprendra en pause : le tapis repart seulement quand tu touches « Reprendre ».</div>
      <div class="sbtn"><button class="primary" id="rrGo">Reprendre la course</button><button id="rrNo">Non, oublier</button></div></div>`;
    $('rrGo').onclick = () => safe(resumeRace); $('rrNo').onclick = () => { clearRaceSnap(); renderToday(); render(); };
    return;
  }
  const rs = !run.w && pendingResume();
  if (rs) {
    box.innerHTML = `<div class="tbox"><div class="lb">Séance interrompue</div><div class="nm">${esc(rs.w.name)}</div><div class="st">Arrêtée à ${fmtTime(rs.total)} (segment ${rs.idx + 1}/${rs.w.segs.length}) · ${fmt1(toDisp(rs.dist))} ${uD()}. Tu veux continuer où tu étais ?</div>
      <div class="sbtn"><button class="primary" id="rsGo">Reprendre</button><button id="rsNo">Non, oublier</button></div></div>`;
    $('rsGo').onclick = resumeWorkout; $('rsNo').onclick = () => { clearResume(); renderToday(); render(); };
    return;
  }
  const inPlan = todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS;
  const today = inPlan ? PLAN.session(todayWK.w, todayWK.k) : null;
  const nx = nextTapisSession();
  let pre = '';
  if (today && done[today.id]) pre = `<div class="st" style="color:var(--acc);margin-bottom:8px">Séance du jour faite ✓ Bravo !</div>`;
  else if (today && !today.segs) pre = `<div class="st" style="margin-bottom:8px">Aujourd'hui : <b style="color:var(--tx)">${esc(today.title)}</b>${today.detail ? ' · ' + esc(today.detail) : ''}</div>`;
  if (!nx) { box.innerHTML = `<div class="tbox">${pre}<div class="st">Rien de prévu sur le tapis cette semaine. Choisis une séance dans l'onglet Séances, ou lance une course.</div></div>`; return; }
  const s = nx.s, when = nx.off === 0 ? 'Aujourd\'hui' : nx.off === 1 ? 'Demain' : PLAN.dateOf(todayWK.w + Math.floor((todayWK.k + nx.off) / 7), (todayWK.k + nx.off) % 7).toLocaleDateString('fr-CA', { weekday: 'long', timeZone: 'UTC' });
  box.innerHTML = `<div class="tbox">${pre}<div class="lb">${nx.off === 0 ? 'Séance du jour' : 'Prochaine séance · ' + esc(when)}</div><div class="nm">${esc(s.title)}${s.detail ? ' <span class="st">· ' + esc(s.detail) + '</span>' : ''}</div>
    <div class="st">${fmtDur(s.sec)} · ≈ ${fmt1(toDisp(s.km))} ${uD()} · D+ ≈ ${Math.round(s.dplus / 10) * 10} m${s.route ? ' · ⛰ ' + esc(s.route.name) : ''}${nx.off === 0 ? ' · fin vers ' + new Date(Date.now() + (s.sec + 60) * 1000).toLocaleTimeString('fr-CA', { hour: 'numeric', minute: '2-digit' }) + ' si tu pars maintenant' : ''}</div>
    <div class="prof">${profileHTML(s.segs)}</div>
    <div class="sbtn"><button class="primary" data-a="go">Démarrer</button><button data-a="go3d">▶ En 3D</button><button data-a="n100">Pas à 100 %</button></div>${nx.off === 0 && safe2(() => moveTargets(todayWK.w, todayWK.k).some(t => t.a === slotAbs(todayWK.w, todayWK.k) + 1) ? 'y' : '') ? '<div class="sbtn"><button data-a="tmr">↔ Pas aujourd\'hui : la déplacer à demain</button></div>' : ''}</div>${(() => { const adv = paceAdvice(); return adv ? `<div class="tbox" style="margin-top:10px"><div class="lb">Tes allures</div><div class="st" style="margin:4px 0 8px">${esc(adv.txt)}</div><div class="sbtn"><button class="primary" id="advYes">Oui, ajuster</button><button id="advNo">Non merci</button></div></div>` : ''; })()}`;
  if ($('advYes')) { const adv = paceAdvice(); $('advYes').onclick = () => applyAdvice(adv.f); $('advNo').onclick = () => { store.set('adaptAt', Date.now()); renderToday(); }; }
  box.querySelectorAll('button[data-a]').forEach(b => b.onclick = () => {
    if (run.w || race.active) return;
    if (b.dataset.a === 'n100') return openNot100(s);
    if (b.dataset.a === 'tmr') { const a = slotAbs(todayWK.w, todayWK.k); setMoves([...getMoves(), [a, a + 1]]); toast('Séance déplacée à demain. Tu peux la remettre dans le Programme.'); renderAll(); render(); return; }
    if (b.dataset.a === 'go') startWorkout({ id: s.id, name: s.name, segs: s.segs });
    if (b.dataset.a === 'go3d') startWorkout3D({ id: s.id, name: s.name, segs: s.segs });
  });
}

setInterval(() => { if (!run.w && !race.active && ctl.ready && !document.hidden) safe(renderToday); }, 60000); // l'heure de fin prévue reste juste

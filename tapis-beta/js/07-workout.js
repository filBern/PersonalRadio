/* PeakRun · Déroulement d'une séance, séances sans tapis, reprise, zone de connexion */
/* ---------------- Déroulement ---------------- */
const run = { w: null, idx: 0, segT: 0, total: 0, dist: 0, dplus: 0, paused: false, wasRunning: false, adjS: 0, adjI: 0 };
const curSeg = () => run.w && run.w.segs[run.idx];
const segSpeed = s => hrApply(s.s + run.adjS + (isRep(s) ? run.ivAdj || 0 : run.hz ? run.hzAdj || 0 : 0), run.hrAdj || 0), segInc = s => s.i + run.adjI;
async function startWorkout(w) {
  safe(musicAutoStart);
  run.hrAdj = 0; try { hrReset(); } catch (e) {}
  HR.sum = 0; HR.n = 0; HR.max = 0;
  if (!ctl.ready || run.w) return;
  Object.assign(run, { w, idx: 0, segT: 0, total: 0, dist: 0, dplus: 0, paused: false, adjS: 0, adjI: 0, cd: -1, kmSaid: 0, kmT: 0, waterSaid: 0, unfocus: false, halfSaid: false, fiveSaid: false, preI: -1, preS: -1, ivAdj: 0, ivPk: 0, ivEval: null });
  Voice.unlock(); partial = null; showPartial(); recStart();
  wake(true); render(); renderAll();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  queue.push(async () => { toast('Démarrage du tapis… tiens-toi prêt.'); await startBelt(); const s = curSeg(); await setTarget(segSpeed(s), segInc(s)); lastT = performance.now(); run.wasRunning = true; safe(() => Voice.ok() && Voice.say(segSpeech(s, true))); });
}
/* ---------- Séance faite sans tapis connecté (dehors, autre tapis…) ----------
   À la fin, on demande si elle doit compter. Si oui : historique, séance cochée au programme, XP et bourse de carrière.
   La distance et le D+ viennent du plan (aucune mesure) : ils ne servent ni aux allures, ni au pilote auto, ni aux records, ni à Strava. */
function askSaveUntethered(w, res) {
  let sh = $('untSheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'untSheet'; sh.className = 'sheet'; sh.innerHTML = '<div class="sheetBox" id="untBox"></div>'; document.body.appendChild(sh); }
  const inPlan = w.id && /^(tq|gp|ai)-/.test(w.id);
  $('untBox').innerHTML = `<h3 style="margin:0 0 6px">Enregistrer cette séance ?</h3>
    <p class="hint" style="margin:0 0 10px">Aucun tapis n'était connecté. Si tu l'as vraiment faite (dehors ou sur un autre tapis), elle peut compter${inPlan ? ', et la séance sera cochée au programme' : ''}.</p>
    <div class="stats" style="margin-bottom:10px"><b>${esc(w.name)}</b><br>${fmtDur(res.sec)}, environ ${fmt1(toDisp(res.km))} ${uD()} et ${res.dplus} m de D+ selon le plan</div>
    <label style="display:block;font-size:14px;margin-bottom:12px">Distance réelle, si tu la connais (${uD()})<input id="untKm" type="number" inputmode="decimal" step="0.01" min="0" placeholder="${fmt1(toDisp(res.km))}" style="width:100%;margin-top:4px"></label>
    <div class="row" style="gap:8px"><button class="primary" id="untYes">Enregistrer</button><button id="untNo">Ne pas enregistrer</button></div>`;
  sh.classList.remove('hide');
  $('untNo').onclick = () => sh.classList.add('hide');
  $('untYes').onclick = () => {
    const v = parseFloat(String($('untKm').value).replace(',', '.')), km = v > 0 ? +(isMph() ? v * 1.609344 : v).toFixed(2) : res.km;
    const date = new Date().toISOString(), hist = store.get('history', []);
    if (inPlan) { done[w.id] = date; store.set('done', done); }
    hist.unshift({ date, id: w.id || null, name: w.name, sec: res.sec, km, dplus: res.dplus, est: true }); store.set('history', hist.slice(0, 300));
    sh.classList.add('hide'); toast('✓ « ' + w.name + ' » enregistrée.', 5000);
    UNT_SAVE = true; try { safe(() => crTrainSync()); } finally { UNT_SAVE = false; } // bourse d'entraînement versée tout de suite
    safe(() => afterActivity(true)); renderAll();
  };
}
function endWorkout(ok) {
  const was3D = w3.on, w = run.w; clearResume(); run.w = null; run.paused = false; wake(false);
  queue.push(() => stopBelt(false));
  endWorkout3D(ok);
  if (ok && w) {
    safe(() => Voice.say('Bravo ! Séance terminée. ' + sayNum(toDisp(run.dist)) + (isMph() ? ' milles' : (toDisp(run.dist) >= 2 ? ' kilomètres' : ' kilomètre')) + ' en ' + sayDur(run.total) + '.', true));
    const demo = isDemo(), h = store.get('history', []);
    const res = { sec: Math.round(run.total), km: +run.dist.toFixed(2), dplus: Math.round(run.dplus), demo, recs: [], pts: REC.pts.slice() };
    const prev = h.find(x => (w.id && x.id === w.id) || x.name === w.name);
    if (h.length >= 3 && !w.bike) try { const r = recordsOf(h); if (res.km > r.km.km) res.recs.push('plus longue distance'); if (res.dplus > r.dplus.dplus && res.dplus >= 50) res.recs.push('plus gros D+'); if (res.sec > r.sec.sec) res.recs.push('plus long effort'); } catch (e) {}
    if (demo && run.total >= 120) askSaveUntethered(w, res); // sans tapis : on demande à la fin si la séance doit compter
    if (!demo) {
      if (w.id && /^(tq|gp|ai)-/.test(w.id)) { done[w.id] = new Date().toISOString(); store.set('done', done); }
      res.date = new Date().toISOString();
      h.unshift({ date: res.date, id: w.id || null, name: w.name, sec: res.sec, km: res.km, dplus: res.dplus, hr: HR.n ? Math.round(HR.sum / HR.n) : undefined, bike: w.bike ? 1 : undefined, w: w.bike ? bikeAvgW() : undefined }); store.set('history', h.slice(0, 300));
      safe(() => recSave(res.date, run.total, run.dist * 1000, run.dplus));
      if (!w.bike) safe(() => { res.calib = hrCalibrate(w, res.pts); if (res.calib && res.calib.items) { hrCalibApply(res.calib); const ch = res.calib.items.filter(x => Math.abs(x.f - 1) >= 0.005); if (ch.length && was3D) toast('❤ Allures ajustées selon ton pouls : ' + ch.map(x => HRZ[x.k].nm + ' ' + fmt1(toDisp(x.from)) + ' → ' + fmt1(toDisp(x.to))).join(', '), 8000); } });
      safe(afterActivity);
    }
    toast('Bravo ! « ' + w.name + ' » terminé : ' + fmt1(toDisp(run.dist)) + ' ' + uD() + ', D+ ' + Math.round(run.dplus) + ' m.', 7000);
    // le bilan s'ouvre seulement une fois la courroie arrêtée : le bouton STOP reste visible pendant le ralentissement
    if (!was3D) { const t0 = Date.now(), iv = setInterval(() => { if (run.w || Date.now() - t0 > 30000) return clearInterval(iv); if (!(ctl.actual > 0)) { clearInterval(iv); showEndSheet(w, res, prev); } }, 400); }
  }
  render(); renderAll();
}

/* ---------- Intervalles guidés par le pouls ----------
   Une répétition = segment rapide de 45 s à 7 min. On note le pouls maximal de la répétition
   (jusqu'à 20 s après, le cœur réagit en retard). S'il reste nettement sous ton seuil, les répétitions
   suivantes accélèrent de 0,3 km/h (au plus +1 km/h) ; s'il le dépasse nettement, elles ralentissent. */
function isRep(s) { if (!s || s.d < 45 || s.d > 420) return false; const p = settings.p; return s.s >= Math.min(p.tempo, p.inter) * 0.95; }
function ivTick() {
  if (ctl.bike) return;
  const cap = hrCfg().cap, b = hrNow(); if (!cap || !b || hrCfg().auto === false) return;
  const s = curSeg();
  if (isRep(s)) { if (run.ivSeg !== run.idx) { run.ivSeg = run.idx; run.ivPk = 0; } run.ivPk = Math.max(run.ivPk, b); return; }
  if (run.ivSeg === run.idx - 1 && run.ivPk && !run.ivEval) run.ivEval = { until: run.total + 20, pk: run.ivPk, seg: run.ivSeg };
  const E = run.ivEval; if (!E) return;
  E.pk = Math.max(E.pk, b);
  if (run.total < E.until) return;
  run.ivEval = null; run.ivSeg = -9;
  const more = run.w.segs.slice(run.idx).some(isRep); if (!more) return;
  const r = E.pk / cap, old = run.ivAdj || 0;
  if (r < 0.95 && old < 1) run.ivAdj = +(old + 0.3).toFixed(1);
  else if (r > 1.05 && old > -1.5) run.ivAdj = +(old - 0.3).toFixed(1);
  if (run.ivAdj !== old) { const up = run.ivAdj > old; log('intervalles : pouls max ' + E.pk + ' bpm (' + Math.round(r * 100) + ' % du seuil) → répétitions ' + (up ? '+' : '') + (run.ivAdj - old).toFixed(1) + ' km/h');
    toast('❤ Pouls max ' + E.pk + ' bpm sur la répétition : les prochaines ' + (up ? 'accélèrent' : 'ralentissent') + ' de 0,3 km/h.', 6000);
    safe(() => Voice.ok() && Voice.say(up ? 'Ton pouls est bas. Les prochaines répétitions seront un peu plus rapides.' : 'Ton pouls est haut. Les prochaines répétitions seront un peu plus lentes.', true)); }
}

/* ---------- Anticipation des efforts courts ----------
   Le tapis met du temps à monter (≈ 0,5 %/s) et à accélérer. Avant un effort plus pentu ou plus rapide,
   on envoie la pente puis la vitesse un peu avant la fin du segment en cours, pour que l'effort se fasse
   vraiment à la bonne pente du début à la fin. La vitesse de montée du tapis est mesurée et retenue. */
const PRE = { rate: () => { const r = store.get('incRate', 0.5); return Math.max(0.2, Math.min(2, r || 0.5)); }, acc: 0.8, meas: null };
function preposition() {
  const cur = curSeg(), nx = run.w.segs[run.idx + 1]; if (!cur || !nx) return;
  const left = cur.d - run.segT, iN = segInc(nx), iC = segInc(cur), sN = segSpeed(nx), sC = segSpeed(cur);
  if (iN - iC >= 1 && run.preI !== run.idx) {
    const lead = Math.min(45, cur.d * 0.6, (iN - Math.max(0, ctl.incline || iC)) / PRE.rate() + 1.5);
    if (left <= lead) { run.preI = run.idx; queue.push(() => setTarget(null, iN)); PRE.meas = { t: performance.now(), from: ctl.incline || 0, to: clampI(iN) }; safe(() => Voice.ok() && Voice.say('On monte la pente pour le prochain effort', true)); }
  }
  if (sN - sC >= 1.5 && run.preS !== run.idx) {
    const lead = Math.min(10, cur.d * 0.3, (sN - (ctl.speed || sC)) / PRE.acc + 0.5);
    if (left <= lead) { run.preS = run.idx; queue.push(() => setTarget(sN, null)); }
  }
  // mesure de la vitesse réelle de montée de l'inclinaison
  const m = PRE.meas; if (m) { const dt = (performance.now() - m.t) / 1000;
    if (Math.abs((ctl.incline || 0) - m.to) <= 0.3) { if (dt > 1.5 && m.to - m.from >= 2) { const r = (m.to - m.from) / dt, old = store.get('incRate', 0.5); store.set('incRate', +(old * 0.6 + r * 0.4).toFixed(3)); log('inclinaison : ' + r.toFixed(2) + ' %/s mesurés'); } PRE.meas = null; }
    else if (dt > 60) PRE.meas = null; }
}
// pente visée maintenant (tient compte d'une montée déjà anticipée)
function incNow() { const s = curSeg(); return run.preI === run.idx && run.w.segs[run.idx + 1] ? segInc(run.w.segs[run.idx + 1]) : segInc(s); }
function tick() {
  // si la page a été mise en arrière-plan, le tapis a continué : on rattrape le temps écoulé
  const now = performance.now(), raw = (now - lastT) / 1000, dt = ctl.mode === 2 ? Math.min(raw, 4 * 3600) : Math.min(2, raw); lastT = now;
  if (raw > 3 && ctl.mode === 2) log('rattrapage de ' + Math.round(raw) + ' s');
  if (race.active) { raceTick(dt); render(); return; }
  if (run.w && ctl.speed > 0) { const dk = ctl.speed * dt / 3600; run.dist += dk; run.dplus += dk * 10 * Math.max(0, ctl.incline); }
  if (run.w) {
    const running = ctl.mode === 2 && ctl.owned;
    if (running && !run.paused) {
      run.segT += dt; run.total += dt; safe(() => recTick(run.total, run.dist * 1000, run.dplus));
      let changed = false;
      while (run.w && run.segT >= curSeg().d) {
        run.segT -= curSeg().d; run.idx++; changed = true;
        if (run.idx >= run.w.segs.length) { endWorkout(true); return; }
      }
      if (changed) { const n = curSeg(); run.spdT = performance.now(); queue.push(() => setTarget(segSpeed(n), segInc(n))); beep(); if (dt <= 2.5) safe(() => Voice.ok() && Voice.say((run.idx === run.w.segs.length - 1 ? 'Dernier segment. ' : '') + segSpeech(n), true)); }
      safe(() => preposition());
      safe(() => ivTick());
      safe(() => typeof hzTick === 'function' && hzTick(dt)); // pouls cible
      safe(() => workoutCues(dt));
      safe(() => { hrSimTick(dt); const ha = hrGovern(dt, 'run'); if (ha !== (run.hrAdj || 0) && (ha < (run.hrAdj || 0) || performance.now() - (run.spdT || 0) > SPEED_GAP * 1000)) { run.hrAdj = ha; run.spdT = performance.now(); const s = curSeg(); if (s) queue.push(() => setTarget(segSpeed(s), null)); } });
    } else if (run.wasRunning && !running && !run.paused && queue.length === 0) {
      run.paused = true; log('tapis arrêté depuis la console ou la clé de sécurité'); toast("Le tapis s'est arrêté. Entraînement en pause.", 5000);
    }
  }
  workout3DTick();
  safe(saveResume);
  render();
}
/* ---------- Reprise après une fermeture imprévue de la page ---------- */
let resumeT = 0;
function saveResume() {
  if (!run.w || isDemo()) return; // une séance en 3D reprend en vue normale
  const now = Date.now(); if (now - resumeT < 5000) return; resumeT = now;
  store.set('resume', { w: run.w, idx: run.idx, segT: Math.round(run.segT), total: Math.round(run.total), dist: run.dist, dplus: run.dplus, adjS: run.adjS, adjI: run.adjI, t: now });
}
function clearResume() { if (store.get('resume', null)) store.set('resume', null); }
function pendingResume() { const r = store.get('resume', null); if (!r || !r.w || !r.w.segs || Date.now() - r.t > 45 * 60 * 1000 || r.idx >= r.w.segs.length) return null; return r; }
function resumeWorkout() {
  const r = pendingResume(); if (!r || run.w || race.active || !ctl.ready) return;
  clearResume();
  startWorkout(r.w);
  Object.assign(run, { idx: r.idx, segT: r.segT, total: r.total, dist: r.dist, dplus: r.dplus, adjS: r.adjS || 0, adjI: r.adjI || 0, kmSaid: Math.floor(toDisp(r.dist)), kmT: r.total, halfSaid: true, preI: -1, preS: -1, ivAdj: r.ivAdj || 0, ivPk: 0, ivEval: null });
  render();
}
function render() {
  $('vSpeed').textContent = fmt1(toDisp(ctl.speed || 0));
  $('vInc').textContent = fmt1(ctl.incline);
  { const v = ctl.speed || 0; $('vPace').textContent = v >= 3 ? '· ' + paceTxt(3600, v) : ''; }
  $('vTime').textContent = fmtTime(run.total);
  $('vDist').textContent = toDisp(run.dist).toFixed(2);
  $('vDplus').textContent = Math.round(run.dplus) + ' m';
  const s = curSeg();
  if (run.w && s) {
    const remain = run.w.segs.slice(run.idx).reduce((a, x) => a + x.d, 0) - run.segT;
    $('segName').textContent = (run.paused ? '⏸ En pause · ' : '') + run.w.name + ' · ' + (run.idx + 1) + '/' + run.w.segs.length + ' · fin dans ' + fmtTime(remain);
    $('segLabel').textContent = s.n || '';
    $('segLeft').textContent = fmtTime(s.d - run.segT); $('segLeft').classList.toggle('soon', s.d - run.segT <= 5.5 && !!run.w.segs[run.idx + 1]);
    $('segTarget').innerHTML = fmt1(toDisp(clampS(segSpeed(s)))) + ' ' + uS() + '<br>' + fmt1(clampI(segInc(s))) + ' %' + (typeof hrLine === 'function' ? hrLine() : '');
    $('segBar').style.width = (100 * run.segT / s.d) + '%';
    const n = run.w.segs[run.idx + 1];
    $('segNext').textContent = n ? 'Ensuite : ' + (n.n ? n.n + ', ' : '') + fmtTime(n.d) + ' à ' + fmt1(toDisp(clampS(n.s + run.adjS))) + ' ' + uS() + ', ' + fmt1(clampI(n.i + run.adjI)) + ' %' : 'Dernier segment';
    $('prof').innerHTML = profileHTML(run.w.segs, run.idx);
    safe(() => { // panneau « À venir » (iPad à l'horizontale)
      const tot = run.w.segs.reduce((a, x) => a + x.d, 0), pct = Math.min(100, 100 * (tot - remain) / tot);
      let at = s.d - run.segT; const nx = [];
      for (let k = run.idx + 1; k < run.w.segs.length && nx.length < 4; k++) { const x = run.w.segs[k]; nx.push(`<div><span>dans ${fmtTime(at)}</span><b>${esc(x.n || 'Segment ' + (k + 1))}</b><span>${fmtTime(x.d)} · ${fmt1(toDisp(clampS(segSpeed(x))))} ${uS()} · ${fmt1(clampI(segInc(x)))} %</span></div>`); at += x.d; }
      const more = run.w.segs.length - run.idx - 1 - nx.length;
      $('upNext').innerHTML = `<div class="l">Séance · ${Math.round(pct)} % · reste ${fmtTime(remain)}</div><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>${nx.length ? '<div class="l" style="margin-top:12px">À venir</div>' + nx.join('') + (more > 0 ? `<div class="more">+ ${more} autre${more > 1 ? 's' : ''} segment${more > 1 ? 's' : ''}</div>` : '') : '<div class="more">Dernier segment : tiens bon !</div>'}`;
      $('upNext2').innerHTML = $('upNext').innerHTML;
    });
    $('btnPause').textContent = run.paused ? '▶ Reprendre' : 'Pause'; $('btnPause').classList.toggle('primary', run.paused);
  } else {
    $('segName').textContent = ctl.ready ? "Choisis la séance du jour plus bas" : 'Aucun entraînement';
    $('upNext').innerHTML = ''; $('upNext2').innerHTML = ''; $('segLabel').textContent = ''; $('segLeft').textContent = '–'; $('segLeft').classList.remove('soon'); $('segTarget').textContent = ''; $('segBar').style.width = 0; $('segNext').textContent = ''; $('prof').innerHTML = '';
    $('btnPause').textContent = 'Pause'; $('btnPause').classList.remove('primary');
  }
  document.body.classList.toggle('focus', !!run.w && !run.unfocus);
  document.body.classList.toggle('idle', !run.w && !(ctl.mode === 2 || ctl.mode === 3) && !(ctl.speed > 0));
  $('connHint').classList.toggle('hide', !!ctl.ready);
  const idle = !run.w && ctl.ready && !!$('todayBox').innerHTML;
  $('todayBox').classList.toggle('hide', !idle); document.querySelector('#live .seg').classList.toggle('hide', idle);
  document.querySelector('#live .ctrl').classList.toggle('hide', idle); $('pauseRow').classList.toggle('hide', idle);
  $('btnFocus').classList.toggle('hide', !run.w); $('btnFocus').textContent = run.unfocus ? 'Agrandir l\'affichage' : 'Afficher le programme et les onglets';
  $('btnPause').disabled = !run.w || !ctl.ready; $('btnSkip').disabled = !run.w || !ctl.ready || run.paused;
  for (const id of ['spDown', 'spUp', 'inDown', 'inUp']) $(id).disabled = !run.w || run.paused || !ctl.ready;
  if (ctl.lim) $('sLimits').textContent = fmt1(toDisp(ctl.lim.minS)) + '–' + fmt1(toDisp(ctl.lim.maxS)) + ' ' + uS() + ', ' + ctl.lim.minI + '–' + ctl.lim.maxI + ' %';
}
$('btnConnect').onclick = () => { if (!navigator.bluetooth) { toast("Ce navigateur ne gère pas le Bluetooth. Sur iPhone/iPad, ouvre cette page dans l'app Bluefy.", 8000); return; } connect(false); };
$('btnDemo').onclick = () => connect(true);
/* ---------- Zone de connexion : tapis et ceinture cardio, avant et après la connexion ---------- */
function renderSetup() {
  const tm = $('sbTm'), hr = $('sbHr'); if (!tm) return;
  tm.textContent = ctl.ready ? (($('statusTx') || {}).textContent || 'Connecté') + (ctl.t && ctl.t.dev && ctl.t.dev.name ? ' · ' + ctl.t.dev.name : '') : ctl.lost ? 'Reconnexion…' : 'Pas connecté';
  $('sbTmBtn').textContent = ctl.ready ? 'Changer' : 'Connecter';
  const last = gstore.get('hrLast', null);
  hr.textContent = HR.dev ? (HR.bpm ? 'Connectée · ' + HR.bpm + ' bpm' : 'Connectée · en attente du pouls') : 'Pas connectée' + (last && last.name ? ' · dernière : ' + last.name : '');
  $('sbHrBtn').textContent = HR.dev ? 'Reconnecter' : 'Connecter';
  $('sbTry').classList.toggle('hide', !(ctl.ready && ctl.t && ctl.t.real && !ctl.t.ro && !run.w && !gstore.get('tmTried:' + (ctl.t.name || ''), false)));
}
$('sbTmBtn').onclick = () => {
  if (!ctl.ready) { $('connectCard').classList.remove('hide'); $('connectCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (run.w || race.active) return toast('Termine la séance avant de changer de tapis.');
  if (confirm('Changer de tapis ? La page va se recharger (rien n\'est perdu).')) location.reload();
};
$('sbHrBtn').onclick = () => connectHR();
$('sbTryGo').onclick = e => { e.preventDefault(); if (run.w || race.active || !ctl.ready) return; gstore.set('tmTried:' + (ctl.t.name || ''), true); startWorkout(PRESETS[0]); safe(renderSetup); };
$('sbHrSet').onclick = e => { e.preventDefault(); document.querySelector('#tabs button[data-t=set]').click(); setTimeout(() => $('hrCard').scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
setInterval(() => safe(renderSetup), 2000); safe(renderSetup);
{ const noBt = () => { if (navigator.bluetooth) return false; toast("Ce navigateur ne gère pas le Bluetooth. Sur iPhone/iPad, ouvre cette page dans l'app Bluefy.", 8000); return true; };
  $('btnConnectAny').onclick = () => { if (!noBt()) connect('ble'); };
  $('btnFoot').onclick = () => { if (!noBt()) connect('foot'); };
  $('btnCompat').onclick = e => { e.preventDefault(); showTmCompat(); };
  // le dernier type de tapis utilisé passe en premier
  safe(() => { const last = gstore.get('tmLast', 'ifit'), box = $('tmBtns'), row = box.querySelector('[data-tm="' + last + '"]'); if (row && last !== 'ifit') { box.querySelectorAll('button').forEach(b => b.classList.remove('primary')); row.querySelector('button').classList.add('primary'); box.prepend(row); box.querySelectorAll('.row').forEach((r, k) => r.style.marginTop = k ? '10px' : '0'); } }); }
{ const chSave = () => { settings.chirp = { sp: $('chSp').value, inc: +$('chInc').value }; store.set('settings', settings); };
  $('btnAudioOpen').onclick = () => { const c = settings.chirp || {}; $('chSp').value = c.sp || 'mph10'; $('chInc').value = String(c.inc || 10); $('audioBox').classList.toggle('hide'); Chirp.unlock(); };
  $('chSp').onchange = chSave; $('chInc').onchange = chSave;
  $('chT1').onclick = () => { chSave(); Chirp.unlock(); Chirp.send(5, 0, 'test'); toast('Signal envoyé : 5 km/h (3,1 mi/h), 0 %'); };
  $('chT2').onclick = () => { chSave(); Chirp.unlock(); Chirp.send(6.5, 3, 'test'); toast('Signal envoyé : 6,5 km/h (4,0 mi/h), 3 %'); };
  $('chT3').onclick = () => { chSave(); Chirp.unlock(); Chirp.send(4, 1, 'test'); toast('Signal envoyé : 4 km/h (2,5 mi/h), 1 %'); };
  $('btnAudio').onclick = () => { chSave(); Chirp.unlock(); connect('audio'); }; }
let partial = null;
function showPartial() {
  const b = $('partialBox'); if (!partial || run.w) { b.classList.add('hide'); return; }
  b.className = 'endNote'; b.innerHTML = `Séance arrêtée : ${fmtTime(partial.sec)} · ${fmt1(toDisp(partial.km))} ${uD()} · D+ ${partial.dplus} m.<div class="row" style="margin-top:8px"><button id="pSave">Garder au journal</button><button id="pDrop">Non merci</button></div>`;
  $('pSave').onclick = () => { const h = store.get('history', []); h.unshift(partial); store.set('history', h.slice(0, 300)); safe(() => recSave(partial.date, partial.sec, partial.km * 1000, partial.dplus)); partial = null; showPartial(); toast('Séance partielle ajoutée au journal.'); };
  $('pDrop').onclick = () => { partial = null; showPartial(); };
}
$('btnStop').onclick = () => { try { partial = run.w && run.total >= 120 && !isDemo() ? { date: new Date().toISOString(), id: run.w.id || null, name: run.w.name + (run.w.id === 'p-free' ? '' : ' (partielle)'), sec: Math.round(run.total), km: +run.dist.toFixed(2), dplus: Math.round(run.dplus) } : null; } catch (e) { partial = null; } if (run.w) { run.w = null; run.paused = false; wake(false); toast('Entraînement arrêté.'); } queue.length = 0; queue.push(() => stopBelt(false)); render(); renderAll(); try { clearResume(); showPartial(); } catch (e) {} };
$('btnPause').onclick = () => {
  if (!run.w) return;
  if (!run.paused) { run.paused = true; queue.push(() => stopBelt(true)); }
  else { run.paused = false; run.wasRunning = false; queue.push(async () => { if (!await waitBeltStill(() => run.w && !run.paused)) return; await startBelt(); const s = curSeg(); await setTarget(segSpeed(s), segInc(s)); lastT = performance.now(); run.wasRunning = true; }); }
  render();
};
$('btnFocus').onclick = () => { run.unfocus = !run.unfocus; render(); if (!run.unfocus) window.scrollTo({ top: 0, behavior: 'smooth' }); };
$('btnSkip').onclick = () => { if (run.w) run.segT = curSeg().d; };
const nudge = (ds, di) => { if (!run.w) return; run.adjS += ds; run.adjI += di; const s = curSeg(); queue.push(() => setTarget(run.preS === run.idx && run.w.segs[run.idx + 1] ? segSpeed(run.w.segs[run.idx + 1]) : segSpeed(s), incNow())); render(); };
$('spUp').onclick = () => nudge(settings.stepKmh, 0); $('spDown').onclick = () => nudge(-settings.stepKmh, 0);
$('inUp').onclick = () => nudge(0, 1); $('inDown').onclick = () => nudge(0, -1);
$('btnCopyLog').onclick = async () => { try { await navigator.clipboard.writeText(logLines.join('\n')); toast('Journal copié.'); } catch (e) { toast('Copie impossible : sélectionne le texte à la main.'); } };
// après une pause, la courroie met quelques secondes à s'immobiliser : on attend avant de relancer (sinon le tapis refuse)
// stillWanted() est revérifié après l'attente : si STOP ou Pause a été touché entre-temps, on ne relance pas
async function waitBeltStill(stillWanted) {
  if (ctl.actual > 0) {
    toast('La courroie ralentit… reprise dans un instant.', 3000);
    for (let k = 0; k < 60 && ctl.actual > 0 && stillWanted(); k++) { await sleep(250); await poll(); }
  }
  return !!stillWanted();
}
let actx;
function beep() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); [0, .18].forEach(t => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.value = .15; o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + .12); }); } catch (e) {} }
let wl = null;
async function wake(on) { try { if (on && navigator.wakeLock) wl = await navigator.wakeLock.request('screen'); else if (wl) { await wl.release(); wl = null; } } catch (e) {} }
// l'écran se rallume après un passage en arrière-plan : on redemande à le garder allumé
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (run.w || (typeof race !== 'undefined' && race.active))) wake(true); });

/* PeakRun · Bluetooth : transport, contrôleur FitPro, reconnexion, autres tapis */
/* ---------------- Bluetooth + contrôleur ---------------- */
/* ---------------- Transport Bluetooth (réel ou démo) ---------------- */
const SVC = '00001533-1412-efde-1523-785feabcd123', WR = '00001534-1412-efde-1523-785feabcd123', NT = '00001535-1412-efde-1523-785feabcd123';
class BleTransport {
  async open(onChunk, onGone) {
    const dev = this.dev || await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [SVC] }); // appareil déjà choisi par la détection automatique, sinon on demande
    this.dev = dev; dev.addEventListener('gattserverdisconnected', onGone);
    log('Appareil : ' + (dev.name || '(sans nom)'));
    const srv = await dev.gatt.connect();
    let svc;
    try { svc = await srv.getPrimaryService(SVC); } catch (e) { throw new Error("Ce n'est pas un tapis iFit (service FitPro absent). Choisis l'appareil qui commence souvent par « I_TL », ou essaie « Autre tapis Bluetooth »."); }
    this.onChunk = onChunk; await this.bind(svc);
  }
  async bind(svc) {
    this.w = await svc.getCharacteristic(WR); this.n = await svc.getCharacteristic(NT);
    this.n.addEventListener('characteristicvaluechanged', e => this.onChunk(Array.from(new Uint8Array(e.target.value.buffer))));
    await this.n.startNotifications();
  }
  // reconnexion au même tapis, sans repasser par la liste des appareils
  async reopen() { const srv = this.dev.gatt.connected ? this.dev.gatt : await this.dev.gatt.connect(); await this.bind(await srv.getPrimaryService(SVC)); }
  async write(chunk) { const b = new Uint8Array(chunk); if (this.w.writeValueWithResponse) await this.w.writeValueWithResponse(b); else await this.w.writeValue(b); }
  close() { try { this.dev && this.dev.gatt.disconnect(); } catch (e) {} }
}
/* Tapis simulé : répond comme une console FitPro, pour le mode démo */
class DemoTransport {
  async open(onChunk) {
    this.cb = onChunk; this.f = { 0: 0, 1: 0, 12: 1, 16: 0, 108: 0, 95: 0 }; this.buf = []; this.need = 0;
    const H = s => s.match(/../g).map(x => parseInt(x, 16));
    this.fix = { 0x81: H('041d810254010100000000000fdbfffbdbfcfbfb0ce71f00c0d71818bc'), 0x82: H('04218202640001b928000056ef0600420022e8030024f400f401000001020000d8'), 0x84: H('041c840254f900302e312e30363132323031372e30393038012a0370') };
    // corrige les sommes de contrôle des trames de démo
    for (const k in this.fix) { const f = this.fix[k]; f[f.length - 1] = f.slice(0, -1).reduce((a, b) => (a + b) & 255, 0); }
    this.timer = setInterval(() => { const t = this.f[12] === 2 ? this.f[0] : 0; this.f[16] += Math.sign(t - this.f[16]) * Math.min(Math.abs(t - this.f[16]), 40); }, 200);
    if (!this.real) log('Mode démo : tapis simulé');
  }
  async write(chunk) {
    await sleep(15);
    if (chunk[0] === 0xfe) { this.buf = []; this.need = chunk[2]; return; }
    this.buf.push(...chunk.slice(2, 2 + chunk[1]));
    if (this.buf.length < this.need) return;
    const fr = this.buf.slice(4), op = fr[2], c = fr.slice(3, -1); let rep;
    if (this.fix[op]) rep = this.fix[op];
    else if (op === 2 && c[0] === 0) {
      const ids = []; const n = c[1]; for (let b = 0; b < n; b++) for (let i = 0; i < 8; i++) if (c[2 + b] & (1 << i)) ids.push(b * 8 + i);
      const lim = { ...(this.lim || { 27: 1000, 28: 0, 30: 1609, 31: 80 }), 12: this.f[12] }; // un vrai tapis non FitPro fournit ses propres limites
      const out = [2]; const SZ = { 12: 1, 36: 1, 95: 1, 96: 1, 100: 1, 108: 1, 4: 4, 10: 4, 20: 4, 21: 4, 69: 4, 70: 4, 75: 4, 76: 4 };
      for (const id of ids) { const sz = SZ[id] || 2; const v = id in lim ? lim[id] : (this.rd ? this.rd(id) : (this.f[id] || 0)); for (let i = 0; i < sz; i++) out.push((v >> (8 * i)) & 255); }
      rep = FitPro.command(4, 2, out);
    } else if (op === 2) {
      const n = c[0], ids = []; for (let b = 0; b < n; b++) for (let i = 0; i < 8; i++) if (c[1 + b] & (1 << i)) ids.push(b * 8 + i);
      let o = 1 + n; const SZ1 = [12, 95, 108];
      for (const id of ids) { const sz = SZ1.includes(id) ? 1 : 2; let v = 0; for (let i = 0; i < sz; i++) v |= c[o++] << (8 * i); this.f[id] = v; }
      if (this.f[12] === 4) this.f[0] = 0;
      rep = FitPro.command(4, 2, []); rep = [4, 5, 2, 2, (4 + 5 + 2 + 2) & 255];
    } else rep = FitPro.command(4, op, [2]);
    // réponse en morceaux, comme la console
    const p = [1, 4, 2, rep.length, ...rep], cnt = Math.ceil(p.length / 18);
    const chunks = [[0xfe, 2, p.length, cnt + 1]];
    for (let i = 0, pos = 0; pos < p.length; i++) { const r = p.length - pos, k = Math.min(18, r); const ch = [r <= 18 ? 0xff : i, k, ...p.slice(pos, pos + k)]; while (ch.length < 20) ch.push(0); chunks.push(ch); pos += k; }
    setTimeout(() => chunks.forEach(ch => this.cb(ch)), 25);
  }
  close() { clearInterval(this.timer); }
}

/* ---------------- Câble audio (vieux tapis iFit à « chirps ») ----------------
   Les anciens tapis iFit (avant le Bluetooth) changent vitesse et inclinaison quand on joue dans leur prise audio
   un signal codé : 3 octets (vitesse, inclinaison, somme), chaque octet = « 01 » + 8 bits du poids faible au fort,
   un bit = 88 échantillons à 44,1 kHz (1 = 4 périodes d'un son à ~2 kHz, 0 = silence), trame jouée 2 fois.
   La console ne répond rien : on simule une console FitPro (comme la démo) et on traduit chaque consigne en signal. */
const Chirp = {
  cfg() { const c = (typeof settings !== 'undefined' && settings.chirp) || {}; return { sp: c.sp || 'mph10', inc: c.inc || 10 }; },
  bits(v) { let s = '01'; for (let i = 0; i < 8; i++) { s += (v & 1) ? '1' : '0'; v >>= 1; } return s; },
  frame(x, y) { return this.bits(x) + this.bits(y) + this.bits((x + y) & 255); },
  wav(x, y) {
    const f = this.frame(x, y), seq = [];
    for (let r = 0; r < 2; r++) { seq.push(...f); for (let k = 0; k < 18; k++) seq.push('0'); }
    const pre = 2205, n = pre + seq.length * 88, d = new Uint8Array(44 + n), v = new DataView(d.buffer), w = (o, s) => [...s].forEach((ch, i) => d[o + i] = ch.charCodeAt(0));
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 44100, true); v.setUint32(28, 44100, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    let p = 44; for (let i = 0; i < pre; i++) d[p++] = 128;
    for (const b of seq) for (let j = 0; j < 88; j++) d[p++] = b === '1' ? Math.round(128 + 127 * Math.sin(Math.PI * (j % 22) / 11)) : 128;
    return URL.createObjectURL(new Blob([d], { type: 'audio/wav' }));
  },
  // km/h et % -> valeurs envoyées à la console
  enc(kmh, inc) {
    const c = this.cfg();
    const x = c.sp === 'kmh10' ? Math.round(kmh * 10) : Math.round(kmh / 1.609344 * 10);
    return [Math.max(0, Math.min(255, x)), Math.max(0, Math.min(255, Math.round(Math.max(0, inc) * c.inc)))];
  },
  el: null, last: 0, timer: null, want: null, prevUrl: null,
  unlock() { if (!this.el) { this.el = new Audio(); this.el.preload = 'auto'; } this.el.src = this.wav(0, 0); this.el.volume = 1; return this.el.play().catch(() => {}); },
  send(kmh, inc, why) {
    this.want = [kmh, inc, why];
    const wait = Math.max(0, 1300 - (Date.now() - this.last));
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), wait);
  },
  flush() {
    if (!this.want) return; const [kmh, inc, why] = this.want; this.want = null; this.last = Date.now();
    const [x, y] = this.enc(kmh, inc); if (!this.el) this.el = new Audio();
    const url = this.wav(x, y); this.el.src = url; this.el.volume = 1;
    this.el.play().catch(e => log('câble audio : lecture refusée (' + (e && e.message || e) + ')'));
    if (this.prevUrl) URL.revokeObjectURL(this.prevUrl); this.prevUrl = url;
    log('câble audio → ' + kmh.toFixed(1) + ' km/h, ' + inc.toFixed(1) + ' % (codes ' + x + ', ' + y + ')' + (why ? ' · ' + why : ''));
  }
};
class AudioTransport extends DemoTransport {
  async open(onChunk) { await super.open(onChunk); this.audio = true; this.prev = { s: -1, i: -1, m: 1 }; log('Câble audio : console iFit à « chirps » (aucun retour du tapis)'); }
  async write(chunk) {
    await super.write(chunk);
    const s = this.f[0] / 100, i = FitPro.signedHundredths(this.f[1] || 0), m = this.f[12], p = this.prev;
    if (m === 2 && (s !== p.s || i !== p.i || p.m !== 2)) Chirp.send(s, i);
    else if ((m === 3 || m === 4) && p.m === 2) { Chirp.send(Math.max(1.6, (ctl.lim && ctl.lim.minS) || 1.6), 0, 'arrêt demandé'); toast('Câble audio : le tapis ne peut pas s\'arrêter tout seul. Appuie sur STOP sur la console.', 9000); }
    this.prev = { s, i, m };
  }
}

/* ---------------- Contrôleur FitPro ---------------- */
const ctl = { t: null, asm: new FitPro.Assembler(), pending: null, ready: false, failed: false, armed: false, owned: false,
  lim: null, mode: 0, target: 0, actual: 0, incline: 0, unlock: null, info: {} };
function onChunk(c) {
  const fr = ctl.asm.append(c);
  if (!fr.length || !ctl.pending) return;
  const p = ctl.pending;
  if ((fr[0] !== 4 && !(ctl.bike && FP_DEVS.includes(fr[0]))) || fr[2] !== p.op) return;
  if (p.isWrite && fr.length !== 5) return; // une ancienne réponse de lecture ne compte pas comme accusé d'écriture
  ctl.pending = null; clearTimeout(p.to); p.res(fr);
}
async function tx(device, op, content = [], isWrite = false, label = '') {
  if (ctl.failed) throw new Error('arrêté');
  const chunks = FitPro.encode(FitPro.command(device, op, content));
  if (!chunks.length) throw new Error('trame invalide');
  const pr = new Promise((res, rej) => { ctl.pending = { op, isWrite, res, rej, to: setTimeout(() => { ctl.pending = null; rej(new Error('délai dépassé (' + label + ')')); }, 5000) }; });
  if (label) log('>> ' + label + ' ' + hex(FitPro.command(device, op, content)));
  for (const ch of chunks) await ctl.t.write(ch);
  const fr = await pr;
  if (!FitPro.successfulReply(fr, op, 5)) throw new Error('commande refusée (' + label + ', statut ' + fr[3] + ')');
  return fr;
}
const writeF = (fields, label) => tx(4, 2, FitPro.writeFields(fields), true, label);
async function poll() {
  if (ctl.bike) return pollBike();
  const fr = await tx(4, 2, FitPro.readFields(FitPro.TELEMETRY));
  const v = FitPro.decodeFields(fr, FitPro.TELEMETRY);
  if (!v) throw new Error('télémétrie illisible : ' + hex(fr));
  const prevMode = ctl.mode;
  ctl.mode = v[12]; ctl.target = v[0] / 100; ctl.actual = v[16] / 100; ctl.incline = FitPro.signedHundredths(v[1]);
  // certaines consoles ne renvoient pas la vitesse réelle (0) pendant que la courroie tourne : on prend alors la vitesse demandée, comme QZ
  const running = [2, 10, 11, 13].includes(ctl.mode);
  ctl.speed = ctl.actual > 0 ? ctl.actual : (running ? ctl.target : 0);
  if (running && ctl.actual === 0 && ctl.target > 0 && !ctl.noActualLogged) { ctl.noActualLogged = true; log('la console ne fournit pas la vitesse réelle : on utilise la vitesse demandée (' + ctl.target + ' km/h)'); }
  if (prevMode !== ctl.mode) log('mode console : ' + prevMode + ' → ' + ctl.mode);
}
function fail(msg) {
  if (ctl.failed) return;
  ctl.failed = true; ctl.ready = false;
  log('ÉCHEC : ' + msg);
  setStatus('Erreur', 'err');
  if (ctl.t && ctl.t.reopen) { ctl.lost = true; setStatus('Reconnexion…', 'busy'); if (!document.hidden) tryReconnect(); }
  else toast('Communication perdue : ' + msg + '. Utilise le bouton STOP du tapis si la courroie roule.', 9000);
  if (run.w) { run.paused = true; }
  if (typeof race !== 'undefined' && race.active) race.paused = true;
  render(); renderAll();
}
async function connect(demo) {
  ctl.t = null;
  Object.assign(ctl, { asm: new FitPro.Assembler(), pending: null, ready: false, failed: false, armed: false, owned: false, mode: 0 });
  setStatus('Connexion…', 'busy');
  try {
    // 'ble' : autre tapis Bluetooth (détection du protocole) · 'foot' : capteur de foulée (lecture seule)
    ctl.t = demo === 'ble' || demo === 'foot' ? await pickTransport(demo) : demo === 'audio' ? new AudioTransport() : demo ? new DemoTransport() : new BleTransport();
    await ctl.t.open(onChunk, () => fail('Bluetooth déconnecté'));
    const d = await tx(2, 0x81, [], false, 'infos appareil');
    await tx(4, 0x80, [], false, 'appareils');
    await tx(4, 0x88, [], false, 'commandes');
    const s = await tx(2, 0x82, [0, 0, 0], false, 'infos système');
    const v = await tx(2, 0x84, [0, 0], false, 'version');
    log('<< ' + hex(d)); log('<< ' + hex(s)); log('<< ' + hex(v));
    ctl.unlock = FitPro.computeUnlock(d, s, v);
    if (!ctl.unlock.length) throw new Error('réponses de découverte inattendues');
    const lf = await tx(4, 2, FitPro.readFields(FitPro.LIMITS), false, 'limites');
    const L = FitPro.decodeFields(lf, FitPro.LIMITS);
    if (!L) throw new Error('limites illisibles : ' + hex(lf));
    ctl.lim = { minS: L[31] / 100, maxS: L[30] / 100, minI: FitPro.signedHundredths(L[28]), maxI: FitPro.signedHundredths(L[27]) };
    log('limites : vitesse ' + ctl.lim.minS + '–' + ctl.lim.maxS + ' km/h, inclinaison ' + ctl.lim.minI + '–' + ctl.lim.maxI + ' %');
    if (!(ctl.lim.maxS > 0) || ctl.lim.minS > ctl.lim.maxS) throw new Error('limites invalides');
    if (settings.maxKmh > ctl.lim.maxS) { settings.maxKmh = ctl.lim.maxS; store.set('settings', settings); }
    try { await tx(2, 0x95, [], false, 'numéro de série'); } catch (e) { log('n° de série ignoré : ' + e.message); ctl.failed = false; }
    await poll();
    ctl.ready = true;
    setStatus(ctl.t.label || (demo === 'audio' ? 'Câble audio' : demo === true ? 'Démo' : 'Connecté'), 'ok');
    safe(() => gstore.set('tmLast', demo === 'audio' ? 'audio' : demo === 'ble' ? 'ble' : demo === 'foot' ? 'foot' : demo ? gstore.get('tmLast', 'ifit') : 'ifit'));
    onConnected(demo === true);
    loop();
  } catch (e) {
    log('Échec de connexion : ' + (e && e.message || e));
    setStatus('Déconnecté', 'err');
    if (e && e.name === 'NotFoundError') toast('Aucun appareil choisi.');
    else toast('Connexion impossible : ' + (e && e.message || e), 8000);
    try { ctl.t && ctl.t.close(); } catch (x) {}
  }
}

/* ---------------- Boucle : file de commandes puis lecture ---------------- */
const queue = []; // actions async prioritaires
let lastT = performance.now();
/* ---------- Reconnexion automatique (retour d'une autre app, coupure Bluetooth) ---------- */
let reconnecting = false;
async function tryReconnect() {
  if (reconnecting || !ctl.lost) return; reconnecting = true;
  for (let k = 1; k <= 4 && ctl.lost; k++) {
    try { await resumeLink(); ctl.lost = false; break; }
    catch (e) { log('reconnexion ' + k + '/4 : ' + (e && e.message || e)); await sleep(2500); }
  }
  reconnecting = false;
  if (ctl.lost) { setStatus('Déconnecté', 'err'); toast('Impossible de rejoindre le tapis. Utilise le bouton STOP du tapis si la courroie roule, puis reconnecte-le.', 10000); }
}
async function resumeLink() {
  if (ctl.bike) return bikeResume();
  setStatus('Reconnexion…', 'busy');
  Object.assign(ctl, { failed: false, pending: null }); ctl.asm.reset();
  await ctl.t.reopen();
  const d = await tx(2, 0x81, [], false, 'infos appareil'); await tx(4, 0x80, [], false, 'appareils'); await tx(4, 0x88, [], false, 'commandes');
  const s = await tx(2, 0x82, [0, 0, 0], false, 'infos système'), v = await tx(2, 0x84, [0, 0], false, 'version');
  ctl.unlock = FitPro.computeUnlock(d, s, v);
  await poll();
  if (ctl.mode === 2) { await tx(4, 0x90, ctl.unlock, false, 'déverrouillage'); await writeF({ 108: 1 }, 'armer'); await writeF({ 95: 0 }, 'armer 2'); ctl.armed = true; ctl.owned = true; }
  else { ctl.armed = false; ctl.owned = false; }
  ctl.ready = true; setStatus(ctl.t.label || 'Connecté', 'ok'); log('reconnecté (mode ' + ctl.mode + ')');
  if (ctl.mode === 2) { if (run.w) run.paused = false; if (typeof race !== 'undefined' && race.active) race.paused = false; }
  toast(ctl.mode === 2 ? 'Tapis reconnecté : la séance continue.' : 'Tapis reconnecté.', 4000);
  loop();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { log('page en arrière-plan'); hiddenAt = performance.now(); return; }
  const away = hiddenAt ? (performance.now() - hiddenAt) / 1000 : 0; hiddenAt = 0;
  log('retour après ' + Math.round(away) + ' s');
  if (ctl.lost) tryReconnect();
  else if (away > 5 && (run.w || (typeof race !== 'undefined' && race.active))) toast('Bon retour ! La séance a rattrapé les ' + Math.round(away) + ' s passées ailleurs.', 4000);
  if (typeof wake === 'function' && (run.w || (typeof race !== 'undefined' && race.active))) wake(true);
});
let hiddenAt = 0;

async function loop() {
  while (ctl.ready && !ctl.failed) {
    try {
      if (queue.length) await queue.shift()();
      await poll();
      tick();
    } catch (e) { fail(e.message || String(e)); break; }
    await sleep(250);
  }
}
const clampS = kmh => Math.min(settings.maxKmh, ctl.lim.maxS, Math.max(ctl.lim.minS, kmh));
const clampI = i => Math.min(ctl.lim.maxI, 15, Math.max(ctl.lim.minI, 0, i));
async function startBelt() {
  if (ctl.bike) { ctl.armed = ctl.owned = true; return; } // vélo : rien à démarrer
  if (!ctl.armed) {
    await tx(4, 0x90, ctl.unlock, false, 'déverrouillage');
    await writeF({ 108: 1 }, 'armer'); await writeF({ 95: 0 }, 'armer 2'); ctl.armed = true;
  }
  await poll();
  if (ctl.mode === 4 && ctl.actual === 0) { await writeF({ 12: 1 }, 'retour au repos'); await poll(); }
  if (!(ctl.mode === 1 || ctl.mode === 3) || ctl.actual > 0) throw new Error('le tapis n\'est pas prêt à démarrer (mode ' + ctl.mode + ')');
  const s0 = Math.min(2, Math.max(ctl.lim.minS, 1));
  await writeF({ 0: FitPro.wireHundredths(s0), 1: 0, 12: 2 }, 'démarrer');
  ctl.owned = true;
  for (let k = 0; k < 40; k++) { await sleep(250); await poll(); if (ctl.mode === 2) return; }
  throw new Error('le tapis n\'a pas confirmé le démarrage');
}
async function setTarget(kmh, inc) {
  if (ctl.bike) return bikeTarget(kmh, inc);
  if (!ctl.owned || ctl.mode !== 2) return;
  const f = {};
  if (kmh != null) f[0] = FitPro.wireHundredths(clampS(kmh));
  if (inc != null) f[1] = FitPro.wireHundredths(clampI(inc));
  await writeF(f, 'vitesse/inclinaison');
}
async function stopBelt(pause) {
  if (ctl.bike) return bikeStop();
  if (!ctl.owned && ctl.mode !== 2) return;
  await writeF({ 12: pause ? 3 : 4 }, pause ? 'pause' : 'arrêt');
  if (!pause) {
    for (let k = 0; k < 60; k++) { await sleep(250); await poll(); if ((ctl.mode === 1 || ctl.mode === 4) && ctl.actual === 0) break; }
    ctl.owned = false;
    try { await writeF({ 108: 0 }, 'libérer'); } catch (e) { log('libération : ' + e.message); }
    ctl.armed = false;
  }
}

/* ================= Autres tapis Bluetooth =================
   Chaque protocole est un « traducteur » : il présente à l'app la même console FitPro simulée que le mode démo
   (DemoTransport), et traduit les consignes de l'app (champ 0 = vitesse, 1 = inclinaison, 12 = mode 2 marche / 3 pause / 4 arrêt)
   en commandes du vrai tapis. La vitesse et l'inclinaison réelles viennent des notifications du tapis.
   Protocoles réécrits à partir de leur description publique (norme Bluetooth FTMS, notes des projets libres
   qdomyos-zwift et ph4-walkingpad). Jamais testés sur un vrai tapis : « expérimental ». */
const U16 = n => '0000' + n.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb';
const TMU = {
  ftms: U16(0x1826), tmData: U16(0x2acd), cp: U16(0x2ad9), fmStatus: U16(0x2ada), spRange: U16(0x2ad4), incRange: U16(0x2ad5),
  wp: U16(0xfe00), wpNotify: U16(0xfe01), wpWrite: U16(0xfe02),
  fs: U16(0xfff0), fsNotify: U16(0xfff1), fsWrite: U16(0xfff2), fs2: U16(0xffe0), fs2Notify: U16(0xffe4), fs2Write: U16(0xffe1),
  dom: '49535343-fe7d-4ae5-8fa9-9fafd205e455', domWrite: '49535343-8841-43f4-a8d4-ecbe34729bb3', domNotify: '49535343-1e4d-4bd9-ba61-23c647249616',
  ech: '0bf669f1-45f2-11e7-9598-0800200c9a66', echWrite: '0bf669f2-45f2-11e7-9598-0800200c9a66', echN1: '0bf669f3-45f2-11e7-9598-0800200c9a66', echN2: '0bf669f4-45f2-11e7-9598-0800200c9a66',
  rsc: U16(0x1814), rscMeas: U16(0x2a53)
};
const bhex = a => Array.from(a).map(x => x.toString(16).padStart(2, '0')).join(' ');
const tmWait = ms => new Promise(r => setTimeout(r, ms));

class RealTm extends DemoTransport {
  constructor(dev) { super(); this.dev = dev; this.real = true; this.gen = 0; this.q = Promise.resolve(); this.ms = 0; this.mi = null; this.zeroT = 0; this.startAt = 0; }
  async open(onChunk, onGone) {
    await super.open(onChunk); clearInterval(this.timer); // pas de simulation : la vitesse vient du tapis
    this.prev = { s: 0, i: 0, m: 1 };
    this.dev.addEventListener('gattserverdisconnected', () => { log(this.name + ' : Bluetooth déconnecté'); clearInterval(this.timer); onGone(); });
    await this.attach(true);
    this.setLimits(this.limits || {});
    this.timer = setInterval(() => { this.watch(); safe(() => this.tick && this.tick()); }, 1000);
    log(this.name + ' : prêt (' + (this.dev.name || 'sans nom') + ')');
  }
  async reopen() { await this.attach(false); clearInterval(this.timer); this.timer = setInterval(() => { this.watch(); safe(() => this.tick && this.tick()); }, 1000); log(this.name + ' : reconnecté'); }
  setLimits(L) {
    const minS = L.minS > 0 ? L.minS : 1, maxS = L.maxS > minS ? L.maxS : 16, minI = L.minI || 0, maxI = L.maxI != null ? Math.max(minI, L.maxI) : 0;
    this.lim = { 27: FitPro.wireHundredths(maxI), 28: FitPro.wireHundredths(minI), 30: Math.round(maxS * 100), 31: Math.round(minS * 100) };
    log(this.name + ' : limites ' + minS + '–' + maxS + ' km/h, ' + minI + '–' + maxI + ' %');
  }
  // lecture des champs par l'app : vitesse et inclinaison réelles du tapis
  rd(id) {
    if (id === 16) return Math.round((this.ro && this.f[12] !== 2 ? 0 : this.ms) * 100);
    if (id === 1 && this.mi != null) return FitPro.wireHundredths(this.mi);
    return this.f[id] || 0;
  }
  // file d'envoi : une commande à la fois, l'erreur remonte à l'app (qui passe alors en pause et propose la reconnexion)
  send(fn) { const p = this.q.catch(() => {}).then(fn); this.q = p; return p; }
  async gw(ch, bytes, what) {
    const b = new Uint8Array(bytes); if (what) log(this.name + ' >> ' + what + ' ' + bhex(b)); // interrogations périodiques non journalisées
    const pr = ch.properties, noResp = pr && !pr.write && pr.writeWithoutResponse; // certaines puces n'acceptent que l'écriture sans accusé
    if (noResp && ch.writeValueWithoutResponse) await ch.writeValueWithoutResponse(b); else if (ch.writeValueWithResponse && !noResp) await ch.writeValueWithResponse(b); else await ch.writeValue(b);
  }
  async write(chunk) {
    await super.write(chunk);
    const s = this.f[0] / 100, i = FitPro.signedHundredths(this.f[1] || 0), m = this.f[12], p = this.prev;
    if (s === p.s && i === p.i && m === p.m) return;
    this.prev = { s, i, m };
    if (m !== p.m) {
      if (m === 2) { const g = ++this.gen; this.startAt = Date.now(); this.zeroT = 0; log(this.name + ' : démarrage demandé (' + s + ' km/h, ' + i + ' %)'); return this.send(() => this.ok(g) && this.cStart(s, i, g)); }
      if (m === 4 || (m === 3 && p.m === 2)) {
        // arrêt prioritaire : les démarrages et consignes encore en attente sont annulés
        this.gen++; this.stopAt = Date.now(); this.resends = 0; if (this.wantResp) { this.wantResp.res(null); this.wantResp = null; }
        log(this.name + ' : ' + (m === 4 ? 'arrêt' : 'pause') + ' demandé'); return this.send(() => m === 4 ? this.cStop() : this.cPause());
      }
      return;
    }
    if (m === 2) { const g = this.gen; return this.send(() => this.ok(g) && this.cSet(s, i, s !== p.s, i !== p.i, g)); }
  }
  ok(g) { return g === this.gen && this.f[12] === 2; } // la commande est-elle encore voulue ?
  async pause(ms, g) { for (let t = 0; t < ms && this.ok(g); t += 100) await tmWait(100); return this.ok(g); }
  cPause() { return this.cStop(); } // par défaut, une pause arrête la courroie (l'app la relance ensuite)
  // le tapis s'est arrêté de lui-même (bouton STOP, clé de sécurité) : l'app passe en pause
  stoppedByMachine(why) {
    if (this.f[12] !== 2) return;
    this.f[12] = 4; this.f[0] = 0; this.prev.m = 4; this.prev.s = 0;
    log(this.name + ' : arrêt détecté sur le tapis (' + why + ')');
  }
  watch() {
    // sécurité : après un arrêt demandé, si la courroie accélère encore (arrêt ignoré pendant le compte à rebours), on renvoie l'arrêt
    const acc = this.ms > (this.prevMs || 0) + 0.05; this.prevMs = this.ms;
    if (!this.ro && this.f[12] !== 2 && this.stopAt && Date.now() - this.stopAt < 12000 && acc && (this.resends || 0) < 6) {
      this.resends = (this.resends || 0) + 1; log(this.name + ' : la courroie accélère après l\'arrêt, on renvoie l\'arrêt'); this.send(() => this.cStop()).catch(e => log(this.name + ' : ' + e.message));
    }
    // courroie à 0 pendant 6 s alors que l'app la croit en marche (après le démarrage)
    if (this.ro || this.f[12] !== 2 || Date.now() - this.startAt < 12000) { this.zeroT = 0; return; }
    if (this.ms > 0.05) { this.zeroT = 0; return; }
    if (!this.zeroT) this.zeroT = Date.now(); else if (Date.now() - this.zeroT > 6000) this.stoppedByMachine('vitesse nulle');
  }
  close() { clearInterval(this.timer); try { this.dev.gatt.disconnect(); } catch (e) {} }
  async notif(ch, fn) { this.bound = this.bound || new WeakSet(); if (this.bound.has(ch)) { this.fns.set(ch, fn); await ch.startNotifications(); return; } this.bound.add(ch); this.fns = this.fns || new WeakMap(); this.fns.set(ch, fn); fn = v => this.fns.get(ch)(v); ch.addEventListener('characteristicvaluechanged', e => { try { fn(new Uint8Array(e.target.value.buffer, e.target.value.byteOffset, e.target.value.byteLength)); } catch (x) { log(this.name + ' : trame illisible (' + x.message + ')'); } }); await ch.startNotifications(); }
}

/* ---------- Norme Bluetooth FTMS (Fitness Machine Service) ---------- */
class FtmsTm extends RealTm {
  get name() { return 'FTMS'; } get label() { return this.ro ? 'FTMS (lecture seule)' : 'Connecté (FTMS)'; }
  async attach(first) {
    const srv = await this.dev.gatt.connect(), svc = await srv.getPrimaryService(TMU.ftms);
    this.data = await svc.getCharacteristic(TMU.tmData);
    try { this.cp = await svc.getCharacteristic(TMU.cp); } catch (e) { this.cp = null; }
    this.ro = !this.cp; if (this.ro) log('FTMS : pas de point de contrôle, lecture seule');
    let incSeen = false;
    await this.notif(this.data, v => { const r = this.parse(v); if (r.inc != null) incSeen = true; });
    try { const st = await svc.getCharacteristic(TMU.fmStatus); await this.notif(st, v => this.status(v)); } catch (e) {}
    if (this.cp) await this.notif(this.cp, v => { if (v[0] === 0x80) { const ok = v[2] === 1; log('FTMS << réponse ' + v[1].toString(16) + (ok ? ' ok' : ' refusée (code ' + v[2] + ')')); if (!ok && (v[1] === 8)) toast('Le tapis a refusé l\'arrêt : utilise le bouton STOP du tapis.', 8000); if (this.wantResp && this.wantResp.op === v[1]) { this.wantResp.res(ok); this.wantResp = null; } } });
    if (!first) { if (this.cp) await this.ctrl(); return; }
    const L = {};
    try { const d = new DataView((await (await svc.getCharacteristic(TMU.spRange)).readValue()).buffer); L.minS = d.getUint16(0, true) / 100; L.maxS = d.getUint16(2, true) / 100; } catch (e) { log('FTMS : plage de vitesse inconnue'); }
    try { const d = new DataView((await (await svc.getCharacteristic(TMU.incRange)).readValue()).buffer); L.minI = d.getInt16(0, true) / 10; L.maxI = d.getInt16(2, true) / 10; } catch (e) { await tmWait(1500); L.maxI = incSeen ? 10 : 0; log('FTMS : plage d\'inclinaison inconnue'); }
    this.limits = L;
    if (this.cp) await this.ctrl();
  }
  async op(bytes, what) { // écrit sur le point de contrôle et attend l'accusé (2 s max)
    const pr = new Promise(res => { this.wantResp = { op: bytes[0], res }; setTimeout(() => res(null), 2000); });
    await this.gw(this.cp, bytes, what); return pr;
  }
  async ctrl() { const ok = await this.op([0x00], 'prise de contrôle'); if (ok === false) log('FTMS : contrôle refusé'); }
  parse(v) {
    const dv = new DataView(v.buffer, v.byteOffset, v.byteLength), fl = dv.getUint16(0, true); let o = 2; const r = {};
    if (!(fl & 1)) { r.s = dv.getUint16(o, true) / 100; o += 2; }
    if (fl & 2) o += 2; if (fl & 4) o += 3;
    if (fl & 8) { r.inc = dv.getInt16(o, true) / 10; o += 4; }
    if (r.s != null) this.ms = r.s; if (r.inc != null) this.mi = r.inc;
    return r;
  }
  status(v) {
    const c = v[0];
    if (c === 0x02) { log('FTMS << arrêt/pause par l\'utilisateur'); this.stoppedByMachine(v[1] === 2 ? 'pause sur le tapis' : 'STOP sur le tapis'); }
    else if (c === 0x03) { log('FTMS << clé de sécurité'); this.stoppedByMachine('clé de sécurité'); }
    else if (c === 0xff) { log('FTMS << contrôle perdu'); this.lost = true; }
    else if (c === 0x04) log('FTMS << démarré sur le tapis');
  }
  async again() { if (this.lost) { this.lost = false; await this.ctrl(); } }
  speedB(s) { const x = Math.round(s * 100); return [0x02, x & 255, (x >> 8) & 255]; }
  incB(i) { const x = Math.round(i * 10) & 0xffff; return [0x03, x & 255, (x >> 8) & 255]; }
  async cStart(s, i, g) { if (this.ro) return toast('▶ Démarre la courroie sur la console : ' + fmt1(toDisp(s)) + ' ' + uS() + ' · ' + fmt1(i) + ' %', 6000); await this.again(); await this.ctrl(); if (!this.ok(g)) return; await this.op([0x07], 'démarrer'); if (!this.ok(g)) return; await this.op(this.speedB(s), 'vitesse'); if (this.limits.maxI > 0 && this.ok(g)) await this.op(this.incB(i), 'inclinaison'); }
  async cSet(s, i, ds, di) { if (this.ro) { if (Date.now() - (this.hintT || 0) > 2500) { this.hintT = Date.now(); toast('👉 Règle le tapis : ' + fmt1(toDisp(s)) + ' ' + uS() + ' · ' + fmt1(i) + ' %', 5000); } return; } await this.again(); if (ds) await this.op(this.speedB(s), 'vitesse'); if (di && this.limits.maxI > 0 && this.f[12] === 2) await this.op(this.incB(i), 'inclinaison'); }
  async cStop() { if (this.ro) return toast('Appuie sur STOP sur le tapis.', 6000); await this.again(); const ok = await this.op([0x08, 0x01], 'arrêt'); if (ok !== true) { await this.ctrl(); await this.op([0x08, 0x01], 'arrêt (2e essai)'); } }
  async cPause() { if (this.ro) return; await this.again(); const ok = await this.op([0x08, 0x02], 'pause'); if (ok !== true) await this.cStop(); }
}

/* ---------- KingSmith WalkingPad (protocole d'origine, service FE00) ---------- */
class WalkingPadTm extends RealTm {
  get name() { return 'WalkingPad'; } get label() { return 'Connecté (WalkingPad)'; }
  frame(cmd, val) { const b = [0xf7, 0xa2, cmd, val & 255, 0, 0xfd]; b[4] = (b[1] + b[2] + b[3]) & 255; return b; }
  async attach(first) {
    const svc = await (await this.dev.gatt.connect()).getPrimaryService(TMU.wp);
    this.w = await svc.getCharacteristic(TMU.wpWrite); const n = await svc.getCharacteristic(TMU.wpNotify);
    await this.notif(n, v => { if (v[0] === 0xf8 && v[1] === 0xa2 && v.length >= 5) { this.ms = v[3] / 10; if (this.state !== v[2]) log('WalkingPad << état ' + this.state + ' → ' + v[2]); this.state = v[2]; if (this.state === 0 && this.f[12] === 2 && Date.now() - this.startAt > 8000) this.stoppedByMachine('courroie arrêtée'); } });
    if (first) { await this.gw(this.w, this.frame(0, 0), 'statut'); for (let k = 0; k < 15 && this.state == null; k++) await tmWait(100); if (this.state == null) throw new Error('pas de réponse au protocole WalkingPad'); }
    if (first) { const nm = (this.dev.name || '').toUpperCase(); this.limits = { minS: 0.5, maxS: /R2|X21/.test(nm) ? 12 : /R1|X1/.test(nm) ? 10 : 6, minI: 0, maxI: 0 }; }
  }
  tick() { if (this.w && !this.busy) this.send(() => this.gw(this.w, this.frame(0, 0), '')).catch(() => {}); }
  async cmd(c, v, what) { this.busy = true; try { await this.gw(this.w, this.frame(c, v), what); await tmWait(250); } finally { this.busy = false; } }
  async cStart(s, i, g) { await this.cmd(2, 1, 'mode manuel'); if (!this.ok(g)) return; await this.cmd(4, 1, 'démarrer'); if (await this.pause(3500, g)) await this.cmd(1, Math.round(this.f[0] / 10), 'vitesse'); }
  async cSet(s, i, ds) { if (ds) await this.cmd(1, Math.round(s * 10), 'vitesse'); }
  async cStop() { await this.cmd(1, 0, 'arrêt (vitesse 0)'); }
}

/* ---------- FitShow (nombreux tapis génériques : application FitShow) ---------- */
class FitShowTm extends RealTm {
  get name() { return 'FitShow'; } get label() { return 'Connecté (FitShow)'; }
  frame(p) { let x = 0; for (const b of p) x ^= b; return [0x02, ...p, x, 0x03]; }
  async attach(first) {
    const srv = await this.dev.gatt.connect(); let svc, n;
    try { svc = await srv.getPrimaryService(TMU.fs); this.w = await svc.getCharacteristic(TMU.fsWrite); n = await svc.getCharacteristic(TMU.fsNotify); }
    catch (e) { svc = await srv.getPrimaryService(TMU.fs2); this.w = await svc.getCharacteristic(TMU.fs2Write); n = await svc.getCharacteristic(TMU.fs2Notify); }
    const L = this.limits || { minS: 1, maxS: 12, minI: 0, maxI: 0 };
    await this.notif(n, v => {
      if (v[0] !== 0x02 || v[v.length - 1] !== 0x03 || v.length < 4) return;
      { let x = 0; for (let k = 1; k < v.length - 2; k++) x ^= v[k]; if (x !== v[v.length - 2]) return; } this.fsOk = true;
      const cmd = v[1], par = v[2];
      if (cmd === 0x50 && par === 0x02 && v.length > 6) { L.maxS = v[3] / 10; L.minS = v[4] / 10; }
      else if (cmd === 0x50 && par === 0x03) { if (v.length >= 7) { L.maxI = (v[3] << 24 >> 24); L.minI = Math.max(0, v[4] << 24 >> 24); } else L.maxI = 0; }
      else if (cmd === 0x51) {
        const was = this.st; this.st = par; if (was !== par) log('FitShow << statut ' + was + ' → ' + par);
        if (v.length >= 8 && [1, 3, 4, 10].includes(par)) { this.ms = v[3] / 10; this.mi = v[4] << 24 >> 24; } else if (par === 0) this.ms = 0;
        if (par === 3 && this.pend) { const p = this.pend; this.pend = null; this.send(() => this.target(p[0], p[1])); }
        if (was === 3 && [1, 4, 5, 6, 10].includes(par)) this.stoppedByMachine(par === 6 ? 'clé de sécurité' : 'arrêt sur le tapis');
      }
    });
    if (first) {
      this.limits = L; await this.gw(this.w, this.frame([0x50, 0x02]), 'infos vitesse'); await this.gw(this.w, this.frame([0x50, 0x03]), 'infos inclinaison'); await tmWait(1500);
      // le service FFF0 sert aussi à d'autres marques : on ne continue que si le tapis a répondu en FitShow
      if (!this.fsOk) { await this.gw(this.w, this.frame([0x51]), 'statut'); await tmWait(1200); }
      if (!this.fsOk) throw new Error('ce tapis n\'a pas répondu au protocole FitShow (protocole inconnu, voir la liste des tapis compatibles)');
    }
  }
  tick() { if (this.w) this.send(() => this.gw(this.w, this.frame([0x51]), '')).catch(() => {}); }
  target(s, i) { return this.gw(this.w, this.frame([0x53, 0x02, Math.round(s * 10), Math.round(Math.max(0, i)) & 255]), 'vitesse/inclinaison'); }
  async cStart(s, i) { await this.gw(this.w, this.frame([0x53, 0x01, 0, 0, 0, 0, 0, 0, 0, 0]), 'démarrer'); this.pend = [s, i]; } // la consigne part quand le tapis confirme qu'il roule
  async cSet(s, i) { if (this.st !== 3) { this.pend = [s, i]; return; } await this.target(s, i); }
  async cStop() { this.pend = null; await this.gw(this.w, this.frame([0x53, 0x03]), 'arrêt'); }
}

/* ---------- Domyos (Decathlon, ancien protocole Bluetooth) ---------- */
class DomyosTm extends RealTm {
  get name() { return 'Domyos'; } get label() { return 'Connecté (Domyos)'; }
  ck(a) { a[a.length - 1] = a.slice(0, -1).reduce((x, y) => x + y, 0) & 255; return a; }
  async attach(first) {
    const svc = await (await this.dev.gatt.connect()).getPrimaryService(TMU.dom);
    this.w = await svc.getCharacteristic(TMU.domWrite); const n = await svc.getCharacteristic(TMU.domNotify); this.dbuf = null;
    await this.notif(n, v => {
      let p = Array.from(v);
      if (p.length === 20 && p[0] === 0xf0 && (p[1] === 0xbc || p[1] === 0xdb)) { this.dbuf = p; return; } // trame en deux morceaux (20 + 6)
      if (this.dbuf) { p = this.dbuf.concat(p); this.dbuf = null; }
      if (p.length !== 26 || p[0] !== 0xf0 || p[1] !== 0xbc) return;
      if ((p[7] > 0) !== (this.ms > 0)) log('Domyos << courroie ' + (p[7] > 0 ? 'en marche' : 'arrêtée')); this.ms = p[7] / 10; const raw = (p[2] << 8) | p[3]; this.mi = Math.max(0, (raw > 10000 ? raw - 65512 : raw - 1000) / 10);
    });
    for (const a of [[0xf0, 0xc8, 0x01, 0], [0xf0, 0xc9, 0], [0xf0, 0xa3, 0], [0xf0, 0xa4, 0], [0xf0, 0xa5, 0], [0xf0, 0xab, 0], [0xf0, 0xc4, 0x03, 0]]) { await this.gw(this.w, this.ck(a), 'init'); await tmWait(60); }
    if (first) this.limits = { minS: 1, maxS: 16, minI: 0, maxI: 10 };
  }
  tick() { if (this.w) this.send(() => this.gw(this.w, [0xf0, 0xac, 0x9c], '')).catch(() => {}); }
  async target(s, i) {
    const a = [0xf0, 0xad, 0xff, 0xff, 0, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0];
    const sp = Math.round(s * 10), ic = Math.round(Math.max(0, i) * 10); a[4] = sp >> 8; a[5] = sp & 255; a[13] = ic >> 8; a[14] = ic & 255; this.ck(a);
    await this.gw(this.w, a.slice(0, 20), 'vitesse/inclinaison'); await this.gw(this.w, a.slice(20), '');
  }
  async cStart(s, i, g) {
    await this.target(s, i);
    const parts = [[0xf0, 0xcb, 0x02, 0x00, 0x08, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01, 0x00], [0x00, 0x01, 0xff, 0xff, 0xff, 0xff, 0xb6],
      [0xf0, 0xad, 0xff, 0xff, 0x00, 0x05, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0xff, 0xff, 0xff, 0x01, 0xff], [0xff, 0xff, 0x94],
      [0xf0, 0xcb, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01, 0x00, 0x14, 0x01, 0xff, 0xff], [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xbd]];
    for (const p of parts) { if (!this.ok(g)) return; await this.gw(this.w, p, 'démarrer'); }
    if (this.ok(g)) await this.target(s, i);
  }
  async cSet(s, i) { await this.target(s, i); }
  async cStop() { await this.gw(this.w, [0xf0, 0xc8, 0x00, 0xb8], 'arrêt'); }
}

/* ---------- Echelon Stride (protocole Echelon, sauf Stride 4 qui demande une authentification) ---------- */
class EchelonTm extends RealTm {
  get name() { return 'Echelon'; } get label() { return 'Connecté (Echelon)'; }
  ck(a) { a[a.length - 1] = a.slice(0, -1).reduce((x, y) => x + y, 0) & 255; return a; }
  async attach(first) {
    const svc = await (await this.dev.gatt.connect()).getPrimaryService(TMU.ech);
    this.w = await svc.getCharacteristic(TMU.echWrite);
    const on = v => {
      if (v[0] !== 0xf0) return;
      if (v[1] === 0xd3 && v.length >= 5) { const sp = ((v[3] << 8) | v[4]) / 1000; if ((sp > 0) !== (this.ms > 0)) log('Echelon << courroie ' + (sp > 0 ? 'en marche' : 'arrêtée')); this.ms = sp; }
      else if (v[1] === 0xd2 && v.length >= 4) this.mi = v[3];
      else if (v[1] === 0xe0 && !this.e0) { this.e0 = true; log('Echelon : authentification demandée (Stride 4), non gérée'); toast('Ce modèle Echelon (Stride 4) n\'est pas encore pris en charge.', 8000); }
      if (v[1] === 0xd3 || v[1] === 0xd2 || v[1] === 0xd0) this.send(() => this.gw(this.w, Array.from(v), '')).catch(() => {}); // le tapis attend l'écho de ses trames
    };
    for (const u of [TMU.echN1, TMU.echN2]) { try { await this.notif(await svc.getCharacteristic(u), on); } catch (e) {} }
    for (const a of [[0xf0, 0xa4, 0, 0], [0xf0, 0xa1, 0, 0], [0xf0, 0xa1, 0, 0], [0xf0, 0xa1, 0, 0], [0xf0, 0xa1, 0, 0], [0xf0, 0xa3, 0, 0], [0xf0, 0xa1, 0, 0]]) { await this.gw(this.w, this.ck(a), 'init'); await tmWait(60); }
    if (first) this.limits = { minS: 1, maxS: 16, minI: 0, maxI: 10 };
  }
  tick() { this.pc = ((this.pc || 0) + 1) & 255; if (this.w && this.pc % 2) this.send(() => this.gw(this.w, this.ck([0xf0, 0xa0, 0x01, this.pc, 0]), '')).catch(() => {}); }
  speed(s) { const x = Math.round(s * 1000); return this.gw(this.w, this.ck([0xf0, 0xb2, 0x02, (x >> 8) & 255, x & 255, 0]), 'vitesse'); }
  incl(i) { return this.gw(this.w, this.ck([0xf0, 0xb1, 0x01, Math.round(Math.max(0, i)), 0]), 'inclinaison'); }
  async cStart(s, i, g) { for (const a of [[0xf0, 0xb0, 0x01, 0x01, 0], [0xf0, 0xd0, 0x01, 0x00, 0], [0xf0, 0xd0, 0x01, 0x11, 0]]) { if (!this.ok(g)) return; await this.gw(this.w, this.ck(a), 'démarrer'); } if (await this.pause(3000, g)) { await this.speed(this.f[0] / 100); await this.incl(FitPro.signedHundredths(this.f[1] || 0)); } }
  async cSet(s, i, ds, di) { if (ds) await this.speed(s); if (di) await this.incl(i); }
  async cStop() { await this.gw(this.w, this.ck([0xf0, 0xb0, 0x01, 0x00, 0]), 'arrêt'); }
}

/* ---------- Zipro (tapis nommés RZ_TREADMIL…) ---------- */
class ZiproTm extends RealTm {
  get name() { return 'Zipro'; } get label() { return 'Connecté (Zipro)'; }
  fr(body) { const b = [0xfb, body.length + 2, ...body, 0, 0xfc]; b[b.length - 2] = b.slice(1, -2).reduce((x, y) => x + y, 0) & 255; return b; }
  async attach(first) {
    const svc = await (await this.dev.gatt.connect()).getPrimaryService(TMU.fs);
    this.w = await svc.getCharacteristic(TMU.fsWrite);
    await this.notif(await svc.getCharacteristic(TMU.fsNotify), v => { if (v[0] === 0xfb && v.length >= 7) { this.zOk = true; const sp = v[5] / 10; if ((sp > 0) !== (this.ms > 0)) log('Zipro << courroie ' + (sp > 0 ? 'en marche' : 'arrêtée')); this.ms = sp; this.mi = v[6] << 24 >> 24; } });
    for (const k of [0, 1, 2, 3]) { await this.gw(this.w, this.fr([0xa0, k, 0x01]), 'init'); await tmWait(60); }
    if (first) this.limits = { minS: 1, maxS: 16, minI: 0, maxI: 12 };
  }
  ctl(force, s, i) { return this.fr([0xa1, 0x02, force, Math.round(s * 10) & 255, Math.round(Math.max(0, i)) & 255]); }
  tick() { if (this.w) this.send(() => this.gw(this.w, this.ctl(0, this.ms, this.mi || 0), '')).catch(() => {}); }
  async cStart(s, i, g) { for (let k = 0; k < 2; k++) { if (!this.ok(g)) return; await this.gw(this.w, this.fr([0xa2, 0x01, 0x01]), 'démarrer'); } if (await this.pause(3000, g)) await this.gw(this.w, this.ctl(1, this.f[0] / 100, FitPro.signedHundredths(this.f[1] || 0)), 'vitesse/inclinaison'); }
  async cSet(s, i) { await this.gw(this.w, this.ctl(1, s, i), 'vitesse/inclinaison'); }
  async cStop() { for (let k = 0; k < 3; k++) await this.gw(this.w, this.fr([0xa2, 0x04, 0x01]), 'arrêt'); }
}

/* ---------- Capteur de foulée (Running Speed and Cadence) : lecture seule ---------- */
class FootpodTm extends RealTm {
  get name() { return 'Capteur de foulée'; } get label() { return 'Capteur de foulée'; }
  async attach(first) {
    this.ro = true;
    const ch = await (await (await this.dev.gatt.connect()).getPrimaryService(TMU.rsc)).getCharacteristic(TMU.rscMeas);
    await this.notif(ch, v => { const dv = new DataView(v.buffer, v.byteOffset, v.byteLength); this.ms = Math.round(dv.getUint16(1, true) / 256 * 3.6 * ((typeof settings !== 'undefined' && settings.footCal) || 1) * 10) / 10; });
    if (first) this.limits = { minS: 0.5, maxS: 20, minI: 0, maxI: 15 };
  }
  hint(s, i, why) { if (Date.now() - (this.hintT || 0) < 2500 && !why) return; this.hintT = Date.now(); toast((why || '👉 Règle le tapis') + ' : ' + fmt1(toDisp(s)) + ' ' + uS() + ' · ' + fmt1(i) + ' %', 5000); }
  async cStart(s, i) { this.hint(s, i, '▶ Démarre la courroie sur la console'); }
  async cSet(s, i) { this.hint(s, i); }
  async cStop() { toast('🛑 Appuie sur STOP sur la console du tapis.', 7000); }
}

/* ---------- Choix de l'appareil et du protocole ---------- */
const TM_KINDS = [['ifit', 'iFit (FitPro)'], ['ftms', 'FTMS'], ['wp', 'WalkingPad'], ['fs', 'FitShow'], ['dom', 'Domyos'], ['rsc', 'Capteur de foulée']];
async function pickTransport(kind) {
  if (!navigator.bluetooth) throw new Error('Bluetooth non disponible : ouvre la page dans l\'app Bluefy');
  const opt = [SVC, TMU.ftms, TMU.wp, TMU.fs, TMU.fs2, TMU.dom, TMU.ech, TMU.rsc];
  const dev = await navigator.bluetooth.requestDevice(kind === 'foot' ? { filters: [{ services: [TMU.rsc] }], optionalServices: opt } : { acceptAllDevices: true, optionalServices: opt });
  log('Appareil : ' + (dev.name || '(sans nom)') + ' · recherche du protocole');
  const srv = await dev.gatt.connect(), has = async u => { try { await srv.getPrimaryService(u); return true; } catch (e) { return false; } };
  const nm = (dev.name || '').toUpperCase();
  let T = null;
  if (kind === 'foot') T = FootpodTm;
  else if (await has(SVC)) { const b = new BleTransport(); b.dev = dev; log('protocole : iFit (FitPro)'); return b; }
  else if (/^RZ_TREADMIL/.test(nm) && await has(TMU.fs)) T = ZiproTm;
  else if (/^FS-|^FITSHOW/.test(nm) && (await has(TMU.fs) || await has(TMU.fs2))) T = FitShowTm;
  else if (await has(TMU.ftms)) T = FtmsTm;
  else if (await has(TMU.wp)) T = WalkingPadTm;
  else if (await has(TMU.fs) || await has(TMU.fs2)) T = FitShowTm;
  else if (/DOMYOS/.test(nm) && await has(TMU.dom)) T = DomyosTm;
  else if (/^ECH-|^STRIDE/.test(nm) && await has(TMU.ech)) T = EchelonTm;
  else if (await has(TMU.rsc)) { if (!confirm('Cet appareil est un capteur de foulée : l\'app suivra ta vitesse, mais tu régleras le tapis à la main. Continuer ?')) throw new Error('annulé'); T = FootpodTm; }
  if (!T) { try { dev.gatt.disconnect(); } catch (e) {} throw new Error('protocole inconnu pour « ' + (dev.name || 'cet appareil') + ' » (voir la liste des tapis compatibles)'); }
  log('protocole : ' + T.name);
  return new T(dev);
}

/* ---------- Liste des tapis compatibles ---------- */
const TM_LIST = [
  ['testé', 'iFit / FitPro (Bluetooth)', 'ProForm, NordicTrack, Freemotion, Weslo, HealthRider, Reebok et Golds Gym avec Bluetooth « iFit » (appareil souvent nommé I_TL…)', 'Bouton iFit / ProForm / NordicTrack'],
  ['expérimental', 'Câble audio iFit (« chirps »)', 'Anciens ProForm, NordicTrack, Image, Weslo avec prise iFit 3,5 mm (avant le Bluetooth). Le tapis ne renvoie rien et ne peut pas être arrêté par l\'app.', 'Bouton câble audio'],
  ['expérimental', 'Bluetooth FTMS (norme)', 'La plupart des tapis récents « compatibles Zwift / Kinomap » : Horizon (7.0 AT, 7.8 AT, Paragon), Xterra, Sole et Spirit récents, Bowflex récents, Echelon, Domyos récents (T540C, T900C), Kingsmith récents, JTX, Technogym MyRun, Wahoo KICKR Run, NoblePro, Merach, Sportstech, Urevo, Sperax, Deerun, Mobvoi, Zipro, beaucoup de tapis de marche', 'Autre tapis Bluetooth'],
  ['expérimental', 'KingSmith WalkingPad (FE00)', 'WalkingPad A1, A1 Pro, C1, C2, R1, R1 Pro (sans inclinaison). Les modèles récents parlent aussi FTMS.', 'Autre tapis Bluetooth'],
  ['expérimental', 'FitShow (FFF0 / FFE0)', 'Tapis génériques gérés par l\'app FitShow (souvent nommés FS-…) : Muscle Squad, Fitfiu, Capital Sports, Enerfit, Bodytone, ArtGo et d\'autres marques chinoises. Vitesse supposée en km/h.', 'Autre tapis Bluetooth'],
  ['expérimental', 'Domyos (ancien protocole)', 'Domyos T540, T900, Intense Run, Incline Run d\'avant FTMS (nom Domyos-TC…). Inclinaison supposée de 0 à 10 %.', 'Autre tapis Bluetooth'],
  ['expérimental', 'Echelon Stride (protocole Echelon)', 'Echelon Stride, Stride 6s et versions européennes (noms ECH-STRIDE, ECH-UK, ECH-FR, STRIDE…). Le Stride 4 demande une authentification : pas pris en charge.', 'Autre tapis Bluetooth'],
  ['expérimental', 'Vélo ProForm / NordicTrack iFit (Bluetooth)', 'Vélos iFit à console Bluetooth (ex. ProForm Le Tour de France, Studio Bike) : puissance, cadence, résistance et inclinaison lues et commandées. Séances en watts et courses libres en vélo.', 'Vélo ProForm / NordicTrack iFit'],
  ['expérimental', 'Zipro (RZ_TREADMIL)', 'Tapis Zipro dont le Bluetooth s\'appelle RZ_TREADMIL… (ex. Notus, Peacemaker selon la version).', 'Autre tapis Bluetooth'],
  ['lecture seule', 'Capteur de foulée (RSC)', 'Stryd, Zwift RunPod, Garmin Running Dynamics Pod, Polar Stride et autres capteurs Bluetooth : n\'importe quel tapis, l\'app suit ta vitesse mais tu règles vitesse et inclinaison à la main.', 'Bouton capteur de foulée'],
  ['lecture seule', 'FTMS sans point de contrôle', 'Tapis FTMS qui envoient leurs données sans accepter de commandes (ex. Bowflex T6/BXT216, Life Fitness T5, Nautilus T618, Octane ZR7/ZR8)', 'Autre tapis Bluetooth'],
  ['pas encore', 'Protocoles Bluetooth propres à une marque', 'Spirit et Sole (anciens, module ISSC), True, Kettler Run 7, Toorx/TRX AppGate, Echelon Stride 4, Pafers / BH i.Boxster, Lifespan (TR1200, TR5000), Octane, Activio, ESLinker, Sperax RM01/RM02, Deerun, PitPat, Superun, Ypoo, Technogym MyRun (ancien) : possibles depuis un iPad, mais chaque marque a son propre langage, pas encore ajouté. Leurs modèles récents parlent souvent FTMS : essaie « Autre tapis Bluetooth ».', 'Capteur de foulée en attendant'],
  ['impossible', 'NordicTrack / ProForm avec écran iFit Wi-Fi', 'Commerciaux et récents à grand écran (X22i, 2450, Commercial 1750…) : contrôle par Wi-Fi ou ADB, pas par Bluetooth.', 'Inaccessible depuis Safari/Bluefy'],
  ['impossible', 'Bluetooth « classique »', 'Toorx avec module RFCOMM, Technogym MyRun en mode classique : un iPad ne permet pas le Bluetooth classique aux pages web.', '—'],
  ['impossible', 'ANT+ / ANT FE-C', 'Tapis ou capteurs ANT+ seulement : l\'iPad n\'a pas de radio ANT+.', '—'],
  ['impossible', 'CSAFE, USB, série', 'Life Fitness, Precor et tapis de club avec port CSAFE/USB : un iPad ne peut pas y accéder depuis une page web.', '—'],
  ['impossible', 'Applications fermées', 'Peloton Tread, Tonal, tapis liés uniquement à leur application (iFit récent, Peloton) : aucune interface ouverte.', '—']
];
function tmCompatHTML() {
  const col = { 'testé': '#3ddc84', 'expérimental': '#e8c547', 'lecture seule': '#8fc1ff', 'pas encore': '#b0b8c0', 'impossible': '#ff8080' };
  return `<h3>Tapis compatibles</h3><p class="stats">« Testé » : essayé sur un vrai tapis. « Expérimental » : programmé selon la description publique du protocole, jamais essayé sur un vrai tapis : reste près du bouton STOP du tapis la première fois. « Impossible » : un iPad ne peut pas joindre ce tapis depuis une page web. Sur iPad, utilise l'app Bluefy.</p>
    ${TM_LIST.map(([st, nm, desc, how]) => `<div style="padding:9px 0;border-top:1px solid var(--line)"><div style="display:flex;gap:8px;align-items:center"><b style="flex:1">${esc(nm)}</b><span class="tag" style="background:${col[st]}22;color:${col[st]}">${st}</span></div><div class="stats">${esc(desc)}</div>${how !== '—' ? `<div class="stats" style="font-size:12px">Connexion : ${esc(how)}</div>` : ''}</div>`).join('')}
    <p class="stats" style="margin-top:8px">Ton tapis n'est pas dans la liste ? Essaie « Autre tapis Bluetooth » : l'app reconnaît le protocole toute seule. Sinon, un capteur de foulée marche avec n'importe quel tapis.</p>`;
}
function showTmCompat() {
  let sh = $('tmSheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'tmSheet'; sh.className = 'sheet'; sh.style.zIndex = 50; document.body.appendChild(sh); }
  sh.innerHTML = `<div class="sheetBox">${tmCompatHTML()}<div class="row" style="margin-top:12px"><button id="tmSheetX">Fermer</button></div></div>`; sh.classList.remove('hide');
  $('tmSheetX').onclick = () => sh.classList.add('hide');
}

function onConnected(demo) {
  $('connectCard').classList.add('hide'); $('live').classList.remove('hide');
  safe(renderSetup);
  $('notice').classList.toggle('hide', demo);
  rebuildProgram(); applyUnits();
}


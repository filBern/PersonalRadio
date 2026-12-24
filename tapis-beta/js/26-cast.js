/* PeakRun · Écran du projecteur
   Le projecteur ouvre tapis/?ecran : il affiche un code. Sur l'iPad (Plus › Réglages), tu entres ce code :
   l'iPad envoie la course en vidéo au projecteur, directement par le Wi-Fi (WebRTC), et reste la manette (STOP compris).
   La mise en relation passe par un relais public (ntfy.sh), chiffrée avec une clé tirée du code : personne d'autre ne peut la lire.
   Aucun compte, aucune donnée gardée en ligne. Le pilotage du tapis ne change pas : il reste entièrement sur l'iPad. */
const CAST = { pc: null, st: 'off', cv: null, g: null, sig: null, key: null, self: null, raf: 0, retry: 0, lastFrame: 0 };
const CAST_ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const castScreenMode = /[?&]ecran\b/.test(location.search), castLocal = /[?&]sig=bc\b/.test(location.search);
const castClean = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

/* ---------- Chiffrement et relais ---------- */
async function castKeys(code) {
  const enc = new TextEncoder(), c = castClean(code);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('peakrun-ecran:' + c)));
  const topic = 'peakrun-' + [...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
  const base = await crypto.subtle.importKey('raw', enc.encode(c), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('peakrun-ecran-sel'), iterations: 60000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { topic, key };
}
const castB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return btoa(s); };
async function castSeal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12); return castB64(all);
}
async function castOpen(key, s) {
  const all = Uint8Array.from(atob(s), c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))));
}
// état du relais, affiché sur les deux appareils pour trouver ce qui bloque
const CAST_RELAY = { listen: '…', send: '', n: 0, got: 0, err: '' };
function castRelayTxt() {
  const R = CAST_RELAY, L = { '…': '⏳ connexion au relais', ok: '✅ relais joint', err: '❌ relais injoignable' }[R.listen] || R.listen;
  return `${L}${R.n ? ` · envoyés ${R.n}` : ''}${R.got ? ` · reçus ${R.got}` : ''}${R.send === 'err' ? ' · ❌ envoi refusé' : ''}${R.err ? ' · ' + R.err : ''}`;
}
function castSig(topic, onRaw) { // relais : ntfy.sh (messages de 4 Ko au plus, d'où le découpage) ; BroadcastChannel pour les tests
  const up = () => safe(() => { const e = $('castRelay'); if (e) e.textContent = castRelayTxt(); });
  if (castLocal) { const bc = new BroadcastChannel(topic); CAST_RELAY.listen = 'ok'; up(); bc.onmessage = e => { CAST_RELAY.got++; up(); onRaw(e.data); }; return { send: m => { CAST_RELAY.n++; up(); bc.postMessage(m); }, close: () => bc.close() }; }
  let es; try { es = new EventSource('https://ntfy.sh/' + topic + '/sse'); } catch (e) { CAST_RELAY.listen = 'err'; CAST_RELAY.err = e.message; up(); }
  if (es) {
    es.onopen = () => { CAST_RELAY.listen = 'ok'; up(); };
    es.onerror = () => { if (es.readyState !== 1) { CAST_RELAY.listen = 'err'; up(); } };
    es.onmessage = e => { try { const j = JSON.parse(e.data); if (j.event === 'open') { CAST_RELAY.listen = 'ok'; up(); } if (j.event === 'message' && j.message) { CAST_RELAY.got++; up(); onRaw(j.message); } } catch (x) {} };
  }
  return { send: m => fetch('https://ntfy.sh/' + topic, { method: 'POST', body: m }).then(r => { CAST_RELAY.n++; CAST_RELAY.send = r.ok ? 'ok' : 'err'; if (!r.ok) CAST_RELAY.err = 'code ' + r.status; up(); }).catch(e => { CAST_RELAY.send = 'err'; CAST_RELAY.err = e.message; up(); }), close: () => es && es.close() };
}
async function castSend(sig, key, obj) {
  const s = await castSeal(key, obj), id = Math.random().toString(36).slice(2, 8), N = 3800, n = Math.ceil(s.length / N);
  for (let i = 0; i < n; i++) await sig.send(`PR1|${id}|${i}|${n}|${s.slice(i * N, (i + 1) * N)}`);
}
const CAST_PARTS = {};
async function castRecv(key, raw) { // recolle les morceaux, puis déchiffre ; un message d'un autre code est ignoré
  const m = /^PR1\|(\w+)\|(\d+)\|(\d+)\|(.*)$/s.exec(raw || ''); if (!m) return null;
  const [, id, i, n, part] = m, P = CAST_PARTS[id] || (CAST_PARTS[id] = []); P[+i] = part;
  if (P.filter(x => x != null).length < +n) return null;
  delete CAST_PARTS[id];
  try { return await castOpen(key, P.join('')); } catch (e) { return null; }
}
const castGather = pc => new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });
const CAST_ICE = { iceServers: castLocal ? [] : [{ urls: 'stun:stun.l.google.com:19302' }] };

/* ---------- iPad : image envoyée (la 3D telle quelle, avec un affichage lisible de loin) ---------- */
function castCanvas() {
  if (CAST.cv) return;
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; CAST.cv = cv; CAST.g = cv.getContext('2d');
}
const castTxt = id => { const e = $(id); return e && !e.closest('.hide') ? (e.innerText || '').trim() : ''; };
function castPanel(g, x, y, lines, o = {}) {
  const fs = o.fs || 26, lh = fs * 1.28, pad = 16; g.font = `600 ${fs}px "PR Sans", system-ui, sans-serif`;
  const w = o.w || Math.max(...lines.map(l => g.measureText(l).width)) + pad * 2, h = lines.length * lh + pad * 1.4;
  const X = o.right ? x - w : o.center ? x - w / 2 : x;
  g.fillStyle = 'rgba(14,18,24,.62)'; g.beginPath(); g.roundRect(X, y, w, h, 14); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'top';
  lines.forEach((l, i) => { g.font = `${i === 0 && o.bold ? 800 : 600} ${i === 0 && o.big ? fs * 1.5 : fs}px ${i === 0 && o.big ? '"PR Cond",' : '"PR Sans",'} system-ui, sans-serif`; g.fillText(l, X + pad, y + pad * 0.7 + i * lh + (i > 0 && o.big ? fs * 0.5 : 0)); });
  return h;
}
function castHUD(g) { // la course ou la séance 3D : les infos du panneau de l'iPad, en grand
  const W = 1280;
  if (arena.mode === 'race' && race.active) {
    const name = (race.course && race.course.name) || '';
    castPanel(g, W / 2, 18, [castTxt('aClock') || '0:00', name], { center: true, big: true, bold: true, fs: 24 });
    const pos = castTxt('aPos').replace(/\s+/g, ' '); if (pos) castPanel(g, W - 20, 18, [pos], { right: true, fs: 40 });
    const info = castTxt('aInfo').split('\n').filter(Boolean).slice(0, 5); if (info.length) castPanel(g, 20, 18, info, { fs: 24 });
    const board = [...document.querySelectorAll('#aBoard > div')].slice(0, 5).map(d => [...d.children].map(c => (c.innerText || '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ')); if (board.length) castPanel(g, 20, 230, board, { fs: 21 });
    if (race.en != null && race.state === 'run') { const x = W - 300, y = 110; g.fillStyle = 'rgba(14,18,24,.62)'; g.beginPath(); g.roundRect(x, y, 280, 44, 12); g.fill(); g.fillStyle = race.en < 25 ? '#ff6b4a' : race.en < 50 ? '#f2c14e' : '#38c172'; g.beginPath(); g.roundRect(x + 10, y + 10, 260 * Math.max(0, Math.min(1, race.en / 100)), 24, 8); g.fill(); g.fillStyle = '#fff'; g.font = '700 18px "PR Sans", system-ui'; g.fillText('Énergie ' + Math.round(race.en), x + 16, y + 13); }
    const nx = castTxt('aNext'); if (nx) castPanel(g, W / 2, 600, [nx.replace(/\s+/g, ' ')], { center: true, fs: 26 });
    const cd = castTxt('aCount'); if (cd) { g.font = '900 220px "PR Cond", system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 8; g.strokeText(cd, W / 2, 230); g.fillText(cd, W / 2, 230); g.textAlign = 'left'; }
    const wt = castTxt('aWarmT'); if (wt) castPanel(g, W / 2, 260, ['Échauffement ' + wt, castTxt('aWarmS')].filter(Boolean), { center: true, big: true, fs: 26 });
    if (race.state === 'done') castPanel(g, W / 2, 280, ['🏁 Arrivée', pos ? pos + ' place' : ''].filter(Boolean), { center: true, big: true, bold: true, fs: 30 });
  } else {
    const info = castTxt('aInfo').split('\n').filter(Boolean).slice(0, 6); if (info.length) castPanel(g, 20, 18, info, { fs: 26 });
    const seg = [castTxt('segName'), castTxt('segLeft')].filter(Boolean); if (seg.length) castPanel(g, W - 20, 18, seg, { right: true, big: true, fs: 26 });
  }
}
function castWorkScreen(g) { // séance sans 3D : grand tableau lisible de loin
  const W = 1280, H = 720; g.fillStyle = '#12171d'; g.fillRect(0, 0, W, H);
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, 'rgba(47,158,102,.25)'); gr.addColorStop(1, 'rgba(15,124,140,.15)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  g.font = '800 54px "PR Cond", system-ui'; g.fillText(castTxt('segName') || (run.w && run.w.name) || 'Séance', W / 2, 92);
  g.font = '900 230px "PR Cond", system-ui'; g.fillText(castTxt('segLeft') || castTxt('vTime') || '', W / 2, 330);
  g.font = '600 30px "PR Sans", system-ui'; g.fillStyle = '#cfd8df'; g.fillText(castTxt('segTarget').replace(/\s+/g, ' '), W / 2, 385);
  const cells = [['Vitesse (' + uS() + ')', castTxt('vSpeed')], ['Pente (%)', castTxt('vInc')], ['Temps', castTxt('vTime')], ['Distance (' + uD() + ')', castTxt('vDist')]];
  cells.forEach(([l, v], i) => { const x = W / 8 + i * W / 4; g.fillStyle = '#fff'; g.font = '800 64px "PR Cond", system-ui'; g.fillText((v || '–').split('\n')[0], x, 520); g.fillStyle = '#9fb0bd'; g.font = '600 24px "PR Sans", system-ui'; g.fillText(l, x, 556); });
  const nx = (castTxt('segNext') || castTxt('upNext')).replace(/\s+/g, ' '); if (nx) { g.fillStyle = '#cfd8df'; g.font = '600 28px "PR Sans", system-ui'; g.fillText(nx.slice(0, 80), W / 2, 640); }
  if (run.w && run.w.segs) { const tot = run.w.segs.reduce((a, x) => a + x.d, 0), f = Math.min(1, (run.total || 0) / tot); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(80, 676, W - 160, 12); g.fillStyle = '#38c172'; g.fillRect(80, 676, (W - 160) * f, 12); }
  g.textAlign = 'left';
}
function castIdle(g) {
  const W = 1280, H = 720; g.fillStyle = '#12171d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 120px "PR Cond", system-ui'; g.fillText('PeakRun', W / 2, 330);
  g.font = '600 34px "PR Sans", system-ui'; g.fillStyle = '#cfd8df'; g.fillText('Prêt. Lance une séance ou une course sur l\'iPad.', W / 2, 400);
  g.font = '700 40px "PR Sans", system-ui'; g.fillStyle = '#9fb0bd'; g.fillText(new Date().toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }), W / 2, 480);
  g.textAlign = 'left';
}
function castCover(g, src) { const W = 1280, H = 720, k = Math.max(W / src.width, H / src.height), w = src.width * k, h = src.height * k; g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h); }
function castTick() { // sans 3D (ou si la 3D ne dessine plus) : on dessine nous-mêmes, 15 fois par seconde
  if (CAST.st === 'off') return;
  const w = arena.open && arena.world;
  if (w) w.onFrame = src => { castCover(CAST.g, src); castHUD(CAST.g); CAST.lastFrame = performance.now(); };
  if (!w || performance.now() - CAST.lastFrame > 500) { if (run.w) castWorkScreen(CAST.g); else castIdle(CAST.g); }
}
async function castConnect(code) {
  code = castClean(code); if (code.length !== 6) return toast('Le code a 6 caractères : il est affiché sur le projecteur.');
  castStop(true); store.set('castCode', code);
  CAST.st = 'connecting'; CAST.self = 'i' + Math.random().toString(36).slice(2, 8); castUI();
  try {
    const { topic, key } = await castKeys(code); CAST.key = key; castCanvas();
    const pc = new RTCPeerConnection(CAST_ICE); CAST.pc = pc;
    const stream = CAST.cv.captureStream(30); stream.getTracks().forEach(t => { t.contentHint = 'motion'; const s = pc.addTrack(t, stream); safe(() => { const p = s.getParameters(); p.encodings = [{ maxBitrate: 6e6, maxFramerate: 30 }]; p.degradationPreference = 'maintain-framerate'; s.setParameters(p).catch(() => {}); }); });
    CAST.sig = castSig(topic, async raw => { const m = await castRecv(key, raw); if (!m || m.from === CAST.self) return;
      if (m.k === 'ready' && CAST.pc === pc && !CAST.offered) { CAST.offered = true; sendOffer(); } // le projecteur écoute : on envoie l'offre, une seule fois
      if (m.k === 'answer' && pc.signalingState === 'have-local-offer') { await pc.setRemoteDescription(m.d); CAST.st = 'linking'; castUI(); }
      if (m.k === 'bye') { castStop(true); toast('📽 Le projecteur a fermé l\'écran.'); } });
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') { CAST.st = 'on'; clearInterval(CAST.retry); toast('📽 Projecteur connecté : la course s\'affiche en grand.'); }
      else if (s === 'failed') { CAST.st = 'failed'; }
      else if (s === 'disconnected' || s === 'closed') CAST.st = CAST.st === 'off' ? 'off' : 'lost';
      castUI();
    };
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer); await castGather(pc);
    // échange économe (le relais limite les messages par jour) : un « bonjour », le projecteur répond « prêt », puis l'offre
    const sendOffer = () => castSend(CAST.sig, key, { k: 'offer', from: CAST.self, d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    const hello = () => castSend(CAST.sig, key, { k: 'hello', from: CAST.self });
    CAST.offered = false; await hello(); let n = 0;
    CAST.retry = setInterval(() => {
      if (CAST.pc !== pc || pc.connectionState === 'connected') return clearInterval(CAST.retry);
      if (++n > 6) { clearInterval(CAST.retry); CAST.st = 'failed'; castUI(); return; }
      if (!CAST.offered) hello(); else if (pc.signalingState === 'have-local-offer' && n % 2 === 0) sendOffer(); // pas de réponse : on renvoie, rarement
    }, 12000);
    CAST.raf = setInterval(castTick, 66);
  } catch (e) { CAST.st = 'failed'; CAST_RELAY.err = e.message; castUI(); safe(() => { const r = $('castRelay'); if (r) r.textContent = castRelayTxt(); log('écran : ' + e.message); }); }
}
function castStop(quiet) {
  clearInterval(CAST.retry); clearInterval(CAST.raf);
  if (CAST.sig && CAST.key && CAST.pc && !quiet) safe(() => castSend(CAST.sig, CAST.key, { k: 'bye', from: CAST.self }));
  safe(() => CAST.pc && CAST.pc.close()); setTimeout(() => safe(() => CAST.sig && CAST.sig.close()), quiet ? 0 : 1500);
  if (arena.world) arena.world.onFrame = null;
  CAST.pc = null; CAST.st = 'off'; castUI();
}
const CAST_ST = { off: '', connecting: '⏳ Recherche du projecteur… (l\'écran doit être ouvert sur le projecteur)', linking: '🔗 Projecteur trouvé, connexion…', on: '✅ Connecté : la course et les séances s\'affichent sur le projecteur.', lost: '⚠ Connexion perdue. Touche Reconnecter.', failed: '⚠ Pas de connexion. Vérifie que le projecteur et l\'iPad sont sur le même Wi-Fi et que le code est le bon. Si l\'envoi est refusé, le relais limite le nombre de messages par jour : réessaie plus tard.' };
function castUI() {
  const st = $('castSt'); if (st) { st.textContent = CAST_ST[CAST.st] || ''; st.classList.toggle('hide', CAST.st === 'off'); }
  const go = $('castGo'), stop = $('castStop'); if (go) go.textContent = CAST.st === 'off' ? 'Connecter' : 'Reconnecter'; if (stop) stop.classList.toggle('hide', CAST.st === 'off');
  document.body.classList.toggle('casting', CAST.st === 'on');
}
function castCardInit() {
  const sec = $('t-set'); if (!sec || $('castCard')) return;
  const el = document.createElement('div'); el.className = 'card'; el.id = 'castCard'; el.style.fontSize = '14px';
  const url = location.origin + location.pathname.replace(/index\.html$/, '') + '?ecran';
  el.innerHTML = `<b>📽 Écran du projecteur</b>
    <div class="stats" style="margin-top:4px">Sur le projecteur, ouvre <b>${esc(url.replace(/^https?:\/\//, ''))}</b> : un code s'affiche. Entre-le ici. La course s'affiche en grand sur le projecteur, et l'iPad reste ta manette (STOP compris). Les deux doivent être sur le même Wi-Fi.</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input id="castCode" maxlength="7" placeholder="CODE" autocomplete="off" autocapitalize="characters" style="width:130px;text-transform:uppercase;letter-spacing:3px;font-weight:700" value="${esc(store.get('castCode', ''))}"><button class="primary" id="castGo">Connecter</button><button id="castStop" class="hide">Arrêter</button></div>
    <div class="stats hide" id="castSt" style="margin-top:6px"></div><div class="stats" id="castRelay" style="margin-top:2px;font-size:12px"></div>`;
  sec.prepend(el);
  $('castGo').onclick = () => castConnect($('castCode').value);
  $('castStop').onclick = () => castStop();
  castUI();
}

/* ---------- Projecteur : la page « écran » ---------- */
async function castScreenInit() {
  document.body.classList.add('castScreen');
  let code = castClean(store.get('ecranCode', ''));
  if (code.length !== 6) { const r = crypto.getRandomValues(new Uint8Array(6)); code = [...r].map(b => CAST_ALPH[b % CAST_ALPH.length]).join(''); store.set('ecranCode', code); }
  const el = document.createElement('div'); el.id = 'castScr';
  el.innerHTML = `<video id="castVid" autoplay playsinline muted></video>
    <div id="castWait"><div class="cwLogo">PeakRun</div><div class="cwTxt">Sur l'iPad : Plus › Réglages › Écran du projecteur, entre ce code</div><div class="cwCode">${code.slice(0, 3)} ${code.slice(3)}</div><div class="cwSt" id="castScrSt">En attente de l'iPad…</div><div class="cwSt" id="castRelay" style="font-size:clamp(13px,1.4vw,18px);margin-top:8px"></div><div class="cwSt" style="font-size:12px;opacity:.6;margin-top:6px">${esc(((navigator.userAgent.match(/Android [\d.]+/) || [''])[0] + ' ' + (navigator.userAgent.match(/Chrome\/[\d]+/) || [''])[0]).trim())}</div><button id="castFull">⛶ Plein écran</button></div>`;
  document.body.appendChild(el);
  const vid = $('castVid'), wait = $('castWait'), stEl = $('castScrSt');
  if (typeof RTCPeerConnection === 'undefined' || !(window.crypto && crypto.subtle) || typeof EventSource === 'undefined') { // vieux navigateur de télé : on le dit tout de suite
    el.querySelector('.cwCode').classList.add('hide');
    stEl.innerHTML = 'Ce navigateur ne peut pas recevoir la vidéo directe (WebRTC).<br>Sur une télé Samsung ou une Apple TV, utilise plutôt la recopie de l\'écran de l\'iPad (AirPlay) depuis le centre de contrôle.';
    return;
  }
  document.documentElement.style.background = '#0d1115'; // vieux navigateurs de projecteur : tout le fond en noir
  const full = () => { const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen || d.webkitRequestFullScreen || d.mozRequestFullScreen; if (f) safe(() => { const r = f.call(d); if (r && r.catch) r.catch(() => {}); }); };
  const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  $('castFull').onclick = full;
  vid.onclick = () => { if (!isFull()) full(); }; // un clic de la télécommande sur l'image remet en plein écran
  const wake = async () => { try { CAST.wl = await navigator.wakeLock.request('screen'); } catch (e) {} };
  wake(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
  let topic, key; try { ({ topic, key } = await castKeys(code)); } catch (e) { stEl.textContent = '❌ Chiffrement impossible dans ce navigateur : ' + e.message; return; }
  CAST.self = 'e' + Math.random().toString(36).slice(2, 8);
  let pc = null, lastSdp = '', lastAns = null;
  const show = on => { wait.classList.toggle('hide', on); vid.classList.toggle('hide', !on); };
  show(false);
  const sig = castSig(topic, async raw => {
    const m = await castRecv(key, raw); if (!m || m.from === CAST.self) return;
    if (m.k === 'bye') { safe(() => pc && pc.close()); pc = null; lastSdp = ''; show(false); stEl.textContent = 'L\'iPad a arrêté la diffusion. En attente…'; return; }
    if (m.k === 'hello') { stEl.textContent = 'iPad trouvé…'; castSend(sig, key, { k: 'ready', from: CAST.self }); return; }
    if (m.k !== 'offer') return;
    if (m.d.sdp === lastSdp) { if (lastAns) castSend(sig, key, lastAns); return; } // même offre renvoyée : on renvoie la même réponse
    safe(() => pc && pc.close()); lastSdp = m.d.sdp; lastAns = null; stEl.textContent = 'iPad trouvé, connexion…';
    const p = pc = new RTCPeerConnection(CAST_ICE);
    p.ontrack = e => { vid.srcObject = e.streams[0] || new MediaStream([e.track]); vid.play().catch(() => {}); };
    p.onconnectionstatechange = () => { const s = p.connectionState; if (p !== pc) return;
      if (s === 'connected') show(true);
      if (s === 'failed' || s === 'disconnected' || s === 'closed') { show(false); stEl.textContent = s === 'failed' ? 'Connexion impossible : l\'iPad et le projecteur sont-ils sur le même Wi-Fi ?' : 'Connexion perdue. En attente de l\'iPad…'; } };
    await p.setRemoteDescription(m.d); await p.setLocalDescription(await p.createAnswer()); await castGather(p);
    lastAns = { k: 'answer', from: CAST.self, d: { type: p.localDescription.type, sdp: p.localDescription.sdp } }; castSend(sig, key, lastAns);
  });
}
if (castScreenMode) castScreenInit().catch(e => { const s = $('castScrSt'); if (s) s.textContent = '❌ ' + e.message; }); else safe(castCardInit);

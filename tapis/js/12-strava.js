/* PeakRun · Envoi à Strava */
/* ================= Envoi automatique à Strava (une connexion par profil, facultative) =================
   Chaque profil peut relier son propre compte Strava. Strava demande une « application API » :
   chaque personne crée la sienne (gratuit, réglages Strava › API), ce qui convient au mode « un seul athlète »
   des nouvelles applications Strava. L'ID et le secret restent sur cet appareil, dans le profil.
   Séances et courses sur tapis : envoyées en fichier TCX (marquées « intérieur »).
   Muscu et pilates : créées comme activités manuelles (durée, description). */
const STRAVA = {
  api: 'https://www.strava.com/api/v3', auth: 'https://www.strava.com/oauth/authorize', tok: 'https://www.strava.com/oauth/token',
  cfg(st = store) { return Object.assign({ clientId: '', secret: '', relay: '', access: '', refresh: '', exp: 0, athlete: null, auto: true, muscu: true, since: 0 }, st.get('strava', {}) || {}); },
  save(c, st = store) { st.set('strava', c); },
  connected(c = this.cfg()) { return !!(c.refresh && c.clientId); },
  redirect() { return location.origin + location.pathname; }
};
// échange de jeton : directement chez Strava, ou par un relais si l'utilisateur en a configuré un
async function stravaToken(c, params) {
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, ...params });
  const url = c.relay ? c.relay.replace(/\/+$/, '') + '/oauth/token' : STRAVA.tok;
  let r;
  try { r = await fetch(url, { method: 'POST', body }); }
  catch (e) { throw new Error(c.relay ? 'relais injoignable' : 'Strava refuse l\'échange direct depuis le navigateur (CORS). Ajoute un relais dans les réglages Strava.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error((j.message || 'échec') + (j.errors ? ' · ' + JSON.stringify(j.errors) : ''));
  return j;
}
async function stravaAccess(st = store) {
  const c = STRAVA.cfg(st); if (!STRAVA.connected(c)) throw new Error('pas connecté');
  if (c.access && c.exp * 1000 > Date.now() + 120000) return c.access;
  const j = await stravaToken(c, { grant_type: 'refresh_token', refresh_token: c.refresh });
  c.access = j.access_token; c.refresh = j.refresh_token || c.refresh; c.exp = j.expires_at || 0; STRAVA.save(c, st); return c.access;
}
// 1) bouton Connecter : page d'autorisation Strava ; 2) au retour, la page reçoit ?code=…&state=strava.<profil>
function stravaConnect() {
  const c = STRAVA.cfg(); if (!c.clientId || !c.secret) return toast('Entre d\'abord l\'ID client et le secret de ton application Strava.');
  const st = 'strava.' + PID + '.' + Math.random().toString(36).slice(2, 8); gstore.set('stravaState', st);
  location.href = STRAVA.auth + '?' + new URLSearchParams({ client_id: c.clientId, response_type: 'code', redirect_uri: STRAVA.redirect(), approval_prompt: 'auto', scope: 'activity:write,read', state: st });
}
async function stravaCallback() {
  const q = new URLSearchParams(location.search), state = q.get('state') || '';
  if (!state.startsWith('strava.')) return;
  history.replaceState(null, '', location.pathname); // retire le code de l'adresse
  const pid = state.split('.')[1], exp = gstore.get('stravaState', ''); gstore.set('stravaState', '');
  const st = makeStore(pfxOf(pid));
  if (q.get('error')) return toast('Connexion Strava annulée.');
  if (state !== exp) return toast('Connexion Strava : réponse inattendue, réessaie.');
  if (!(q.get('scope') || '').includes('activity:write')) return toast('Strava : coche « Téléverser tes activités » pour permettre l\'envoi.', 7000);
  try {
    const c = STRAVA.cfg(st), j = await stravaToken(c, { code: q.get('code'), grant_type: 'authorization_code' });
    Object.assign(c, { access: j.access_token, refresh: j.refresh_token, exp: j.expires_at, athlete: j.athlete ? { id: j.athlete.id, name: [j.athlete.firstname, j.athlete.lastname].filter(Boolean).join(' ') } : null, since: Date.now() });
    STRAVA.save(c, st); toast('Strava connecté' + (c.athlete ? ' : ' + c.athlete.name : '') + ' ✓', 5000); log('strava : connecté (profil ' + pid + ')');
    safe(renderStravaCard);
  } catch (e) { toast('Connexion Strava impossible : ' + e.message, 9000); log('strava : ' + e.message); }
}
function stravaDisconnect() {
  const c = STRAVA.cfg(), tok = c.access;
  Object.assign(c, { access: '', refresh: '', exp: 0, athlete: null }); STRAVA.save(c);
  if (tok) fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', body: new URLSearchParams({ access_token: tok }) }).catch(() => {});
  toast('Strava déconnecté pour ce profil.'); safe(renderStravaCard);
}
/* ---------- File d'envoi ---------- */
const stravaSent = () => store.get('stravaSent', {}); // clé -> { s: 'ok'|'err'|'wait', id, up, msg, t }
function stravaMark(k, v) { const m = stravaSent(); m[k] = { ...(m[k] || {}), ...v, t: Date.now() }; const ks = Object.keys(m); if (ks.length > 400) ks.sort((a, b) => m[a].t - m[b].t).slice(0, ks.length - 400).forEach(x => delete m[x]); store.set('stravaSent', m); }
function stravaQueue() {
  const c = STRAVA.cfg(); if (!STRAVA.connected(c) || !c.auto) return [];
  const sent = stravaSent(), since = c.since || 0, out = [];
  for (const x of store.get('history', [])) { const k = 'h:' + x.date; if (!x.est && Date.parse(x.date) >= since && !(sent[k] && sent[k].s === 'ok') && (x.km > 0.05 || x.sec > 120)) out.push({ k, kind: 'run', x }); }
  if (c.muscu) for (const x of store.get('muscu', [])) { const k = 'm:' + x.date; if (Date.parse(x.date) >= since && !(sent[k] && sent[k].s === 'ok') && x.sec > 60) out.push({ k, kind: 'mus', x }); }
  return out.filter(q => !(sent[q.k] && sent[q.k].s === 'err' && sent[q.k].n >= 3 && Date.now() - sent[q.k].t < 6 * 3600 * 1000));
}
let stravaBusy = false;
async function stravaSync(force) {
  if (stravaBusy || (typeof isDemo === 'function' && isDemo() && !force)) return;
  if (!navigator.onLine) return;
  const q = stravaQueue(); if (!q.length) return;
  stravaBusy = true;
  try {
    const tok = await stravaAccess();
    for (const it of q.slice(0, 5)) {
      try { if (it.kind === 'run') await stravaUploadRun(tok, it); else await stravaCreateMus(tok, it); }
      catch (e) { const n = ((stravaSent()[it.k] || {}).n || 0) + 1; stravaMark(it.k, { s: 'err', msg: e.message, n }); log('strava : ' + e.message); }
    }
  } catch (e) { log('strava : ' + e.message); if (force) toast('Strava : ' + e.message, 8000); }
  stravaBusy = false; safe(renderStravaCard);
}
function stravaDesc(x, extra) {
  const parts = [];
  if (x.km) parts.push((+x.km).toFixed(2).replace('.', ',') + ' km'); if (x.dplus) parts.push('D+ ' + x.dplus + ' m'); if (x.hr) parts.push('pouls moyen ' + x.hr);
  if (x.rank) parts.push('course virtuelle : ' + (x.rank === 1 ? '1er' : x.rank + 'e') + ' sur ' + x.of);
  if (x.note) parts.push('📝 ' + x.note);
  return [parts.join(' · '), extra, 'Fait sur tapis avec PeakRun'].filter(Boolean).join('\n');
}
async function stravaUploadRun(tok, it) {
  const x = it.x, fd = new FormData();
  fd.append('file', new Blob([tcxOf(x)], { type: 'application/vnd.garmin.tcx+xml' }), 'tapis.tcx');
  fd.append('data_type', 'tcx'); fd.append('trainer', '1'); fd.append('name', x.name || 'Course sur tapis');
  fd.append('description', stravaDesc(x)); fd.append('external_id', 'tapis-' + PID + '-' + Date.parse(x.date));
  const r = await fetch(STRAVA.api + '/uploads', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('envoi refusé (' + r.status + ') ' + (j.message || ''));
  stravaMark(it.k, { s: 'wait', up: j.id }); log('strava : « ' + x.name + ' » envoyé, traitement en cours');
  // Strava traite le fichier en quelques secondes : on récupère le lien de l'activité
  for (let k = 0; k < 6; k++) {
    await sleep(2500);
    const s = await fetch(STRAVA.api + '/uploads/' + j.id, { headers: { Authorization: 'Bearer ' + tok } }).then(r2 => r2.json()).catch(() => null);
    if (!s) continue;
    if (s.activity_id) { stravaMark(it.k, { s: 'ok', id: s.activity_id }); toast('Envoyé à Strava ✓ ' + (x.name || ''), 4000); return; }
    if (s.error) { if (/duplicate/i.test(s.error)) { stravaMark(it.k, { s: 'ok', msg: 'déjà sur Strava' }); return; } throw new Error(s.error); }
  }
  stravaMark(it.k, { s: 'ok', msg: 'envoyé (traitement Strava en cours)' });
}
async function stravaCreateMus(tok, it) {
  const x = it.x, pil = x.id === 'pilates' || /pilates/i.test(x.name || '');
  const start = new Date(Date.parse(x.date) - (x.sec || 0) * 1000), pad = n => String(n).padStart(2, '0');
  const local = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}T${pad(start.getHours())}:${pad(start.getMinutes())}:${pad(start.getSeconds())}`;
  let det = '';
  try { if (Array.isArray(x.det)) { const g = []; for (const [ex, kg, r, t] of x.det) { let G = g.find(y => y.ex === ex); if (!G) g.push(G = { ex, s: [] }); G.s.push(t ? r + ' s' : (kg ? String(kg).replace('.', ',') + ' kg × ' : '') + r); }
    det = g.map(G => ((typeof MX !== 'undefined' && MX[G.ex] && MX[G.ex].nm) || G.ex) + ' : ' + G.s.join(', ')).join('\n'); } } catch (e) {}
  const desc = [x.vol ? Math.round(x.vol) + ' kg soulevés au total' : '', x.sets ? x.sets + ' séries' : '', x.rpe ? 'effort ' + x.rpe + '/10' : ''].filter(Boolean).join(' · ');
  const body = { name: x.name || (pil ? 'Pilates' : 'Musculation'), sport_type: pil ? 'Pilates' : 'WeightTraining', start_date_local: local, elapsed_time: Math.max(60, Math.round(x.sec || 0)), description: [desc, det, 'Séance guidée avec PeakRun'].filter(Boolean).join('\n'), trainer: 1 };
  const r = await fetch(STRAVA.api + '/activities', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('création refusée (' + r.status + ') ' + (j.message || ''));
  stravaMark(it.k, { s: 'ok', id: j.id }); toast('Envoyé à Strava ✓ ' + body.name, 4000);
}
/* ---------- Réglages › Strava ---------- */
function renderStravaCard() {
  const el = $('stravaCard'); if (!el) return;
  const c = STRAVA.cfg(), ok = STRAVA.connected(c), sent = stravaSent(), q = ok ? stravaQueue() : [];
  const recent = Object.entries(sent).sort((a, b) => b[1].t - a[1].t).slice(0, 4);
  el.innerHTML = `<div class="stats">Facultatif, pour le profil <b>${esc(PROFILE.name)}</b> seulement : chaque profil relie son propre compte Strava.</div>
    ${ok ? `<div style="margin-top:10px;font-size:16px">✅ Connecté${c.athlete ? ' : <b>' + esc(c.athlete.name) + '</b>' : ''}</div>
      <label class="toggle"><span>Envoyer automatiquement mes séances et courses sur tapis<small>Activité « Course » marquée intérieur, avec relief, pouls et allure</small></span><input type="checkbox" id="stAuto" ${c.auto ? 'checked' : ''}></label>
      <label class="toggle"><span>Envoyer aussi la muscu et le pilates<small>Activités « Musculation » ou « Pilates » avec le détail des charges</small></span><input type="checkbox" id="stMus" ${c.muscu ? 'checked' : ''}></label>
      <div class="stats" style="margin-top:6px">${q.length ? q.length + ' activité' + (q.length > 1 ? 's' : '') + ' à envoyer.' : 'Tout est à jour.'} Seules les activités faites après la connexion sont envoyées.</div>
      ${recent.length ? '<div class="stats" style="margin-top:6px">' + recent.map(([k, v]) => (v.s === 'ok' ? '✓' : v.s === 'wait' ? '…' : '⚠') + ' ' + new Date(+Date.parse(k.slice(2))).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) + (v.id ? ` · <a href="https://www.strava.com/activities/${v.id}" target="_blank" rel="noopener" style="color:#fc6a3b">voir sur Strava</a>` : '') + (v.s === 'err' ? ' · ' + esc(v.msg || '') : '')).join('<br>') + '</div>' : ''}
      <div class="row" style="margin-top:10px;gap:8px"><button id="stSync">Envoyer maintenant</button><button id="stOff">Déconnecter</button></div>`
    : `<details ${c.clientId ? '' : 'open'} style="margin-top:8px"><summary style="cursor:pointer;font-weight:650">Comment faire (une seule fois, 3 minutes)</summary>
        <ol style="margin:8px 0 0 18px;padding:0;font-size:14px;line-height:1.5">
          <li>Sur strava.com (connecté avec <b>le compte de ce profil</b>), va dans Paramètres › <b>API</b> : <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener" style="color:#fc6a3b">strava.com/settings/api</a>.</li>
          <li>Crée une application : nom « PeakRun », catégorie « Training », site web : l'adresse de cette page, et <b>Domaine du rappel d'autorisation</b> : <code>${esc(location.hostname)}</code>.</li>
          <li>Copie l'<b>ID client</b> et le <b>secret client</b> ci-dessous, puis touche Connecter et accepte « Téléverser tes activités ».</li></ol>
        <div class="stats" style="margin-top:6px">Le secret reste sur cet appareil, dans ce profil seulement. Une nouvelle application Strava accepte un seul athlète : c'est parfait pour un compte personnel.</div></details>
      <div class="set" style="margin-top:10px"><div><label>ID client</label><input id="stId" inputmode="numeric" value="${esc(c.clientId)}" placeholder="ex. 123456"></div>
        <div><label>Secret client</label><input id="stSec" type="password" value="${esc(c.secret)}" placeholder="40 caractères"></div></div>
      <details style="margin-top:8px"><summary style="cursor:pointer;font-size:14px;color:var(--mut)">Avancé : relais (si la connexion échoue)</summary>
        <div class="stats" style="margin:6px 0">Si Strava refuse l'échange directement depuis le navigateur, un petit relais (par exemple un « Worker » Cloudflare gratuit) peut le faire. Il doit transmettre <code>POST /oauth/token</code> à https://www.strava.com/oauth/token et répondre avec l'en-tête Access-Control-Allow-Origin.</div>
        <input id="stRelay" value="${esc(c.relay)}" placeholder="https://mon-relais.workers.dev" style="width:100%"></details>
      <div class="row" style="margin-top:10px"><button class="primary" id="stGo">Connecter Strava</button></div>`}`;
  if (ok) {
    $('stAuto').onchange = () => { const k = STRAVA.cfg(); k.auto = $('stAuto').checked; STRAVA.save(k); renderStravaCard(); };
    $('stMus').onchange = () => { const k = STRAVA.cfg(); k.muscu = $('stMus').checked; STRAVA.save(k); renderStravaCard(); };
    $('stSync').onclick = () => { toast('Envoi à Strava…'); stravaSync(true); };
    $('stOff').onclick = () => { if (confirm('Déconnecter Strava pour ce profil ?')) stravaDisconnect(); };
  } else {
    const sv = () => { const k = STRAVA.cfg(); k.clientId = $('stId').value.trim(); k.secret = $('stSec').value.trim(); k.relay = $('stRelay').value.trim(); STRAVA.save(k); };
    $('stId').onchange = sv; $('stSec').onchange = sv; $('stRelay').onchange = sv;
    $('stGo').onclick = () => { sv(); stravaConnect(); };
  }
}
// au chargement : retour de Strava, puis envoi de ce qui attend ; après chaque activité : envoi
setTimeout(() => { safe(stravaCallback); setTimeout(() => safe(() => stravaSync()), 4000); }, 300);
window.addEventListener('online', () => safe(() => stravaSync()));
safe(renderStravaCard);

/* Musique locale : les commandes sont gérées par la barre inférieure. */
const MUS = { open: false };
let openLocalMusic = () => {};
function musicPanel(show) { openLocalMusic(show); }
function musicAutoStart() {}
// boutons d'ouverture : barre du haut et vue 3D
function musicButtons() {
  const sb = $('setupBar');
  if (sb && !$('sbMus')) { const r = document.createElement('div'); r.className = 'sbRow'; r.innerHTML = '<span class="sbIco">🎵</span><div class="sbTx"><b>Musique</b><span>Fichiers audio de cet appareil</span></div><button id="sbMus" class="musBtn">Ouvrir</button>'; sb.appendChild(r); $('sbMus').onclick = () => musicPanel(!(MUS.open)); }
  const top = $('aCam'); if (top && !$('aMus')) { const b = document.createElement('button'); b.className = 'glass musBtn'; b.id = 'aMus'; b.title = 'Musique'; b.style.cssText = 'color:#fff;font-size:18px;padding:8px 11px'; b.textContent = '🎵'; top.after(b); b.onclick = () => musicPanel(!(MUS.open)); }
}
setTimeout(() => safe(musicButtons), 0);


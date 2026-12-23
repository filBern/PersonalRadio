/* PeakRun · Plans sur mesure par Claude */
/* ================= Plan sur mesure par Claude =================
   L'app envoie à Claude un résumé du profil actif (objectif, allures, limites du tapis, 8 dernières semaines, demande libre),
   sans prénom. Claude répond par un plan en JSON ; l'app le vérifie (vitesses, inclinaisons, durées bornées) avant de l'enregistrer.
   Va-et-vient avec l'app Claude : l'app copie la demande, la personne la colle dans Claude, puis rapporte sa réponse. Le pilotage du tapis reste celui de l'app (clampS / clampI). */
try { localStorage.removeItem('peakrun.claudeKey'); } catch (e) {} // ancienne clé API, plus utilisée
const AI_TYPES = ['facile', 'longue', 'interval', 'dplus', 'course', 'velo', 'muscu', 'autre', 'repos'];
TAGS.autre = 'Autre'; TAGS.course = TAGS.course || 'Course';
const aiMaxS = () => Math.min(settings.maxKmh, ctl.lim ? ctl.lim.maxS : 22, 22);
const aiMaxI = () => Math.max(0, machineMaxI());
const aiGoalDate = () => { const R = store.get('aiReq', {}) || {}; if (R.date !== undefined) return R.date || null; const q = store.get('quest', null) || {}; return q.goal && !q.keepTQ && q.goalDate || null; }; // TrailQuest n'entre pas dans les plans de Claude
const aiDayISO = d => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10);

function aiMakePlan(P) {
  const start = Date.parse(P.start), N = P.weeks.length, cache = {};
  let hasMus = false;
  if (typeof MSESS !== 'undefined') { // séances de muscu de Claude : inscrites comme séances de l'onglet Muscu (minuteur, charges, historique)
    for (let j = MSESS.length - 1; j >= 0; j--) if (MSESS[j].ai) MSESS.splice(j, 1);
    P.weeks.forEach((W, wi) => W.days.forEach((d, k) => { if (d.mus) { hasMus = true; MSESS.push({ id: 'ai-' + P.id + '-' + (wi + 1) + '-' + k, nm: d.title, ico: '🏋️', min: 45, why: d.why || d.detail || '', items: d.mus.map(x => [x.id, 'ai', x.sets, x.reps, x.rest, x.note]), ai: true }); } }));
  }
  const dateOf = (w, k) => new Date(start + ((w - 1) * 7 + k) * 86400000);
  function session(w, k) {
    const key = w + '-' + k; if (cache[key]) return cache[key];
    const base = { w, k, date: dateOf(w, k), id: 'ai-' + P.id + '-' + w + '-' + k };
    const W = P.weeks[w - 1], d = W && W.days[k];
    let s;
    if (!d || d.type === 'repos') s = { ...base, type: 'repos', title: d && d.title || 'Repos', detail: d && d.detail || '', segs: null };
    else if (d.segs) { const segs = d.segs.map(x => Program.B.seg(x.d, x.s, x.i, x.n)); s = { ...base, type: d.type, title: d.title, detail: d.detail, segs, ...Program.stats(segs), note: d.why ? '💡 ' + d.why : '', name: 'S' + w + ' · ' + d.title }; }
    else if (d.mus) s = { ...base, type: 'muscu', title: d.title, detail: d.detail || d.mus.length + ' exercices', segs: null, why: d.why, mus: base.id };
    else if (d.bk) s = { ...base, type: 'velo', title: d.title, detail: d.detail, segs: null, bk: d.bk, why: d.why, sec: d.bk.reduce((a, x) => a + x.d, 0) };
    else s = { ...base, type: d.type, title: d.title, detail: d.detail, segs: null, why: d.why };
    return (cache[key] = s);
  }
  return {
    kind: 'ai', title: P.title, WEEKS: N, session, hasMus,
    weekInfo: w => { let km = 0; for (let k = 0; k < 7; k++) { const s = session(w, k); if (s.segs) km += s.km; } const W = P.weeks[w - 1]; return { vol: Math.round(km), deload: !!(W && /all[eé]g|r[eé]cup|d[eé]charge/i.test(W.phase + ' ' + W.focus)) }; },
    phaseOf: w => ({ name: (P.weeks[w - 1] && P.weeks[w - 1].phase) || 'Plan' }),
    dateOf, weekOfDate: d => { const n = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000); return { w: Math.floor(n / 7) + 1, k: ((n % 7) + 7) % 7 }; }
  };
}

/* ---------- Vérification de la réponse de Claude : tout est borné, rien n'est exécuté tel quel ---------- */
function aiParse(text) {
  let t = String(text || '').replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b <= a) throw new Error('aucun plan trouvé dans la réponse');
  return JSON.parse(t.slice(a, b + 1));
}
function aiNormalize(raw) {
  if (!raw || !Array.isArray(raw.weeks) || !raw.weeks.length) throw new Error('la réponse ne contient pas de semaines');
  const MS = aiMaxS(), MI = aiMaxI(), cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const expand = (list, depth = 0) => { const out = []; for (const x of Array.isArray(list) ? list : []) {
    if (x && !Array.isArray(x) && typeof x === 'object' && depth < 2) { const n = cl(Math.round(+x.rep || 1), 1, 30); for (let j = 0; j < n; j++) out.push(...expand(x.segs, depth + 1)); }
    else if (Array.isArray(x)) out.push(x); } return out; };
  const weeks = raw.weeks.slice(0, 40).map(W => {
    const days = (Array.isArray(W && W.days) ? W.days : []).slice(0, 7).map(d => {
      d = d || {}; let type = AI_TYPES.includes(d.type) ? d.type : 'autre';
      const o = { type, title: str(d.title || TAGS[type] || 'Séance', 60), detail: str(d.detail, 220), why: str(d.why, 220) };
      if (d.lib && typeof trailBuild === 'function') { const b = trailBuild(String(d.lib), +d.n); if (b) { if (!['facile', 'longue', 'interval', 'dplus', 'course'].includes(type)) type = b.type; o.type = type; o.title = str(d.title || b.name, 60); o.why = o.why || b.why; if (!o.detail) o.detail = b.name; d = { ...d, segs: b.segs.map(x => [x.d / 60, x.s, x.i, x.n]) }; } }
      if (type === 'repos') return { type, title: str(d.title || 'Repos', 60), detail: o.detail };
      if (type === 'velo') {
        let tot = 0; const bk = [];
        for (const x of expand(d.segs)) { let p = +x[1]; if (p > 3) p /= 100; const sec = Math.round(cl(+x[0] || 0, 1 / 6, 90) * 60); if (!(p > 0) || tot + sec > 4 * 3600) continue; tot += sec;
          bk.push({ d: sec, p: +cl(p, 0.3, 1.8).toFixed(2), c: Math.round(cl(+x[2] || 90, 50, 120)), i: Math.round(cl(+x[3] || 0, -5, 10)), n: str(x[4] || x[3] && typeof x[3] === 'string' && x[3] || 'Segment', 40) }); }
        return bk.length ? { ...o, bk } : { ...o, type: 'autre' };
      }
      if (['facile', 'longue', 'interval', 'dplus', 'course'].includes(type)) {
        let tot = 0; const segs = [];
        for (const x of expand(d.segs)) { const sec = cl(+x[0] || 0, 1 / 6, 120) * 60, s = +x[1]; if (!(s > 0) || tot + sec > 4 * 3600) continue; tot += sec;
          segs.push({ d: sec, s: Math.round(cl(s, 1, MS) * 10) / 10, i: Math.round(cl(+x[2] || 0, 0, MI) * 2) / 2, n: str(x[3] || 'Segment', 40) }); }
        return segs.length ? { ...o, segs: segs.slice(0, 150) } : { ...o, type: 'autre' };
      }
      if (type === 'muscu' && Array.isArray(d.ex) && typeof MX !== 'undefined') {
        const items = [];
        for (const x of d.ex.slice(0, 14)) { if (!Array.isArray(x) || !MX[x[0]]) continue; const t = MX[x[0]].t === 'time';
          items.push({ id: x[0], sets: Math.round(cl(+x[1] || 3, 1, 6)), reps: t ? String(Math.round(cl(parseInt(x[2]) || 30, 10, 600))) : str(x[2] || '8–12', 10).replace(/(\d)\s*-\s*(\d)/, '$1–$2'), rest: Math.round(cl(+x[3] || 60, 0, 300)), note: str(x[4], 80) }); }
        if (items.length) o.mus = items;
      }
      return o;
    });
    while (days.length < 7) days.push({ type: 'repos', title: 'Repos', detail: '' });
    return { phase: str(W && W.phase || 'Plan', 30), focus: str(W && W.focus, 200), days };
  });
  return { title: str(raw.title || 'Plan de Claude', 50), summary: str(raw.summary, 900), review: str(raw.review, 1500), weeks };
}

/* ---------- Ce que Claude reçoit (aucun prénom, aucune clé) ---------- */
function aiContext(o) {
  const q = store.get('quest', null) || {}, G = q.goal && Coach.GOALS[q.goal], h = store.get('history', []), ml = safe2(() => musLog()) || [];
  const now = new Date(), mon0 = Date.parse(Coach.mondayISO(new Date(now.getTime() - 4 * 86400000)));
  const weeks = [];
  for (let j = 8; j >= 1; j--) { const a = mon0 - j * 7 * 86400000, b = a + 7 * 86400000, hs = h.filter(x => { const t = Date.parse(x.date); return t >= a && t < b; });
    weeks.push({ semaineDu: new Date(a).toISOString().slice(0, 10), seances: hs.filter(x => !x.bike).length, km: +hs.filter(x => !x.bike).reduce((s, x) => s + (x.km || 0), 0).toFixed(1), minutes: Math.round(hs.reduce((s, x) => s + (x.sec || 0), 0) / 60), dplus: Math.round(hs.reduce((s, x) => s + (x.dplus || 0), 0)), velo: hs.filter(x => x.bike).length || undefined,
      muscu: ml.filter(x => { const t = Date.parse(x.date); return t >= a && t < b; }).length || undefined }); }
  const last = h.slice(0, 12).map(x => ({ date: String(x.date).slice(0, 10), seance: x.name, min: Math.round((x.sec || 0) / 60), km: x.bike ? undefined : x.km, dplus: x.dplus || undefined, fcMoy: x.hr, watts: x.w, ressenti: x.feel != null ? FEEL[x.feel] : undefined, velo: x.bike ? true : undefined, sansTapis: x.est ? true : undefined }));
  let adher;
  safe(() => { if (!PLAN || PLAN.kind !== 'ai') return; const out = []; for (let w = Math.max(1, todayWK.w - 3); w < todayWK.w && w <= PLAN.WEEKS; w++) { let nT = 0, nD = 0; for (let k = 0; k < 7; k++) { const s = PLAN.session(w, k); if (s && (s.segs || s.bk)) { nT++; if (done[s.id]) nD++; } } if (nT) out.push(nD + '/' + nT); } if (out.length) adher = 'séances faites par semaine (plan actuel) : ' + out.join(', '); });
  const hr = settings.hr || {}, hrMax = h.reduce((m, x) => Math.max(m, x.hrMax || 0), 0) || undefined;
  return {
    aujourdhui: aiDayISO(now), debutDuPlan: o.start, semainesDemandees: o.n, semaineDepart: o.from || 1,
    objectif: G && !q.keepTQ ? G.label : undefined, dateObjectif: aiGoalDate() || undefined,
    niveau: q.level != null && !q.keepTQ ? Coach.LEVELS[q.level] : undefined, temps5km: q.t5 && !q.keepTQ ? fmtTime(q.t5) : undefined,
    joursDisponibles: Array.isArray(q.days) && !q.keepTQ ? q.days.map(k => Coach.DAYS[k]) : undefined, dureeMaxSeanceMin: q.maxMin && !q.keepTQ ? q.maxMin : undefined,
    allures: Object.fromEntries(Object.entries(settings.p).map(([k, v]) => [k, +(+v).toFixed(1)])),
    tapis: { vitesseMaxKmh: +aiMaxS().toFixed(1), inclinaisonMax: aiMaxI(), inclinaisonMin: 0 },
    velo: o.bike ? { disponible: true, ftpWatts: BK.ftp() } : { disponible: false },
    pouls: hr.cap || hrMax ? { seuilAlerte: hr.cap || undefined, maxObserve: hrMax } : undefined,
    muscu: safe2(() => { const L = musLoads(), D = musDB(), top = Object.entries(L).sort((a, b) => String(b[1].date).localeCompare(String(a[1].date))).slice(0, 15).map(([id, x]) => (MX[id] ? MX[id].nm : id) + ' : ' + x.kg + ' kg × ' + (x.reps || []).join('/')); return { halteresDisponiblesKg: D.length ? D : undefined, dernieresCharges: top.length ? top : undefined }; }),
    historique8Semaines: weeks, dernieresSeances: last, assiduite: adher, demande: o.req || undefined, planActuel: o.cur || undefined
  };
}
const AI_SYS = `Tu es l'entraîneur de l'app PeakRun : un tapis roulant piloté en Bluetooth (vitesse et inclinaison réglées automatiquement à chaque segment), et parfois un vélo d'intérieur piloté en watts. Tu bâtis un plan d'entraînement personnalisé à partir du profil JSON fourni. Réponds UNIQUEMENT par un objet JSON valide, sans texte avant ni après.

Format :
{"title": "titre court (40 caractères max)",
 "summary": "2 à 4 phrases : la logique du plan pour cette personne",
 "weeks": [{"phase": "nom de phase court", "focus": "but de la semaine, une phrase", "days": [7 objets, du lundi au dimanche]}]}

Chaque jour est l'un de :
- Repos : {"type": "repos"}
- Tapis : {"type": "facile"|"longue"|"interval"|"dplus"|"course", "title": "...", "detail": "résumé court", "why": "pourquoi cette séance, une phrase", "segs": [...]}
  segs = liste de [minutes, vitesse km/h, inclinaison %, "nom du segment"]. Pour répéter : {"rep": n, "segs": [[...], [...]]}. Toujours un échauffement et un retour au calme.
- Vélo (seulement si velo.disponible) : {"type": "velo", "title", "detail", "why", "segs": [[minutes, fraction du FTP (ex. 0.75), cadence tr/min, inclinaison % de -5 à 10, "nom"]]} (rep permis)
- Muscu, pilates ou autre activité : {"type": "muscu"|"autre", "title", "detail": "contenu concret, court"}

Règles :
- Exactement semainesDemandees semaines, 7 jours chacune. La semaine 1 commence le lundi debutDuPlan (en mode ajustement, la première semaine renvoyée est la semaine semaineDepart).
- Vitesse entre 3 et tapis.vitesseMaxKmh ; inclinaison entre 0 et tapis.inclinaisonMax (le tapis ne descend pas sous 0 % : simule les descentes à plat, un peu plus vite).
- Pars des allures du profil (km/h : facile, hike = marche rapide en pente, race = allure objectif, tempo, inter, sprint) et ajuste selon l'historique récent, le ressenti et l'assiduité.
- La demande de la personne passe en premier : jours, activités, contraintes, objectif. Respecte les jours disponibles et la durée maximale par séance.
- Progression prudente : volume en hausse d'environ 10 % par semaine au plus, semaine allégée toutes les 3 ou 4 semaines, affûtage avant l'objectif. Si l'historique montre des séances manquées ou jugées très dures, allège.
- C'est un guide général, pas un avis médical : si la demande évoque une douleur, une blessure ou un problème de santé, reste prudent et invite à consulter dans summary.
- Français du Québec, phrases courtes.`;
function aiSysText() {
  const cat = typeof TRAIL !== 'undefined' ? TRAIL.map(T => '- ' + T.id + ' : ' + T.name(T.n[0]) + ' [' + T.fam + ' ; n de ' + T.n[1] + ' à ' + T.n[2] + ', défaut ' + T.n[0] + '] ' + T.why).join('\n') : '';
  return AI_SYS + `

Catalogue de séances de trail (l'app calcule les segments à partir des allures et de l'inclinaison max du tapis) :
${cat}
Pour en utiliser une : {"type": "dplus"|"interval"|"longue"|"facile", "lib": "t-3min", "n": 6, "title": "...", "why": "..."} sans segs (n = répétitions, séries ou minutes selon la séance).

Variété et personnalisation :
- Pioche surtout dans le catalogue, et écris tes propres segs quand rien ne convient.
- Ne répète pas la même séance de qualité avant 3 semaines ; alterne les familles selon la phase : puissance et marche rapide au début, côtes longues et VO2 max ensuite, seuil en montée, relances et vallons près de l'objectif, rappels courts pendant l'affûtage.
- Fais progresser n d'une semaine à l'autre au lieu de changer sans logique.
- Chaque why relie la séance à la demande, à l'historique ou à l'objectif de cette personne.

Muscu (quand la demande ou l'objectif s'y prête : prise de masse, force, prévention, perte de poids…) :
{"type": "muscu", "title": "...", "detail": "résumé court", "why": "...", "ex": [["id_exercice", séries, "répétitions (ex. 8–12)" ou secondes pour un exercice chronométré, repos en secondes, "note courte"]]}
Commence par echauf. 5 à 9 exercices, adaptés au matériel disponible. Fais progresser séries, répétitions ou difficulté d'une semaine à l'autre ; l'app propose les charges d'après les résultats notés. Répartis les groupes musculaires sur la semaine et évite de grosses jambes la veille d'une séance de côtes ou de la sortie longue.
Exercices disponibles (id : nom [matériel]) :
${typeof MX !== 'undefined' ? Object.entries(MX).map(([id, x]) => id + ' : ' + x.nm + ' [' + x.eq + (x.t === 'time' ? ', chronométré' : '') + ']').join('\n') : ''}`;
}
const AI_ADJ = `\n\nMode ajustement : planActuel décrit le plan en cours (semaines passées avec ce qui a été fait, semaines à venir). Réécris seulement les semaines à partir de semaineDepart jusqu'à la fin (semainesDemandees semaines), en gardant l'objectif et la date. Dans summary, dis en une ou deux phrases ce que tu as changé et pourquoi. Ajoute aussi "review" : le bilan de la semaine qui vient de finir, en 3 à 5 phrases, en tutoyant (séances faites ou manquées, volume, pouls et ressenti par rapport aux semaines d'avant, ce qui va bien, ce que tu ajustes).`;
function aiCurrentPlan(P, from) {
  const pl = aiMakePlan(P), out = [], dn = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  for (let w = Math.max(1, from - 2); w <= P.weeks.length; w++) {
    const days = []; for (let k = 0; k < 7; k++) { const s = pl.session(w, k); if (s.type === 'repos') continue; days.push(dn[k] + ' : ' + s.title + (s.sec ? ' (' + Math.round(s.sec / 60) + ' min)' : '') + (w < from ? (done[s.id] ? ' ✓ fait' : (s.segs || s.bk) ? ' ✗ manqué' : '') : '')); }
    out.push({ semaine: w, phase: P.weeks[w - 1].phase, passee: w < from || undefined, jours: days });
  }
  return out;
}

function aiBuild(adjust, P, cw, o) {
  const n = adjust ? P.weeks.length - cw + 1 : o.n, start = adjust ? P.start : o.start;
  const ctx = aiContext({ start, n, from: cw, req: o.req, bike: o.bike, cur: adjust ? aiCurrentPlan(P, cw) : undefined });
  if (!adjust) ctx.dateObjectif = o.date || undefined;
  return { sys: aiSysText() + (adjust ? AI_ADJ : ''), user: 'Profil :\n' + JSON.stringify(ctx), n, start };
}
function aiApply(text, adjust, P, cw, start) {
  const plan = aiNormalize(aiParse(text)), now = new Date().toISOString();
  if (adjust) { const rv = (P.reviews || []).slice(-7); if (plan.review) rv.push({ w: cw - 1, date: now, text: plan.review });
    store.set('aiPlan', { ...P, weeks: P.weeks.slice(0, cw - 1).concat(plan.weeks), summary: plan.summary || P.summary, adjusted: now, adjW: cw, reviews: rv }); }
  else store.set('aiPlan', { id: Date.now().toString(36), start, title: plan.title, summary: plan.summary, weeks: plan.weeks, created: now });
  rebuildProgram(); viewW = null; renderAll(); safe(render); return plan;
}
/* ---------- Fenêtre « Plan par Claude » ---------- */
function aiSheet() { let sh = $('aiSheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'aiSheet'; sh.className = 'sheet hide'; sh.innerHTML = '<div class="sheetBox" id="aiBox" style="max-height:92vh;overflow:auto"></div>'; document.body.appendChild(sh); } return sh; }
function aiOpen(mode) {
  const P = store.get('aiPlan', null), adjust = mode === 'adjust' && P;
  const q = store.get('quest', null) || {}, R = store.get('aiReq', {}) || {}, h = store.get('history', []);
  const bike0 = R.bike != null ? R.bike : !!(settings.bikeFtp || h.some(x => x.bike));
  const start = adjust ? P.start : Coach.mondayISO(new Date());
  const gd = aiGoalDate(), weeksTo = d => { if (!d) return 0; const n = Math.ceil((Date.parse(d) - Date.parse(start) + 86400000) / (7 * 86400000)); return n >= 2 && n <= 40 ? n : 0; };
  const cw = adjust ? Math.max(1, aiMakePlan(P).weekOfDate(new Date()).w) : 1;
  if (adjust && cw > P.weeks.length) return aiOpen('new');
  const opt = (v, l, sel) => `<option value="${v}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
  aiSheet();
  $('aiBox').innerHTML = `<h3 style="margin:0 0 6px">${adjust ? 'Bilan et ajustement avec Claude' : 'Plan sur mesure par Claude'}</h3>
    <p class="hint" style="margin:0 0 10px">${adjust ? `Claude reçoit le plan en cours, ce que tu as fait et manqué, et tes dernières séances, puis réécrit les semaines ${cw} à ${P.weeks.length}. Les semaines passées ne changent pas.` : `Claude reçoit un résumé de ce profil : objectif, allures, limites du tapis et tes 8 dernières semaines. Ton prénom n'est pas envoyé. L'app vérifie chaque vitesse et inclinaison avant d'enregistrer le plan.`}</p>
    <label class="ql">${adjust ? 'Quelque chose a changé ? (facultatif)' : 'Ton objectif et tes contraintes, en tes mots'}</label>
    <textarea id="aiReq" rows="4" style="width:100%" placeholder="${adjust ? 'Ex. : genou sensible cette semaine, je pars en voyage du 3 au 10, je veux plus de côtes…' : 'Ex. : trail de 18 km le 23 mai et prendre du muscle ; pilates le mardi, muscu 3 fois, sortie longue le samedi ; haltères et banc ; genou sensible en descente…'}">${esc(adjust ? '' : R.req || (q.goalText || ''))}</textarea>
    ${adjust ? '' : `<label class="ql">Date de l'objectif (facultatif : course, test, date cible)</label><input type="date" id="aiDate" value="${gd || ''}">
    <div id="aiDurBox"><label class="ql">Sinon, durée du plan</label><select id="aiWeeks">${[4, 6, 8, 10, 12, 16, 20, 24].map(n => opt(n, n + ' semaines', (R.n || 8) === n)).join('')}</select></div><div id="aiDurTxt" class="stats" style="margin:6px 0"></div>`}
    <label class="ql" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="aiBike" style="width:auto" ${bike0 ? 'checked' : ''}> J'ai aussi le vélo (FTP ${BK.ftp()} W)</label>
    <h4 style="margin:14px 0 4px">1. Envoie la demande à Claude</h4>
    <div class="hint" style="margin:0 0 6px">Copie la demande, puis colle-la dans une nouvelle conversation de l'app Claude (ton abonnement suffit).</div>
    <div class="row"><button class="primary" id="aiCopy">Copier la demande</button><a class="btn" id="aiOpenApp" href="https://claude.ai/new" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center">Ouvrir Claude</a></div>
    <h4 style="margin:14px 0 4px">2. Rapporte la réponse</h4>
    <div class="hint" style="margin:0 0 6px">Dans Claude, copie toute sa réponse (bouton Copier sous le message), reviens ici et appuie sur Coller.</div>
    <div class="row"><button class="primary" id="aiPasteBtn">Coller la réponse de Claude</button></div>
    <textarea id="aiPaste" rows="3" style="width:100%;margin-top:8px" placeholder="Ou colle la réponse ici à la main, puis Importer"></textarea>
    <div class="row" style="margin-top:8px"><button id="aiImport">Importer</button></div>
    <div class="row" style="margin-top:16px"><button id="aiClose">Fermer</button></div>
    <div class="hint" style="margin-top:10px">Ce plan est un guide général, pas un avis médical. En cas de douleur ou de problème de santé, parles-en à un professionnel.</div>`;
  const build = () => {
    const req = $('aiReq').value.trim().slice(0, 1500), bike = $('aiBike').checked, wd = adjust ? 0 : weeksTo($('aiDate').value), n = adjust ? P.weeks.length - cw + 1 : wd || +$('aiWeeks').value;
    if (!adjust) store.set('aiReq', { ...R, req, bike, n: wd ? R.n : n, date: wd ? $('aiDate').value : '' }); else store.set('aiReq', { ...R, bike });
    return aiBuild(adjust, P, cw, { req, bike, n, start, date: wd ? $('aiDate').value : '' });
  };
  const accept = (text, B) => {
    let plan; try { plan = aiApply(text, adjust, P, cw, B.start); } catch (e) { toast('Plan illisible : ' + e.message + '. Réessaie ou redemande à Claude un JSON seulement.', 7000); return false; }
    $('aiSheet').classList.add('hide'); goTab('prog');
    toast(adjust ? (plan.review ? '📋 Bilan prêt et plan ajusté par Claude.' : 'Plan ajusté par Claude.') : 'Plan de Claude enregistré : ' + plan.weeks.length + ' semaines.', 5000); return true;
  };
  if ($('aiDate')) { const sync = () => { const n = weeksTo($('aiDate').value); $('aiDurBox').style.display = n ? 'none' : ''; $('aiDurTxt').textContent = n ? 'Durée : ' + n + ' semaines, jusqu\'à l\'objectif.' : $('aiDate').value ? 'Date trop proche ou trop loin : choisis-en une entre 2 et 40 semaines, ou une durée.' : ''; }; $('aiDate').onchange = sync; sync(); }
  $('aiClose').onclick = () => $('aiSheet').classList.add('hide');
  $('aiCopy').onclick = async () => {
    const B = build(), txt = B.sys + '\n\n' + B.user;
    try { await navigator.clipboard.writeText(txt); toast('Demande copiée. Colle-la dans l\'app Claude.', 5000); }
    catch (e) { const ta = $('aiPaste'); ta.value = txt; ta.select(); toast('Copie automatique impossible : le texte est sélectionné dans la case, copie-le puis vide la case.', 7000); }
  };
  $('aiImport').onclick = () => { const v = $('aiPaste').value.trim(); if (!v) return toast('Colle d\'abord la réponse de Claude.'); accept(v, { start }); };
  $('aiPasteBtn').onclick = async () => {
    let v = ''; try { v = (await navigator.clipboard.readText() || '').trim(); } catch (e) {}
    if (!v) { $('aiPaste').focus(); return toast('Je n\'ai pas pu lire le presse-papiers : colle la réponse dans la case, puis Importer.', 6000); }
    if (!/[{]/.test(v)) return toast('Le presse-papiers ne contient pas de plan. Copie toute la réponse de Claude et réessaie.', 6000);
    accept(v, { start });
  };
  $('aiSheet').classList.remove('hide');
}

/* ---------- Carte dans Programme, séances vélo et activités du plan ---------- */
function renderAICard() {
  let el = $('aiCard'); if (!el) { const ph = $('planHead'); if (!ph) return; el = document.createElement('div'); el.id = 'aiCard'; ph.parentNode.insertBefore(el, ph); }
  const P = store.get('aiPlan', null), fd = d => new Date(d).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' });
  if (!P) { el.innerHTML = `<div class="card" style="margin-bottom:10px;display:flex;gap:10px;align-items:center"><span style="font-size:24px">🤖</span><div style="flex:1"><b>Plan sur mesure par Claude</b><div class="stats" style="font-size:13px">Un plan bâti pour ce profil : ton objectif, tes allures, tes dernières semaines et tes contraintes.</div></div><button class="primary" id="aiNew">Créer</button></div>`; $('aiNew').onclick = () => aiOpen('new'); return; }
  const pl = PLAN && PLAN.kind === 'ai' ? PLAN : aiMakePlan(P), cw = pl.weekOfDate(new Date()).w, ended = cw > P.weeks.length;
  const due = !ended && cw > (P.adjW || 1) && cw > 1;
  el.innerHTML = `<div class="card" style="margin-bottom:10px"><div style="display:flex;gap:10px;align-items:center"><span style="font-size:24px">🤖</span><div style="flex:1"><b>Plan de Claude</b><div class="stats" style="font-size:13px">Créé le ${fd(P.created)}${P.adjusted ? ' · ajusté le ' + fd(P.adjusted) : ''}${ended ? ' · terminé' : ''}</div></div></div>
    ${P.summary ? `<details style="margin-top:6px"><summary class="stats" style="font-size:13px">Pourquoi ce plan</summary><div class="stats" style="font-size:13px;margin-top:4px">${esc(P.summary)}</div></details>` : ''}
    ${safe2(() => { const rv = (P.reviews || []).slice(-1)[0]; return rv ? `<details ${Date.now() - Date.parse(rv.date) < 7 * 864e5 ? 'open' : ''} style="margin-top:6px"><summary class="stats" style="font-size:13px">📋 Bilan de la semaine ${rv.w} · ${fd(rv.date)}</summary><div class="stats" style="font-size:13px;margin-top:4px;white-space:pre-line">${esc(rv.text)}</div></details>` : ''; }) || ''}
    ${due ? `<div class="stats" style="font-size:13px;margin-top:6px;color:var(--acc)">Nouvelle semaine : demande ton bilan à Claude, il ajustera la suite selon ce que tu as fait.</div>` : ''}
    <div class="sbtn" style="margin-top:8px"><button class="${due || ended ? 'primary' : ''}" id="aiAdj">${ended ? 'Nouveau plan avec Claude' : due ? 'Bilan de la semaine' : 'Ajuster avec Claude'}</button><button id="aiOff">Retirer ce plan</button></div></div>`;
  $('aiAdj').onclick = () => aiOpen(ended ? 'new' : 'adjust');
  $('aiOff').onclick = () => { if (!confirm('Retirer le plan de Claude ? Tes séances faites restent dans l\'historique.')) return; store.set('aiPlan', null); rebuildProgram(); viewW = null; renderAll(); render(); toast('Plan de Claude retiré.'); };
}
function aiBikeHTML(s) {
  const F = BK.ftp(), isDone = !!done[s.id], avg = Math.round(s.bk.reduce((a, x) => a + x.p * F * x.d, 0) / Math.max(1, s.sec));
  return `<div class="sess" style="margin-top:6px"><div class="stats">🚴 <b>${fmtDur(s.sec)}</b> · ≈ ${avg} W de moyenne · max ${Math.round(Math.max(...s.bk.map(x => x.p)) * F)} W</div>
    ${s.why ? `<div class="stats" style="font-size:12px;margin-top:4px">💡 ${esc(s.why)}</div>` : ''}
    <details class="prPlotDetails"><summary>Détail des segments</summary><div class="prSegmentList">${s.bk.map((x, j) => `<div><b>${j + 1}. ${esc(x.n)}</b><span>${fmtTime(x.d)} · ${Math.round(x.p * F)} W · ${x.c} tr/min${x.i ? ' · ' + x.i + ' %' : ''}</span></div>`).join('')}</div></details>
    <div class="sbtn"><button data-aidone="${s.id}">${isDone ? 'Pas fait' : 'Marquer fait'}</button><button class="primary" data-aibk="${s.id}" ${run.w || race.active ? 'disabled' : ''}>Démarrer sur le vélo</button></div></div>`;
}
function aiOtherHTML(s) {
  return `<div class="sbtn" style="margin-top:6px">${s.why ? `<span class="stats" style="font-size:12px;flex:1">💡 ${esc(s.why)}</span>` : ''}<button data-aidone="${s.id}">${done[s.id] ? 'Pas fait' : 'Marquer fait'}</button></div>`;
}
const aiFind = id => { const m = /^ai-[^-]+-(\d+)-(\d)$/.exec(id); return m && PLAN && PLAN.kind === 'ai' ? PLAN.session(+m[1], +m[2]) : null; };
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-aibk],[data-aidone]'); if (!b) return;
  const s = aiFind(b.dataset.aibk || b.dataset.aidone); if (!s) return;
  if (b.dataset.aidone) { if (done[s.id]) delete done[s.id]; else done[s.id] = new Date().toISOString(); store.set('done', done); renderAll(); return; }
  if (!ctl.ready || !ctl.bike) { toast('Connecte d\'abord le vélo (ou essaie le vélo en démo) dans la zone de connexion.', 6000); const c = $('connectCard'); if (c) { c.classList.remove('hide'); c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (run.w || race.active) return toast('Termine d\'abord ce qui roule.');
  const F = BK.ftp(); BK.wSum = 0; BK.wN = 0;
  startWorkout({ id: s.id, name: '🚴 ' + s.title, segs: s.bk.map(x => ({ d: x.d, s: Math.round(x.p * F), i: x.i, n: x.n, c: x.c, p: x.p })), bike: true });
});
(function () {
  extend('musDayHTML', 'plan de Claude : séances vélo, activités et explications dans le calendrier', function (m0, s, w, date) { const h = m0(s, w, date) || ''; if (!s || !String(s.id).startsWith('ai-')) return h; return (s.bk ? aiBikeHTML(s) : s.mus ? (s.why ? `<div class="stats" style="font-size:12px;margin-top:6px">💡 ${esc(s.why)}</div>` : '') : (s.type === 'autre' || s.type === 'muscu') ? aiOtherHTML(s) : '') + h; });
  // jours de muscu : ceux du plan de Claude quand il en contient
  extend('musForDay', 'plan de Claude : ses jours de muscu remplacent ceux par défaut', function (f0, s, w, date) { const key = date.toISOString().slice(0, 10);
    if (s && s.mus) return { list: [[s.mus, 'main']], light: false, key };
    if (PLAN && PLAN.kind === 'ai' && PLAN.hasMus) return { list: [], light: false, key };
    return f0(s, w, date); });
  extend('renderProgram', 'plan de Claude : carte du plan, profil sans plan', function (r0) {
    const r = r0(), none = PLAN && PLAN.kind === 'none';
    ['planBars', 'days'].forEach(id => { const e = $(id); if (e) e.style.display = none ? 'none' : ''; });
    document.querySelectorAll('#t-prog > .wk, #t-prog > p.hint').forEach(e => e.style.display = none ? 'none' : '');
    if (none) { $('planHead').innerHTML = '<div><b>Aucun plan pour l\'instant</b><span>Crée un plan avec Claude (ci-dessus), ou réponds au questionnaire du profil pour un plan automatique.</span></div><button id="btnEditQ">Questionnaire</button>'; $('btnEditQ').onclick = () => openQuest(PID); }
    safe(renderAICard); return r;
  });
})();
safe(() => { if (store.get('aiPlan', null)) { rebuildProgram(); renderAll(); } else renderAICard(); });
if (store.get('aiAsk', 0)) { store.set('aiAsk', 0); setTimeout(() => safe(() => { goTab('prog'); aiOpen('new'); }), 1500); } // objectif modifié dans le questionnaire

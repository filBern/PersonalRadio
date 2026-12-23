/* PeakRun · Plan automatique à partir du questionnaire */
const Coach = (() => {
  const GOALS = {
    debut: { label: 'Courir 30 min sans arrêter', longMax: 40, trail: false, runwalk: true },
    '5k': { label: 'Améliorer mon 5 km', longMax: 60, trail: false, race: 1.0 },
    '10k': { label: 'Courir un 10 km (ou l\'améliorer)', longMax: 80, trail: false, race: 0.95 },
    semi: { label: 'Demi-marathon (21 km)', longMax: 125, trail: false, race: 0.89 },
    trailc: { label: 'Trail court (10 à 20 km)', longMax: 120, trail: true, race: 0.82 },
    traill: { label: 'Trail long (20 à 35 km)', longMax: 160, trail: true, race: 0.78 },
    forme: { label: 'Forme générale', longMax: 60, trail: true, race: 0.85, soft: true },
    marche: { label: 'Marche active en pente', longMax: 75, walk: true }
  };
  const LEVELS = ['Je ne cours pas encore', 'Je reprends (un peu de course)', 'Régulier (2 à 3 sorties par semaine)', 'Avancé (je m\'entraîne beaucoup)'];
  const V5 = [7.5, 9.5, 11, 13]; // vitesse moyenne estimée sur 5 km selon le niveau (km/h)
  const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

  function paces(q) {
    const g = GOALS[q.goal];
    if (g.walk) return { facile: 5.6, hike: 5.0, race: 5.8, tempo: 6.2, inter: 6.4, sprint: 6.6 };
    const v5 = q.t5 ? 5 / (q.t5 / 3600) : V5[q.level];
    const r1 = x => Math.round(x * 10) / 10;
    return { facile: r1(v5 * 0.78), tempo: r1(v5 * 0.92), inter: r1(v5 * 1.02), sprint: r1(Math.min(16, v5 * 1.12)), race: r1(v5 * (g.race || 0.85)), hike: r1(Math.min(6.5, 4.8 + q.level * 0.4)) };
  }
  // jours : la sortie longue va au jour de fin de semaine choisi, la qualité au premier jour, le reste réparti
  function assignDays(q, types) {
    const days = q.days.slice().sort((a, b) => a - b), out = {};
    const pick = pref => { const i = pref(days); if (i < 0) return null; return days.splice(i, 1)[0]; };
    for (const t of types) {
      let d;
      if (t === 'long') d = pick(ds => { const we = ds.findIndex(x => x >= 5); return we >= 0 ? we : ds.length - 1; });
      else if (t === 'quality') d = pick(ds => 0);
      else if (t === 'hills') d = pick(ds => Math.floor(ds.length / 2));
      else d = pick(ds => ds.length - 1);
      if (d != null) out[d] = t;
    }
    return out;
  }
  function makePlan(q, Program) {
    const G = GOALS[q.goal], N = Math.max(4, Math.min(40, q.weeks)), S = Math.max(2, Math.min(5, q.days.length));
    const start = Date.parse(q.start); // lundi de la semaine 1 (UTC)
    const B = Program.B;
    const types = G.walk ? ['long', 'quality', 'hills', 'easy', 'easy'].slice(0, S)
      : S === 2 ? ['long', 'quality'] : S === 3 ? ['long', 'quality', G.trail ? 'hills' : 'easy'] : S === 4 ? ['long', 'quality', G.trail ? 'hills' : 'easy', 'easy'] : ['long', 'quality', 'hills', 'easy', 'easy'];
    const DAYMAP = assignDays(q, types);
    const taperW = N >= 10 ? 2 : 1;
    const phase = w => w > N - taperW ? 3 : (w - 1) / N < 0.4 ? 0 : (w - 1) / N < 0.75 ? 1 : 2;
    const PH = ['Fondation', 'Développement', 'Spécifique', G.runwalk ? 'Objectif' : 'Affûtage'];
    const deload = w => phase(w) < 3 && w % 4 === 0 && w < N - taperW;
    const L0 = G.walk ? 30 : [20, 35, 50, 65][q.level], LM = Math.max(L0, Math.min(G.longMax, q.maxMin));
    const r5 = x => Math.max(10, Math.round(x / 5) * 5);
    function longMin(w) {
      const ph = phase(w);
      if (ph === 3) return r5(LM * (w === N ? 0.45 : 0.65));
      const f = Math.min(1, (w - 1) / Math.max(1, N - taperW - 1));
      const m = L0 + (LM - L0) * f;
      return r5(deload(w) ? m * 0.7 : m);
    }
    // course-marche : progression vers 30 min continues
    function runWalk(w, total) {
      const f = (w - 1) / Math.max(1, N - 1);
      const steps = [[1, 2], [1.5, 1.5], [2, 1.5], [3, 1.5], [4, 1], [6, 1], [8, 1], [12, 1], [15, 1], [30, 0]];
      let [run, walk] = steps[Math.min(steps.length - 1, Math.floor(f * steps.length))];
      if (deload(w)) [run, walk] = steps[Math.max(0, Math.floor(f * steps.length) - 2)];
      const P = B.P(), segs = [B.seg(300, 5.3, 1, 'Échauffement en marche')], body = (total - 10) * 60;
      if (walk === 0) segs.push(B.seg(body, P.facile, 1, 'Course continue, tout doux'));
      else { const n = Math.max(1, Math.round(body / ((run + walk) * 60))); for (let k = 1; k <= n; k++) { segs.push(B.seg(run * 60, P.facile, 1, 'Course ' + k + '/' + n)); if (k < n) segs.push(B.seg(walk * 60, 5.3, 1, 'Marche')); } }
      segs.push(B.seg(300, 5, 0, 'Retour au calme'));
      return { segs, detail: walk ? `Course-marche : ${run} min course / ${walk} min marche` : `${Math.round(body / 60)} min de course continue` };
    }
    function walkSession(kind, w, m) {
      const P = B.P(), ph = phase(w), segs = [B.seg(300, 4.8, 1, 'Échauffement')], top = Math.min(B.MAXI(), 6 + ph * 2);
      if (kind === 'quality') { const n = Math.max(2, Math.round((m - 10) / 6)); for (let k = 1; k <= n; k++) { segs.push(B.seg(240, P.facile, top, 'Montée ' + k + '/' + n)); segs.push(B.seg(120, P.facile - 0.3, 2, 'Récup')); } }
      else if (kind === 'hills') { const steps = [2, 4, 6, top, top, 6, 4, 2]; for (const g of steps) segs.push(B.seg((m - 10) * 60 / steps.length, P.hike + 0.3, g, 'Palier ' + g + ' %')); }
      else segs.push(B.seg((m - 10) * 60, P.facile, 3, 'Marche active'));
      segs.push(B.seg(300, 4.5, 0, 'Retour au calme'));
      return { segs, detail: kind === 'quality' ? `Montées de 4 min à ${top} %` : kind === 'hills' ? `Pyramide d'inclinaison jusqu'à ${top} %` : `${m} min de marche active` };
    }
    function walkLong(w, m) {
      const keys = ['chouenne', 'cygnes', 'loups', 'pioui'], r = Program.ROUTES[keys[w % keys.length]], P = B.P();
      const tot = (m - 5) * 60, L = r.shape.reduce((a, s) => a + s[0], 0), segs = [B.seg(300, 4.8, 1, 'Échauffement')];
      const gf = 0.5 + 0.4 * Math.min(1, phase(w) / 2);
      for (const [l, g, nm] of r.shape) { const gg = g * gf; segs.push(B.seg(tot * l / L, gg > 0 ? Math.max(4.2, P.facile - gg * 0.08) : P.facile + 0.2, gg, nm || (gg > 0 ? 'Montée' : 'Descente (tapis à plat)'), gg)); }
      return { segs: B.tidy(segs), detail: `Randonnée sur le ${r.name}`, route: r, gf };
    }
    const QUAL = {
      road: [['Fartlek libre, léger', '8 x 30 s en côte ou plat, récup complète'], ['6 x 400 m (RPE 7)', '5 x 800 m (RPE 8)', '4 x 6 min seuil (RPE 7)', '4 x 1000 m (RPE 8)'], ['Tempo 20 min (RPE 7)', '3 x 10 min seuil (RPE 7)', 'Tempo 25 min (RPE 7)']],
      trail: [['Fartlek libre, léger', '8 x 20 s sprint côte'], ['6 x 3 min côte (RPE 8)', '4 x 6 min seuil (RPE 7)', '10 x 25 s sprint côte', '3 x 10 min seuil (RPE 7)'], ['Intervalles simulation course', 'Efforts à l\'allure course', 'Tempo 25 min (RPE 7)']]
    };
    function session(w, k) {
      const date = new Date(start + ((w - 1) * 7 + k) * 86400000), t = DAYMAP[k], ph = phase(w), dl = deload(w);
      const base = { w, k, date, id: 'gp-' + q.id + '-' + w + '-' + k };
      if (!t) return { ...base, type: 'repos', title: 'Repos ou autre activité', detail: '', segs: null };
      const L = longMin(w), easyM = Math.min(q.maxMin, r5(Math.max(20, L * 0.55)));
      let r, title, type;
      if (G.walk) {
        if (t === 'long') { r = walkLong(w, L); title = 'Longue marche en sentier'; type = 'longue'; }
        else { r = walkSession(t, w, Math.min(q.maxMin, t === 'easy' ? easyM : r5(Math.max(25, L * 0.6)))); title = t === 'quality' ? 'Marche en montées' : t === 'hills' ? 'Pyramide en pente' : 'Marche active'; type = t === 'easy' ? 'facile' : 'dplus'; }
      } else if (G.runwalk || q.level === 0 && (w - 1) / N < 0.6) {
        if (t === 'quality' && ph >= 1 && !G.runwalk) { r = { segs: B.interval(w, 'Fartlek libre, léger').segs, detail: 'Fartlek libre, léger' }; title = 'Fartlek'; type = 'interval'; }
        else { const f = (w - 1) / Math.max(1, N - 1); r = runWalk(w, Math.min(q.maxMin, t === 'long' ? r5(25 + 15 * f) : r5(25 + 8 * f))); title = t === 'long' ? 'Sortie la plus longue' : 'Course-marche'; type = t === 'long' ? 'longue' : 'facile'; }
      } else if (G.trail && typeof trailAlt === 'function' && !dl && ph < 3 && ((t === 'long' && ph >= 1 && w % 3 === 0) || (t === 'easy' && w % 2 === 0 && easyM >= 35)) && (r = trailAlt(t, w, L))) {
        title = r.title; type = r.type;
      } else if (t === 'long') {
        if (G.trail) { const gf = G.soft ? 0.45 : [0.55, 0.8, 1, 0.5][ph] * (dl ? 0.75 : 1); r = B.longue(1000 + w, `${L} min, facile${ph === 2 && !dl && !G.soft ? ' + 15 min soutenu' : ''}`, dl, { gf }); r.detail = `${L} min en sentier`; }
        else { const ext = ph === 2 && !dl && q.goal !== '5k' ? ` (dont ${r5(L * 0.25)} min à allure objectif)` : ''; r = B.facile(w, `${L} min`); if (ext) { const P = B.P(), segs = r.segs.slice(); const last = segs.pop(); const a = r5(L * 0.25) * 60; segs.push({ ...last, d: Math.max(60, last.d - a) }, B.seg(a, P.race, 1, 'Allure objectif')); r.segs = segs; } r.detail = `${L} min, facile${ext}`; }
        title = 'Sortie longue'; type = 'longue';
      } else if ((t === 'quality' || t === 'hills') && G.trail && typeof trailPick === 'function' && (r = trailPick(t, ph, dl, w, q.maxMin))) {
        title = r.title; type = r.type;
      } else if (t === 'quality') {
        const lib = QUAL[G.trail ? 'trail' : 'road'];
        const d = ph === 3 ? '6 x 1 min vif, récup complète' : dl ? 'Fartlek libre, léger' : lib[ph][w % lib[ph].length];
        r = B.interval(w, d); r.detail = d; title = ph === 3 ? 'Rappel de vitesse' : 'Séance de qualité'; type = 'interval';
      } else if (t === 'hills') {
        const m = Math.min(q.maxMin - 10, [15, 25, 30, 15][ph] + (dl ? -5 : 0)), g = ph === 3 || dl ? 5 : Math.min(B.MAXI(), [5, 7, G.trail && !G.soft ? 10 : 8][ph]);
        const d = `${m} min @ ${g}%`; r = B.dplus(w, d); r.detail = d; title = 'Côtes'; type = 'dplus';
      } else { const d = `${easyM} min`; r = B.facile(w, d); r.detail = `${easyM} min, facile`; title = 'Course facile'; type = 'facile'; }
      const st = Program.stats(r.segs);
      return { ...base, type, title, detail: r.detail, segs: r.segs, ...st, route: r.route, gf: r.gf, loops: r.loops, note: r.note, name: 'S' + w + ' · ' + title };
    }
    function weekInfo(w) { let km = 0; for (let k = 0; k < 7; k++) { const s = session(w, k); if (s.segs) km += s.km; } return { vol: Math.round(km), deload: deload(w) }; }
    return {
      kind: 'gen', title: G.label, WEEKS: N, session, weekInfo,
      phaseOf: w => ({ name: PH[phase(w)] }),
      dateOf: (w, k) => new Date(start + ((w - 1) * 7 + k) * 86400000),
      weekOfDate: d => { const n = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000); return { w: Math.floor(n / 7) + 1, k: ((n % 7) + 7) % 7 }; }
    };
  }
  function mondayISO(d) { const u = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); const dow = (new Date(u).getUTCDay() + 6) % 7; return new Date(u - dow * 86400000 + (dow >= 3 ? 7 * 86400000 : 0)).toISOString().slice(0, 10); } // jeudi ou plus tard : le plan commence lundi prochain
  return { GOALS, LEVELS, DAYS, paces, makePlan, mondayISO };
})();


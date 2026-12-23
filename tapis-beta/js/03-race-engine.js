/* PeakRun · Moteur de course : parcours, pentes, coureurs CPU, fantômes */
const Race = (() => {
  /* ---------- Parcours ---------- */
  // sections : [{len (m), g (%), n (nom)}]
  function makeCourse(key, name, sections, meta = {}) {
    let d = 0, y = 0; const cum = [];
    for (const s of sections) { cum.push({ d0: d, y0: y, ...s }); d += s.len; y += s.len * s.g / 100; }
    const dplus = sections.reduce((a, s) => a + (s.g > 0 ? s.len * s.g / 100 : 0), 0);
    return { key, name, sections: cum, D: d, dplus, ...meta };
  }
  function courseFromRoute(r, routeKey, km, gf = 1, cut = false) {
    const L = r.shape.reduce((a, s) => a + s[0], 0), k = cut ? 1 : (km || L) / L;
    let secs = r.shape.map(([l, g, n]) => ({ len: l * 1000 * k, g: g * gf, n }));
    if (cut && km && km < L) { const o = []; let left = km * 1000; for (const s of secs) { if (left <= 0) break; o.push({ ...s, len: Math.min(s.len, left) }); left -= s.len; } secs = o; }
    return makeCourse('r:' + routeKey + ':' + Math.round((km || L) * 10) + ':' + Math.round(gf * 100) + (cut ? 'c' : ''), r.name, secs, { place: r.place, routeKey, cat: r.cat });
  }
  function courseFromSegs(key, name, segs) {
    return makeCourse(key, name, segs.map(s => ({ len: s.s * s.d / 3.6, g: s.g != null ? s.g : s.i, n: s.n })));
  }
  function secAt(c, d) {
    const S = c.sections; let lo = 0, hi = S.length - 1;
    if (d <= 0) return S[0]; if (d >= c.D) return S[hi];
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m].d0 <= d) lo = m; else hi = m - 1; }
    return S[lo];
  }
  const gradeAt = (c, d) => secAt(c, d).g;
  function elevAt(c, d) { const s = secAt(c, Math.min(Math.max(d, 0), c.D)); return s.y0 + (Math.min(Math.max(d, 0), c.D) - s.d0) * s.g / 100; }

  /* ---------- Archétypes ---------- */
  const ARCH = {
    elite: { label: 'Élite', k: 0.031, db: 0.022, fat: 0.035, noise: 0.012 },
    grimpeur: { label: 'Grimpeur', k: 0.023, db: 0.010, fat: 0.06, noise: 0.015 },
    descendeur: { label: 'Descendeur', k: 0.041, db: 0.032, fat: 0.06, noise: 0.015 },
    regulier: { label: 'Régulier', k: 0.035, db: 0.015, fat: 0.03, noise: 0.006 },
    partant: { label: 'Part vite', k: 0.035, db: 0.016, fat: 0.13, noise: 0.015, start: 0.08 },
    finisseur: { label: 'Finisseur', k: 0.035, db: 0.016, fat: 0.03, noise: 0.012, kick: 0.08 },
    debutant: { label: 'Débutant', k: 0.046, db: 0.008, fat: 0.11, noise: 0.03 },
    veteran: { label: 'Vétéran', k: 0.033, db: 0.010, fat: 0.02, noise: 0.008 }
  };
  // Peloton fictif de la ligue : vitesse à plat fixe (km/h), de 16 à 7 km/h
  const RIVALS = [
    ['remi', 'Rémi G.', 'elite', 16.0], ['ines', 'Inès L.', 'elite', 15.5], ['thomas', 'Thomas V.', 'grimpeur', 15.0], ['sophie', 'Sophie T.', 'grimpeur', 14.6],
    ['marcantoine', 'Marc-Antoine R.', 'descendeur', 14.2], ['laurie', 'Laurie D.', 'regulier', 13.8], ['olivier', 'Olivier C.', 'partant', 13.5], ['julie', 'Julie B.', 'regulier', 13.1],
    ['guillaume', 'Guillaume H.', 'finisseur', 12.8], ['catherine', 'Catherine L.', 'finisseur', 12.5], ['jonathan', 'Jonathan P.', 'grimpeur', 12.2], ['frederique', 'Frédérique M.', 'descendeur', 11.9],
    ['philippe', 'Philippe A.', 'veteran', 11.6], ['emilie', 'Émilie G.', 'regulier', 11.3], ['samuel', 'Samuel O.', 'partant', 11.0], ['annie', 'Annie R.', 'grimpeur', 10.7],
    ['kevin', 'Kevin M.', 'partant', 10.4], ['valerie', 'Valérie S.', 'finisseur', 10.2], ['denis', 'Denis F.', 'veteran', 9.9], ['karine', 'Karine P.', 'regulier', 9.7],
    ['maxime', 'Maxime B.', 'descendeur', 9.5], ['nathalie', 'Nathalie C.', 'veteran', 9.2], ['etienne', 'Étienne J.', 'debutant', 9.0], ['chloe', 'Chloé T.', 'regulier', 8.7],
    ['francois', 'François L.', 'veteran', 8.4], ['marieeve', 'Marie-Ève B.', 'debutant', 8.2], ['sylvain', 'Sylvain N.', 'partant', 7.9], ['josee', 'Josée V.', 'debutant', 7.6],
    ['raymond', 'Raymond D.', 'veteran', 7.3], ['amelie', 'Amélie K.', 'debutant', 7.0]
  ].map(([id, name, arch, v0], k) => ({ id, name, arch, v0, color: 'hsl(' + Math.round(k * 137.5 % 360) + ',62%,58%)', grows: arch === 'debutant' ? 0.012 : 0 }));
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296; }
  function hash(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function makeCPU(def, v0, seed) {
    const r = rng(seed), a = ARCH[def.arch];
    return { id: def.id, name: def.name, arch: def.arch, archLabel: a.label, color: def.color || '#ccc', v0, a, p1: r() * 6.28, p2: r() * 6.28, d: 0, v: 0, time: null };
  }
  function cpuSpeed(c, course, maxI, t) {
    const a = c.a, D = course.D, frac = Math.min(1, c.d / D), g = gradeAt(course, c.d);
    if (course.bike && typeof bikeCpuSpeed === 'function') return bikeCpuSpeed(c, course, g, t, frac);
    const ge = Math.min(g, maxI);
    const h = ge > 0 ? 1 / (1 + a.k * ge) : 1 + Math.min(0.15, a.db * Math.min(8, -g));
    const lenF = Math.min(2, Math.max(0.5, D / 10000));
    const fat = 1 - a.fat * lenF * frac * frac;
    const st = a.start && frac < 0.2 ? 1 + a.start * (1 - frac / 0.2) : 1;
    const kick = a.kick && frac > 0.85 ? 1 + a.kick * (frac - 0.85) / 0.15 : 1;
    const nz = 1 + a.noise * (Math.sin(t / 37 + c.p1) + 0.6 * Math.sin(t / 11 + c.p2)) / 1.6;
    return c.v0 * h * fat * st * kick * nz;
  }
  /* ravitaillements des longues courses (10 km et plus) : environ tous les 5 km, sur une portion plate */
  function ravitos(course) {
    const D = course.D; if (D < 10000) return [];
    const n = Math.ceil(D / 5000), step = D / n, out = [];
    for (let k = 1; k < n; k++) {
      let best = k * step, bg = 99;
      for (let x = k * step - 400; x <= k * step + 400; x += 50) { const g = Math.abs(gradeAt(course, x)); if (g < bg - 0.3) { bg = g; best = x; } }
      if (best < D - 1500) out.push(Math.round(best));
    }
    return out;
  }
  function stepCPUs(cpus, course, maxI, t, dt) {
    for (const c of cpus) {
      if (c.time != null) { c.v = 0; continue; }
      c.v = cpuSpeed(c, course, maxI, t);
      // au ravito : la plupart marchent quelques secondes pour boire, les plus rapides passent en prenant un verre
      if (course.ravitos && course.ravitos.length) {
        c.rv = c.rv || 0;
        if (c.rv < course.ravitos.length && c.d >= course.ravitos[c.rv]) { const h = hash(c.id + ':' + c.rv) % 100, fast = c.v0 >= 14; c.rvUntil = t + (fast ? (h < 60 ? 0 : 4) : 6 + h % 10); c.rv++; }
        if (c.rvUntil && t < c.rvUntil) c.v = Math.min(c.v, 5.5);
      }
      const nd = c.d + c.v / 3.6 * dt;
      if (nd >= course.D) { c.time = t + (course.D - c.d) / (c.v / 3.6); c.d = course.D; } else c.d = nd;
    }
  }
  function finishAll(cpus, course, maxI, t) { let tt = t; while (cpus.some(c => c.time == null) && tt < t + 6 * 3600) { stepCPUs(cpus, course, maxI, tt, 1); tt += 1; } }
  // vitesse « à plat » équivalente pour un temps donné sur un parcours (sert à calibrer ton niveau)
  function equivalentV0(course, T, maxI) {
    const c = makeCPU({ id: 'ref', name: 'ref', arch: 'regulier' }, 10, 1); c.a = { ...ARCH.regulier, noise: 0 };
    finishAll([c], course, maxI, 0); return 10 * c.time / T;
  }

  /* ---------- Champs d'adversaires ---------- */
  function leagueField(eventIdx) {
    return RIVALS.map(r => makeCPU(r, r.v0 * (1 + 0.003 * eventIdx + (r.grows || 0) * eventIdx), hash(r.id + eventIdx)));
  }
  // course libre : coureurs du peloton choisis dans une plage de vitesses
  function pickField(lo, hi, n, seed) {
    const pool = RIVALS.filter(r => r.v0 >= lo - 0.01 && r.v0 <= hi + 0.01), r0 = rng(seed);
    const sel = pool.length <= n ? pool : pool.map(p => [r0(), p]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
    return sel.map(r => makeCPU(r, r.v0, seed + hash(r.id)));
  }
  // échelle des niveaux : où tu te situes parmi tout le peloton
  function ladder(rating) {
    const all = [...RIVALS.map(r => ({ id: r.id, name: r.name, arch: ARCH[r.arch].label, v0: r.v0, color: r.color })), { id: 'me', name: 'Toi', v0: rating, me: true, color: '#ff8a3d' }].sort((a, b) => b.v0 - a.v0);
    return all;
  }
  const FREE_NAMES = ['Alex', 'Camille', 'Sam', 'Gabrielle', 'Mathieu', 'Léa', 'Nicolas', 'Audrey', 'Félix-Antoine', 'Rosalie', 'Simon', 'Maude', 'Vincent', 'Noémie'];
  const FREE_ARCHS = ['regulier', 'grimpeur', 'descendeur', 'partant', 'finisseur', 'veteran', 'debutant', 'elite'];
  const COLORS = ['#6ea0d6', '#5ea883', '#e66e60', '#f2c14e', '#b07cc6', '#3fb6c6', '#f08bb5', '#9fd356', '#c9a27a', '#e8e8e8', '#ff9f68', '#8fb1ff'];
  function freeField(level, n, spread, seed) {
    const r = rng(seed), out = [];
    for (let k = 0; k < n; k++) {
      const arch = FREE_ARCHS[k % FREE_ARCHS.length];
      let t = 1 + spread * (n === 1 ? 0 : (k / (n - 1)) * 2 - 1) + (r() - 0.5) * 0.03;
      if (arch === 'elite') t = Math.max(t, 1 + spread * 0.9); if (arch === 'debutant') t = Math.min(t, 1 - spread * 0.6);
      out.push(makeCPU({ id: 'f' + k, name: FREE_NAMES[(k + seed) % FREE_NAMES.length], arch, color: COLORS[k % COLORS.length] }, level * t, seed + k));
    }
    return out;
  }
  // groupe d'entraînement pour une sortie longue en mode course : allure facile, peu d'écart
  function easyField(level, seed) { return freeField(level, 8, 0.05, seed).map((c, k) => ({ ...c, a: { ...c.a, start: 0, kick: 0, fat: 0.02 }, name: c.name })); }

  /* ---------- Fantôme ---------- */
  function ghostAt(track, t) { if (!track || !track.length) return null; const i = t / 5, k = Math.floor(i); if (k >= track.length - 1) return track[track.length - 1]; return track[k] + (track[k + 1] - track[k]) * (i - k); }

  /* ---------- Saison ---------- */
  const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const SEASON2 = [
    { id: 'o1', route: 'bromont5', title: 'Backyard de Bromont (1 boucle)', mult: 1 },
    { id: 'o2', route: 'quebec21', title: 'Demi-marathon de Québec', mult: 1 },
    { id: 'o3', route: 'uthc20', title: 'Harricana 20 km', mult: 1 },
    { id: 'o4', route: 'chicchocs15', title: 'Chic-Chocs, 15 km de la Réserve', mult: 1 },
    { id: 'o5', route: 'qmt30', title: 'QMT 30 km', mult: 1 },
    { id: 'o6', route: 'duch25', title: 'Finale : Coureur des Bois 25 km', mult: 2 }
  ];
  const SEASON = [
    { id: 'e1', route: 'chouenne', title: 'Prologue de La Chouenne', week: 'vers la semaine 16', mult: 1 },
    { id: 'f2', route: 'f_russes', title: 'Montagnes russes de Val-Brume', mult: 1 },
    { id: 'f3', route: 'f_escalier', title: 'L\'Escalier du Géant', mult: 1 },
    { id: 'f4', route: 'f_cretes', title: 'Crêtes de la Boréale', mult: 1 },
    { id: 'f5', route: 'f_dragon', title: 'Le Dos du Dragon', mult: 1 },
    { id: 'f6', route: 'f_cent', title: 'Finale : Grand Tour des Cent Côtes', mult: 2 }
  ];
  // 3e circuit (ajouté en décembre 2026) : nouveaux parcours fictifs
  const SEASON3 = [
    { id: 'r1', route: 'g_lucioles', title: 'Nocturne des Lucioles', mult: 1 },
    { id: 'r2', route: 'g_coups', title: 'Les Raidillons de Saint-Pothier', mult: 1 },
    { id: 'r3', route: 'f_pyramides', title: 'Les Pyramides de Sable-Gris', mult: 1 },
    { id: 'r4', route: 'g_orignal', title: 'La Montée du Mont-Orignal', mult: 1 },
    { id: 'r5', route: 'f_ultra', title: 'Ultra-bosses de la Vallée Perdue', mult: 1 },
    { id: 'r6', route: 'f_dragon', title: 'Finale : Le Dos du Dragon', mult: 2 }
  ];
  function standings(league) {
    const tot = {};
    for (const r of RIVALS) tot[r.id] = { id: r.id, name: r.name, arch: ARCH[r.arch].label, color: r.color, pts: 0, wins: 0, v0: r.v0 };
    tot.me = { id: 'me', name: 'Toi', arch: '', color: '#ff8a3d', pts: 0, wins: 0, me: true };
    for (const res of league.results) for (const row of res.rows) { if (!tot[row.id]) continue; tot[row.id].pts += row.pts; if (row.rank === 1) tot[row.id].wins++; }
    return Object.values(tot).sort((a, b) => b.pts - a.pts || b.wins - a.wins);
  }
  function rank(rows) { // rows: {id,name,time|null}
    const ok = rows.filter(r => r.time != null).sort((a, b) => a.time - b.time), dnf = rows.filter(r => r.time == null);
    return [...ok.map((r, i) => ({ ...r, rank: i + 1 })), ...dnf.map(r => ({ ...r, rank: null }))];
  }
  return { makeCourse, courseFromRoute, courseFromSegs, gradeAt, elevAt, secAt, ARCH, RIVALS, makeCPU, cpuSpeed, stepCPUs, finishAll, equivalentV0, ravitos,
    SEASON2, SEASON3, leagueField, pickField, ladder, freeField, easyField, ghostAt, POINTS, SEASON, standings, rank, hash };
})();

// Générateur de plan à partir du questionnaire d'un profil. Utilise les mêmes « briques » que le programme TrailQuest.

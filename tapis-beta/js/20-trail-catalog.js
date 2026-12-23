/* PeakRun · Catalogue de séances de trail */
/* ================= Catalogue de séances de trail =================
   Séances tirées de pratiques d'entraîneurs de trail (côtes courtes, longues, seuil en montée, marche rapide, run-hike,
   vallons, VO2 max), traduites pour le tapis : vitesses calculées sur les allures du profil, pentes plafonnées
   à l'inclinaison max du tapis. Servent à la bibliothèque, au plan automatique (rotation selon la phase) et aux plans de Claude. */
function trailCtx() {
  const P = settings.p, MI = Math.max(0, typeof machineMaxI === 'function' ? machineMaxI() : 10), r1 = v => Math.round(v * 10) / 10;
  const g = x => Math.min(MI, x);
  const up = (v, gr) => r1(Math.max(3.2, v / (1 + 0.045 * g(gr)))); // même effort, pente plus forte = plus lent
  const hk = gr => r1(Math.max(3.5, Math.min(P.hike * (g(gr) > 10 ? 1 - 0.02 * (g(gr) - 10) : 1), 7)));
  const S = (min, s, i, n) => ({ d: Math.round(min * 60), s: r1(s), i: g(i), n });
  const wu = (m = 10) => [S(m - 3, P.facile * 0.85, 1, 'Échauffement'), S(3, P.facile, 2, 'Échauffement, on monte un peu')];
  const cd = (m = 6) => [S(m, P.hike * 0.9, 0, 'Retour au calme')];
  const R = (n, a, b) => Array.from({ length: n }, (_, j) => [...a, ...(j < n - 1 ? b : [])]).flat();
  return { P, MI, g, up, hk, S, wu, cd, R, r1 };
}
const TRAIL = [
  // ---- Puissance : côtes courtes ----
  { id: 't-sprint', fam: 'Puissance', type: 'dplus', n: [8, 4, 12], name: n => `Sprints en côte ${n} × 15 s`,
    why: 'Recrute un maximum de fibres : c\'est le squat du coureur. Très court, presque à fond, récup complète en marchant.',
    build: (n, C) => [...C.wu(12), C.S(8, C.P.facile, 1, 'Course facile'), ...C.R(n, [C.S(0.25, C.up(C.P.sprint, 10), 10, 'Sprint en côte')], [C.S(1.75, C.hk(3) * 0.8, 1, 'Marche, récup complète')]), ...C.cd()] },
  { id: 't-jerk', fam: 'Puissance', type: 'dplus', n: [9, 6, 12], name: n => `Le Jerk : ${n} côtes de 40 s`,
    why: 'Séance d\'Éric Lacroix : côtes fortes, récup de plus en plus courte. Le dernier tiers est dur, garde la forme.',
    build: (n, C) => [...C.wu(12), ...Array.from({ length: n }, (_, j) => [C.S(40 / 60, C.up(C.P.inter * 1.05, 8), 8, 'Côte ' + (j + 1) + '/' + n), ...(j < n - 1 ? [C.S(j < n / 3 ? 1 : j < 2 * n / 3 ? 0.75 : 0.6, C.P.facile * 0.75, 0, 'Récup qui raccourcit')] : [])]).flat(), ...C.cd()] },
  { id: 't-acc', fam: 'Puissance', type: 'dplus', n: [8, 6, 10], name: n => `Accélérations en côte ${n} × 1 min`,
    why: 'Chaque minute part doucement et finit forte : grande foulée, buste droit, bras actifs.',
    build: (n, C) => [...C.wu(10), ...C.R(n, [C.S(0.5, C.up(C.P.tempo, 7), 7, 'Accélère'), C.S(0.5, C.up(C.P.inter, 7), 7, 'Finis fort')], [C.S(1.5, C.P.facile * 0.75, 1, 'Récup')]), ...C.cd()] },
  { id: 't-3030', fam: 'Puissance', type: 'interval', n: [2, 1, 3], name: n => `30/30 en côte, ${n} × 8`,
    why: 'Travaille la VMA ascensionnelle et les relances : 30 s fort en montée, 30 s pour souffler.',
    build: (n, C) => [...C.wu(12), ...C.R(n, C.R(8, [C.S(0.5, C.up(C.P.sprint, 6), 6, 'Fort en côte')], [C.S(0.5, C.P.facile * 0.75, 2, 'Souffle')]), [C.S(4, C.hk(1) * 0.85, 0, 'Pause entre les séries')]), ...C.cd()] },
  // ---- VO2 max et côtes longues ----
  { id: 't-3min', fam: 'Côtes longues', type: 'dplus', n: [6, 4, 10], name: n => `Côtes de 3 min × ${n}`,
    why: 'Classique du coach David Roche : 3 min en montée à l\'effort d\'un 10 km, récup 2 min. Construis jusqu\'à 8 à 10 répétitions.',
    build: (n, C) => [...C.wu(12), ...C.R(n, [C.S(3, C.up(C.P.inter, 8), 8, 'Côte, effort 10 km')], [C.S(2, C.P.facile * 0.75, 1, 'Récup facile')]), ...C.cd()] },
  { id: 't-4min', fam: 'Côtes longues', type: 'dplus', n: [5, 3, 6], name: n => `Montées de 4 min × ${n}`,
    why: 'Sur tapis, 4 à 5 min à 8 % : gros travail du cœur avec peu d\'impact pour les jambes.',
    build: (n, C) => [...C.wu(12), ...C.R(n, [C.S(4, C.up(C.P.inter * 0.97, 8), 8, 'Montée forte')], [C.S(2, C.P.facile * 0.75, 1, 'Récup')]), ...C.cd()] },
  { id: 't-31', fam: 'Côtes longues', type: 'dplus', n: [10, 6, 14], name: n => `${n} × (3 min / 1 min) à 6 %`,
    why: 'Beaucoup de temps près de ton seuil sans finir à plat : les récupérations sont courtes mais faciles.',
    build: (n, C) => [...C.wu(10), ...C.R(n, [C.S(3, C.up(C.P.tempo * 1.03, 6), 6, 'Effort soutenu')], [C.S(1, C.P.facile * 0.8, 3, 'Facile')]), ...C.cd()] },
  { id: 't-pyra', fam: 'Côtes longues', type: 'dplus', n: [1, 1, 2], name: n => n > 1 ? 'Pyramide en côte × 2' : 'Pyramide en côte 1-2-3-4-3-2-1',
    why: 'Varie les durées pour habituer le corps aux montées courtes et longues d\'un trail.',
    build: (n, C) => [...C.wu(10), ...C.R(n, [1, 2, 3, 4, 3, 2, 1].flatMap((m, j, a) => [C.S(m, C.up(C.P.inter * (1.04 - m * 0.02), 7), 7, 'Palier ' + m + ' min'), ...(j < a.length - 1 ? [C.S(1.5, C.P.facile * 0.75, 1, 'Récup')] : [])]), [C.S(4, C.P.facile * 0.75, 1, 'Pause')]), ...C.cd()] },
  { id: 't-norv', fam: 'Côtes longues', type: 'interval', n: [4, 3, 5], name: n => `Norvégien ${n} × 4 min`,
    why: 'Le 4 × 4 : 4 min fort, 3 min de récup active. Un des meilleurs exercices pour faire monter la VO2 max.',
    build: (n, C) => [...C.wu(12), ...C.R(n, [C.S(4, C.up(C.P.inter, 3), 3, '4 min fort')], [C.S(3, C.P.facile * 0.8, 1, 'Récup active')]), ...C.cd()] },
  // ---- Seuil en montée ----
  { id: 't-uptempo', fam: 'Seuil en montée', type: 'dplus', n: [20, 15, 30], name: n => `Tempo en montée ${n} min`,
    why: 'Un effort régulier « confortablement dur » sur une longue côte : le cœur d\'un trail de 15 à 25 km.',
    build: (n, C) => [...C.wu(12), C.S(n, C.up(C.P.tempo, 6), 6, 'Tempo en montée'), ...C.cd(8)] },
  { id: 't-beast', fam: 'Seuil en montée', type: 'dplus', n: [1, 1, 1], name: () => 'Hill Beast 10-8-6-4-2',
    why: 'Séance de David Roche avant une course : des côtes de plus en plus courtes, de plus en plus vite. Dure, à faire de temps en temps.',
    build: (n, C) => [...C.wu(12), ...[10, 8, 6, 4, 2].flatMap((m, j, a) => [C.S(m, C.up(C.P.tempo * (0.98 + j * 0.03), 7), 7, 'Côte de ' + m + ' min'), ...(j < a.length - 1 ? [C.S(3, C.P.facile * 0.75, 0, 'Redescente tranquille')] : [])]), ...C.cd(8)] },
  { id: 't-escal', fam: 'Seuil en montée', type: 'dplus', n: [3, 2, 3], name: n => `Seuil en escalier ${n} × 10 min`,
    why: 'Chaque bloc commence à 4 % et finit à 8 % : tu gardes le même effort pendant que la pente monte.',
    build: (n, C) => [...C.wu(12), ...C.R(n, [C.S(3, C.up(C.P.tempo, 4), 4, 'Seuil à 4 %'), C.S(4, C.up(C.P.tempo, 6), 6, 'Seuil à 6 %'), C.S(3, C.up(C.P.tempo, 8), 8, 'Seuil à 8 %')], [C.S(3, C.P.facile * 0.75, 1, 'Récup')]), ...C.cd()] },
  // ---- Marche rapide et course-marche ----
  { id: 't-hikejog', fam: 'Marche rapide', type: 'dplus', n: [6, 4, 10], name: n => `Marche / jogging en côte × ${n}`,
    why: '2 min de marche rapide, 2 min de petit jogging, sans redescendre : apprends à passer de l\'un à l\'autre sans perdre de temps.',
    build: (n, C) => [...C.wu(8), ...C.R(n, [C.S(2, C.hk(12), 12, 'Marche rapide, mains sur les cuisses'), C.S(2, C.up(C.P.facile, 8), 8, 'Petit jogging en côte')], []), C.S(4, C.P.facile * 0.75, 1, 'Récup'), ...C.cd()] },
  { id: 't-rh', fam: 'Marche rapide', type: 'dplus', n: [5, 3, 7], name: n => `Course-marche trail × ${n}`,
    why: 'Comme en course : 6 min de course sur le plat, 4 min de marche rapide dans le raide. Excellent pour une longue sortie sans trop d\'impact.',
    build: (n, C) => [...C.wu(8), ...C.R(n, [C.S(6, C.P.facile, 1, 'Course facile'), C.S(4, C.hk(15), 15, 'Marche rapide dans le raide')], []), ...C.cd()] },
  { id: 't-grimpe', fam: 'Marche rapide', type: 'dplus', n: [30, 20, 50], name: n => `Grande grimpée ${n} min`,
    why: 'Une longue montée continue en marche rapide : endurance des mollets et des cuisses, et tête habituée à grimper longtemps.',
    build: (n, C) => [...C.wu(8), C.S(n / 2, C.hk(12), 12, 'Grimpée, rythme régulier'), C.S(n / 2, C.hk(15), 15, 'Grimpée, dernière partie')
      , ...C.cd(8)] },
  { id: 't-rhr', fam: 'Marche rapide', type: 'dplus', n: [3, 2, 4], name: n => `Course-marche-course en montée × ${n}`,
    why: 'Séance de type montagne : 2 min de course en côte, 2 min de marche rapide, 2 min de course, puis 5 min faciles.',
    build: (n, C) => [...C.wu(15), ...C.R(n, [C.S(2, C.up(C.P.tempo * 0.95, 8), 8, 'Course en côte'), C.S(2, C.hk(10), 10, 'Marche rapide'), C.S(2, C.up(C.P.tempo * 0.95, 8), 8, 'On relance en courant')], [C.S(5, C.P.facile * 0.85, 0, 'Facile, à plat')]), ...C.cd(8)] },
  // ---- Relances et vallons ----
  { id: 't-relance', fam: 'Vallons', type: 'interval', n: [5, 3, 7], name: n => `Montée-relance × ${n}`,
    why: 'Après une côte, en trail, il faut relancer : 3 min en montée puis 2 min rapides à plat, les jambes lourdes.',
    build: (n, C) => [...C.wu(12), ...C.R(n, [C.S(3, C.up(C.P.tempo, 8), 8, 'Montée'), C.S(2, C.P.race * 1.05, 0, 'Relance à plat')], [C.S(2, C.P.facile * 0.75, 1, 'Récup')]), ...C.cd()] },
  { id: 't-vallons', fam: 'Vallons', type: 'dplus', n: [40, 30, 60], name: n => `Vallons ${n} min`,
    why: 'Fartlek de trail : tu pousses à chaque bosse et récupères sur le plat. La pente change sans arrêt, comme en sentier.',
    build: (n, C) => { const L = [[3, 2], [2, 6], [3, 1], [1.5, 9], [2.5, 0], [3, 4], [2, 7], [3, 1]], out = [...C.wu(8)]; let t = 0, k = 0;
      while (t < n - 1) { const [m, gr] = L[k++ % L.length], mm = Math.min(m, n - t); out.push(C.S(mm, gr >= 4 ? C.up(C.P.tempo, gr) : C.P.facile, gr, gr >= 4 ? 'Bosse à ' + C.g(gr) + ' %, on pousse' : 'Plat, on récupère')); t += mm; }
      return [...out, ...C.cd()]; } },
  { id: 't-strides', fam: 'Vallons', type: 'facile', n: [6, 4, 8], name: n => `Footing + ${n} lignes droites`,
    why: 'Une course facile suivie de courtes accélérations relâchées : de la vitesse sans fatigue.',
    build: (n, C) => [...C.wu(8), C.S(20, C.P.facile, 1, 'Course facile'), ...C.R(n, [C.S(1 / 3, C.P.sprint, 1, 'Ligne droite, relâché')], [C.S(1, C.P.facile * 0.75, 1, 'Récup')]), ...C.cd(5)] },
  // ---- Endurance spécifique ----
  { id: 't-prog', fam: 'Endurance', type: 'longue', n: [60, 45, 100], name: n => `Sortie progressive ${n} min`,
    why: 'Le premier tiers tout doux, le deuxième en endurance, le dernier un cran plus vite : apprend à finir fort.',
    build: (n, C) => [...C.wu(8), C.S((n - 14) / 3, C.P.facile * 0.95, 2, 'Tout doux'), C.S((n - 14) / 3, C.P.facile, 3, 'Endurance'), C.S((n - 14) / 3, C.up(C.P.race, 3), 3, 'Un cran plus vite'), ...C.cd()] },
  { id: 't-fastfin', fam: 'Endurance', type: 'longue', n: [75, 50, 120], name: n => `Longue à finish rapide ${n} min`,
    why: 'Sortie longue vallonnée, puis les 15 dernières minutes à l\'allure de course en montée douce : simule la fin d\'un trail.',
    build: (n, C) => { const body = n - 30, out = [...C.wu(8)]; for (let t = 0, k = 0; t < body - 0.5; k++) { const m = Math.min(6, body - t), gr = [2, 5, 1, 7, 3][k % 5]; out.push(C.S(m, gr >= 5 ? C.hk(gr) + 0.8 : C.P.facile, gr, gr >= 5 ? 'Montée' : 'Endurance')); t += m; }
      return [...out, C.S(15, C.up(C.P.race, 4), 4, 'Finish à l\'allure de course'), ...C.cd()]; } },
  { id: 't-rhlong', fam: 'Endurance', type: 'longue', n: [90, 60, 150], name: n => `Longue course-marche ${n} min`,
    why: 'Longue sortie comme en vrai trail : course sur le plat, marche rapide dans chaque montée. Gros volume, impact modéré.',
    build: (n, C) => { const out = [...C.wu(8)]; for (let t = 0, k = 0; t < n - 14.5; k++) { const run = k % 2 === 0, m = Math.min(run ? 8 : 4, n - 14 - t); out.push(run ? C.S(m, C.P.facile, 1 + (k % 4), 'Course') : C.S(m, C.hk(10 + (k % 3) * 2), 10 + (k % 3) * 2, 'Marche rapide en montée')); t += m; }
      return [...out, ...C.cd()]; } }
];
function trailBuild(id, n) {
  const T = TRAIL.find(x => x.id === id); if (!T) return null;
  const C = trailCtx(), k = Math.max(T.n[1], Math.min(T.n[2], Math.round(n || T.n[0])));
  return { id: T.id, name: T.name(k), why: T.why, fam: T.fam, type: T.type, segs: T.build(k, C).filter(s => s.d > 0), n: k };
}
function trailPresets() { return TRAIL.map(T => { const w = trailBuild(T.id); return { id: 'p-' + T.id, name: '⛰ ' + w.name, segs: w.segs, grp: 'Trail · ' + T.fam, why: T.why }; }); }
// plan automatique : rotation des séances selon la phase, durée ramenée sous le maximum du profil
const TRAIL_ROT = {
  quality: [['t-acc', 't-3030', 't-vallons', 't-pyra'], ['t-3min', 't-norv', 't-pyra', 't-31', 't-jerk'], ['t-uptempo', 't-escal', 't-relance', 't-beast', 't-31'], ['t-strides', 't-acc']],
  hills: [['t-grimpe', 't-hikejog', 't-sprint', 't-rh'], ['t-4min', 't-rhr', 't-hikejog', 't-sprint'], ['t-grimpe', 't-rhr', 't-relance', 't-vallons'], ['t-sprint', 't-hikejog']]
};
function trailPick(t, ph, deload, w, maxMin) {
  const L = TRAIL_ROT[t] && TRAIL_ROT[t][ph]; if (!L) return null;
  const at = (kind, L2) => L2[(w - 1 - Math.floor(w / 4) + (kind === 'hills' ? 1 : 0)) % L2.length]; // rotation sans compter les semaines allégées
  let id = deload ? (t === 'quality' ? 't-strides' : 't-grimpe') : at(t, L);
  if (!deload && t === 'hills' && id === at('quality', TRAIL_ROT.quality[ph])) id = L[(L.indexOf(id) + 1) % L.length]; // pas deux fois la même dans la semaine
  const T = TRAIL.find(x => x.id === id), lim = (maxMin || 60) * 60;
  let n = deload ? T.n[1] : Math.round(T.n[1] + (T.n[0] - T.n[1]) * Math.min(1, 0.5 + ph * 0.35)), b = trailBuild(id, n);
  while (b.segs.reduce((a, s) => a + s.d, 0) > lim && n > T.n[1]) b = trailBuild(id, --n);
  if (b.segs.reduce((a, s) => a + s.d, 0) > lim) return null;
  return { segs: b.segs, detail: b.name, title: b.name, type: b.type, note: '💡 ' + b.why };
}
function trailAlt(kind, w, m) { // variantes pour la sortie longue et la course facile
  const id = kind === 'long' ? (Math.floor(w / 3) % 2 ? 't-rhlong' : 't-fastfin') : 't-strides';
  const b = trailBuild(id, kind === 'long' ? m : 5); if (!b) return null;
  return { segs: b.segs, detail: b.name, title: b.name, type: kind === 'long' ? 'longue' : 'facile', note: '💡 ' + b.why };
}
safe(() => { rebuildProgram(); renderAll(); });

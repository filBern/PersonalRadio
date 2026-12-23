/* PeakRun · Parcours, constructeurs de séances et programme de base */
/* Programme TrailQuest */
// Programme TrailQuest Duchesnay (mêmes données que l'app TrailQuest) traduit en séances de tapis.
const Program = (() => {
  /* ---------- Données du plan ---------- */
  const B = [
    ["4","25","55 min, facile","20 min @ 8%","8 x 30 s en côte ou plat, récup complète",""],
    ["5","28","60 min, facile","25 min @ 8-9%","6 x 400 m (RPE 7)",""],
    ["6","30","65 min, facile","25 min @ 9%","8 x 400 m (RPE 7)",""],
    ["7","20","45 min, très facile","15 min facile","Fartlek libre, léger","allegee"],
    ["8","30","70 min, facile","30 min @ 9%","8 x 400 m (RPE 7-8)",""],
    ["9","33","75 min, facile","30 min @ 9-10%","5 x 600 m (RPE 7-8)",""],
    ["10","36","80 min, facile","35 min @ 10%","6 x 600 m (RPE 7-8)",""],
    ["11","24","55 min, très facile","20 min facile","Fartlek libre, léger","allegee"],
    ["12","35","85 min, facile","35 min @ 10%","5 x 800 m (RPE 8)",""],
    ["13","38","90 min, facile","40 min @ 10-11%","6 x 800 m (RPE 8)",""],
    ["14","42","95 min, facile","40 min @ 11%","4 x 1000 m (RPE 8)",""],
    ["15","28","60 min, très facile","25 min facile","Fartlek libre, léger","allegee"],
    ["16","40","100 min, facile","40 min @ 10-12%","8 x 20 s sprint côte",""],
    ["17","44","105 min, facile","45 min @ 11-12%","10 x 25 s sprint côte",""],
    ["18","47","110 min + 15 min soutenu","45 min @ 12%","4 x 6 min seuil (RPE 7)",""],
    ["19","30","70 min, facile","25 min facile","Fartlek libre, léger","allegee"],
    ["20","45","115 min, +20 min soutenu","50 min @ 12%","3 x 10 min seuil (RPE 7)",""],
    ["21","48","120 min, terrain vallonné","50 min, répétitions 6x3 min @ 12%","6 x 3 min côte (RPE 8)",""],
    ["22","52","130 min, terrain vallonné","55 min, répétitions 8x3 min","8 x 3 min côte (RPE 8)",""],
    ["23","32","75 min, facile","30 min facile","Fartlek libre, léger","allegee"],
    ["24","50","135 min + 25 min allure course","55 min, spécifique Duchesnay","Tempo tapis 25 min (RPE 7)",""],
    ["25","54","145 min (2h25), terrain vallonné","60 min, spécifique","Tempo 30 min (RPE 7)",""],
    ["26","57","150 min (2h30), simulation terrain","60 min, simulation de montée","Intervalles simulation course",""],
    ["27","35","80 min, facile","30 min facile","Fartlek libre, léger","allegee"],
    ["28","55","155 min (2h35) — pic, D+ maximal","55 min, spécifique (~500-600 m)","5 x 3 min haute intensité",""],
    ["29","50","120 min, modérée","45 min, spécifique","Efforts à l'allure course",""],
    ["30","45","100 min, modérée","40 min","6 x 2 min vif, récup complète",""],
    ["31","32","70 min, facile","25 min facile","Fartlek libre, léger","allegee"],
    ["32","42","90 min, terrain si possible","35 min, terrain spécifique","Efforts à l'allure course",""],
    ["33","38","80 min, modérée","30 min","Courtes accélérations vives",""],
    ["34","30","60 min + lignes droites","20 min, léger","Quelques accélérations de 20 s",""],
    ["35","20","40 min très facile + lignes droites","Optionnel, léger","Aucun — juste des lignes droites",""]
  ];
  const WEEK = {};
  B.forEach(r => WEEK[+r[0]] = { vol: +r[1], longue: r[2], dplus: r[3], interval: r[4], deload: r[5] === 'allegee' });
  const PHASE_A = {
    lundi: { type: 'repos', title: 'Repos complet', detail: '' },
    mardi: { type: 'facile', title: 'Course facile', detail: '25-30 min, terrain plat' },
    mercredi: { type: 'muscu', title: 'Muscu légère', detail: 'Mobilité / activation, 25 min' },
    jeudi: { type: 'facile', title: 'Course facile ou vélo', detail: '30 min' },
    vendredi: { type: 'velo', title: 'Vélo / activité libre', detail: '30-45 min' },
    samedi: { type: 'longue', title: 'Sortie plaisir', detail: '45-60 min' },
    dimanche: { type: 'repos', title: 'Repos ou activité libre', detail: '' }
  };
  const TAPER = {
    36: { lundi: { type: 'repos', title: 'Repos complet', detail: '' }, mardi: { type: 'dplus', title: 'D+ léger', detail: '20 min @ 8%' },
      mercredi: { type: 'muscu', title: 'Muscu très légère', detail: '20 min' }, jeudi: { type: 'interval', title: 'Intervalles courts', detail: '6 x 1 min vif, récup complète' },
      vendredi: { type: 'velo', title: 'Vélo facile', detail: '20-30 min, ou repos' }, samedi: { type: 'longue', title: 'Sortie modérée', detail: '45-50 min facile + 3-4 accélérations' },
      dimanche: { type: 'repos', title: 'Repos ou mobilité', detail: 'Légère' } },
    37: { lundi: { type: 'repos', title: 'Repos complet', detail: '' }, mardi: { type: 'facile', title: 'Décrassage', detail: '20 min très facile + 3 accélérations' },
      mercredi: { type: 'repos', title: 'Repos', detail: 'ou 15 min très facile' }, jeudi: { type: 'facile', title: 'Décrassage', detail: '15-20 min très facile + 3-4 accélérations' },
      vendredi: { type: 'repos', title: 'Repos complet', detail: 'Prépare ton équipement et ton ravitaillement' },
      samedi: { type: 'facile', title: 'Décrassage', detail: '15-20 min très facile + accélérations' },
      dimanche: { type: 'course', title: 'JOUR DE COURSE', detail: 'Trail du Coureur des Bois de Duchesnay, 18 km, ≈550 m D+' } }
  };
  const PHASES = [{ from: 1, to: 3, name: 'Transition active' }, { from: 4, to: 15, name: 'Base hivernale' }, { from: 16, to: 27, name: 'Préparation spécifique' },
    { from: 28, to: 35, name: 'Affûtage et pic' }, { from: 36, to: 37, name: 'Semaine de course' }];
  const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const START = Date.UTC(2026, 8, 7), WEEKS = 37;
  const phaseOf = w => PHASES.find(p => w >= p.from && w <= p.to) || PHASES[PHASES.length - 1];
  function dayPlan(w, k) {
    const key = DAYS[k];
    if (w <= 3) return { ...PHASE_A[key] };
    if (w >= 36) return { ...TAPER[w][key] };
    const d = WEEK[w], dl = d.deload;
    return ({
      lundi: { type: 'repos', title: 'Repos complet', detail: dl ? 'Semaine allégée' : '' },
      mardi: { type: 'dplus', title: 'D+' + (dl ? ' (légère)' : ''), detail: d.dplus },
      mercredi: { type: 'muscu', title: 'Muscu A' + (dl ? ' (légère)' : ''), detail: 'Bas du corps + gainage' },
      jeudi: { type: 'interval', title: 'Intervalles' + (dl ? ' (légère)' : ''), detail: d.interval },
      vendredi: { type: 'velo', title: 'Vélo', detail: dl ? '30 min facile' : '45-60 min, endurance' },
      samedi: { type: 'longue', title: 'Sortie longue', detail: d.longue },
      dimanche: { type: 'muscu', title: 'Muscu B', detail: 'Haut du corps + gainage' }
    })[key];
  }
  const dateOf = (w, k) => new Date(START + ((w - 1) * 7 + k) * 86400000);
  function weekOfDate(d) { const n = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - START) / 86400000); return { w: Math.floor(n / 7) + 1, k: ((n % 7) + 7) % 7 }; }

  /* ---------- Sentiers réels (distance et D+ officiels, forme du profil approximative) ---------- */
  const mirror = up => [...up, ...up.slice().reverse().map(([l, g]) => [l, -g])];
  const ROUTES = {
    loups: { name: 'Sentier Les Loups', place: 'Parc national de la Jacques-Cartier', km: 10.6, dplus: 447, src: 'Sépaq',
      shape: mirror([[0.4, 2, 'Départ, chemin de la Vallée'], [0.8, 8, 'Montée en forêt'], [0.6, 11, 'Raidillon'], [0.5, 6, '1er belvédère'], [0.8, 10, 'Vers le 2e belvédère'], [0.9, 12, 'Section la plus raide'], [0.7, 9, 'Crête'], [0.6, 5, '2e belvédère']])
        .map((s, i, a) => i >= a.length / 2 ? [s[0], s[1], i === a.length / 2 ? 'Descente vers la vallée' : undefined] : s) },
    cygnes: { name: 'Mont-du-Lac-des-Cygnes', place: 'Parc national des Grands-Jardins', km: 8.6, dplus: 480, src: 'Sépaq',
      shape: mirror([[0.5, 3, 'Départ du centre de services'], [0.8, 9, 'Forêt boréale'], [1.0, 13, 'Montée rocheuse'], [0.8, 15, 'Pente raide'], [0.7, 10, 'Toundra alpine'], [0.5, 6, 'Sommet, 980 m']])
        .map((s, i, a) => i >= a.length / 2 ? [s[0], s[1], i === a.length / 2 ? 'Descente du sommet' : undefined] : s) },
    pioui: { name: 'Le Pioui (boucle)', place: 'Parc national des Grands-Jardins', km: 10.2, dplus: 480, src: 'Sépaq',
      shape: [[0.6, 2, 'Départ'], [1.0, 8, 'Montée'], [0.9, 12, 'Montée raide'], [0.6, 4, 'Replat'], [0.8, -3], [1.0, 9, '2e montée'], [0.7, 6, 'Crête et points de vue'], [1.2, -8, 'Longue descente'], [1.0, -10], [0.8, -4], [1.6, 1, 'Retour au départ']] },
    chouenne: { name: 'La Chouenne', place: 'Parc national des Grands-Jardins', km: 4.6, dplus: 230, src: 'Sépaq',
      shape: mirror([[0.5, 4, 'Départ'], [0.8, 12, 'Montée'], [0.6, 10, 'Vers le sommet'], [0.4, 5, 'Sommet, 730 m']])
        .map((s, i, a) => i >= a.length / 2 ? [s[0], s[1], i === a.length / 2 ? 'Descente' : undefined] : s) },
    duchesnay: { name: 'Trail du Coureur des Bois, 18 km', place: 'Station touristique Duchesnay', km: 18, dplus: 550, src: 'gotrail.run',
      shape: [[1.0, 1, 'Départ, Station Duchesnay'], [1.2, 5, 'Pistes de ski de fond'], [0.8, -3], [1.5, 7, '1re vraie montée'], [1.0, -5], [0.8, 2, 'Chemin forestier'],
        [1.3, 8, 'Vers le Lac Jaune'], [1.0, -6], [1.2, 4, 'Single track'], [0.9, -2], [1.4, 6, 'Montée en forêt mixte'], [1.2, -7, 'Descente technique'], [0.8, 3],
        [1.1, 5, 'Dernière montée'], [1.0, -4], [0.8, 2], [1.0, -6, 'Descente vers l\'arrivée'], [0.7, -1, 'Arrivée']] }
  };
  // Tracés de courses officielles : distance et D+ des organisateurs ou d'ITRA, forme du profil approximative (sauf Boston, profil réel mille par mille)
  const OFFICIAL = {
    qmt30: { name: 'QMT 30 km (Golden Trail Series)', place: 'Mont-Sainte-Anne', km: 29.16, dplus: 1369, src: 'ITRA', cat: 'trail',
      shape: [[1.5, 3, 'Départ, base du Mont-Sainte-Anne'], [3, 14, 'Montée vers la Crête'], [2, 4, 'La Crête'], [3, -12, 'Descente de la Crête'], [2.5, 2, 'Plateau ouest'], [3, 11, '2e ascension'], [2, -6], [2.5, 8, "Forêt d'érables"], [3.5, -11, 'Grande descente'], [2, 5], [2.2, -3, 'Arrivée']] },
    qmt50: { name: 'QMT 50 km', place: 'Saint-Ferréol → Beaupré', km: 50.5, dplus: 2370, src: 'ITRA / Tracedetrail', cat: 'trail',
      shape: [[3, 2, 'Départ, Saint-Ferréol-les-Neiges'], [4, 9, 'Sentier Mestachibo'], [3, -6], [3, 10, 'Vers la chute Jean-Larose'], [4, -5], [3, 3], [4, 13, '1re montée du Mont-Sainte-Anne'], [3, 3, 'La Crête'], [4, -11, 'Descente'], [3, 2], [4, 12, '2e montée du Mont-Sainte-Anne'], [3, -4], [5, -9, 'Descente finale'], [3, -1, 'Arrivée, Beaupré']] },
    uthc20: { name: 'Harricana 20 km', place: 'Mont Grand-Fonds, Charlevoix', km: 20, dplus: 600, src: 'Ultra-Trail Harricana', cat: 'trail',
      shape: [[1, 2, 'Départ, Mont Grand-Fonds'], [2, 7, 'Sentiers de raquette'], [1.5, -5], [2.5, 4, 'Single track'], [2, -3, 'Sentier de mousse'], [2.5, 6], [2, -6], [2, 3, 'Section roulante'], [2, 5], [2.5, -6, 'Retour au chalet']] },
    uthc28: { name: 'Harricana 28 km', place: 'Mont Grand-Fonds → montagne Noire', km: 28, dplus: 900, src: 'Ultra-Trail Harricana', cat: 'trail',
      shape: [[0.5, 2, 'Départ, chalet du Mont Grand-Fonds'], [3, 12, 'Ascension du mont Grand-Fonds'], [2, -6], [4, 3, "Sentier de l'Orignac"], [3, -4], [3, 6, 'Vers la montagne Noire'], [3, -5], [3, 4], [3, -7], [3.5, -2, 'Arrivée au chalet']] },
    uthc42: { name: 'Harricana 42 km Saint-Siméon', place: 'Saint-Siméon → Mont Grand-Fonds', km: 39.9, dplus: 1352, dminus: 1009, src: 'ITRA', cat: 'trail',
      shape: [[2, 4, 'Départ, Saint-Siméon'], [3, 9, 'Sentier national'], [2, -6], [4, 7, 'Premier sommet dégagé'], [3, -5], [4, 3, 'Single track'], [3, 10, 'Vue sur le fleuve'], [3, -7], [4, 5], [3, -4], [4, 8, 'Palissades de Charlevoix'], [3, -6], [2, 2, 'Arrivée, Mont Grand-Fonds']] },
    uthc65: { name: 'Harricana 65 km', place: 'Hautes-Gorges → Mont Grand-Fonds', km: 63.2, dplus: 1620, dminus: 1450, src: 'ITRA', cat: 'trail',
      shape: [[6, 1, 'Départ, parc des Hautes-Gorges'], [8, 2, 'Le long de la rivière Malbaie'], [5, 6, 'Vers les montagnes'], [4, -4], [6, 5, 'Monotraces entre les sapins'], [5, -3], [6, 4], [5, -5], [6, 6, 'Sommets'], [6, -4], [6, 3, 'Arrivée, Mont Grand-Fonds']] },
    chicchocs15: { name: 'Chic-Chocs, 15 km de la Réserve', place: 'Parc national de la Gaspésie', km: 14.77, dplus: 1018, dminus: 959, src: 'ITRA', cat: 'trail',
      shape: [[1, 3, 'Départ, chalet Matane-4'], [2, 8, 'Vers le lac Tombereau'], [3, 14, 'Grande montée'], [2, 4, 'Plateau alpin'], [2.5, 12, "Vers le Nid de l'Aigle"], [1, 2, "Sommet du Nid de l'Aigle"], [1.5, -22, 'Descente technique'], [1.8, -4, 'Arrivée au lac Matane']] },
    albert23: { name: 'Mont-Albert 23 km', place: 'Parc national de la Gaspésie', km: 23.02, dplus: 1213, src: 'ITRA', cat: 'trail',
      shape: [[2, 2, 'Départ'], [3, 12, 'Montée du mont Olivine'], [1.5, 3, 'Sommet du mont Olivine'], [2.5, -10], [2, 3], [3, 13, 'Montée du mont Albert'], [2, 2, 'Plateau du mont Albert'], [3, -12, 'Descente'], [2, -4], [2, -1, 'Arrivée']] },
    duch25: { name: 'Coureur des Bois, 25 km', place: 'Station touristique Duchesnay', km: 25, dplus: 750, src: 'gotrail.run', cat: 'trail',
      shape: [[1, 1, 'Départ, Station Duchesnay'], [2, 6, 'Pistes de ski de fond'], [1.5, -4], [2.5, 8, 'Montée en forêt mixte'], [2, -6], [2, 3, 'Chemin forestier'], [2.5, 9, 'Crête'], [2, -7], [2, 5, 'Single track'], [2, -3], [2.5, 7], [2, -8, 'Descente technique'], [1, -1, 'Arrivée']] },
    duch34: { name: 'Coureur des Bois, 34 km', place: 'Station touristique Duchesnay', km: 34, dplus: 1100, src: 'gotrail.run', cat: 'trail',
      shape: [[1, 1, 'Départ, Station Duchesnay'], [3, 7, 'Pistes de ski de fond'], [2, -5], [3, 9, 'Montée vers les crêtes'], [3, -6], [2, 3], [3, 10, 'Vue sur le lac Saint-Joseph'], [3, -8], [3, 6], [2, -4], [3, 8, 'Single track'], [3, -9, 'Descente technique'], [3, -1, 'Arrivée']] },
    duch48: { name: 'Coureur des Bois, 48 km', place: 'Station touristique Duchesnay', km: 48, dplus: 1620, src: 'gotrail.run', cat: 'trail',
      shape: [[2, 1, 'Départ, Station Duchesnay'], [4, 7, 'Pistes de ski de fond'], [3, -5], [4, 9, 'Crêtes exigeantes'], [3, -7], [4, 4, 'Single track'], [4, 10, 'Vue sur le lac Sergent'], [3, -8], [4, 6], [3, -5], [4, 9, 'Sections rocailleuses (km 38 à 40)'], [4, -9], [6, -1, 'Arrivée']] },
    bromont5: { name: 'Backyard Bromont (une boucle)', place: 'Parc des Sommets, Bromont', km: 5.2, dplus: 133, src: 'gotrail.run', cat: 'trail',
      shape: [[0.6, 2, 'Départ'], [1.0, 7, 'Montée'], [0.8, -4], [0.9, 5], [1.0, -6], [0.9, 1, 'Retour au départ']] },
    quebec21: { name: 'Demi-marathon Beneva de Québec', place: 'Québec', km: 21.1, dplus: 185, src: 'Finishers', cat: 'route',
      shape: [[3, 0.5, 'Départ'], [2, 2], [2, -1.5], [3, 0.4, 'Rivière Saint-Charles'], [2, 3, 'Côte vers la Haute-Ville'], [2, -2], [3, 1, 'Vieux-Québec'], [2, -2.5], [2.1, 0.3, 'Arrivée']] },
    quebec42: { name: 'Marathon Beneva de Québec', place: 'Québec', km: 42.195, dplus: 315, src: 'Finishers', cat: 'route',
      shape: [[5, 0.4, 'Départ'], [4, 1.5], [4, -1.2], [5, 0.3, 'Rivière Saint-Charles'], [4, 1], [4, -1], [4, 2.5, 'Côte vers la Haute-Ville'], [4, -1.5, 'Fortifications'], [4, 1.2, 'Plaines d\'Abraham'], [4.2, -2, 'Arrivée']] },
    montreal42: { name: 'Marathon Beneva de Montréal', place: 'Montréal', km: 42.195, dplus: 185, src: 'Marathon Index', cat: 'route',
      shape: [[4, 0.3, 'Départ, parc Jean-Drapeau'], [3, 1, 'Pont de la Concorde'], [5, -0.5, 'Vieux-Montréal'], [6, 0.8, 'Plateau Mont-Royal'], [6, -0.4], [6, 0.6], [6, -0.6], [6.2, 0.2, 'Arrivée, parc Maisonneuve']] },
    boston: { name: 'Marathon de Boston', place: 'Hopkinton → Boylston Street', km: 42.195, dplus: 247, dminus: 376, src: 'Boston.com (profil mille par mille) et RunReady (D+)', cat: 'route',
      shape: (() => { const ft = [490, 360, 320, 265, 180, 205, 180, 155, 180, 150, 170, 180, 165, 145, 130, 160, 60, 115, 145, 130, 150, 230, 150, 95, 60, 15, 10, 10];
        const names = { 0: 'Départ, Hopkinton', 4: 'Framingham', 15: 'Newton Lower Falls', 16: 'Collines de Newton', 20: 'Heartbreak Hill', 25: 'Boylston Street' };
        return ft.slice(1).map((e, k) => { const len = k === 26 ? 0.2 : 1; return [len * 1.609344, (e - ft[k]) * 0.3048 / (len * 1609.344) * 100, names[k]]; }); })() }
  };
  for (const k in OFFICIAL) ROUTES[k] = OFFICIAL[k];
  /* ---------- Courses fictives : relief varié entre 0 et 10 %, générées avec une graine fixe ---------- */
  (() => {
    const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const LBL = { 0: 'Plat', 1: 'Faux plat', 2: 'Faux plat', 3: 'Bosse', 4: 'Bosse', 5: 'Côte', 6: 'Côte', 7: 'Montée', 8: 'Montée raide', 9: 'Mur', 10: 'Mur' };
    const lbl = g => LBL[Math.round(g)];
    // styles : chaque fonction renvoie une liste de [km, pente]
    const STY = {
      roulant: (R, n) => { const o = []; let g = 1; for (let k = 0; k < n; k++) { let ng; do ng = Math.round(R() * 6); while (Math.abs(ng - g) < 2); g = ng; o.push([0.15 + R() * 0.3, g]); } return o; },
      russes: (R, n) => { const o = []; for (let k = 0; k < n; k++) o.push(k % 2 ? [0.12 + R() * 0.2, Math.round(R() * 2)] : [0.15 + R() * 0.25, 6 + Math.round(R() * 4)]); return o; },
      escalier: (R, n) => { const o = []; while (o.length < n) { for (const g of [2, 4, 6, 8, 10]) o.push([0.12 + R() * 0.12, g]); o.push([0.3 + R() * 0.2, 0]); } return o.slice(0, n); },
      pyramide: (R, n) => { const o = []; while (o.length < n) { for (const g of [3, 6, 9, 6, 3]) o.push([0.15 + R() * 0.15, g]); o.push([0.25 + R() * 0.2, 1]); } return o.slice(0, n); },
      longue: (R, n) => { const o = []; for (let k = 0; k < n; k++) o.push(k % 2 ? [0.15 + R() * 0.15, Math.round(R() * 2)] : [0.5 + R() * 0.4, 5 + Math.round(R() * 3)]); return o; },
      fartlek: (R, n) => { const o = []; for (let k = 0; k < n; k++) o.push(k % 2 ? [0.06 + R() * 0.05, 9 + Math.round(R())] : [0.2 + R() * 0.25, Math.round(R() * 2)]); return o; },
      mixte: (R, n) => { const o = []; let g = 2; for (let k = 0; k < n; k++) { let ng; do ng = Math.round(R() * 10); while (Math.abs(ng - g) < 3); g = ng; o.push([(g >= 8 ? 0.1 : 0.15) + R() * (g >= 8 ? 0.2 : 0.35), g]); } return o; }
    };
    const FICT = [
      ['f_sprint', 'Sprint des Collines', 3, 11, ['roulant']],
      ['f_bosses', 'Les Bosses du Lac-Brûlé', 5, 12, ['roulant', 'mixte']],
      ['f_russes', 'Montagnes russes de Val-Brume', 6, 23, ['russes']],
      ['f_escalier', 'L\'Escalier du Géant', 7, 34, ['escalier', 'roulant']],
      ['f_pyramides', 'Les Pyramides de Sable-Gris', 7.5, 45, ['pyramide', 'roulant']],
      ['f_cretes', 'Crêtes de la Boréale', 8, 56, ['mixte', 'russes', 'roulant']],
      ['f_dragon', 'Le Dos du Dragon', 10, 67, ['mixte', 'escalier', 'russes']],
      ['f_cent', 'Grand Tour des Cent Côtes', 12, 78, ['roulant', 'russes', 'escalier', 'mixte', 'pyramide']],
      ['f_ultra', 'Ultra-bosses de la Vallée Perdue', 15, 89, ['mixte', 'roulant', 'russes', 'pyramide']],
      ['f_demi', 'Demi des Mille Côtes', 21.1, 91, ['roulant', 'mixte', 'russes', 'escalier', 'roulant', 'pyramide']],
      // ajoutés en décembre 2026 (préfixe g_ : hors du défi de la semaine pour ne pas le changer en cours de route)
      ['g_lucioles', 'La Boucle des Lucioles', 4, 104, ['russes', 'fartlek']],
      ['g_coups', 'Les Raidillons de Saint-Pothier', 5, 102, ['fartlek', 'roulant']],
      ['g_orignal', 'La Montée du Mont-Orignal', 6, 101, ['longue', 'roulant']],
      ['g_sommets', 'Marathon des Sept Sommets', 42.2, 105, ['longue', 'roulant', 'mixte', 'fartlek', 'russes']]
    ];
    for (const [key, name, km, seed, styles] of FICT) {
      const R = rng(seed); let secs = [[0.3, 0]];
      // blocs d'environ 1,5 km, chacun dans un style, séparés par une courte récupération
      let tot = 0.3, b = 0;
      while (tot < km - 0.4) { const st = styles[b++ % styles.length], blk = STY[st](R, 40); let acc = 0; for (const s of blk) { secs.push(s); acc += s[0]; tot += s[0]; if (acc > 1.3 || tot >= km - 0.4) break; } if (tot < km - 0.6) { const r = [0.15 + R() * 0.15, Math.round(R() * 2)]; secs.push(r); tot += r[0]; } }
      secs.push([0.3, 0]);
      const L = secs.reduce((a, s) => a + s[0], 0), k = km / L;
      // fusionne les sections voisines de même pente
      const out = []; for (const [l, g] of secs) { if (out.length && out[out.length - 1][1] === g) out[out.length - 1][0] += l * k; else out.push([l * k, g]); }
      const shape = out.map(([l, g], i) => [+l.toFixed(3), g, i === 0 ? 'Départ' : i === out.length - 1 ? 'Sprint final' : lbl(g) + ' (' + g + ' %)']);
      ROUTES[key] = { name, place: 'Parcours fictif', km, dplus: 0, src: 'parcours inventé : relief varié de 0 à 10 %', cat: 'fictif', exact: true, shape };
    }
  })();
  for (const k of ['loups', 'cygnes', 'pioui', 'chouenne', 'duchesnay']) ROUTES[k].cat = 'parc';
  ROUTES.duchesnay.cat = 'trail';
  // ajuste longueurs et pentes pour retrouver la distance et le D+ officiels
  for (const r of Object.values(ROUTES)) {
    if (r.exact) { r.dplus = Math.round(r.shape.reduce((a, s) => a + (s[1] > 0 ? s[0] * 10 * s[1] : 0), 0)); continue; }
    const L = r.shape.reduce((a, s) => a + s[0], 0), kL = r.km / L;
    r.shape = r.shape.map(s => [s[0] * kL, s[1], s[2]]);
    const up = r.shape.reduce((a, s) => a + (s[1] > 0 ? s[0] * 10 * s[1] : 0), 0);
    const dn = r.shape.reduce((a, s) => a + (s[1] < 0 ? -s[0] * 10 * s[1] : 0), 0);
    r.shape = r.shape.map(s => [s[0], s[1] > 0 ? s[1] * r.dplus / up : s[1] * (r.dminus || r.dplus) / dn, s[2]]);
  }

  /* ---------- Outils de construction ---------- */
  let P, MAXI = 10, MAXS = 16;
  const r5 = x => Math.max(5, Math.round(x / 5) * 5);
  function seg(d, s, i, n, g) { const o = { d: r5(d), s: +Math.min(MAXS, s).toFixed(2), i: +Math.max(0, Math.min(MAXI, i)).toFixed(1), n }; if (g != null) o.g = +g.toFixed(1); return o; }
  // vitesse selon la pente : course facile sur le plat, marche rapide au-delà de 8 %
  function speedFor(g, boost = 0) {
    let s;
    if (g <= 0) s = P.facile + (g < -4 ? 0.6 : 0.3);
    else if (g >= 8) s = P.hike;
    else s = P.facile - (P.facile - P.hike) * g / 8;
    if (g > MAXI) s += 0.3 * (g - MAXI); // tapis plafonné : on compense un peu par la vitesse
    return s + boost;
  }
  const wu = (min = 10) => [seg(min * 60 * 0.6, P.facile - 1.5, 1, 'Échauffement, marche-jogging'), seg(min * 60 * 0.4, P.facile, 1, 'Échauffement')];
  const cd = (min = 5) => [seg(min * 60, P.facile - 1.5, 0, 'Retour au calme')];
  const easy = (min, n = 'Course facile', inc = 1) => [seg(min * 60, P.facile, inc, n)];
  function reps(n, work, rest) { const o = []; for (let k = 1; k <= n; k++) { o.push({ ...work, n: work.n + ' ' + k + '/' + n }); if (k < n) o.push({ ...rest }); } return o; }
  function strides(n) { return reps(n, seg(20, P.inter + 0.5, 1, 'Accélération'), seg(100, P.facile - 1, 1, 'Récup')); }
  const parseMin = t => { const m = /(\d+)\s*min/.exec(t); return m ? +m[1] : null; };
  const parseGrade = t => { const m = /@\s*(\d+)(?:-(\d+))?\s*%/.exec(t); return m ? (m[2] ? (+m[1] + +m[2]) / 2 : +m[1]) : null; };

  /* ---------- Sorties trail sur un sentier réel ---------- */
  function natural(r, gf) { return r.shape.reduce((a, [l, g]) => a + l / speedFor(g * gf) * 3600, 0); }
  function routeSegs(r, totalSec, gf, label) {
    const nat = natural(r, gf); let loops = Math.max(1, Math.round(totalSec / nat / 1.0)); if (totalSec / (nat * loops) < 0.7 && loops > 1) loops--;
    const f = totalSec / (nat * loops), out = [];
    for (let L = 0; L < loops; L++) for (const [l, g, nm] of r.shape) {
      const gg = g * gf;
      out.push(seg(l / speedFor(gg) * 3600 * f, speedFor(gg), gg, (loops > 1 ? 'Tour ' + (L + 1) + ' · ' : '') + (nm || (gg >= 0 ? 'Montée ' + Math.round(gg) + ' %' : 'Descente (tapis à plat, plus vite)')), gg));
    }
    return { segs: out, loops, f };
  }
  // fusionne les sections sans nom consécutives trop courtes
  function tidy(segs) {
    const o = [];
    for (const s of segs) {
      if (s.d < 5) continue;
      const l = o[o.length - 1];
      if (l && s.d < 45 && !/Accélération|Sprint|Récup/.test(s.n || '')) { l.d += s.d; continue; }
      if (l && l.s === s.s && l.i === s.i && (l.g == null || l.g === s.g || (l.g < 0 && s.g < 0)) && (!s.n || /^(Tour \d+ · )?Descente \(tapis/.test(s.n) || s.n === l.n)) { l.d += s.d; continue; }
      o.push({ ...s });
    }
    return o;
  }
  // applique un « bloc soutenu » sur une fenêtre de temps
  function windowApply(segs, from, to, fn) {
    const o = []; let t = 0;
    for (const s of segs) {
      const a = t, b = t + s.d; t = b;
      const cuts = [a, Math.max(a, Math.min(b, from)), Math.max(a, Math.min(b, to)), b];
      for (let k = 0; k < 3; k++) { const d = cuts[k + 1] - cuts[k]; if (d < 5) continue; const p = { ...s, d }; o.push(k === 1 ? fn(p) : p); }
    }
    return o;
  }
  function pickRoute(w, T, gf, force) {
    if (force) return ROUTES[force];
    const pool = ['loups', 'cygnes', 'pioui', 'duchesnay', 'chouenne'];
    const sc = pool.map(k => { const nat = natural(ROUTES[k], gf), n = Math.max(1, Math.round(T / nat)); return { k, s: Math.abs(Math.log(T / (nat * n))) + (n > 1 ? 0.15 * (n - 1) : 0) }; }).sort((a, b) => a.s - b.s);
    const prev = w > 1 ? lastRoute[w - 1] : null;
    let best = sc[0];
    if (prev === best.k && sc[1] && sc[1].s < best.s + 0.35) best = sc[1];
    return ROUTES[best.k];
  }
  const lastRoute = {};

  function gradeFactor(w, deload) {
    if (w <= 3 || w >= 36) return 0.5;
    if (deload) return 0.55;
    if (w <= 15) return 0.7;
    if (w <= 27) return 0.9;
    if (w <= 32) return 1;
    return 0.8;
  }

  function buildLongue(w, detail, deload, opts = {}) {
    const T = (parseMin(detail) || 50) * 60;
    let gf = opts.gf != null ? opts.gf : gradeFactor(w, deload);
    let force = null;
    if (/simulation|spécifique|pic|terrain si possible/.test(detail)) force = 'duchesnay';
    if (/pic/.test(detail) && opts.gf == null) gf = 1;
    if (/modérée/.test(detail)) gf = Math.min(gf, 0.85);
    const extra = /\+\s*(\d+)\s*min/.exec(detail);
    const tailStrides = /lignes droites|accélérations/.test(detail);
    const body = T - (tailStrides ? 8 * 60 : 0);
    const r = pickRoute(w, body, gf, force);
    for (const k in ROUTES) if (ROUTES[k] === r) lastRoute[w] = k;
    const rs = routeSegs(r, body, gf);
    let segs = rs.segs;
    let note = '';
    if (extra) {
      const X = +extra[1] * 60; const total = segs.reduce((a, s) => a + s.d, 0);
      const course = /allure course/.test(detail);
      segs = windowApply(segs, total - X - 5 * 60, total - 5 * 60, p => ({ ...p, s: +(p.s + (course ? P.race - P.facile : (P.tempo - P.facile) * 0.6)).toFixed(2), n: (course ? 'Allure course · ' : 'Soutenu · ') + p.n }));
      if (!/\+\s*\d+\s*min/.test(detail.replace(/^\d+\s*min/, ''))) {}
      note = (course ? 'Les ' : 'Les ') + extra[1] + ' min avant les 5 dernières sont plus rapides.';
    }
    if (tailStrides) segs = segs.concat(strides(4));
    return { segs: tidy(segs), route: r, gf, loops: rs.loops, note };
  }

  function buildDplus(w, detail, deload) {
    const m = parseMin(detail) || 20;
    if (/facile|léger|Optionnel/.test(detail) && !/@/.test(detail)) return { segs: [...easy(Math.max(15, m), 'Course facile, légère pente', 2)] };
    if (/répétitions\s*(\d+)\s*x\s*(\d+)\s*min/.test(detail)) {
      const [, n, mm] = /répétitions\s*(\d+)\s*x\s*(\d+)\s*min/.exec(detail); const g = parseGrade(detail) || 12;
      const block = reps(+n, seg(+mm * 60, speedFor(g, 0.4), g, 'Répétition en côte'), seg(120, P.facile - 2, 1, 'Récup, marche ou jogging'));
      const used = block.reduce((a, s) => a + s.d, 0) + 15 * 60;
      return { segs: [...wu(10), ...block, ...easy(Math.max(5, Math.round((m * 60 - used) / 60)), 'Course facile, terrain vallonné', 3), ...cd(5)] };
    }
    const dp = /~(\d+)-(\d+)\s*m/.exec(detail);
    if (dp) { // D+ maximal : blocs de montée au plafond du tapis
      const n = Math.floor((m - 10) * 60 / (9.5 * 60));
      const block = reps(n, seg(8 * 60, speedFor(MAXI), MAXI, 'Montée façon Duchesnay'), seg(90, P.facile - 1, 2, 'Replat, jogging'));
      const left = m * 60 - 10 * 60 - block.reduce((a, s) => a + s.d, 0);
      const segs = [...wu(5), ...block, ...(left >= 60 ? [seg(left, speedFor(3), 3, 'Vallonné facile')] : []), ...cd(5)];
      const got = Math.round(segs.reduce((a, s) => a + s.s * s.d / 3600 * 10 * s.i, 0) / 10) * 10;
      return { segs, note: 'Objectif ' + dp[1] + '–' + dp[2] + ' m : avec un tapis limité à ' + MAXI + ' %, ces blocs donnent environ ' + got + ' m. Ajoute un bloc si tu te sens bien.' };
    }
    if (/spécifique|terrain/.test(detail)) {
      const r = ROUTES.duchesnay; const body = (m - 10) * 60;
      return { segs: [...wu(5), ...routeSegs(r, body, 1).segs, ...cd(5)], route: r, gf: 1 };
    }
    if (/simulation de montée/.test(detail)) {
      const steps = [3, 5, 6, 7, 8, 9, 10, 10]; const each = (m - 15) * 60 / steps.length;
      return { segs: [...wu(10), ...steps.map((g, k) => seg(each, speedFor(g), g, 'Montée continue, palier ' + (k + 1))), ...cd(5)] };
    }
    if (/^\d+\s*min$/.test(detail.trim())) { // « 40 min », « 30 min » : vallonné modéré façon Duchesnay
      const r = ROUTES.duchesnay; return { segs: [...wu(5), ...routeSegs(r, (m - 10) * 60, 0.8).segs, ...cd(5)], route: r, gf: 0.8 };
    }
    const g = parseGrade(detail) || 8;
    const main = m * 60, parts = Math.max(1, Math.round(main / 600)), out = [];
    for (let k = 0; k < parts; k++) out.push(seg(main / parts, speedFor(g), g, 'Montée continue ' + Math.round(g) + ' %' + (parts > 1 ? ' · bloc ' + (k + 1) + '/' + parts : '')));
    const note = g > MAXI ? 'Ton tapis plafonne à ' + MAXI + ' % : la vitesse est un peu augmentée pour compenser.' : '';
    return { segs: [...wu(5), ...out, ...cd(5)], note };
  }

  function buildInterval(w, detail, deload) {
    const rpe8 = /RPE 8|RPE 7-8|haute intensité/.test(detail) ? (/RPE 8\)|haute/.test(detail) ? 0.5 : 0.25) : 0;
    let m;
    if (/Fartlek/.test(detail)) return { segs: [...wu(10), ...reps(6, seg(60, P.inter - 0.5, 1, 'Fartlek vif'), seg(120, P.facile, 1, 'Facile')), ...easy(3), ...cd(5)] };
    if ((m = /(\d+)\s*x\s*(\d+)\s*m\b/.exec(detail))) {
      const n = +m[1], dist = +m[2], sp = P.inter + rpe8, ws = dist / (sp / 3.6);
      return { segs: [...wu(12), ...reps(n, seg(ws, sp, 1, dist + ' m'), seg(Math.max(60, ws), P.facile - 2, 0.5, 'Récup, jogging lent')), ...cd(8)] };
    }
    if ((m = /(\d+)\s*x\s*(\d+)\s*s\b/.exec(detail))) {
      const n = +m[1], s = +m[2], cote = /côte/.test(detail) || /sprint côte/.test(detail);
      const work = cote && /sprint/.test(detail) ? seg(s, P.tempo, 8, 'Sprint en côte') : seg(s, P.sprint, /côte/.test(detail) ? 3 : 1, 'Accélération');
      return { segs: [...wu(12), ...reps(n, work, seg(90, P.facile - 2.5, 0.5, 'Récup complète')), ...cd(8)] };
    }
    if ((m = /(\d+)\s*x\s*(\d+)\s*min/.exec(detail))) {
      const n = +m[1], mm = +m[2];
      let work, rest;
      if (/seuil/.test(detail)) { work = seg(mm * 60, P.tempo, 1, 'Seuil'); rest = seg(Math.max(60, mm * 30), P.facile - 1.5, 0.5, 'Récup'); }
      else if (/côte/.test(detail)) { work = seg(mm * 60, P.facile, 8, 'Côte'); rest = seg(mm * 60, P.facile - 2.5, 0.5, 'Récup, redescente'); }
      else if (/vif|haute/.test(detail)) { work = seg(mm * 60, P.inter + rpe8, 1, mm === 1 ? 'Minute vive' : 'Intervalle'); rest = seg(mm * 60, P.facile - 2, 0.5, 'Récup complète'); }
      else { work = seg(mm * 60, P.inter, 1, 'Intervalle'); rest = seg(mm * 60, P.facile - 2, 0.5, 'Récup'); }
      return { segs: [...wu(12), ...reps(n, work, rest), ...cd(8)] };
    }
    if ((m = /Tempo(?: tapis)?\s*(\d+)\s*min/.exec(detail))) return { segs: [...wu(12), seg(+m[1] * 60, P.tempo - 0.3, 1, 'Tempo'), ...cd(8)] };
    if (/simulation course/.test(detail)) {
      const work = [seg(240, speedFor(6, 0.6), 6, 'Montée allure course'), seg(120, P.race + 0.6, 0, 'Relance (descente simulée)')];
      const o = []; for (let k = 1; k <= 5; k++) { o.push({ ...work[0], n: work[0].n + ' ' + k + '/5' }, { ...work[1] }); if (k < 5) o.push(seg(120, P.facile - 2, 1, 'Récup')); }
      return { segs: [...wu(12), ...o, ...cd(8)] };
    }
    if (/allure course/.test(detail)) return { segs: [...wu(12), ...reps(3, seg(600, P.race, 3, 'Allure course, léger faux-plat'), seg(180, P.facile - 2, 1, 'Récup')), ...cd(8)] };
    if (/Courtes accélérations/.test(detail)) return { segs: [...wu(12), ...reps(8, seg(30, P.sprint - 0.5, 1, 'Accélération vive'), seg(90, P.facile - 2, 0.5, 'Récup')), ...cd(8)] };
    if (/accélérations de 20 s/.test(detail)) return { segs: [...easy(15), ...strides(5), ...cd(5)] };
    if (/lignes droites/.test(detail)) return { segs: [...easy(15), ...strides(4), ...cd(5)] };
    return { segs: [...wu(10), ...easy(20), ...cd(5)] };
  }

  function buildFacile(w, k, detail) {
    const m = parseMin(detail) || 25; const mm = /(\d+)-(\d+)\s*min/.exec(detail); const base = mm ? (+mm[1] + +mm[2]) / 2 : m;
    const acc = /accélérations/.test(detail);
    return { segs: [seg(5 * 60, P.facile - 1.5, 1, 'Mise en route'), ...easy(Math.max(5, base - 5 - (acc ? 7 : 0)), /plat/.test(detail) ? 'Course facile, terrain plat' : 'Course très facile', 1), ...(acc ? strides(/3-4|4/.test(detail) ? 4 : 3) : [])] };
  }

  function session(w, k) {
    const p = dayPlan(w, k), d = WEEK[w] || {};
    let res = null;
    if (p.type === 'longue') {
      if (w <= 3) res = buildLongue(w, '52 min', false);
      else if (w >= 36) res = buildLongue(w, '48 min facile + accélérations', true);
      else res = buildLongue(w, p.detail, d.deload);
    } else if (p.type === 'dplus') res = buildDplus(w, p.detail, d.deload);
    else if (p.type === 'interval') res = buildInterval(w, p.detail, d.deload);
    else if (p.type === 'facile') res = buildFacile(w, k, p.detail);
    if (!res) return { ...p, w, k, segs: null };
    const segs = res.segs;
    const sec = segs.reduce((a, s) => a + s.d, 0), km = segs.reduce((a, s) => a + s.s * s.d / 3600, 0), dp = segs.reduce((a, s) => a + s.s * s.d / 3600 * 10 * s.i, 0);
    return { ...p, w, k, id: 'tq-' + w + '-' + k, name: 'S' + w + ' · ' + p.title, segs, sec, km, dplus: dp, route: res.route, gf: res.gf, loops: res.loops, note: res.note };
  }
  function setup(paces, maxI, maxS) { P = paces; MAXI = maxI || 10; MAXS = maxS || 16; for (const k in lastRoute) delete lastRoute[k]; for (let w = 1; w <= WEEKS; w++) session(w, 5); }
  function stats(segs) { return { sec: segs.reduce((a, s) => a + s.d, 0), km: segs.reduce((a, s) => a + s.s * s.d / 3600, 0), dplus: segs.reduce((a, s) => a + s.s * s.d / 3600 * 10 * s.i, 0) }; }
  const BLD = { seg: (...a) => seg(...a), wu: m => wu(m), cd: m => cd(m), easy: (...a) => easy(...a), reps, strides: n => strides(n), speedFor: (g, b) => speedFor(g, b), routeSegs: (...a) => routeSegs(...a), tidy: x => tidy(x),
    longue: buildLongue, dplus: buildDplus, interval: buildInterval, facile: (w, d) => buildFacile(w, 0, d), P: () => P, MAXI: () => MAXI };
  return { setup, session, dayPlan, dateOf, weekOfDate, phaseOf, WEEKS, DAYS, ROUTES, WEEK, B: BLD, stats };
})();

// Mode course : adversaires CPU, fantôme, saison. Aucune dépendance au DOM.

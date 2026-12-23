/* PeakRun · Musculation : exercices, séances, lecteur guidé */
/* ================= Musculation, explosivité, gainage, mobilité =================
   Séances guidées pour un coureur de trail qui veut aussi prendre de la masse :
   bibliothèque d'exercices avec consignes, séances périodisées selon la phase du programme
   (vers le Coureur des Bois), lecteur guidé avec chrono, repos, voix et suivi des charges. */

/* ---------- Exercices ----------
   t : 'reps' (répétitions) ou 'time' (secondes) · side : par côté · eq : matériel
   how : étapes · cues : points clés · err : erreur fréquente · easy / hard : variantes */
const MX = {
  echauf: { nm: 'Échauffement dynamique', t: 'time', eq: 'Aucun', mus: 'Tout le corps',
    how: ['30 s de montées de genoux sur place', '10 balanciers de jambe avant-arrière par côté', '10 balanciers de côté par côté', '10 squats lents au poids du corps', '10 fentes arrière alternées', '10 cercles de bras et 10 rotations du tronc'],
    cues: ['Amplitude qui augmente doucement', 'Respire, pas d\'essoufflement'], easy: 'Version plus lente', hard: 'Ajoute 20 sauts à la corde imaginaire' },
  bulgare: { nm: 'Squat bulgare (haltères)', t: 'reps', side: true, eq: 'Banc + haltères', mus: 'Quadriceps, fessiers',
    how: ['Dos au banc, pose le dessus du pied arrière sur le banc', 'Haltères le long du corps, pied avant à environ 60 cm du banc', 'Descends en ligne droite jusqu\'à ce que le genou arrière frôle le sol', 'Pousse dans tout le pied avant pour remonter'],
    cues: ['Genou avant aligné sur les orteils (pas vers l\'intérieur)', 'Buste légèrement penché vers l\'avant = plus de fessiers', 'Descente contrôlée en 2 s'],
    err: 'Pied avant trop près du banc : le talon décolle.', easy: 'Fente arrière au sol, sans banc', hard: 'Pause de 2 s en bas' },
  sdl1: { nm: 'Soulevé de terre roumain 1 jambe', t: 'reps', side: true, eq: 'Haltère(s)', mus: 'Ischios, fessiers, équilibre',
    how: ['Debout sur une jambe, haltère dans la main opposée', 'Genou d\'appui légèrement plié, bascule le buste vers l\'avant', 'La jambe libre monte derrière toi, en ligne avec le dos', 'Descends jusqu\'à sentir l\'étirement des ischios, puis remonte en serrant la fesse'],
    cues: ['Hanches face au sol (ne t\'ouvre pas sur le côté)', 'Dos plat du début à la fin'],
    err: 'Arrondir le dos pour aller plus bas.', easy: 'Bout des orteils de la jambe libre au sol', hard: 'Un haltère dans chaque main' },
  stepup: { nm: 'Montée sur banc (step-up)', t: 'reps', side: true, eq: 'Banc + haltères', mus: 'Quadriceps, fessiers — la côte',
    how: ['Pose tout le pied sur le banc', 'Pousse uniquement avec la jambe du haut pour monter', 'Redescends lentement (3 s) sur la même jambe'],
    cues: ['Ne pousse pas avec le pied du sol', 'Le genou suit les orteils', 'Tronc droit, comme en haut d\'une montée'],
    err: 'Se propulser avec la jambe d\'en bas.', easy: 'Marche plus basse, sans charge', hard: 'Haltères plus lourds ou montée en 1 s' },
  stepdown: { nm: 'Descente excentrique de marche', t: 'reps', side: true, eq: 'Marche ou banc', mus: 'Quadriceps — la descente',
    how: ['Debout sur la marche sur une jambe', 'Descends le talon de l\'autre jambe vers le sol en 4 secondes', 'Touche à peine le sol du talon, puis remonte'],
    cues: ['Lent, lent, lent : c\'est ce qui protège tes cuisses en descente', 'Bassin à niveau'],
    err: 'Laisser tomber la hanche du côté libre.', easy: 'Marche plus basse', hard: 'Tenir un haltère' },
  mollet_t: { nm: 'Mollets 1 jambe, genou tendu', t: 'reps', side: true, eq: 'Marche + haltère', mus: 'Mollets (gastrocnémiens)',
    how: ['Avant du pied sur une marche, talon dans le vide', 'Monte le plus haut possible sur la pointe', 'Tiens 1 s en haut, descends en 3 s sous le niveau de la marche'],
    cues: ['Amplitude complète', 'Appui sur le gros orteil'], easy: 'Les deux pieds', hard: 'Haltère dans la main du même côté' },
  mollet_f: { nm: 'Mollets genou fléchi (soléaire)', t: 'reps', eq: 'Banc + haltère', mus: 'Soléaire — l\'endurance du mollet',
    how: ['Assis au bord du banc, avant des pieds sur un livre ou un disque', 'Haltère posé sur les genoux', 'Monte sur les pointes, tiens 1 s, redescends lentement'],
    cues: ['C\'est le muscle qui travaille le plus en trail'], easy: 'Sans charge', hard: 'Une jambe à la fois' },
  tibial: { nm: 'Releveurs du pied (tibial)', t: 'reps', eq: 'Mur ou élastique', mus: 'Avant du tibia, chevilles',
    how: ['Dos au mur, talons à 30 cm du mur', 'Relève les pointes des pieds le plus haut possible', 'Redescends lentement'],
    cues: ['Prévient les douleurs au tibia en descente'], easy: 'Plus près du mur', hard: 'Élastique autour du pied, assis' },
  copen: { nm: 'Planche de Copenhague', t: 'time', side: true, eq: 'Banc', mus: 'Adducteurs, gainage latéral',
    how: ['En planche latérale sur l\'avant-bras', 'Genou (version facile) ou pied du haut posé sur le banc', 'Soulève les hanches, la jambe du bas reste sous le banc ou levée'],
    cues: ['Corps en ligne droite', 'Protège l\'aine dans les terrains accidentés'], easy: 'Genou sur le banc', hard: 'Pied sur le banc, jambe du bas levée' },
  squat: { nm: 'Squat goblet ou haltères', t: 'reps', eq: 'Haltère(s)', mus: 'Quadriceps, fessiers',
    how: ['Pieds largeur d\'épaules, haltère tenu contre la poitrine', 'Descends en poussant les genoux vers l\'extérieur', 'Cuisses au moins parallèles au sol', 'Remonte en poussant le sol'],
    cues: ['Talons collés au sol', 'Poitrine fière'], err: 'Genoux qui rentrent vers l\'intérieur.', easy: 'Squat sur le banc (s\'asseoir, se relever)', hard: 'Tempo 3 s en descente' },
  sdlr: { nm: 'Soulevé de terre roumain', t: 'reps', eq: 'Haltères', mus: 'Ischios, fessiers, bas du dos',
    how: ['Debout, haltères devant les cuisses', 'Genoux légèrement pliés, pousse les fesses vers l\'arrière', 'Les haltères glissent le long des jambes jusqu\'à mi-tibia', 'Remonte en serrant les fessiers'],
    cues: ['Dos plat', 'Mouvement de charnière à la hanche, pas un squat'], easy: 'Moins d\'amplitude', hard: 'Pause de 1 s en bas' },
  thrust: { nm: 'Hip thrust sur banc', t: 'reps', eq: 'Banc + haltère', mus: 'Fessiers — la poussée',
    how: ['Haut du dos appuyé sur le banc, haltère sur les hanches', 'Pieds à plat, genoux à 90° en haut', 'Pousse les hanches vers le plafond, tiens 1 s', 'Redescends sans toucher le sol'],
    cues: ['Menton rentré, côtes basses', 'Serre fort les fessiers en haut'], easy: 'Pont fessier au sol', hard: 'Une jambe à la fois' },
  fentes: { nm: 'Fentes marchées', t: 'reps', side: true, eq: 'Haltères', mus: 'Quadriceps, fessiers, équilibre',
    how: ['Haltères le long du corps', 'Grand pas vers l\'avant, descends le genou arrière près du sol', 'Pousse avec la jambe avant et enchaîne avec l\'autre jambe'],
    cues: ['Buste droit', 'Pas assez long pour que le genou ne dépasse pas trop'], easy: 'Fentes sur place', hard: 'Haltères plus lourds' },
  curl_isch: { nm: 'Leg curl glissé', t: 'reps', eq: 'Serviette sur sol lisse', mus: 'Ischios',
    how: ['Couché sur le dos, talons sur une serviette', 'Monte en pont fessier', 'Tire les talons vers les fesses en gardant les hanches hautes', 'Repousse lentement (3 s)'],
    cues: ['Hanches hautes tout le long'], easy: 'Seulement la phase de retour lente', hard: 'Une jambe à la fois' },
  mollet_d: { nm: 'Mollets debout', t: 'reps', eq: 'Marche + haltères', mus: 'Mollets',
    how: ['Les deux pieds sur une marche, talons dans le vide', 'Monte sur les pointes, tiens 1 s, descends lentement'], cues: ['Amplitude complète'], easy: 'Au sol', hard: 'Une jambe' },
  dc: { nm: 'Développé couché haltères', t: 'reps', eq: 'Banc + haltères', mus: 'Pectoraux, épaules, triceps',
    how: ['Couché sur le banc, pieds au sol, omoplates serrées', 'Haltères au-dessus de la poitrine, bras tendus', 'Descends les coudes à environ 45° du corps', 'Pousse vers le haut'],
    cues: ['Fesses sur le banc', 'Contrôle la descente en 2 s'], err: 'Coudes ouverts à 90° : stress aux épaules.', easy: 'Pompes', hard: 'Pause de 1 s en bas' },
  rowing: { nm: 'Rowing 1 bras', t: 'reps', side: true, eq: 'Banc + haltère', mus: 'Dos (grand dorsal), biceps',
    how: ['Genou et main du même côté sur le banc', 'Dos plat, haltère bras tendu', 'Tire le coude vers la hanche', 'Redescends en contrôlant'],
    cues: ['Pense « coude dans la poche »', 'Ne tourne pas le tronc'], easy: 'Plus léger', hard: 'Pause de 1 s en haut' },
  dm: { nm: 'Développé épaules assis', t: 'reps', eq: 'Banc + haltères', mus: 'Épaules, triceps',
    how: ['Assis, dos appuyé si possible', 'Haltères à hauteur des oreilles', 'Pousse au-dessus de la tête sans cambrer'], cues: ['Côtes basses, abdos serrés'], easy: 'Debout, plus léger', hard: 'Un bras à la fois' },
  tirage: { nm: 'Tirage horizontal élastique', t: 'reps', eq: 'Élastique', mus: 'Haut du dos, posture',
    how: ['Élastique attaché devant toi à hauteur de poitrine', 'Tire vers le ventre en serrant les omoplates', 'Reviens lentement'], cues: ['Épaules basses, loin des oreilles'], easy: 'Élastique plus léger', hard: 'Pause de 2 s, omoplates serrées' },
  laterales: { nm: 'Élévations latérales', t: 'reps', eq: 'Haltères', mus: 'Épaules (largeur)',
    how: ['Debout, haltères légers le long du corps', 'Monte les bras sur les côtés jusqu\'à l\'horizontale, coudes un peu pliés', 'Descends lentement'], cues: ['Pas d\'élan', 'Léger : la technique avant la charge'], easy: 'Plus léger', hard: 'Tempo 3 s en descente' },
  curl: { nm: 'Curl biceps incliné', t: 'reps', eq: 'Banc + haltères', mus: 'Biceps',
    how: ['Assis sur le banc incliné (ou dos au mur)', 'Bras pendants, paumes vers l\'avant', 'Plie les coudes sans bouger les épaules', 'Redescends complètement'], cues: ['Coudes fixes'], easy: 'Debout', hard: 'Tempo 3 s en descente' },
  triceps: { nm: 'Extension triceps couché', t: 'reps', eq: 'Banc + haltères', mus: 'Triceps',
    how: ['Couché, haltères au-dessus de la poitrine', 'Plie uniquement les coudes pour amener les haltères près des oreilles', 'Tends les bras'], cues: ['Coudes pointés vers le plafond'], easy: 'Plus léger', hard: 'Pause en bas' },
  pompes: { nm: 'Pompes jusqu\'à presque l\'échec', t: 'reps', eq: 'Aucun', mus: 'Pectoraux, triceps (finisseur)',
    how: ['Mains un peu plus larges que les épaules', 'Corps en planche, descends la poitrine près du sol', 'Arrête 1 ou 2 répétitions avant l\'échec'], cues: ['Fesses alignées'], easy: 'Sur les genoux ou mains sur le banc', hard: 'Pieds sur le banc' },
  askip: { nm: 'A-skips (pas sautillés)', t: 'time', eq: 'Aucun', mus: 'Coordination, cadence',
    how: ['Sautille sur place ou en avançant', 'Monte un genou à la hauteur de la hanche à chaque pas', 'Le pied retombe sous le corps, sur l\'avant du pied'], cues: ['Bras qui rythment', 'Contacts courts et dynamiques'], easy: 'Marche avec genoux hauts', hard: 'Plus rapide' },
  pogo: { nm: 'Pogos (sautillés de chevilles)', t: 'time', eq: 'Aucun', mus: 'Tendons d\'Achille, élasticité',
    how: ['Pieds largeur des hanches', 'Petits sauts rapides, genoux presque tendus', 'Rebondis sur l\'avant du pied comme un ressort'], cues: ['Le moins de temps possible au sol', 'Silencieux'], err: 'Plier les genoux : ça devient un squat sauté.', easy: 'Moins haut', hard: 'Sur une jambe' },
  sqjump: { nm: 'Squat sauté', t: 'reps', eq: 'Aucun', mus: 'Puissance des jambes',
    how: ['Descends en quart ou demi-squat', 'Saute le plus haut possible', 'Atterris doucement, genoux souples, et reprends 2 s avant le suivant'], cues: ['Qualité > quantité : chaque saut au maximum', 'Atterrissage silencieux'], easy: 'Montée sur la pointe sans sauter', hard: 'Haltères légers en main' },
  skater: { nm: 'Bonds latéraux du patineur', t: 'reps', side: true, eq: 'Aucun', mus: 'Puissance latérale, stabilité de cheville',
    how: ['Sur une jambe, bondis de côté vers l\'autre jambe', 'Atterris sur une jambe et tiens 1 s', 'Repars de l\'autre côté'], cues: ['Stabilise l\'atterrissage avant de repartir', 'Genou aligné'], easy: 'Petit pas de côté', hard: 'Bond plus long, sans pause' },
  fsaut: { nm: 'Fentes sautées', t: 'reps', side: true, eq: 'Aucun', mus: 'Puissance, coordination',
    how: ['En position de fente', 'Saute et inverse les jambes en l\'air', 'Atterris en fente contrôlée'], cues: ['Buste droit', 'Arrête si l\'atterrissage devient lourd'], easy: 'Fentes arrière rapides sans saut', hard: 'Deux changements en l\'air' },
  saut_marche: { nm: 'Saut sur une marche basse', t: 'reps', eq: 'Marche stable ou plateforme basse', mus: 'Puissance, montée',
    how: ['Face à une marche basse et stable (pas le banc s\'il bouge)', 'Saute à deux pieds et atterris en douceur dessus', 'Redescends en marchant, ne saute pas vers le bas'], cues: ['Atterrissage silencieux, en squat'], easy: 'Squat sauté sur place', hard: 'Sur une jambe (marche très basse)' },
  genoux: { nm: 'Montées de genoux rapides', t: 'time', eq: 'Aucun', mus: 'Fréquence, fléchisseurs de hanche',
    how: ['Sur place, monte les genoux le plus vite possible', 'Bras actifs, appuis sur l\'avant du pied'], cues: ['Vitesse maximale, pas la hauteur maximale'], easy: 'Plus lent', hard: '15 s à fond' },
  deadbug: { nm: 'Dead bug', t: 'time', eq: 'Aucun', mus: 'Abdominaux profonds',
    how: ['Sur le dos, bras vers le plafond, genoux à 90°', 'Colle le bas du dos au sol', 'Allonge lentement un bras et la jambe opposée, reviens, change de côté'], cues: ['Le bas du dos ne décolle jamais', 'Expire en allongeant'], easy: 'Bouger seulement les jambes', hard: 'Haltère léger dans les mains' },
  planche: { nm: 'Planche', t: 'time', eq: 'Aucun', mus: 'Gainage',
    how: ['Sur les avant-bras et les orteils', 'Corps en ligne droite des épaules aux talons', 'Serre les fessiers et rentre le nombril'], cues: ['Respire normalement'], easy: 'Sur les genoux', hard: 'Lève un pied' },
  lateral: { nm: 'Planche latérale', t: 'time', side: true, eq: 'Aucun', mus: 'Obliques, moyen fessier — stabilité en descente',
    how: ['Sur un avant-bras, coude sous l\'épaule', 'Pieds empilés, lève les hanches', 'Corps droit, ne laisse pas tomber les hanches'], cues: ['Hanches poussées vers l\'avant'], easy: 'Genoux au sol', hard: 'Lève la jambe du haut' },
  birddog: { nm: 'Bird dog', t: 'time', eq: 'Aucun', mus: 'Bas du dos, stabilité',
    how: ['À quatre pattes', 'Allonge un bras et la jambe opposée', 'Tiens 2 s, reviens, change de côté'], cues: ['Bassin immobile, comme un verre d\'eau sur le dos'], easy: 'Seulement la jambe', hard: 'Touche coude-genou entre chaque' },
  pallof: { nm: 'Pallof press (anti-rotation)', t: 'reps', side: true, eq: 'Élastique', mus: 'Gainage anti-rotation',
    how: ['Élastique attaché sur le côté, à hauteur de poitrine', 'Mains contre la poitrine, pousse les bras devant toi', 'Résiste à la rotation, tiens 2 s, reviens'], cues: ['Le tronc ne tourne pas'], easy: 'Élastique plus léger', hard: 'En position de fente' },
  farmer: { nm: 'Marche du fermier 1 côté', t: 'time', side: true, eq: 'Haltère lourd', mus: 'Gainage latéral, posture, prise',
    how: ['Un haltère lourd dans une main', 'Marche droit, épaules à niveau', 'Ne penche pas du côté de la charge'], cues: ['Comme porter ton sac d\'hydratation chargé d\'un côté'], easy: 'Plus léger', hard: 'Plus lourd' },
  pont1: { nm: 'Pont fessier 1 jambe', t: 'reps', side: true, eq: 'Aucun', mus: 'Fessiers, ischios',
    how: ['Sur le dos, un pied au sol, l\'autre jambe tendue', 'Pousse dans le talon pour monter les hanches', 'Tiens 1 s, redescends'], cues: ['Bassin à niveau'], easy: 'Deux jambes', hard: 'Pied sur le banc' },
  equilibre: { nm: 'Équilibre 1 jambe, yeux fermés', t: 'time', side: true, eq: 'Aucun', mus: 'Proprioception de la cheville',
    how: ['Debout sur une jambe, genou légèrement plié', 'Ferme les yeux', 'Garde l\'équilibre sans toucher le sol'], cues: ['Pieds nus de préférence', 'Prévient les entorses en sentier'], easy: 'Yeux ouverts', hard: 'Sur un coussin' },
  piedcourt: { nm: 'Pied court', t: 'reps', side: true, eq: 'Aucun', mus: 'Arche du pied',
    how: ['Pied nu à plat', 'Rapproche l\'avant du pied du talon en creusant l\'arche, sans plier les orteils', 'Tiens 5 s, relâche'], cues: ['Les orteils restent longs'], easy: 'Assis', hard: 'Debout sur une jambe' },
  eversion: { nm: 'Chevilles à l\'élastique', t: 'reps', side: true, eq: 'Élastique', mus: 'Stabilisateurs de la cheville',
    how: ['Assis, élastique autour de l\'avant du pied', 'Tourne le pied vers l\'extérieur contre l\'élastique (10 fois)', 'Puis vers l\'intérieur (10 fois)'], cues: ['Seule la cheville bouge'], easy: 'Élastique léger', hard: 'Plus de tension' },
  talons: { nm: 'Marche sur les talons et les pointes', t: 'time', eq: 'Aucun', mus: 'Chevilles, tibial, mollets',
    how: ['Marche 15 s sur les talons, pointes relevées', 'Puis 15 s sur les pointes, talons hauts'], cues: ['Petits pas'], easy: 'Plus court', hard: 'Plus long' },
  hanche9090: { nm: 'Hanches 90/90', t: 'time', eq: 'Aucun', mus: 'Mobilité des hanches',
    how: ['Assis au sol, jambe avant pliée à 90° devant, jambe arrière pliée à 90° sur le côté', 'Grandis-toi et penche-toi doucement vers le genou avant', 'Puis tourne les genoux de l\'autre côté'], cues: ['Respiration lente'], easy: 'Mains au sol derrière', hard: 'Sans les mains' },
  psoas: { nm: 'Étirement fléchisseur de hanche', t: 'time', side: true, eq: 'Aucun', mus: 'Psoas, quadriceps',
    how: ['Un genou au sol, l\'autre pied devant', 'Serre la fesse du genou au sol et avance doucement le bassin', 'Bras du même côté vers le ciel'], cues: ['Ne cambre pas le bas du dos'], easy: 'Moins loin', hard: 'Attrape le pied arrière' },
  cheville_mur: { nm: 'Mobilité de cheville au mur', t: 'reps', side: true, eq: 'Mur', mus: 'Flexion de cheville',
    how: ['Face au mur, pied à 10 cm du mur', 'Pousse le genou vers le mur sans décoller le talon', 'Recule le pied petit à petit'], cues: ['Talon collé au sol'], easy: 'Plus près', hard: 'Plus loin' },
  ischio_el: { nm: 'Étirement des ischios à l\'élastique', t: 'time', side: true, eq: 'Élastique ou serviette', mus: 'Ischios, mollets',
    how: ['Sur le dos, élastique autour du pied', 'Monte la jambe tendue jusqu\'à l\'étirement', 'Respire et relâche'], cues: ['Pas de douleur, seulement de la tension'], easy: 'Genou un peu plié', hard: 'Tire la pointe vers toi' },
  pigeon: { nm: 'Posture du pigeon', t: 'time', side: true, eq: 'Aucun', mus: 'Fessiers, piriforme',
    how: ['Jambe avant pliée devant toi, jambe arrière allongée', 'Descends doucement le buste vers le sol'], cues: ['Hanches de niveau'], easy: 'Coussin sous la hanche', hard: 'Buste au sol' },
  chatvache: { nm: 'Chat-vache', t: 'time', eq: 'Aucun', mus: 'Colonne vertébrale',
    how: ['À quatre pattes', 'Arrondis le dos en expirant, puis creuse-le en inspirant', 'Mouvement lent'], cues: ['Suis ta respiration'], easy: 'Plus petit', hard: 'Plus ample' },
  respi: { nm: 'Respiration ventrale', t: 'time', eq: 'Aucun', mus: 'Récupération',
    how: ['Couché sur le dos, jambes surélevées sur le banc', 'Inspire 4 s par le nez en gonflant le ventre', 'Expire 6 s par la bouche'], cues: ['Laisse le pouls redescendre'], easy: '', hard: '' }
};

/* ---------- Groupes musculaires (pour compter les séries par semaine) ----------
   1 = muscle principal, 0.5 = secondaire. Cible pour la masse : environ 10 à 20 séries dures par groupe et par semaine. */
const MGRP = { quad: 'Quadriceps', fess: 'Fessiers', isch: 'Ischios', mol: 'Mollets', pec: 'Pectoraux', dos: 'Dos', epa: 'Épaules', bic: 'Biceps', tri: 'Triceps', tronc: 'Tronc' };
const MXG = {
  bulgare: { quad: 1, fess: 1 }, sdl1: { isch: 1, fess: 1 }, stepup: { quad: 1, fess: 0.5 }, stepdown: { quad: 1 }, mollet_t: { mol: 1 }, mollet_f: { mol: 1 }, mollet_d: { mol: 1 },
  squat: { quad: 1, fess: 0.5 }, sdlr: { isch: 1, fess: 0.5 }, thrust: { fess: 1, isch: 0.5 }, fentes: { quad: 1, fess: 1 }, curl_isch: { isch: 1 }, pont1: { fess: 1, isch: 0.5 },
  dc: { pec: 1, tri: 0.5, epa: 0.5 }, rowing: { dos: 1, bic: 0.5 }, dm: { epa: 1, tri: 0.5 }, tirage: { dos: 1, epa: 0.5 }, laterales: { epa: 1 }, curl: { bic: 1 }, triceps: { tri: 1 }, pompes: { pec: 1, tri: 0.5 },
  copen: { tronc: 1 }, deadbug: { tronc: 1 }, planche: { tronc: 1 }, lateral: { tronc: 1 }, birddog: { tronc: 0.5 }, pallof: { tronc: 1 }, farmer: { tronc: 1 }
};
// séries par groupe depuis une date (journal muscu : chaque séance garde ses séries)
function musSetsByGroup(since) {
  const out = {}; for (const g in MGRP) out[g] = 0;
  for (const x of musLog()) { if (Date.parse(x.date) < since) continue; for (const [ex, n] of Object.entries(x.ex || {})) for (const [g, f] of Object.entries(MXG[ex] || {})) out[g] += n * f; }
  return out;
}
// historique par exercice : [{ d, kg, reps:[...], e1 }]
const musHist = () => store.get('muscuHist', {});
// exercices de remplacement : mêmes muscles principaux, même genre (répétitions ou temps)
function musAlts(id) {
  const g = MXG[id] || {}, prim = Object.keys(g).filter(k => g[k] >= 1), e = MX[id];
  return Object.keys(MX).filter(k => k !== id && MX[k].t === e.t && Object.keys(MXG[k] || {}).some(m => prim.includes(m) && MXG[k][m] >= 1))
    .sort((a, b) => Object.keys(MXG[b]).filter(m => prim.includes(m)).length - Object.keys(MXG[a]).filter(m => prim.includes(m)).length);
}

/* ---------- Séances ----------
   k (genre de prescription) : 'force' charge principale, 'acc' accessoire, 'plyo' explosivité, 'tps' gainage/mobilité minuté */
const MSESS = [
  { id: 'jtrail', nm: 'Jambes coureur de trail', ico: '⛰️', min: 60, why: 'Force sur une jambe, montées et descentes : ce que tes jambes font en sentier.',
    items: [['echauf', 'tps', 300], ['bulgare', 'force'], ['sdl1', 'force'], ['stepup', 'acc'], ['stepdown', 'acc'], ['mollet_t', 'acc'], ['tibial', 'acc'], ['copen', 'tps', 25]] },
  { id: 'jforce', nm: 'Jambes force et masse', ico: '🦵', min: 60, why: 'Gros mouvements à deux jambes pour bâtir du muscle et de la force.',
    items: [['echauf', 'tps', 300], ['squat', 'force'], ['sdlr', 'force'], ['thrust', 'force'], ['fentes', 'acc'], ['curl_isch', 'acc'], ['mollet_d', 'acc'], ['mollet_f', 'acc']] },
  { id: 'haut', nm: 'Haut du corps (masse)', ico: '💪', min: 60, why: 'Prise de masse du haut du corps, et un dos solide pour la posture en fin de course.',
    items: [['echauf', 'tps', 240], ['dc', 'force'], ['rowing', 'force'], ['dm', 'acc'], ['tirage', 'acc'], ['laterales', 'acc'], ['curl', 'acc'], ['triceps', 'acc'], ['pompes', 'fin']] },
  { id: 'haut2', nm: 'Haut du corps B (épaules, dos, bras)', ico: '🏋️', min: 50, why: 'Deuxième séance du haut pour atteindre une dizaine de séries par muscle et par semaine : c\'est ce qui fait grossir.',
    items: [['echauf', 'tps', 240], ['dm', 'force'], ['rowing', 'force'], ['pompes', 'acc'], ['tirage', 'acc'], ['laterales', 'acc'], ['curl', 'acc'], ['triceps', 'acc']] },
  { id: 'plyo', nm: 'Explosivité', ico: '⚡', min: 20, why: 'Rendre tes tendons plus « ressort » : meilleure économie de course et relances en côte. Avant une course facile ou après l\'échauffement.',
    items: [['echauf', 'tps', 240], ['askip', 'plyoT', 20], ['pogo', 'plyoT', 20], ['sqjump', 'plyo', 5], ['skater', 'plyo', 6], ['fsaut', 'plyo', 6], ['saut_marche', 'plyo', 5], ['genoux', 'plyoT', 10]] },
  { id: 'core', nm: 'Gainage trail', ico: '🧱', min: 15, why: 'Un tronc stable garde ta foulée efficace quand la fatigue arrive et sur terrain inégal.',
    items: [['deadbug', 'tps', 40], ['planche', 'tps', 40], ['lateral', 'tps', 30], ['birddog', 'tps', 40], ['pallof', 'acc'], ['farmer', 'tps', 40], ['pont1', 'acc']] },
  { id: 'cheville', nm: 'Chevilles et pieds', ico: '🦶', min: 12, why: 'Prévenir les entorses et renforcer le pied pour les racines et les roches.',
    items: [['equilibre', 'tps', 30], ['piedcourt', 'acc'], ['eversion', 'acc'], ['talons', 'tps', 30], ['tibial', 'acc'], ['mollet_t', 'acc']] },
  { id: 'mobi', nm: 'Mobilité et récupération', ico: '🧘', min: 15, why: 'Garder l\'amplitude des hanches et des chevilles, et récupérer entre les grosses séances.',
    items: [['chatvache', 'tps', 45], ['hanche9090', 'tps', 60], ['psoas', 'tps', 40], ['cheville_mur', 'acc'], ['ischio_el', 'tps', 40], ['pigeon', 'tps', 45], ['respi', 'tps', 120]] }
];

/* ---------- Phases (vers le Coureur des Bois, 2027-05-23) ---------- */
const MPH = {
  base: { nm: 'Base · hypertrophie', txt: 'Volume modéré, charges moyennes, 2 répétitions en réserve. On bâtit le muscle et les tendons.' },
  force: { nm: 'Force', txt: 'Charges plus lourdes, moins de répétitions, plus de repos. L\'explosivité devient régulière.' },
  puiss: { nm: 'Puissance et spécifique', txt: 'Mouvements rapides à la montée, descentes lentes. On convertit la force en vitesse de sentier.' },
  taper: { nm: 'Affûtage', txt: 'On garde l\'intensité, on coupe le volume de moitié. Pas d\'explosivité les 7 derniers jours.' },
  apres: { nm: 'Entretien', txt: 'Après la course : charges moyennes, plaisir et récupération.' }
};
function musPhase(d = new Date()) {
  const k = dayKey(d);
  if (k > '2027-05-23') return 'apres';
  if (k >= '2027-05-10') return 'taper';
  if (k >= '2027-04-05') return 'puiss';
  if (k >= '2027-02-15') return 'force';
  return 'base';
}
// prescription d'un élément selon la phase : { sets, reps (ou s), rest, note }
function musPresc(item, ph) {
  if (item[1] === 'ai') { const t = MX[item[0]].t === 'time'; return { id: item[0], k: 'ai', sets: item[2], reps: item[3], rest: item[4], note: item[5] || '', timed: t, secs: t ? +item[3] : 0 }; } // séance bâtie par Claude
  const [id, k, n] = item, ex = MX[id];
  const T = {
    force: { base: [3, '8–12', 90], force: [4, '5–6', 150], puiss: [3, '4–6', 150, 'montée explosive, descente en 3 s'], taper: [2, '5', 120, 'charge de la phase force, rien de plus'], apres: [3, '8–10', 90] },
    acc: { base: [3, '12–15', 60], force: [3, '8–10', 75], puiss: [2, '8–10', 60], taper: [2, '8', 60], apres: [2, '12', 60] },
    fin: { base: [1, 'max −2', 0], force: [1, 'max −2', 0], puiss: [1, 'max −2', 0], taper: [1, '10', 0], apres: [1, 'max −2', 0] },
    plyo: { base: [2, n, 75], force: [3, n, 90], puiss: [4, n, 90], taper: [2, Math.max(3, n - 2), 90], apres: [2, n, 75] },
    plyoT: { base: [2, n, 45], force: [3, n, 45], puiss: [3, n, 45], taper: [2, n, 45], apres: [2, n, 45] },
    tps: { base: [id === 'echauf' || id === 'respi' ? 1 : 2, n, 20], force: [id === 'echauf' || id === 'respi' ? 1 : 3, n, 20], puiss: [id === 'echauf' || id === 'respi' ? 1 : 2, n, 20], taper: [1, n, 20], apres: [id === 'echauf' || id === 'respi' ? 1 : 2, n, 20] }
  }[k][ph];
  const timed = ex.t === 'time';
  return { id, k, sets: T[0], reps: T[1], rest: T[2], note: T[3] || '', timed, secs: timed ? +T[1] : 0 };
}

/* ---------- Données ---------- */
const musLog = () => store.get('muscu', []);
const musLoads = () => store.get('muscuLoads', {}); // dernier résultat par exercice : { kg, reps:[...], date }
// tes haltères : liste des charges disponibles (par haltère), ex. « 2, 4, 6, 8, 10, 12.5, 15 » ; vide = n'importe quelle charge
function musDB() { const t = String(store.get('musDB', '') || ''); return t.split(/[;\s]+|,(?=\s)|,(?!\d)/).map(x => +x.replace(',', '.')).filter(x => x > 0).sort((a, b) => a - b); }
function musKgStep(kg, dir) { // charge suivante (dir +1) ou précédente (−1) parmi tes haltères
  const D = musDB(); if (!D.length) { const st = kg < 10 ? 1 : 2.5; return Math.max(0, +(kg + dir * st).toFixed(1)); }
  if (dir > 0) return D.find(x => x > kg + 1e-6) ?? D[D.length - 1];
  return [...D].reverse().find(x => x < kg - 1e-6) ?? 0;
}
function musSuggest(id, pr) {
  const L = musLoads()[id]; if (!L || !(L.kg > 0)) return null;
  const top = parseInt(String(pr.reps).split('–').pop()) || 0, all = (L.reps || []).length && L.reps.every(r => r >= top);
  const bot = parseInt(String(pr.reps)) || 0, low = bot > 0 && (L.reps || []).length >= 2 && L.reps.filter(r => r < bot).length >= Math.ceil(L.reps.length / 2);
  return { last: L, kg: all && top ? musKgStep(L.kg, 1) : low ? musKgStep(L.kg, -1) || L.kg : L.kg, up: all && !!top, down: !all && low };
}
function musNext() {
  const lg = musLog(), rot = ['jtrail', 'haut', 'jforce'], last = lg.find(x => rot.includes(x.id));
  return last ? rot[(rot.indexOf(last.id) + 1) % rot.length] : 'jtrail';
}

/* ---------- Sons ---------- */
const MBeep = {
  ctx: null,
  unlock() { try { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} },
  b(f = 880, d = 0.12) { try { this.unlock(); const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.25, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + d); } catch (e) {} }
};

/* ---------- Onglet Muscu ---------- */
function renderMus() {
  const el = $('t-mus'); if (!el) return;
  const ph = musPhase(), lg = musLog();
  let nx = MSESS.find(s => s.id === musNext()), fromPlan = null;
  try { if (PLAN && todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS) { const s = PLAN.session(todayWK.w, todayWK.k), r = musForDay(s, todayWK.w, PLAN.dateOf(todayWK.w, todayWK.k)), mn = r.list.filter(x => MSESS.some(y => y.id === x[0])).find(x => x[1] === 'main') || r.list.filter(x => MSESS.some(y => y.id === x[0]))[0]; if (mn) { nx = MSESS.find(x => x.id === mn[0]); fromPlan = { light: r.light && mn[1] === 'main', title: s.title, done: lg.some(x => x.id === mn[0] && dayKey(x.date) === r.key) }; } } } catch (e) {}
  const wk = dayKey(mondayOf(new Date())), thisWk = lg.filter(x => dayKey(mondayOf(x.date)) === wk);
  const live = store.get('musLive', null);
  el.innerHTML = `
  ${live ? `<div class="card" style="border-color:#4cc38a"><b>Séance interrompue :</b> ${esc((MSESS.find(s => s.id === live.sid) || {}).nm || '')} (exercice ${live.i + 1})<div class="row" style="margin-top:8px;gap:8px"><button class="primary" id="musResume">Reprendre</button><button id="musDrop">Abandonner</button></div></div>` : ''}
  <h2>Musculation et préparation</h2>
  <div class="card">
    <div class="stats">Phase actuelle : <b>${MPH[ph].nm}</b></div>
    <p class="stats" style="margin:4px 0 10px">${MPH[ph].txt}</p>
    ${safe2(() => { const P = [['base', '', '2027-02-15'], ['force', '2027-02-15', '2027-04-05'], ['puiss', '2027-04-05', '2027-05-10'], ['taper', '2027-05-10', '2027-05-24']], today = dayKey(new Date()); if (today > '2027-05-23') return ''; const fd = d => new Date(d + 'T12:00').toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' });
      return `<div style="display:flex;gap:3px;margin:0 0 10px">${P.map(([k, a, b]) => `<div style="flex:${k === 'base' ? 2 : 1.4};text-align:center;font-size:11px;padding:5px 2px;border-radius:6px;background:${k === ph ? '#4cc38a33' : '#ffffff0a'};color:${k === ph ? 'var(--tx)' : 'var(--mut)'}${k === ph ? ';outline:1px solid #4cc38a' : ''}">${MPH[k].nm.split(' · ')[0].replace(' et spécifique', '')}<br>${a ? fd(a) : 'jusqu\'au'} ${a ? '' : fd(b)}</div>`).join('')}</div>`; })}
    <div style="font-size:17px;font-weight:650">${fromPlan ? 'Au programme aujourd\'hui' : 'Suggérée'} : ${nx.ico} ${esc(nx.nm)}${fromPlan && fromPlan.light ? ' (version légère)' : ''}${fromPlan && fromPlan.done ? ' ✓' : ''}</div>
    <p class="stats" style="margin:4px 0 10px">${esc(nx.why)} · environ ${safe2(() => musEst(musPlanOf(nx.id, ph, !!(fromPlan && fromPlan.light), musSSOn(nx.id)))) || nx.min} min${musSSOn(nx.id) ? ' (supersets)' : ''}${musPlusOn(nx.id, ph) ? ' · Volume +' : ''} · <a href="#" data-mview="${nx.id}" style="color:var(--blue)">voir le détail</a></p>
    ${(() => { const r = lg.filter(x => x.rpe).slice(0, 3); return r.length === 3 && r.every(x => x.rpe >= 9) && !(fromPlan && fromPlan.light) ? '<div class="stats" style="color:#e8c547;margin-bottom:8px">⚠️ Tes 3 dernières séances étaient très dures (effort 9–10). Fais la version légère aujourd\'hui : tu récupères et tu progresses mieux ensuite.</div><div class="row" style="margin-bottom:8px"><button data-mstart="' + nx.id + '" data-light="1">Version légère (une série de moins)</button></div>' : ''; })()}
    <div class="row"><button class="primary" data-mstart="${nx.id}" data-light="${fromPlan && fromPlan.light ? 1 : 0}">Commencer</button></div>
    <div class="stats" style="margin-top:10px">Cette semaine : ${thisWk.length} séance${thisWk.length > 1 ? 's' : ''} de renforcement${thisWk.length ? ' (' + thisWk.map(x => (MSESS.find(s => s.id === x.id) || {}).ico || '').join(' ') + ')' : ''}.</div>
  </div>
  ${safe2(musWeekHTML)}
  ${safe2(musVolumeHTML)}
  <h2>Mon matériel</h2><div class="card"><label class="stats" for="mDB">Charges de tes haltères (kg, séparées par des espaces)</label><input id="mDB" value="${esc(store.get('musDB', '') || '')}" placeholder="ex. 2 4 6 8 10 12.5 15 17.5 20" style="width:100%;margin-top:4px"><div class="stats" style="font-size:12px;margin-top:4px">Les boutons − et + et la charge proposée suivent tes vrais haltères. Laisse vide pour des haltères réglables.</div></div>
  <h2>Toutes les séances</h2>
  <div class="card">${MSESS.filter(s => !s.ai).map(s => `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)">
      <div style="font-size:26px;width:34px;text-align:center">${s.ico}</div>
      <div style="flex:1"><b>${esc(s.nm)}</b><div class="stats">≈ ${musEst(musPlanOf(s.id, ph, false, musSSOn(s.id)))} min · ${s.items.length} exercices${musSSOn(s.id) ? ' · supersets' : ''}</div></div>
      <button data-mview="${s.id}">Voir</button><button class="primary" data-mstart="${s.id}">Go</button></div>`).join('')}
    <p class="stats" style="margin-top:10px">Semaine type suggérée : les 3 grosses séances (jambes trail, haut du corps, jambes force) en rotation, ${ph === 'base' ? '1' : ph === 'taper' ? '0 ou 1' : '2'} explosivité de 15–20 min avant une course facile, et gainage, chevilles ou mobilité en finisseur de 10–15 min. Évite les grosses séances de jambes la veille d'une sortie longue ou d'une course.</p>
  </div>
  <h2>Exercices</h2>
  <div class="card"><input id="mxFind" placeholder="Chercher un exercice (ex. mollets, fessiers, élastique)" style="width:100%"><div class="chips" id="mxEq" style="margin-top:6px">${[['', 'Tout'], ['aucun', 'Sans matériel'], ['haltère', 'Haltères'], ['élastique', 'Élastique'], ['banc', 'Banc']].map(([v, l]) => `<button class="chip ${v === '' ? 'on' : ''}" data-eq="${v}">${l}</button>`).join('')}</div><div id="mxList" style="margin-top:8px"></div><button id="mxAll" style="margin-top:8px">Voir les ${Object.keys(MX).length} exercices</button></div>
  <h2>Historique</h2>
  <div class="card">${lg.length ? lg.slice(0, 12).map(x => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span data-mlog="${esc(x.date)}" style="flex:1;cursor:pointer">${(MSESS.find(s => s.id === x.id) || {}).ico || ''} ${esc(x.name)}<br><small class="stats">${new Date(x.date).toLocaleDateString('fr-CA', { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmtTime(x.sec)}${x.vol ? ' · ' + Math.round(x.vol) + ' kg soulevés' : ''}${x.rpe ? ' · effort ' + x.rpe + '/10' : ''}${x.det ? ' · <span style="color:var(--blue)">détails ›</span>' : ''}</small></span><button data-mdel="${esc(x.date)}" aria-label="Retirer" style="background:none;color:var(--mut);min-width:40px">✕</button></div>`).join('') : '<div class="stats">Aucune séance encore. Les charges que tu notes servent à te proposer la prochaine.</div>'}
    ${Object.keys(musLoads()).length ? `<h4 style="margin:14px 0 6px;color:var(--mut);font-size:13px;text-transform:uppercase">Tes charges</h4>${Object.entries(musLoads()).map(([id, L]) => MX[id] ? `<div class="stats" data-mx="${id}" style="cursor:pointer;padding:3px 0">${esc(MX[id].nm)} : ${L.kg} kg × ${(L.reps || []).join(', ')}${(musHist()[id] || []).length > 1 ? ' · <span style="color:var(--blue)">progression ›</span>' : ''}</div>` : '').join('')}` : ''}
  </div>`;
  el.querySelectorAll('[data-mstart]').forEach(b => b.onclick = () => musStart(b.dataset.mstart, null, b.dataset.light === '1'));
  el.querySelectorAll('[data-mview]').forEach(b => b.onclick = () => musView(b.dataset.mview));
  let all = false;
  let eqF = '';
  el.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { eqF = b.dataset.eq; el.querySelectorAll('[data-eq]').forEach(x => x.classList.toggle('on', x === b)); fill(); });
  const fill = () => { const q = ($('mxFind').value || '').toLowerCase(); $('mxAll').classList.toggle('hide', all || !!q || !!eqF); $('mxList').innerHTML = Object.entries(MX).filter(([, e]) => q || eqF ? true : all).filter(([, e]) => !eqF || e.eq.toLowerCase().includes(eqF)).filter(([, e]) => !q || (e.nm + ' ' + e.mus + ' ' + e.eq).toLowerCase().includes(q)).map(([id, e]) => `<div data-mx="${id}" style="padding:8px 0;border-bottom:1px solid var(--line);cursor:pointer"><b>${esc(e.nm)}</b><div class="stats">${esc(e.mus)} · ${esc(e.eq)}</div></div>`).join(''); $('mxList').querySelectorAll('[data-mx]').forEach(d => d.onclick = () => musExSheet(d.dataset.mx)); };
  $('mDB').onchange = e => { store.set('musDB', e.target.value.trim()); const D = musDB(); toast(D.length ? 'Haltères : ' + D.map(x => String(x).replace('.', ',')).join(', ') + ' kg' : 'Charges libres'); };
  el.querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { const l = musLog(), k = l.findIndex(x => x.date === b.dataset.mdel); if (k < 0 || !confirm('Retirer « ' + l[k].name + ' » de l\'historique ?')) return; l.splice(k, 1); store.set('muscu', l); renderMus(); safe(renderProgram); });
  el.querySelectorAll('[data-mlog]').forEach(b => b.onclick = () => { const x = musLog().find(y => y.date === b.dataset.mlog); if (!x || !x.det) return; const g = []; for (const [ex, kg, r, t] of x.det) { let G = g.find(y => y.ex === ex); if (!G) g.push(G = { ex, s: [] }); G.s.push(t ? r + ' s' : (kg ? String(kg).replace('.', ',') + ' kg × ' : '') + r); }
    musSheet(`<h3>${esc(x.name)}</h3><div class="stats">${new Date(x.date).toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long' })} · ${fmtTime(x.sec)}${x.vol ? ' · ' + x.vol + ' kg soulevés' : ''}</div>${g.map(G => `<div style="padding:7px 0;border-bottom:1px solid var(--line)"><b>${esc((MX[G.ex] || {}).nm || G.ex)}</b><div class="stats">${G.s.join(' · ')}</div></div>`).join('')}`); });
  el.querySelectorAll('[data-mwd]').forEach(sel => sel.onchange = () => { const W = store.get('musWeek', {}) || {}; W[sel.dataset.mwd] = sel.value; store.set('musWeek', W); renderMus(); safe(renderProgram); });
  if ($('mwPreset')) $('mwPreset').onclick = () => { if (musWeek() && !confirm('Remplacer ta semaine actuelle par la semaine proposée ?')) return; store.set('musWeek', musWeekPreset()); renderMus(); safe(renderProgram); toast('Semaine proposée : 3 grosses séances, loin de la sortie longue. Ajuste à ton goût.'); };
  if ($('mwClear')) $('mwClear').onclick = () => { store.set('musWeek', null); renderMus(); safe(renderProgram); };
  el.querySelectorAll('.card > [data-mx]').forEach(d => d.onclick = () => musExSheet(d.dataset.mx));
  $('mxFind').oninput = fill; $('mxAll').onclick = () => { all = true; fill(); }; fill();
  if (live) { $('musResume').onclick = () => musStart(live.sid, live); $('musDrop').onclick = () => { store.set('musLive', null); renderMus(); }; }
}
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
// conseils : pas de grosses jambes la veille d'une sortie longue, pas deux jours de jambes de suite, 48 h entre deux séances du même genre
function musWeekWarnings(W) {
  const out = [], wk = todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS ? todayWK.w : null;
  for (let k = 0; k < 7; k++) {
    const id = W[k], nx = W[(k + 1) % 7]; if (!id) continue;
    if (wk) { const tomorrow = k < 6 ? PLAN.session(wk, k + 1) : PLAN.session(Math.min(PLAN.WEEKS, wk + 1), 0); if ((id === 'jtrail' || id === 'jforce') && tomorrow && (tomorrow.type === 'longue' || tomorrow.type === 'course')) out.push(`${JOURS[k]} : grosse séance de jambes la veille de « ${tomorrow.title} ». Mets-la plutôt 2 jours avant, ou fais le haut du corps.`);
      const today = PLAN.session(wk, k); if ((id === 'jtrail' || id === 'jforce') && today && (today.type === 'longue' || today.type === 'course')) out.push(`${JOURS[k]} : jambes le même jour que « ${today.title} ». Garde ce jour-là pour courir.`);
      if ((id === 'jtrail' || id === 'jforce') && today && (today.type === 'interval' || today.type === 'dplus')) out.push(`${JOURS[k]} : jambes le même jour que « ${today.title} ». OK si la course passe en premier (le matin) et la muscu après.`); }
    if (MLEGS.includes(id) && id !== 'plyo' && nx && (nx === 'jtrail' || nx === 'jforce')) out.push(`${JOURS[k]} et ${JOURS[(k + 1) % 7].toLowerCase()} : deux séances de jambes de suite. Laisse au moins un jour entre les deux.`);
  }
  const n = Object.values(W).filter(id => ['jtrail', 'jforce', 'haut', 'haut2'].includes(id)).length;
  if (n > 4) out.push('Plus de 4 grosses séances par semaine en préparant un trail : attention à la récupération.');
  return out;
}
function musWeekHTML() {
  const W = store.get('musWeek', {}) || {}, on = !!musWeek(), opts = [['', '—'], ...MSESS.filter(x => !x.ai).map(x => [x.id, x.ico + ' ' + x.nm]), ['pilates', '🧘 Pilates (ton cours)']];
  const warn = on ? safe2(() => musWeekWarnings(W)) || [] : [];
  return `<h2>Ma semaine de muscu</h2><div class="card">
    <p class="stats" style="margin:0 0 8px">${on ? 'Tes séances apparaissent ces jours-là dans le calendrier du Programme (à la place des séances de muscu prévues).' : 'Choisis tes jours de renforcement. Tant que rien n\'est choisi, l\'app suit les séances de muscu du programme.'}</p>
    ${JOURS.map((j, k) => `<div style="display:flex;align-items:center;gap:8px;margin:5px 0"><span style="width:84px;${k === (new Date().getDay() + 6) % 7 ? 'color:#3ddc84;font-weight:700' : ''}">${j}</span><select data-mwd="${k}" style="flex:1">${opts.map(([v, l]) => `<option value="${v}" ${(W[k] || '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`).join('')}
    ${on ? safe2(() => musWeekVolHTML(W)) : ''}
    ${warn.length ? `<div style="margin-top:8px">${warn.map(x => `<div class="stats" style="color:#e8c547;margin:3px 0">⚠️ ${esc(x)}</div>`).join('')}</div>` : on ? '<div class="stats" style="margin-top:8px;color:#3ddc84">✓ Ta semaine se tient bien avec tes courses.</div>' : ''}
    <div class="row" style="margin-top:8px;gap:8px"><button id="mwPreset">Proposer une semaine</button>${on ? '<button id="mwClear">Suivre le programme</button>' : ''}</div></div>`;
}
// séries prévues par muscle avec ta semaine (séances principales + finisseurs), comparées à la cible pour la masse
function musWeekVolHTML(W) {
  const ph = musPhase(), v = {}; for (const g in MGRP) v[g] = 0;
  for (const id of Object.values(W)) { if (!id) continue; if (id === 'pilates') { v.tronc += 4; continue; } for (const sid of [id, MFIN[id]].filter(Boolean)) for (const p of musPlanOf(sid, ph, false, false)) for (const [g, f] of Object.entries(MXG[p.id] || {})) v[g] += p.sets * f; }
  const main = ['quad', 'fess', 'isch', 'mol', 'pec', 'dos', 'epa', 'bic', 'tri'], low = main.filter(g => v[g] < 10), fmt = x => String(Math.round(x * 2) / 2).replace('.', ',');
  const tip = low.length ? (low.some(g => ['pec', 'dos', 'epa', 'bic', 'tri'].includes(g)) && Object.values(W).filter(x => x === 'haut' || x === 'haut2').length < 2 ? 'Ajoute « Haut du corps B » un autre jour (ou coche « Volume + »).' : 'Coche « Volume + » dans les séances concernées, ou ajoute une séance.') : '';
  return `<div class="stats" style="margin-top:10px">Séries prévues par semaine : ${main.map(g => `<span style="white-space:nowrap;color:${v[g] >= 10 ? '#3ddc84' : v[g] >= 5 ? '#e8c547' : 'var(--mut)'}">${MGRP[g]} ${fmt(v[g])}</span>`).join(' · ')}${low.length ? `<br>Sous 10 séries (cible pour la masse) : ${low.map(g => MGRP[g].toLowerCase()).join(', ')}. ${tip}` : '<br>✓ Tous les grands muscles atteignent 10 séries.'}</div>`;
}
// semaine proposée : 3 grosses séances qui évitent la veille de la sortie longue
function musWeekPreset() {
  const wk = todayWK.w >= 1 && todayWK.w <= PLAN.WEEKS ? todayWK.w : 1, types = [...Array(7)].map((_, k) => (PLAN.session(wk, k) || {}).type);
  const lng = Math.max(0, types.indexOf('longue')), W = {}, gap = (a, b) => Math.min(Math.abs(a - b), 7 - Math.abs(a - b));
  const free = [...Array(7).keys()].filter(k => k !== lng && k !== (lng + 6) % 7), legs = [];
  for (let o = 2; o <= 6 && legs.length < 2; o++) { const k = (lng + o) % 7; if (free.includes(k) && legs.every(j => gap(j, k) >= 2)) legs.push(k); }
  if (legs[0] != null) W[legs[0]] = 'jtrail'; if (legs[1] != null) W[legs[1]] = 'jforce';
  const rest = free.filter(k => !legs.includes(k)).sort((a, b) => Math.min(...legs.map(j => gap(j, b))) - Math.min(...legs.map(j => gap(j, a))) || ((a - lng + 7) % 7) - ((b - lng + 7) % 7));
  if (rest[0] != null) W[rest[0]] = 'haut';
  return W;
}
function musVolumeHTML() {
  const m0 = mondayOf(new Date()); m0.setHours(0, 0, 0, 0);
  const v = musSetsByGroup(+m0), any = Object.values(v).some(x => x > 0), main = ['quad', 'fess', 'isch', 'mol', 'pec', 'dos', 'epa', 'bic', 'tri'];
  if (!any && !musLog().some(x => x.ex)) return '';
  const lo = 10, hi = 20;
  return `<h2>Volume de la semaine (séries par muscle)</h2><div class="card">${main.concat('tronc').map(g => { const n = Math.round(v[g] * 2) / 2, pct = Math.min(100, n / hi * 100), col = n >= lo ? '#3ddc84' : n >= lo / 2 ? '#e8c547' : '#5b6b7a';
      return `<div style="display:flex;align-items:center;gap:8px;margin:5px 0;font-size:14px"><span style="width:84px">${MGRP[g]}</span><div style="flex:1;height:10px;background:#ffffff12;border-radius:6px;position:relative"><i style="position:absolute;left:0;top:0;bottom:0;width:${pct}%;background:${col};border-radius:6px"></i><i style="position:absolute;left:${lo / hi * 100}%;top:-2px;bottom:-2px;width:2px;background:#ffffff55"></i></div><span style="width:34px;text-align:right;font-variant-numeric:tabular-nums">${String(n).replace('.', ',')}</span></div>`; }).join('')}
    <div class="stats" style="font-size:12px;margin-top:6px">Depuis lundi. Pour prendre de la masse : vise environ 10 séries par muscle et par semaine (le trait), jusqu'à 20. Les séries comptées sont celles des séances guidées${musPhase() === 'taper' ? ' · en affûtage, la moitié suffit' : ''}.</div></div>`;
}
function exHTML(id) {
  const e = MX[id];
  return `<div class="stats">${esc(e.mus)} · Matériel : ${esc(e.eq)}</div>
    <ol style="margin:8px 0 0 18px;padding:0">${e.how.map(s => `<li style="margin:3px 0">${esc(s)}</li>`).join('')}</ol>
    ${e.cues && e.cues.length ? `<div style="margin-top:8px">${e.cues.map(c => `<div>✅ ${esc(c)}</div>`).join('')}</div>` : ''}
    ${e.err ? `<div style="margin-top:4px">⚠️ ${esc(e.err)}</div>` : ''}
    ${e.easy || e.hard ? `<div class="stats" style="margin-top:8px">${e.easy ? 'Plus facile : ' + esc(e.easy) : ''}${e.easy && e.hard ? '<br>' : ''}${e.hard ? 'Plus difficile : ' + esc(e.hard) : ''}</div>` : ''}`;
}
function musSheet(html) {
  let sh = $('musSheet'); if (!sh) { sh = document.createElement('div'); sh.id = 'musSheet'; sh.className = 'sheet'; sh.style.zIndex = 50; document.body.appendChild(sh); }
  sh.innerHTML = `<div class="sheetBox">${html}<div class="row" style="margin-top:14px"><button id="musSheetX">Fermer</button></div></div>`; sh.classList.remove('hide');
  $('musSheetX').onclick = () => sh.classList.add('hide'); return sh;
}
function musExHistHTML(id) {
  const H = (musHist()[id] || []).slice(-20); if (!H.length) return '';
  const vs = H.map(x => x.e1), lo = Math.min(...vs) * 0.95, hi = Math.max(...vs, lo + 1);
  const pts = H.map((x, k) => (H.length === 1 ? 150 : k / (H.length - 1) * 300).toFixed(1) + ',' + (54 - (x.e1 - lo) / (hi - lo) * 48).toFixed(1)).join(' ');
  return `<h4 style="margin:14px 0 4px;color:var(--mut);font-size:13px;text-transform:uppercase">Ta progression</h4>
    ${H.length > 1 ? `<svg viewBox="0 0 300 60" style="width:100%;height:60px" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#3ddc84" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="stats" style="font-size:11px">Force estimée (1 répétition max) : ${String(H[0].e1).replace('.', ',')} → <b>${String(H[H.length - 1].e1).replace('.', ',')} kg</b></div>` : ''}
    ${H.slice(-5).reverse().map(x => `<div class="stats">${new Date(x.d).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })} : ${String(x.kg).replace('.', ',')} kg × ${x.reps.join(', ')}</div>`).join('')}`;
}
function musExSheet(id) { musSheet(`<h3>${esc(MX[id].nm)}</h3>${exHTML(id)}${safe2(() => musExHistHTML(id))}`); }
function musView(sid) {
  const s = MSESS.find(x => x.id === sid), ph = musPhase(), ss = musSSOn(sid);
  const sh = musSheet(`<h3>${s.ico} ${esc(s.nm)}</h3><p class="stats">${esc(s.why)}</p><div class="stats">Phase ${MPH[ph].nm} · durée estimée ≈ <b>${musEst(musPlanOf(sid, ph, false, ss))} min</b></div>
    ${['haut', 'haut2', 'jforce', 'jtrail'].includes(sid) && ph !== 'taper' ? `<label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="mvPlus" style="width:auto" ${musPlusOn(sid, ph) ? 'checked' : ''}> Volume + : une série de plus aux exercices de masse (pour grossir, si tu récupères bien)</label>` : ''}
    ${MSS_OK.includes(sid) ? `<label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="mvSS" style="width:auto" ${ss ? 'checked' : ''}> Supersets : enchaîner les exercices deux par deux (≈ ${musEst(musPlanOf(sid, ph, false, false)) - musEst(musPlanOf(sid, ph, false, true))} min de moins)</label>` : ''}
    ${(() => { const pairs = {}, plus = musPlusOn(sid, ph); if (ss) musPlanOf(sid, ph, false, true).forEach(p => { if (p.ss) pairs[p.id] = p.ss.g; }); return s.items.map(it => { const sg0 = pairs[(store.get('musSwap', {}) || {})[it[0]] || it[0]]; return [it, sg0]; }); })().map(([it, sgN]) => { const p = musPresc(it, ph), to = (store.get('musSwap', {}) || {})[it[0]]; if (to && MX[to]) { it = [to, ...it.slice(1)]; p.id = to; } const sg = !p.timed && musSuggest(it[0], p); return `<div data-mx="${it[0]}" style="padding:8px 0;border-bottom:1px solid var(--line);cursor:pointer"><b>${esc(MX[it[0]].nm)}</b>${sgN ? ` <span style="background:#b07cc633;color:#d9b3ea;border-radius:6px;padding:1px 6px;font-size:12px">superset ${sgN}</span>` : ''}<div class="stats">${p.sets + (musPlusOn(sid, ph) && (p.k === 'acc' || p.k === 'force') && !p.timed ? 1 : 0)} × ${p.timed ? p.secs + ' s' : p.reps}${MX[it[0]].side ? ' par côté' : ''}${p.rest ? ' · repos ' + p.rest + ' s' : ''}${sg ? ' · ' + sg.kg + ' kg' : ''}${p.note ? ' · ' + esc(p.note) : ''}</div></div>`; }).join('')}
    <div class="row" style="margin-top:12px"><button class="primary" id="musGo">Commencer cette séance</button></div>`);
  sh.querySelectorAll('[data-mx]').forEach(d => d.onclick = () => musExSheet(d.dataset.mx));
  $('musGo').onclick = () => { sh.classList.add('hide'); musStart(sid); };
  if ($('mvPlus')) $('mvPlus').onchange = e => { const S = store.get('musPlus', {}) || {}; S[sid] = e.target.checked; store.set('musPlus', S); musView(sid); };
  if ($('mvSS')) $('mvSS').onchange = e => { const S = store.get('musSS', {}) || {}; S[sid] = e.target.checked; store.set('musSS', S); musView(sid); };
}

/* ---------- Lecteur guidé ---------- */
let MP = null; // état de la séance en cours
/* ---------- Supersets : deux exercices enchaînés (15 s entre les deux), puis le repos ----------
   Gagne du temps pour faire plus de séries dans 1 h 10 (pratique pour la masse). */
const MSS_OK = ['haut', 'haut2', 'jforce'];
// +1 série aux exercices de masse (pas en affûtage)
const musPlusOn = (sid, ph) => ph !== 'taper' && ['haut', 'haut2', 'jforce', 'jtrail'].includes(sid) && !!(store.get('musPlus', {}) || {})[sid];
const musSSOn = sid => MSS_OK.includes(sid) && !!(store.get('musSS', {}) || {})[sid];
function musSuperset(plan) {
  const out = []; let i = 0, g = 0;
  while (i < plan.length) {
    const A = plan[i], B = plan[i + 1];
    const ok = B && !A.timed && !B.timed && A.k === B.k && (A.k === 'acc' || A.k === 'force') && !MX[A.id].side && !MX[B.id].side;
    if (!ok) { out.push(A); i++; continue; }
    const n = Math.max(A.sets, B.sets); g++;
    for (let r = 0; r < n; r++) {
      if (r < A.sets) out.push({ ...A, sets: 1, rest: 15, ss: { g, r, n, with: B.id, first: true } });
      if (r < B.sets) out.push({ ...B, sets: 1, rest: Math.max(A.rest, B.rest), ss: { g, r, n, with: A.id, first: false } });
    }
    i += 2;
  }
  return out;
}
// durée estimée (min) : environ 40 s par série (×2 si par côté) + repos
function musEst(plan) {
  let t = 0; plan.forEach((p, k) => { const w = (p.timed ? p.secs : p.k.startsWith('plyo') ? 15 : p.k === 'acc' && !musLoads()[p.id] && /Aucun|Élastique|Mur/.test(MX[p.id].eq) ? 30 : 40) * (MX[p.id].side ? 2 : 1) + (MX[p.id].side && p.timed ? 5 : 0); t += p.sets * w + Math.max(0, p.sets - 1) * p.rest + (k < plan.length - 1 ? (p.ss ? p.rest : Math.max(p.rest, 30)) : 0); });
  return Math.round(t / 60);
}
function musPlanOf(sid, ph, light, ss) {
  const s = MSESS.find(x => x.id === sid), SW = store.get('musSwap', {});
  let plan = s.items.map(it => { const p = musPresc(it, ph), to = SW[it[0]]; if (to && MX[to]) p.id = to; return p; });
  if (light) plan.forEach(p => { if (p.sets > 1) p.sets--; });
  else if (musPlusOn(sid, ph)) plan.forEach(p => { if ((p.k === 'acc' || p.k === 'force') && !p.timed) p.sets++; });
  return ss ? musSuperset(plan) : plan;
}
function musStart(sid, resume, light) {
  MBeep.unlock(); safe(() => Voice.unlock());
  const s = MSESS.find(x => x.id === sid), ph = resume ? resume.ph : musPhase();
  const SW = store.get('musSwap', {});
  const plan = s.items.map(it => { const p = musPresc(it, ph), to = SW[it[0]]; if (to && MX[to]) { p.orig = p.id; p.id = to; } return p; }).filter(p => !(ph === 'taper' && p.k.startsWith('plyo') && daysToRace() <= 7));
  const lt = resume ? resume.light : light; if (lt) plan.forEach(p => { if (p.sets > 1) p.sets--; });
  else if (resume ? resume.plus : musPlusOn(sid, ph)) plan.forEach(p => { if ((p.k === 'acc' || p.k === 'force') && !p.timed) p.sets++; });
  const ssOn = resume ? !!resume.ss : musSSOn(sid); if (ssOn) { const x = musSuperset(plan); plan.length = 0; plan.push(...x); }
  if (resume && resume.ids && resume.ids.length === plan.length) plan.forEach((p, k) => { const to = resume.ids[k]; if (MX[to] && to !== p.id) { p.orig = p.orig || p.id; p.id = to; } });
  MP = resume ? { ...resume, plan, s, mode: 'ex', t0: Date.now() - resume.el * 1000 } : { sid, s, ph, plan, light: !!light, ss: ssOn, plus: !light && musPlusOn(sid, ph), i: 0, set: 0, side: 0, done: [], t0: Date.now(), el: 0, kg: {}, mode: 'ex' };
  if (!$('musCss')) { const st = document.createElement('style'); st.id = 'musCss'; st.textContent = `#musOv>*{max-width:1100px;margin-left:auto;margin-right:auto}#musOv button{min-height:48px}#musOv input{min-height:44px}
    @media (min-width:900px) and (orientation:landscape){.mpGrid{display:grid;grid-template-columns:1.1fr 1fr;gap:24px;align-items:start}.mpGrid .mpHow{margin-top:0!important}#musOv #mGo{font-size:22px!important;padding:20px!important}}
    @media (min-width:700px){#musOv{font-size:17px}#musOv #mBig{font-size:120px!important}}`; document.head.appendChild(st); }
  let ov = $('musOv'); if (!ov) { ov = document.createElement('div'); ov.id = 'musOv'; document.body.appendChild(ov); }
  ov.style.cssText = 'position:fixed;inset:0;z-index:40;background:var(--bg,#0e1114);overflow:auto;padding:calc(env(safe-area-inset-top) + 12px) 14px calc(env(safe-area-inset-bottom) + 20px)';
  ov.classList.remove('hide'); safe(() => wake(true));
  clearInterval(MP.tick); MP.tick = setInterval(musTick, 250);
  musRender();
  safe(() => Voice.say(s.nm + '. ' + plan.length + ' exercices. On commence par ' + MX[plan[MP.i].id].nm + '.'));
}
const daysToRace = () => Math.round((new Date('2027-05-23T12:00') - new Date()) / 864e5);
function musSaveLive() { if (!MP) return; const { tick, s, plan, ...rest } = MP; store.set('musLive', { ...rest, ids: MP.plan.map(p => p.id), el: Math.round((Date.now() - MP.t0) / 1000) }); }
function musCur() { return MP.plan[MP.i]; }
function musRender() {
  const ov = $('musOv'), p = musCur(), e = MX[p.id], n = MP.plan.length, sg = !p.timed && musSuggest(p.id, p);
  const kg = MP.kg[p.id] != null ? MP.kg[p.id] : sg ? sg.kg : '';
  const sideTxt = e.side ? (p.timed ? (MP.side ? ' · côté droit' : ' · côté gauche') : ' par côté') : '';
  const nextP = MP.plan[MP.i + 1];
  const top = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <button id="mQuit">✕ Quitter</button><div style="font-variant-numeric:tabular-nums;font-size:18px" id="mClock">0:00</div><div class="stats">Exercice ${MP.i + 1}/${n}</div></div>
    <div style="height:4px;background:#ffffff18;border-radius:3px;margin:10px 0 14px"><div style="height:4px;border-radius:3px;background:#4cc38a;width:${Math.round((MP.i + MP.set / p.sets) / n * 100)}%"></div></div>`;
  let body;
  if (MP.mode === 'rest') {
    const ld = MP.done[MP.done.length - 1];
    body = `<div style="text-align:center;margin-top:20px"><div class="stats">Repos</div><div id="mBig" style="font-size:84px;font-weight:700;font-variant-numeric:tabular-nums">0:00</div>
      <div style="height:6px;background:#ffffff14;border-radius:4px;margin:0 auto 14px;max-width:420px"><div id="mRestBar" style="height:6px;border-radius:4px;background:#4cc38a;width:100%"></div></div>
      ${ld && !ld.timed ? `<div class="stats" style="margin-bottom:12px">Série notée : ${esc(MX[ld.ex].nm)} · ${ld.kg ? String(ld.kg).replace('.', ',') + ' kg × ' : ''}<b id="mLdR" style="color:var(--tx)">${ld.reps}</b> <button id="mLdM" style="min-height:36px;padding:4px 10px">−1</button> <button id="mLdP" style="min-height:36px;padding:4px 10px">+1</button></div>` : ''}
      <div class="row" style="gap:8px;justify-content:center"><button id="mMinus">−15 s</button><button id="mPlus">+15 s</button><button class="primary" id="mSkip">Je suis prêt</button></div>
      <div class="card" style="margin-top:22px;text-align:left"><div class="stats">Ensuite</div><b>${MP.restNext ? esc(MX[MP.restNext.id].nm) : esc(e.nm) + ' · série ' + (MP.set + 1) + '/' + p.sets}</b>
      ${(() => { const q = MP.restNext || p, sg = !q.timed && musSuggest(q.id, q), kgN = MP.kg[q.id] != null ? MP.kg[q.id] : sg ? sg.kg : null; return `<div class="stats">${MP.restNext ? q.sets + ' × ' : ''}${q.timed ? q.secs + ' s' : q.reps + ' répétitions'}${MX[q.id].side ? ' par côté' : ''}${kgN ? ' · ' + String(kgN).replace('.', ',') + ' kg' : ''}</div>`; })()}</div></div>`;
  } else if (MP.mode === 'work') {
    body = `<div style="text-align:center;margin-top:10px"><div style="font-size:22px;font-weight:650">${esc(e.nm)}</div><div class="stats">Série ${MP.set + 1}/${p.sets}${sideTxt}</div>
      <div id="mBig" style="font-size:96px;font-weight:700;font-variant-numeric:tabular-nums;color:#4cc38a">0</div>
      <div class="row" style="justify-content:center;gap:8px"><button id="mStopW">Terminer la série</button></div>
      <div class="card" style="text-align:left;margin-top:16px"><ol style="margin:0 0 8px 18px;padding:0">${e.how.map(s => `<li style="margin:3px 0">${esc(s)}</li>`).join('')}</ol>${e.cues.map(c => `<div>✅ ${esc(c)}</div>`).join('')}</div></div>`;
  } else {
    body = `<div class="mpGrid"><div><div style="font-size:24px;font-weight:700">${esc(e.nm)}</div>
      ${p.ss ? `<div style="display:inline-block;margin-top:4px;background:#b07cc633;color:#d9b3ea;border-radius:8px;padding:2px 8px;font-size:14px">Superset ${p.ss.g} · tour ${p.ss.r + 1}/${p.ss.n} · ${p.ss.first ? 'ensuite' : 'avec'} ${esc(MX[p.ss.with].nm)}</div>` : ''}
      <div style="font-size:18px;margin-top:4px">${p.ss ? 'Tour' : 'Série'} <b>${p.ss ? p.ss.r + 1 : MP.set + 1}/${p.ss ? p.ss.n : p.sets}</b> · ${p.timed ? p.secs + ' s' : p.reps + ' répétitions'}${sideTxt}${p.rest ? ` · repos ${p.rest} s` : ''}</div>
      ${p.note ? `<div class="stats" style="margin-top:2px">${esc(p.note)}</div>` : ''}
      ${!p.timed && (p.k === 'force' || p.k === 'acc') ? `<div class="stats" style="margin-top:2px">🎯 ${{ base: 'Choisis une charge où il te resterait 2 répétitions en réserve à la fin.', force: 'Lourd : arrête-toi à 1 ou 2 répétitions de l\'échec, technique parfaite.', puiss: 'Monte vite, redescends lentement. Pas jusqu\'à l\'échec.', taper: 'Même charge qu\'avant, peu de répétitions : tu dois finir frais.', apres: 'Charge confortable, 2–3 répétitions en réserve.' }[MP.ph] || ''}</div>` : ''}
      ${p.k === 'force' && MP.set === 0 && (+kg || 0) >= 6 ? (() => { const r = v => Math.max(1, Math.round(v * 2) / 2); return `<div class="stats" style="margin-top:6px;background:#ffffff0a;border-radius:8px;padding:6px 8px">🔥 Séries d'approche (non comptées) : ${r(kg * 0.5)} kg × 8, puis ${r(kg * 0.75)} kg × 4${MP.ph === 'force' || MP.ph === 'puiss' ? `, puis ${r(kg * 0.9)} kg × 1` : ''}. Repos court entre les deux.</div>`; })() : ''}
      ${sg ? `<div class="stats" style="margin-top:6px">Dernière fois : ${sg.last.kg} kg × ${sg.last.reps.join(', ')}${sg.up ? ' → tu as tout réussi, essaie ' + sg.kg + ' kg' : sg.down ? ' → c\'était trop lourd pour la fourchette, essaie ' + sg.kg + ' kg' : ''}</div>` : ''}
      ${!p.timed && e.eq !== 'Aucun' && !/Élastique|Mur|Serviette|Marche ou/.test(e.eq) ? `<div style="display:flex;align-items:center;gap:8px;margin-top:12px"><label style="min-width:90px">Charge (kg)</label><button id="kgM">−</button><input id="mKg" inputmode="decimal" value="${kg}" placeholder="ex. 16" style="width:90px;text-align:center;font-size:18px"><button id="kgP">+</button></div><div class="stats">Par haltère. Laisse vide si au poids du corps.</div>` : ''}
      ${!p.timed ? `<div style="display:flex;align-items:center;gap:8px;margin-top:10px"><label style="min-width:90px">Faites</label><button id="rM">−</button><input id="mReps" inputmode="numeric" value="${MP.repsDraft != null ? MP.repsDraft : (parseInt(String(p.reps).split('–').pop()) || '')}" style="width:90px;text-align:center;font-size:18px"><button id="rP">+</button></div>` : ''}
      <div class="row" style="margin-top:14px"><button class="primary" id="mGo" style="font-size:18px;padding:14px">${p.timed ? '▶ Départ (' + p.secs + ' s)' : '✓ Série faite'}</button></div>
      <div class="row" style="margin-top:8px;gap:8px"><button id="mSkipEx">Passer l'exercice</button>${musAlts(p.orig || p.id).length ? '<button id="mSwap">↔ Remplacer</button>' : ''}${MP.i > 0 ? '<button id="mPrev">◀ Précédent</button>' : ''}</div>
      ${nextP ? `<div class="stats" style="margin-top:8px">Exercice suivant : ${esc(MX[nextP.id].nm)}</div>` : ''}</div>
      <div><div class="card mpHow" style="margin-top:14px"><details ${MP.set === 0 || matchMedia('(min-width:900px) and (orientation:landscape)').matches ? 'open' : ''}><summary style="cursor:pointer;font-weight:650">Comment faire</summary>${exHTML(p.id)}</details></div></div></div>`;
  }
  ov.innerHTML = top + body;
  $('mQuit').onclick = musQuit;
  if (MP.mode === 'rest') { $('mMinus').onclick = () => { MP.until -= 15000; }; $('mPlus').onclick = () => { MP.until += 15000; MP.restTot += 15000; }; $('mSkip').onclick = () => musEndRest();
    if ($('mLdM')) { const ld = MP.done[MP.done.length - 1], up = d => { ld.reps = Math.max(0, ld.reps + d); $('mLdR').textContent = ld.reps; musSaveLive(); }; $('mLdM').onclick = () => up(-1); $('mLdP').onclick = () => up(1); } }
  else if (MP.mode === 'work') $('mStopW').onclick = () => musWorkDone();
  else {
    const kgIn = $('mKg'); if (kgIn) { kgIn.oninput = () => { MP.kg[p.id] = kgIn.value === '' ? null : +kgIn.value.replace(',', '.'); }; $('kgM').onclick = () => { kgIn.value = musKgStep(+kgIn.value.replace(',', '.') || 0, -1); kgIn.oninput(); }; $('kgP').onclick = () => { kgIn.value = musKgStep(+kgIn.value.replace(',', '.') || 0, 1); kgIn.oninput(); }; }
    const rIn = $('mReps'); if (rIn) { rIn.oninput = () => { MP.repsDraft = rIn.value; }; $('rM').onclick = () => { rIn.value = Math.max(0, (+rIn.value || 0) - 1); rIn.oninput(); }; $('rP').onclick = () => { rIn.value = (+rIn.value || 0) + 1; rIn.oninput(); }; }
    $('mGo').onclick = () => { MBeep.unlock(); if (kgIn && kgIn.value !== '') MP.kg[p.id] = +kgIn.value.replace(',', '.') || 0; if (p.timed) musWorkStart(); else musSetDone(rIn ? +rIn.value || 0 : 0); }; // la charge proposée compte même si tu n'y touches pas
    $('mSkipEx').onclick = () => musNextEx();
    if ($('mSwap')) $('mSwap').onclick = () => musSwapSheet(p);
    if ($('mPrev')) $('mPrev').onclick = () => { MP.i--; MP.set = 0; MP.side = 0; MP.repsDraft = null; MP.mode = 'ex'; musRender(); };
  }
  musTick();
}
function musTick() {
  if (!MP || !$('musOv')) return; const now = Date.now();
  const c = $('mClock'); if (c) c.textContent = fmtTime((now - MP.t0) / 1000);
  if (MP.mode === 'rest') {
    const left = Math.ceil((MP.until - now) / 1000); const b = $('mBig'); if (b) b.textContent = fmtTime(Math.max(0, left));
    const rb = $('mRestBar'); if (rb && MP.restTot) rb.style.width = Math.max(0, Math.min(100, (MP.until - now) / MP.restTot * 100)).toFixed(1) + '%';
    if (left <= 3 && left > 0 && MP.beeped !== left) { MP.beeped = left; MBeep.b(660); }
    if (left === 10 && MP.said10 !== MP.until) { MP.said10 = MP.until; safe(() => Voice.say('10 secondes')); }
    if (left <= 0) { MBeep.b(990, 0.25); musEndRest(); }
  } else if (MP.mode === 'work') {
    const left = Math.ceil((MP.until - now) / 1000), b = $('mBig');
    if (MP.pre) { if (b) { b.textContent = Math.max(1, Math.ceil((MP.preUntil - now) / 1000)); b.style.color = '#e8c547'; } const pl = Math.ceil((MP.preUntil - now) / 1000); if (pl !== MP.beeped && pl > 0) { MP.beeped = pl; MBeep.b(660); } if (now >= MP.preUntil) { MP.pre = false; MP.until = now + musCur().secs * 1000; MBeep.b(990, 0.25); safe(() => Voice.say('Go')); } return; }
    if (b) { b.textContent = Math.max(0, left); b.style.color = '#4cc38a'; }
    if (left <= 3 && left > 0 && MP.beeped !== 'w' + left) { MP.beeped = 'w' + left; MBeep.b(660); }
    if (left === Math.floor(musCur().secs / 2) && musCur().secs >= 30 && MP.saidHalf !== MP.until) { MP.saidHalf = MP.until; safe(() => Voice.say('À la moitié')); }
    if (left <= 0) { MBeep.b(990, 0.3); musWorkDone(); }
  }
}
function musSwapSheet(p) {
  const o = p.orig || p.id, alts = musAlts(o), sh = musSheet(`<h3>Remplacer « ${esc(MX[p.id].nm)} »</h3><p class="stats">Pas le bon matériel, une douleur, ou envie de changer ? Même muscles, même nombre de séries.</p>
    ${p.orig ? `<div data-sw="${o}" style="padding:10px 0;border-bottom:1px solid var(--line);cursor:pointer"><b>↩ ${esc(MX[o].nm)}</b> <span class="stats">(l'original)</span></div>` : ''}
    ${alts.filter(k => k !== p.id).map(k => `<div data-sw="${k}" style="padding:10px 0;border-bottom:1px solid var(--line);cursor:pointer"><b>${esc(MX[k].nm)}</b><div class="stats">${esc(MX[k].mus)} · ${esc(MX[k].eq)}</div></div>`).join('')}
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="swKeep" style="width:auto" checked> Garder ce choix pour les prochaines séances</label>`);
  sh.querySelectorAll('[data-sw]').forEach(d => d.onclick = () => {
    const to = d.dataset.sw; p.id = to; if (to === o) delete p.orig; else p.orig = o;
    const SW = store.get('musSwap', {}); if ($('swKeep').checked) { if (to === o) delete SW[o]; else SW[o] = to; store.set('musSwap', SW); }
    sh.classList.add('hide'); MP.repsDraft = null; musRender(); musSaveLive(); toast('Exercice remplacé : ' + MX[to].nm);
  });
}
function musWorkStart() { MP.mode = 'work'; MP.pre = true; MP.preUntil = Date.now() + 3000; MP.beeped = null; musRender(); }
function musWorkDone() {
  const p = musCur(), e = MX[p.id];
  if (e.side && MP.side === 0) { MP.side = 1; safe(() => Voice.say('Change de côté')); MP.mode = 'work'; MP.pre = true; MP.preUntil = Date.now() + 5000; musRender(); return; }
  MP.side = 0; musLogSet(p, 0, Math.round(p.secs)); musAfterSet();
}
function musSetDone(reps) { const p = musCur(); musLogSet(p, MP.kg[p.id] || 0, reps); MP.repsDraft = null; musAfterSet(); }
function musLogSet(p, kg, reps) { MP.done.push({ ex: p.id, kg: kg || 0, reps, timed: p.timed }); }
function musAfterSet() {
  const p = musCur(); MP.set++;
  if (MP.set >= p.sets) {
    const nx = MP.plan[MP.i + 1];
    if (!nx) return musFinish();
    MP.i++; MP.set = 0; MP.side = 0;
    musRest(p.ss ? p.rest : Math.max(p.rest, 30), nx); // transition vers l'exercice suivant (15 s dans un superset)
  } else musRest(p.rest, null);
  musSaveLive();
}
function musRest(sec, nextP) {
  if (!sec) { MP.mode = 'ex'; musRender(); return; }
  MP.mode = 'rest'; MP.until = Date.now() + sec * 1000; MP.restTot = sec * 1000; MP.restNext = nextP; MP.beeped = null; musRender();
  safe(() => Voice.say(nextP ? 'Repos. Ensuite : ' + MX[nextP.id].nm : 'Repos ' + sec + ' secondes'));
}
function musEndRest() { if (!MP || MP.mode !== 'rest') return; MP.mode = 'ex'; MP.restNext = null; musRender(); const p = musCur(); safe(() => Voice.say(MX[p.id].nm + ', série ' + (MP.set + 1))); }
function musNextEx() { if (MP.i + 1 >= MP.plan.length) return musFinish(); MP.i++; MP.set = 0; MP.side = 0; MP.repsDraft = null; MP.mode = 'ex'; musRender(); musSaveLive(); }
function musClose() { clearInterval(MP && MP.tick); MP = null; const ov = $('musOv'); if (ov) ov.remove(); safe(() => wake(false)); renderMus(); safe(renderProgram); }
function musQuit() {
  if (MP.done.length && confirm('Enregistrer ce que tu as déjà fait dans l\'historique ?')) return musFinish(true);
  if (!MP.done.length || confirm('Quitter sans enregistrer ?')) { store.set('musLive', null); musClose(); }
}
function musFinish(partial) {
  clearInterval(MP.tick);
  const sec = Math.round((Date.now() - MP.t0) / 1000), vol = MP.done.reduce((a, d) => a + (d.timed ? 0 : (d.kg || 0) * (d.reps || 0) * (MX[d.ex].side ? 2 : 1)), 0);
  // charges : dernier résultat par exercice (seulement si une charge a été notée)
  const L = musLoads(), byEx = {};
  for (const d of MP.done) if (!d.timed && d.kg > 0) (byEx[d.ex] = byEx[d.ex] || []).push(d);
  const prs = [];
  for (const [id, ds] of Object.entries(byEx)) {
    const kg = Math.max(...ds.map(d => d.kg)), reps = ds.filter(d => d.kg === kg).map(d => d.reps);
    const e1 = Math.max(...ds.map(d => d.kg * (1 + d.reps / 30))), best = (store.get('muscuBest', {})[id] || 0);
    if (best && e1 > best + 0.1) prs.push(MX[id].nm);
    const B = store.get('muscuBest', {}); B[id] = Math.max(best, +e1.toFixed(1)); store.set('muscuBest', B);
    L[id] = { kg, reps, date: new Date().toISOString() };
  }
  store.set('muscuLoads', L);
  const exCount = {}; for (const d of MP.done) exCount[d.ex] = (exCount[d.ex] || 0) + 1;
  safe(() => { const H = musHist(), now = new Date().toISOString(); for (const [id, ds] of Object.entries(byEx)) { const kg = Math.max(...ds.map(d => d.kg)); (H[id] = H[id] || []).push({ d: now, kg, reps: ds.filter(d => d.kg === kg).map(d => d.reps), e1: +Math.max(...ds.map(d => d.kg * (1 + d.reps / 30))).toFixed(1) }); H[id] = H[id].slice(-60); } store.set('muscuHist', H); });
  const entry = { date: new Date().toISOString(), id: MP.sid, name: MP.s.nm + (partial ? ' (partielle)' : ''), sec, vol: Math.round(vol), sets: MP.done.length, ph: MP.ph, ex: exCount, det: MP.done.map(d => [d.ex, d.kg || 0, d.reps, d.timed ? 1 : 0]) };
  const lg = musLog(); lg.unshift(entry); store.set('muscu', lg.slice(0, 300)); store.set('musLive', null);
  const ov = $('musOv');
  ov.innerHTML = `<div style="max-width:520px;margin:30px auto;text-align:center"><div style="font-size:54px">${MP.s.ico}</div><h2>Bravo !</h2>
    <div style="font-size:18px">${esc(MP.s.nm)}</div>
    <div class="card" style="margin-top:14px"><div>Durée : <b>${fmtTime(sec)}</b></div><div>Séries : <b>${MP.done.length}</b></div>${vol ? `<div>Charge totale soulevée : <b>${Math.round(vol)} kg</b></div>` : ''}
    ${prs.length ? `<div style="margin-top:8px">🏆 Nouveau record de force : ${prs.map(esc).join(', ')}</div>` : ''}
    ${(() => { const v = {}; for (const [ex, n] of Object.entries(exCount)) for (const [g, f] of Object.entries(MXG[ex] || {})) v[g] = (v[g] || 0) + n * f; const m0 = mondayOf(new Date()); m0.setHours(0, 0, 0, 0); const wk = musSetsByGroup(+m0); const L = Object.entries(v).filter(([g, n]) => n >= 1 && g !== 'tronc').sort((a, b) => b[1] - a[1]); return L.length ? `<div class="stats" style="margin-top:8px">Séries aujourd'hui (et cette semaine) : ${L.map(([g, n]) => `${MGRP[g]} ${String(Math.round(n * 2) / 2).replace('.', ',')} (${String(Math.round(wk[g] * 2) / 2).replace('.', ',')}/10)`).join(' · ')}</div>` : ''; })()}</div>
    <div class="card"><div class="stats">Effort ressenti (1 = très facile, 10 = maximum)</div><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:8px">${[...Array(10)].map((_, k) => `<button data-rpe="${k + 1}" style="min-width:40px">${k + 1}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:10px"><button class="primary" id="mEnd">Terminer</button></div></div>`;
  ov.querySelectorAll('[data-rpe]').forEach(b => b.onclick = () => { const l = musLog(); if (l[0] && l[0].date === entry.date) { l[0].rpe = +b.dataset.rpe; store.set('muscu', l); } ov.querySelectorAll('[data-rpe]').forEach(x => x.classList.toggle('primary', x === b)); });
  $('mEnd').onclick = musClose;
  safe(() => Voice.say('Séance terminée. Bravo !')); toast('+40 XP pour ta séance de renforcement', 4000);
  safe(afterActivity);
}

/* ---------- Dans le calendrier du programme ---------- */
// séances de renforcement associées à un jour du plan : [id, rôle] ; rôle 'main' | 'fin' (finisseur facultatif) | 'opt' (facultatif) | 'pre' (avant la course)
// ta semaine de muscu choisie (Muscu › Ma semaine) : jour (0 = lundi) → séance ; vide = on suit le programme
const musWeek = () => { const W = store.get('musWeek', null); return W && Object.values(W).some(Boolean) ? W : null; };
const MFIN = { jtrail: 'cheville', jforce: 'core', haut: 'core', haut2: 'core' };
const MLEGS = ['jtrail', 'jforce', 'plyo'];
function musForDay(s, w, date) {
  const key = date.toISOString().slice(0, 10), ph = musPhase(new Date(key + 'T12:00')), t = (s.title || '') + ' ' + (s.detail || ''), dl = /légère|allégée/i.test(t) || (PLAN.weekInfo && (PLAN.weekInfo(w) || {}).deload);
  const out = [], MW = musWeek();
  if (MW) {
    const id = MW[(date.getUTCDay() + 6) % 7];
    if (id === 'pilates') out.push(['pilates', 'main']);
    else if (id && MSESS.some(x => x.id === id)) { out.push([id, 'main']); if (MFIN[id] && ph !== 'taper') out.push([MFIN[id], 'fin']); }
    else if ((s.type === 'interval' || s.type === 'dplus') && !dl && (ph === 'force' || ph === 'puiss')) out.push(['plyo', 'pre']);
    return { list: out, light: !!dl || ph === 'taper', key };
  }
  if (s.type === 'muscu') {
    if (/très légère|Mobilité|activation/i.test(t)) out.push(['mobi', 'main'], ['cheville', 'fin']);
    else if (/Muscu B|Haut du corps/i.test(t)) out.push(['haut', 'main'], ['core', 'fin']);
    else if (/Muscu A|Bas du corps/i.test(t)) out.push(['jtrail', 'main'], ['cheville', 'fin']);
    else out.push(['jforce', 'main'], ['core', 'fin']);
  } else if (s.type === 'velo' && !dl && ph !== 'taper' && ph !== 'apres' && w >= 4) out.push(['jforce', 'opt']);
  else if ((s.type === 'interval' || s.type === 'dplus') && !dl && (ph === 'force' || ph === 'puiss')) out.push(['plyo', 'pre']);
  else if (s.type === 'repos' && /mobilité/i.test(t)) out.push(['mobi', 'opt']);
  return { list: out, light: !!dl, key };
}
function musLogPilates(key) {
  if (isDemo()) return toast('Mode démo : rien n\'est enregistré.');
  const lg = musLog(); if (lg.some(x => x.id === 'pilates' && dayKey(x.date) === key)) return;
  lg.unshift({ date: new Date(key + 'T12:00').toISOString(), id: 'pilates', name: 'Pilates', sec: 3600, sets: 0, ex: { planche: 2, deadbug: 2 } }); store.set('muscu', lg.slice(0, 300));
  toast('Pilates noté ✓'); safe(afterActivity); safe(renderProgram); safe(renderMus);
}
function musDayHTML(s, w, date) {
  const { list, light, key } = musForDay(s, w, date);
  if (!list.length) return musWeek() && s.type === 'muscu' ? '<div class="stats" style="margin-top:6px">💪 Selon ta semaine de muscu (onglet Muscu), pas de renforcement ce jour-là.</div>' : '';
  const lg = musLog(), lbl = { main: '', fin: 'finisseur facultatif', opt: 'facultatif', pre: 'avant la course, facultatif' };
  return `<div class="musday" style="margin-top:6px;display:flex;flex-direction:column;gap:6px">${list.map(([id, role]) => {
    if (id === 'pilates') { const okP = lg.some(x => x.id === 'pilates' && dayKey(x.date) === key); return `<div style="display:flex;align-items:center;gap:8px;background:#ffffff08;border-radius:10px;padding:8px 10px"><span style="font-size:20px">🧘</span><span style="flex:1"><b>Pilates</b><br><small class="stats">ton cours de la semaine</small></span>${okP ? '<span class="tag done">Fait ✓</span>' : `<button data-pila="${key}">Fait</button>`}</div>`; }
    const S = MSESS.find(x => x.id === id), ok = lg.some(x => x.id === id && dayKey(x.date) === key);
    return `<div style="display:flex;align-items:center;gap:8px;background:#ffffff08;border-radius:10px;padding:8px 10px">
      <span style="font-size:20px">${S.ico}</span><span style="flex:1"><b>${esc(S.nm)}</b>${light && role === 'main' ? ' (version légère)' : ''}<br><small class="stats">≈ ${safe2(() => musEst(musPlanOf(id, musPhase(new Date(key + 'T12:00')), light && role === 'main', musSSOn(id)))) || S.min} min${lbl[role] ? ' · ' + lbl[role] : ''}</small></span>
      ${ok ? '<span class="tag done">Fait ✓</span>' : `<button class="${role === 'main' ? 'primary' : ''}" data-mgo="${id}" data-light="${light && role === 'main' ? 1 : 0}">Commencer</button>`}</div>`; }).join('')}</div>`;
}


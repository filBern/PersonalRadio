/* PeakRun · Points d'extension
   Les modules (vélo, plans Claude, expérience coureur, carte de saison, saisons) ajoutent leur comportement
   aux fonctions de base avec extend, sans les réécrire. Chaque ajout est nommé et listé dans EXTENSIONS
   (dans la console : console.table(EXTENSIONS)). Les ajouts s'enchaînent dans l'ordre de chargement des fichiers :
   le dernier chargé est appelé en premier et décide d'appeler la suite (la fonction d'origine, avec les ajouts précédents).
   extend(nom, pourquoi, function (suite, ...arguments) { … suite() … })
     suite() rappelle la suite avec les mêmes arguments ; suite(a, b) avec d'autres. */
const EXTENSIONS = [];
function extend(name, why, fn) {
  const base = window[name];
  if (typeof base !== 'function') throw new Error('extend : fonction inconnue « ' + name + ' »');
  window[name] = function (...args) { const self = this; return fn.call(self, (...a) => base.apply(self, a.length ? a : args), ...args); };
  EXTENSIONS.push({ fonction: name, ajout: why });
}

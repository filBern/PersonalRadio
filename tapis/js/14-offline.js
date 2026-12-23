/* PeakRun · Mode hors ligne */
// mode hors ligne (si le navigateur le permet)
let OFFLINE_OK = null;
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { OFFLINE_OK = true; try { offlineLine(); } catch (e) {} }).catch(() => { OFFLINE_OK = false; try { offlineLine(); } catch (e) {} });
else OFFLINE_OK = false;
function offlineLine() { const el = document.getElementById('offlineSt'); if (el) el.innerHTML = OFFLINE_OK ? '✓ Prête : l\'app s\'ouvre même sans internet (la musique et Strava, eux, en ont besoin).' : OFFLINE_OK === false ? 'Ce navigateur ne garde pas de copie hors ligne : l\'app a besoin d\'internet pour s\'ouvrir.' : 'Vérification…'; }

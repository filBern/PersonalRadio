# Vérification de PeakRun

`verifier.py <dossier>` ouvre l'app dans Chromium et vérifie : chargement sans erreur ni fichier manquant, démo,
course 3D (iPad et iPhone), séance, vélo, carte de saison. Il sort en erreur si une vérification échoue.

Le workflow `.github/workflows/peakrun.yml` le lance à chaque changement de `tapis-beta/`.
La copie dans `tapis/` (version régulière) ne se fait que si tout passe, sur demande :
« Run workflow » avec la case « publier », ou un commit contenant `[publier]`.

En local : `pip install playwright && python -m playwright install chromium && python .github/peakrun/verifier.py tapis-beta`

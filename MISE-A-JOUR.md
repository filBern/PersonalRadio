# Mise à jour de Personal Radio

Instructions pour Claude, qui garnit le site **chaque jour** (tôt le matin). Le site lit seulement `data.json` ; tout le reste est statique.

**Langue : le site est en anglais.** Tout le texte de `data.json` (`motDuDj`, `pourquoi`, `nom`, `humeur`, `dire`) s'écrit en anglais, sur un ton chaleureux mais professionnel, qui s'adresse à l'auditeur (« you »). Les titres d'albums et de chansons restent dans leur langue d'origine.

## Rythme quotidien

Le passage roule tous les matins. Pour que chaque jour apporte du neuf sans tout jeter :
- **Nouveautés** : ajouter les sorties des derniers jours qui ne sont pas déjà là ; garder celles des 7 derniers jours (plus vieilles → retirer). Le vendredi (jour des sorties), faire la grosse cueillette.
- **Suggestions** : remplacer environ 3 suggestions par jour (les plus anciennes ou celles qui ressemblent à des 👎) ; jamais une suggestion vue dans les 28 derniers jours (`historique`).
- **Playlists** : la section « A tape for every mood » a été retirée du site à la demande de l'auditeur : ne plus créer ni renouveler de playlists d'humeur (laisser `playlists` tel quel).
- **Votes, catégories et My mix** : traiter tous les jours.
- `historique` : une entrée par jour, garder 28 jours.
- Si rien de neuf n'est trouvé pour une section, la laisser telle quelle plutôt que de forcer.

## Vérification des vidéos : PAS de WebFetch sur YouTube

Les passages planifiés n'ont pas le droit d'ouvrir youtube.com sans l'accord de l'auditeur, alors **ne fais aucun WebFetch vers YouTube** (ni oEmbed, ni page). À la place :
- Trouve les ID **uniquement avec WebSearch** : ne garde qu'un ID qui apparaît tel quel dans une URL d'un résultat de recherche (youtube.com/watch?v=…, youtu.be/…, music.youtube.com/playlist?list=OLAK5uy_…), dont le titre du résultat correspond bien à l'artiste et à l'album ou la piste. Jamais d'ID deviné ou reconstitué.
- Après ton push, l'action GitHub « Vérifier les vidéos YouTube » (`outils/verifier_youtube.py`) teste chaque ID avec l'oEmbed et retire tout seul les ID morts et les albums qui ne jouent plus. Tu n'as rien à faire de plus.
- Les ID déjà vérifiés sont listés dans `outils/yt-verifies.json` (`v:<id>` vidéo, `l:<id>` liste ; `true` = bon, `false` = mort) : réutilise les bons, n'utilise jamais un `false`.
- Le passage ne doit jamais être vide pour cause de vérification : publie ce que tu as trouvé par la recherche.

## Étapes

1. Lire `gouts.md` (goûts de l'auditeur) et le `data.json` actuel.
   - **Votes** : lire tous les fichiers du dossier `votes/` (envoyés par l'auditeur depuis le site). Chaque ligne est `+1 | Artiste | Titre` (suivi parfois de `| yt:<ID>` et/ou `| liste:<ID>` : les garder dans `gouts.md` pour « My mix »), `-1 | Artiste | Titre` ou `0 | Artiste | Titre` (vote annulé : retirer ce titre des 👍/👎). Traiter les fichiers dans l'ordre de leur nom (horodatage) : le plus récent l'emporte. Ajouter les +1 à la section « Votes 👍 » de `gouts.md` et les -1 à « N'a pas aimé », sans doublons (un vote plus récent remplace un ancien pour le même titre). Puis supprimer les fichiers de `votes/` traités (`git rm`).
   - Se servir des votes pour ajuster la sélection : plus de ce qui ressemble aux 👍, éviter ce qui ressemble aux 👎. Dans `pourquoi`, mentionner un 👍 récent quand c'est pertinent (ex. « Puisque t'as aimé X… »).
   - S'appuyer aussi sur la section « Repères tirés de sa roue « Prochain 33 tours » » de `gouts.md`.
2. **Nouveautés** (`nouveautes`, 6 à 10 albums) : chercher sur le web les albums et EP sortis dans les 7 derniers jours (ou annoncés pour ce vendredi) qui collent aux goûts. Sources utiles : Pitchfork, Stereogum, Paste, Exclaim!, Ici Musique, Le Devoir, Bandcamp Daily, pages « new releases this week ». Préférer des sorties réellement parues ; mettre la date `sortie` (AAAA-MM-JJ).
3. **Suggestions** (`suggestions`, 6 à 10) : albums plus anciens proches des goûts. Ne pas répéter les suggestions des 4 dernières semaines (voir `historique`) ni les artistes de la section « N'a pas aimé ».
3b. **Réserve** (`reserve`, 15 à 25 albums) : d'autres suggestions plus anciennes, même format que `suggestions` (avec `pourquoi` et `yt` vérifié), pour le bouton « 🔄 New picks » du site. Renouveler au moins la moitié chaque semaine ; ne pas répéter les albums de `suggestions`, de la roue « Prochain 33 tours », ni les artistes de « N'a pas aimé ».
4. **Playlists** : étape retirée (la section n'est plus affichée sur le site).
5. **IDs YouTube — albums COMPLETS obligatoires** : l'auditeur veut écouter chaque album au complet directement dans le site. Pour chaque album (nouveautés, suggestions, réserve), dans cet ordre :
   a. Playlist d'album officielle (`ytListe`, ID `OLAK5uy_…`). Recherches utiles : `music.youtube.com playlist OLAK5uy <artiste> <album>`, `music.youtube.com/watch?list=OLAK5uy <album>`.
   b. Sinon, une vidéo « Full Album » sur une chaîne officielle (artiste, label, VEVO, « - Topic ») : `yt` + `"albumComplet": true`.
   c. Sinon, la liste des pistes : `"pistes": [{"titre": "...", "yt": "..."}]` dans l'ordre de l'album, avec les vidéos auto-générées « Provided to YouTube by … » (chaîne « <artiste> - Topic ») ou les vidéos officielles. Il faut au moins 80 % des pistes. Le site les fait jouer à la suite comme un album.
   d. Si aucune de ces trois options n'est possible, **ne pas mettre l'album** : en choisir un autre. (Exception : une nouveauté qui n'est sortie qu'en simple peut rester avec son `yt`, mais c'est à éviter.)
   Garder aussi un `yt` de piste phare pour l'image de pochette. Pour chaque piste de playlist d'humeur, un ID de vidéo.
   - Une playlist `OLAK5uy_` vérifiée par oEmbed n'a pas de `author_name` : vérifier le titre (« Album - <titre> ») et l'artiste via la vidéo de sa `thumbnail_url`.
   - Chercher avec WebSearch (ex. `youtube.com <artiste> <titre> official`).
   - (Ne plus vérifier soi-même : voir « Vérification des vidéos » plus haut.) Ancienne méthode, à NE PLUS utiliser : WebFetch sur `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<ID>&format=json` (playlist : `...playlist?list=<ID>`). Garder l'ID seulement si le titre et l'auteur correspondent. Sinon, laisser `yt` absent : le site affichera un lien de recherche YouTube Music.
   - Ne jamais inventer un ID.
5b. **Catégories** : chaque album (nouveautés, suggestions, réserve) et chaque piste de playlist reçoit un champ `"categorie"` choisi dans la liste `categories` de `data.json` : `Groove & Disco`, `Indie & Dreamy`, `Folk & Fireside`, `Classic Rock`, `Made in Québec`, `Caribbean & Martinique`, `Jazz & Soul`, `Holidays & Cartoons`. Garder cette liste telle quelle (on peut en ajouter une seulement si beaucoup de 👍 ne rentrent nulle part).
5a1. **Classic rock** : l'auditeur aime le classic rock (années 60-80). Chaque jour, au moins 1 suggestion ou album de réserve classic rock, et le mix `Classic Rock` se remplit comme les autres (point 5c), en commençant par lui tant qu'il est court.
5a2. **Musique martiniquaise** : chaque semaine, au moins 2 suggestions ou albums de réserve d'artistes martiniquais ou antillais (voir `gouts.md` : Marginal, Teddy Bear, shatta, dancehall, zouk, biguine). Le mix `Caribbean & Martinique` se remplit comme les autres (point 5c). Mêmes règles d'ID que le reste : jamais inventer un ID.
5c. **My mix** (`mesMix`) : une entrée par catégorie de `categories` : `"mesMix": [{"nom": "<catégorie>", "pistes": [{"artiste","titre","yt" ou "ytListe","categorie","aime": true | "hypothese": true}]}]`. Chaque mix doit contenir **au moins 59 pistes** :
   - d'abord TOUS les 👍 de l'auditeur de cette catégorie (section « Votes 👍 » de `gouts.md`, avec l'ID `yt:`/`liste:` reçu avec chaque vote), marqués `"aime": true` ;
   - puis des **hypothèses** marquées `"hypothese": true` : de vraies chansons qu'il est très probable qu'il aime, choisies à partir de ses 👍, des artistes et repères de `gouts.md` et du style de la catégorie (mêmes artistes, artistes voisins, classiques du genre). Une chanson par vidéo (pas d'album complet), ID trouvé seulement dans les URL de WebSearch, jamais deviné.
   - À chaque passage, ajouter jusqu'à 25 nouvelles hypothèses par mix qui a moins de 59 pistes (commencer par les mix les plus courts), puis, une fois à 59, en renouveler 3 à 5 par mix pour garder de la variété. Garder les hypothèses existantes.
   - Une hypothèse qui reçoit un 👍 devient `"aime": true` ; une hypothèse ou une piste qui reçoit un 👎 ou un vote `0` est retirée et ne revient jamais (noter l'artiste et le titre dans « Notes » de `gouts.md` pour s'en souvenir).
   - Aucun doublon, ni dans un mix ni d'un mix à l'autre.
6. **motDuDj** : la note du jour (en anglais), une ou deux phrases sobres et professionnelles sur ce qui est nouveau. Le site n'a plus de mascotte : ne jamais parler de « critter », de bestiole ni de cabane.
7. Mettre `maj` à la date du jour. Ajouter les titres suggérés à `historique` (garder 4 semaines).
8. Faire un `git pull --rebase` juste avant de pousser (l'auditeur peut avoir envoyé des votes entre-temps). Valider le JSON (`python3 -m json.tool data.json`), puis commit (« Cabane : garniture du AAAA-MM-JJ ») et push sur `main`.

## Format de `data.json`

```json
{
  "maj": "2026-12-11",
  "motDuDj": "phrase courte",
  "nouveautes": [
    {"artiste": "…", "titre": "…", "sortie": "2026-12-11", "pourquoi": "1-2 phrases", "yt": "ID piste phare", "ytListe": "OLAK5uy_… (option a)", "albumComplet": true, "pistes": [{"titre": "…", "yt": "…"}]}
  ],
  "suggestions": [ {"artiste": "…", "titre": "…", "pourquoi": "…", "yt": "…"} ],
  "reserve": [ {"artiste": "…", "titre": "…", "pourquoi": "…", "yt": "…"} ],
  "playlists": [
    {"nom": "…", "humeur": "une phrase", "couleur": "#ffb86b", "dire": "courte phrase sobre affichée au lancement (ex. « Nom : description »)", "pistes": [ {"artiste": "…", "titre": "…", "yt": "…"} ]}
  ],
  "historique": [ {"semaine": "2026-12-11", "titres": ["Artiste — Album"]} ]
}
```

Couleurs de playlist (étiquette de cassette, palette rétro années 70) : choisir parmi `#e8a33d #d9622b #9aa84a #7fa8a0 #c97b63 #e7c25b #f2d9a6` (fond clair, texte foncé).

Ne pas modifier `index.html` sauf demande explicite de l'auditeur.

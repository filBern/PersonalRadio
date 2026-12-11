#!/usr/bin/env python3
"""Vérifie chaque ID YouTube de data.json avec l'oEmbed public de YouTube.
Lancé par GitHub Actions après chaque mise à jour de data.json : les ID morts
ou inventés sont retirés, et un album qui ne peut plus jouer est enlevé."""
import json, time, urllib.parse, urllib.request, urllib.error, pathlib

RACINE = pathlib.Path(__file__).resolve().parent.parent
DATA = RACINE / "data.json"
CACHE = RACINE / "outils" / "yt-verifies.json"

cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}

def ok(kind, ident):
    if not ident:
        return False
    cle = f"{kind}:{ident}"
    if cle in cache:
        return cache[cle]
    page = ("https://www.youtube.com/watch?v=" if kind == "v" else "https://www.youtube.com/playlist?list=") + ident
    url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(page, safe="")
    bon = None
    for essai in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=15) as r:
                bon = bool(json.load(r).get("title"))
            break
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404):
                bon = False
                break
            time.sleep(2 + essai * 3)
        except Exception:
            time.sleep(2 + essai * 3)
    if bon is None:          # réseau incertain : on garde l'ID, on réessaiera la prochaine fois
        return True
    cache[cle] = bon
    time.sleep(0.2)
    return bon

d = json.loads(DATA.read_text())
retires = []

def nettoyer_piste(t):
    if t.get("yt") and not ok("v", t["yt"]):
        retires.append(f"vidéo {t['yt']} ({t.get('artiste','')} – {t.get('titre','')})")
        t.pop("yt")
    if t.get("ytListe") and not ok("l", t["ytListe"]):
        retires.append(f"liste {t['ytListe']} ({t.get('artiste','')} – {t.get('titre','')})")
        t.pop("ytListe")

def jouable(it):
    return bool(it.get("ytListe") or (it.get("yt") and it.get("albumComplet"))
                or len([p for p in it.get("pistes", []) if p.get("yt")]) >= 3 or it.get("yt"))

for section in ("nouveautes", "suggestions", "reserve"):
    garde = []
    for it in d.get(section, []):
        nettoyer_piste(it)
        if it.get("pistes"):
            for p in it["pistes"]:
                nettoyer_piste(p)
            it["pistes"] = [p for p in it["pistes"] if p.get("yt")]
            if not it["pistes"]:
                it.pop("pistes")
        if not (it.get("yt") or it.get("ytListe") or (it.get("pistes") and len(it["pistes"]) >= 3)):
            it.pop("albumComplet", None)
        if it.get("albumComplet") and not it.get("yt"):
            it.pop("albumComplet")
        if jouable(it):
            garde.append(it)
        else:
            retires.append(f"album retiré : {it.get('artiste','')} – {it.get('titre','')}")
    d[section] = garde

for groupe in ("playlists", "mesMix"):
    for p in d.get(groupe, []):
        for t in p.get("pistes", []):
            nettoyer_piste(t)
        p["pistes"] = [t for t in p.get("pistes", []) if t.get("yt") or t.get("ytListe")]

DATA.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
CACHE.write_text(json.dumps(cache, indent=0, sort_keys=True) + "\n")
print(f"{len(cache)} ID en cache, {len(retires)} retiré(s)")
for r in retires:
    print(" -", r)

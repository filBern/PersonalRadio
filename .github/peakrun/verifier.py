"""PeakRun : vérification automatique avant publication.
Usage : python verifier.py <dossier> (ex. tapis-beta). Sert le dépôt en local et lance l'app dans Chromium.
Sort avec le code 1 si une vérification échoue."""
import sys, os, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

DOSSIER = sys.argv[1] if len(sys.argv) > 1 else 'tapis-beta'
RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = 8799
URL = f'http://localhost:{PORT}/{DOSSIER}/'
ECHECS, NOTES = [], []
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
INIT = ("localStorage.clear(); localStorage.setItem('tapis.g.welcomed','true'); localStorage.setItem('tapis.athLater','9000000000000');"
        "localStorage.setItem('tapis.g.arenaTip','true'); localStorage.setItem('tapis.settings', JSON.stringify({warmMin:0}))")

def serveur():
    class Muet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Muet, directory=RACINE)
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(('localhost', PORT), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()

def verif(nom, ok, detail=''):
    (NOTES if ok else ECHECS).append(f"{'✅' if ok else '❌'} {nom}{' : ' + str(detail) if detail and not ok else ''}")

def page(b, w=1180, h=820):
    pg = b.new_page(viewport={'width': w, 'height': h}); pg.erreurs = []
    pg.on('pageerror', lambda e: pg.erreurs.append('JS : ' + str(e)[:200]))
    pg.on('response', lambda r: pg.erreurs.append('introuvable : ' + r.url) if r.status >= 400 and r.url.startswith(f'http://localhost:{PORT}') else None)
    pg.goto(URL); pg.evaluate(INIT); pg.reload(); pg.wait_for_timeout(1500)
    pg.evaluate("document.querySelectorAll('.sheet').forEach(s => s.classList.add('hide'))")
    return pg

def etape(nom, f):
    try: f()
    except Exception as e: verif(nom, False, str(e).split('\n')[0][:200])

def chargement(b):
    pg = page(b)
    verif('Chargement sans erreur ni fichier manquant', not pg.erreurs, pg.erreurs[:5])
    n = pg.evaluate("typeof EXTENSIONS !== 'undefined' ? EXTENSIONS.length : -1")
    verif('Modules et ajouts chargés', n >= 20, f'{n} ajouts')
    pg.close()

def demo_et_course(b):
    for w, h in [(1180, 820), (430, 932)]:
        pg = page(b, w, h)
        for t in ['car', 'prog', 'race', 'gear', 'hist', 'set']:
            pg.evaluate(f"goTab('{t}')"); pg.wait_for_timeout(250)
        pg.evaluate("goTab('car')"); pg.click('#btnDemo'); pg.wait_for_timeout(1500)
        verif(f'Démo connectée ({w} px)', pg.evaluate('isDemo() && ctl.ready'))
        pg.evaluate("goTab('race')"); pg.wait_for_timeout(300); pg.click('#btnFree'); pg.wait_for_timeout(9000)
        st = pg.evaluate("[race.state, !!(arena.world && arena.world.P)]")
        verif(f'Course 3D lancée ({w} px)', st[0] in ('warm', 'count', 'start', 'run') and st[1], st)
        pg.evaluate("race.state='run'; race.en=5; raceHUD()")
        verif(f'Attaque possible à énergie basse ({w} px)', not pg.evaluate("$('aAtk').disabled"))
        pg.evaluate('raceQuit()'); pg.wait_for_timeout(800)
        verif(f'Aucune erreur onglets, démo, course ({w} px)', not pg.erreurs, pg.erreurs[:5])
        pg.close()

def seance(b):
    pg = page(b)
    pg.click('#btnDemo') if pg.is_visible('#btnDemo') else pg.evaluate('connect(true)'); pg.wait_for_timeout(1500)
    ok = pg.evaluate("(() => { const nt = nextTapisSession(), w = (nt && nt.s) || trailBuild(TRAIL[0].id); if (!w || !w.segs.length) return 'aucune séance'; startWorkout(w); return true })()")
    pg.wait_for_timeout(4000)
    verif('Séance du programme démarre et avance', ok is True and pg.evaluate('run.total > 0'), ok)
    pg.evaluate('run.total = 1800; endWorkout(true)'); pg.wait_for_timeout(1200)
    verif('Séance terminée sans erreur', not pg.erreurs, pg.erreurs[:5])
    pg.close()

def velo(b):
    pg = page(b)
    pg.evaluate("document.getElementById('connectCard').classList.remove('hide')"); pg.click('#btnBikeDemo'); pg.wait_for_timeout(1500)
    verif('Vélo démo connecté', pg.evaluate('ctl.bike && ctl.ready'))
    pg.evaluate("goTab('bike')"); pg.wait_for_timeout(400); pg.click("[data-bk='bk-sweet']"); pg.wait_for_timeout(5000)
    verif('Séance vélo : watts et cadence', pg.evaluate('run.total > 0 && ctl.watts > 0 && ctl.cad > 0'))
    pg.evaluate('run.total = 3000; endWorkout(true)'); pg.wait_for_timeout(1200)
    pg.evaluate("document.querySelectorAll('.sheet').forEach(s => s.classList.add('hide')); goTab('race')"); pg.wait_for_timeout(300)
    pg.click('#btnFree'); pg.wait_for_timeout(10000)
    verif('Course vélo sur parcours vélo', pg.evaluate("['warm','count','start','run'].includes(race.state) && !!race.course.bike"))
    pg.evaluate('raceQuit()'); pg.wait_for_timeout(500)
    verif('Vélo sans erreur', not pg.erreurs, pg.erreurs[:5])
    pg.close()

def carte(b):
    pg = page(b, 1180, 900); pg.evaluate("goTab('car')"); pg.wait_for_timeout(500)
    J = lambda: pg.evaluate("(M => ({act: M.act, pos: M.pos, form: M.form}))(crGet().cur.map)")
    types = pg.evaluate("[...new Set(crMap(crGet()).cols.flat().map(n => n.t))]")
    verif('Carte : seulement test, entraînements, muscu, épreuves et stages', set(types) <= {'start', 'test', 'run', 'mus', 'race', 'elite', 'camp', 'boss', 'final'}, types)
    pg.evaluate("(() => { const C = crGet(), M = C.cur.map; M.pos = M.cols[1][0].id; M.path.push(M.pos); crSave(C) })()")
    pos0 = J()['pos']
    rid = pg.evaluate("cmNext(crGet().cur.map).find(n => n.t === 'run').id")
    pg.evaluate(f"crMapPick(crGet(), '{rid}'); renderHome()")
    pg.evaluate("(() => { const h = store.get('history', []); h.unshift({date: new Date().toISOString(), name: 'Vélo', sec: 2000, bike: 1}); store.set('history', h) })(); renderHome()")
    verif("Carte : le vélo ne valide pas une case de course", J()['pos'] == pos0, J())
    pg.evaluate("(() => { const h = store.get('history', []); h.unshift({date: new Date(Date.now() + 10).toISOString(), name: 'Côtes', sec: 3000, km: 6}); store.set('history', h) })()")
    pg.wait_for_timeout(50); pg.evaluate('renderHome()')
    verif('Carte : une course valide la case', J()['pos'] == rid, J())
    pg.evaluate("(() => { const C = crGet(), M = C.cur.map, L = M.cols.length; M.pos = M.cols[L - 2][0].id; M.sel = {id: M.cols[L - 1][0].id, since: new Date().toISOString()}; crSave(C) })()")
    pg.evaluate("""(() => { const C = crGet(), M = C.cur.map, n = M.cols[M.cols.length - 1][0], f = crField(C);
      race.o = {career: {s: C.season, i: n.ev, obj: {k: 'top', x: 10}, fat: false, node: n.id, boss: true}, wx: null};
      return careerFinish([{id: 'me', rank: 1}, ...f.map((c, k) => ({id: c.id, rank: k + 2}))], {rank: 1}, 3000) })()""")
    verif("Carte : la course d'étape ouvre l'acte suivant", J()['act'] == 1, J())
    pg.evaluate("goTab('prog')"); pg.wait_for_timeout(300)
    verif('Programme : la carte remplace le calendrier', pg.evaluate("!!document.querySelector('#progMap .cmWrap svg') && document.getElementById('days').classList.contains('hide')"))
    mus = pg.evaluate("crMap(crGet()).cols.flat().filter(n => n.t === 'mus').length")
    verif('Programme : cases de muscu sur la carte', mus >= 2, mus)
    mid = pg.evaluate("(() => { const C = crGet(), M = C.cur.map, n = M.cols.flat().find(n => n.t === 'mus' && cmCol(n.id) > cmCol(M.pos)); M.pos = M.cols[cmCol(n.id) - 1][0].id; M.cols[cmCol(n.id) - 1][0].l = [n.id]; crSave(C); crMapPick(C, n.id); return n.id })()")
    pg.evaluate("(() => { const l = store.get('muscu', []); l.unshift({date: new Date(Date.now() + 5).toISOString(), id: 'jtrail', name: 'Jambes', sec: 3000, sets: 12}); store.set('muscu', l) })()")
    pg.wait_for_timeout(30); pg.evaluate('renderProgram()')
    verif('Programme : une séance de muscu franchit sa case', J()['pos'] == mid, J())
    verif("Carte : l'étape commence par un test de 12 min", pg.evaluate("crGet().cur.map.cols[1].map(n => n.t).join() === 'test'"))
    sm = pg.evaluate("JSON.stringify(cmStatMul())")
    verif('Stats de coureur et effet sur l\'énergie', '"flat"' in sm and '"lv"' in sm, sm)
    verif('Bilan Claude : la carte est transmise', pg.evaluate("!!aiContext({start: '2026-12-21', n: 4}).carteDeSaison && aiSysText().includes('carteDeSaison')"))
    verif('Carte sans erreur', not pg.erreurs, pg.erreurs[:5])
    pg.close()

def projecteur(b):
    ctx = b.new_context(viewport={'width': 1180, 'height': 820}); err = []
    scr = ctx.new_page(); scr.on('pageerror', lambda e: err.append('écran : ' + str(e)[:150]))
    scr.goto(f'http://localhost:{PORT}/{DOSSIER}/?ecran&sig=bc'); scr.wait_for_timeout(2000)
    code = scr.inner_text('.cwCode').replace(' ', '')
    verif('Projecteur : la page écran affiche un code', len(code) == 6, code)
    ip = ctx.new_page(); ip.on('pageerror', lambda e: err.append('iPad : ' + str(e)[:150]))
    ip.goto(f'http://localhost:{PORT}/{DOSSIER}/?sig=bc'); ip.evaluate(INIT); ip.reload(); ip.wait_for_timeout(1500)
    ip.evaluate("document.querySelectorAll('.sheet').forEach(s => s.classList.add('hide')); connect(true); castConnect('" + code + "')"); ip.wait_for_timeout(6000)
    verif("Projecteur : l'iPad se connecte et la vidéo arrive", ip.evaluate("CAST.st") == 'on' and scr.evaluate("document.getElementById('castVid').videoWidth > 0"), [ip.evaluate("CAST.st"), scr.evaluate("document.getElementById('castVid').videoWidth")])
    ip.evaluate('castStop()'); ip.wait_for_timeout(2500)
    verif("Projecteur : l'arrêt ramène l'écran au code", not scr.evaluate("document.getElementById('castWait').classList.contains('hide')"))
    verif('Projecteur sans erreur', not err, err[:4]); ctx.close()

serveur()
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for nom, f in [('Chargement', chargement), ('Démo et course', demo_et_course), ('Séance', seance), ('Vélo', velo), ('Carte de saison', carte), ('Projecteur', projecteur)]:
        etape(nom, lambda: f(b))
    b.close()
print('\n'.join(NOTES + ECHECS))
if ECHECS:
    print(f'\n{len(ECHECS)} vérification(s) échouée(s) : publication bloquée.'); sys.exit(1)
print('\nTout est bon.')

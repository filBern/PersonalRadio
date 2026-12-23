/* PeakRun · Saisons organiques : épreuves fixes, fiches, carte adaptée */
/* ================= Saisons organiques =================
   Épreuves fixes par division (on se compare d'une saison à l'autre), fiche de chaque épreuve, fantôme de la saison
   passée, bilan saison contre saison, et carte qui s'adapte : points faibles mesurés en course, blocage, domination. */
const crEvKey = ev => ev.key || (ev.rk + (ev.cut ? '@' + ev.cut : '') + ':' + ev.fmt);
// analyse d'une course : vitesse en montée par rapport au plat, et tenue en fin de course
function crAnalyse(track, course) {
  if (!track || track.length < 24 || !course) return null;
  const up = [], flat = [], all = [];
  for (let j = 0; j < track.length - 1; j++) { const d0 = track[j], v = (track[j + 1] - d0) / 5 * 3.6; if (!(v > 0.5) || v > 30) continue; const g = Race.gradeAt(course, Math.min(d0, course.D - 1)); all.push(v); if (g >= 3) up.push(v); else if (Math.abs(g) < 1.5) flat.push(v); }
  const avg = L => L.reduce((a, b) => a + b, 0) / Math.max(1, L.length), n = all.length;
  return { up: up.length >= 6 && flat.length >= 6 ? +(avg(up) / avg(flat)).toFixed(3) : null, fade: n >= 20 ? +(avg(all.slice(Math.floor(n * 0.75))) / avg(all.slice(Math.floor(n * 0.1), Math.floor(n * 0.5)))).toFixed(3) : null };
}
function crAdapt(C) {
  const H = Object.values(store.get('evHist', {}) || {}).flat().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6);
  const ups = H.map(x => x.up).filter(x => x != null), fades = H.map(x => x.fade).filter(x => x != null), mean = L => L.reduce((a, b) => a + b, 0) / L.length;
  const weak = [], why = [];
  if (ups.length >= 2 && mean(ups) < 0.74) { weak.push('cotes'); why.push('tu ralentis beaucoup en montée'); }
  if (fades.length >= 2 && mean(fades) < 0.95) { weak.push('seuil'); why.push('tu faiblis en fin de course'); }
  if (!weak.length && ups.length >= 2 && fades.length >= 2) { weak.push('fract'); why.push('ta base est solide : place à la vitesse'); }
  const hall = C.hall || []; let stuck = 0; for (let k = hall.length - 1; k >= 0 && hall[k].div === C.div && !hall[k].up; k--) stuck++;
  const last = hall[hall.length - 1], strong = !!(last && last.div === C.div && (last.rank <= 2 || last.wins >= 3));
  const txt = weak.includes('cotes') ? 'En montée, raccourcis ta foulée et garde la même cadence : ne cherche pas à garder ta vitesse du plat.' : weak.includes('seuil') ? 'Pars un cran plus lentement : les 10 premières minutes trop vite coûtent cher à la fin.' : weak.includes('fract') ? 'Tu tiens bien la distance : un fractionné par semaine te fera passer un palier.' : null;
  return { weak, why: why.join(', '), stuck: stuck >= 2 && !strong ? stuck : 0, strong, txt };
}
(function () {
  // fin d'une course de carrière : fiche de l'épreuve, fantôme pour la saison prochaine, analyse
  extend('careerFinish', "fiche de l'épreuve, fantôme de la saison, analyse montée et fin de course", function (cf0, rows, me, myTime) {
    const k = race.o && race.o.career, html = cf0();
    safe(() => {
      if (!k || isDemo() || !(myTime > 0)) return;
      const C = crGet(), ev = C.cur.evs.find(e => e.i === k.i); if (!ev) return;
      const key = crEvKey(ev), H = store.get('evHist', {}) || {}, a = crAnalyse(race.track, race.course) || {};
      const prev = (H[key] || []).filter(x => x.t > 0), best = prev.length ? Math.min(...prev.map(x => x.t)) : null;
      (H[key] = H[key] || []).push({ s: C.season, div: C.cur.div, t: Math.round(myTime), rank: me && me.rank, of: rows.length, date: new Date().toISOString(), wx: race.o.wx ? (race.o.wx.sky + '/' + race.o.wx.tod) : null, up: a.up, fade: a.fade });
      H[key] = H[key].slice(-30); store.set('evHist', H);
      const G = store.get('evGhost', {}) || {}; G[key] = { s: C.season, time: Math.round(myTime), track: (race.track || []).slice(0, 4000) }; store.set('evGhost', G);
      if (best && myTime < best - 1) setTimeout(() => safe(() => gamePop('📈', 'Record sur cette épreuve', '−' + fmtTime(Math.round(best - myTime)) + ' sur ton meilleur temps')), 1400);
    });
    return html;
  });
  // bilan saison contre saison, avant de tourner la page
  extend('crEndSeason', 'bilan saison contre saison', function (es0, C) {
    safe(() => {
      const H = store.get('evHist', {}) || {}, s = C.season, rows = [];
      for (const ev of C.cur.evs) { const L = H[crEvKey(ev)] || [], now = L.filter(x => x.s === s && x.t > 0), bef = L.filter(x => x.s < s && x.t > 0);
        if (!now.length) continue; const t = Math.min(...now.map(x => x.t)), b = bef.length ? Math.min(...bef.map(x => x.t)) : null; rows.push({ nm: ev.nm, t, b }); }
      C.lastCmp = { s, rows };
    });
    return es0();
  });
  extend('showCeremony', 'tes épreuves dans la cérémonie', function (sc0) {
    const r = sc0();
    safe(() => { crTab = 'map'; const C = crGet(), L = C.lastCmp, box = $('cereBox'); if (!L || !box || !L.rows.length) return; const go = box.querySelector('#cereGo'); if (!go) return;
      go.closest('.row').insertAdjacentHTML('beforebegin', `<div class="gcard"><div class="glabel">📈 Tes épreuves cette saison</div>${L.rows.map(x => `<div style="display:flex;gap:8px"><span style="flex:1">${esc(x.nm)}</span><b>${fmtTime(x.t)}</b>${x.b ? `<span style="min-width:64px;text-align:right;color:${x.t < x.b ? '#3ddc84' : '#ff8080'}">${x.t < x.b ? '−' : '+'}${fmtTime(Math.abs(x.t - x.b))}</span>` : '<span class="stats" style="min-width:64px;text-align:right">1re fois</span>'}</div>`).join('')}</div>`); });
    return r;
  });
})();
// fiche des épreuves de la division
function crEvsHTML(C) {
  const H = store.get('evHist', {}) || {}, L = C.lastCmp && C.lastCmp.s === C.season - 1 ? C.lastCmp : null;
  const spark = T => { if (T.length < 2) return ''; const mx = Math.max(...T), mn = Math.min(...T), W = 90, Hh = 22; return `<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" style="vertical-align:middle"><polyline fill="none" stroke="#ff8a3d" stroke-width="2" points="${T.map((t, j) => (j / (T.length - 1) * (W - 4) + 2).toFixed(1) + ',' + (mx === mn ? Hh / 2 : 2 + (t - mn) / (mx - mn) * (Hh - 4)).toFixed(1)).join(' ')}"/></svg>`; };
  const rows = C.cur.evs.slice().sort((a, b) => a.i - b.i).map(ev => {
    const E = (H[crEvKey(ev)] || []).filter(x => x.t > 0), best = E.length ? Math.min(...E.map(x => x.t)) : null, last = E[E.length - 1], cs = C.cur.res[ev.i];
    const crs = safe2(() => crCourse(ev));
    return `<details class="card" style="margin-top:8px;padding:10px 12px"><summary style="display:flex;gap:10px;align-items:center;cursor:pointer;list-style:none">
      <span style="flex:1"><b>${esc(ev.nm)}</b><br><span class="stats">${fmt1(toDisp(ev.km))} ${uD()}${crs ? ' · ' + Math.round(crs.dplus) + ' m D+' : ''} · ${E.length ? E.length + ' fois' : 'jamais courue'}${cs && cs.me ? ' · ✓ cette saison' : cs ? ' · courue sans toi' : ''}</span></span>
      ${spark(E.map(x => x.t))}<span style="min-width:70px;text-align:right">${best ? '<b>' + fmtTime(best) + '</b><br><span class="stats">record</span>' : '<span class="stats">—</span>'}</span></summary>
      ${E.length ? `<div style="margin-top:8px">${E.slice().reverse().map(x => `<div class="stats" style="display:flex;gap:8px;color:var(--tx)"><span style="min-width:80px">Saison ${x.s}</span><span style="flex:1">${new Date(x.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })}${x.rank ? ' · ' + ord(x.rank) + (x.of ? ' sur ' + x.of : '') : ''}</span><b>${fmtTime(x.t)}</b>${x.t === best ? ' ⭐' : ''}</div>`).join('')}
        ${last && E.length > 1 ? `<div class="stats" style="margin-top:6px">Depuis ta première fois : ${E[0].t > last.t ? '−' + fmtTime(E[0].t - last.t) + ' 💪' : '+' + fmtTime(last.t - E[0].t)}</div>` : ''}
        <div class="stats" style="margin-top:4px">👻 À ta prochaine course ici, ton fantôme est ta dernière fois.</div></div>` : '<div class="stats" style="margin-top:8px">Cours-la une première fois pour lancer sa fiche.</div>'}</details>`;
  }).join('');
  const cmp = L && L.rows.length ? `<div class="card" style="margin-top:8px"><b>📈 Bilan de la saison ${L.s}</b>${L.rows.map(x => `<div class="stats" style="display:flex;gap:8px;color:var(--tx)"><span style="flex:1">${esc(x.nm)}</span><b>${fmtTime(x.t)}</b>${x.b ? `<span style="color:${x.t < x.b ? '#3ddc84' : '#ff8080'}">${x.t < x.b ? '−' : '+'}${fmtTime(Math.abs(x.t - x.b))}</span>` : '<span>1re fois</span>'}</div>`).join('')}</div>` : '';
  return `<div class="stats" style="margin-top:6px">Les épreuves de la division ${CDIV[C.cur.div].nm} reviennent à chaque saison, mêmes parcours et même distance : seule leur place sur la carte change.</div>${cmp}${rows}`;
}
// saison en cours : on passe aux épreuves fixes si tu n'en as encore couru aucune
safe(() => {
  if (isDemo()) return; const C = crGet(); if (!C || !C.cur || C.cur.evV) return;
  if (Object.values(C.cur.res || {}).some(r => r && r.me)) { C.cur.evV = 1; crSave(C); return; }
  const keep = { offers: C.cur.offers, sp: C.cur.sp, spDone: C.cur.spDone, start: C.cur.start };
  crStartSeason(C); Object.assign(C.cur, keep); crSave(C); safe(renderAll);
});

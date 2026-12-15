// Monde 3D de course (three.js) : sentier, relief, forêt, coureurs, caméra derrière le joueur.
import * as THREE from './three.module.min.js';

const STEP = 4; // m entre deux points du tracé
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296; }
function hash(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

function textSprite(text, { size = 46, color = '#fff', bg = 'rgba(15,18,20,.72)', w = 512, h = 96, scale = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.font = `600 ${size}px -apple-system, Segoe UI, Roboto, sans-serif`;
  const tw = Math.min(w - 8, g.measureText(text).width + 36);
  g.fillStyle = bg; const x = (w - tw) / 2; g.beginPath(); g.roundRect ? g.roundRect(x, 8, tw, h - 16, 26) : g.rect(x, 8, tw, h - 16); g.fill();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set(2.4 * scale * w / 512, 2.4 * scale * h / 512, 1);
  return sp;
}

function makeRunner(color, { ghost = false, gear = null } = {}) {
  const g = new THREE.Group();
  const mat = c => ghost ? new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.33, depthWrite: false }) : new THREE.MeshLambertMaterial({ color: c });
  const shirt = mat(color), skin = mat(0xe0b89a), shorts = mat(gear && gear.shorts || 0x24282e), shoe = mat(gear && gear.shoes || 0xf2f2f2);
  if (gear && !ghost) { // équipement débloqué par le joueur
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    if (gear.hat === 'tuque') { add(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(gear.hatColor || 0xc0392b), 0, 1.74, 0); add(new THREE.SphereGeometry(0.06, 8, 6), mat(0xffffff), 0, 1.92, 0); }
    if (gear.hat === 'casquette') { add(new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(gear.hatColor || 0x222222), 0, 1.75, 0); add(new THREE.BoxGeometry(0.2, 0.02, 0.14), mat(gear.hatColor || 0x222222), 0, 1.76, 0.15); }
    if (gear.hat === 'couronne') { const gm = mat(gear.hatColor || 0xe8c547); add(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 14, 1, true), gm, 0, 1.79, 0); for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2; add(new THREE.ConeGeometry(0.03, 0.09, 6), gm, Math.sin(an) * 0.145, 1.865, Math.cos(an) * 0.145); } }
    if (gear.hat === 'bandeau') add(new THREE.CylinderGeometry(0.155, 0.155, 0.05, 12), mat(gear.hatColor || 0xffffff), 0, 1.74, 0);
    if (gear.vest) { add(new THREE.BoxGeometry(0.44, 0.4, 0.27), mat(gear.vest), 0, 1.3, 0); add(new THREE.BoxGeometry(0.12, 0.16, 0.06), mat(0x3a7bd5), -0.1, 1.28, 0.15); add(new THREE.BoxGeometry(0.12, 0.16, 0.06), mat(0x3a7bd5), 0.1, 1.28, 0.15); }
    if (gear.lamp) { add(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12), mat(0x111111), 0, 1.7, 0); const l = add(new THREE.BoxGeometry(0.07, 0.05, 0.04), new THREE.MeshBasicMaterial({ color: 0xfff7c2 }), 0, 1.71, 0.16); l.userData.lamp = true; }
  }
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const torso = box(0.42, 0.62, 0.24, shirt); torso.position.y = 1.22; g.add(torso);
  const hips = box(0.4, 0.22, 0.24, shorts); hips.position.y = 0.86; g.add(hips);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skin); head.position.y = 1.7; g.add(head);
  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(side * 0.11, 0.84, 0);
    const thigh = box(0.15, 0.44, 0.16, side < 0 ? shorts : shorts); thigh.position.y = -0.2; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    const shin = box(0.12, 0.42, 0.13, skin); shin.position.y = -0.21; knee.add(shin);
    const foot = box(0.13, 0.08, 0.26, shoe); foot.position.set(0, -0.44, 0.06); knee.add(foot);
    g.add(hip); legs.push({ hip, knee });
    const sh = new THREE.Group(); sh.position.set(side * 0.27, 1.48, 0);
    const arm = box(0.1, 0.5, 0.11, skin); arm.position.y = -0.24; sh.add(arm); g.add(sh); arms.push(sh);
  }
  g.userData = { legs, arms, phase: Math.random() * 6.28 };
  return g;
}

export class World3D {
  constructor(container, opts = {}) {
    this.el = container;
    const now = opts.date || new Date(), month = now.getMonth(), hour = now.getHours();
    // météo et heure : wx = { sky: clear|cloudy|rain|fog|snow, tod: dawn|day|sunset|night } ; sans wx, l'heure réelle décide (comme avant)
    const wx = this.wx = opts.wx || null;
    this.winter = opts.winter != null ? opts.winter : (wx && wx.sky === 'snow') || (month <= 2 || month === 11);
    const tod = wx ? wx.tod : ((hour >= 17 || hour < 7) ? 'sunset' : 'day');
    this.dusk = tod === 'sunset' || tod === 'night' || tod === 'dawn'; this.night = tod === 'night';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    const skyDay = this.winter ? 0xc9d8e6 : 0x9cc7e8, SKY = { dawn: 0xe3b69a, day: skyDay, sunset: 0x2c3a58, night: 0x0a1020 };
    let sky = new THREE.Color(SKY[tod] || skyDay);
    const grey = new THREE.Color(this.night ? 0x10141a : 0x8d969e);
    if (wx && (wx.sky === 'cloudy' || wx.sky === 'rain' || wx.sky === 'snow')) sky.lerp(grey, wx.sky === 'cloudy' ? 0.45 : 0.6);
    if (wx && wx.sky === 'fog') sky.lerp(new THREE.Color(this.night ? 0x1a1f26 : 0xc4c9cc), 0.75);
    this.scene.background = sky;
    const far = wx && wx.sky === 'fog' ? 75 : this.night ? 120 : this.dusk ? 170 : (wx && wx.sky === 'rain') ? 170 : 240;
    this.scene.fog = new THREE.Fog(sky, wx && wx.sky === 'fog' ? 6 : 25, far);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 500);
    const dim = wx && ['cloudy', 'rain', 'snow', 'fog'].includes(wx.sky) ? 0.75 : 1;
    const HI = { dawn: [0xf0c8b0, 1.2], day: [0xffffff, 1.6], sunset: [0x8090b8, 0.9], night: [0x5a6a90, 0.55] }[tod] || [0xffffff, 1.6];
    const hemi = new THREE.HemisphereLight(HI[0], this.winter ? 0x9aa6b2 : 0x4a6a3a, HI[1] * dim); // la nuit, on garde assez de lumière pour lire le sentier
    this.scene.add(hemi);
    const SI = { dawn: [0xffb98a, 1.0], day: [0xfff4e0, 1.6], sunset: [0xffc59a, 0.6], night: [0x9fb0ff, 0.15] }[tod] || [0xfff4e0, 1.6];
    const sun = new THREE.DirectionalLight(SI[0], SI[1] * dim); sun.position.set(-40, tod === 'dawn' ? 25 : 80, 30); this.scene.add(sun);
    // la nuit : frontale du joueur (projecteur qui suit la caméra)
    if (this.night) {
      this.lamp = new THREE.SpotLight(0xfff3d6, 40, 45, 0.6, 0.5, 1.2); this.lamp.target = new THREE.Object3D();
      this.scene.add(this.lamp); this.scene.add(this.lamp.target);
    }
    // précipitations : neige (flocons) ou pluie (traits) autour de la caméra, coupées si l'appareil peine
    const precip = wx ? wx.sky : (this.winter && opts.snow !== false ? 'snow' : null);
    if (precip === 'snow' || precip === 'rain') {
      const rain = precip === 'rain', N = rain ? 700 : 600, pos = new Float32Array(N * 3 * (rain ? 2 : 1));
      for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 40, y = Math.random() * 18, z = (Math.random() - 0.5) * 40;
        if (rain) { pos.set([x, y, z, x + 0.05, y + 0.55, z], i * 6); } else pos.set([x, y, z], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.snow = rain ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc8d6e5, transparent: true, opacity: 0.55, depthWrite: false }))
        : new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
      this.rain = rain; this.scene.add(this.snow);
    }
    this.runners = new Map();
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camInit = false;
    this.resize = () => { const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
    this.ro = new ResizeObserver(this.resize); this.ro.observe(container); this.resize();
    this.focus = null; this.last = performance.now(); this.running = true;
    const loop = () => { if (!this.running) return; this.frame(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  /* ---------- Tracé ---------- */
  setCourse(course) {
    this.course = course;
    if (course.loop) return this.setLoop(course);
    const n = Math.ceil(course.D / STEP) + 1, r = rng(hash(course.key || course.name || 'x'));
    const P = this.P = { x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), n };
    const f1 = 0.002 + r() * 0.002, f2 = 0.006 + r() * 0.004, p1 = r() * 6.28, p2 = r() * 6.28, amp = 0.010 + r() * 0.006;
    let x = 0, z = 0, head = 0, sec = 0; const S = course.sections;
    for (let i = 0; i < n; i++) {
      const d = i * STEP;
      while (sec < S.length - 1 && S[sec + 1].d0 <= d) sec++;
      const s = S[sec]; const y = s.y0 + (Math.min(d, course.D) - s.d0) * s.g / 100;
      P.x[i] = x; P.y[i] = y; P.z[i] = z; P.h[i] = head;
      head += (Math.sin(d * f1 + p1) * 0.7 + Math.sin(d * f2 + p2) * 0.5) * amp * STEP * 0.25;
      x += Math.sin(head) * STEP; z += Math.cos(head) * STEP;
    }
    this.buildWorld(r);
  }
  at(d) { // position et direction sur le tracé
    if (this.P.loop) { // circuit : la distance fait le tour de la boucle
      const P = this.P, s = ((d % this.Lp) + this.Lp) % this.Lp, f = s / this.lstep, i = Math.floor(f) % P.n, j = (i + 1) % P.n, t = f - Math.floor(f);
      const dh = Math.atan2(Math.sin(P.h[j] - P.h[i]), Math.cos(P.h[j] - P.h[i]));
      return { x: P.x[i] + (P.x[j] - P.x[i]) * t, y: P.y[i] + (P.y[j] - P.y[i]) * t, z: P.z[i] + (P.z[j] - P.z[i]) * t, h: P.h[i] + dh * t };
    }
    const P = this.P, f = Math.min(Math.max(d, -50), (P.n - 1) * STEP);
    if (f < 0) { const h = P.h[0]; return { x: P.x[0] + Math.sin(h) * f, y: P.y[0], z: P.z[0] + Math.cos(h) * f, h }; }
    const i = Math.min(P.n - 2, Math.floor(f / STEP)), t = f / STEP - i;
    return { x: P.x[i] + (P.x[i + 1] - P.x[i]) * t, y: P.y[i] + (P.y[i + 1] - P.y[i]) * t, z: P.z[i] + (P.z[i + 1] - P.z[i]) * t, h: P.h[i] + (P.h[i + 1] - P.h[i]) * t };
  }
  buildWorld(r) {
    if (this.world) { this.scene.remove(this.world); this.world.traverse(o => { o.geometry && o.geometry.dispose(); }); }
    const W = this.world = new THREE.Group(); this.scene.add(W); this.chunks = [];
    const P = this.P, CH = 100; // points par morceau (≈ 400 m)
    const LAT = this.course.cat === 'route' ? [-120, -60, -28, -12, -6, -3.4, 3.4, 6, 12, 28, 60, 120] : [-120, -60, -28, -12, -5, -1.7, 1.7, 5, 12, 28, 60, 120];
    const groundCol = this.winter ? [0xf1f5f8, 0xdfe6ec] : [0x4f7a3a, 0x3f6a30];
    const road = this.course.cat === 'route', trailCol = road ? 0x55585e : (this.winter ? 0xb9c3cc : 0x8a6b4a), HW = road ? 3.2 : 1.45, EDGE = road ? 4 : 2;
    const nz = (i, j) => { const a = Math.sin(i * 0.11 + j * 1.7) + Math.sin(i * 0.037 + j * 0.53) * 1.6; return a; };
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6); trunkGeo.translate(0, 0.7, 0);
    const coneGeo = new THREE.ConeGeometry(1.25, 4.2, 7); coneGeo.translate(0, 3.2, 0);
    const capGeo = new THREE.ConeGeometry(0.7, 1.6, 7); capGeo.translate(0, 4.6, 0);
    const birchGeo = new THREE.CylinderGeometry(0.1, 0.13, 5, 6); birchGeo.translate(0, 2.5, 0);
    const leafGeo = new THREE.IcosahedronGeometry(1.4, 0); leafGeo.translate(0, 5, 0);
    const mTrunk = new THREE.MeshLambertMaterial({ color: 0x5a3f2a }), mCone = new THREE.MeshLambertMaterial({ color: this.winter ? 0x2f5a3e : 0x2e5d32 });
    const mCap = new THREE.MeshLambertMaterial({ color: 0xf4f7fa }), mBirch = new THREE.MeshLambertMaterial({ color: 0xe9e4da }), mLeaf = new THREE.MeshLambertMaterial({ color: this.winter ? 0xd9dee3 : 0x6f9a3a });
    const gMat = new THREE.MeshLambertMaterial({ vertexColors: true }), tMat = new THREE.MeshLambertMaterial({ color: trailCol });
    const c0 = new THREE.Color(groundCol[0]), c1 = new THREE.Color(groundCol[1]);
    for (let a = 0; a < P.n - 1; a += CH) {
      const b = Math.min(P.n - 1, a + CH), grp = new THREE.Group();
      // sol
      const pos = [], col = [], idx = [], tpos = [], tidx = [];
      for (let i = a; i <= b; i++) {
        const h = P.h[i], nx = Math.cos(h), nzv = -Math.sin(h);
        LAT.forEach((l, j) => {
          const far = Math.abs(l);
          const y = P.y[i] - 0.05 + (far > EDGE ? (nz(i, j) * 0.6 + 0.8) * Math.min(far, 60) * 0.12 + (far > 30 ? Math.sin(i * 0.02 + j) * far * 0.18 : 0) : 0);
          pos.push(P.x[i] + nx * l, y, P.z[i] + nzv * l);
          const c = (nz(i * 3, j) > 0 ? c0 : c1); col.push(c.r, c.g, c.b);
        });
        for (const l of [-HW, HW]) tpos.push(P.x[i] + nx * l, P.y[i] + 0.02, P.z[i] + nzv * l);
        if (i < b) {
          const k = (i - a) * LAT.length, k2 = k + LAT.length;
          for (let j = 0; j < LAT.length - 1; j++) idx.push(k + j, k2 + j, k + j + 1, k + j + 1, k2 + j, k2 + j + 1);
          const t = (i - a) * 2; tidx.push(t, t + 2, t + 1, t + 1, t + 2, t + 3);
        }
      }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); gg.setIndex(idx); gg.computeVertexNormals();
      const ground = new THREE.Mesh(gg, gMat); ground.material.side = THREE.DoubleSide; grp.add(ground);
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tpos, 3)); tg.setIndex(tidx); tg.computeVertexNormals();
      const trail = new THREE.Mesh(tg, tMat); trail.material.side = THREE.DoubleSide; grp.add(trail);
      // arbres
      const firs = [], birches = []; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = a; i < b; i += 1) {
        for (let s = 0; s < 3; s++) {
          if (r() > 0.75) continue;
          const side = r() < 0.5 ? -1 : 1, lat = side * ((this.course.cat === 'route' ? 6 : 4.6) + Math.pow(r(), 1.6) * 45); // pas trop près du sentier : la caméra voit mieux dans les courbes
          const h = P.h[i], far = Math.abs(lat);
          const jj = LAT.findIndex(l => l >= lat); const y = P.y[i] - 0.1 + (far > EDGE ? (nz(i, Math.max(0, jj)) * 0.6 + 0.8) * Math.min(far, 60) * 0.12 * 0.85 : 0);
          v.set(P.x[i] + Math.cos(h) * lat + (r() - 0.5) * 3, y, P.z[i] - Math.sin(h) * lat + (r() - 0.5) * 3);
          const s2 = 0.7 + r() * 0.9; sc.set(s2, s2 * (0.85 + r() * 0.5), s2); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
          m4.compose(v, q, sc); (r() < 0.78 ? firs : birches).push(m4.clone());
        }
      }
      const inst = (geo, mtl, arr) => { if (!arr.length) return; const im = new THREE.InstancedMesh(geo, mtl, arr.length); arr.forEach((m, k) => im.setMatrixAt(k, m)); im.computeBoundingSphere(); grp.add(im); };
      inst(trunkGeo, mTrunk, firs); inst(coneGeo, mCone, firs); if (this.winter) inst(capGeo, mCap, firs);
      inst(birchGeo, mBirch, birches); inst(leafGeo, mLeaf, birches);
      grp.userData.d0 = a * STEP; grp.userData.d1 = b * STEP;
      W.add(grp); this.chunks.push(grp);
    }
    // bornes kilométriques, départ et arrivée
    const post = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
    const km = Math.floor(this.course.D / 1000);
    for (let k = 1; k <= km; k++) {
      const p = this.at(k * 1000); if (k * 1000 > this.course.D - 50) break;
      const s = textSprite('km ' + k, { size: 52, scale: 1.2 }); const lat = 2.4;
      s.position.set(p.x + Math.cos(p.h) * lat, p.y + 2.2, p.z - Math.sin(p.h) * lat); W.add(s);
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.12), post); pole.position.set(s.position.x, p.y + 0.9, s.position.z); W.add(pole);
    }
    this.addMarkers(W, null);
  }

  /* ---------- Circuit en boucle, style piste de jouet ---------- */
  setLoop(course) {
    const Lp = this.Lp = course.lapLen, r = rng(hash('loop' + (course.key || course.name || 'x')));
    const a2 = 0.14 + r() * 0.16, a3 = 0.06 + r() * 0.12, a5 = r() * 0.05, p2 = r() * 6.28, p3 = r() * 6.28, p5 = r() * 6.28, sx = 1.1 + r() * 0.5;
    const M = 2000, X = [], Z = [], cum = [0];
    for (let k = 0; k <= M; k++) { const t = k / M * Math.PI * 2, rr = 1 + a2 * Math.sin(2 * t + p2) + a3 * Math.sin(3 * t + p3) + a5 * Math.sin(5 * t + p5); X.push(Math.cos(t) * rr * sx); Z.push(Math.sin(t) * rr); if (k) cum.push(cum[k - 1] + Math.hypot(X[k] - X[k - 1], Z[k] - Z[k - 1])); }
    const sc = Lp / cum[M], n = Math.max(40, Math.round(Lp / STEP)); this.lstep = Lp / n;
    const P = this.P = { x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), n, loop: true };
    const S = course.sections, elev = s => { let k = 0; while (k < S.length - 1 && S[k + 1].d0 <= s) k++; const q = S[k]; return Math.max(0, q.y0 + (s - q.d0) * q.g / 100); };
    let k = 0;
    for (let i = 0; i < n; i++) {
      const s = i * this.lstep / sc; while (k < M - 1 && cum[k + 1] < s) k++;
      const t = (s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]);
      P.x[i] = (X[k] + (X[k + 1] - X[k]) * t) * sc; P.z[i] = (Z[k] + (Z[k + 1] - Z[k]) * t) * sc; P.y[i] = elev(i * this.lstep);
    }
    for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i - 1 + n) % n; P.h[i] = Math.atan2(P.x[a] - P.x[b], P.z[a] - P.z[b]); }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, ymax = 0;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, P.x[i]); x1 = Math.max(x1, P.x[i]); z0 = Math.min(z0, P.z[i]); z1 = Math.max(z1, P.z[i]); ymax = Math.max(ymax, P.y[i]); }
    this.box = { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, R: Math.hypot(x1 - x0, z1 - z0) / 2, ymax };
    this.camera.far = Math.max(600, this.box.R * 8); this.camera.updateProjectionMatrix();
    this.buildLoopWorld(r);
  }
  buildLoopWorld(r) {
    if (this.world) { this.scene.remove(this.world); this.world.traverse(o => { o.geometry && o.geometry.dispose(); }); }
    const W = this.world = new THREE.Group(); this.scene.add(W); this.chunks = []; W.userData.d0 = -1e12; W.userData.d1 = 1e12;
    const P = this.P, n = P.n, B = this.box, win = this.winter, road = this.course.cat === 'route';
    const lam = c => new THREE.MeshLambertMaterial({ color: c });
    // le plateau de jeu : un grand tapis arrondi posé sur une « mer » sombre
    const mg = 70, bw = B.x1 - B.x0 + mg * 2, bd = B.z1 - B.z0 + mg * 2, rad = Math.min(bw, bd) * 0.18;
    const sh = new THREE.Shape(), hx = bw / 2, hz = bd / 2;
    sh.moveTo(-hx + rad, -hz); sh.lineTo(hx - rad, -hz); sh.quadraticCurveTo(hx, -hz, hx, -hz + rad); sh.lineTo(hx, hz - rad); sh.quadraticCurveTo(hx, hz, hx - rad, hz); sh.lineTo(-hx + rad, hz); sh.quadraticCurveTo(-hx, hz, -hx, hz - rad); sh.lineTo(-hx, -hz + rad); sh.quadraticCurveTo(-hx, -hz, -hx + rad, -hz);
    const boardG = new THREE.ShapeGeometry(sh, 6); boardG.rotateX(-Math.PI / 2);
    const board = new THREE.Mesh(boardG, lam(win ? 0xe9eff4 : 0x5f9a48)); board.position.set(B.cx, -0.06, B.cz); W.add(board);
    const edgeG = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 6 }); edgeG.rotateX(Math.PI / 2);
    const edge = new THREE.Mesh(edgeG, lam(0x8a6236)); edge.position.set(B.cx, -0.35, B.cz); W.add(edge);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(B.R * 16 + 2000, B.R * 16 + 2000), lam(this.night ? 0x14283a : 0x2c5268)); sea.rotation.x = -Math.PI / 2; sea.position.set(B.cx, -3.2, B.cz); W.add(sea);
    // la piste en bois : dessus, côtés, rainures (comme les rails des trains en bois)
    const HW = road ? 2.2 : 1.7, TOP = 0.28, wood = lam(road ? 0x6d6f75 : 0xc89a5e), side = lam(road ? 0x4b4d52 : 0x93683a), groove = lam(road ? 0xf2f2f2 : 0x8a5c30);
    const ribbon = (l0, l1, dy0, dy1, mat) => {
      const pos = [], idx = [];
      for (let i = 0; i < n; i++) { const h = P.h[i], nx = Math.cos(h), nz = -Math.sin(h); pos.push(P.x[i] + nx * l0, P.y[i] + dy0, P.z[i] + nz * l0, P.x[i] + nx * l1, P.y[i] + dy1, P.z[i] + nz * l1); }
      for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.material.side = THREE.DoubleSide; W.add(m);
    };
    ribbon(-HW, HW, TOP, TOP, wood); ribbon(-HW, -HW, TOP, -0.35, side); ribbon(HW, HW, TOP, -0.35, side);
    ribbon(-HW, -HW + 0.14, TOP + 0.16, TOP + 0.16, side); ribbon(HW - 0.14, HW, TOP + 0.16, TOP + 0.16, side); // petits rebords
    ribbon(-HW, -HW, TOP + 0.16, TOP, side); ribbon(HW, HW, TOP + 0.16, TOP, side);
    for (const l of road ? [0] : [-0.62, 0.62]) ribbon(l - 0.09, l + 0.09, TOP + 0.012, TOP + 0.012, groove);
    // piliers sous les ponts
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const pil = []; for (let i = 0; i < n; i += 3) if (P.y[i] > 0.9) for (const l of [-HW + 0.35, HW - 0.35]) { const h = P.h[i]; v.set(P.x[i] + Math.cos(h) * l, 0, P.z[i] - Math.sin(h) * l); q.setFromAxisAngle(up, h); s3.set(1, P.y[i], 1); m4.compose(v, q, s3); pil.push(m4.clone()); }
    const inst = (geo, mtl, arr, colors) => { if (!arr.length) return null; const im = new THREE.InstancedMesh(geo, mtl, arr.length); arr.forEach((m, k) => { im.setMatrixAt(k, m); if (colors) im.setColorAt(k, colors[k]); }); im.computeBoundingSphere(); W.add(im); return im; };
    const pilG = new THREE.BoxGeometry(0.8, 1, 0.8); pilG.translate(0, 0.5, 0); inst(pilG, lam(0x7d5a36), pil);
    // tunnels verts sur les longs plats au sol
    const tun = lam(0x2fa84f), tunD = lam(0x1f7a39); let tn = 0;
    for (let i = Math.floor(n * 0.15); i < n - 12 && tn < 2; i++) {
      let ok = true; for (let k = 0; k < 9; k++) if (P.y[(i + k) % n] > 0.02) { ok = false; break; }
      if (!ok || r() > 0.15) continue;
      const p = this.at((i + 4) * this.lstep), g = new THREE.Group(), L = 26;
      for (const sx of [-1, 1]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.4, L), tun); wall.position.set(sx * (HW + 0.8), 1.7, 0); g.add(wall); }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 3, 0.8, L), tunD); roof.position.y = 3.6; g.add(roof);
      g.position.set(p.x, 0, p.z); g.rotation.y = p.h; W.add(g); tn++; i += 60;
    }
    // décor posé sur le plateau, jamais sur la piste
    const far = (x, z, m) => { for (let i = 0; i < n; i += 2) { const dx = P.x[i] - x, dz = P.z[i] - z; if (dx * dx + dz * dz < m * m) return false; } return true; };
    const firs = [], houses = [], roofs = [], hcol = [], pegB = [], pegH = [], pcol = [], lampP = [], lampH = [];
    const area = (B.x1 - B.x0 + 120) * (B.z1 - B.z0 + 120), NT = Math.min(700, Math.round(area / 900));
    for (let k = 0; k < NT * 3 && firs.length < NT; k++) {
      const x = B.x0 - 55 + r() * (B.x1 - B.x0 + 110), z = B.z0 - 55 + r() * (B.z1 - B.z0 + 110); if (!far(x, z, 7)) continue;
      const s2 = 0.8 + r() * 1.1; v.set(x, 0, z); q.setFromAxisAngle(up, r() * 6.28); s3.set(s2, s2 * (0.8 + r() * 0.5), s2); m4.compose(v, q, s3); firs.push(m4.clone());
    }
    const HC = [0xf4efe6, 0xffd9a0, 0xbfe3ff, 0xf6c1c1, 0xd9f2c4];
    for (let k = 0; k < 400 && houses.length < Math.min(18, 4 + Math.round(this.Lp / 300)); k++) {
      const i = Math.floor(r() * n), side = r() < 0.5 ? -1 : 1, lat = side * (13 + r() * 22), h = P.h[i], x = P.x[i] + Math.cos(h) * lat, z = P.z[i] - Math.sin(h) * lat;
      if (!far(x, z, 10)) continue; const s2 = 1.3 + r() * 1.0;
      v.set(x, 0, z); q.setFromAxisAngle(up, h); s3.set(s2, s2 * (0.9 + r() * 0.6), s2); m4.compose(v, q, s3); houses.push(m4.clone()); roofs.push(m4.clone()); hcol.push(new THREE.Color(HC[Math.floor(r() * HC.length)]));
    }
    const PC = [0x3ddc84, 0xff6b6b, 0x4ea1ff, 0xffd84a, 0xb07cff, 0xff9f43];
    for (let i = 0; i < n; i += 5) {
      if (P.y[i] > 0.1) continue; const h = P.h[i];
      if (i % 15 === 0) for (const sd of [1]) { const lat = sd * (HW + 1.2); v.set(P.x[i] + Math.cos(h) * lat, 0, P.z[i] - Math.sin(h) * lat); q.identity(); s3.set(1, 1, 1); m4.compose(v, q, s3); lampP.push(m4.clone()); lampH.push(m4.clone()); }
      if (r() < 0.45) { const sd = r() < 0.5 ? -1 : 1, lat = sd * (HW + 2.2 + r() * 3.5); v.set(P.x[i] + Math.cos(h) * lat + (r() - 0.5) * 2, 0, P.z[i] - Math.sin(h) * lat + (r() - 0.5) * 2); q.identity(); const s2 = 0.9 + r() * 0.3; s3.set(s2, s2, s2); m4.compose(v, q, s3); pegB.push(m4.clone()); pegH.push(m4.clone()); pcol.push(new THREE.Color(PC[Math.floor(r() * PC.length)])); }
    }
    const coneGeo = new THREE.ConeGeometry(1.25, 4.2, 7); coneGeo.translate(0, 3.0, 0); const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.2, 6); trunkGeo.translate(0, 0.6, 0);
    const capGeo = new THREE.ConeGeometry(0.7, 1.6, 7); capGeo.translate(0, 4.4, 0);
    inst(trunkGeo, lam(0x5a3f2a), firs); inst(coneGeo, lam(win ? 0x2f5a3e : 0x2e6b35), firs); if (win) inst(capGeo, lam(0xf4f7fa), firs);
    const hG = new THREE.BoxGeometry(5, 4, 5); hG.translate(0, 2, 0); const rG = new THREE.ConeGeometry(4.1, 2.8, 4); rG.rotateY(Math.PI / 4); rG.translate(0, 5.4, 0);
    inst(hG, new THREE.MeshLambertMaterial({ color: 0xffffff }), houses, hcol); inst(rG, lam(0xd8442f), roofs);
    const pbG = new THREE.CylinderGeometry(0.32, 0.38, 1.1, 10); pbG.translate(0, 0.55, 0); const phG = new THREE.SphereGeometry(0.3, 10, 8); phG.translate(0, 1.38, 0);
    inst(pbG, new THREE.MeshLambertMaterial({ color: 0xffffff }), pegB, pcol); inst(phG, lam(0xf1c9a0), pegH);
    const lpG = new THREE.CylinderGeometry(0.07, 0.09, 4, 6); lpG.translate(0, 2, 0); const lhG = new THREE.SphereGeometry(0.28, 10, 8); lhG.translate(0, 4.1, 0);
    inst(lpG, lam(0x222831), lampP); inst(lhG, new THREE.MeshBasicMaterial({ color: this.dusk ? 0xfff1b8 : 0xf4f1e6 }), lampH);
    this.addMarkers(W, 'DÉPART · ARRIVÉE');
  }
  addMarkers(W, startTxt) {
    const arch = (d, txt, color) => {
      const p = this.at(d), g = new THREE.Group(); const m = new THREE.MeshLambertMaterial({ color }), y0 = this.P.loop ? 0.28 : 0;
      for (const side of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 0.3), m); c.position.set(side * 2.6, 1.8, 0); g.add(c); }
      const bar = textSprite(txt, { size: 54, bg: color, scale: 2 }); bar.position.set(0, 3.7, 0); g.add(bar);
      g.position.set(p.x, p.y + y0, p.z); g.rotation.y = p.h; W.add(g);
    };
    if (startTxt) arch(0, startTxt, '#c0392b'); else { arch(0, 'DÉPART', '#c0392b'); arch(this.course.D, 'ARRIVÉE', '#1e8449'); }
    const tab = new THREE.MeshLambertMaterial({ color: 0xe8e2d0 }), cup = new THREE.MeshLambertMaterial({ color: 0x3a8fd6 }), jug = new THREE.MeshLambertMaterial({ color: 0xf39c12 });
    for (const d of (this.course.ravitos || [])) {
      arch(d, 'RAVITO', '#1f6fb2');
      const p = this.at(d + 6), g = new THREE.Group(), lat = this.P.loop ? 3.6 : 3.2;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.9), tab); top.position.y = 0.95; g.add(top);
      for (const sx of [-1.2, 1.2]) for (const sz of [-0.38, 0.38]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06), tab); l.position.set(sx, 0.47, sz); g.add(l); }
      for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), cup); c.position.set(-1.05 + k * 0.35, 1.06, 0.15); g.add(c); }
      for (const sx of [-0.6, 0.7]) { const j = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.22), jug); j.position.set(sx, 1.19, -0.2); g.add(j); }
      g.position.set(p.x + Math.cos(p.h) * lat, this.P.loop ? 0 : p.y, p.z - Math.sin(p.h) * lat); g.rotation.y = p.h + Math.PI / 2; W.add(g);
    }
  }
  // vue d'ensemble du circuit au départ, puis zoom jusqu'au coureur ; un toucher l'abrège
  intro(ms = 7500) {
    if (!this.box) return;
    this.introT0 = performance.now(); this.introDur = ms; this.introA = Math.atan2(this.box.cz - this.P.z[0], this.box.cx - this.P.x[0]) + Math.PI;
    this.fogSave = this.scene.fog; this.scene.fog = null;
    const skip = () => { if (this.introT0 != null) this.introT0 = performance.now() - this.introDur * 0.62; };
    this.renderer.domElement.addEventListener('pointerdown', skip, { once: true });
  }

  /* ---------- Coureurs ---------- */
  setRunners(list) { // [{id,name,color,player,ghost,lane}]
    for (const [, r] of this.runners) this.scene.remove(r.obj);
    this.runners.clear();
    list.forEach((def, k) => {
      const obj = makeRunner(def.color || '#ccc', { ghost: def.ghost, gear: def.gear });
      if (this.night && !def.ghost && !(def.gear && def.gear.lamp)) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: 0xfff7c2 })); l.position.set(0, 1.72, 0.15); obj.add(l); } // frontale
      const LANES = [-0.7, 0.7, -1.15, 1.15, -0.4, 0.4]; const lane = def.lane != null ? def.lane : (def.player ? 0 : LANES[(k - 1 + LANES.length) % LANES.length]);
      let label = null;
      if (!def.player) { label = def.nem ? textSprite(def.name, { size: 46, scale: 0.9, color: '#ffd0d0', bg: 'rgba(120,16,24,.85)' }) : textSprite(def.name, { size: 44, scale: 0.75, color: def.ghost ? '#ddd' : '#fff' }); label.position.y = 2.25; obj.add(label); }
      if (def.nem) { const ar = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), new THREE.MeshBasicMaterial({ color: 0xff4d5e })); ar.rotation.x = Math.PI; ar.position.y = 2.95; ar.userData.bob = true; obj.add(ar); obj.userData.nemArrow = ar; } // flèche rouge au-dessus de ta némésis
      this.scene.add(obj);
      this.runners.set(def.id, { def, obj, label, lane, d: 0, v: 0, shown: 0 });
    });
  }
  // appelé par le jeu (≈4 fois par seconde) : distance et vitesse de chaque coureur
  update(states, focusId) {
    const now = performance.now();
    for (const s of states) { const r = this.runners.get(s.id); if (!r) continue; if (Math.abs(s.d - r.shown) > 80) r.shown = s.d; r.d = s.d; r.v = s.v || 0; r.t = now; r.paused = !!s.paused; }
    if (focusId) this.focus = focusId;
  }
  frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw); this.last = now;
    // qualité adaptative : si l'appareil peine (moins de ~35 images/s), on réduit la résolution de rendu
    if (raw < 0.5) { this.fN = (this.fN || 0) + 1; this.fS = (this.fS || 0) + raw; }
    if (this.fN >= 90 || this.fS > 3) {
      const avg = this.fS / this.fN, pr = this.renderer.getPixelRatio(); this.fN = 0; this.fS = 0;
      if (avg > 0.029 && pr > 1) { this.renderer.setPixelRatio(Math.max(1, pr - 0.5)); this.resize(); this.lowQ = true; }
    }
    if (!this.P) { this.renderer.render(this.scene, this.camera); return; }
    let focus = null;
    for (const [id, r] of this.runners) {
      // extrapolation douce entre deux mises à jour
      const target = r.d + (r.paused ? 0 : r.v / 3.6 * Math.min(0.6, (now - (r.t || now)) / 1000));
      r.shown += (target - r.shown) * Math.min(1, dt * 6);
      const d = r.shown, p = this.at(d), lat = r.lane;
      r.obj.position.set(p.x + Math.cos(p.h) * lat, p.y + (this.P.loop ? 0.28 : 0), p.z - Math.sin(p.h) * lat);
      r.obj.rotation.y = p.h;
      const u = r.obj.userData, v = r.v;
      const cad = v > 0.5 ? (v < 6.3 ? 1.7 : 2.55 + (v - 8) * 0.05) : 0, amp = v > 0.5 ? (v < 6.3 ? 0.45 : Math.min(0.95, 0.55 + v * 0.03)) : 0;
      u.phase += dt * cad * Math.PI * 2;
      const s = Math.sin(u.phase);
      u.legs[0].hip.rotation.x = s * amp; u.legs[1].hip.rotation.x = -s * amp;
      u.legs[0].knee.rotation.x = Math.max(0, -Math.cos(u.phase)) * amp * 1.3; u.legs[1].knee.rotation.x = Math.max(0, Math.cos(u.phase)) * amp * 1.3;
      u.arms[0].rotation.x = -s * amp * 0.8; u.arms[1].rotation.x = s * amp * 0.8;
      r.obj.position.y += Math.abs(Math.cos(u.phase)) * 0.05 * (v > 6.3 ? 1 : 0.3);
      if (id === this.focus) focus = r;
    }
    if (focus) {
      const CM = [[6.5, 2.7, 14, 1.1], [13, 5.5, 22, 0.6], [3.2, 1.9, 18, 1.4]][this.camMode || 0]; // proche, large, épaule
      const d = focus.shown, back = this.at(d - CM[0]), ahead = this.at(d + CM[2]);
      const tp = new THREE.Vector3(back.x, Math.max(back.y, this.at(d).y) + CM[1], back.z), tl = new THREE.Vector3(ahead.x, ahead.y + CM[3], ahead.z);
      if (this.P.loop) { tp.y += 0.28; tl.y += 0.28; }
      if (!this.camInit) { this.camPos.copy(tp); this.camLook.copy(tl); this.camInit = true; }
      this.camPos.lerp(tp, Math.min(1, dt * 3)); this.camLook.lerp(tl, Math.min(1, dt * 3));
      if (this.introT0 != null) {
        const t = (now - this.introT0) / this.introDur, B = this.box;
        if (t >= 1) { this.introT0 = null; this.scene.fog = this.fogSave; this.camPos.copy(tp); this.camLook.copy(tl); }
        else {
          const ang = this.introA + Math.min(t, 0.6) * 1.1, Rr = B.R * 1.15 + 60, hgt = B.R * 0.85 + 50 + B.ymax;
          const ov = new THREE.Vector3(B.cx + Math.cos(ang) * Rr, hgt, B.cz + Math.sin(ang) * Rr), ol = new THREE.Vector3(B.cx, B.ymax * 0.3, B.cz);
          const e = t < 0.55 ? 0 : (u => u * u * (3 - 2 * u))((t - 0.55) / 0.45);
          this.camPos.copy(ov.lerp(tp, e)); this.camLook.copy(ol.lerp(tl, e));
          if (e > 0.7 && this.fogSave) this.scene.fog = this.fogSave;
        }
      }
      this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
      if (this.lamp) { const hp = this.at(d), ah = this.at(d + 14); this.lamp.position.set(hp.x, hp.y + 2.2, hp.z); this.lamp.target.position.set(ah.x, ah.y, ah.z); }
      if (!this.P.loop) for (const c of this.chunks) c.visible = c.userData.d1 > d - 120 && c.userData.d0 < d + 420;
      const near = [...this.runners.values()].filter(r => r.label).map(r => [Math.abs(r.shown - d), r]).sort((a, b) => a[0] - b[0]);
      near.forEach(([gap, r], i) => { r.label.visible = r.def.nem ? gap < 300 : gap < 60 && i < 4; });
      for (const r of this.runners.values()) { const a = r.obj.userData.nemArrow; if (a) { a.position.y = 2.95 + Math.sin(now / 260) * 0.12; a.scale.setScalar(1 + Math.min(2, Math.abs(r.shown - d) / 60)); } }
    }
    if (this.snow) {
      if (this.lowQ) this.snow.visible = false;
      else { const a = this.snow.geometry.attributes.position, arr = a.array, t = now / 1000;
        if (this.rain) { for (let i = 0; i < arr.length; i += 6) { arr[i + 1] -= dt * 14; arr[i + 4] -= dt * 14; if (arr[i + 1] < 0) { arr[i + 1] += 18; arr[i + 4] += 18; } } }
        else for (let i = 0; i < arr.length; i += 3) { arr[i + 1] -= dt * 1.4; arr[i] += Math.sin(t + i) * dt * 0.25; if (arr[i + 1] < 0) arr[i + 1] += 18; }
        a.needsUpdate = true; this.snow.position.set(this.camera.position.x, this.camera.position.y - 8, this.camera.position.z); }
    }
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.running = false; cancelAnimationFrame(this.raf); this.ro.disconnect();
    // libère la mémoire graphique (important sur iPad après plusieurs courses)
    try { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); }); } catch (e) {}
    this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) {} this.renderer.domElement.remove();
  }
}
window.World3D = World3D;
window.dispatchEvent(new Event('world3d-ready'));

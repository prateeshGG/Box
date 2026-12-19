// Real-time 3D board for the WebView. Rules stay in packages/core; this file only draws what it is told.
import {
  WebGLRenderer, Scene, OrthographicCamera, Group, Mesh, Vector3, Quaternion, Color, MathUtils,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, LineBasicMaterial, SpriteMaterial,
  CanvasTexture, SRGBColorSpace, RepeatWrapping, PMREMGenerator, HemisphereLight, DirectionalLight,
  PointLight, BoxGeometry, CylinderGeometry, ConeGeometry, TorusGeometry, OctahedronGeometry,
  PlaneGeometry, EdgesGeometry, LineSegments, Sprite, BufferGeometry, Line, AdditiveBlending,
  ACESFilmicToneMapping, PCFSoftShadowMap, Float32BufferAttribute,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function post(o) { try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) { /* browser preview */ } }

/* ---------- procedural textures ---------- */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noiseField(n, seed, cells) {
  const r = rng(seed), g = [];
  for (let i = 0; i <= cells; i++) { g.push([]); for (let j = 0; j <= cells; j++) g[i].push(r()); }
  const f = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v);
    const fu = u - i, fv = v - j, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
    const a = g[j][i], b = g[j][i + 1], c = g[j + 1][i], d = g[j + 1][i + 1];
    f[y * n + x] = a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  }
  return f;
}
function stoneCanvas(base, glow, glowAlpha) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N);
  const f1 = noiseField(N, 7, 6), f2 = noiseField(N, 19, 24), f3 = noiseField(N, 31, 64);
  const br = (base >> 16) & 255, bg = (base >> 8) & 255, bb = base & 255;
  for (let i = 0; i < N * N; i++) {
    const v = 0.72 + 0.22 * f1[i] + 0.12 * (f2[i] - .5) + 0.10 * (f3[i] - .5);
    img.data[i * 4] = Math.min(255, br * v); img.data[i * 4 + 1] = Math.min(255, bg * v); img.data[i * 4 + 2] = Math.min(255, bb * v); img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // carved border groove
  x.lineWidth = 7; x.strokeStyle = 'rgba(15,12,30,.55)'; x.strokeRect(22, 22, N - 44, N - 44);
  x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.22)'; x.strokeRect(27, 27, N - 54, N - 54);
  x.lineWidth = 3; x.strokeStyle = glow; x.globalAlpha = glowAlpha; x.strokeRect(17, 17, N - 34, N - 34); x.globalAlpha = 1;
  // corner rivets
  x.fillStyle = 'rgba(255,230,170,.65)';
  [[34, 34], [N - 34, 34], [34, N - 34], [N - 34, N - 34]].forEach(p => { x.beginPath(); x.arc(p[0], p[1], 4, 0, 6.3); x.fill(); });
  return c;
}
function tex(canvas, srgb) { const t = new CanvasTexture(canvas); t.wrapS = t.wrapT = RepeatWrapping; if (srgb) t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; }
function marbleCanvas(hex) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, N, N);
  g.addColorStop(0, hex); g.addColorStop(.5, '#ff7aa8'); g.addColorStop(1, hex);
  x.fillStyle = g; x.fillRect(0, 0, N, N);
  const r = rng(5); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2;
  for (let i = 0; i < 14; i++) { x.beginPath(); let px = r() * N, py = r() * N; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - .5) * 90; py += (r() - .5) * 90; x.lineTo(px, py); } x.stroke(); }
  return c;
}
function glowCanvas(rgb) {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const g = x.createRadialGradient(N / 2, N / 2, 2, N / 2, N / 2, N / 2);
  g.addColorStop(0, 'rgba(' + rgb + ',.95)'); g.addColorStop(.4, 'rgba(' + rgb + ',.35)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N); return c;
}
function numberTexture(n) {
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = '#ffcf5a'; x.beginPath(); x.arc(N / 2, N / 2, 28, 0, 6.3); x.fill();
  x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
  x.fillStyle = '#2a1b00'; x.font = 'bold 30px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), N / 2, N / 2 + 2);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

export function createBoard3D(canvas, onSwipe) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  const cam = new OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
  const hemi = new HemisphereLight(0x9fb0ff, 0x2a1540, 0.7); scene.add(hemi);
  const sun = new DirectionalLight(0xffe4bd, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);
  const goalLight = new PointLight(0xff3d86, 6, 5, 2); scene.add(goalLight);

  /* materials */
  const stoneTex = tex(stoneCanvas(0x7f86a6, '#ffcf7a', .7), true);
  const stoneBump = tex(stoneCanvas(0x909090, '#ffffff', 0), false);
  const bridgeTex = tex(stoneCanvas(0x7fb7b0, '#5eead4', .95), true);
  const goalTex = tex(stoneCanvas(0xd9578a, '#ffd1e3', .95), true);
  const M = {
    stone: new MeshStandardMaterial({ map: stoneTex, bumpMap: stoneBump, bumpScale: 1.6, roughness: .78, metalness: .05 }),
    bridge: new MeshStandardMaterial({ map: bridgeTex, bumpMap: stoneBump, bumpScale: 1.4, roughness: .55, metalness: .1, emissive: 0x14b8a6, emissiveIntensity: .22 }),
    goal: new MeshStandardMaterial({ map: goalTex, bumpMap: stoneBump, bumpScale: 1.2, roughness: .4, metalness: .15, emissive: 0xff2d75, emissiveIntensity: .8 }),
    rock: new MeshStandardMaterial({ color: 0x2b2438, roughness: 1, flatShading: true }),
    glass: new MeshPhysicalMaterial({ color: 0xd6f1ff, transparent: true, opacity: .34, roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 2.2, depthWrite: false }),
    glassEdge: new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85 }),
    ghost: new LineBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: .5 }),
  };
  const marble = tex(marbleCanvas('#ff3f86'), true);
  function blockMat(hex) {
    const m = new MeshPhysicalMaterial({ color: hex, roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, emissive: hex, emissiveIntensity: .1, envMapIntensity: .9 });
    if (hex === 0xff3f86) { m.map = marble; m.color = new Color(0xffd0e0); }
    return m;
  }
  const BLOCK = { pink: blockMat(0xff3f86), cyan: blockMat(0x3cc8ff) };

  const tileGeo = new RoundedBoxGeometry(.96, .3, .96, 3, .045);
  const rockGeo = new ConeGeometry(.62, 1, 4, 1); rockGeo.rotateY(Math.PI / 4); rockGeo.rotateX(Math.PI); rockGeo.translate(0, -.5, 0);
  const edgeCache = {};
  const glowTex = new CanvasTexture(glowCanvas('255,70,140')); glowTex.colorSpace = SRGBColorSpace;
  const goalGlow = new Mesh(new PlaneGeometry(2.4, 2.4), new MeshBasicMaterial({ map: glowTex, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  goalGlow.rotation.x = -Math.PI / 2;

  const world = new Group(); scene.add(world);
  let B = null, tiles = [], extras = [], hintGroup = new Group(), pieceMeshes = [], shown = null, anim = null, frame = null;
  world.add(hintGroup);
  const numTex = {};
  const geoCache = {};
  function blockGeo(w, h, d) { const k = [w, h, d].map(v => v.toFixed(2)).join('/'); return geoCache[k] || (geoCache[k] = new RoundedBoxGeometry(w, h, d, 4, .09)); }

  function clearWorld() {
    tiles.forEach(t => world.remove(t.group)); extras.forEach(e => world.remove(e));
    pieceMeshes.forEach(m => world.remove(m)); tiles = []; extras = []; pieceMeshes = [];
    world.remove(goalGlow);
  }

  function setBoard(b) {
    B = b; clearWorld(); shown = null; anim = null; frame = null;
    const W = b.W, H = b.H, r = rng(11);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, k = b.kind[i], bo = b.bridgeOf[i];
      if (!k) continue;
      const g = new Group(); g.position.set(x + .5, 0, y + .5);
      let type = bo >= 0 ? 'bridge' : (k === 2 ? 'fragile' : 'normal');
      if (i === b.goal) type = 'goal';
      const tile = { group: g, type, x, y, bo, open: 1, target: 1, parts: [] };
      const mk = (geo, mat, shadow) => { const m = new Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
      if (type === 'fragile') {
        const m = mk(tileGeo, M.glass, false); m.position.y = -.15; m.renderOrder = 2; g.add(m);
        const ek = 'tile'; const eg = edgeCache[ek] || (edgeCache[ek] = new EdgesGeometry(tileGeo, 20));
        const l = new LineSegments(eg, M.glassEdge); l.position.y = -.15; g.add(l);
        tile.parts.push(m, l);
      } else {
        const mat = type === 'goal' ? M.goal : type === 'bridge' ? M.bridge : M.stone;
        const m = mk(tileGeo, mat, true); m.position.y = -.15; g.add(m); tile.parts.push(m);
        const rk = mk(rockGeo, M.rock, false); const s = .8 + r() * .5; rk.scale.set(s, .7 + r() * .9, s); rk.position.y = -.3; g.add(rk); tile.parts.push(rk);
      }
      if (bo >= 0) {
        const eg = edgeCache.tile || (edgeCache.tile = new EdgesGeometry(tileGeo, 20));
        const gh = new LineSegments(eg, M.ghost); gh.position.y = -.15; gh.visible = false; g.add(gh); tile.ghost = gh;
      }
      world.add(g); tiles.push(tile);
    }
    (b.switches || []).forEach(s => {
      const g = new Group(); g.position.set(s.x + .5, 0, s.y + .5);
      const col = s.type === 'heavy' ? 0xff3b4e : 0xffd23f;
      const btn = new Mesh(new CylinderGeometry(.3, .34, .09, 28), new MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .55, roughness: .3, metalness: .2 }));
      btn.position.y = .045; btn.castShadow = true; g.add(btn);
      const ring = new Mesh(new TorusGeometry(.34, .035, 10, 32), new MeshStandardMaterial({ color: 0xfff1c9, roughness: .3, metalness: .8 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = .06; g.add(ring);
      if (s.type === 'heavy') { [1, -1].forEach(sg => { const bar = new Mesh(new BoxGeometry(.4, .03, .07), new MeshBasicMaterial({ color: 0xffffff })); bar.position.y = .1; bar.rotation.y = sg * Math.PI / 4; g.add(bar); }); }
      world.add(g); extras.push(g);
    });
    (b.splitters || []).forEach(s => {
      const g = new Group(); g.position.set(s.x + .5, .55, s.y + .5);
      const gem = new Mesh(new OctahedronGeometry(.28), new MeshPhysicalMaterial({ color: 0xa855f7, emissive: 0x7c3aed, emissiveIntensity: .8, roughness: .1, clearcoat: 1 }));
      gem.castShadow = true; g.add(gem); g.userData.gem = gem; g.userData.splitter = true;
      const glow = new Mesh(new PlaneGeometry(1.3, 1.3), new MeshBasicMaterial({ map: new CanvasTexture(glowCanvas('168,85,247')), transparent: true, blending: AdditiveBlending, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = -.5; g.add(glow);
      world.add(g); extras.push(g);
    });
    const gx = b.goal % W, gy = Math.floor(b.goal / W);
    goalGlow.position.set(gx + .5, .03, gy + .5); world.add(goalGlow);
    goalLight.position.set(gx + .5, 1.1, gy + .5);
    // lighting rig sized to board
    const cx = W / 2, cz = H / 2, span = Math.max(W, H);
    sun.position.set(cx + span * .55, span * 1.1, cz + span * .15); sun.target.position.set(cx, 0, cz);
    const sc = sun.shadow.camera; const e = span * .95; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 1; sc.far = span * 4; sc.updateProjectionMatrix();
    fit(); applyTiles(true);
  }

  function fit() {
    if (!B) return;
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    const cx = B.W / 2, cz = B.H / 2, dir = new Vector3(1, .95, 1).normalize();
    cam.position.set(cx, 0, cz).addScaledVector(dir, 60); cam.up.set(0, 1, 0); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(true);
    const inv = cam.matrixWorldInverse;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    [0, B.W].forEach(x => [-0.7, 2.1].forEach(y => [0, B.H].forEach(z => {
      const p = new Vector3(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    })));
    const bw = x1 - x0, bh = y1 - y0, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let hw = bw / 2 * 1.0, hh = bh / 2 * 1.0; const asp = w / h;
    if (hw / hh < asp) hw = hh * asp; else hh = hw / asp;
    cam.left = mx - hw; cam.right = mx + hw; cam.top = my + hh; cam.bottom = my - hh; cam.updateProjectionMatrix();
  }

  function pieces(d) {
    const C = '#ec2f6b';
    if (d.mode === 'block') {
      const a = d.cells[0];
      if (d.cells.length === 1) return [{ x0: a[0] + .04, y0: a[1] + .04, w: .92, d: .92, h: 1.92, mat: 'pink' }];
      const b = d.cells[1];
      if (a[1] === b[1]) return [{ x0: a[0] + .04, y0: a[1] + .04, w: 1.92, d: .92, h: .92, mat: 'pink' }];
      return [{ x0: a[0] + .04, y0: a[1] + .04, w: .92, d: 1.92, h: .92, mat: 'pink' }];
    }
    const cols = ['cyan', 'pink'];
    return d.cells.map((c, i) => ({ x0: c[0] + .04, y0: c[1] + .04, w: .92, d: .92, h: .92, mat: cols[i], active: d.act === i }));
  }

  let openSet = {};
  function applyTiles(instant) {
    tiles.forEach(t => { if (t.bo >= 0) { t.target = openSet[t.bo] ? 1 : 0; if (instant) t.open = t.target; } });
  }

  function setFrame(f) {
    const np = pieces(f.desc);
    openSet = {}; (f.desc.open || []).forEach(g => { openSet[g] = 1; });
    applyTiles(!!f.jump || !shown);
    if (shown && !f.jump) anim = { t0: performance.now(), dur: 240, from: shown, to: np }; else { shown = np; anim = null; }
    if (shown && !anim) shown = np;
    frame = f; rebuildHint(f.hint);
  }

  function rebuildHint(pts) {
    while (hintGroup.children.length) { const c = hintGroup.children.pop(); if (c.geometry) c.geometry.dispose(); }
    if (!pts || !pts.length) return;
    const verts = []; pts.forEach(p => verts.push(p[0], .08, p[1]));
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(verts, 3));
    hintGroup.add(new Line(g, new LineBasicMaterial({ color: 0xffcf5a })));
    pts.forEach((p, i) => {
      if (!i || i > 40) return;
      const t = numTex[i] || (numTex[i] = numberTexture(i));
      const s = new Sprite(new SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.position.set(p[0], .45, p[1]); s.scale.set(.5, .5, .5); s.renderOrder = 10; hintGroup.add(s);
    });
  }

  function sync(list) {
    while (pieceMeshes.length > list.length) world.remove(pieceMeshes.pop());
    list.forEach((p, i) => {
      let m = pieceMeshes[i];
      if (!m) { m = new Mesh(blockGeo(p.w, p.h, p.d), BLOCK[p.mat]); m.castShadow = true; m.receiveShadow = true; world.add(m); pieceMeshes[i] = m; }
      m.geometry = blockGeo(p.w, p.h, p.d); m.material = BLOCK[p.mat];
    });
  }
  function place(m, p) { m.position.set(p.x0 + p.w / 2, p.h / 2, p.y0 + p.d / 2); m.quaternion.identity(); }
  const qa = new Quaternion(), ax = new Vector3(), rel = new Vector3();
  function roll(m, f, t, th) {
    const dx = (t.x0 + t.w / 2) - (f.x0 + f.w / 2), dy = (t.y0 + t.d / 2) - (f.y0 + f.d / 2), isx = Math.abs(dx) > Math.abs(dy);
    const dir = isx ? (dx > 0 ? 1 : -1) : (dy > 0 ? 1 : -1);
    const piv = isx ? (dir > 0 ? Math.ceil(f.x0 + f.w - 1e-6) : Math.floor(f.x0 + 1e-6)) : (dir > 0 ? Math.ceil(f.y0 + f.d - 1e-6) : Math.floor(f.y0 + 1e-6));
    const c0 = new Vector3(f.x0 + f.w / 2, f.h / 2, f.y0 + f.d / 2);
    const pv = isx ? new Vector3(piv, 0, c0.z) : new Vector3(c0.x, 0, piv);
    if (isx) { ax.set(0, 0, 1); qa.setFromAxisAngle(ax, -dir * th); } else { ax.set(1, 0, 0); qa.setFromAxisAngle(ax, dir * th); }
    rel.copy(c0).sub(pv).applyQuaternion(qa).add(pv);
    m.geometry = blockGeo(f.w, f.h, f.d); m.position.copy(rel); m.quaternion.copy(qa);
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (!B) return;
    const time = now / 1000;
    // pieces
    let list = shown || [];
    let rolling = null, t = 0;
    if (anim) {
      t = Math.min(1, (now - anim.t0) / anim.dur);
      const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      list = anim.to;
      if (anim.from.length === anim.to.length) {
        rolling = anim.to.map((q, i) => { const p = anim.from[i]; return (Math.abs(p.x0 - q.x0) + Math.abs(p.y0 - q.y0) > .5) ? { f: p, t: q, th: e * Math.PI / 2 } : null; });
      }
      if (t >= 1) { shown = anim.to; anim = null; rolling = null; list = shown; }
    }
    sync(list);
    list.forEach((p, i) => { const m = pieceMeshes[i]; if (rolling && rolling[i]) roll(m, rolling[i].f, rolling[i].t, rolling[i].th); else place(m, p); });
    // active-cube marker
    const act = list.findIndex(p => p.active);
    if (!world.userData.arrow) { const a = new Mesh(new ConeGeometry(.14, .26, 4), new MeshBasicMaterial({ color: 0xffffff })); a.rotation.x = Math.PI; world.add(a); world.userData.arrow = a; }
    const arrow = world.userData.arrow; arrow.visible = act >= 0 && !anim;
    if (act >= 0) { const p = list[act]; arrow.position.set(p.x0 + p.w / 2, p.h + .4 + Math.sin(time * 4) * .06, p.y0 + p.d / 2); }
    // tiles opening/closing
    tiles.forEach(tl => {
      if (tl.bo < 0) return;
      tl.open += (tl.target - tl.open) * .22; if (Math.abs(tl.target - tl.open) < .004) tl.open = tl.target;
      const o = tl.open; tl.parts.forEach(pt => { pt.visible = o > .02; });
      tl.group.scale.y = Math.max(.001, o); tl.group.position.y = (o - 1) * .5;
      if (tl.ghost) tl.ghost.visible = o < .6;
    });
    M.ghost.opacity = .25 + .3 * (.5 + .5 * Math.sin(time * 3));
    // pulses and floaters
    const pulse = .5 + .5 * Math.sin(time * 2.6);
    M.goal.emissiveIntensity = .55 + .5 * pulse; goalGlow.material.opacity = .55 + .45 * pulse; goalLight.intensity = 3 + 4 * pulse;
    extras.forEach(e => { if (e.userData.splitter) { e.position.y = .55 + Math.sin(time * 2 + e.position.x) * .07; e.userData.gem.rotation.y = time * 1.2; } });
    world.position.y = Math.sin(time * .9) * .035;
    renderer.render(scene, cam);
  }

  /* swipe input: screen-space mapping matches the camera azimuth */
  let tp = null;
  canvas.addEventListener('pointerdown', e => { tp = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (!tp) return; const dx = e.clientX - tp.x, dy = e.clientY - tp.y; tp = null;
    if (Math.hypot(dx, dy) < 24) return;
    const c = [['R', 1, 1], ['D', -1, 1], ['L', -1, -1], ['U', 1, -1]]; let best = 'R', bd = -1e9;
    c.forEach(q => { const v = dx * q[1] + dy * q[2]; if (v > bd) { bd = v; best = q[0]; } });
    onSwipe(best);
  });
  canvas.addEventListener('pointercancel', () => { tp = null; });
  window.addEventListener('resize', fit);
  requestAnimationFrame(tick);
  return { board: setBoard, frame: setFrame, resize: fit };
}

// The 3D world: one set of voxels that rearranges itself from screen to screen, and Clawd hopping across.
// One unit is one pixel of Clawd as the terminal draws it.
const INK = '#141413', PAPER = '#faf9f5', CLAY = '#d97757';
const SPRITES = { // 7x7 badge icons
  owl: '..###.. .###... ###.... ###.... ###...# .#####. ..###..', lark: '#..#..# .#...#. ..###.. #.###.# ..###.. .#...#. #..#..#',
  office: '..###.. ..#.#.. ####### #.....# ####### #.....# #######', anytime: '...#... ..###.. ####### .#####. .#####. ##...## .......',
  weekend: '...#... .#####. ####### #..#..# ...#... ...#.#. ...##..', telegraph: '....##. ...##.. ..##... .#####. ...##.. ..##... .##....',
  clear: '####### #.....# #.###.# #.....# ####### ..##... ..#....', novel: '##...## ####### ###.### ###.### ###.### ####### ...#...',
  builder: '####### #..#..# ####### ..#..#. ####### #..#..# #######', medic: '..###.. ..###.. ####### ####### ####### ..###.. ..###..',
  both: '.#...#. ###..#. .#...#. ....... .....#. .###.#. .......', conductor: '...#... ..###.. ...#... .#####. .#.#.#. ###.### ##...##',
  devoted: '.##.##. ####### ####### ####### .#####. ..###.. ...#...', juggler: '..##... ..##... ......# ##...## ##..... ....##. ....##.',
  polite: '..#.#.. .#####. .##.##. .#####. ..#.#.. ...#... ..##...', blunt: '..###.. ..###.. ..###.. ...#... ....... ..###.. ..###..',
};
const PALETTE = { cactus: '#8fb3a7', oat: '#c9b795', heather: '#9d9cc4', coral: '#d99a9a', sky: '#7fa6cf', olive: '#9aab74', fig: '#c27f9d' };
const MIXED = ['sky', 'olive', 'fig', 'oat', 'heather', 'cactus', 'coral'].map(k => PALETTE[k]);
const DIGITS = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111' };

function createWorld(canvas, labelBox, D, calm) {
  if (!window.THREE) return null;
  let gl;
  try { gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return null; }
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const paint = hex => new T.Color(hex).convertSRGBToLinear();
  const ease = x => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 4);
  gl.outputEncoding = T.sRGBEncoding;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  const world = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 1, 900);
  world.add(new T.HemisphereLight('#ffffff', '#d8cfc0', .66));
  const sun = new T.DirectionalLight('#fff6ea', .62);
  sun.position.set(-34, 70, 46); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0012;
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 190 });
  world.add(sun);
  const ground = new T.Mesh(new T.PlaneGeometry(700, 700), new T.ShadowMaterial({ opacity: .17 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);

  const cube = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0); // grows from its base
  const mat = color => new T.MeshLambertMaterial({ color: paint(color) });
  const part = (parent, color, w, h, d, x, y, z) => {
    const m = new T.Mesh(cube, mat(color));
    m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m);
    return m;
  };

  // Clawd, from the glyphs of the terminal:  ▐▛███▜▌ / ▝▜█████▛▘ / ▘▘ ▝▝
  function clawd(color = CLAY) {
    const g = new T.Group(), body = new T.Group();
    g.add(body);
    part(body, color, 12, 8, 7, 0, 2, 0);
    const eyes = [-3.5, 3.5].map(x => part(body, INK, 1, 2, .3, x, 6, 3.5));
    eyes.forEach(e => { e.castShadow = false; });
    const arms = [-1, 1].map(s => {
      const a = new T.Group(); a.position.set(6 * s, 5, 0); body.add(a); part(a, color, 2, 2, 3, s, -1, 0); return a;
    });
    const legs = [-4.5, -2.5, 2.5, 4.5].map((x, i) => {
      const l = new T.Group(); l.position.set(x, 2, i % 2 ? 1.4 : -1.4); g.add(l); part(l, color, 1, 2, 2, 0, -2, 0); return l;
    });
    return { g, body, eyes, arms, legs };
  }
  function pose(c, act, t, seed = 0) {
    const walk = act === 'walk' ? Math.sin(t * 9 + seed) * .55 : 0;
    c.legs.forEach((l, i) => { l.rotation.x = i % 2 ? walk : -walk; });
    const blink = (t + seed * 1.7) % 4.2 < .13 ? .12 : 1;
    c.eyes.forEach(e => { e.scale.y = 2 * blink; e.position.y = 6 + (1 - blink); });
    c.body.position.y = act === 'walk' ? Math.abs(Math.sin(t * 9 + seed)) * .35 : Math.sin(t * 1.9 + seed) * .14;
    c.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      a.rotation.z = act === 'wave' && i ? 1 + Math.sin(t * 7) * .35 : act === 'cheer' ? s * (.9 + Math.sin(t * 6) * .25) : 0;
      a.rotation.x = act === 'type' ? -.5 + Math.sin(t * 16 + i * 2.4) * .3 : 0;
    });
  }

  // ---------- scenes ----------
  const pal = PALETTE;
  const digits = (text, px, x0, y0, z, d, color, delay = 0) => [...String(text)].flatMap((ch, k) =>
    [...DIGITS[ch]].flatMap((on, i) => on === '1' ? [{ x: x0 + (k * 4 + i % 3) * px, y: y0 + (4 - Math.floor(i / 3)) * px, z, w: px, h: px, d, color, delay: delay + k * .07 + (4 - Math.floor(i / 3)) * .03 }] : []));
  const row = (n, gap) => i => (i - (n - 1) / 2) * gap;

  const scenes = {
    cover() {
      const px = 3.4, x0 = -7.5 * px + px / 2; // four digits, 15 pixels wide
      return { boxes: digits(D.year, px, x0, 0, 0, 5, '#33322e'), clawd: { p: V(2 * px, 5 * px, 0), s: .92, act: 'wave' }, size: [58, 34], at: V(0, 12, 0), yaw: -.42, pitch: .2 };
    },
    commits() {
      const m = D.commits.months, max = Math.max(...m), best = m.indexOf(max), x = row(12, 4.6), h = v => .6 + v / max * 25;
      return { boxes: m.map((v, i) => ({ x: x(i), y: 0, z: 0, w: 3.6, h: h(v), d: 3.6, color: i === best ? '#3f6a5d' : PAPER, delay: i * .04 })),
        labels: m.map((v, i) => ({ p: V(x(i), -.4, 3.2), t: F.month(i).slice(0, 3), cls: 'under' })).concat(m.map((v, i) => ({ p: V(x(i), h(v) + (i === best ? 8 : 1), 0), t: F.n(v), cls: i === best ? 'strong' : '' }))),
        clawd: { p: V(x(best), h(max), 0), s: .58, act: 'cheer' }, size: [62, 40], at: V(0, 14, 0), yaw: -.3, pitch: .24 };
    },
    prompts() {
      const first = new Date(D.since + 'T12:00'), start = (first.getDay() + 6) % 7, list = [];
      for (let d = new Date(first); d <= new Date(D.today + 'T12:00'); d.setDate(d.getDate() + 1)) list.push([iso(d), D.prompts.days[iso(d)] || 0]);
      const weeks = Math.ceil((list.length + start) / 7), u = Math.min(3.4, 60 / weeks), max = D.prompts.best[1];
      const at = k => { const i = k + start; return [(Math.floor(i / 7) - (weeks - 1) / 2) * u, (i % 7 - 3) * u]; };
      const tone = v => v === max ? '#8a5a2b' : !v ? '#d6cab4' : v > max * .6 ? '#c2976a' : v > max * .25 ? '#dcc3a0' : PAPER;
      const k = list.findIndex(x => x[0] === D.prompts.best[0]), [bx, bz] = at(k), top = 14;
      return { boxes: list.map(([, v], i) => { const [x, z] = at(i); return { x, y: 0, z, w: u * .86, h: .4 + v / max * top, d: u * .86, color: tone(v), delay: (x / 60 + .5) * .5 }; }),
        labels: [{ p: V(at(0)[0], 0, 3.5 * u + 2), t: F.date(D.since), cls: 'under' }, { p: V(at(list.length - 1)[0] - 5, 0, 3.5 * u + 2), t: F.date(D.today), cls: 'under' }],
        clawd: { p: V(bx, top + .4, bz), s: .5, act: 'idle' }, size: [Math.max(weeks * u + 4, 44), 34], at: V(0, 5, 0), yaw: -.5, pitch: .5 };
    },
    hours() {
      const h = D.prompts.hours, max = Math.max(...h), best = h.indexOf(max), R = 19, a = i => i / 24 * Math.PI * 2;
      const at = (i, r) => [Math.sin(a(i)) * r, -Math.cos(a(i)) * r];
      return { boxes: h.map((v, i) => { const [x, z] = at(i, R); return { x, y: 0, z, w: 3.3, h: .4 + v / max * 13, d: 3.3, ry: -a(i), color: i === best ? '#f0c9b6' : i >= 5 && i < 22 ? '#8d8a80' : '#5d5c86', delay: i * .025 }; }),
        labels: [0, 6, 12, 18].map(i => { const [x, z] = at(i, R + 5); return { p: V(x, 0, z), t: `${i}:00` }; }),
        clawd: { p: V(0, 0, 0), s: .7, act: 'idle', face: Math.atan2(at(best, R)[0], at(best, R)[1]) * .45 }, size: [54, 38], at: V(0, 4, 0), yaw: 0, pitch: .62 };
    },
    skills() {
      const spec = [[0, 12, '#55538a'], [-13, 8, PAPER], [13, 5, PAPER]].slice(0, D.skills.length);
      return { boxes: spec.flatMap(([x, h, c], i) => [{ x, y: 0, z: 0, w: 12.6, h, d: 11, color: c, delay: i * .12 }, ...digits(i + 1, .8, x - .8, h / 2 - 2, 5.7, .5, i ? INK : PAPER, .35)]),
        clawd: { p: V(0, 12, 0), s: .85, act: 'cheer' }, size: [46, 32], at: V(0, 10, 0), yaw: -.34, pitch: .2 };
    },
    projects() {
      const p = D.projects, max = p[0][1], s = p.map(x => Math.max(2.4, 14 * Math.cbrt(x[1] / max))), spots = [[0, 0], [-18, 1], [16, 2], [-10, 18], [5, 18], [18, 16]];
      return { boxes: p.map((x, i) => ({ x: spots[i][0], y: 0, z: spots[i][1], w: s[i], h: s[i], d: s[i], ry: i ? (i % 2 ? .18 : -.14) : 0, color: i ? [PAPER, '#f3d9d3', '#e2b1ab'][i % 3] : '#a5484c', delay: i * .08 })),
        clawd: { p: V(0, s[0], 0), s: .8, act: 'idle' }, size: [56, 38], at: V(0, 8, 6), yaw: -.3, pitch: .36 };
    },
    persona() {
      const props = {
        frontend: x => [{ x, y: 0, z: 0, w: 16, h: 13, d: 1.6, color: PAPER }, { x, y: 11, z: .2, w: 16, h: 2, d: 1.8, color: INK }, ...[0, 1, 2].map(i => ({ x: x - 6.6 + i * 1.6, y: 11.6, z: .9, w: .8, h: .8, d: .8, color: [CLAY, '#e3c17a', pal.cactus][i] })), { x: x - 3.4, y: 3, z: .8, w: 6.4, h: 6, d: .6, color: pal.sky }, { x: x + 3.8, y: 7, z: .8, w: 5, h: 1.4, d: .6, color: pal.oat }, { x: x + 3.2, y: 4.4, z: .8, w: 3.8, h: 1.4, d: .6, color: pal.oat }],
        backend: x => [0, 1, 2, 3].flatMap(i => [{ x, y: i * 3.7, z: 0, w: 11, h: 3.3, d: 9, color: INK }, { x: x - 3.6, y: i * 3.7 + 1.2, z: 4.6, w: .9, h: .9, d: .4, color: CLAY, led: i }, { x: x - 2, y: i * 3.7 + 1.2, z: 4.6, w: .9, h: .9, d: .4, color: pal.cactus, led: i + .5 }, { x: x + 2.6, y: i * 3.7 + 1.4, z: 4.6, w: 4, h: .5, d: .3, color: '#6b6a64' }]),
        mobile: x => [{ x, y: 0, z: 0, w: 8, h: 15, d: 1.4, color: INK }, { x, y: 1.6, z: .5, w: 6.8, h: 12, d: .8, color: pal.sky }, ...[0, 1, 2, 3].map(i => ({ x: x - 1.6 + i % 2 * 3.2, y: 8.6 - Math.floor(i / 2) * 3.2, z: 1, w: 2, h: 2, d: .6, color: PAPER }))],
        infra: x => [[0, 0, pal.sky], [0, 5, CLAY], [1.4, 10, pal.olive]].flatMap(([dx, y, color]) => [{ x: x + dx, y, z: 0, w: 14, h: 4.8, d: 7, color }, ...[-4, 0, 4].map(k => ({ x: x + dx + k, y: y + .7, z: 3.6, w: .6, h: 3.4, d: .4, color: PAPER }))]),
        data: x => [5, 9, 7, 13].map((h, i) => ({ x: x - 5.4 + i * 3.6, y: 0, z: 0, w: 2.8, h, d: 2.8, color: [PAPER, pal.oat, pal.olive, INK][i] })),
        docs: x => [[0, CLAY, .1], [2.6, PAPER, -.12], [5.2, pal.olive, .06], [7.8, INK, -.05]].map(([y, color, ry]) => ({ x, y, z: 0, w: 13, h: 2.4, d: 9, color, ry })),
      };
      const keys = D.persona.areas.map(a => a[0]).filter(k => k !== 'docs' || D.persona.kind === 'docs').slice(0, 2);
      if (D.persona.kind !== 'fullstack') keys.sort((a, b) => (b === D.persona.kind) - (a === D.persona.kind));
      const one = keys.length < 2;
      return { boxes: keys.flatMap((k, i) => props[k](i ? 18 : one ? -9 : -18).map(b => ({ ...b, delay: i * .15 + b.y * .02 }))), clawd: { p: V(one ? 9 : 0, 0, 4), s: 1, act: 'cheer' }, size: [one ? 42 : 54, 30], at: V(0, 7, 0), yaw: -.16, pitch: .2 };
    },
    models() {
      const total = D.models.reduce((s, m) => s + m[1], 0), list = D.models.slice(0, 5), s = list.map(m => Math.max(.26, 1.75 * Math.cbrt(m[1] / total) / Math.cbrt(list[0][1] / total)));
      const spots = [[0, 0], [-19, 5], [19, 4], [-10, 17], [11, 17]];
      return { boxes: [], clawd: { p: V(0, 0, 0), s: s[0], act: 'idle' }, extras: list.slice(1).map((m, i) => ({ p: V(spots[i + 1][0], 0, spots[i + 1][1]), s: s[i + 1], color: [pal.sky, '#6f8250', pal.fig, pal.heather][i] })),
        labels: list.map((m, i) => (i > 2 ? { p: V(spots[i][0], -.6, spots[i][1] + 4 * s[i]), t: m[0], cls: 'under' } : i ? { p: V(spots[i][0], 10.6 * s[i] + .6, spots[i][1]), t: m[0] } : { p: V(0, 10.6 * s[0] + .8, 0), t: m[0], cls: 'strong' })), size: [56, 34], at: V(0, 7, 6), yaw: -.2, pitch: .3 };
    },
    tools() {
      const lines = [[9, 0], [14, 1], [6, 2], [11, 0], [16, 1], [7, 0], [12, 2]];
      return { boxes: [{ x: 0, y: 2, z: -6, w: 30, h: 21, d: 2, color: '#3d3d3a' }, { x: 0, y: 3, z: -4.9, w: 28, h: 18, d: .5, color: INK }, { x: 0, y: 0, z: -6, w: 10, h: 2, d: 6, color: '#3d3d3a' },
        ...lines.map(([w, c], i) => ({ x: -12 + w / 2, y: 18 - i * 2.3, z: -4.5, w, h: 1, d: .4, color: [PAPER, CLAY, '#8fb3a7'][c], line: i })), { x: 6, y: 0, z: 8, w: 15, h: 1, d: 5, color: PAPER, delay: .2 }],
        clawd: { p: V(6, 1, 1.5), s: .82, act: 'type' }, size: [42, 30], at: V(0, 10, 0), yaw: -.42, pitch: .18 };
    },
    automation() {
      const R = 16, n = 44;
      return { boxes: Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return { x: Math.sin(a) * R, y: 0, z: Math.cos(a) * R, w: 1.6, h: .35, d: 3.4, ry: a + Math.PI / 2, color: i % 2 ? PAPER : '#b3698a', delay: i * .012 }; })
        .concat([{ x: 0, y: 0, z: 0, w: 13, h: 13, d: 3, color: INK, delay: .2 }, { x: 0, y: .9, z: .2, w: 11.2, h: 11.2, d: 3, color: PAPER, delay: .2 }, ...[[0, 10.6], [4.7, 6], [0, 1.4], [-4.7, 6]].map(([x, y]) => ({ x, y, z: 1.8, w: 1, h: 1, d: .4, color: '#b3698a', delay: .35 })), { x: 0, y: 6, z: 1.8, w: .9, h: 3.8, d: .4, color: INK, delay: .4 }, { x: 1.4, y: 6, z: 1.8, w: 2.8, h: .9, d: .4, color: INK, delay: .4 }]),
        clawd: { p: V(0, 0, R), s: .72, act: 'walk', path: t => ({ p: V(Math.sin(t * .55) * R, .35, Math.cos(t * .55) * R), face: t * .55 + Math.PI / 2 }) }, size: [46, 28], at: V(0, 4, 0), yaw: -.2, pitch: .46 };
    },
    badges() {
      return { boxes: [], clawd: { p: V(0, 0, 0), s: 1.15, act: 'cheer' }, juggle: D.badges.map(b => b[0]), size: [46, 42], at: V(0, 14.5, 0), yaw: -.12, pitch: .12 };
    },
    summary() {
      let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
      return { boxes: Array.from({ length: 90 }, () => { const a = rnd() * 6.283, d = 9 + rnd() * 17; return { x: Math.cos(a) * d, y: 0, z: Math.sin(a) * d * .8, w: 1.1, h: .5, d: 1.1, ry: rnd() * 3, color: MIXED[Math.floor(rnd() * 7)], fall: 18 + rnd() * 22, delay: rnd() * .5 }; }),
        clawd: { p: V(0, 0, 0), s: 1.35, act: 'wave' }, size: [42, 28], at: V(0, 7, 0), yaw: -.3, pitch: .22 };
    },
  };

  // ---------- staging ----------
  const hero = clawd(), o3 = new T.Object3D(), pointer = { x: 0, y: 0 }, ray = new T.Raycaster();
  world.add(hero.g);
  const cam = { at: V(0, 8, 0), yaw: -.4, pitch: .25, dist: 120 };
  let now = null, old = null, hop = null, poke = -9, clock = calm ? 2 : 0 /* eyes open */, w = 1, h = 1, region = null;

  function stage(id) {
    const s = scenes[id](), g = new T.Group();
    const mesh = s.boxes.length ? new T.InstancedMesh(cube, new T.MeshLambertMaterial({ color: '#ffffff' }), s.boxes.length) : null;
    if (mesh) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; s.boxes.forEach((b, i) => mesh.setColorAt(i, paint(b.color))); g.add(mesh); }
    const extras = (s.extras || []).map(e => { const c = clawd(e.color); c.g.position.copy(e.p); g.add(c.g); return { ...c, s: e.s }; });
    const juggle = (s.juggle || []).map((k, i) => {
      const b = new T.Group(), color = MIXED[i % MIXED.length];
      SPRITES[k].split(' ').forEach((line, y) => [...line].forEach((ch, x) => { if (ch === '#') part(b, color, .9, .9, 1.2, (x - 3) * .9, (3 - y) * .9, 0).castShadow = false; }));
      g.add(b); return b;
    });
    world.add(g);
    labelBox.replaceChildren(...(s.labels || []).map(l => { const e = document.createElement('span'); e.textContent = l.t; e.className = l.cls || ''; return e; }));
    return { ...s, g, mesh, extras, juggle, born: clock, gone: null };
  }
  function grow(s, t) { // t: seconds since the scene appeared, or a shrinking amount when it leaves
    const out = s.gone === null ? 1 : 1 - ease((clock - s.gone) / .28);
    const settled = s.gone === null && t > 2.2 && !s.boxes.some(b => b.line !== undefined || b.led !== undefined);
    if (s.mesh && !(settled && s.still)) {
      s.boxes.forEach((b, i) => {
        const e = Math.max(ease((t - .25 - (b.delay || 0)) / .8) * out, .0001);
        const live = b.line !== undefined ? Math.min(1, Math.max(.02, ((clock * .9 + 7 - b.line) % 7) / 1.2)) : 1;
        const lit = b.led === undefined || Math.sin(clock * 3 + b.led * 2.1) > -.6 ? 1 : .35;
        o3.position.set(b.x - (b.line !== undefined ? b.w * (1 - live) / 2 : 0), b.fall ? b.y + b.fall * (1 - e) : b.y * e, b.z);
        o3.rotation.set(0, (b.ry || 0) + (b.fall ? (1 - e) * 6 : 0), 0);
        o3.scale.set(b.w * live * (b.fall ? Math.min(1, e * 4) : 1), b.h * (b.fall ? 1 : e) * lit, b.d);
        o3.updateMatrix(); s.mesh.setMatrixAt(i, o3.matrix);
      });
      s.mesh.instanceMatrix.needsUpdate = true; s.still = settled;
    }
    s.extras.forEach((c, i) => { c.g.scale.setScalar(Math.max(c.s * ease((t - .4 - i * .1) / .7) * out, .0001)); c.g.rotation.y = pointer.x * .3; pose(c, 'idle', clock, i + 1); });
    s.juggle.forEach((b, i) => {
      const a = i / s.juggle.length * Math.PI * 2 + clock * .5, e = Math.max(ease((t - .3 - i * .08) / .8) * out, .0001);
      b.position.set(Math.cos(a) * 16 * e, 22 + Math.sin(a) * 7 * e, 0); b.rotation.y = Math.sin(clock * 1.1 + i) * .45; b.scale.setScalar(e * .82);
    });
  }
  function place(snap, dt) {
    const s = now.clawd, goal = s.path ? s.path(clock) : { p: s.p, face: s.face || 0 }, q = hop ? Math.min((clock - hop.t) / .85, 1) : 1;
    const look = s.path ? 0 : pointer.x * .5;
    if (q < 1 && !snap) {
      const e = q * q * (3 - 2 * q);
      hero.g.position.lerpVectors(hop.p, goal.p, e); hero.g.position.y += Math.sin(Math.PI * q) * (9 + hop.p.distanceTo(goal.p) * .16);
      hero.g.rotation.y = hop.r + (goal.face + look - hop.r) * e;
      const k = hop.s + (s.s - hop.s) * e, stretch = 1 + Math.sin(Math.PI * q) * .12;
      hero.g.scale.set(k / stretch, k * stretch, k / stretch); pose(hero, 'cheer', clock);
      return;
    }
    const since = clock - poke, jump = since < .6 ? Math.sin(since / .6 * Math.PI) * 6 : 0;
    const land = !snap && hop && clock - hop.t < 1.15 ? Math.sin((clock - hop.t - .85) / .3 * Math.PI) * .14 : 0;
    hero.g.position.copy(goal.p); hero.g.position.y += jump;
    hero.g.rotation.y += (goal.face + look + (jump ? since / .6 * Math.PI * 2 : 0) - hero.g.rotation.y) * (snap || s.path || jump ? 1 : Math.min(dt * 7, 1));
    if (since >= .6 && since < .65) hero.g.rotation.y = goal.face + look;
    hero.g.scale.set(s.s * (1 + land), s.s * (1 - land), s.s * (1 + land)); pose(hero, jump ? 'cheer' : s.act, clock);
  }
  function aim(k) {
    const [sw, sh] = now.size, tan = Math.tan(camera.fov * Math.PI / 360);
    const dist = Math.max(sw / (2 * tan * camera.aspect * region.w), sh / (2 * tan * region.h));
    cam.at.lerp(now.at, k); cam.yaw += (now.yaw - cam.yaw) * k; cam.pitch += (now.pitch - cam.pitch) * k; cam.dist += (dist - cam.dist) * k;
    const y = cam.yaw + pointer.x * .1, p = cam.pitch - pointer.y * .05;
    camera.position.set(cam.at.x + Math.sin(y) * Math.cos(p) * cam.dist, cam.at.y + Math.sin(p) * cam.dist, cam.at.z + Math.cos(y) * Math.cos(p) * cam.dist);
    camera.lookAt(cam.at);
    camera.setViewOffset(w, h, (.5 - region.x) * w, (.5 - region.y) * h, w, h);
  }
  const spot = l => { const p = l.p.clone().project(camera); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h }; };
  function tag() {
    [...labelBox.children].forEach((e, i) => {
      const { x, y } = spot(now.labels[i]);
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${e.classList.contains('under') ? '0' : '-100%'})`;
    });
    labelBox.style.opacity = calm ? 1 : ease((clock - now.born - .7) / .5);
  }
  function drop() { if (old) { world.remove(old.g); if (old.mesh) old.mesh.dispose(); old = null; } }
  function frame(dt) {
    clock += dt;
    if (old && clock - old.gone > .3) drop();
    if (old) grow(old, 9);
    grow(now, calm ? 9 : clock - now.born);
    place(calm, dt); aim(calm ? 1 : 1 - Math.exp(-dt * 4.2)); tag();
    gl.render(world, camera);
  }
  let prev = 0, running = false;
  function loop(ms) {
    if (document.hidden) { running = false; return; }
    const dt = Math.min(Math.max(ms - prev, 0) / 1000, .05); // a frame may be stamped before run() was called
     prev = ms; frame(dt); requestAnimationFrame(loop);
  }
  function run() { if (calm || running || !now) return; running = true; prev = performance.now(); requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', run);

  return {
    show(id) {
      drop();
      old = now; if (old) old.gone = clock;
      if (now) hop = { p: hero.g.position.clone(), r: hero.g.rotation.y % (Math.PI * 2), s: hero.g.scale.z, t: clock };
      const first = !now;
      now = stage(id);
      if (first) { place(true, 0); aim(1); }
      if (calm) { drop(); frame(0); } else run();
    },
    resize(width = innerWidth, height = innerHeight, area = null, ratio = Math.min(devicePixelRatio || 1, 2)) {
      w = width; h = height;
      region = area || (w > 820 ? { x: .735, y: .55, w: .46, h: .7 } : { x: .5, y: .755, w: .9, h: .36 });
      gl.setPixelRatio(ratio); gl.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      if (now) { aim(1); if (calm) frame(0); }
    },
    labels: () => (now.labels || []).map(l => ({ ...spot(l), text: l.t, cls: l.cls || '' })),
    point(x, y) { pointer.x = x; pointer.y = y; },
    poke(x, y) {
      ray.setFromCamera({ x, y }, camera);
      if (!calm && ray.intersectObject(hero.g, true).length) { poke = clock; return true; }
      return false;
    },
    settle(seconds) { for (let i = 0; i < seconds * 30; i++) frame(1 / 30); }, // for screenshots
  };
}

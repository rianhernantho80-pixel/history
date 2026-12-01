import * as THREE from './lib/three.module.js';
import * as T from './toon.js';
import * as P from './paint.js';
import { makeChar } from './char3d.js';
import * as ST from './story.js';
import { SHOTS, TOTAL, shotAt, camAt, dofAt, LIGHTS, lightFor, actorsAt, worldAt, fxAt } from './story.js';

const SC = window.SCALE || 1;
const W = Math.round(1080 * SC), H = Math.round(1920 * SC);
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.08, 1500);

const rx = (a) => a * Math.PI / 180;

// ---------- materials ----------
const grad = (() => { const n = 64, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const u = i / (n - 1), v = Math.round(255 * (0.16 + 0.84 * Math.pow(u, 0.8))); d.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
const texM = (c, rx_ = 1, ry_ = 1, color = '#ffffff') => toon({ map: P.tex(c, rx_, ry_), color });
const M = {
  plank: texM(P.planks(1), 1, 6), beam: texM(P.beam(2), 1, 2), beamDark: texM(P.beam(3, [28, 36, 30]), 1, 2),
  rot: texM(P.rotten(4), 1, 1), rotB: texM(P.rotten(14), 1, 1),
  stone: texM(P.stone(4), 1, 1), stoneMoss: texM(P.mossy(P.stone(4), 5, 1.2), 1, 1),
  grass: texM(P.grass(6), 40, 40), dirt: texM(P.dirt(7), 6, 30), plaster: texM(P.plaster(8), 1, 1), plaster2: texM(P.plaster(18, 28), 1, 1),
  roof: texM(P.roof(9), 2, 2), marble: texM(P.marble(10), 1, 1), marbleTop: toon({ color: '#ece2cf' }),
  trunk: toon({ color: '#6a4a32' }), cypress: toon({ color: '#3f6b36' }), pine: toon({ color: '#5c8a3c' }), bush: toon({ color: '#6c9a42' }),
  hill: toon({ color: '#7aa64c' }), hillFar: toon({ color: '#86ad60' }), mount: toon({ color: '#8fa7b8' }), snow: toon({ color: '#f4f6fa' }),
  iron: toon({ color: '#5c5a57' }), bronze: toon({ color: '#b08a4a' }), wood: toon({ color: '#7a5434' }), door: toon({ color: '#5a3a24' }),
  window: toon({ color: '#2b2430' }), red: toon({ color: '#b8282b' }),
};
M.banner = new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(P.banner()), alphaTest: 0.5, side: THREE.DoubleSide });
// helmet
const helmetIn = P.tex(P.helmetInside()); helmetIn.wrapS = helmetIn.wrapT = THREE.ClampToEdgeWrapping;
M.helmIn = new THREE.MeshToonMaterial({ gradientMap: grad, map: helmetIn, side: THREE.BackSide });
M.helmOut = toon({ color: '#8f8a7e' });

// ---------- ink / normal-depth contract ----------
const NOINK = 'noink'; // userData flag: never outlined (cards, fx, water handled specially)
const ndMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`,
  side: THREE.DoubleSide,
});
const cardNd = (map) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.,0.,0.,vD); }`,
  side: THREE.DoubleSide,
});
const waterNd = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor=vec4(.5,1.,.5,vD); }`,
});

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, opts = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = opts.cast ?? true; m.receiveShadow = true; parent.add(m); return m;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
/** box with world-scaled UVs per face (texel density 1 tile per `t` metres) */
const tbox = (w, h, d, t = 2) => {
  const g = box(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); }
  return g;
};

// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0 }, bot: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, bot, sunDir, sunCol; uniform float sunSize; varying vec3 vP;
    void main(){ float h = clamp(vP.y,0.,1.); vec3 c = mix(hor, top, pow(h, .55)); if(vP.y<0.) c = mix(hor, bot, pow(clamp(-vP.y*1.6,0.,1.), .7));
      float s = dot(normalize(vP), normalize(sunDir)); c += sunCol * (smoothstep(1.-sunSize, 1.-sunSize*.6, s) + .35*pow(max(s,0.), 24.)*step(.001,sunSize));
      gl_FragColor = vec4(c,1.); }`,
}));
sky.userData.sky = true; scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#ffffff', 40, 600);

const DECK = 0; // no ground blobs under characters (open water)
const clouds = [];
// ---------- world: Operasi Mincemeat (rooms, night sea, Sicily, Greece, street, grave) ----------
const world = new THREE.Group(); scene.add(world);
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const R_ = P.rng(11);
const AX = 0, BX = 30, CX = 80, DX_ = 300, EX = 400, FX = 600, GX = 640, HX = 700;   // area x offsets
const SEA = -0.05;
const mat = (c) => toon({ color: c });
const glowM = (c) => new THREE.MeshBasicMaterial({ color: c });
const mk = (geo, m, x = 0, y = 0, z = 0, p = world, c = false) => add(geo, m, x, y, z, p, { cast: c });
const grp = (x = 0, y = 0, z = 0, p = world) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
const cyl = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
const sph = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
const ink = '#171316';

// ----- painters -----
const plasterTex = (base, seed, stripe = 0.05) => { const [c, g] = cvs(256, 256), r = P.rng(seed); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 110; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,20'},${0.02 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, 7); g.fill(); }
  g.fillStyle = `rgba(255,255,255,${stripe})`; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 14, 256); return c; };
const woodTex = (base, dark, seed, pl = 42) => { const [c, g] = cvs(256, 256), r = P.rng(seed); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += pl) { g.fillStyle = `rgba(${r() > 0.5 ? '255,220,160' : '20,10,0'},${0.06 + r() * 0.1})`; g.fillRect(0, y, 256, pl); g.fillStyle = dark; g.fillRect(0, y, 256, 3);
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(r() * 256, y + 6 + r() * (pl - 12), 30 + r() * 80, 2); } g.fillStyle = dark; g.fillRect(r() * 256, y, 3, pl); } return c; };
const tileTex = (base, grout, n = 4) => { const [c, g] = cvs(256, 256), r = P.rng(5); g.fillStyle = grout; g.fillRect(0, 0, 256, 256); const s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = base; g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`; g.fillRect(i * s + 6, j * s + 6, s * 0.45, 8); } return c; };
const brickTex = () => { const [c, g] = cvs(256, 256), r = P.rng(8); g.fillStyle = '#2a1c1c'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const o = (y % 2) * 32; g.fillStyle = `rgb(${120 + r() * 40},${58 + r() * 24},${48 + r() * 18})`; g.fillRect(x * 64 + o + 2, y * 32 + 2, 60, 28); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x * 64 + o + 4, y * 32 + 4, 40, 5); } return c; };
const cobbleTex = () => { const [c, g] = cvs(256, 256), r = P.rng(9); g.fillStyle = '#1c1f2c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgb(${70 + r() * 40},${72 + r() * 40},${90 + r() * 40})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 14 + r() * 10, 9 + r() * 6, r(), 0, 7); g.fill(); g.strokeStyle = '#10131c'; g.lineWidth = 3; g.stroke(); } return c; };
const sandTex = () => { const [c, g] = cvs(256, 256), r = P.rng(12); g.fillStyle = '#d9c48c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,245,210' : '120,90,50'},${0.08 + r() * 0.16})`; g.fillRect(r() * 256, r() * 256, 2 + r() * 3, 2); }
  g.strokeStyle = 'rgba(150,115,60,.22)'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); const y = r() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + 14, 160, y - 14, 256, y + 6); g.stroke(); } return c; };
const carpetTex = (base) => { const [c, g] = cvs(256, 256); g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(255,230,160,.5)'; g.lineWidth = 8; g.strokeRect(14, 14, 228, 228); g.lineWidth = 3; g.strokeRect(30, 30, 196, 196);
  const r = P.rng(4); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(r() * 256, r() * 256, 3, 3); } return c; };

// ----- shared materials -----
const MT = {
  wallA: texM(plasterTex('#33466f', 3, 0.07), 1, 1), wallB: texM(tileTex('#cfe4dd', '#7d9a92'), 1, 1), wallE: texM(plasterTex('#8a5a3c', 6, 0.08), 1, 1), wallV: texM(plasterTex('#2a3a58', 22, 0.02), 1, 1),
  floorA: texM(woodTex('#6a4a30', '#2a1a10', 2), 1, 1), floorB: texM(tileTex('#b8c6c2', '#6f8680', 8), 1, 1), floorE: texM(woodTex('#7b4e2c', '#2b180c', 5, 24), 1, 1),
  brick: texM(brickTex(), 1, 1), cobble: texM(cobbleTex(), 1, 1), sand: texM(sandTex(), 1, 1), grass: texM(P.grass(6), 1, 1), carpet: texM(carpetTex('#8c2326'), 1, 1),
  wood: texM(woodTex('#7a5030', '#2a1a10', 7, 36), 1, 1), woodDark: texM(woodTex('#4a2f1e', '#1a0f08', 9, 36), 1, 1),
};
const room = (x0, w, d, h, wallM, floorM, trimC, ft = 2.2) => {
  mk(tbox(w, 0.4, d, ft), floorM, x0, -0.2, 0);
  mk(tbox(w, h, 0.4, 3), wallM, x0, h / 2, -d / 2 - 0.2);
  mk(tbox(0.4, h, d, 3), wallM, x0 - w / 2 - 0.2, h / 2, 0); mk(tbox(0.4, h, d, 3), wallM, x0 + w / 2 + 0.2, h / 2, 0);
  mk(box(w, 1.1, 0.14), mat(trimC), x0, 0.55, -d / 2 + 0.07); mk(box(w, 0.1, 0.2), mat(trimC), x0, 1.12, -d / 2 + 0.1);
  mk(box(0.14, 1.1, d), mat(trimC), x0 - w / 2 + 0.07, 0.55, 0); mk(box(0.14, 1.1, d), mat(trimC), x0 + w / 2 - 0.07, 0.55, 0);
};
const tableAt = (x0, z0, w, d, topH, m, legM) => { const g = grp(x0, 0, z0); mk(box(w, 0.14, d), m, 0, topH, 0, g, true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(box(0.16, topH, 0.16), legM || m, sx * (w / 2 - 0.2), topH / 2, sz * (d / 2 - 0.2), g, true); return g; };
const chairAt = (x0, z0, yaw = 0, c = '#4a2f1e') => { const g = grp(x0, 0, z0); g.rotation.y = yaw; mk(box(0.7, 0.1, 0.7), mat(c), 0, 0.5, 0, g, true); mk(box(0.7, 0.9, 0.1), mat(c), 0, 0.98, -0.33, g, true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(box(0.08, 0.5, 0.08), mat(c), sx * 0.3, 0.25, sz * 0.3, g, true); return g; };
const lampShade = (x0, y, z0, col = '#2f6b4f') => { const g = grp(x0, y, z0); mk(cyl(0.03, 0.03, 4, 6), mat('#111'), 0, 2.0, 0, g); mk(new THREE.ConeGeometry(0.75, 0.55, 20, 1, true), new THREE.MeshToonMaterial({ gradientMap: grad, color: col, side: THREE.DoubleSide }), 0, 0, 0, g);
  mk(sph(0.2), glowM('#fff4c8'), 0, -0.1, 0, g); mk(cyl(0.05, 0.05, 0.12, 8), mat('#b98f2a'), 0, 0.3, 0, g); return g; };
const frame = (x, y, z, w, h, canvas, rotY = 0, border = '#4a2f1e') => { const g = grp(x, y, z); g.rotation.y = rotY; mk(box(w + 0.16, h + 0.16, 0.08), mat(border), 0, 0, 0, g);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: P.tex(canvas), fog: true })); p.position.z = 0.05; g.add(p); p.userData.ndSkip = false; return { g, p }; };
const labelCanvas = (txt, w, h, bg, fg, fs, bold = 900, stroke = null) => { const [c, g] = cvs(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${bold} ${fs}px Arial Black, Arial, Helvetica, sans-serif`; if (stroke) { g.lineWidth = fs * 0.12; g.strokeStyle = stroke; g.strokeText(txt, w / 2, h / 2 + fs * 0.04); } g.fillText(txt, w / 2, h / 2 + fs * 0.04); return c; };

// ----- the map (Mediterranean, cartoon) : redrawn when the story state changes -----
const [mapC, mg] = cvs(1024, 640), mapTex = P.tex(mapC);
let mapKey = '';
const blob = (g, pts, fill) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = '#4a3a22'; g.lineJoin = 'round'; g.stroke(); };
const arrowOn = (g, x0, y0, cx, cy, x1, y1, p, col, dash) => { if (p <= 0) return; const N = 40, n = Math.max(2, Math.round(N * p)); g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 16; g.lineCap = 'round'; if (dash) g.setLineDash([30, 22]);
  let px = x0, py = y0, ex = x0, ey = y0; g.beginPath(); g.moveTo(x0, y0);
  for (let i = 1; i <= n; i++) { const t = (i / N), x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1; g.lineTo(x, y); px = ex; py = ey; ex = x; ey = y; } g.stroke(); g.setLineDash([]);
  const a = Math.atan2(ey - py, ex - px); g.beginPath(); g.moveTo(ex + Math.cos(a) * 30, ey + Math.sin(a) * 30); g.lineTo(ex + Math.cos(a + 2.5) * 34, ey + Math.sin(a + 2.5) * 34); g.lineTo(ex + Math.cos(a - 2.5) * 34, ey + Math.sin(a - 2.5) * 34); g.closePath(); g.fill(); g.restore(); };
function drawMap(m) {
  const key = JSON.stringify(m); if (key === mapKey) return; mapKey = key; const g = mg;
  g.fillStyle = '#8fb4c0'; g.fillRect(0, 0, 1024, 640); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; for (let x = 0; x < 1024; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 640); g.stroke(); } for (let y = 0; y < 640; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  const L = '#dcc88e';
  blob(g, [[0, 520], [180, 500], [330, 505], [430, 520], [480, 500], [560, 490], [700, 530], [830, 560], [1024, 540], [1024, 640], [0, 640]], L);
  blob(g, [[0, 110], [180, 70], [215, 230], [130, 340], [20, 330]], L); blob(g, [[190, 70], [340, 50], [385, 150], [305, 235], [215, 235]], L);
  blob(g, [[340, 60], [470, 95], [520, 215], [585, 285], [650, 345], [615, 355], [548, 318], [500, 336], [452, 240], [372, 165]], L);
  blob(g, [[480, 405], [530, 380], [572, 404], [528, 438]], L);   // Sisilia
  blob(g, [[318, 300], [352, 292], [356, 350], [322, 356]], L); blob(g, [[308, 215], [330, 205], [334, 250], [312, 256]], L);
  blob(g, [[590, 70], [770, 52], [800, 200], [726, 258], [714, 340], [692, 372], [676, 318], [650, 220]], L); blob(g, [[800, 230], [1024, 205], [1024, 330], [810, 322]], L);
  blob(g, [[770, 400], [850, 392], [840, 420], [768, 424]], L);   // Kreta
  g.fillStyle = '#4a3a22'; g.textAlign = 'center'; g.font = '800 40px Arial, Helvetica, sans-serif';
  g.fillText('ITALIA', 460, 205); g.fillText('SISILIA', 524, 468); g.fillText('YUNANI', 690, 138); g.fillText('AFRIKA UTARA', 400, 590); g.fillText('SPANYOL', 100, 250); g.fillText('PRANCIS', 270, 150);
  arrowOn(g, 436, 566, 480, 486, 512, 428, m.real || 0, '#d32f2f', false);
  arrowOn(g, 840, 520, 780, 430, 704, 372, m.fake || 0, '#1f9d55', true);
  if (m.x > 0) { const s = Math.min(1, m.x), r = 24 + 36 * (1 - s) * 0; g.save(); g.translate(526, 408); g.rotate(-0.1); g.globalAlpha = Math.min(1, s * 2); const k = 1.9 - 0.9 * Math.min(1, s * 1.4);
    g.strokeStyle = '#b3141c'; g.lineWidth = 30; g.lineCap = 'round'; g.beginPath(); g.moveTo(-82 * k, -82 * k); g.lineTo(82 * k, 82 * k); g.moveTo(82 * k, -82 * k); g.lineTo(-82 * k, 82 * k); g.stroke(); g.restore(); }
  mapTex.needsUpdate = true;
}
const mapMat = new THREE.MeshToonMaterial({ gradientMap: grad, map: mapTex, color: '#9c9c9c' });
const mapPlane = (x0, cz, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.25), mapMat); m.rotation.x = -Math.PI / 2; m.position.set(x0, y, cz); m.receiveShadow = true; world.add(m); return m; };
const mp = (x0, cz, y, px, py) => [x0 - 2.6 + px / 1024 * 5.2, y, cz - 1.625 + py / 640 * 3.25];

// ================= A: London war room (x 0) =================
room(AX, 18, 14, 6, MT.wallA, MT.floorA, '#2a1c14');
tableAt(AX, -1.5, 5.6, 3.4, 0.95, MT.woodDark);
mapPlane(AX, -1.5, 1.03);
const lampA = lampShade(AX, 3.3, -1.5);
[[-3.2, 0.2, 0.3], [3.0, 0.4, -0.5], [-2.0, 1.9, 0.1], [2.4, 1.7, 3.0]].forEach(([x, z, r]) => chairAt(AX + x, z, r, '#3a2416'));
// union flag, corkboard, calendar, clock, window
const flagCanvas = (() => { const [c, g] = cvs(400, 240); g.fillStyle = '#1b3a8a'; g.fillRect(0, 0, 400, 240); g.strokeStyle = '#ffffff'; g.lineWidth = 46; g.beginPath(); g.moveTo(0, 0); g.lineTo(400, 240); g.moveTo(400, 0); g.lineTo(0, 240); g.stroke();
  g.strokeStyle = '#c8202f'; g.lineWidth = 16; g.beginPath(); g.moveTo(0, 0); g.lineTo(400, 240); g.moveTo(400, 0); g.lineTo(0, 240); g.stroke(); g.fillStyle = '#fff'; g.fillRect(150, 0, 100, 240); g.fillRect(0, 70, 400, 100); g.fillStyle = '#c8202f'; g.fillRect(172, 0, 56, 240); g.fillRect(0, 92, 400, 56); return c; })();
frame(AX - 2.1, 3.3, -6.84, 3.0, 1.8, flagCanvas, 0, '#2a1c14');
const corkCanvas = (() => { const [c, g] = cvs(512, 340), r = P.rng(31); g.fillStyle = '#b98a58'; g.fillRect(0, 0, 512, 340); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(80,50,20,${r() * 0.2})`; g.fillRect(r() * 512, r() * 340, 3, 3); }
  const ph = [[60, 50], [250, 30], [400, 90], [90, 190], [300, 200], [420, 240]]; g.strokeStyle = '#c2272d'; g.lineWidth = 4; g.beginPath(); ph.forEach(([x, y], i) => { i ? g.lineTo(x + 40, y + 34) : g.moveTo(x + 40, y + 34); }); g.stroke();
  ph.forEach(([x, y], i) => { g.save(); g.translate(x + 40, y + 34); g.rotate((r() - 0.5) * 0.3); g.fillStyle = '#f4efe2'; g.fillRect(-46, -40, 92, 80); g.fillStyle = ['#7a8aa3', '#8a7a63', '#6a8a7a'][i % 3]; g.fillRect(-38, -32, 76, 52); g.fillStyle = '#2a2a2a'; g.fillRect(-36, 26, 50, 5); g.fillStyle = '#d62d2d'; g.beginPath(); g.arc(0, -36, 7, 0, 7); g.fill(); g.restore(); }); return c; })();
frame(AX - 5.4, 2.7, -6.84, 3.2, 2.1, corkCanvas, 0, '#3a2416');
const [calC, calG] = cvs(400, 500); const calTex = P.tex(calC); let calKey = '';
function drawCal(txt, sub, shake) { const key = txt + '|' + sub; if (key === calKey) return; calKey = key; const g = calG; g.fillStyle = '#f5efe0'; g.fillRect(0, 0, 400, 500); g.fillStyle = '#b3262c'; g.fillRect(0, 0, 400, 130); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 64px Arial Black, Arial, sans-serif'; g.fillText(sub || 'KALENDER', 200, 68); g.fillStyle = '#1b1b24'; g.font = '900 150px Arial Black, Arial, sans-serif'; g.fillText(txt, 200, 300);
  g.strokeStyle = '#1b1b24'; g.lineWidth = 6; g.strokeRect(6, 6, 388, 488); for (let i = 0; i < 6; i++) { g.fillStyle = '#555'; g.beginPath(); g.arc(50 + i * 60, 14, 8, 0, 7); g.fill(); } calTex.needsUpdate = true; }
drawCal('1939', 'KALENDER');
const calMesh = (() => { const g = grp(AX + 2.8, 3.0, -6.84); mk(box(2.2, 2.7, 0.1), mat('#2a1c14'), 0, 0, 0, g); const p = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.5), new THREE.MeshBasicMaterial({ map: calTex, fog: true })); p.position.z = 0.06; g.add(p); return g; })();
mk(cyl(0.6, 0.6, 0.12, 24), mat('#e8e0c8'), AX + 5.6, 4.4, -6.8, world).rotation.x = Math.PI / 2;
{ const [c, g] = cvs(128, 128); g.fillStyle = '#f4efdc'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 6; g.stroke(); g.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50); g.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); g.stroke(); }
  g.lineWidth = 8; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 24); g.stroke(); g.beginPath(); g.moveTo(64, 64); g.lineTo(92, 78); g.stroke();
  const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: P.tex(c), fog: true })); cl.position.set(AX + 5.6, 4.4, -6.72); world.add(cl); }
// window with moon + blackout curtains (left wall)
mk(box(0.1, 2.8, 2.4), glowM('#3a5aa8'), AX - 8.86, 3.0, -2.0); mk(box(0.14, 0.12, 2.6), mat('#1a1410'), AX - 8.84, 4.45, -2.0); mk(box(0.14, 0.12, 2.6), mat('#1a1410'), AX - 8.84, 1.55, -2.0); mk(box(0.14, 2.9, 0.1), mat('#1a1410'), AX - 8.84, 3.0, -2.0);
mk(box(0.3, 3.3, 0.8), mat('#202a48'), AX - 8.75, 3.0, -3.45); mk(box(0.3, 3.3, 0.8), mat('#202a48'), AX - 8.75, 3.0, -0.55);
// filing cabinets (vault) + records desk
for (let i = 0; i < 4; i++) { const g = grp(AX + 3.0 + i * 1.25, 0, -6.45); mk(box(1.15, 2.3, 0.7), mat('#59705f'), 0, 1.15, 0, g, true); for (let k = 0; k < 4; k++) { mk(box(1.0, 0.5, 0.05), mat('#6b856f'), 0, 0.35 + k * 0.55, 0.36, g); mk(box(0.34, 0.07, 0.08), mat('#c9a23a'), 0, 0.42 + k * 0.55, 0.42, g); } }
const pedestal = tableAt(AX + 3.6, -5.2, 1.3, 0.9, 1.0, MT.woodDark);
// briefcase (hinged lid)
const caseG = grp(0, 0, 0); mk(box(0.85, 0.22, 0.58), mat('#7a4a22'), 0, 0.11, 0, caseG, true);
const caseLid = grp(0, 0.22, -0.29, caseG); mk(box(0.85, 0.12, 0.58), mat('#8a5528'), 0, 0.06, 0.29, caseLid, true);
for (const x of [-0.25, 0.25]) mk(box(0.1, 0.05, 0.04), mat('#d9b24a'), x, 0.04, 0.6, caseLid); mk(new THREE.TorusGeometry(0.12, 0.025, 6, 14, Math.PI), mat('#2a1a10'), 0, 0.15, 0.29, caseLid);
const caseDocs = mk(box(0.7, 0.05, 0.46), glowM('#f4efe0'), 0, 0.2, 0, caseG); caseG.visible = false;
// paper / letter (canvas with scribbles)
const [letC, lg] = cvs(512, 680); { lg.fillStyle = '#f6f0dc'; lg.fillRect(0, 0, 512, 680); lg.fillStyle = '#b3141c'; lg.font = '900 58px Arial Black, Arial, sans-serif'; lg.textAlign = 'center'; lg.fillText('RAHASIA', 256, 92); lg.strokeStyle = '#b3141c'; lg.lineWidth = 6; lg.strokeRect(70, 36, 372, 74);
  lg.strokeStyle = '#2a2a3a'; lg.lineWidth = 6; lg.lineCap = 'round'; const rr = P.rng(2); for (let i = 0; i < 12; i++) { lg.beginPath(); const y = 170 + i * 40; lg.moveTo(60, y); for (let x = 60; x < 450 - (i % 3) * 60; x += 24) lg.lineTo(x + 12, y + (rr() - 0.5) * 10); lg.stroke(); }
  lg.fillStyle = '#1b3a8a'; lg.font = '800 44px Arial, sans-serif'; lg.fillText('SERANGAN: YUNANI', 256, 620); }
const letterM = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(letC), side: THREE.DoubleSide })); letterM.visible = false; world.add(letterM);
// light bulb (idea)
const bulbG = grp(0, 0, 0); mk(sph(0.32), glowM('#fff6a8'), 0, 0, 0, bulbG); mk(cyl(0.14, 0.12, 0.22, 10), mat('#8a8a90'), 0, -0.38, 0, bulbG); bulbG.visible = false;
const bulbHalo = (() => { const [c, g] = cvs(128, 128); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return P.tex(c); })();
const halo = (color, size, parent = world) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: bulbHalo, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.scale.set(size, size, 1); m.userData.ndSkip = true; m.renderOrder = 5; parent.add(m); return m; };
const halos = []; const bulbH = halo('#fff2a0', 3.2, bulbG); halos.push(bulbH);
// tokens on the London map
const tokA = []; for (let i = 0; i < 8; i++) { const g = grp(0, 0, 0); if (i % 2) { mk(box(0.3, 0.1, 0.12), mat('#2b4aa8'), 0, 0.05, 0, g); mk(new THREE.ConeGeometry(0.07, 0.14, 6), mat('#2b4aa8'), 0.21, 0.05, 0, g).rotation.z = -Math.PI / 2; mk(box(0.1, 0.1, 0.1), mat('#e8e0d0'), -0.04, 0.14, 0, g); }
  else { mk(box(0.32, 0.03, 0.08), mat('#2b4aa8'), 0, 0.12, 0, g); mk(box(0.07, 0.03, 0.3), mat('#2b4aa8'), 0, 0.12, 0, g); mk(cyl(0.02, 0.02, 0.12, 6), mat('#ddd'), 0, 0.05, 0, g); } tokA.push(g); }
const tokGroupsA = tokA.map((g, i) => ({ g, from: [380 + i * 40, 520 + (i % 3) * 20], to: [120 + i * 60, 160 + (i * 37) % 300] }));

// ================= B: workshop (x 30) =================
room(BX, 14, 12, 5, MT.wallB, MT.floorB, '#7d9a92', 1.8);
tableAt(BX, -1.2, 3.8, 1.5, 0.95, mat('#7d8890'), mat('#6a747c'));
const opLamp = grp(BX, 3.7, -1.2); mk(cyl(0.03, 0.03, 3, 6), mat('#555'), 0, 1.5, 0, opLamp); mk(cyl(0.7, 0.9, 0.22, 20), mat('#dfe6ea'), 0, 0, 0, opLamp); mk(cyl(0.6, 0.6, 0.06, 20), glowM('#fff8e6'), 0, -0.13, 0, opLamp);
for (let r_ = 0; r_ < 3; r_++) { mk(box(5.5, 0.1, 0.5), mat('#6a5a46'), BX - 3.5, 1.8 + r_ * 0.9, -5.7); for (let k = 0; k < 9; k++) mk(cyl(0.12, 0.12, 0.3 + (k % 3) * 0.08, 10), mat(['#9fd2c0', '#e8c36a', '#d98a8a', '#a3b6e0'][(k + r_) % 4]), BX - 5.8 + k * 0.62, 1.98 + r_ * 0.9, -5.7); }
{ const rail = grp(BX + 4.6, 0, -4.8); mk(box(3.4, 0.08, 0.08), mat('#444'), 0, 2.3, 0, rail); for (const s of [-1, 1]) mk(box(0.08, 2.3, 0.08), mat('#444'), s * 1.7, 1.15, 0, rail);
  for (let i = 0; i < 4; i++) { const j = grp(-1.2 + i * 0.8, 1.7, 0, rail); mk(box(0.55, 0.8, 0.16), mat(['#8f8a52', '#8a864e', '#7c7a4a', '#9a9457'][i]), 0, 0, 0, j); mk(box(0.14, 0.7, 0.14), mat('#8a864e'), -0.36, 0, 0, j); mk(box(0.14, 0.7, 0.14), mat('#8a864e'), 0.36, 0, 0, j); mk(sph(0.05), mat('#e1c25a'), 0, 0.2, 0.1, j); } }
// dressing screen (folding panel) for the costume change
const screenB = grp(BX - 2.2, 0, -2.6); for (let i = 0; i < 3; i++) { const p = grp(-0.55 + i * 0.55, 0, 0, screenB); p.rotation.y = i === 1 ? 0.5 : -0.5; mk(box(0.54, 1.9, 0.05), mat(['#cdb88a', '#bfa874', '#cdb88a'][i]), 0, 0.95, 0, p, true); }
// ID card (canvas) + stamp
const idCanvas = (stamp) => { const [c, g] = cvs(512, 330); g.fillStyle = '#e9dcb4'; g.fillRect(0, 0, 512, 330); g.strokeStyle = '#5a4a28'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 320); g.fillStyle = '#1b3a6a'; g.fillRect(5, 5, 502, 64); g.fillStyle = '#fff'; g.font = '800 34px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('KARTU IDENTITAS PERWIRA', 256, 48);
  g.fillStyle = '#9aa7b8'; g.fillRect(28, 92, 140, 180); g.fillStyle = '#f6f2e8'; g.beginPath(); g.arc(98, 160, 40, 0, 7); g.fill(); g.fillStyle = '#6c7a52'; g.fillRect(48, 210, 100, 60); g.fillStyle = '#1b1b24'; g.textAlign = 'left'; g.font = '900 34px Arial Black, Arial, sans-serif'; g.fillText('MAYOR', 190, 130); g.fillText('WILLIAM MARTIN', 190, 178);
  g.font = '700 26px Arial, sans-serif'; g.fillText('Marinir Kerajaan', 190, 224); g.fillText('No. 148228', 190, 262); if (stamp) { g.save(); g.translate(360, 270); g.rotate(-0.25); g.strokeStyle = '#b3141c'; g.lineWidth = 8; g.beginPath(); g.ellipse(0, 0, 120, 44, 0, 0, 7); g.stroke(); g.fillStyle = '#b3141c'; g.textAlign = 'center'; g.font = '900 36px Arial Black, Arial, sans-serif'; g.fillText('RESMI', 0, 13); g.restore(); } return c; };
const idTex = [P.tex(idCanvas(false)), P.tex(idCanvas(true))];
const idMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), new THREE.MeshToonMaterial({ gradientMap: grad, map: idTex[0], side: THREE.DoubleSide })); idMesh.visible = false; world.add(idMesh);
const stampTool = grp(0, 0, 0); mk(cyl(0.13, 0.15, 0.1, 12), mat('#2a2a30'), 0, 0, 0, stampTool); mk(cyl(0.07, 0.07, 0.3, 10), mat('#8a2a2a'), 0, 0.2, 0, stampTool); mk(sph(0.1), mat('#8a2a2a'), 0, 0.38, 0, stampTool); stampTool.visible = false;

// ================= shared sea (night / day via light preset) =================
const waterU = { t: { value: 0 }, deep: { value: new THREE.Color('#0f1c3c') }, shal: { value: new THREE.Color('#2c4a86') }, glint: { value: new THREE.Color('#bcd0ff') } };
const waterMat = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...waterU }, fog: true,
  vertexShader: `#include <fog_pars_vertex>
    varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform float t; uniform vec3 deep, shal, glint; varying vec3 vW;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    void main(){ vec2 p = vW.xz*.22 + vec2(t*.07, t*.04);
      float n = noise(p)*.55 + noise(p*2.3+7.)*.3 + noise(p*5.1-t*.1)*.15;
      vec3 c = mix(deep, shal, .25 + .75*n);
      float cr = smoothstep(.66,.72,noise(p*3.4 + vec2(t*.15, 0.))); c = mix(c, glint, cr*.75);
      gl_FragColor = vec4(c,1.);
      #include <fog_fragment>
    }` });
const water = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1400), waterMat); water.rotation.x = -Math.PI / 2; water.position.set(400, SEA, 0); water.userData.nd = waterNd; scene.add(water);
const foamM = new THREE.MeshBasicMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.6, fog: true, depthWrite: false });
const ring = (rx_, rz, x, z, y = SEA + 0.03) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 28), foamM); m.rotation.x = -Math.PI / 2; m.scale.set(rx_, rz, 1); m.position.set(x, y, z); m.userData.ndSkip = true; world.add(m); return m; };
const ripples = []; for (let i = 0; i < 4; i++) ripples.push(ring(1, 1, 0, 0));

// ================= C: submarine + Spanish coast at night (x 80) =================
const subG = grp(CX, SEA, -8); { const hull = mk(sph(1, 24, 14), mat('#3a4a52'), 0, 0.1, 0, subG, true); hull.scale.set(7.2, 1.15, 1.3); const deckL = mk(box(10.5, 0.1, 1.4), mat('#222c32'), 0, 0.98, 0, subG, true); deckL.scale.set(0.9, 1, 0.6);
  const tw = mk(box(1.9, 1.5, 0.9), mat('#2f3e46'), 0.6, 1.7, 0, subG, true); mk(box(2.1, 0.12, 1.1), mat('#27343a'), 0.6, 2.5, 0, subG, true); mk(cyl(0.05, 0.05, 1.5, 8), mat('#171316'), 0.2, 3.2, 0, subG); mk(cyl(0.05, 0.05, 1.2, 8), mat('#171316'), 0.9, 3.1, 0, subG);
  mk(box(0.22, 0.2, 0.34), mat('#171316'), 0.2, 3.9, 0.12, subG); for (let i = 0; i < 4; i++) mk(sph(0.1), glowM('#ffd88a'), -0.1 + i * 0.5, 1.9, 0.46, subG);
  for (let i = -3; i <= 3; i++) mk(cyl(0.025, 0.025, 0.5, 5), mat('#171316'), 2.3 + i * 0.5, 1.15, 0.55, subG); mk(cyl(0.025, 0.025, 4, 5), mat('#171316'), 3.3, 1.4, 0.55, subG).rotation.z = Math.PI / 2;
  mk(box(0.1, 1.2, 1.6), mat('#2f3e46'), -6.4, 0.5, 0, subG); subG.userData.foam = ring(4.4, 1.2, 0, 0); subG.userData.foam.parent.remove(subG.userData.foam); subG.add(subG.userData.foam); subG.userData.foam.position.set(0, 0.08, 0); }
subG.visible = false;
const periG = grp(CX, SEA, -8); mk(cyl(0.07, 0.07, 3, 8), mat('#171316'), 0, 1.5, 0, periG); const periHead = mk(box(0.24, 0.22, 0.4), mat('#171316'), 0.06, 3.0, 0, periG); mk(sph(0.07), glowM('#8fd0ff'), 0.2, 3.0, 0, periG); periG.visible = false;
const wake = ring(1, 1, CX, -8);
const vestG = grp(0, 0, 0); { const l = mk(new THREE.CapsuleGeometry(0.13, 0.55, 4, 8), mat('#f2c230'), -0.14, 0, 0.12, vestG); l.rotation.z = 0.12; const r = mk(new THREE.CapsuleGeometry(0.13, 0.55, 4, 8), mat('#f2c230'), 0.14, 0, 0.12, vestG); r.rotation.z = -0.12; mk(box(0.5, 0.06, 0.04), mat('#171316'), 0, -0.05, 0.22, vestG); } vestG.visible = false;
// coast
mk(tbox(260, 0.5, 30, 4), MT.sand, CX, -0.25, -60); mk(tbox(260, 4, 36, 4), mat('#2c4636'), CX, 1.6, -94);
const foamStrip = mk(box(260, 0.02, 1.6), new THREE.MeshBasicMaterial({ color: '#dff0ff', transparent: true, opacity: 0.55, fog: true }), CX, 0.02, -45.6); foamStrip.userData.ndSkip = true;
const houses = []; for (let i = 0; i < 18; i++) { const x = CX - 60 + i * 7 + R_() * 2.5, z = -80 - R_() * 8, w = 3.5 + R_() * 2, h = 2.6 + R_() * 2.2, g = grp(x, 0, z); mk(box(w, h, 3.4), mat(['#d8c9a8', '#cdb98f', '#e2d6c0', '#bfa981'][i % 4]), 0, h / 2, 0, g); const rf = mk(new THREE.ConeGeometry(w * 0.78, 1.3, 4), mat('#9a4a34'), 0, h + 0.55, 0, g); rf.rotation.y = Math.PI / 4;
  for (let k = 0; k < 2; k++) mk(box(0.5, 0.7, 0.06), glowM(R_() > 0.25 ? '#ffd27a' : '#46506a'), -w * 0.22 + k * w * 0.44, h * 0.55, 1.72, g); houses.push(g); }
const lightH = grp(CX + 30, 0, -72); mk(cyl(1.0, 1.5, 9, 14), mat('#f0e8e0'), 0, 4.5, 0, lightH); mk(cyl(1.02, 1.1, 1.4, 14), mat('#b3262c'), 0, 6.0, 0, lightH); mk(cyl(1.0, 1.0, 1.1, 12), glowM('#fff0b0'), 0, 9.4, 0, lightH); mk(new THREE.ConeGeometry(1.3, 1, 12), mat('#b3262c'), 0, 10.4, 0, lightH);
const beamM = new THREE.MeshBasicMaterial({ color: '#fff2b8', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 40, 16, 1, true), beamM); beam.userData.ndSkip = true; beam.position.set(0, 9.4, 0); beam.geometry.translate(0, -20, 0); beam.geometry.rotateZ(Math.PI / 2); lightH.add(beam);
const pine = (x, z, s = 1) => { const g = grp(x, 0, z); mk(cyl(0.2 * s, 0.28 * s, 2.2 * s, 7), mat('#4a3322'), 0, 1.1 * s, 0, g); for (let i = 0; i < 3; i++) mk(new THREE.ConeGeometry((1.5 - i * 0.35) * s, 1.8 * s, 8), mat(['#2f5a3a', '#376b44', '#3f7a4c'][i]), 0, (2.4 + i * 1.0) * s, 0, g); return g; };
for (let i = 0; i < 16; i++) pine(CX - 70 + i * 9 + R_() * 4, -64 - R_() * 5, 0.9 + R_() * 0.6);
const bush = grp(CX - 6, 0, -49); for (let i = 0; i < 5; i++) mk(sph(0.8 + R_() * 0.3, 10, 8), mat(['#2f5a3a', '#376b44', '#2a4f34'][i % 3]), -1.2 + i * 0.6, 0.7 + (i % 2) * 0.2, (i % 2) * 0.2, bush, true);
const rocks = []; for (let i = 0; i < 10; i++) mk(new THREE.DodecahedronGeometry(0.4 + R_() * 0.5, 0), mat('#59606a'), CX - 40 + R_() * 80, 0.2, -47 - R_() * 6);

// ================= D: Sicily at dawn / day (x 300) =================
mk(tbox(260, 0.5, 34, 4), MT.sand, DX_, -0.25, -46); mk(tbox(260, 5, 40, 4), mat('#7aa64c'), DX_, 2.3, -83);
for (let i = 0; i < 7; i++) { const h = mk(sph(1, 16, 10), mat(['#7aa64c', '#86ad60', '#6f9a44'][i % 3]), DX_ - 80 + i * 28 + R_() * 8, 3.5, -105 - R_() * 14); h.scale.set(22 + R_() * 10, 14 + R_() * 10, 14); }
const etna = mk(new THREE.ConeGeometry(30, 34, 16), mat('#8a7a72'), DX_ + 55, 17, -150); mk(new THREE.ConeGeometry(8, 6, 14), mat('#d65a2a'), DX_ + 55, 34, -150);
const smokeP = []; for (let i = 0; i < 8; i++) { const s = mk(sph(1, 10, 8), mat('#e8e2da'), DX_ + 55, 40, -150); s.userData.ndSkip = true; smokeP.push(s); }
for (let i = 0; i < 12; i++) { const x = DX_ - 50 + i * 9 + R_() * 3, z = -78 - R_() * 8, w = 4 + R_() * 2, h = 3 + R_() * 2, g = grp(x, 0, z); mk(box(w, h, 4), mat(['#f1e4c8', '#ead7b4', '#f4ecd8'][i % 3]), 0, h / 2, 0, g); const rf = mk(new THREE.ConeGeometry(w * 0.8, 1.4, 4), mat('#c4542c'), 0, h + 0.6, 0, g); rf.rotation.y = Math.PI / 4; mk(box(0.8, 1.2, 0.06), mat('#5a3a24'), 0, 0.6, 2.03, g); }
{ const g = grp(DX_ + 20, 0, -80); mk(box(4, 9, 4), mat('#ece0c2'), 0, 4.5, 0, g); mk(new THREE.ConeGeometry(3, 3, 4), mat('#c4542c'), 0, 10.5, 0, g).rotation.y = Math.PI / 4; mk(box(1, 1.6, 0.1), mat('#2a2230'), 0, 7.5, 2.04, g); }
const palm = (x, z, s = 1) => { const g = grp(x, 0, z); mk(cyl(0.16 * s, 0.26 * s, 4.2 * s, 7), mat('#8a6a42'), 0, 2.1 * s, 0, g).rotation.z = 0.12; for (let i = 0; i < 7; i++) { const l = mk(new THREE.ConeGeometry(0.34 * s, 2.4 * s, 4), mat(i % 2 ? '#3f8a3c' : '#4c9a45'), Math.sin(i) * 0.3, 4.3 * s, Math.cos(i) * 0.3, g); l.rotation.set(Math.cos(i * 0.9) * 1.1, 0, -Math.sin(i * 0.9 * 1.0) * 1.1); l.position.y += 0.1; } return g; };
for (let i = 0; i < 10; i++) palm(DX_ - 55 + i * 12 + R_() * 4, -60 - R_() * 6, 0.9 + R_() * 0.5);
const bunker = grp(DX_ + 8, 0, -52); mk(box(5, 2.2, 3), mat('#8f918a'), 0, 1.1, 0, bunker, true); mk(box(3.6, 0.4, 0.1), mat('#171316'), 0, 1.4, 1.52, bunker); mk(box(5.4, 0.3, 3.4), mat('#a3a59d'), 0, 2.35, 0, bunker);
for (let i = 0; i < 14; i++) { mk(cyl(0.05, 0.05, 1.4, 5), mat('#4a3a2a'), DX_ - 20 + i * 3.2, 0.7, -48); } mk(box(45, 0.03, 0.03), mat('#2a2a2a'), DX_ + 1.5, 1.1, -48); mk(box(45, 0.03, 0.03), mat('#2a2a2a'), DX_ + 1.5, 0.6, -48);
const ship = (x, z, s, yaw) => { const g = grp(x, SEA, z); g.rotation.y = yaw; g.scale.setScalar(s); const hl = mk(box(16, 2.2, 3.4), mat('#7d8791'), 0, 0.6, 0, g, true); mk(new THREE.ConeGeometry(1.7, 3, 4), mat('#7d8791'), 9.4, 0.6, 0, g).rotation.set(0, Math.PI / 4, -Math.PI / 2); mk(box(15, 0.14, 3.1), mat('#59626a'), 0, 1.75, 0, g);
  mk(box(4, 2.2, 2.2), mat('#99a3ac'), -1, 3, 0, g, true); mk(box(2, 1.2, 1.6), mat('#99a3ac'), -1, 4.7, 0, g); mk(cyl(0.45, 0.5, 1.6, 8), mat('#3a434a'), -3.2, 3.4, 0, g); for (const x_ of [5.2, 3.2]) { mk(cyl(0.45, 0.5, 0.6, 10), mat('#59626a'), x_, 2.1, 0, g); mk(cyl(0.12, 0.12, 2.2, 6), mat('#2a3036'), x_ + 1.0, 2.3, 0, g).rotation.z = Math.PI / 2; } g.userData.s = s; return g; };
const fleet = [ship(DX_ - 50, 55, 1.4, 0.2), ship(DX_ - 10, 70, 1.8, -0.1), ship(DX_ + 40, 50, 1.3, 0.3), ship(DX_ + 80, 80, 1.6, 0.1), ship(DX_ + 120, 62, 1.2, -0.2)];
const craft = []; for (let i = 0; i < 4; i++) { const g = grp(DX_ - 8 + i * 6, SEA, 14); const hl = mk(box(2.6, 1.0, 5.6), mat('#6c7a62'), 0, 0.5, 0, g, true); mk(box(2.4, 0.1, 5.4), mat('#59664f'), 0, 1.02, 0, g); const ramp = grp(0, 0.9, -2.8, g); mk(box(2.4, 0.08, 1.7), mat('#59664f'), 0, 0, -0.8, ramp); ramp.rotation.x = 0.5; g.userData.ramp = ramp; craft.push(g); }
const [sgC] = [0]; const signCanvas = (txt, sub, bg, fg) => { const [c, g] = cvs(1024, 512); g.fillStyle = bg; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#2a1a10'; g.lineWidth = 22; g.strokeRect(11, 11, 1002, 490); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 150px Arial Black, Arial, sans-serif'; g.fillText(txt, 512, 200); g.font = '800 86px Arial, sans-serif'; g.fillText(sub, 512, 360); return c; };
const signD = grp(DX_ + 2, 0, -22); { mk(box(0.25, 3.6, 0.25), mat('#4a2f1e'), -3.3, 1.8, 0, signD, true); mk(box(0.25, 3.6, 0.25), mat('#4a2f1e'), 3.3, 1.8, 0, signD, true); mk(box(7.4, 3.2, 0.3), mat('#4a2f1e'), 0, 2.5, 0, signD, true);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 2.8), new THREE.MeshBasicMaterial({ map: P.tex(signCanvas('JULI 1943', 'SISILIA', '#d6c08a', '#2a1a10')) })); p.position.set(0, 2.5, 0.17); signD.add(p); } signD.visible = false; signD.rotation.y = Math.PI;

// ================= H: Greece (x 700) =================
mk(tbox(120, 0.6, 50, 4), mat('#b8a57a'), HX, -0.3, -10); mk(tbox(120, 6, 30, 4), mat('#7d8f4c'), HX, 2.7, -45); mk(tbox(120, 0.8, 14, 4), mat('#ece4d2'), HX, 6.4, -50);
for (let i = 0; i < 7; i++) { const g = grp(HX - 12 + i * 4, 6.8, -52); mk(cyl(0.9, 1.0, 0.4, 14), mat('#f1ead8'), 0, 0.2, 0, g); mk(cyl(0.7, 0.8, 6.6, 14), mat('#f4eedd'), 0, 3.7, 0, g, true); mk(box(2.0, 0.5, 2.0), mat('#f1ead8'), 0, 7.2, 0, g); } mk(box(28.6, 1.1, 2.4), mat('#e4dcc6'), HX, 15.2, -52);
for (let i = 0; i < 12; i++) { const g = grp(HX - 40 + i * 7 + R_() * 2, 0, -30 - R_() * 8); mk(cyl(0.18, 0.26, 1.8, 6), mat('#6a4e34'), 0, 0.9, 0, g); for (let k = 0; k < 3; k++) mk(sph(1.1 + R_() * 0.4, 8, 6), mat(['#8a9a5a', '#7d8f4c', '#97a868'][k]), (k - 1) * 0.7, 2.4 + (k % 2) * 0.5, 0, g); }
for (let i = 0; i < 6; i++) { const g = grp(HX - 40 + i * 14, 0, -22 - (i % 2) * 5); mk(box(4, 2.6, 3), mat('#f4f1ea'), 0, 1.3, 0, g); mk(box(0.9, 1.7, 0.06), mat('#2e6fb8'), 0, 0.85, 1.52, g); mk(box(4.2, 0.2, 3.2), mat('#2e6fb8'), 0, 2.7, 0, g); }
const tank = (x, z, yaw) => { const g = grp(x, 0, z); g.rotation.y = yaw; mk(box(3.2, 0.9, 1.9), mat('#6c7078'), 0, 0.75, 0, g, true); mk(box(3.5, 0.5, 0.5), mat('#3a3d42'), 0, 0.3, 0.95, g); mk(box(3.5, 0.5, 0.5), mat('#3a3d42'), 0, 0.3, -0.95, g); mk(box(1.6, 0.6, 1.4), mat('#7a7e86'), -0.1, 1.4, 0, g, true); mk(cyl(0.1, 0.1, 2.4, 8), mat('#3a3d42'), 1.4, 1.5, 0, g).rotation.z = Math.PI / 2; return g; };
const tanksH = [tank(HX - 16, -9, 0), tank(HX + 12, -13, 0)];

// ================= E: German office (x 400) =================
room(EX, 22, 15, 7, MT.wallE, MT.floorE, '#2a1608', 2.4);
{ const c = mk(new THREE.PlaneGeometry(9.5, 6.5), MT.carpet, EX, 0.02, -1.4); c.rotation.x = -Math.PI / 2; }
tableAt(EX, -2.0, 6.4, 3.0, 0.98, MT.woodDark); mapPlane(EX, -2.0, 1.06);
for (const dx of [-6.4, 0, 6.4]) { mk(box(2.4, 4.3, 0.1), glowM('#ffd9a0'), EX + dx, 3.7, -7.38); mk(box(2.6, 0.14, 0.16), mat('#1a0f08'), EX + dx, 5.9, -7.34); mk(box(2.6, 0.14, 0.16), mat('#1a0f08'), EX + dx, 1.5, -7.34); mk(box(0.1, 4.4, 0.16), mat('#1a0f08'), EX + dx, 3.7, -7.34); mk(box(2.6, 0.1, 0.16), mat('#1a0f08'), EX + dx, 3.7, -7.34); mk(box(0.14, 4.6, 0.2), mat('#1a0f08'), EX + dx - 1.25, 3.7, -7.34); mk(box(0.14, 4.6, 0.2), mat('#1a0f08'), EX + dx + 1.25, 3.7, -7.34); }
{ const ch = grp(EX, 5.4, -2.0); mk(new THREE.TorusGeometry(1.4, 0.08, 6, 24), mat('#b98f2a'), 0, 0, 0, ch).rotation.x = Math.PI / 2; mk(cyl(0.03, 0.03, 3, 6), mat('#222'), 0, 1.5, 0, ch); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mk(cyl(0.05, 0.05, 0.3, 6), mat('#f1ead0'), Math.cos(a) * 1.4, 0.2, Math.sin(a) * 1.4, ch); mk(sph(0.07, 8, 6), glowM('#ffd27a'), Math.cos(a) * 1.4, 0.42, Math.sin(a) * 1.4, ch); } }
for (let r_ = 0; r_ < 5; r_++) { mk(box(0.55, 0.1, 7), mat('#3a2412'), EX - 10.6, 1.0 + r_ * 1.05, -3.2); for (let k = 0; k < 26; k++) mk(box(0.34, 0.8 + (k % 4) * 0.08, 0.14), mat(['#6a1f1f', '#2a4a6a', '#3a5a3a', '#8a6a2a', '#4a2a5a'][(k + r_) % 5]), EX - 10.6, 1.5 + r_ * 1.05 - (0.1 - (k % 4) * 0.04), -6.4 + k * 0.255); }
{ const g = grp(EX + 4.6, 0, -5.2); mk(cyl(0.3, 0.4, 0.2, 10), mat('#2a1a10'), 0, 0.1, 0, g); mk(cyl(0.05, 0.05, 1.0, 6), mat('#8a6a2a'), 0, 0.7, 0, g); mk(sph(0.8, 16, 12), mat('#3f78b8'), 0, 1.7, 0, g, true); }
const paintC = (() => { const [c, g] = cvs(400, 260); const gr = g.createLinearGradient(0, 0, 0, 260); gr.addColorStop(0, '#d89a54'); gr.addColorStop(1, '#6a3a24'); g.fillStyle = gr; g.fillRect(0, 0, 400, 260); g.fillStyle = '#3a2218'; g.beginPath(); g.moveTo(0, 260); g.lineTo(120, 110); g.lineTo(200, 190); g.lineTo(290, 80); g.lineTo(400, 230); g.lineTo(400, 260); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(300, 70, 34, 0, 7); g.fill(); return c; })();
frame(EX + 3.2, 4.4, -7.3, 3.2, 2.1, paintC, 0, '#b98f2a'); frame(EX - 3.2, 4.4, -7.3, 3.2, 2.1, paintC, 0, '#b98f2a');
const tokG = []; for (let i = 0; i < 12; i++) { const g = grp(0, 0, 0); mk(box(0.34, 0.14, 0.2), mat('#6c7078'), 0, 0.09, 0, g); mk(box(0.16, 0.1, 0.14), mat('#80848c'), -0.02, 0.2, 0, g); mk(cyl(0.015, 0.015, 0.22, 5), mat('#3a3d42'), 0.16, 0.22, 0, g).rotation.z = Math.PI / 2; tokG.push(g); }
const tokGfrom = tokG.map((g, i) => [440 + (i % 4) * 30 + (i > 7 ? 20 : 0), 360 + Math.floor(i / 4) * 30]), tokGto = tokG.map((g, i) => [670 + (i % 4) * 24, 330 + Math.floor(i / 4) * 24]);

// ================= F: night street (x 600) =================
mk(tbox(46, 0.3, 28, 3), MT.cobble, FX, -0.15, -1); mk(tbox(46, 8, 0.6, 3), MT.brick, FX, 4, -8); mk(tbox(0.6, 8, 28, 3), MT.brick, FX - 23, 4, -1); mk(tbox(0.6, 8, 28, 3), MT.brick, FX + 23, 4, -1);
const poster = (x, y, txt, bg, fg, w = 1.6, h = 2.2, rot = 0) => frame(FX + x, y, -7.66, w, h, labelCanvas(txt, 256, 340, bg, fg, 46, 900), rot, '#2a1a10');
poster(-6, 3.4, 'PERANG', '#d9c28a', '#8a1c1c'); poster(-3.6, 3.0, 'HEMAT', '#cfd8c0', '#1b3a6a', 1.4, 1.9, 0.04); poster(6, 3.5, 'WASPADA', '#e8d6a0', '#2a2a30', 1.6, 2.2, -0.03);
{ const g = grp(FX + 3.4, 0, -4.2); mk(cyl(0.1, 0.16, 4.6, 8), mat('#232a2e'), 0, 2.3, 0, g, true); mk(cyl(0.2, 0.2, 0.3, 8), mat('#232a2e'), 0, 0.15, 0, g); mk(box(0.18, 0.18, 0.18), mat('#232a2e'), 0, 4.75, 0, g); }
const lanternM = new THREE.MeshBasicMaterial({ color: '#ffe0a0' }); mk(box(0.5, 0.64, 0.5), lanternM, FX + 3.4, 4.45, -4.2); mk(new THREE.ConeGeometry(0.45, 0.4, 4), mat('#232a2e'), FX + 3.4, 4.95, -4.2).rotation.y = Math.PI / 4;
const lampHalo = halo('#ffd890', 3.4, world); lampHalo.position.set(FX + 3.4, 4.45, -4.2); halos.push(lampHalo);
{ const g = grp(FX - 0.6, 0, -4.2); mk(box(2.8, 0.1, 0.75), MT.wood, 0, 0.58, 0.05, g, true); mk(box(2.8, 0.5, 0.08), MT.wood, 0, 1.0, -0.3, g, true); for (const s of [-1, 1]) { mk(box(0.1, 0.6, 0.7), mat('#232a2e'), s * 1.3, 0.3, 0.05, g); mk(box(0.1, 1.2, 0.08), mat('#232a2e'), s * 1.3, 0.6, -0.3, g); } }
mk(cyl(0.45, 0.4, 1.0, 12), mat('#4a5258'), FX - 6.5, 0.5, -5.4, world, true); mk(cyl(0.5, 0.5, 0.1, 12), mat('#2a3036'), FX - 6.5, 1.04, -5.4); mk(box(1.1, 0.9, 0.9), MT.wood, FX + 7.2, 0.45, -5.6, world, true); mk(box(0.9, 0.7, 0.8), MT.wood, FX + 8.1, 0.35, -5.2, world, true);
const nameCanvas = (() => { const [c, g] = cvs(1024, 512); g.fillStyle = '#243a30'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#8a6a3a'; g.lineWidth = 26; g.strokeRect(13, 13, 998, 486); g.fillStyle = '#f4f1e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 150px Arial Black, Arial, sans-serif'; g.fillText('GLYNDWR', 512, 190); g.fillText('MICHAEL', 512, 345); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 6; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(80 + i * 150, 440); g.lineTo(150 + i * 150, 456); g.stroke(); } return c; })();
const signF = grp(FX - 0.4, 0, -1.4); { mk(box(0.14, 2.6, 0.14), mat('#4a2f1e'), -1.45, 1.3, 0, signF, true); mk(box(0.14, 2.6, 0.14), mat('#4a2f1e'), 1.45, 1.3, 0, signF, true); const p = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.55), new THREE.MeshBasicMaterial({ map: P.tex(nameCanvas) })); p.position.set(0, 2.1, 0.1); signF.add(p); mk(box(3.3, 1.7, 0.12), mat('#4a2f1e'), 0, 2.1, 0, signF, true); } signF.visible = false;
const paperC = (() => { const [c, g] = cvs(320, 420); g.fillStyle = '#d8d2bd'; g.fillRect(0, 0, 320, 420); g.fillStyle = '#2a2a30'; g.textAlign = 'center'; g.font = '900 52px Arial Black, Arial, sans-serif'; g.fillText('KABAR', 160, 62); g.fillRect(20, 76, 280, 5); g.fillStyle = '#4a4a52'; for (let i = 0; i < 14; i++) g.fillRect(24, 100 + i * 22, 140 + ((i * 37) % 130), 8); g.fillStyle = '#6a6a72'; g.fillRect(200, 100, 96, 80); return c; })();
const paperM = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.5), new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(paperC), side: THREE.DoubleSide })); paperM.visible = false; world.add(paperM);
const folderG = grp(0, 0, 0); { mk(box(1.0, 0.07, 1.3), mat('#c9a96a'), 0, 0, 0, folderG, true); const fc = (() => { const [c, g] = cvs(512, 640); g.fillStyle = '#d4b574'; g.fillRect(0, 0, 512, 640); g.strokeStyle = '#7a5a2a'; g.lineWidth = 8; g.strokeRect(12, 12, 488, 616); g.fillStyle = '#2a1a10'; g.textAlign = 'center'; g.font = '900 54px Arial Black, Arial, sans-serif'; g.fillText('BERKAS', 256, 100); g.font = '800 46px Arial, sans-serif'; g.fillText('GLYNDWR', 256, 300); g.fillText('MICHAEL', 256, 366); return c; })();
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 1.18), new THREE.MeshBasicMaterial({ map: P.tex(fc) })); p.rotation.x = -Math.PI / 2; p.position.y = 0.05; folderG.add(p);
  const bar1 = mk(box(0.8, 0.02, 0.17), glowM('#0a0a0e'), 0, 0.07, 0.0, folderG), bar2 = mk(box(0.8, 0.02, 0.17), glowM('#0a0a0e'), 0, 0.07, 0.2, folderG); folderG.userData.bars = [bar1, bar2];
  const rc = (() => { const [c, g] = cvs(512, 200); g.clearRect(0, 0, 512, 200); g.save(); g.translate(256, 100); g.rotate(-0.12); g.strokeStyle = '#b3141c'; g.lineWidth = 14; g.strokeRect(-220, -64, 440, 128); g.fillStyle = '#b3141c'; g.font = '900 96px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RAHASIA', 0, 6); g.restore(); return c; })();
  const st = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.35), new THREE.MeshBasicMaterial({ map: P.tex(rc), transparent: true })); st.rotation.x = -Math.PI / 2; st.position.set(0, 0.075, -0.3); folderG.add(st); folderG.userData.stamp = st; st.visible = false; folderG.userData.stampTool = null; } folderG.visible = false;
const stamp2 = grp(0, 0, 0); mk(cyl(0.2, 0.22, 0.12, 14), mat('#2a2a30'), 0, 0, 0, stamp2); mk(cyl(0.08, 0.08, 0.4, 10), mat('#8a2a2a'), 0, 0.26, 0, stamp2); mk(sph(0.14), mat('#8a2a2a'), 0, 0.5, 0, stamp2); stamp2.visible = false;
const spotCone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 6, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); spotCone.geometry.translate(0, -3, 0); spotCone.userData.ndSkip = true; spotCone.visible = false; world.add(spotCone);
const qC = (() => { const [c, g] = cvs(256, 256); g.fillStyle = '#ffffff'; g.font = '900 230px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 22; g.strokeStyle = '#171316'; g.strokeText('?', 128, 138); g.fillText('?', 128, 138); return c; })();
const qM = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: P.tex(qC), transparent: true, depthWrite: false })); qM.visible = false; qM.renderOrder = 6; world.add(qM);

// ================= G: cemetery at dusk (x 640) =================
mk(tbox(64, 0.3, 44, 3), MT.grass, GX, -0.15, -10); mk(tbox(2.4, 0.04, 30, 2), mat('#a89c84'), GX, 0.02, 4);
const stoneM = toon({ color: '#d4d8dc' }), graveG = grp(GX, 0, -5);
mk(box(2.4, 0.4, 1.2), mat('#7d8387'), 0, 0.2, 0, graveG, true); mk(box(1.7, 2.1, 0.36), stoneM, 0, 1.45, 0, graveG, true); const arch = mk(cyl(0.85, 0.85, 0.36, 20), stoneM, 0, 2.5, 0, graveG, true); arch.rotation.x = Math.PI / 2;
const faceMat = (draw, tr = true, additive = false) => { const [c, g] = cvs(512, 640); draw(g); return new THREE.MeshBasicMaterial({ map: P.tex(c), transparent: tr, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 1, fog: true }); };
const mkFace = (m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.0), m); p.position.set(0, 1.7, 0.2); graveG.add(p); p.userData.ndSkip = true; p.renderOrder = 3; return p; };
const gBase = mkFace(faceMat((g) => { g.strokeStyle = 'rgba(40,44,52,.85)'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 90); g.lineTo(256, 250); g.moveTo(190, 150); g.lineTo(322, 150); g.stroke(); }));
const gFake = mkFace(faceMat((g) => { g.fillStyle = 'rgba(40,44,52,.9)'; g.textAlign = 'center'; g.font = '900 64px Arial Black, Arial, sans-serif'; g.fillText('MAYOR', 256, 360); g.font = '900 52px Arial Black, Arial, sans-serif'; g.fillText('WILLIAM', 256, 430); g.fillText('MARTIN', 256, 490); }));
const gReal = mkFace(faceMat((g) => { g.fillStyle = '#ffd98a'; g.textAlign = 'center'; g.shadowColor = '#ffb84a'; g.shadowBlur = 24; g.font = '900 60px Arial Black, Arial, sans-serif'; g.fillText('GLYNDWR', 256, 360); g.fillText('MICHAEL', 256, 430); g.font = '800 34px Arial, sans-serif'; g.fillText('pahlawan tanpa nama', 256, 500); }, true, false));
const gQ = (() => { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: P.tex(qC), transparent: true, depthWrite: false, fog: true })); p.position.set(0, 1.9, 0.26); graveG.add(p); p.renderOrder = 4; p.userData.ndSkip = true; return p; })();
const gCap = grp(0.1, 0, 0.5, graveG); mk(cyl(0.34, 0.34, 0.16, 16), mat('#6c7a52'), 0, 0.5, 0, gCap); mk(cyl(0.36, 0.36, 0.04, 16), mat('#2a2a30'), 0, 0.42, 0, gCap); mk(box(0.42, 0.02, 0.28), mat('#2a2a30'), 0, 0.43, 0.3, gCap); gCap.position.set(0.4, 0.4, 0.55); gCap.visible = false;
for (let i = 0; i < 14; i++) { const a = R_() * Math.PI * 2, r = 0.8 + R_() * 0.7; mk(sph(0.1, 8, 6), mat(['#d6362f', '#f2c230', '#f4f1e6'][i % 3]), -0.2 + Math.cos(a) * r * 1.2, 0.22 + R_() * 0.1, 0.9 + Math.sin(a) * 0.3, graveG); mk(cyl(0.012, 0.012, 0.2, 4), mat('#3f7a3c'), -0.2 + Math.cos(a) * r * 1.2, 0.12, 0.9 + Math.sin(a) * 0.3, graveG); }
for (let row = 0; row < 3; row++) for (let i = 0; i < 12; i++) { const g = grp(GX - 22 + i * 4 + (row % 2) * 2, 0, -14 - row * 5); mk(box(0.12, 1.1, 0.12), mat('#e8e2d2'), 0, 0.55, 0, g, true); mk(box(0.7, 0.12, 0.12), mat('#e8e2d2'), 0, 0.8, 0, g, true); }
const cypress = (x, z, s = 1) => { const g = grp(x, 0, z); mk(new THREE.ConeGeometry(1.0 * s, 7 * s, 8), mat('#2c4a34'), 0, 3.5 * s, 0, g, true); mk(cyl(0.15 * s, 0.2 * s, 0.8 * s, 6), mat('#4a3322'), 0, 0.4 * s, 0, g); return g; };
[-12, -8, 7, 11, -17, 15, -23, 21].forEach((x, i) => cypress(GX + x, -9 - (i % 3) * 3 - (i > 3 ? 8 : 0), 1 + (i % 3) * 0.2));
const ghostFlowerLight = halo('#ffd890', 3.4, graveG); ghostFlowerLight.position.set(0, 1.9, 0.4); halos.push(ghostFlowerLight);

// ----- lights moved by the story -----
const lampL = new THREE.PointLight('#ffcf80', 0, 18, 1.5); scene.add(lampL); const fillL = new THREE.PointLight('#a8c4ff', 0, 14, 1.8); scene.add(fillL);

// ----- particles (dust / snow / spray / sparks) around the camera -----
const PN = 340, pm = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, fog: true }), PN);
pm.userData.ndSkip = true; pm.frustumCulled = false; scene.add(pm);
const PD = Array.from({ length: PN }, () => ({ x: R_(), y: R_(), z: R_(), s: 0.4 + R_() * 0.9, ph: R_() * 6 }));
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function partFrame(f, cam, Pt) {
  if (!Pt || !Pt.n) { pm.visible = false; return; } pm.visible = true; pm.material.color.set(Pt.c || '#ffffff'); pm.material.opacity = Pt.a ?? 0.7;
  const BOX = Pt.box || 16, wr = (v) => ((v % BOX) + BOX) % BOX;
  for (let i = 0; i < PN; i++) { const d = PD[i]; if (i >= Pt.n) { _s.setScalar(0); _p.set(0, -999, 0); } else {
    _p.set(wr(d.x * BOX + f * (Pt.vx || 0) + Math.sin(f * 0.03 + d.ph) * (Pt.sway || 0) - cam.position.x) - BOX / 2 + cam.position.x, wr(d.y * BOX + f * (Pt.vy || 0) - cam.position.y) - BOX / 2 + cam.position.y, wr(d.z * BOX - cam.position.z) - BOX / 2 + cam.position.z); _s.setScalar((Pt.size || 0.03) * d.s); }
    _m4.compose(_p, _q, _s); pm.setMatrixAt(i, _m4); }
  pm.instanceMatrix.needsUpdate = true;
}

const cl01 = (x) => Math.max(0, Math.min(1, x)), sm01 = (t) => { t = cl01(t); return t * t * (3 - 2 * t); };
const setP = (o, p) => { if (p) o.position.set(p[0], p[1], p[2]); };
const WORLD = {
  light(L) { waterU.deep.value.set(L.waterDeep || '#0f1c3c'); waterU.shal.value.set(L.waterShal || '#2c4a86'); waterU.glint.value.set(L.glint || '#bcd0ff'); },
  state(S, f, L) {
    waterU.t.value = f / 30;
    // map + calendar
    drawMap(S.map || { real: 0, fake: 0, x: 0 }); if (S.cal) drawCal(S.cal.txt, S.cal.sub);
    // lights
    const lp = S.lamp; if (lp) { setP(lampL, lp.pos); lampL.intensity = lp.I; lampL.color.set(lp.col || '#ffcf80'); if (lp.dist) lampL.distance = lp.dist; } else lampL.intensity = 0;
    const fl = S.fill; if (fl) { setP(fillL, fl.pos); fillL.intensity = fl.I; fillL.color.set(fl.col || '#a8c4ff'); } else fillL.intensity = 0;
    // bulb
    const bu = S.bulb; bulbG.visible = !!(bu && bu.k > 0.01); if (bulbG.visible) { setP(bulbG, bu.pos); bulbG.scale.setScalar(bu.k); bulbH.material.opacity = 0.5 + 0.5 * Math.sin(f * 0.9); }
    // briefcase, letter, id card, stamp
    const cs = S.case; caseG.visible = !!(cs && cs.on); if (caseG.visible) { setP(caseG, cs.pos); caseG.rotation.y = cs.rot || 0; caseLid.rotation.x = -(cs.open || 0) * 1.9; caseDocs.visible = (cs.docs ?? 0) > 0; caseDocs.position.y = 0.12 + 0.1 * (cs.docs ?? 0); }
    const le = S.letter; letterM.visible = !!(le && le.on); if (letterM.visible) { setP(letterM, le.pos); letterM.rotation.set(le.rot[0], le.rot[1], le.rot[2]); letterM.scale.set(le.s * (le.w ?? 1), le.s * (le.h ?? 1), 1); }
    const id = S.idc; idMesh.visible = !!(id && id.on); if (idMesh.visible) { setP(idMesh, id.pos); idMesh.rotation.set(id.rot[0], id.rot[1], id.rot[2]); idMesh.scale.setScalar(id.s); idMesh.material.map = idTex[id.stamp ? 1 : 0]; }
    const st = S.stampT; stampTool.visible = !!(st && st.on); if (stampTool.visible) setP(stampTool, st.pos);
    // submarine, periscope, body vest, ripples
    const sb = S.sub; subG.visible = !!(sb && sb.on); if (subG.visible) { subG.position.set(sb.pos[0], SEA + (sb.dy || 0) + Math.sin(f * 0.05) * 0.06, sb.pos[2]); subG.rotation.set(0, sb.yaw || 0, Math.sin(f * 0.04) * 0.012 + (sb.roll || 0)); }
    const pe = S.peri; periG.visible = !!(pe && pe.on); wake.visible = periG.visible; if (periG.visible) { periG.position.set(pe.pos[0], SEA - 3 + 3 * pe.h, pe.pos[2]); periG.rotation.y = pe.yaw || 0; wake.position.set(pe.pos[0], SEA + 0.04, pe.pos[2]); wake.scale.set(0.5 + pe.h * 0.9, 0.5 + pe.h * 0.9, 1); }
    const vs = S.vest; vestG.visible = !!(vs && vs.on); if (vestG.visible) { setP(vestG, vs.pos); vestG.rotation.z = vs.rz || 0; }
    const rp = S.rip; ripples.forEach((m, i) => { if (!rp) { m.visible = false; return; } const ph = (f - rp.t0 - i * 14) / 46; m.visible = ph > 0 && ph < 1; if (m.visible) { m.position.set(rp.x, SEA + 0.04, rp.z); const s = 0.25 + ph * 2.6; m.scale.set(s, s, 1); } });
    // tokens, signs, folder, spotlight, question mark, grave
    tokGroupsA.forEach((t, i) => { const p = sm01((S.tokAk || 0) * 1.5 - i * 0.1), px = t.from[0] + (t.to[0] - t.from[0]) * p, py = t.from[1] + (t.to[1] - t.from[1]) * p; const q = mp(AX, -1.5, 1.04, px, py); t.g.position.set(q[0], q[1] + Math.sin(p * Math.PI) * 0.1, q[2]); t.g.rotation.y = Math.atan2(t.to[1] - t.from[1], t.to[0] - t.from[0]) * -1; });
    tokG.forEach((g, i) => { const p = sm01((S.tokG || 0) * 1.7 - i * 0.07), a = tokGfrom[i], b = tokGto[i], q = mp(EX, -2.0, 1.06, a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p); g.position.set(q[0], q[1] + Math.sin(p * Math.PI) * 0.18, q[2]); g.rotation.y = -0.1; });
    signD.visible = !!(S.signD && S.signD.k > 0.01); if (signD.visible) { const k = S.signD.k; signD.scale.setScalar(k); signD.position.y = (1 - Math.min(1, k)) * -2; }
    signF.visible = !!(S.signF && S.signF.k > 0.01); if (signF.visible) { const k = S.signF.k; signF.scale.setScalar(k); }
    const fo = S.folder; folderG.visible = !!(fo && fo.on); if (folderG.visible) { setP(folderG, fo.pos); folderG.rotation.y = fo.rot || 0; folderG.userData.bars.forEach((b, i) => { const k = cl01((fo.bars || 0) * 2 - i * 0.7); b.scale.x = Math.max(0.001, k); b.position.x = -0.4 + 0.4 * k; }); folderG.userData.stamp.visible = (fo.stamp || 0) > 0.01; }
    const s2 = S.stamp2; stamp2.visible = !!(s2 && s2.on); if (stamp2.visible) setP(stamp2, s2.pos);
    const sp = S.spot; spotCone.visible = !!(sp && sp.on); if (spotCone.visible) { setP(spotCone, sp.pos); spotCone.material.opacity = 0.2 * sp.k; }
    const q = S.q; qM.visible = !!(q && q.on); if (qM.visible) { setP(qM, q.pos); qM.scale.setScalar(q.s); }
    const pp = S.paper; paperM.visible = !!(pp && pp.on); if (paperM.visible) { setP(paperM, pp.pos); paperM.rotation.z = pp.rz || 0; paperM.scale.setScalar(pp.s || 1); }
    const gr = S.grave || { fake: 1, real: 0, q: 0, cap: 0 }; gFake.material.opacity = gr.fake; gReal.material.opacity = gr.real; gQ.material.opacity = gr.q; gQ.scale.setScalar(0.6 + gr.q * 0.4); gCap.visible = !!gr.cap; ghostFlowerLight.visible = gr.real > 0.02; ghostFlowerLight.material.opacity = gr.real * 0.8;
    lanternM.color.set('#ffe0a0').multiplyScalar(S.lanternK ?? 1); lampHalo.visible = (S.lanternK ?? 1) > 0.05; lampHalo.material.opacity = (S.lanternK ?? 1) * 0.9;
    // ambient motion: lighthouse beam, foam, ships, craft, smoke, tanks
    beam.rotation.y = f * 0.035; foamStrip.material.opacity = 0.4 + 0.2 * Math.sin(f * 0.07); foamStrip.position.z = -45.6 + Math.sin(f * 0.05) * 0.5;
    houses.forEach((g, i) => { g.visible = true; });
    fleet.forEach((g, i) => { g.position.y = SEA + 0.06 * Math.sin(f * 0.04 + i * 2); g.rotation.z = 0.01 * Math.sin(f * 0.03 + i); });
    const ck = S.craft || { k: 0, ramp: 0 }; craft.forEach((g, i) => { const k = sm01(ck.k * 1.2 - i * 0.04); g.position.z = 30 + i * 3 + (-42 - 30 - i * 2) * k; g.position.y = SEA + 0.05 * Math.sin(f * 0.12 + i); g.rotation.z = 0.02 * Math.sin(f * 0.09 + i); g.userData.ramp.rotation.x = 0.5 - 0.85 * sm01(ck.ramp * 1.3 - i * 0.1); g.visible = !!S.craftOn; });
    smokeP.forEach((m, i) => { const t = ((f * 0.04 + i * 3.7) % 30) / 30; m.position.set(DX_ + 55 + Math.sin(f * 0.01 + i) * 3 + t * 8, 40 + t * 22, -150); m.scale.setScalar(3 + t * 9); m.material.opacity = 1; });
    partFrame(f, camera, S.part);
  },
  frame(f, cam, L) { for (const h of halos) { h.quaternion.copy(cam.quaternion); } qM.quaternion.copy(cam.quaternion); },
};

// ---------- cards ----------
const CW = 1200, CH = 2000, CM = 2.25; // canvas px, card height in metres (design 600x1000 -> 2.25 m)
const cardGeo = new THREE.PlaneGeometry(CM * 0.6, CM); cardGeo.translate(0, CM / 2 - CM * 0.025, 0);
const blobTex = P.tex(P.radial('20,14,30', 0.6));
const cardG = { keyDir: { value: new THREE.Vector3(0.2, 0.9, 0.4) }, keyCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, amb: { value: new THREE.Color(0.8, 0.8, 0.8) }, rimCol: { value: new THREE.Color(0.3, 0.4, 0.6) }, bounceCol: { value: new THREE.Color(0.1, 0.2, 0.3) }, volK: { value: 2.4 } };
// A card is flat art, but it is LIT: a fake bulging normal (round in the middle, leaning out at the sides) catches the scene light,
// a rim light traces the edge that faces the light, and the feet are darkened a little. That is what makes 2D art sit inside 3D light.
function makeCardMat(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: tex }, tint: { value: new THREE.Color('#ffffff') }, alpha: { value: 1 }, texel: { value: new THREE.Vector2(1 / CW, 1 / CH) }, ...cardG },
    fog: true, transparent: true, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint, keyDir, keyCol, amb, rimCol, bounceCol; uniform vec2 texel; uniform float alpha, volK; varying vec2 vUv;
      #include <fog_pars_fragment>
      float A(vec2 uv, float b){ return texture2D(map, uv, b).a; }
      void main(){
        vec4 t = texture2D(map, vUv); if (t.a < .02) discard;
        // INFLATED normal: the blurred alpha is a puffy height field, so heads read as spheres, bodies as pillows, limbs as tubes
        vec2 g = vec2(0.);
        for (int i = 0; i < 3; i++) {
          float b = 3.2 + float(i)*1.7; vec2 o = texel * pow(2., b) * .75; float w = 1. - float(i)*.22;
          g += w * vec2(A(vUv + vec2(o.x, 0.), b) - A(vUv - vec2(o.x, 0.), b), A(vUv + vec2(0., o.y), b) - A(vUv - vec2(0., o.y), b));
        }
        vec3 n = normalize(vec3(-g*volK, 1.));
        n = normalize(n + vec3((vUv.x-.5)*.35, (vUv.y-.5)*.12, 0.));   // gentle global roundness
        vec3 L = normalize(keyDir);
        float wrap = clamp(dot(n, L)*.5 + .5, 0., 1.); wrap = wrap*wrap*(3. - 2.*wrap);
        vec3 shade = mix(amb*.52*vec3(.86,.93,1.1), amb + keyCol, wrap);          // cool shadow side, warm key side
        shade += bounceCol*max(-n.y, 0.)*.35;                                       // light bounced up from the world below
        float lum = dot(t.rgb, vec3(.299,.587,.114));
        float spec = pow(max(dot(n, normalize(L + vec3(0.,0.,1.))), 0.), 38.) * .5 * smoothstep(.35, .9, lum);   // glossy highlight on pale/painted parts only
        float fres = pow(1. - clamp(n.z, 0., 1.), 2.2);
        float side = max(dot(normalize(n.xy + vec2(1e-4)), normalize(L.xy + vec2(1e-4))), 0.);
        vec3 rim = rimCol * fres * (.35 + .9*side);
        vec3 c = t.rgb*shade*tint + (rim + keyCol*spec) * smoothstep(0., .3, t.a);
        c *= mix(.78, 1., smoothstep(.0, .1, vUv.y));
        gl_FragColor = vec4(c, t.a*alpha);
      #include <fog_fragment>
      }` });
}
class Card {
  constructor(scale = 1) {
    [this.c, this.g] = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return [c, c.getContext('2d')]; })();
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mat = makeCardMat(this.t);
    this.mesh = new THREE.Mesh(cardGeo, this.mat); this.mesh.userData.nd = cardNd(this.t); this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.t, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.userData.ndSkip = true; this.blob.renderOrder = 1;
    scene.add(this.mesh); scene.add(this.blob); this.key = ''; this.mesh.visible = this.blob.visible = false;
  }
  draw(key, fn) {
    if (key === this.key) return; this.key = key;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.setTransform(CW / 600, 0, 0, CH / 1000, 0, 0);
    const p = new T.Pen(g); fn(p); this.t.needsUpdate = true;
  }
}
const cards = []; const getCard = (i) => cards[i] || (cards[i] = new Card());

// ---------- render targets & post ----------
const rtColor = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const rtNd = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const rtSub = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const fs = (mat) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(fsGeo, mat)); return s; };
const inkU = { col: { value: rtColor.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, px: { value: 1.6 }, fogCol: { value: new THREE.Color() },
  sat: { value: 1.08 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.22 }, flash: { value: 0 }, aoK: { value: 0.55 }, aoR: { value: 26 * SC }, aces: { value: 0.55 } };
const inkScene = fs(new THREE.ShaderMaterial({ uniforms: inkU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D col, nd; uniform vec2 res; uniform float px, sat, vig, flash, aoK, aoR, aces; uniform vec3 fogCol, lift, gain; varying vec2 vUv;
  float edgeAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); if (dot(c.rgb,c.rgb) < .01) return 0.; float d = c.a; vec3 n = c.rgb*2.-1.;
    float e = 0.; float rr = r * clamp(7./d, .62, 1.25);
    for (int i=0;i<16;i++){ float a = float(i)*.785398 + (i>7 ? .39 : 0.); float k = i>7 ? .5 : 1.;
      vec2 o = vec2(cos(a), sin(a))*rr*k/res; vec4 s = texture2D(nd, uv+o);
      float ds = s.a; bool card = dot(s.rgb,s.rgb) < .01;
      if (card && ds > 0.) continue;            // character cards: never outlined by the world ink
      if (card) ds = 1e4;                        // sky
      vec3 ns = s.rgb*2.-1.;
      e = max(e, smoothstep(.006, .02, (ds - d)/d));                           // depth jump, near side only
      if (!card && abs(ds-d)/d < .06) e = max(e, smoothstep(.88, .72, dot(n, ns)) * .9); // crease
    }
    return e * (1. - smoothstep(140., 520., d)*.8);
  }
  float aoAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); float d = c.a; if (d <= 0.) return 0.;
    float occ = 0.;
    for (int i=0;i<12;i++){ float fi = float(i); float a = fi*2.39996; float rr = (.25 + fract(fi*.618))*r*clamp(6./d, .5, 2.2);
      float ds = texture2D(nd, uv + vec2(cos(a), sin(a))*rr/res).a; if (ds <= 0.) continue;
      float dz = d - ds;   // > 0: the neighbour is closer to the camera than this pixel, so it shades it
      occ += smoothstep(.03, .25, dz) * (1. - smoothstep(.8, 2.6, dz)); }
    return occ/12.; }
  vec3 acesF(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
  void main(){
    vec3 c = texture2D(col, vUv).rgb;
    c *= 1. - aoK*aoAt(vUv, aoR);
    float e = edgeAt(vUv, px);
    c = mix(c, vec3(.008,.014,.03), e*.6);
    if (flash < -0.5) c = vec3(e);
    float l = dot(c, vec3(.299,.587,.114)); c = mix(vec3(l), c, sat);
    c = c*gain + lift; c = mix(clamp(c,0.,1.), acesF(c*1.12), aces); c = clamp(c, 0., 1.); c = mix(c, c*c*(3.-2.*c), .26);
    vec2 q = vUv-.5; c *= 1. - vig*dot(q*vec2(1.,.75), q*vec2(1.,.75))*2.2;
    c = mix(c, vec3(1.), flash);
    gl_FragColor = vec4(c,1.); }` }));
const dofU = { src: { value: rtInk.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cinf: { value: 0 }, near: { value: 1 }, bloomR: { value: 20 * SC } };
const dofScene = fs(new THREE.ShaderMaterial({ uniforms: dofU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D src, nd; uniform vec2 res; uniform float focus, cinf, near, bloomR; varying vec2 vUv;
  float coc(vec2 uv){ float d = texture2D(nd, uv).a; if (d <= 0.) d = 2000.; float k = 1. - focus/d; return k > 0. ? cinf*k : min(-k*cinf*near, cinf*1.4); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void main(){
    float c0 = coc(vUv); vec3 col;
    if (cinf < .5 || c0 < .6 * (cinf/max(cinf,1.))) { col = texture2D(src, vUv).rgb; }
    else {
      vec3 acc = vec3(0.); float wsum = 0.;
      for (int i=0;i<48;i++){ float fi = float(i); float r = sqrt((fi+.5)/48.); float a = fi*2.39996;
        vec2 o = vec2(cos(a), sin(a))*r*c0/res; float cs = coc(vUv+o);
        float w = smoothstep(r*c0-1.5, r*c0+.5, cs + .5);
        acc += texture2D(src, vUv+o).rgb*w; wsum += w; }
      col = acc/max(wsum,1e-3);
    }
    // bloom: soft halo around bright things (lamp, glow creatures, sunlit surface)
    vec3 bl = vec3(0.);
    for (int i=0;i<24;i++){ float fi = float(i); float r = sqrt((fi+.5)/24.); float a = fi*2.39996 + 1.3;
      vec3 s = texture2D(src, vUv + vec2(cos(a), sin(a))*r*bloomR*(1.+fi*.12)/res).rgb; bl += max(s - vec3(.62), 0.); }
    col += bl/24.*1.15;
    gl_FragColor = vec4(col, 1.); }` }));
// final copy with sRGB handled by the renderer output (we render to screen with linear->sRGB in the shader chunk)
dofScene.children[0].material.toneMapped = false;

// ---------- per-frame state ----------
const tmpV = new THREE.Vector3();

// ---------- rain (camera-attached streaks; on when the light preset has rain > 0) ----------
const RAIN_N = 190, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAIN_N * 6 * 3);
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0.3, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide });
const rainMesh = new THREE.Mesh(rainGeo, rainMat); rainMesh.frustumCulled = false; rainMesh.renderOrder = 999; rainMesh.visible = false;
rainMesh.userData.ndSkip = true; camera.add(rainMesh); scene.add(camera);
const rr = rng_(5), RAIN = Array.from({ length: RAIN_N }, () => ({ x: rr(), y: rr(), z: 1.2 + rr() * 5.5, sp: 0.8 + rr() * 0.6, ln: 0.35 + rr() * 0.5 }));
function rainFrame(f, k) {
  rainMesh.visible = k > 0; if (!k) return; rainMat.opacity = 0.3 * Math.min(1, k);
  let o = 0;
  for (const d of RAIN) {
    const hw = d.z * Math.tan(rx(20)) * 0.5625 * 1.15, hh = d.z * Math.tan(rx(20)) * 1.15;
    const x = (d.x * 2 - 1) * hw, y = (((d.y - f * 0.045 * d.sp) % 1 + 1) % 1 * 2 - 1) * hh, w = 0.0016 * d.z, l = d.ln, sl = 0.06 * l;
    const v = [[x, y, -d.z], [x + w, y, -d.z], [x + sl, y - l, -d.z], [x + w, y, -d.z], [x + w + sl, y - l, -d.z], [x + sl, y - l, -d.z]];
    for (const p of v) { rainPos[o++] = p[0]; rainPos[o++] = p[1]; rainPos[o++] = p[2]; }
  }
  rainGeo.attributes.position.needsUpdate = true;
}
function rng_(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function applyLight(L, f) {
  hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemi;
  sun.color.set(L.sun); sun.intensity = L.sunI;
  scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
  skyU.top.value.set(L.skyTop); skyU.bot.value.set(L.skyBot || L.skyHor); skyU.hor.value.set(L.skyHor); skyU.sunCol.value.set(L.sunDisc || '#000'); skyU.sunSize.value = L.sunSize || 0;
  inkU.sat.value = L.sat; inkU.gain.value.set(L.gain || '#ffffff'); inkU.lift.value.set(L.lift || '#000000');
  if (WORLD.light) WORLD.light(L);
}
function placeSun(L, focus) {
  // sun direction from azimuth/elevation in world space
  const az = rx(L.az), el = rx(L.el); tmpV.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  skyU.sunDir.value.copy(tmpV);
  sun.position.copy(focus).addScaledVector(tmpV, 80); sun.target.position.copy(focus);
  const ext = L.shadowExt || 30, sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
}

// ---------- true 3D characters (story.chars3dAt(f) -> [{id, spec, ...state}]) ----------
const chars = new Map(), charCtx = { toon: (c) => toon({ color: c }), grad, drawFace: T.faceDraw };
const chars3dAt = ST.chars3dAt || (() => []);
function drawChars(list, f) {
  for (const c of chars.values()) c.group.visible = false;
  for (const a of list) {
    let c = chars.get(a.id); if (!c) { c = makeChar(charCtx, a.spec); scene.add(c.group); chars.set(a.id, c); }
    c.group.visible = true; c.apply({ ...a, f });
  }
}
function drawActors(list, cam) {
  cards.forEach((c) => { c.mesh.visible = c.blob.visible = false; });
  list.forEach((a, i) => {
    const c = getCard(i);
    c.draw(a.key, a.draw);
    c.mesh.visible = true; c.mesh.position.set(a.x, a.y, a.z);
    const s = a.s || 1; c.mesh.scale.set(s * (a.flip ? -1 : 1), s, s);
    c.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z - a.z) + (a.yaw || 0), a.roll || 0);
    c.mat.uniforms.tint.value.set(a.tint || '#ffffff'); c.mat.uniforms.alpha.value = a.alpha ?? 1;
    c.mesh.castShadow = a.shadow !== false;
    c.mesh.renderOrder = a.order || 2;
    if (a.blob !== false && a.y < DECK + 0.5) { c.blob.visible = true; c.blob.position.set(a.x, (a.ground ?? DECK) + 0.02, a.z); c.blob.scale.set(0.95 * s, 0.6 * s, 1); }
  });
}


const swapForNd = (on) => {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      o.userData.mat0 = o.material;
      if (o.userData.ndSkip) { o.userData.vis0 = o.visible; o.visible = false; return; }
      if (o === sky || o.userData.sky) { o.userData.vis0 = o.visible; o.visible = false; return; }
      o.material = o.userData.nd || ndMat;
    } else {
      o.material = o.userData.mat0; if (o.userData.vis0 !== undefined) { o.visible = o.userData.vis0; delete o.userData.vis0; }
    }
  });
};

function renderOne(f) {
  const S = shotAt(Math.round(f)), L = lightFor(S, f), C = camAt(f);
  blitU.maskR.value = C.mask || 0;   // camAt may return mask: 0.42 = binocular/porthole circle (radius in screen-height units)
  applyLight(L, f);
  camera.position.set(...C.pos); camera.up.set(0, 1, 0); camera.lookAt(...C.look); camera.rotateZ(rx(C.roll || 0));
  camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const W_ = worldAt(f); if (WORLD.state) WORLD.state(W_, f, L);
  placeSun(L, new THREE.Vector3(...(C.shadowAt || C.look)));
  { // light for the 2D cards: key = sun, ambient = sky, rim = sky/fog colour (per light preset, overridable with L.rim/L.rimK)
    const sd = skyU.sunDir.value.clone().transformDirection(camera.matrixWorldInverse); cardG.keyDir.value.copy(sd);
    const amb = 0.7 + 0.2 * Math.min(1, L.hemi); cardG.amb.value.setRGB(amb, amb, amb).lerp(new THREE.Color(L.sky), 0.18);
    cardG.keyCol.value.set(L.sun).multiplyScalar(0.12 + 0.12 * Math.min(2, L.sunI));
    cardG.rimCol.value.set(L.rim || L.sky).multiplyScalar(L.rimK ?? 0.6);
    cardG.bounceCol.value.set(L.ground).multiplyScalar(0.9); cardG.volK.value = L.vol ?? 2.4;
  }
  drawActors([...actorsAt(f, T), ...fxAt(f, T)], camera);
  drawChars(chars3dAt(f), f);
  rainFrame(f, L.rain || 0);
  if (WORLD.frame) WORLD.frame(f, camera, L);
  sky.position.copy(camera.position);
  for (const c of clouds) c.quaternion.copy(camera.quaternion);
  // pass A: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  // pass B: normal + depth
  const fog = scene.fog; scene.fog = null; const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
  const rv_ = rainMesh.visible; rainMesh.visible = false;
  swapForNd(true); renderer.setRenderTarget(rtNd); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); swapForNd(false); rainMesh.visible = rv_;
  scene.fog = fog; renderer.shadowMap.enabled = sm; renderer.shadowMap.autoUpdate = true;
  if (window.DEBUG_ND) { const dm = new THREE.MeshBasicMaterial({ map: rtNd.texture }); const ds = fs(dm); renderer.setRenderTarget(null); renderer.render(ds, fsCam); return true; }
  // ink + grade
  const D = dofAt(f);
  inkU.px.value = 2.0 * SC; inkU.aoK.value = L.ao ?? 0.55; inkU.aces.value = L.aces ?? 0.55; inkU.flash.value = window.DEBUG_E ? -1 : (C.flash || 0); inkU.vig.value = L.vig ?? 0.22;
  renderer.setRenderTarget(rtInk); renderer.render(inkScene, fsCam);
  // lens
  dofU.focus.value = D.focus; dofU.cinf.value = D.cinf * SC; dofU.near.value = D.near ?? 1;
  renderer.setRenderTarget(rtSub); renderer.render(dofScene, fsCam);
  return true;
}
// motion blur: render MB sub-frames spread over half a frame of time and average them (MB=1 = off). Also gives smoother edges.
const MBN = Math.max(1, Math.round(window.MB || 1)), SHUT = 0.55;
const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsVert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const accU = { src: { value: rtSub.texture }, w: { value: 1 } };
const accScene = fs(new THREE.ShaderMaterial({ uniforms: accU, vertexShader: fsVert, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D src; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(src, vUv).rgb*w, 1.); }` }));
const blitU = { src: { value: rtSub.texture }, maskR: { value: 0 }, aspect: { value: W / H } };
const blitMat = new THREE.ShaderMaterial({ uniforms: blitU, vertexShader: fsVert, toneMapped: false,
  fragmentShader: `uniform sampler2D src; uniform float maskR, aspect; varying vec2 vUv; float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c = texture2D(src, vUv).rgb;
      if (maskR > 0.) { float r = length((vUv - .5)*vec2(aspect, 1.)); float m = smoothstep(maskR, maskR - .006, r); float rim = smoothstep(maskR - .035, maskR - .006, r); c = c*m*(1. - rim*.6); }   // framing device: binocular / porthole circle
      vec4 o = linearToOutputTexel(vec4(c, 1.)); o.rgb += (hash(gl_FragCoord.xy) - .5) / 255.; gl_FragColor = o; }` });
const blitScene = fs(blitMat);
window.renderFrame = (f) => {
  if (MBN === 1) { renderOne(f); blitU.src.value = rtSub.texture; renderer.setRenderTarget(null); renderer.render(blitScene, fsCam); return true; }
  renderer.setRenderTarget(rtAcc); renderer.setClearColor(0x000000, 1); renderer.clear();
  for (let i = 0; i < MBN; i++) {
    renderOne(f + ((i + 0.5) / MBN - 0.5) * SHUT);
    accU.w.value = 1 / MBN; renderer.autoClear = false; renderer.setRenderTarget(rtAcc); renderer.render(accScene, fsCam); renderer.autoClear = true;
  }
  blitU.src.value = rtAcc.texture; renderer.setRenderTarget(null); renderer.render(blitScene, fsCam); return true;
};
window.TOTAL = TOTAL;
window.ready = true;

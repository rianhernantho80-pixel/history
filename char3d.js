// char3d.js - true 3D, jointed toon characters (big round head, bean torso, stick-style limbs, gloved hands).
// The face is the same expressive face as the 2D cast (16 expressions, gaze, blink, lip-sync) painted on a decal that
// sits on the head sphere, so the face turns with the head and reads from any camera angle.
// Everything is a pure function of the frame: apply(state) sets every joint, nothing depends on previous frames.
import * as THREE from './lib/three.module.js';

const R_HEAD = 0.37, TORSO_Y = 0.58, LEG = 0.29, ARM = 0.27;

// ---- arm poses: th = swing out from the body, ph = swing forward(-)/back(+), el = elbow bend (negative = forearm folds forward/up)
export const ARM3D = {
  hang: { th: 0.12, ph: 0.0, el: -0.12 },
  point: { th: 1.25, ph: -0.15, el: -0.12 },
  pointDown: { th: 0.75, ph: -0.35, el: -0.1 },
  up: { th: 2.55, ph: -0.05, el: -0.25 },
  wave: { th: 2.25, ph: -0.1, el: -0.7 },
  hip: { th: 0.7, ph: 0.0, el: -1.75 },
  temple: { th: 0.95, ph: -0.35, el: -2.55 },
  reach: { th: 0.3, ph: -1.45, el: -0.15 },
  cheek: { th: 0.95, ph: -0.55, el: -2.5 },
  thumb: { th: 0.55, ph: -0.95, el: -1.45 },
  belly: { th: -0.1, ph: -0.7, el: -2.0 },
  cross: { th: -0.35, ph: -0.6, el: -2.3 },
  lift: { th: 0.9, ph: -0.9, el: -1.2 },
  shield: { th: 0.35, ph: -1.1, el: -1.6 },
};
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// ease with overshoot and settle: the secret of non-stiff motion (anticipation is the small negative dip at the start)
export const easeBack = (u, k = 1.35) => { u = clamp(u); const c3 = k + 1, v = u - 1; return 1 + c3 * v * v * v + k * v * v; };
// blend from pose A to pose B, t = frames since the change, dur = frames to arrive. f/side only used for the wave wiggle.
export function poseBlend(nameA, nameB, t, dur = 12, f = 0, side = 1) {
  const A = ARM3D[nameA] || ARM3D.hang, B = ARM3D[nameB] || ARM3D.hang, e = easeBack(t / dur);
  const o = { th: lerp(A.th, B.th, e), ph: lerp(A.ph, B.ph, e), el: lerp(A.el, B.el, e) };
  if (nameB === 'wave') o.el += Math.sin(f * 0.55 + (side > 0 ? 0 : 1.5)) * 0.38 * clamp(t / dur);
  return o;
}

function limb(THREE_, len, r0, r1, mat) {
  const g = new THREE_.CylinderGeometry(r0, r1, len, 10, 1); g.translate(0, -len / 2, 0);
  const m = new THREE_.Mesh(g, mat); m.castShadow = false; return m;
}
const ball = (r, mat, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.scale.set(sx, sy, sz); return m; };

// planar-projected spherical cap that carries the face texture
function faceCapGeometry(R, S) {
  const g = new THREE.SphereGeometry(R * 1.004, 56, 40, Math.PI / 2 - 1.05, 2.1, Math.PI / 2 - 1.05, 2.1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * S), 0.5 + p.getY(i) / (2 * S));
  return g;
}

export function makeChar(ctx, spec = {}) {
  const sp = { shirt: '#e0b030', head: '#fffefa', glove: '#fffefa', boot: '#1d1d24', suit: false, tanks: false, helmet: 'none', lamp: false, hat: 'none', hatColor: '#3a4a6a', mustache: null, stripe: null, ...spec };
  const lit = [];   // character materials get a soft self-light so the cast stays readable in any scene (tinted per shot)
  const toon = (col) => { const m = ctx.toon(col); m.emissive = new THREE.Color(col).multiplyScalar(0.42); lit.push({ m, base: new THREE.Color(col).multiplyScalar(0.42) }); return m; };
  const ink = new THREE.MeshBasicMaterial({ color: '#171316' });
  const shirtM = toon(sp.shirt), headM = toon(sp.head), gloveM = toon(sp.glove), bootM = toon(sp.boot);
  const limbM = sp.suit ? toon(sp.shirt) : ink;
  const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = TORSO_Y; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  // torso (bean shirt) + reflective bands
  const tm = ball(0.2, shirtM, 1.0, 1.62, 0.84); tm.position.y = 0.3; torso.add(tm);
  if (sp.suit || sp.stripe) for (const y of [0.2, 0.31]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 28), toon(sp.stripe || '#e4ebe6')); b.rotation.x = Math.PI / 2; b.position.y = y; b.scale.set(1, 0.84, 1); torso.add(b); }
  // neck + head
  const neck = new THREE.Group(); neck.position.y = 0.58; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.3; neck.add(head);
  head.add(ball(R_HEAD, headM));
  // face decal
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.anisotropy = 4;
  const faceM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const face = new THREE.Mesh(faceCapGeometry(R_HEAD, 0.3), faceM); face.userData.ndSkip = true; face.renderOrder = 3; head.add(face);
  // headgear
  if (sp.mustache) { const m = ball(0.07, toon(sp.mustache), 1.9, 0.5, 0.5); m.position.set(0, -0.1, R_HEAD * 0.94); head.add(m); }
  if (sp.hat === 'cap') { const c = new THREE.Mesh(new THREE.SphereGeometry(R_HEAD * 1.03, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), toon(sp.hatColor)); head.add(c); const br = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20, 1, false, -0.9, 1.8), toon(sp.hatColor)); br.position.set(0, 0.12, R_HEAD * 0.9); br.scale.set(1, 1, 1.2); head.add(br); }
  if (sp.hat === 'helmet') { const c = new THREE.Mesh(new THREE.SphereGeometry(R_HEAD * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), toon(sp.hatColor)); head.add(c); const rim = new THREE.Mesh(new THREE.TorusGeometry(R_HEAD * 0.98, 0.025, 8, 28), toon(sp.hatColor)); rim.rotation.x = Math.PI / 2; rim.position.y = R_HEAD * 0.19; head.add(rim); }
  let lens = null;
  if (sp.helmet === 'glass') {
    const glassM = new THREE.MeshToonMaterial({ gradientMap: ctx.grad, color: '#b0e8ff', transparent: true, opacity: 0.17, depthWrite: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R_HEAD * 1.17, 36, 24), glassM); dome.renderOrder = 4; head.add(dome);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(R_HEAD * 1.178, 24, 12, 4.2, 0.9, 0.55, 0.7), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false })); hl.userData.ndSkip = true; hl.renderOrder = 5; head.add(hl);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R_HEAD * 0.98, 0.045, 10, 36), toon('#aab5bd')); ring.rotation.x = Math.PI / 2; ring.position.y = -R_HEAD * 0.80; ring.scale.set(1, 1, 0.9); head.add(ring);
  }
  if (sp.lamp) {
    const hs = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.095, 0.12), toon('#e9b923')); hs.position.set(0, R_HEAD * 1.1, 0.07); head.add(hs);
    lens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), new THREE.MeshBasicMaterial({ color: '#5b646b' })); lens.position.set(0, R_HEAD * 1.1, 0.135); head.add(lens);
  }
  // tanks on the back
  if (sp.tanks) for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 16), toon('#cfd6dc')); t.position.set(sx * 0.115, 0.3, -0.2); torso.add(t);
    const cap = ball(0.085, toon('#cfd6dc'), 1, 0.7, 1); cap.position.set(sx * 0.115, 0.66, -0.2); torso.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0875, 0.0875, 0.09, 16), toon('#f2c230')); band.position.set(sx * 0.115, 0.45, -0.2); torso.add(band);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8), toon('#3b434b')); valve.position.set(sx * 0.115, 0.74, -0.2); torso.add(valve);
  }
  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.2, 0.5, 0); torso.add(sh);
    const rA = sp.suit ? 0.045 : 0.024;
    sh.add(limb(THREE, ARM, rA, rA, limbM)); sh.add(ball(rA * 1.1, limbM));
    const el = new THREE.Group(); el.position.y = -ARM; sh.add(el); el.add(ball(rA * 1.1, limbM)); el.add(limb(THREE, ARM, rA, rA * 0.95, limbM));
    const hand = new THREE.Group(); hand.position.y = -ARM; el.add(hand);
    const palm = ball(0.075, gloveM, 1, 1.1, 0.85); palm.position.y = -0.05; hand.add(palm);
    const th = ball(0.034, gloveM); th.position.set(-s * 0.07, -0.03, 0.02); hand.add(th);
    for (let k = 0; k < 3; k++) { const fg = limb(THREE, 0.05, 0.016, 0.014, gloveM); fg.position.set((k - 1) * 0.04, -0.1, 0); fg.rotation.z = (k - 1) * 0.18; hand.add(fg); }
    arms.push({ s, sh, el });
  }
  // legs
  const legs = [];
  for (const s of [-1, 1]) {
    const hp = new THREE.Group(); hp.position.set(s * 0.1, 0, 0); hips.add(hp);
    const rL = sp.suit ? 0.05 : 0.026, lm = sp.suit ? toon(sp.shirt) : ink;
    hp.add(limb(THREE, LEG, rL, rL, lm));
    const kn = new THREE.Group(); kn.position.y = -LEG; hp.add(kn); kn.add(ball(rL * 1.1, lm)); kn.add(limb(THREE, LEG, rL, rL * 0.95, lm));
    const boot = ball(0.1, bootM, 0.95, 0.62, 1.55); boot.position.set(0, -LEG - 0.01, 0.05); kn.add(boot);
    legs.push({ s, hp, kn });
  }
  const fill = new THREE.PointLight('#a8c8ff', 0, 11, 1.5); fill.position.set(0.7, 1.5, 2.4); root.add(fill);
  root.traverse((o) => { if (o.isMesh) o.castShadow = false; });

  let faceKey = '';
  function paint(st) {
    const key = [st.expr, st.exprB, st.mix, st.look, st.lookY, st.blink, st.talk].join('|');
    if (key === faceKey) return; faceKey = key;
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 512, 512);
    const k = 512 / 340; g.setTransform(k, 0, 0, k, 256 - 300 * k, 256 - 215 * k);
    ctx.drawFace(g, st.expr || 'neutral', st.look || 0, st.blink || 0, { lookY: st.lookY || 0, exprB: st.exprB, mix: st.mix, talk: st.talk || 0 });
    tex.needsUpdate = true;
  }
  // state: {pos,yaw,s,lean,roll, head:{yaw,pitch,roll}, armL,armR:{th,ph,el}, step,amp, f, face:{...}, lampOn, tint, fill}
  function apply(st) {
    const f = st.f || 0, br = Math.sin(f * 0.115);
    root.position.set(...st.pos); root.rotation.set(0, st.yaw || 0, 0); root.scale.setScalar(st.s || 1);
    hips.position.y = TORSO_Y + 0.012 * br + (st.bob || 0);
    torso.rotation.set((st.lean || 0) + 0.02 * br, 0, (st.roll || 0) + Math.sin(f * 0.047) * 0.03);
    torso.children[0].scale.y = 1.62 * (1 + 0.012 * br);
    const H = st.head || {}; head.rotation.set(H.pitch || 0, H.yaw || 0, H.roll || 0); neck.rotation.set(-(st.lean || 0) * 0.5, 0, -(st.roll || 0) * 0.5);
    for (const a of arms) {
      const P = a.s > 0 ? st.armR : st.armL; const p = P || ARM3D.hang;
      const sway = Math.sin(f * 0.09 + a.s) * 0.025;
      a.sh.rotation.set(p.ph + sway * 0.6, 0, a.s * (p.th + sway)); a.el.rotation.set(p.el, 0, 0);
    }
    const ph = (st.step || 0) * Math.PI * 2, amp = st.amp ?? 0.15;
    for (const l of legs) { const q = Math.sin(ph + (l.s > 0 ? 0 : Math.PI)); l.hp.rotation.set(q * amp, 0, l.s * 0.05); l.kn.rotation.set(Math.max(0, -q) * amp * 1.3 + 0.06, 0, 0); }
    paint(st.face || {});
    faceM.color.set(st.tint || '#ffffff'); const tc = new THREE.Color(st.tint || '#ffffff'); for (const e of lit) e.m.emissive.copy(e.base).multiply(tc);
    if (lens) lens.material.color.set(st.lampOn ? '#fffbd2' : '#5b646b');
    fill.intensity = st.fill || 0;
  }
  return { group: root, apply };
}

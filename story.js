// "Operasi Mincemeat" - shot plan timed to voice.mp3 (117.63 s, 30 fps = 3529 frames). See work/PLAN.md.
export const FPS = 30, TOTAL = 3529;
const A = 0, B = 30, C = 80, D = 300, E = 400, F = 600, G = 640, H = 700;
const DEF = [
  ['h1', 0, 59], ['h2', 60, 172], ['s3', 173, 248], ['s4', 249, 340], ['s5', 341, 447], ['s6', 448, 509], ['s7', 510, 640], ['s8', 641, 716], ['s9', 717, 842], ['s10', 843, 959],
  ['s11', 960, 1066], ['s12a', 1067, 1160], ['s12b', 1161, 1247], ['s13', 1248, 1371], ['s14', 1372, 1513], ['s15', 1514, 1564], ['s16', 1565, 1591], ['s17a', 1592, 1660], ['s17b', 1661, 1743],
  ['s18', 1744, 1835], ['s19', 1836, 1912], ['s20', 1913, 1980], ['s21', 1981, 2086], ['s22a', 2087, 2175], ['s22b', 2176, 2288], ['s23', 2289, 2415], ['s24', 2416, 2540], ['s25', 2541, 2632],
  ['s26', 2633, 2757], ['s27', 2758, 2921], ['s28', 2922, 2982], ['s29', 2983, 3092], ['s30', 3093, 3224], ['s31', 3225, 3284], ['s32', 3285, 3358], ['s33', 3359, 3528],
];
export const SHOTS = DEF.map(([id, a, b]) => ({ id, a, b }));
export const shotAt = (f) => { const r = Math.round(f); return SHOTS.find((s) => r >= s.a && r <= s.b) || SHOTS[SHOTS.length - 1]; };

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ramp = (f, a, b) => clamp((f - a) / (b - a));
const q = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const blinkAt = (f, seed) => { const per = 38 + (seed * 17) % 31, ph = (f + seed * 13) % per; return ph < 2 ? 0.5 : ph < 4 ? 1 : 0; };
const back = (t, s = 1.7) => { t = clamp(t) - 1; return t * t * ((s + 1) * t + s) + 1; };   // overshoot then settle (pop-ins)

// ---------- lights: three moods only. warm (German office, dusk at the grave) | night (London, sea, street) | day (Sicily, Greece) ----------
export const LIGHTS = {
  warm: { az: 70, el: 34, sky: '#ffd8b0', ground: '#4a2e1c', hemi: 0.95, sun: '#ffc48a', sunI: 0.9, fog: '#2a1a10', fogNear: 40, fogFar: 220, skyTop: '#2a2236', skyHor: '#b0703e', skyBot: '#1a1210', sat: 1.12, gain: '#fff1de', vig: 0.36, shadowExt: 22, tint: '#fff3e4', rim: '#ffb070', rimK: 0.8, ao: 0.55, aces: 0.5, waterDeep: '#3a4a68', waterShal: '#b88a6a', glint: '#ffe0b0' },
  night: { az: 70, el: 40, sky: '#6a7ab8', ground: '#22263c', hemi: 0.85, sun: '#a9bcff', sunI: 0.7, fog: '#10162e', fogNear: 50, fogFar: 380, skyTop: '#070c24', skyHor: '#22306a', skyBot: '#060a18', sunDisc: '#e8eeff', sunSize: 0.0035, sat: 1.05, gain: '#dfe6ff', vig: 0.38, shadowExt: 22, tint: '#e6ecff', rim: '#8aa8ff', rimK: 0.85, ao: 0.6, aces: 0.5, waterDeep: '#0c1838', waterShal: '#2a4a86', glint: '#c4d6ff' },
  day: { az: 40, el: 36, sky: '#cfe0f6', ground: '#8a8262', hemi: 1.1, sun: '#fff1dc', sunI: 2.4, fog: '#d8e8f6', fogNear: 90, fogFar: 900, skyTop: '#3f80d4', skyHor: '#cfe3f6', skyBot: '#7aa8d0', sunDisc: '#fff6d8', sunSize: 0.004, sat: 1.14, gain: '#ffffff', vig: 0.22, shadowExt: 30, tint: '#ffffff', rim: '#fff0d0', rimK: 0.55, ao: 0.5, aces: 0.5, waterDeep: '#1f78a0', waterShal: '#58c0d4', glint: '#f2fbff' },
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], t)).toString(16).padStart(2, '0')).join('');
const AREA = { h1: 'E', h2: 'E', s3: 'E', s9: 'E', s21: 'E', s22a: 'E', s11: 'B', s12a: 'B', s12b: 'B', s16: 'C', s17a: 'C', s17b: 'C', s18: 'C', s19: 'C', s20: 'C', s22b: 'H', s23: 'D', s24: 'D', s25: 'D', s26: 'F', s27: 'F', s28: 'F', s29: 'F', s31: 'G', s32: 'G', s33: 'G' };
export const lightFor = (S, f) => {
  const ar = AREA[S.id] || 'A';
  let L;
  if (ar === 'E') { L = { ...LIGHTS.warm }; L.hemi = 0.9; L.sunI = 0.8; }
  else if (ar === 'D' || ar === 'H') { L = { ...LIGHTS.day }; if (ar === 'H') { L.az = 120; L.el = 40; } }
  else if (ar === 'G') { L = { ...LIGHTS.warm }; L.az = -80; L.el = 12; L.sunI = 1.5; L.sun = '#ffb070'; L.sunDisc = '#ffe2a8'; L.sunSize = 0.006; L.skyTop = '#3c3560'; L.skyHor = '#ff9a5a'; L.fog = '#7a4a40'; L.fogNear = 18; L.fogFar = 120; L.hemi = 0.8; L.ground = '#3a2a2a'; L.sky = '#e0a8a0'; }
  else { L = { ...LIGHTS.night }; }
  if (ar === 'C') { L.az = -78; L.el = 17; L.sunI = 1.3; L.hemi = 0.9; L.fog = '#101a3a'; L.fogNear = 40; L.fogFar = 260; L.skyHor = '#2a3a78'; }
  if (ar === 'B') { L.gain = '#c8d4d8'; L.hemi = 0.5; L.sky = '#d6efe6'; L.sunI = 0.3; L.fogFar = 300; }
  if (ar === 'A') { L.sunI = 0.45; L.hemi = 0.8; L.fogNear = 60; L.fogFar = 300; }
  if (ar === 'F') { L.fogNear = 24; L.fogFar = 90; L.fog = '#0e1630'; L.hemi = 0.7; L.sunI = 0.35; if (S.id === 's26') { L.hemi = 0.16; L.sunI = 0.06; L.fogNear = 8; L.fogFar = 48; } }
  if (S.id === 's8') { L.hemi *= 0.8; }
  if (S.id === 's33') { const k = smooth(ramp(f, 3500, 3527)); L.gain = mixHex('#fff1de', '#000000', k); L.vig = lerp(0.36, 0.7, k); L.hemi = lerp(0.8, 1.05, smooth(ramp(f, 3380, 3440))); }
  return L;
};

// ---------- cameras: absolute keys {f,pos,look,fov,roll}, smootherstep glides; two keys 1 frame apart = a hard cut ----------
const k = (f, pos, look, fov, roll = 0) => ({ f, pos, look, fov, roll });
const CAMS = {
  h1: [k(0, [E + 0.12, 1.74, -2.0], [E, 1.68, -3.9], 19, 7), k(59, [E + 1.9, 2.0, 0.7], [E - 0.2, 1.55, -3.9], 38, -3)],
  h2: [k(60, [E - 2.8, 1.25, 1.0], [E + 0.6, 1.6, -3.9], 40, 5), k(118, [E - 0.5, 1.6, -0.2], [E + 0.3, 1.62, -3.9], 30, 0), k(172, [E + 0.7, 3.4, 3.0], [E + 0.5, 1.3, -3.6], 54, -3)],
  s3: [k(173, [E + 1.2, 1.55, -0.2], [E + 0.2, 1.64, -3.9], 22, 8), k(248, [E + 0.5, 1.64, -1.4], [E + 0.2, 1.64, -3.9], 15, 11)],
  s4: [k(249, [A + 1.5, 2.2, 0.6], [A + 2.8, 1.0, -2.5], 50, 5), k(290, [A + 2.9, 3.0, -1.0], [A + 2.8, 3.0, -6.8], 40, 0), k(340, [A + 2.9, 3.0, -2.0], [A + 2.8, 3.0, -6.8], 34, 0)],
  s5: [k(341, [A + 2.0, 1.5, -0.2], [A - 0.6, 1.55, -3.7], 38, 3), k(447, [A + 0.5, 1.66, -1.4], [A - 0.6, 1.6, -3.7], 25, -2)],
  s6: [k(448, [A + 0.6, 6.4, 0.9], [A, 1.0, -1.5], 46, 6), k(509, [A - 0.4, 6.0, -0.2], [A, 1.0, -1.5], 42, -4)],
  s7: [k(510, [A - 0.9, 2.4, 1.3], [A + 0.1, 1.05, -0.6], 40, 0), k(640, [A - 0.3, 1.9, 0.6], [A + 0.08, 1.05, -0.55], 32, 3)],
  s8: [k(641, [A + 0.6, 1.7, -0.8], [A - 0.6, 1.72, -3.7], 23, -8), k(716, [A + 0.3, 1.72, -1.4], [A - 0.6, 1.72, -3.7], 18, -4)],
  s9: [k(717, [E - 6.0, 1.8, 3.2], [E - 0.5, 1.6, -3.9], 24, 0), k(790, [E - 3.5, 1.9, 1.8], [E - 0.4, 1.58, -3.9], 30, 2), k(842, [E - 1.2, 1.7, 0.2], [E - 0.2, 1.6, -3.9], 26, -3)],
  s10: [k(843, [A + 5.8, 1.6, 1.2], [A - 2.0, 1.6, -3.0], 42, 10), k(880, [A + 1.2, 1.8, -0.6], [A - 0.6, 1.9, -3.6], 30, 0), k(959, [A - 0.4, 2.1, 1.0], [A - 0.6, 2.0, -3.6], 32, -4)],
  s11: [k(960, [B + 0.5, 2.9, 2.5], [B + 0.5, 1.1, -1.2], 48, 4), k(1010, [B - 1.0, 2.3, 1.7], [B + 0.6, 1.2, -1.2], 40, -3), k(1066, [B + 1.0, 2.5, 0.9], [B + 0.1, 1.25, -1.2], 28, 0)],
  s12a: [k(1067, [B - 0.8, 1.6, 2.9], [B - 1.6, 1.4, -2.7], 40, 3), k(1110, [B - 3.0, 1.7, 2.7], [B - 1.4, 1.5, -2.7], 36, 0), k(1160, [B + 0.2, 1.6, 2.9], [B - 1.0, 1.5, -2.7], 33, -3)],
  s12b: [k(1161, [B + 0.6, 1.45, 3.4], [B + 0.6, 1.42, -0.4], 30, 2), k(1247, [B + 0.6, 1.45, 2.8], [B + 0.6, 1.42, -0.4], 26, -2)],
  s13: [k(1248, [A + 1.4, 3.8, 2.2], [A - 0.3, 1.0, -0.8], 40, 5), k(1300, [A - 0.1, 3.2, 2.2], [A - 0.3, 1.1, -0.8], 36, 0), k(1371, [A - 0.3, 2.9, 2.0], [A - 0.3, 1.12, -0.8], 34, -4)],
  s14: [k(1372, [A, 1.9, 2.8], [A, 1.9, -1.4], 42, 0), k(1432, [A, 1.9, 2.4], [A, 1.9, -1.4], 40, 0), k(1458, [A + 1.1, 3.0, 1.8], [A + 0.9, 1.05, -1.2], 42, 0), k(1513, [A + 0.5, 2.4, 1.6], [A + 0.9, 1.05, -1.2], 36, 3)],
  s15: [k(1514, [A - 0.4, 1.6, 0.6], [A + 0.07, 1.05, -0.55], 27, 0), k(1564, [A - 0.2, 1.5, 0.4], [A + 0.07, 1.05, -0.55], 22, -3)],
  s16: [k(1565, [C - 2.6, 0.5, 6.0], [C - 4.0, 1.0, -6.0], 44, -6), k(1591, [C - 5.2, 1.0, 3.0], [C - 4.0, 1.6, -6.0], 36, 3)],
  s17a: [k(1592, [C + 9, 3.4, 6], [C + 3.2, 1.8, -8], 44, 4), k(1660, [C + 6.5, 2.2, 2.5], [C + 4.2, 1.7, -8], 32, -3)],
  s17b: [k(1661, [C + 6, 2.4, 3], [C + 4.2, 1.2, -6], 38, 0), k(1700, [C + 4, 1.5, 2.5], [C + 4.3, 0.3, -5.2], 30, 3), k(1743, [C + 2.5, 3.0, 6], [C + 3, 0.2, -10], 40, -3)],
  s18: [k(1744, [C - 3.4, 1.7, -41], [C - 6.4, 1.5, -50.2], 34, 3), k(1788, [C - 3.8, 1.6, -42.5], [C - 6.4, 1.6, -50.2], 26, 0), k(1789, [C - 6.0, 1.4, -48.5], [C + 3, 0.2, -20], 24, 0), k(1835, [C - 6.0, 1.4, -48.5], [C + 3.5, 0.2, -28], 18, 0)],
  s19: [k(1836, [C + 1.5, 0.6, -39], [C + 2.0, 0.5, -47], 40, 0), k(1912, [C + 0.8, 1.0, -43], [C + 0.8, 0.5, -46.4], 28, -3)],
  s20: [k(1913, [C - 8, 1.4, -38], [C - 8, 1.1, -46], 40, 0), k(1980, [C + 3, 1.5, -38], [C + 3, 1.1, -46], 38, 0)],
  s21: [k(1981, [E + 2.5, 2.6, 0.6], [E + 0.2, 1.3, -2.4], 44, -4), k(2020, [E + 1.0, 1.8, -0.5], [E, 1.6, -3.8], 28, 0), k(2086, [E - 0.4, 1.7, -1.0], [E - 0.3, 1.65, -3.9], 22, 3)],
  s22a: [k(2087, [E + 0.3, 5.6, 0.8], [E, 1.0, -2.0], 44, 4), k(2175, [E + 0.1, 5.2, -0.6], [E, 1.0, -2.0], 40, -3)],
  s22b: [k(2176, [H - 4, 1.7, 6], [H, 2.2, -6], 52, 3), k(2288, [H + 6, 2.4, 8], [H + 2, 2.2, -6], 48, -3)],
  s23: [k(2289, [D + 8, 1.4, -46], [D + 2, 2.4, -22], 50, -4), k(2350, [D + 3, 2.0, -42], [D + 2, 2.6, -22], 44, 0), k(2415, [D - 1, 2.4, -38], [D + 2, 2.4, -22], 48, 3)],
  s24: [k(2416, [D + 3, 1.1, -56], [D + 2, 1.8, -20], 55, -5), k(2480, [D + 3.4, 1.0, -55], [D + 2.5, 1.5, -44], 50, 2), k(2540, [D + 1, 1.3, -58], [D + 3, 1.6, -46], 46, -3)],
  s25: [k(2541, [D - 12, 5, -38], [D + 8, 1.2, -50], 54, 0), k(2632, [D - 4, 3.0, -40], [D + 8, 1.5, -51], 40, 3)],
  s26: [k(2633, [F + 3.4, 1.6, 2.8], [F - 0.4, 1.4, -3], 36, 5), k(2700, [F + 0.8, 1.6, 0.8], [F - 0.4, 1.5, -3], 26, 0), k(2757, [F - 0.2, 1.7, -0.6], [F - 0.4, 1.6, -3], 18, 0)],
  s27: [k(2758, [F + 3.0, 1.6, 0.6], [F - 0.4, 1.4, -3.0], 36, 4), k(2840, [F - 0.4, 1.5, 0.8], [F - 0.4, 1.4, -3.0], 30, 0), k(2921, [F - 3.4, 1.6, 0.4], [F - 0.4, 1.4, -3.0], 34, -3)],
  s28: [k(2922, [F - 0.4, 2.0, 4.2], [F - 0.4, 2.1, -1.4], 56, 0), k(2982, [F - 0.4, 2.0, 3.6], [F - 0.4, 2.1, -1.4], 50, -2)],
  s29: [k(2983, [F + 2.4, 1.5, 0.2], [F - 0.4, 1.2, -3.6], 36, 3), k(3040, [F + 1.0, 1.3, -0.4], [F - 0.2, 0.9, -4.0], 30, 0), k(3092, [F + 4.0, 5.5, 4.0], [F - 0.4, 0.5, -4.0], 44, -4)],
  s30: [k(3093, [A + 3.6, 2.6, -2.8], [A + 3.6, 1.1, -5.2], 40, 4), k(3140, [A + 3.6, 2.2, -3.6], [A + 3.6, 1.1, -5.2], 28, 0), k(3160, [A + 3.2, 2.4, -3.0], [A + 3.3, 1.8, -6.0], 38, 0), k(3224, [A + 2.8, 3.0, -1.4], [A + 2.8, 3.0, -6.8], 40, 2)],
  s31: [k(3225, [G + 3.4, 0.9, 2.0], [G, 1.7, -5], 40, 0), k(3284, [G + 1.4, 1.1, 0.8], [G, 1.7, -5], 36, -2)],
  s32: [k(3285, [G + 0.8, 1.4, 0.5], [G - 1.0, 1.5, -4], 34, 3), k(3358, [G - 0.2, 1.5, -1.4], [G - 0.9, 1.5, -4], 24, 0)],
  s33: [k(3359, [G + 0.6, 1.5, -1.0], [G, 1.8, -5], 28, 0), k(3430, [G + 2.0, 3.0, 3.0], [G, 1.8, -5], 40, 0), k(3528, [G + 6, 11, 16], [G, 1.5, -5], 55, -3)],
};
const KICKS = [{ f: 290, a: 0.09 }, { f: 1200, a: 0.07 }, { f: 1522, a: 0.1 }, { f: 3136, a: 0.08 }, { f: 1347, a: 0.04 }, { f: 2778, a: 0.05 }, { f: 3392, a: 0.04 }];
const FLASH = [{ f: 862, a: 0.22 }, { f: 1100, a: 0.26 }, { f: 2778, a: 0.28 }];
export const camAt = (f) => {
  const S = shotAt(f), K = CAMS[S.id]; let a = K[0], b = K[0], t = 0;
  if (f >= K[K.length - 1].f) a = b = K[K.length - 1];
  else if (f > K[0].f) for (let i = 0; i < K.length - 1; i++) if (f >= K[i].f && f <= K[i + 1].f) { a = K[i]; b = K[i + 1]; t = smooth((f - a.f) / (b.f - a.f)); break; }
  const c = { pos: lerp3(a.pos, b.pos, t), look: lerp3(a.look, b.look, t), fov: lerp(a.fov, b.fov, t), roll: lerp(a.roll, b.roll, t) };
  for (const kk of KICKS) { const d = f - kk.f; if (d >= 0 && d < 7) { const s = (d % 2 ? -1 : 1) * kk.a * (1 - d / 7); c.look = [c.look[0], c.look[1] + s * 3, c.look[2] + s * 2]; c.roll += s * 18; } }
  c.flash = 0; for (const fl of FLASH) { const d = f - fl.f; if (d >= 0 && d < 5) c.flash = fl.a * (1 - d / 5); }
  c.mask = S.id === 's9' ? (f < 770 ? 0.42 : f < 800 ? lerp(0.42, 1.2, smooth(ramp(f, 770, 800))) : 0) : S.id === 's18' ? (f >= 1789 ? 0.42 : 0) : 0;
  c.shadowAt = c.look; return c;
};

// ---------- cast ----------
const CAST = {
  leader: { color: '#3d4a3c', hat: 'police', hatColor: '#262e24', mustache: '#171316' },
  aide: { color: '#5b625e', hat: 'police', hatColor: '#363c38' },
  planner: { color: '#8a8458', hat: 'police', hatColor: '#4a4630', glasses: true, mustache: '#6b4a2a' },
  planner2: { color: '#2a3a5a', hat: 'police', hatColor: '#1a2438' },
  doctor: { color: '#e8eef2', glasses: true },
  martin: { color: '#7d7a4a', hat: 'police', hatColor: '#4a4630' },
  drab: { color: '#6b6f78', hat: 'flat', hatColor: '#5a4632' },
  sailor: { color: '#2a4066', hat: 'flat', hatColor: '#1e2a44' },
  fisher: { color: '#477f83', hat: 'flat', hatColor: '#3a4a52', mustache: '#4a3020' },
  spy: { color: '#4a3a30', hat: 'slouch', hatColor: '#2a2a30', mustache: '#171316' },
  gsold: { color: '#5b6068', hat: 'flat', hatColor: '#454a50' },
  asold: { color: '#6c7a52', hat: 'flat', hatColor: '#57654a' },
};
const BIG = ['shock', 'laugh', 'gasp', 'awe'];
const tl = (f, list) => { let i = 0; for (let n = 0; n < list.length; n++) if (f >= list[n][0]) i = n; const cur = list[i], prev = list[Math.max(0, i - 1)], t = f - cur[0], m = i > 0 && t < 7 ? q(1 - (t + 1) / 8, 2) : 0; return { expr: cur[1], ...(cur[2] || {}), exprB: m ? prev[1] : undefined, mix: m || undefined }; };
const walk = (f, per = 18) => q((f % per) / per + 0.01, 2);
const card = (f, id, role, o, T) => {
  const seed = o.seed || 1, R = CAST[role], big = BIG.includes(o.expr);
  const opts = { ...R, expr: o.expr || 'neutral', exprB: o.exprB, mix: o.mix, L: o.L || 'hang', R: o.R || 'hang', look: q(o.look || 0, 1), lookY: q(o.lookY || 0, 1), step: q(o.step || 0, 2), blink: big || o.expr === 'sleep' ? 0 : blinkAt(f, seed), bob: q(0.006 * Math.sin(f * 0.11 + seed), 3), tilt: q((o.tilt || 0) + 0.9 * Math.sin(f * 0.05 + seed), 1) };
  return { key: id + JSON.stringify(opts), draw: (pp) => T.stickmanFront(pp, { ...opts, role: 'civA' }), x: o.x, y: o.y || 0, z: o.z, s: o.s || 0.95, tint: o.tint, blob: o.blob !== false, shadow: false, order: o.order || 3, roll: o.roll || 0, alpha: o.alpha ?? 1, flip: o.flip };
};
const actorsFor = (f, T) => {
  const S = shotAt(f).id, c = (id, role, o) => card(f, id, role, o, T), r = Math.round(f);
  switch (S) {
    case 'h1': return [c('ld', 'leader', { x: E, z: -3.9, s: 1.0, ...tl(r, [[0, 'laugh']]), L: 'hip', R: 'hip', tilt: q(Math.sin(f * 0.5) * 2, 1) })];
    case 'h2': case 's3': {
      const sal = tl(r, [[60, 'happy'], [120, 'laugh']]);
      const out = [c('ld', 'leader', { x: E - 2.0, z: -3.9, s: 1.0, ...sal, L: 'hip', R: 'wave' }), c('mt', 'martin', { x: E + 0.3, z: -3.9, s: 0.95, expr: 'sleep', tilt: 5, seed: 3 })];
      if (S === 'h2') out.push(c('a1', 'aide', { x: E + 2.4, z: -3.9, ...tl(r, [[60, 'smile']]), R: 'temple', seed: 4 }), c('a2', 'aide', { x: E + 3.9, z: -3.9, ...tl(r, [[60, 'grin']]), R: 'temple', seed: 6 }));
      return out;
    }
    case 's5': return [c('pl', 'planner', { x: A - 0.6, z: -3.7, s: 1.0, ...tl(r, [[341, 'smile'], [372, 'grin'], [400, 'happy']]), L: 'hip', R: r > 395 ? 'thumb' : 'hip', look: 0.3 })];
    case 's7': case 's6': return [];
    case 's8': return [c('pl', 'planner', { x: A - 0.6, z: -3.7, s: 1.0, ...tl(r, [[641, 'worry'], [690, 'nervous']]), L: 'cheek', R: 'temple', look: q(Math.sin(f * 0.1) * 0.6, 1), lookY: 0.3 }), c('p2', 'planner2', { x: A + 1.5, z: -3.9, s: 0.95, ...tl(r, [[641, 'nervous']]), seed: 5, L: 'belly' })];
    case 's9': return [c('ld', 'leader', { x: E - 0.4, z: -3.9, s: 1.0, ...tl(r, [[717, 'stern'], [770, 'curious'], [812, 'determined']]), L: 'hip', R: r > 770 && r < 835 ? 'point' : 'hip', look: -0.2 }), c('a1', 'aide', { x: E + 2.2, z: -3.9, ...tl(r, [[717, 'nervous']]), seed: 4 })];
    case 's10': return [c('pl', 'planner', { x: A - 0.6, z: -3.6, s: 1.0, ...tl(r, [[843, 'curious'], [860, 'shock'], [880, 'grin'], [920, 'laugh']]), L: r > 862 ? 'up' : 'hip', R: r > 862 ? 'up' : 'temple', look: 0, lookY: r > 858 && r < 885 ? -0.8 : 0 }), c('p2', 'planner2', { x: A + 1.4, z: -3.9, s: 0.95, ...tl(r, [[843, 'nervous'], [866, 'shock'], [900, 'happy']]), seed: 5 })];
    case 's11': return [c('bd', 'drab', { x: B + 1.9, y: 1.04, z: -1.2, s: 0.95, roll: Math.PI / 2, expr: 'sleep', blob: false, seed: 2 }), c('dc', 'doctor', { x: B - 1.2, z: -2.7, s: 0.95, ...tl(r, [[960, 'stern'], [1030, 'determined']]), L: 'hip', R: 'point', look: 0.5, seed: 7 }), c('pl', 'planner', { x: B + 3.3, z: -2.5, s: 0.95, ...tl(r, [[960, 'determined'], [1020, 'worry']]), R: 'hip', L: 'cheek', look: -0.4, seed: 8 })];
    case 's12a': {
      const out = [c('dc', 'doctor', { x: B + 1.2, z: -3.0, s: 0.95, ...tl(r, [[1067, 'determined'], [1112, 'happy']]), R: r > 1112 ? 'thumb' : 'point', L: 'hip', look: -0.5, seed: 7 }), c('pl', 'planner', { x: B + 2.8, z: -3.0, s: 0.95, ...tl(r, [[1067, 'worry'], [1115, 'smile']]), L: r > 1115 ? 'temple' : 'cheek', seed: 8 })];
      const k1 = smooth(ramp(r, 1092, 1106));
      if (k1 < 1) out.push(c('bd', 'drab', { x: B - 2.2, z: -3.2, s: 0.95, expr: 'sleep', alpha: 1 - k1, seed: 2 }));
      if (k1 > 0) out.push(c('mt', 'martin', { x: B - 1.0, z: -3.0, s: 0.95, expr: 'sleep', alpha: k1, seed: 3 }));
      return out;
    }
    case 's12b': return [c('mt', 'martin', { x: B + 2.4, z: -3.2, s: 0.95, expr: 'sleep', seed: 3 }), c('pl', 'planner', { x: B - 1.2, z: -3.0, s: 0.95, ...tl(r, [[1161, 'smile'], [1200, 'grin']]), R: 'thumb', seed: 8 })];
    case 's13': return [c('pl', 'planner', { x: A - 0.6, z: -3.6, s: 1.0, ...tl(r, [[1248, 'determined'], [1345, 'smile']]), L: 'hip', R: 'hip', look: 0.4 }), c('p2', 'planner2', { x: A + 1.6, z: -3.8, s: 0.95, ...tl(r, [[1248, 'curious']]), seed: 5 })];
    case 's14': return [c('pl', 'planner', { x: A - 1.6, z: -3.6, s: 1.0, ...tl(r, [[1372, 'curious'], [1450, 'grin']]), L: 'hip', R: r > 1440 ? 'point' : 'hip', look: 0.4 }), c('p2', 'planner2', { x: A + 2.6, z: -3.8, s: 0.95, ...tl(r, [[1372, 'wonder']]), seed: 5 })];
    case 's15': return [];
    case 's17a': return [c('s1', 'sailor', { x: C + 3.0, y: 1.0, z: -8, s: 0.8, ...tl(r, [[1592, 'determined']]), L: 'lift', R: 'lift', step: walk(f, 24), seed: 2 }), c('s2', 'sailor', { x: C + 5.6, y: 1.0, z: -8, s: 0.8, ...tl(r, [[1592, 'worry']]), L: 'lift', R: 'lift', step: walk(f, 24), seed: 4 }), c('bd', 'martin', { x: C + 5.0, y: 1.75, z: -7.9, s: 0.8, roll: Math.PI / 2, expr: 'sleep', blob: false, seed: 3 })];
    case 's17b': {
      const k2 = smooth(ramp(r, 1661, 1700)), bz = lerp(-8, -6, k2), by = lerp(1.75, 0.05, k2), bx = lerp(C + 5.0, C + 4.6, k2);
      const bodyP = bodyPos(f);
      return [c('s1', 'sailor', { x: C + 3.0, y: 1.0, z: -8, s: 0.8, ...tl(r, [[1661, 'determined'], [1710, 'relief']]), R: 'temple', L: 'hang', seed: 2 }), c('s2', 'sailor', { x: C + 6.4, y: 1.0, z: -8, s: 0.8, ...tl(r, [[1661, 'worry'], [1710, 'relief']]), R: 'temple', L: 'hang', seed: 4 }), c('bd', 'martin', { x: bodyP[0], y: bodyP[1], z: bodyP[2], s: 0.8, roll: Math.PI / 2, expr: 'sleep', blob: false, seed: 3 })];
    }
    case 's18': { const bp = bodyPos(f); const a = [c('sp', 'spy', { x: C - 6.7, z: -50.6, s: 0.95, ...tl(r, [[1744, 'curious'], [1770, 'grin']]), R: r > 1760 ? 'up' : 'hang', L: r > 1760 ? 'up' : 'hang', look: 0.6, seed: 9 })]; a.push(c('bd', 'martin', { x: bp[0], y: bp[1], z: bp[2], s: 0.8, roll: Math.PI / 2 + Math.sin(f * 0.05) * 0.06, expr: 'sleep', blob: false, seed: 3 })); return a; }
    case 's19': { const bp = bodyPos(f); return [c('bd', 'martin', { x: bp[0], y: bp[1], z: bp[2], s: 0.8, roll: Math.PI / 2, expr: 'sleep', blob: false, seed: 3 }), c('fi', 'fisher', { x: C - 0.6, z: -47.5, s: 0.95, ...tl(r, [[1836, 'neutral'], [1862, 'shock'], [1890, 'gasp']]), R: r > 1862 ? 'up' : 'hang', L: r > 1862 ? 'up' : 'hang', look: 0.8, seed: 11 })]; }
    case 's20': { const px = lerp(C - 8, C + 3, smooth(ramp(r, 1913, 1980))); return [c('fi', 'fisher', { x: C - 8.5, z: -47.5, s: 0.95, expr: 'happy', R: 'reach', seed: 11 }), c('sp', 'spy', { x: C - 3.4, z: -47.5, s: 0.95, ...tl(r, [[1913, 'grin']]), R: 'reach', seed: 9 }), c('ag', 'aide', { x: C + 2.2, z: -47.5, s: 0.95, ...tl(r, [[1913, 'neutral'], [1960, 'smile']]), L: 'reach', seed: 4 })]; }
    case 's21': return [c('ld', 'leader', { x: E - 0.3, z: -3.9, s: 1.0, ...tl(r, [[1981, 'curious'], [2015, 'smile'], [2040, 'grin'], [2065, 'laugh']]), L: 'hip', R: r > 2025 && r < 2062 ? 'point' : 'hip' }), c('a1', 'aide', { x: E + 2.4, z: -3.9, ...tl(r, [[1981, 'smile']]), R: 'temple', seed: 4 })];
    case 's22a': return [c('ld', 'leader', { x: E - 0.3, z: -4.1, s: 1.0, ...tl(r, [[2087, 'grin']]), L: 'hip', R: 'point' })];
    case 's22b': return [0, 1, 2, 3, 4].map((i) => c('g' + i, 'gsold', { x: lerp(H - 14 - i * 3.2, H + 16 - i * 3.2, ramp(r, 2176, 2288)), z: -4 - (i % 2) * 1.4, s: 0.9, ...tl(r, [[2176, 'neutral']]), step: walk(f + i * 4, 20), R: 'hang', L: 'hang', seed: 2 + i, flip: false }));
    case 's24': { const out = []; if (r > 2478) for (let i = 0; i < 4; i++) { const t = ramp(r, 2478 + i * 6, 2540); out.push(c('as' + i, 'asold', { x: D + 1 + i * 2.3, z: lerp(-46.8, -55, smooth(t)), s: 0.9, ...tl(r, [[2478, 'shock'], [2510, 'determined']]), R: 'up', L: 'hang', step: walk(f + i * 5, 12), seed: 3 + i })); } return out; }
    case 's25': { const out = [c('gs', 'gsold', { x: D + 8, z: -49.6, s: 0.95, ...tl(r, [[2541, 'nervous'], [2590, 'worry'], [2610, 'sad']]), L: r > 2580 ? 'up' : 'hang', R: r > 2580 ? 'up' : 'hang', seed: 12 })]; for (let i = 0; i < 3; i++) out.push(c('as' + i, 'asold', { x: lerp(D - 8 - i * 3, D + 14 - i * 3, ramp(r, 2541, 2632)), z: -46.5, s: 0.9, ...tl(r, [[2541, 'happy']]), step: walk(f + i * 6, 22), seed: 3 + i })); return out; }
    case 's26': { const k3 = smooth(ramp(r, 2640, 2670)); return [c('mt', 'martin', { x: F - 0.4, z: -3.0, s: 1.0, expr: 'sleep', tilt: 4, seed: 3, alpha: 1 })]; }
    case 's27': { const k4 = smooth(ramp(r, 2766, 2800)); const out = []; if (k4 < 1) out.push(c('mt', 'martin', { x: F - 0.4, z: -3.0, s: 1.0, expr: 'sleep', alpha: 1 - k4, seed: 3 })); out.push(c('gl', 'drab', { x: F - 0.4, z: -3.0, s: 1.0, ...tl(r, [[2758, 'sad'], [2830, 'worry'], [2880, 'sad']]), L: 'belly', R: 'belly', alpha: k4, seed: 2, look: -0.3, lookY: 0.3 })); return out; }
    case 's28': return [c('gl', 'drab', { x: F - 0.4, z: -4.6, s: 1.0, ...tl(r, [[2922, 'sad'], [2950, 'worry']]), L: 'belly', R: 'belly', seed: 2, lookY: 0.4 })];
    case 's29': { const kk = smooth(ramp(r, 3000, 3040)), roll = lerp(0, Math.PI / 2, kk), x = lerp(F - 0.4, F + 0.9, kk), y = lerp(0, 0.66, kk), z = lerp(-4.6, -4.0, kk); return [c('gl', 'drab', { x, y, z, s: 1.0, roll, expr: kk > 0.9 ? 'sleep' : 'sad', L: 'belly', R: 'belly', blob: kk < 0.2, seed: 2 })]; }
    case 's32': { return [c('gh', 'drab', { x: G - 1.7, z: -3.6, s: 0.95, ...tl(r, [[3285, 'smile'], [3330, 'happy']]), L: 'belly', R: 'belly', alpha: 0.55 * smooth(ramp(r, 3285, 3305)), tint: '#cfe6ff', seed: 2, look: 0.5 })]; }
    case 's33': { return [c('gh', 'drab', { x: G - 1.7, z: -3.6, s: 0.95, ...tl(r, [[3359, 'happy'], [3420, 'smile']]), L: 'belly', R: r > 3425 ? 'temple' : 'belly', alpha: lerp(0.55, 0.9, smooth(ramp(r, 3380, 3430))), tint: '#e8f2ff', seed: 2, look: 0.5 })]; }
  }
  return [];
};
export const actorsAt = (f, T) => actorsFor(f, T);
export const chars3dAt = () => [];
export const fxAt = () => [];

// ---------- the floating body: sub -> sea -> beach ----------
const bodyPos = (f) => { if (f < 1700) return [C + 4.6, 0.05, -6]; if (f < 1743) return [C + 4.6 + (f - 1700) * 0.01, 0.06, lerp(-6, -14, smooth(ramp(f, 1700, 1743)))]; if (f < 1850) return [C + 4.9, 0.06 + 0.03 * Math.sin(f * 0.08), lerp(-14, -45.4, smooth(ramp(f, 1743, 1850)))]; return [C + 2.4, 0.1, -46.6]; };
export const dofAt = (f) => {
  const S = shotAt(f).id, Cm = camAt(f), P = Cm.pos, fc = { h1: [E, 1.7, -3.9], h2: [E + 0.3, 1.6, -3.9], s3: [E + 0.2, 1.64, -3.9], s4: [A + 2.8, 3.0, -6.84], s5: [A - 0.6, 1.6, -3.7], s6: [A, 1.0, -1.5], s7: [A + 0.07, 1.03, -0.55], s8: [A - 0.6, 1.72, -3.7], s9: [E - 0.4, 1.6, -3.9], s10: [A - 0.6, 1.9, -3.6], s11: [B + 0.6, 1.2, -1.2], s12a: [B - 1.4, 1.5, -3.0], s12b: [B + 0.6, 1.42, -0.4], s13: [A - 0.3, 1.1, -0.8], s14: [A, 1.9, -1.4], s15: [A + 0.07, 1.05, -0.55], s16: [C - 4, 2, -6], s17a: [C + 4.2, 1.7, -8], s17b: [C + 4.3, 0.5, -6], s18: [C - 6.5, 1.5, -50.4], s19: [C + 0.8, 0.5, -46.4], s20: [C - 3, 1.1, -47.5], s21: [E - 0.3, 1.65, -3.9], s22a: [E, 1.0, -2], s22b: [H, 2, -4], s23: [D + 1.5, 2.4, -22], s24: [D + 3, 1.5, -48], s25: [D + 8, 1.4, -49.6], s26: [F - 0.4, 1.6, -3], s27: [F - 0.4, 1.5, -3], s28: [F - 0.4, 2.1, -1.4], s29: [F - 0.2, 1.0, -4], s30: [A + 3.6, 1.1, -5.2], s31: [G, 1.7, -5], s32: [G - 1.5, 1.5, -3.6], s33: [G, 1.8, -5] }[S] || [0, 1, 0];
  const cin = { h1: 11, h2: 7, s3: 12, s4: 5, s5: 9, s6: 4, s7: 8, s8: 12, s9: 9, s10: 8, s11: 6, s12a: 6, s12b: 12, s13: 10, s14: 7, s15: 10, s16: 6, s17a: 5, s17b: 6, s18: 7, s19: 7, s20: 6, s21: 11, s22a: 5, s22b: 2, s23: 3, s24: 4, s25: 3, s26: 12, s27: 8, s28: 8, s29: 6, s30: 9, s31: 7, s32: 9, s33: 6 }[S] ?? 6;
  return { focus: dist(P, fc), cinf: cin };
};

// ---------- world state (map, calendar, props, lights, particles) ----------
const M_ = (real, fake, x) => ({ real, fake, x });
export const worldAt = (f) => {
  const S = shotAt(f).id, r = Math.round(f), W = {}, dust = (c = '#ffe6b8', n = 130) => ({ c, n, size: 0.024, vy: -0.002, sway: 0.4, a: 0.55, box: 14 });
  const E_ = () => { W.lamp = { pos: [E, 4.3, -1.6], I: 50, col: '#ffcf90' }; W.part = dust(); };
  const A_ = () => { W.lamp = { pos: [A, 3.0, -1.5], I: 30, col: '#ffcf80' }; W.fill = { pos: [A + 2, 2.2, 1.6], I: 5, col: '#9db4ff' }; W.part = dust('#cfe0ff', 110); };
  const flick = f > 641 && f < 716 ? (Math.sin(f * 2.3) > 0.35 ? 0.35 : 1) * (Math.sin(f * 0.9) > -0.4 ? 1 : 0.5) : 1;
  switch (S) {
    case 'h1': case 'h2': case 's3': E_(); W.map = M_(0, 0, 0); if (S === 'h2') W.case = { on: true, pos: [E + 1.5, 1.07, -2.2], open: 0, rot: 0.3, docs: 0 }; break;
    case 's4': A_(); W.map = M_(0, 0, 0); W.cal = { txt: r < 262 ? '1939' : String(Math.min(1943, 1939 + Math.floor((r - 262) / 7))), sub: 'KALENDER' }; break;
    case 's5': case 's10': A_(); W.map = M_(0, 0, 0); W.cal = { txt: '1943', sub: 'KALENDER' };
      if (S === 's10') { const k1 = back(ramp(r, 860, 876), 2.4); W.bulb = { k: r >= 860 ? k1 : 0, pos: [A - 0.6, 3.25, -3.4] }; if (r >= 860) W.lamp.I = 42 + 40 * (1 - smooth(ramp(r, 860, 900))); } break;
    case 's6': A_(); W.map = M_(0, 0, 0); W.tokAk = smooth(ramp(r, 450, 505)); break;
    case 's7': A_(); W.map = M_(smooth(ramp(r, 520, 590)), 0, 0); W.tokAk = 1; break;
    case 's8': A_(); W.lamp.I = 42 * flick; W.map = M_(1, 0, 0); W.tokAk = 1; break;
    case 's9': E_(); W.map = M_(0, 0, 0); break;
    case 's11': W.lamp = { pos: [B, 3.3, -1.2], I: 30, col: '#eaf6ff' }; W.part = dust('#e6fff6', 100); break;
    case 's12a': W.lamp = { pos: [B, 3.3, -1.2], I: 30, col: '#eaf6ff' }; W.part = r > 1092 && r < 1140 ? { c: '#fff3b0', n: 150, size: 0.05, vy: 0.012, sway: 1.2, a: 0.8, box: 8 } : dust('#e6fff6', 100); break;
    case 's12b': { W.lamp = { pos: [B + 0.6, 2.9, 0.4], I: 55, col: '#fff4de' }; const pop = back(ramp(r, 1163, 1180), 1.9);
      W.idc = { on: true, pos: [B + 0.6, 1.42, -0.4], rot: [-0.08, 0.06, 0.03], s: pop * 0.7, stamp: r >= 1200 };
      const t = ramp(r, 1186, 1199), y = lerp(2.4, 1.55, t * t); W.stampT = { on: r >= 1186 && r < 1222, pos: [B + 1.0, r < 1200 ? y : lerp(1.55, 2.4, ramp(r, 1204, 1222)), -0.25] }; break; }
    case 's13': { A_(); W.map = M_(0, 0, 0); const sl = smooth(ramp(r, 1290, 1330)), op = r < 1330 ? smooth(ramp(r, 1248, 1272)) : 1 - smooth(ramp(r, 1332, 1356));
      W.case = { on: true, pos: [A - 0.3, 1.07, -0.8], open: op, rot: 0, docs: r > 1310 ? 1 : 0 };
      W.letter = { on: r < 1316, pos: [lerp(A + 1.4, A - 0.3, sl), lerp(1.3, 1.22, sl), lerp(-0.3, -0.8, sl)], rot: [-Math.PI / 2, 0, 0.3 * (1 - sl)], s: lerp(0.8, 0.5, sl) }; break; }
    case 's14': { A_(); const t = back(ramp(r, 1374, 1400), 1.6), fall = smooth(ramp(r, 1436, 1458)); W.map = M_(0, smooth(ramp(r, 1462, 1505)), 0);
      W.letter = { on: true, pos: [lerp(A, A - 1.7, fall), lerp(1.9, 1.075, fall), lerp(-1.4, -0.5, fall)], rot: [lerp(0, -Math.PI / 2, fall), 0, lerp(0, 0.2, fall)], s: lerp(0.05, 0.95, t) * lerp(1, 0.6, fall), w: smooth(ramp(r, 1374, 1396)) }; break; }
    case 's15': A_(); W.map = M_(0, 1, smooth(ramp(r, 1518, 1534))); W.lamp.I = 42; break;
    case 's16': W.fill = { pos: [C - 4, 2.5, -2], I: 8, col: '#9bb4ff' }; W.peri = { on: true, pos: [C - 4, 0, -6], h: smooth(ramp(r, 1565, 1585)), yaw: lerp(0.3, -0.5, ramp(r, 1565, 1591)) }; W.sub = { on: true, pos: [C + 14, 0, -26], yaw: 0.2, dy: -0.6 }; W.part = { c: '#dff0ff', n: 70, size: 0.03, vy: 0.002, sway: 0.5, a: 0.4, box: 14 }; break;
    case 's17a': W.sub = { on: true, pos: [C, 0, -8], yaw: 0 }; W.lamp = { pos: [C + 4, 3.2, -4.5], I: 22, col: '#ffd890' }; W.fill = { pos: [C + 6, 2.5, 3], I: 7, col: '#9bb4ff' }; W.vest = { on: true, pos: [C + 4.2, 1.8, -7.8], rz: Math.PI / 2 }; break;
    case 's17b': { W.sub = { on: true, pos: [C, 0, -8], yaw: 0 }; const bp = bodyPos(f), sp = ramp(r, 1670, 1712); W.lamp = { pos: [C + 4, 3.2, -4.5], I: 22, col: '#ffd890' }; W.fill = { pos: [C + 5, 2.5, 3], I: 7, col: '#9bb4ff' };
      W.vest = { on: true, pos: [bp[0] - 0.8, bp[1] + 0.05, bp[2] + 0.1], rz: Math.PI / 2 }; W.rip = { x: bp[0] - 0.6, z: bp[2], t0: 1696 }; W.part = { c: '#ffffff', n: 50, size: 0.025, vy: 0.002, sway: 0.4, a: 0.4, box: 12 }; break; }
    case 's18': { const bp = bodyPos(f); W.fill = { pos: [C - 5, 2.4, -46], I: 7, col: '#9bb4ff' }; W.vest = { on: true, pos: [bp[0] - 0.8, bp[1] + 0.05, bp[2] + 0.1], rz: Math.PI / 2 }; W.part = { c: '#ffffff', n: 40, size: 0.03, vy: -0.001, sway: 0.5, a: 0.4, box: 14 }; break; }
    case 's19': { const bp = bodyPos(f); W.fill = { pos: [C + 0.5, 2.6, -42], I: 9, col: '#9bb4ff' }; W.vest = { on: true, pos: [bp[0] - 0.8, bp[1] + 0.05, bp[2] + 0.1], rz: Math.PI / 2 }; W.case = { on: true, pos: [C + 1.0, 0.0, -45.8], open: 0, rot: 0.4, docs: 0 }; break; }
    case 's20': { const px = lerp(C - 8, C + 3, smooth(ramp(r, 1913, 1980))); W.fill = { pos: [px, 2.8, -42], I: 9, col: '#9bb4ff' }; W.case = { on: true, pos: [px + 0.6, 1.0, -47], open: 0, rot: 0.2, docs: 0 }; break; }
    case 's21': { E_(); W.map = M_(0, 1, 0); W.case = { on: true, pos: [E + 2.0, 1.07, -1.6], open: smooth(ramp(r, 1985, 2005)), rot: 0.1, docs: r < 2005 ? 1 : 0 }; W.letter = { on: r > 2000, pos: [E + 2.0, 1.75 + 0.1 * Math.sin(f * 0.1), -2.2], rot: [-0.3, 0, 0], s: back(ramp(r, 2000, 2020)) * 0.4 }; break; }
    case 's22a': E_(); W.map = M_(0, 1, 0); W.tokG = smooth(ramp(r, 2097, 2165)); break;
    case 's22b': W.part = { c: '#fff2c8', n: 90, size: 0.03, vy: -0.002, sway: 0.5, a: 0.5, box: 18 }; break;
    case 's23': W.signD = { k: back(ramp(r, 2300, 2316), 1.9) }; W.craftOn = false; W.part = { c: '#fff7d8', n: 70, size: 0.03, vy: 0.003, sway: 0.6, a: 0.5, box: 18 }; break;
    case 's24': W.craftOn = true; W.craft = { k: smooth(ramp(r, 2416, 2476)), ramp: smooth(ramp(r, 2470, 2486)) }; W.part = { c: '#fff7d8', n: 60, size: 0.03, vy: 0.003, sway: 0.6, a: 0.5, box: 18 }; break;
    case 's25': W.craftOn = true; W.craft = { k: 1, ramp: 1 }; break;
    case 's26': { const k = smooth(ramp(r, 2640, 2668)); W.lanternK = 0; W.fill = { pos: [F - 0.4, 3.2, -1.5], I: 16 * k, col: '#fff0c8' }; W.spot = { on: true, pos: [F - 0.4, 6.2, -3.0], k }; W.q = { on: r >= 2700, pos: [F - 0.4, 2.85 + 0.06 * Math.sin(f * 0.15), -2.7], s: back(ramp(r, 2700, 2716), 2.2) * 1.2 }; W.part = { c: '#fff0c8', n: 90, size: 0.025, vy: -0.002, sway: 0.4, a: 0.5, box: 12 }; break; }
    case 's27': case 's28': W.lanternK = 1; W.lamp = { pos: [F + 3.4, 4.2, -4.0], I: 62, col: '#ffd890' }; W.fill = { pos: [F - 1, 2.5, 1], I: 6, col: '#9bb4ff' }; W.part = { c: '#ffffff', n: 300, size: 0.045, vy: -0.07, vx: -0.01, sway: 0.7, a: 0.85, box: 18 }; if (S === 's28') W.signF = { k: back(ramp(r, 2926, 2944), 1.9) }; break;
    case 's29': { const dim = 1 - 0.85 * smooth(ramp(r, 3040, 3085)); W.lanternK = dim; W.lamp = { pos: [F + 3.4, 4.2, -4.0], I: 62 * dim, col: '#ffd890' }; W.fill = { pos: [F - 1, 2.5, 1], I: 6, col: '#9bb4ff' }; W.part = { c: '#ffffff', n: 340, size: 0.05, vy: -0.08, vx: -0.012, sway: 0.7, a: 0.9, box: 18 }; W.paper = { on: r >= 3050, pos: [F + 0.0, 1.0 - 0.15 * (1 - smooth(ramp(r, 3050, 3068))) + 0.3 * (1 - smooth(ramp(r, 3050, 3068))), -3.9], rz: Math.PI / 2, s: 1.3 }; break; }
    case 's30': { A_(); W.lamp = { pos: [A + 3.4, 3.4, -4.2], I: 40, col: '#ffcf80' }; const t = ramp(r, 3100, 3130), st = ramp(r, 3128, 3138); W.cal = { txt: r < 3160 ? '1943' : String([1950, 1960, 1970, 1980, 1990, 1996][Math.min(5, Math.floor((r - 3160) / 11))]), sub: 'RAHASIA' };
      W.folder = { on: true, pos: [A + 3.6, 1.12, -5.2], rot: 0.12, bars: smooth(t), stamp: r >= 3138 ? 1 : 0 }; W.stamp2 = { on: r >= 3124 && r < 3158, pos: [A + 3.6, r < 3138 ? lerp(2.4, 1.3, st * st) : lerp(1.3, 2.4, ramp(r, 3144, 3158)), -5.1] }; break; }
    case 's31': { W.fill = { pos: [G + 1, 2.5, -1.2], I: 16, col: '#ffcf9a' }; const q2 = back(ramp(r, 3238, 3254), 2.0); W.grave = { fake: 1, real: 0, q: r >= 3238 ? q2 : 0, cap: 0 }; W.part = { c: '#ffd98a', n: 60, size: 0.04, vy: 0.005, sway: 0.9, a: 0.8, box: 14 }; break; }
    case 's32': W.fill = { pos: [G + 1, 2.5, -1.2], I: 16, col: '#ffcf9a' }; W.grave = { fake: 1 - smooth(ramp(r, 3320, 3345)), real: 0, q: 1 - smooth(ramp(r, 3290, 3305)), cap: r > 3330 }; W.part = { c: '#ffd98a', n: 90, size: 0.04, vy: 0.005, sway: 0.9, a: 0.8, box: 14 }; break;
    case 's33': { W.fill = { pos: [G + 1, 2.5, -1.2], I: 14, col: '#ffcf9a' }; const real = smooth(ramp(r, 3375, 3430)); W.grave = { fake: 0, real, q: 0, cap: 1 }; W.lamp = { pos: [G, 2.2, -3.6], I: 36 * real, col: '#ffcf80' }; W.part = { c: '#ffd98a', n: Math.round(lerp(90, 320, ramp(r, 3375, 3480))), size: 0.05, vy: 0.012, sway: 1.1, a: 0.9, box: 22 }; break; }
  }
  return W;
};

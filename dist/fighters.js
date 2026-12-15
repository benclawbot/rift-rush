/* The rigs use ground-relative coordinates, with positive x toward the opponent. */
import {isAttack, sampleMotion} from './motion.js';
import {drawPortraitHead} from "./portrait-rig.js";
const H = 0, C = 1, N = 2, FE = 3, FW = 4, E = 5, W = 6, FK = 7, FA = 8, K = 9, A = 10;
const INK = '#100e1a';
const P = [
  { skin:'#b96d48', lit:'#eca170', shade:'#763644', deep:'#49263c', glow:'#ff873c', pale:'#ffcb77',
    a:'#f46625', b:'#942c2c', c:'#3e1c2a', cloth:'#29283a', fold:'#151522', sheen:'#5f5264',
    hair:'#eee5d9', hairShadow:'#8c8398', off:'#ffe7b4' },
  { skin:'#a96056', lit:'#e39379', shade:'#6e344d', deep:'#492439', glow:'#f65abf', pale:'#ffa7dd',
    a:'#d83d9e', b:'#831d68', c:'#400e42', cloth:'#30243c', fold:'#1b172d', sheen:'#67547a',
    hair:'#342442', hairShadow:'#1d172b', off:'#d692fa' },
  { skin:'#75443a', lit:'#ae6950', shade:'#482737', deep:'#331f2b', glow:'#ffc34e', pale:'#fff193',
    a:'#d8962e', b:'#81511f', c:'#3f3029', cloth:'#343442', fold:'#1e1d2c', sheen:'#615d6b',
    hair:'#2a2231', hairShadow:'#151320', off:'#ffe1a1' },
  { skin:'#be8671', lit:'#dea78a', shade:'#734b59', deep:'#462c3d', glow:'#48eccf', pale:'#9effee',
    a:'#24a794', b:'#175d66', c:'#193043', cloth:'#253744', fold:'#181e2a', sheen:'#4a6371',
    hair:'#151e29', hairShadow:'#141b28', off:'#a2e2ee' },
];
const ALTS = [
  { glow:'#fc557c', pale:'#ffd6aa', a:'#d9235d', b:'#7e2158', c:'#331c42', hair:'#d9cafa', hairShadow:'#756681' },
  { glow:'#44f1e4', pale:'#acfff7', a:'#24b6b5', b:'#246788', c:'#123749', off:'#83edff' },
  { glow:'#8ab6ff', pale:'#d4f5ff', a:'#587ed5', b:'#394980', c:'#222b46', off:'#c8f7ff' },
  { glow:'#ffa955', pale:'#fff1ae', a:'#cb682c', b:'#764135', c:'#422636', off:'#ffdaa2' },
];
const paths = new Map();
function path(s) {
  if (!paths.has(s)) paths.set(s, new Path2D(s));
  return paths.get(s);
}
function fill(g, s, color, outline = null, width = 2) {
  const p = path(s);
  g.fillStyle = color;
  g.fill(p);
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = width;
    g.stroke(p);
  }
}
function line(g, s, color, width = 2) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(path(s));
}
function ellipse(g, x, y, rx, ry, c, outline, width = 2, angle = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  g.fillStyle = c;
  g.fill();
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = width;
    g.stroke();
  }
}
function eased(t) {
  t = Math.max(0, Math.min(t, 1));
  return t * t * (3 - 2 * t);
}
function point(x, y) { return [x, y]; }
function translate(g, p) { g.translate(p[0], p[1]); }
const DIMENSIONS = [
  { shoulder:35, waist:32, arm:1.03, leg:1, head:.96, size:.98 },
  { shoulder:30, waist:30, arm:.83, leg:.93, head:.94, size:.97 },
  { shoulder:43, waist:37, arm:1.22, leg:1.12, head:1.04, size:1.025 },
  { shoulder:32, waist:28, arm:.87, leg:.91, head:.98, size:.98 },
];
function localSegment(g, a, b, length = 100, width = 1) {
  translate(g, a);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
  g.scale(width, Math.max(Math.hypot(dx, dy), 2) / length);
}
function torsoPoint(a, b, x, y) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(.01, Math.hypot(dx, dy));
  return point(a[0] + dy / d * x + dx / d * y, a[1] - dx / d * x + dy / d * y);
}
function leg(g, p, id, dims, hip, knee, ankle, far, kickAngle) {
  g.save();
  localSegment(g, hip, knee, 100, dims.leg * (far ? .87 : 1));
  fill(g, 'M-24 -10 Q-17 -24 1 -21 Q25 -21 30 -3 L24 29 18 70 Q18 94 13 105 Q1 113 -13 103 L-19 75 -26 48 Q-34 13 -24 -10Z', far ? p.fold : p.cloth, INK, 4);
  fill(g, 'M-23 3 -13 -14 -13 22 -4 43 -6 76 5 104 -12 101 -19 62 -27 38Z', p.fold);
  fill(g, 'M-7 -13 17 -13 25 2 17 25 16 51 9 63 10 35 -1 47 2 24Z', p.sheen);
  fill(g, 'M-9 49 8 40 5 52 -6 68Z M-17 79 -3 87 9 83 2 96 -10 96Z', p.fold);
  if (id === 2) {
    fill(g, 'M-18 16 10 13 18 24 15 57 3 65 -18 54Z', p.fold, INK, 2);
    fill(g, 'M-18 16 10 13 18 24 7 32 -16 27Z', p.sheen, INK, 2);
    fill(g, 'M-1 29 7 31 4 42 -3 39Z', p.a, INK, 1);
    line(g, 'M-15 34 -14 50 -3 56 M10 43 9 55 3 58', p.sheen, 1.4);
  } else {
    line(g, 'M17 -8 20 13 13 43 13 61 7 77', far ? p.sheen : p.a, id === 1 ? 3.5 : 2.3);
    line(g, 'M-18 7 -20 25 -16 51 M9 67 16 59 M-8 70 -3 78 9 77', p.sheen, 1.6);
    if (id === 3) {
      fill(g, 'M-20 23 18 29 16 42 -21 35Z', p.fold, INK, 1.8);
      fill(g, 'M5 27 15 29 13 38 3 37Z', p.a, INK, 1.3);
      line(g, 'M7 30 12 31', p.pale, 1);
    }
  }
  g.restore();

  g.save();
  localSegment(g, knee, ankle, 100, dims.leg * (far ? .88 : 1));
  fill(g, 'M-15 -12 Q4 -24 17 -9 L22 12 19 44 13 66 18 95 Q3 108 -16 102 L-19 69 -21 24Z', far ? p.fold : p.cloth, INK, 4);
  fill(g, 'M-13 -8 1 -14 12 -9 16 9 5 28 9 57 2 88 -12 101 -13 61 -17 26Z', p.fold);
  fill(g, 'M1 -9 13 -9 16 5 14 34 7 53 8 27 -1 35 2 12 -6 16Z', p.sheen);
  fill(g, 'M-12 25 -4 37 -1 46 -10 44Z M0 56 15 49 12 66 4 71 -5 74Z', p.fold);
  if (id === 2 || id === 3) {
    fill(g, 'M-8 -12 11 -15 18 -6 17 22 6 29 -9 20 -13 4Z', p.c, INK, 2);
    fill(g, 'M-7 -8 10 -11 14 -5 10 13 1 18 -8 12Z', far ? p.b : p.a, INK, 1.5);
    line(g, 'M-4 -5 8 -7 12 -3 M-4 13 1 17 5 14', p.pale, 1.4);
    line(g, 'M-12 42 -9 74 M13 39 9 62 11 83', p.sheen, 2);
  } else {
    line(g, 'M11 -5 15 3 13 23 7 35 M-13 3 -15 14 M-9 48 -5 64 -8 88', p.sheen, 1.7);
    line(g, 'M13 52 9 69 11 92', far ? p.b : p.a, 2.5);
  }
  line(g, 'M-14 86 -5 83 5 84 M-14 94 -6 91 10 90', INK, 2);
  g.restore();

  g.save();
  translate(g, ankle);
  g.rotate(kickAngle || 0);
  g.scale(dims.leg * (far ? .91 : 1), dims.leg);
  boot(g, p, id, far);
  g.restore();
}
function boot(g, p, id, far) {
  const sneaker = id < 2;
  const base = far ? p.fold : p.cloth;
  const accent = far ? p.b : p.a;
  if (sneaker) {
    fill(g, 'M-16 -17 -2 -20 13 -15 15 -7 23 -4 31 0 44 2 50 9 49 16 40 20 15 19 -2 16 -17 17 -21 9 -18 1Z', base, INK, 4);
    fill(g, 'M-18 8 -9 11 2 10 18 14 42 14 49 10 49 16 40 19 14 19 0 16 -17 16Z', '#a7a0b0', INK, 1.5);
    fill(g, 'M-17 -13 -5 -15 -2 -6 -7 5 -16 7Z M11 -13 16 -6 24 -2 28 5 19 8 6 4 1 -3Z', accent, INK, 1.8);
    fill(g, 'M29 0 43 3 48 9 43 12 24 12 18 9Z', accent, INK, 1.8);
    fill(g, 'M32 3 42 5 45 8 31 7Z', p.pale);
    line(g, 'M5 -7 15 -9 M8 -3 19 -5 M13 1 24 -1 M-13 -11 -6 -12 M-10 13 -5 13 M21 16 38 17', p.pale, 1.5);
    line(g, 'M-15 16 -10 15 M23 16 24 19 M37 16 38 19 M45 15 45 17', p.fold, 1.3);
  } else {
    fill(g, 'M-20 -27 -7 -32 13 -30 19 -20 19 -8 26 -4 40 -2 48 5 49 14 44 19 21 20 1 16 -19 17 -23 11 -22 0Z', base, INK, 4);
    fill(g, 'M-21 8 -11 11 2 9 19 14 45 12 49 9 49 15 43 19 21 20 3 16 -20 16Z', p.fold, INK, 1.6);
    fill(g, 'M-19 -23 9 -27 16 -22 12 -13 -16 -10 -22 -14Z M-15 -4 5 -6 18 -9 18 -2 4 3 -15 4Z', p.sheen, INK, 1.8);
    fill(g, 'M26 -2 39 0 46 6 45 10 23 12 18 8Z', accent, INK, 2);
    fill(g, 'M-10 -22 2 -23 4 -16 -9 -14Z', accent, INK, 1.3);
    line(g, 'M-7 -20 -1 -21 M24 4 34 1 42 5 M-17 12 -13 15 M8 15 9 17 M23 16 23 19 M39 15 39 18', p.pale, 1.3);
  }
}
function arms(g, p, id, dims, shoulder, elbow, wrist, far, pose) {
  const thick = dims.arm * (far ? .87 : 1);
  const cloth = far ? p.fold : p.cloth;
  const skin = far ? p.shade : p.skin;
  const skinLight = far ? p.skin : p.lit;
  const accent = far ? p.b : p.a;
  g.save();
  localSegment(g, shoulder, elbow, 100, thick);
  fill(g, 'M-20 -9 Q-12 -23 4 -22 Q21 -20 25 -6 L23 25 16 54 16 77 12 103 Q2 111 -13 104 L-19 79 -17 66 -24 41 Q-30 12 -20 -9Z',
    id === 3 ? cloth : skin, INK, 4);
  if (id === 1 || id === 3) {
    fill(g, 'M-20 -9 Q-12 -23 4 -22 Q21 -20 25 -6 L23 25 16 52 17 70 -15 72 -17 66 -24 41 Q-30 12 -20 -9Z', id === 1 ? accent : cloth, INK, 2.5);
    fill(g, 'M-17 -8 Q-10 -19 8 -17 L16 -9 10 13 9 33 -2 49 -5 24 -12 30Z', id === 1 ? p.glow : p.sheen);
    fill(g, 'M-22 20 -10 36 -11 51 4 65 -15 68 -20 50Z M12 40 21 24 17 49 10 59Z', id === 1 ? p.b : p.fold);
    line(g, 'M-17 -9 Q-9 -18 2 -17 M12 7 14 21 4 38 M-12 55 -5 63 7 62 15 54', id === 1 ? p.pale : p.a, 1.8);
    if (id === 3) {
      fill(g, 'M-13 26 14 25 16 33 -11 36Z', p.fold, INK, 1.5);
      line(g, 'M-7 29 8 28 M-9 43 9 41 M-8 49 5 48', p.glow, 1.5);
    }
    fill(g, 'M-17 65 18 63 17 76 -17 79Z', id === 1 ? p.c : p.fold, INK, 2);
    line(g, 'M-12 70 12 68', p.sheen, 1.6);
  } else {
    fill(g, 'M-20 3 -7 -16 8 -14 15 -6 11 13 3 29 6 48 -1 68 -10 58 -12 39 -17 31Z', skinLight);
    fill(g, 'M-20 27 -17 45 -9 49 -3 68 -7 83 2 99 -11 102 -18 82 -14 68 -23 50Z M13 6 23 -2 22 27 13 53 13 79 5 94 3 72 9 50 6 29Z', p.shade);
    line(g, 'M-10 -11 Q3 -18 12 -8 M-7 40 Q1 48 0 59 M9 53 Q3 70 5 81 M-10 87 -6 94', far ? p.deep : p.shade, 1.9);
    if (id === 2) {
      fill(g, 'M-23 6 24 5 25 19 -24 20Z', p.fold, INK, 2);
      line(g, 'M-20 9 19 8 M-15 16 17 15', p.glow, 1.3);
      fill(g, 'M-26 -4 -14 -11 -10 3 -18 20 -26 19Z', p.c, INK, 2);
    } else {
      line(g, 'M-18 -1 -10 -10 0 -10 M-7 23 -8 34 M-3 56 -4 61', p.pale, 1.3);
    }
  }
  if (id === 3) {
    fill(g, 'M-14 78 14 74 13 96 2 105 -12 100Z', p.fold, INK, 2);
    line(g, 'M-9 81 8 80 M-8 89 6 88', p.a, 1.6);
  }
  g.restore();

  g.save();
  localSegment(g, elbow, wrist, 100, thick);
  fill(g, 'M-13 -6 Q1 -16 14 -6 L21 13 18 37 14 85 10 102 -13 102 -18 81 -20 39 -21 14Z',
    id === 3 ? cloth : skin, INK, 4);
  if (id !== 3) {
    fill(g, 'M-13 0 -3 -8 10 -5 12 14 5 39 -9 54 -6 26 -16 32Z', skinLight);
    fill(g, 'M-20 15 -11 29 -5 47 -8 77 -14 83 -18 56Z', p.shade);
    line(g, 'M4 -1 Q11 8 8 20 M-12 7 -15 13', p.shade, 1.6);
  }

  if (id === 1 || id === 3) {
    fill(g, 'M-19 44 -13 33 19 35 20 55 15 89 17 101 -13 109 -21 89Z', cloth, INK, 3);
    fill(g, 'M-17 47 -11 37 13 39 15 51 10 73 -16 80Z', accent, INK, 2);
    fill(g, 'M-13 46 -9 41 9 42 9 48 -10 54Z', p.glow);
    fill(g, 'M-14 67 11 56 9 69 -14 77Z', p.b);
    line(g, 'M-14 53 5 48 M-11 58 4 54 M-11 64 2 59 M-12 90 8 83 M-11 98 9 92', p.pale, 1.4);
    if (id === 3) {
      fill(g, 'M4 39 13 39 13 67 7 73 3 69Z', p.c, INK, 1.5);
      line(g, 'M9 45 8 66', p.glow, 2.6);
    }
  } else {
    const plate = id === 2
      ? 'M-24 31 -15 19 14 20 25 35 26 76 17 96 -19 101 -28 86Z'
      : 'M-22 42 -15 31 15 30 24 45 22 80 17 103 -18 104 -24 91Z';
    fill(g, plate, p.c, INK, 3.5);
    fill(g, 'M-20 47 -12 38 11 35 19 48 17 77 8 90 -17 94 -20 83Z', accent, INK, 2);
    fill(g, 'M-16 46 -8 42 9 40 13 45 7 59 -12 66 -14 60Z', p.glow);
    fill(g, 'M-20 73 -11 74 5 66 15 51 15 78 7 87 -17 91Z', p.b);
    fill(g, 'M-23 75 -17 71 -17 90 16 83 23 80 21 94 -16 103 -23 95Z', p.fold, INK, 2);
    line(g, 'M-14 47 -8 44 8 42 M-13 68 -11 72 6 64 M-14 89 6 85 M-13 96 6 91', p.pale, 1.8);
    if (id === 2) {
      fill(g, 'M-12 27 12 25 18 34 -15 40 -19 35Z', p.a, INK, 2);
      fill(g, 'M-6 53 3 49 9 54 6 67 -2 73 -8 67Z', p.c, INK, 1.6);
      line(g, 'M-3 62 2 56 1 62 5 62 -1 67', p.pale, 1.6);
    } else {
      line(g, 'M-4 48 -4 55 M0 47 0 54 M4 46 4 53', p.b, 2);
    }
  }
  g.restore();

  g.save();
  translate(g, wrist);
  g.rotate(Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) - Math.PI / 2);
  g.scale(thick, thick);
  if (pose === 'throw') g.rotate(-.13);
  fist(g, p, id, far);
  g.restore();
}
function fist(g, p, id, far) {
  const large = id === 0 || id === 2;
  if (large) {
    fill(g, 'M-17 -9 -24 2 -26 19 -19 31 -9 35 5 33 15 27 20 22 21 7 14 -9 5 -12Z', far ? p.b : p.a, INK, 3.7);
    fill(g, 'M-18 -4 10 -8 17 1 11 11 -13 15 -22 9Z', p.glow, INK, 2);
    fill(g, 'M-24 14 -15 15 -12 23 5 19 17 12 20 17 15 27 5 33 -8 34 -18 30Z', p.b);
    fill(g, 'M5 6 16 4 23 10 22 22 15 25 5 21 2 15Z', p.c, INK, 2);
    fill(g, 'M6 8 14 7 19 11 18 15 9 17 5 14Z', p.a);
    line(g, 'M-18 1 -11 -2 10 -5 M-17 8 -15 12 M-11 6 -9 10 M-5 5 -3 9 M1 3 3 7 M10 11 16 10 M-11 27 -4 26', p.pale, 1.4);
    line(g, 'M-21 20 -17 24 -11 26 3 23 M-15 30 -7 32', INK, 1.8);
    if (id === 2) line(g, 'M-19 17 -10 19 1 16', p.glow, 2.5);
  } else {
    fill(g, 'M-13 -8 -19 0 -21 12 -19 22 -13 27 -2 29 11 25 18 18 18 6 11 -6 4 -10Z', far ? p.b : p.a, INK, 3.5);
    fill(g, 'M-16 0 -9 -5 7 -6 12 0 9 7 -13 11 -17 8Z', p.glow, INK, 1.6);
    fill(g, 'M-18 13 -9 14 -7 19 2 16 13 9 17 13 15 22 6 26 -8 27 -15 22Z', p.c);
    fill(g, 'M4 6 12 3 18 7 21 14 18 19 12 19 4 15Z', p.cloth, INK, 1.7);
    line(g, 'M-12 2 -7 -1 6 -3 M-12 7 -10 9 M-6 6 -4 8 M0 4 2 6 M10 10 14 8 M-12 19 -8 23 0 23', p.pale, 1.4);
  }
}
function body(g, p, id, dims, chest, hip) {
  g.save();
  localSegment(g, chest, hip, 100, dims.shoulder / 35);
  fill(g, 'M-14 -21 -7 -35 19 -38 30 -27 23 -19 28 -9 45 -3 46 13 33 31 28 55 31 79 34 94 24 111 -1 121 -27 115 -36 97 -32 78 -35 45 -45 20 -43 3 -30 -9Z',
    id === 3 ? p.cloth : p.skin, INK, 4);

  if (id === 0 || id === 1) {
    if (id === 0) {
      fill(g, 'M-7 -23 8 -28 24 -24 23 -12 36 7 29 24 21 32 27 39 20 56 15 81 -4 92 -21 86 -20 46 -29 27 -33 7Z', p.lit);
      fill(g, 'M-14 -19 -1 -23 6 -12 23 -15 33 4 18 1 5 7 -7 2 -18 9Z M-34 18 -13 20 3 31 15 23 31 18 26 35 10 41 -6 43 -23 34Z M4 43 22 43 18 49 4 51 -1 61 14 57 18 61 12 74 0 75 -8 87 -19 89 -12 73 -13 59 -7 45Z', p.shade);
      line(g, 'M-16 -13 -8 -5 -4 0 M8 1 24 -1 31 5 M-19 17 -7 19 2 25 4 36 M-25 31 -10 36 1 35 M8 38 26 31 M-6 49 3 46 19 46 M-8 62 -2 58 13 59 M-8 73 -2 71 10 71', p.deep, 1.7);
      line(g, 'M-17 10 -10 11 -4 14 M8 13 17 8 26 9 M-4 48 1 46 M-8 64 -6 61', p.pale, 1.4);
    } else {
      fill(g, 'M-29 14 29 13 31 54 22 71 -27 69 -35 48Z', p.fold, INK, 2);
      fill(g, 'M-30 48 -8 53 11 43 28 41 30 51 14 65 -29 63Z', p.cloth);
      fill(g, 'M-19 69 22 69 21 84 -19 87Z', p.lit);
      fill(g, 'M-23 72 -10 70 0 76 27 69 24 89 -16 91Z', p.shade);
      line(g, 'M-12 72 1 75 8 70 M-4 82 -1 83 M-9 40 2 47 18 40', p.deep, 1.8);
      line(g, 'M-4 -20 4 -12 19 -15 M-5 -5 0 3 10 4 21 0', p.lit, 1.9);
    }

    const jacket = id === 0 ? p.cloth : p.a;
    const jacketShade = id === 0 ? p.fold : p.b;
    const jacketEdge = id === 0 ? p.sheen : p.glow;
    const left = id === 0
      ? 'M-33 -22 -18 -30 -5 -16 -15 -4 -19 17 -14 36 -22 65 -13 93 -25 106 -43 100 -38 81 -39 61 -45 31 -50 16 -43 1Z'
      : 'M-34 -22 -18 -29 -7 -14 -18 -3 -19 16 -13 24 -9 54 -24 72 -40 67 -39 53 -45 33 -50 12 -45 0Z';
    const right = id === 0
      ? 'M26 -28 41 -22 43 -9 51 8 44 26 39 42 32 67 39 92 33 107 13 110 20 93 18 72 23 49 21 34 28 21 36 7 24 -3Z'
      : 'M25 -26 40 -21 42 -9 50 9 43 33 38 44 36 62 21 72 11 65 19 51 23 42 21 33 29 16 35 7 23 -4Z';
    fill(g, left, jacket, INK, 3.5);
    fill(g, right, jacket, INK, 3.5);
    fill(g, 'M-33 -20 -18 -26 -9 -15 -18 2 -29 14 -23 41 -34 29 -43 13 -38 0Z M29 -24 37 -19 41 -8 48 7 39 18 31 22 37 6 27 -3Z', jacketEdge, INK, 1.7);
    fill(g, 'M-39 31 -30 42 -29 54 -20 63 -37 60Z M37 24 43 19 37 43 29 53 30 36Z', jacketShade);
    line(g, 'M-32 -17 -20 -22 -12 -15 -20 -2 M-44 7 -46 14 -39 29 M-36 44 -31 51 M28 -20 35 -18 40 -7 M41 11 37 17 M33 35 30 45', jacketEdge, 1.6);
    if (id === 0) {
      fill(g, 'M-41 61 -21 66 -19 75 -36 70Z M23 51 36 47 33 56 22 61Z', p.fold, INK, 1.6);
      line(g, 'M-37 65 -22 69 M24 55 32 51 M-32 74 -30 86 -37 93 M25 72 27 85 22 94 M-35 99 -28 100 -24 97 M19 104 29 102', p.sheen, 1.6);
      line(g, 'M-37 -16 -42 -7 -44 0 M42 -5 46 3 M35 64 32 73 34 83', p.glow, 1.7);
      fill(g, 'M-28 31 -25 32 -24 42 -27 40Z M28 41 31 38 30 45 27 48Z', p.a, INK, 1);
    } else {
      fill(g, 'M-40 47 -20 49 -17 55 -32 57 -39 54Z M21 45 36 39 34 46 21 52Z', p.b, INK, 1.5);
      line(g, 'M-36 48 -21 51 M23 47 32 43 M-12 39 -11 45 -18 57 -24 66 M22 53 15 64 M-35 62 -28 63 M31 61 36 53', p.pale, 1.6);
      fill(g, 'M-16 47 -12 48 -15 56 -19 56Z M28 2 33 5 30 10 26 7Z', p.pale, INK, 1.2);
      fill(g, 'M-43 2 -36 -2 -31 6 -36 17 -43 13Z', p.c, INK, 1.6);
      line(g, 'M-38 3 -39 10 -34 7', p.pale, 1.4);
    }
  } else {
    fill(g, 'M-17 -18 -7 -24 3 -15 24 -19 37 -9 47 4 46 24 37 44 33 68 38 91 28 108 -29 110 -41 97 -37 75 -38 57 -43 34 -51 10 -43 -6 -27 -12Z', p.fold, INK, 4);
    fill(g, 'M-36 -7 -22 -12 -4 -4 3 3 23 -6 37 -8 47 5 41 25 32 39 29 60 34 82 27 98 -31 101 -36 87 -32 71 -36 49 -45 25 -49 8Z', id === 2 ? p.b : p.cloth, INK, 2.5);
    fill(g, 'M-40 0 -25 -7 -7 2 1 11 -6 33 -25 42 -39 32 -45 13Z M9 9 23 -1 36 -3 42 6 37 25 26 34 6 30Z', id === 2 ? p.a : p.c, INK, 2);
    fill(g, 'M-40 2 -25 -3 -8 5 -6 12 -29 11 -38 19Z M13 11 26 1 35 0 40 7 21 13 12 20Z', id === 2 ? p.glow : p.sheen);
    if (id === 2) {
      fill(g, 'M-29 45 -9 37 0 42 1 62 -17 70 -34 64Z M8 40 26 38 30 46 28 60 11 63Z M-30 74 -13 73 -9 87 -12 97 -29 96 -34 89Z M-5 72 13 66 27 66 31 85 22 98 2 96Z', p.a, INK, 2.2);
      fill(g, 'M-25 47 -11 42 -4 44 -3 49 -24 55 -31 54Z M12 43 24 41 27 46 13 51Z M1 75 19 70 25 70 27 76 10 81Z', p.glow);
      fill(g, 'M-9 4 1 5 10 1 8 28 12 43 7 55 1 64 -5 53 -3 40 -8 31 -13 17Z', p.c, INK, 2);
      fill(g, 'M-6 13 0 11 5 14 4 25 -1 30 -6 25Z', p.cloth, INK, 1.7);
      line(g, 'M-3 16 2 14 1 22 -2 24', p.pale, 2);
      line(g, 'M-38 6 -26 1 -14 6 M-28 24 -17 19 M16 15 32 8 M20 23 29 19 M-26 59 -16 56 M8 86 23 81', p.pale, 1.6);
      fill(g, 'M-45 -1 -39 -6 -27 -8 -27 0 -41 14 -47 11Z M36 -6 42 -4 48 3 49 12 42 14Z', p.c, INK, 2);
      line(g, 'M-43 2 -33 -3 M41 0 46 5', p.glow, 2);
    } else {
      fill(g, 'M-35 38 -23 43 -2 40 7 34 25 37 35 32 25 56 17 61 -5 52 -24 62 -32 58Z', p.fold, INK, 2);
      fill(g, 'M-37 63 -17 64 1 56 30 58 29 75 13 77 -4 70 -29 81Z', p.c, INK, 2);
      fill(g, 'M-35 83 -27 81 -17 83 -22 96 -33 95Z M8 80 27 78 32 86 24 96 10 98Z', p.sheen, INK, 1.7);
      fill(g, 'M-10 75 -2 72 7 89 5 99 -2 99Z', p.fold);
      line(g, 'M-39 10 -29 7 -11 15 -7 20 -17 24 M14 18 27 11 36 11 M-30 51 -23 55 -8 48 M8 43 26 45 M-26 69 -16 69 M6 66 23 66', p.a, 2.2);
      line(g, 'M-30 8 -24 9 -20 11 M22 14 31 11 M-27 51 -23 53 M10 42 17 43', p.pale, 1.3);
      fill(g, 'M-44 1 -34 -5 -29 -1 -35 10 -45 17 -48 9Z M36 -5 43 -1 48 7 43 12 36 7Z', p.fold, INK, 2);
      line(g, 'M-44 7 -36 0 M41 0 45 6', p.glow, 1.8);
    }
  }

  // Portrait-specific tailoring on the articulated torso: zips, straps and brushed edges.
  if (id < 2) {
    const edge = id === 1 ? '#ffd2e6' : '#cac2c5';
    line(g, 'M-17 -1 -18 15 -16 25 -15 37 M25 -5 34 8 29 17 M-39 22 -34 34 M33 21 30 31', edge, 1);
    line(g, 'M-20 5l4 0 M-20 8l4 0 M-20 11l4 0 M-20 14l4 0 M-20 17l4 0 M-19 20l4 0 M-18 23l4 0 M-17 26l4 0 M-17 29l4 0', id === 1 ? p.off : '#888194', 1.05);
    line(g, 'M-40 7 -37 13 M-42 11 -39 16 M-42 15 -39 20 M39 9 44 6 M38 13 44 9 M35 17 40 14', p.sheen, 1.4);
    if (id === 1) {
      ellipse(g, -31, 5, 3, 3, '#cfbdc9', INK, 1);
      ellipse(g, 36, 5, 2.8, 2.8, '#efe1ed', INK, 1);
    }
  } else if (id === 2) {
    fill(g, 'M-34 -10 -21 -13 -8 6 -12 13 -25 10 -36 -3Z M29 -8 38 -1 24 20 14 15Z', p.a, INK, 2);
    fill(g, 'M-29 -4 -18 -1 -15 5 -22 11 -30 6Z M23 2 29 7 22 15 16 11Z', '#71666a', INK, 2);
    line(g, 'M-27 0 -20 2 -18 5 M21 11 26 6 M-24 53 -14 47 M15 48 23 44', '#f4d8a8', 1.3);
  } else {
    fill(g, 'M-38 -4 -28 -9 -18 -1 -12 19 -18 27 -24 23 -26 10Z M26 -5 34 -4 26 18 20 24 13 21Z', p.fold, INK, 1.5);
    line(g, 'M-34 -3 -27 -5 -22 4 -18 18 M28 0 23 13 19 19 M-22 43 -9 40 M11 52 25 47 M-26 76 -20 69', p.sheen, 1.2);
  }

  fill(g, 'M-36 91 -18 94 5 92 32 87 36 97 31 104 9 108 -13 110 -33 106Z', p.fold, INK, 3);
  fill(g, 'M-15 94 4 94 17 91 18 105 6 112 -13 109 -19 101Z', p.c, INK, 2);
  fill(g, 'M-12 96 4 96 14 94 14 102 5 107 -10 105 -14 101Z', p.a, INK, 1.3);
  fill(g, 'M-8 98 8 97 9 101 4 104 -7 102Z', p.fold);
  line(g, 'M-34 96 -23 98 M-12 98 -9 96 9 96 M20 96 29 93', p.pale, 1.4);
  line(g, 'M-22 94 -22 106 M24 91 25 105 M-27 110 -17 114 M3 113 12 113 20 109', p.sheen, 1.7);
  g.restore();
}
function tails(g, p, id, chest, hip, time, speed, pose, t) {
  const attacking = isAttack(pose) && t > .2 && t < .65;
  const motion = Math.min(Math.abs(speed || 0) / 15, 1);
  const flutter = Math.sin(time * (7 + motion * 4));
  const root = torsoPoint(chest, hip, 7, -18);
  g.save();
  translate(g, root);
  const floor = pose === 'down' ? eased(t) : 0;
  g.rotate(-floor * .1 + flutter * .08 * (1 - floor) - (attacking ? .12 : 0));
  g.scale(1 + motion * .22 + (attacking ? .09 : 0), 1 - floor * .67);
  if (id === 0) {
    fill(g, 'M12 -10 Q-18 -21 -47 -7 Q-77 5 -97 -10 Q-125 -30 -153 -25 L-178 -31 -166 -20 -186 -17 -172 -10 -188 -2 Q-170 2 -152 -2 Q-129 -9 -107 13 Q-84 36 -63 23 Q-37 9 -17 15 L2 19 16 7Z', p.b, INK, 4);
    fill(g, 'M7 -10 Q-22 -16 -51 -4 Q-75 8 -97 -8 Q-124 -27 -154 -23 L-175 -28 -162 -20 -182 -15 Q-158 -15 -147 -18 Q-124 -20 -108 -4 Q-87 15 -67 12 Q-47 5 -20 1 L6 8Z', p.a);
    fill(g, 'M-8 -8 Q-30 -11 -54 1 Q-76 13 -95 2 Q-118 -17 -140 -19 L-160 -19 Q-129 -28 -105 -11 Q-79 8 -61 0 Q-38 -11 -8 -8Z M-158 -8 -178 -5 -182 -2 -166 -1Z', p.glow);
    fill(g, 'M-68 15 Q-48 6 -26 8 L-45 15 -40 17 Q-59 22 -67 26 Q-86 31 -101 17 L-118 1 Q-101 13 -89 17 Q-76 21 -68 15Z', p.c);
    line(g, 'M-24 -9 Q-42 -7 -56 0 Q-69 7 -81 4 M-108 -8 Q-127 -24 -147 -23 M-148 -13 -168 -9 M-70 21 Q-54 13 -37 11', p.pale, 1.7);
    g.rotate(.1 + .08 * flutter);
    fill(g, 'M2 5 Q-26 8 -49 28 Q-68 49 -97 45 Q-121 41 -139 49 L-168 64 -156 64 -163 74 -143 67 -142 73 Q-112 52 -97 61 Q-63 67 -43 48 Q-19 22 9 19Z', p.b, INK, 3.4);
    fill(g, 'M-43 34 Q-63 56 -102 51 Q-124 47 -152 63 Q-121 40 -99 46 Q-74 50 -56 32 Q-36 17 -15 13Z', p.a);
    line(g, 'M-16 17 Q-38 21 -50 37 M-85 52 -104 49 Q-125 48 -145 60', p.glow, 1.7);
  } else if (id === 3) {
    fill(g, 'M15 -10 Q-14 -20 -43 -6 Q-70 5 -89 -3 Q-115 -22 -141 -17 L-168 -20 -158 -11 -179 -7 -171 -2 Q-149 3 -132 -2 Q-113 -5 -91 12 Q-69 25 -48 16 Q-19 8 7 18Z', p.b, INK, 4);
    fill(g, 'M6 -9 Q-20 -12 -47 0 Q-68 10 -87 2 Q-112 -14 -134 -14 L-165 -18 -153 -9 -168 -6 Q-144 -6 -129 -8 Q-110 -8 -93 6 Q-75 19 -57 11 Q-29 2 4 6Z', p.a);
    line(g, 'M-14 -7 Q-35 -6 -50 1 Q-69 10 -83 4 Q-104 -9 -116 -11 M-128 -13 -148 -13 M-99 7 Q-88 16 -81 16', p.pale, 2);
    g.rotate(.13 + .12 * flutter);
    fill(g, 'M4 6 Q-31 7 -53 28 Q-71 44 -94 37 Q-111 30 -133 41 L-142 47 -153 48 -146 53 -155 61 -134 62 Q-115 44 -96 52 Q-65 62 -42 42 Q-19 20 11 20Z', p.c, INK, 3.5);
    fill(g, 'M-18 18 Q-39 20 -63 42 Q-81 49 -95 43 Q-121 33 -141 50 Q-118 43 -97 50 Q-70 59 -46 37Z', p.a);
    line(g, 'M-34 25 Q-47 31 -55 38 M-79 45 Q-93 46 -103 41 M-119 41 -128 44 -134 48', p.glow, 1.7);
  }
  g.restore();
}

function collar(g, p, id, chest, hip) {
  if (id !== 0 && id !== 3) return;
  g.save();
  const root = torsoPoint(chest, hip, 7, -17);
  translate(g, root);
  g.rotate(Math.atan2(hip[1] - chest[1], hip[0] - chest[0]) - Math.PI / 2);
  fill(g, 'M-27 -10 Q-17 -16 1 -14 Q16 -17 28 -9 L33 1 28 11 16 14 -12 12 -27 7 -31 -1Z', p.a, INK, 3.5);
  fill(g, 'M-29 -3 Q-10 5 10 3 L26 -3 28 6 18 11 -5 10 -24 5Z', p.b);
  fill(g, 'M-23 -10 -6 -12 5 -9 25 -9 28 -5 13 -1 2 0 -7 -4 -22 -4Z', p.glow);
  line(g, 'M-26 -7 -11 -9 -1 -6 11 -7 23 -7 M-19 4 -11 7 7 8 17 5 M24 2 29 0', p.pale, 1.7);
  if (id === 3) {
    fill(g, 'M-19 0 -8 2 -9 9 -19 7Z', p.c, INK, 1.4);
    line(g,'M-17 3 -12 5',p.glow,1.6);
  }
  g.restore();
}
function ponytail(g, p, time, speed, pose, t) {
  g.save();
  g.translate(-19, -30);
  g.rotate(Math.sin(time * 6.3) * .11 - Math.min(Math.abs(speed || 0) / 48, .28) + (pose === 'down' ? 1.8 * eased(t) : 0));
  fill(g, 'M14 2 Q14 -16 -2 -23 Q-24 -35 -46 -20 Q-60 -11 -71 11 Q-90 45 -78 68 Q-71 84 -82 97 L-94 105 -80 101 -86 111 Q-61 98 -60 79 Q-52 88 -56 100 Q-37 87 -38 67 L-46 46 Q-42 64 -34 72 Q-40 54 -30 29 Q-19 8 -11 4 L4 13Z', p.hair, INK, 3.7);
  fill(g, 'M-1 -20 Q-23 -27 -43 -15 Q-58 -3 -68 24 Q-76 45 -70 66 Q-64 87 -80 103 Q-59 93 -58 76 Q-53 61 -60 47 Q-57 15 -34 -4 Q-13 -14 0 -6Z', p.hairShadow);
  fill(g, 'M-3 -18 Q-25 -33 -49 -13 Q-69 5 -75 31 Q-57 10 -48 0 Q-32 -15 -16 -17 7 -9 4 3 Q13 -8 -3 -18Z', p.sheen);
  fill(g, 'M-70 64 Q-61 84 -80 103 Q-57 93 -59 71 L-63 54 Q-63 68 -64 77Z M-52 64 Q-43 81 -55 98 Q-37 87 -39 68 L-48 42 Q-48 52 -46 59 Q-49 69 -52 64Z', p.a);
  fill(g, 'M-69 85 Q-73 98 -82 101 L-86 108 Q-67 99 -63 87Z M-42 75 Q-43 89 -55 98 Q-40 90 -39 79Z', p.glow);
  line(g, 'M-6 -17 Q-22 -21 -37 -13 Q-49 -7 -55 4 M-34 -3 Q-50 8 -55 27 Q-61 46 -54 63 M-68 21 Q-83 52 -75 63 M-60 83 Q-65 95 -73 99 M-40 73 Q-41 82 -45 86', p.off, 1.7);
  line(g, 'M-75 8 Q-86 24 -89 42 M-43 -23 Q-56 -20 -65 -11', p.hair, 2);
  fill(g, 'M-7 -12 7 -13 13 -8 11 1 1 7 -8 4 -11 -3Z', p.a, INK, 2);
  line(g, 'M-6 -8 4 -9 9 -5 M-5 1 3 2 7 -1', p.pale, 1.3);
  g.restore();
}
function kaiHead(g, p, tense, blink) {
  fill(g, 'M-26 -20 -18 -33 3 -38 22 -33 27 -18 31 -6 30 1 39 7 37 11 30 13 30 22 22 31 10 32 -4 23 -14 15 -26 9 -30 -2Z', p.skin, INK, 3.6);
  fill(g, 'M-14 -22 4 -29 20 -25 25 -14 25 -5 33 5 31 9 25 10 26 17 22 22 14 24 2 18 -4 10 -9 1 -20 -4Z', p.lit);
  fill(g, 'M-20 -12 -10 -9 -7 2 3 6 5 13 12 20 24 21 23 27 15 30 2 26 -4 20 -11 14 -23 9Z M-3 -13 9 -15 24 -10 22 -3 5 -6 -3 2Z', p.shade);
  fill(g, 'M-25 -6 -19 -9 -13 -4 -11 7 -15 13 -22 11 -27 2Z', p.skin, INK, 2.1);
  line(g,'M-23 -2 -18 -4 -15 0 -18 3 -16 7 M3 13 10 16 14 14 M29 7 34 8 M11 25 20 26', p.deep, 1.5);
  line(g,'M18 5 23 2 28 3 M15 10 20 9 M13 21 19 22', p.pale, 1.3);
  if (blink) {
    line(g, 'M6 -5 15 -3 23 -7', INK, 2.5);
  } else {
    fill(g, tense ? 'M3 -4 11 -2 24 -8 21 -1 11 2 5 1Z' : 'M4 -9 12 -7 25 -10 21 -3 11 0 5 -3Z', '#fff1e7', INK, 1.8);
    ellipse(g, 18, -5, 3.1, 3.8, p.b);
    ellipse(g, 19, -5.7, 1.65, 2.3, INK);
    ellipse(g, 19.7, -6.9, .7, .7, '#fff7d9');
  }
  fill(g, 'M0 -12 11 -11 23 -14 28 -12 21 -10 11 -7 4 -8Z', p.hairShadow, INK, 1.3);
  fill(g, tense ? 'M17 15 26 12 30 14 26 19 18 18Z' : 'M18 16 24 13 29 14 25 16Z', p.deep, INK, 1.1);
  if (tense) line(g, 'M20 15 27 14', '#fff1e7', 1.2);

  fill(g, 'M-22 2 -30 -13 -40 -5 -37 -21 -56 -15 -45 -31 -65 -34 -40 -44 -55 -57 -32 -52 -41 -69 -17 -58 -20 -77 -2 -62 4 -80 17 -58 34 -71 30 -51 50 -56 42 -43 58 -40 38 -31 54 -27 36 -23 36 -14 30 -20 29 -9 18 -15 13 -28 6 -14 5 -6 -3 -13 -9 -20 -15 -8 -19 2Z', p.hair, INK, 3.7);
  fill(g, 'M-48 -33 -31 -38 -44 -53 -27 -47 -29 -57 -12 -49 -17 -66 -4 -56 3 -68 9 -53 23 -58 20 -44 33 -47 27 -35 43 -38 28 -27 42 -27 36 -22 37 -15 21 -24 19 -15 13 -33 3 -9 -9 -26 -18 -7 -22 0 -29 -15 -37 -10 -32 -25 -51 -19 -38 -30Z', p.hairShadow);
  fill(g, 'M-37 -41 -22 -39 -48 -55 -28 -50 -36 -63 -14 -53 -17 -72 -2 -59 5 -75 14 -56 31 -67 25 -48 46 -53 34 -40 51 -40 33 -32 47 -29 30 -27 23 -33 23 -23 13 -38 1 -15 3 -32 -3 -26 -9 -31 -17 -16 -17 -30 -31 -20 -25 -32 -44 -25 -34 -35 -51 -34Z', '#fff1dc');
  fill(g, 'M-3 -55 3 -47 -6 -43 -20 -27 -16 -42 -26 -44Z M13 -53 19 -46 6 -30 9 -43Z M25 -49 27 -44 19 -36 17 -39Z', p.off);
  line(g,'M-30 -49 -20 -46 -27 -54 M-13 -56 -9 -47 -21 -35 M-1 -60 3 -55 1 -47 M14 -52 10 -42 M25 -45 18 -39 M-32 -35 -26 -35 -30 -29 M30 -33 36 -36', p.hairShadow, 1.6);
  line(g,'M-54 -33 -42 -37 M-38 -64 -24 -58 M-15 -69 -8 -62 M8 -71 13 -61 M28 -64 28 -56 M42 -52 36 -48 M47 -39 40 -38', p.pale, 1.45);
}
function vesperHead(g, p, tense, blink) {
  fill(g, 'M-27 -24 Q-13 -39 3 -37 L23 -29 29 -17 29 -6 36 3 36 7 29 9 30 16 22 28 14 31 1 22 -9 17 -25 13 -30 -4Z', p.skin, INK, 3.6);
  fill(g, 'M-7 -22 6 -31 20 -25 24 -15 25 -5 31 3 25 7 27 14 22 22 15 27 7 20 3 12 -4 6 -13 -3Z', p.lit);
  fill(g, 'M-22 -11 -10 -9 -8 4 6 8 9 16 18 21 26 18 23 26 14 31 -1 20 -11 17 -25 13Z M-3 -10 8 -15 22 -12 21 -6 7 -7Z', p.shade);
  fill(g, 'M-23 -1 -15 -6 -10 -2 -10 8 -14 14 -20 13 -26 6Z', p.skin, INK, 2);
  line(g, 'M-21 2 -16 0 -14 4 -17 5 -15 9 M28 5 32 5 M11 22 17 25', p.deep, 1.5);
  ellipse(g, -18, 10, 2.25, 2.8, p.pale, INK, 1.2, -.2);
  line(g, 'M-20 13 -20 18 -17 21 -14 19 -13 13', p.pale, 1.8);
  if (blink) {
    line(g, 'M5 -5 16 -4 24 -8', INK, 2.3);
  } else {
    fill(g, 'M2 -8 10 -10 26 -12 22 -5 14 -2 7 -4Z', p.a);
    fill(g, 'M4 -7 12 -7 25 -11 22 -5 15 -2 8 -3Z', '#fff1eb', INK, 1.6);
    ellipse(g, 18, -6, 2.9, 3.4, p.a);
    ellipse(g, 19.2, -6.7, 1.5, 2, INK);
    ellipse(g, 19.8, -8, .65, .65, '#fff8e6');
    line(g, 'M21 -7 25 -10 28 -13', INK, 1.4);
  }
  fill(g, 'M3 -13 12 -16 22 -17 26 -15 21 -13 10 -12 4 -10Z', p.hairShadow, INK, 1.2);
  fill(g, 'M15 15 23 11 29 12 26 15 20 17Z', p.b, INK, 1.1);
  if (tense) line(g, 'M19 15 24 13 27 13', '#fff1e7', 1.1);
  line(g, 'M10 9 16 8 M20 19 24 17 M26 0 28 1', p.pale, 1.3);

  fill(g, 'M-26 18 -34 9 Q-42 -1 -38 -18 Q-35 -37 -14 -46 Q6 -54 22 -40 Q31 -37 35 -25 L32 -21 27 -26 Q21 -19 18 -16 L19 -24 8 -17 Q-4 -10 -10 -11 L-11 1 -17 -6 -24 -1 -24 11 -21 17Z', p.hair, INK, 3.5);
  fill(g, 'M-35 -18 Q-30 -37 -12 -44 Q9 -50 21 -39 L17 -32 Q-1 -30 -12 -17 L-17 -9 -25 -8 -31 1 -36 -4Z', p.hairShadow);
  fill(g, 'M-30 -21 Q-23 -39 -7 -43 Q6 -46 17 -39 L11 -36 Q-1 -40 -11 -31 Q-21 -22 -24 -11Z M-16 -11 Q-4 -29 18 -31 L29 -26 Q16 -25 6 -18 L-5 -13Z', p.sheen);
  fill(g, 'M-18 -5 Q-9 -11 -4 -18 Q7 -33 20 -34 L27 -31 29 -23 24 -22 24 -28 Q13 -28 5 -17 Q-3 -7 -15 -4Z', p.b);
  line(g, 'M-30 -20 Q-23 -34 -10 -39 Q0 -43 7 -41 M-17 -16 Q-12 -25 -4 -30 M3 -24 Q14 -32 22 -31 M-29 -8 -31 0 -29 8', p.off, 1.65);
  line(g, 'M-13 -8 Q-6 -10 0 -16 M23 -32 28 -29', p.glow, 1.5);
}
function onyxHead(g, p, tense) {
  fill(g, 'M-30 -22 Q-34 -38 -12 -47 Q5 -53 22 -43 Q34 -35 33 -17 L34 -6 40 3 36 10 31 12 31 22 22 34 2 35 -11 29 -23 17 -31 12 -37 1Z', p.skin, INK, 4);
  fill(g, 'M-18 -37 Q-4 -47 11 -43 Q26 -40 28 -30 L27 -17 20 -11 -11 -13 -22 -24Z', p.lit);
  fill(g, 'M-28 -29 -21 -36 -24 -24 -18 -16 -20 -8 -15 1 -14 13 -19 20 -30 12 -34 0Z M10 -15 25 -18 31 -12 34 -3 37 5 32 9 24 5 22 -5Z', p.shade);
  line(g, 'M-23 -35 Q-11 -45 3 -45 M-12 -37 Q-1 -43 11 -40 M-7 -31 10 -34 19 -30 M-8 -26 9 -29 20 -26', p.shade, 1.6);
  line(g, 'M-11 -42 Q4 -48 17 -41 M17 -35 23 -33 M29 -3 33 2 34 5', p.off, 1.3);
  fill(g, 'M-30 -4 -24 -9 -16 -5 -13 5 -19 14 -25 13 -32 4Z', p.skin, INK, 2);
  line(g,'M-27 -1 -21 -4 -18 0 -21 3 -19 7', p.deep, 1.5);

  fill(g, 'M-29 -16 -14 -20 0 -21 10 -19 20 -23 31 -21 37 -15 35 -6 30 -1 22 0 16 -3 10 1 1 2 -9 -4 -18 -9 -28 -7Z', p.c, INK, 3.2);
  fill(g, 'M-15 -17 0 -18 10 -16 11 -7 6 -2 -3 -3 -10 -8Z M17 -17 24 -20 31 -18 34 -14 32 -7 27 -4 20 -5 16 -9Z', p.a, INK, 2);
  fill(g, 'M-11 -15 -1 -16 5 -14 5 -9 -1 -7 -7 -10Z M20 -16 28 -18 32 -14 28 -11 21 -11Z', p.glow);
  line(g, 'M-13 -13 -8 -16 4 -16 M-6 -8 2 -6 6 -8 M20 -16 26 -18 31 -15 M25 -8 30 -10 M-24 -13 -19 -14', p.pale, 1.65);
  line(g, 'M-3 -14 -6 -9 M1 -14 -2 -9 M25 -16 22 -12 M28 -16 26 -13', p.off, 1.2);
  fill(g, 'M-18 5 -10 10 -5 14 4 11 8 7 17 4 25 6 33 12 32 25 25 32 19 39 6 37 1 40 -11 32 -17 25 -16 16 -21 10Z', p.hair, INK, 3.2);
  fill(g, 'M-15 10 -8 15 1 17 7 12 16 9 25 11 29 15 25 18 16 17 9 20 8 26 1 28 -9 23 -14 18Z', p.hairShadow);
  fill(g, tense ? 'M9 16 18 13 27 14 27 19 21 23 12 22 8 20Z' : 'M10 16 17 13 25 14 27 16 21 19 13 19Z', p.lit, INK, 1.4);
  if (tense) line(g, 'M12 17 23 16', '#fff1e7', 1.5);
  fill(g, 'M-10 24 -4 24 0 29 9 28 7 34 1 36 -7 30Z M22 24 28 21 25 29 18 34 14 30Z', p.sheen);
  line(g, 'M-13 17 -11 22 M-8 26 -5 29 M-2 29 1 33 M24 26 20 30 M14 6 19 4 24 6 M-25 9 -24 12', p.off, 1.2);
}
function reiHead(g, p, tense) {
  fill(g, 'M-36 17 -45 3 -44 -17 -41 -30 -54 -29 -46 -36 -33 -41 -38 -50 -24 -47 -7 -53 13 -49 29 -40 37 -27 38 -15 40 -5 36 8 30 19 33 28 19 35 3 35 -9 28 -26 27Z', p.fold, INK, 4);
  fill(g, 'M-45 -34 -30 -40 -34 -47 -21 -44 -6 -50 13 -47 28 -39 34 -29 25 -25 15 -34 1 -35 -13 -28 -25 -14 -29 2 -24 18 -13 29 -26 26 -34 18 -42 4 -41 -15 -37 -33Z', p.cloth);
  fill(g, 'M-36 -26 -25 -39 -9 -44 8 -44 21 -38 26 -30 17 -33 3 -36 -9 -31 -23 -23 -31 -11Z', p.sheen);
  fill(g, 'M-27 -9 -16 -25 -1 -34 14 -34 26 -27 35 -16 34 -2 27 10 29 19 16 29 3 27 -7 22 -17 17 -24 5Z', p.c, INK, 2.8);
  fill(g, 'M-24 -5 -12 -14 2 -15 15 -16 25 -21 34 -20 38 -13 36 -3 29 4 16 8 6 10 -6 9 -18 5Z', p.fold, INK, 2.4);
  fill(g, 'M-18 -3 -9 -9 3 -8 13 -10 24 -14 34 -15 35 -11 33 -5 25 -1 13 1 1 5 -9 4Z', p.a, INK, 1.6);
  fill(g, tense ? 'M-12 -3 -3 -5 6 -4 20 -8 32 -12 31 -7 19 -3 8 -1 -1 2Z' : 'M-14 -3 -7 -6 4 -5 14 -7 25 -11 33 -12 31 -6 24 -3 14 -2 1 2 -7 1Z', p.glow);
  line(g, 'M-6 -4 3 -3 12 -5 19 -7 M23 -8 30 -9', p.pale, 1.7);
  line(g, 'M-13 -9 -6 -10 M-13 5 -2 7 M11 5 19 3 25 1 M-22 -2 -21 4 -16 9', p.sheen, 1.5);
  fill(g, 'M-15 10 -6 9 6 12 15 7 26 7 32 4 29 14 30 21 17 29 6 29 -6 23 -14 20Z', p.cloth, INK, 2.25);
  fill(g, 'M-10 12 5 15 15 10 25 10 27 13 17 16 12 22 5 24 -5 19 -11 18Z', p.sheen);
  fill(g, 'M5 23 13 20 22 14 28 13 27 19 17 26 9 27Z', p.fold);
  line(g, 'M-7 15 1 17 M0 21 5 23 M13 18 19 14 25 13 M23 23 27 20', p.a, 1.7);
  line(g, 'M-33 -22 -26 -33 -16 -40 -9 -42 M1 -44 9 -43 17 -40 M-38 -6 -37 4 -32 10 M-31 13 -22 23 -15 25 M-1 29 8 32 18 31', p.glow, 1.55);
  fill(g, 'M-30 -2 -24 -7 -19 -3 -18 3 -23 9 -29 7Z', p.c, INK, 1.8);
  fill(g, 'M-27 0 -24 -3 -21 -1 -21 3 -24 6 -27 4Z', p.a);
  line(g, 'M-26 2 -23 0 -22 2', p.pale, 1.3);
}
function head(g, p, id, dims, joint, chest, hip, pose, t, time, speed) {
  const lean = Math.atan2(chest[0] - hip[0], hip[1] - chest[1]);
  const tilt = pose === 'down' ? -.9 * eased(t) : pose === 'hurt' ? -.29 : pose === 'win' ? -.14 : lean * .28;
  const tense = isAttack(pose) || pose === 'hurt';
  const blink = !tense && (time + id * .67) % 4.7 > 4.56;
  g.save();
  translate(g, joint);
  g.rotate(tilt);
  g.scale(dims.head, dims.head);
  if (id === 1) ponytail(g, p, time, speed, pose, t);
  if (!drawPortraitHead(g, id)) {
    if (id === 0) kaiHead(g, p, tense, blink);
    else if (id === 1) vesperHead(g, p, tense, blink);
    else if (id === 2) onyxHead(g, p, tense);
    else reiHead(g, p, tense);
  }
  g.restore();
}

/**
 * Draws a fighter at the current origin, with +x facing the opponent.
 * The caller mirrors the context when the fighter faces left and supplies time in seconds.
 */
export function drawFighter(ctx, f, time) {
  const id = Number.isInteger(f.id) && f.id >= 0 && f.id < 4 ? f.id : 0;
  const p = f.alt ? { ...P[id], ...ALTS[id] } : P[id];
  const dims = DIMENSIONS[id];
  const pose = f.pose || 'idle';
  const speed = (f.vx || 0) * (f.facing || 1);
  const now = Number.isFinite(time) ? time : 0;
  const {j,t,footTilt,backTilt} = sampleMotion(f, now);
  const spread = pose === 'down' ? 1 - eased(t) * .37 : 1;
  const farShoulder = torsoPoint(j[C], j[H], dims.shoulder * .71 * spread, -2);
  const nearShoulder = torsoPoint(j[C], j[H], -dims.shoulder * .86 * spread, 1);
  const farHip = torsoPoint(j[H], j[C], dims.waist * .46, -2);
  const nearHip = torsoPoint(j[H], j[C], -dims.waist * .43, -6);
  ctx.save();
  ctx.scale(dims.size, dims.size);
  if (pose === 'down') ctx.translate(0, -eased(t) * (id === 2 ? 11 : 5));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (id === 0 || id === 3) tails(ctx, p, id, j[C], j[H], now, speed, pose, t);
  leg(ctx, p, id, dims, farHip, j[FK], j[FA], true, backTilt);
  arms(ctx, p, id, dims, farShoulder, j[FE], j[FW], true, pose);
  leg(ctx, p, id, dims, nearHip, j[K], j[A], false, footTilt);
  body(ctx, p, id, dims, j[C], j[H]);
  collar(ctx, p, id, j[C], j[H]);
  head(ctx, p, id, dims, j[N], j[C], j[H], pose, t, now, speed);
  arms(ctx, p, id, dims, nearShoulder, j[E], j[W], false, pose);
  ctx.restore();
}

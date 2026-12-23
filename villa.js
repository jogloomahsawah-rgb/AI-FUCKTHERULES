/* VILLA — penggambar benda kantor (dipakai office.js 3D dan topview.js denah atas).
   Semua benda diam digabung jadi SATU mesh berwarna per titik (vertex color), jadi ratusan benda tetap ringan di HP.
   makeKit  = alat gambar (kotak bersudut halus, silinder, bola, kerucut).
   buildVilla = tanah, jalan, dan semua PROPS + DECOR dari layout.js. */
import { DECOR, PROPS, FLOORS, NODES, EDGES, ROOMS, OFFICE_X2, VX1, LANE, OZ1, OZ2 } from './layout.js?v=5';

export function makeKit(THREE) {
  const L = {}, layer = k => L[k] || (L[k] = { p: [], n: [], c: [], u: [] });
  const cur = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  /* tris: daftar segitiga di koordinat lokal benda; ao = bagian bawah sedikit lebih gelap supaya terasa menapak */
  function push(tris, color, x, y, z, o) {
    const g = layer(o.k || 'padat'); tmp.compose(v.set(x, y, z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0)), one).premultiply(cur);
    col.set(color); const R = col.r, G = col.g, B = col.b; let lo = 1e9, hi = -1e9; if (o.ao !== 0) for (let i = 1; i < tris.length; i += 3) { lo = Math.min(lo, tris[i]); hi = Math.max(hi, tris[i]); }
    const sh = o.ao === 0 || hi - lo < .25 ? null : y0 => .74 + .26 * Math.min(1, (y0 - lo) / Math.min(1.4, hi - lo));
    for (let i = 0; i < tris.length; i += 9) {
      const s0 = sh ? sh(tris[i + 1]) : 1, s1 = sh ? sh(tris[i + 4]) : 1, s2 = sh ? sh(tris[i + 7]) : 1;
      a.set(tris[i], tris[i + 1], tris[i + 2]).applyMatrix4(tmp); b.set(tris[i + 3], tris[i + 4], tris[i + 5]).applyMatrix4(tmp); c.set(tris[i + 6], tris[i + 7], tris[i + 8]).applyMatrix4(tmp);
      nn.copy(c).sub(b).cross(v.copy(a).sub(b)).normalize();
      [[a, s0], [b, s1], [c, s2]].forEach(([w, s]) => { g.p.push(w.x, w.y, w.z); g.n.push(nn.x, nn.y, nn.z); g.c.push(R * s, G * s, B * s); g.u.push(w.x * .16, w.z * .16); });
    }
  }
  /* segitiga dibalik kalau menghadap ke dalam (semua bentuk di sini cembung dan berpusat di 0) */
  const tri = (T, A, B, C) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const d = nx * (A[0] + B[0] + C[0]) + ny * (A[1] + B[1] + C[1]) + nz * (A[2] + B[2] + C[2]); d >= 0 ? T.push(...A, ...B, ...C) : T.push(...A, ...C, ...B); };
  const quad = (T, A, B, C, D) => { tri(T, A, B, C); tri(T, A, C, D); };
  function boxTris(w, h, d, r) {
    const T = [], H = [w / 2, h / 2, d / 2], I = H.map(x => x - r);
    for (let x = 0; x < 3; x++) { const y = (x + 1) % 3, z = (x + 2) % 3; for (const s of [-1, 1]) { const P = (i, j) => { const o = []; o[x] = s * H[x]; o[y] = i * I[y]; o[z] = j * I[z]; return o; }; quad(T, P(-1, -1), P(1, -1), P(1, 1), P(-1, 1));
      if (r) for (const s2 of [-1, 1]) { const E = (m, t) => { const o = []; o[z] = t * I[z]; o[x] = s * (m ? H[x] : I[x]); o[y] = s2 * (m ? I[y] : H[y]); return o; }; quad(T, E(1, -1), E(1, 1), E(0, 1), E(0, -1)); } } }
    if (r) for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) tri(T, [i * H[0], j * I[1], k * I[2]], [i * I[0], j * H[1], k * I[2]], [i * I[0], j * I[1], k * H[2]]);
    return T;
  }
  const cache = {}, geoTris = (key, mk) => cache[key] || (cache[key] = (() => { let g = mk(); if (g.index) g = g.toNonIndexed(); return Array.from(g.attributes.position.array); })());
  const K = {
    box: (w, h, d, cl, x, y, z, o = {}) => { const m = Math.min(w, h, d); push(boxTris(w, h, d, o.r ?? (m >= .14 ? Math.min(.07, m * .22) : 0)), cl, x, y, z, o); return K; },
    cyl: (r1, r2, h, cl, x, y, z, o = {}) => { const s = o.seg || 12; push(geoTris(`c${r1},${r2},${h},${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s)), cl, x, y, z, o); return K; },
    ball: (r, cl, x, y, z, o = {}) => { const t = geoTris('b' + (o.dt ?? 1), () => new THREE.IcosahedronGeometry(1, o.dt ?? 1)), sy = o.sy || 1, sx = o.sx || 1, sz = o.sz || 1; push(t.map((n, i) => n * r * (i % 3 === 1 ? sy : i % 3 ? sz : sx)), cl, x, y, z, o); return K; },
    /* atap limas: alas w x d, puncak pw x pd */
    roof: (w, h, d, pw, pd, cl, x, y, z, o = {}) => { const T = [], P = (i, j, t) => t ? [i * pw / 2, h / 2, j * pd / 2] : [i * w / 2, -h / 2, j * d / 2];
      quad(T, P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)); quad(T, P(-1, -1, 0), P(1, -1, 0), P(1, -1, 1), P(-1, -1, 1)); quad(T, P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)); quad(T, P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1));
      quad(T, P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0)); if (pw && pd) quad(T, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)); push(T, cl, x, y, z, { ao: 0, ...o }); return K; },
    at: (x, z, ry, s, fn, y = 0) => { const old = cur.clone(); cur.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s))); fn(); cur.copy(old); return K; },
    geo: k => { const g = L[k]; if (!g) return null; const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); o.computeBoundingSphere(); delete L[k]; return o; },
  };
  return K;
}

/* permukaan air: pola cahaya yang bisa diulang (offset digeser tiap frame oleh pemakainya) */
export function waterTexture(THREE, base = '#35c3ea', kuat = .5) {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), b = new THREE.Color(base).convertLinearToSRGB(), k = Math.PI * 2 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * k, Y = y * k, w = Math.sin(X * 2 + Math.sin(Y * 3) * 1.1) + Math.sin(Y * 2 + Math.sin(X * 2 + 1) * 1.3) + Math.sin(X + Y * 2 + 2), l = Math.pow(1 - Math.min(1, Math.abs(w) * .9), 3) * kuat, i = (y * n + x) * 4;
    im.data[i] = 255 * Math.min(1, b.r + l * .8); im.data[i + 1] = 255 * Math.min(1, b.g + l * .5); im.data[i + 2] = 255 * Math.min(1, b.b + l * .35); im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---- gambar tiap jenis PROPS. (k = kit, s = putaran acak tetap, c = warna) ---- */
const DAUN = [0x4f9e4a, 0x5fb255, 0x3f8c46, 0x74bf5c];
const P = {
  pohon(k, ry) { const d = i => DAUN[(Math.abs(ry * 7 | 0) + i) % 4]; k.cyl(.13, .22, 1.5, 0x8a6240, 0, .75, 0, { seg: 7 }).ball(.95, d(0), 0, 2.15, 0, { sy: .85 }).ball(.68, d(1), .55, 1.8, .3).ball(.62, d(2), -.5, 1.85, -.25).ball(.6, d(3), .05, 2.8, .05); },
  palem(k) { let x = 0; for (let i = 0; i < 6; i++) { k.cyl(.13 - i * .01, .16 - i * .01, .56, i % 2 ? 0xa37b4f : 0x94703f, x, .27 + i * .5, 0, { seg: 7, rz: -.1 }); x += .06; }
    for (let i = 0; i < 8; i++) k.at(x, 0, i * Math.PI / 4 + .2, 1, () => { k.box(.95, .05, .36, DAUN[i % 4], .5, 3.28, 0, { rz: .12 }).box(.95, .05, .28, DAUN[(i + 1) % 4], 1.32, 3.08, 0, { rz: -.62 }); }); [[.12, .12], [-.1, .1], [0, -.14]].forEach(([a, b]) => k.ball(.12, 0x8a5a2b, x + a, 3.08, b)); },
  pisang(k) { k.cyl(.1, .17, 1.2, 0xa9b85a, 0, .6, 0, { seg: 7 }); for (let i = 0; i < 6; i++) k.at(0, 0, i * Math.PI / 3, 1, () => k.box(1.25, .05, .42, i % 2 ? 0x7cc552 : 0x65b04a, .6, 1.42 + (i % 2) * .2, 0, { rz: i % 2 ? .35 : -.12 })); },
  cemara(k) { k.cyl(.1, .13, .5, 0x8a6240, 0, .25, 0, { seg: 6 }).cyl(0, .55, 1.5, 0x3c8650, 0, 1.15, 0, { seg: 8 }).cyl(0, .42, 1.2, 0x4a9a5c, 0, 1.95, 0, { seg: 8 }); },
  semak(k, ry) { k.ball(.42, DAUN[0], 0, .3, 0).ball(.34, DAUN[3], .4, .24, .12).ball(.32, DAUN[2], -.36, .24, -.08); [[.1, .66, .1], [-.3, .5, .1], [.45, .5, .2]].forEach(([a, b, c], i) => k.ball(.07, [0xff8fb1, 0xffffff, 0xffca1f][(i + Math.abs(ry | 0)) % 3], a, b, c, { dt: 0 })); },
  bunga(k, ry) { k.cyl(.62, .66, .16, 0xe9dfcc, 0, .08, 0).cyl(.54, .54, .04, 0x6b4a2b, 0, .17, 0); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = .12 + (i / 11) * .38, x = Math.cos(a) * r, z = Math.sin(a) * r; k.ball(.12, DAUN[i % 4], x, .26, z, { dt: 0 }).ball(.085, [0xff6f91, 0xffca1f, 0xffffff, 0xff8a4c, 0xb98cff][(i + Math.abs(ry | 0)) % 5], x, .42, z, { dt: 0 }); } },
  tanaman(k) { k.cyl(.24, .17, .36, 0xd98a5f, 0, .18, 0, { seg: 9 }); for (let i = 0; i < 6; i++) k.at(0, 0, i * 1.05, 1, () => k.box(.56, .04, .2, DAUN[i % 4], .26, .58 + (i % 2) * .16, 0, { rz: .75 })); },
  batu(k) { k.ball(.36, 0xb7b2a8, 0, .16, 0, { sy: .7 }).ball(.22, 0xc7c2b8, .38, .1, .1, { sy: .7 }).ball(.16, 0xa7a298, -.3, .08, .2, { sy: .7 }); },
  bangku(k) { [-.18, 0, .18].forEach(z => k.box(2, .07, .15, 0xb9824d, 0, .44, z)); [.62, .82].forEach(y => k.box(2, .14, .06, 0xb9824d, 0, y, -.29)); [-.8, .8].forEach(x => k.box(.08, .44, .5, 0x3b3f45, x, .22, 0).box(.08, .55, .06, 0x3b3f45, x, .66, -.26)); },
  lampu(k) { k.cyl(.05, .07, 1.7, 0x33363b, 0, .85, 0, { seg: 6 }).box(.3, .06, .3, 0x33363b, 0, 2.05, 0).box(.2, .28, .2, 0xffe7a3, 0, 1.87, 0, { k: 'nyala', ao: 0 }); },
  payung(k, ry, c) { k.cyl(.04, .04, 2.3, 0xd9c3a0, 0, 1.15, 0, { seg: 6 }).cyl(.1, 1.45, .5, c, 0, 2.35, 0, { seg: 8, ao: 0 }).cyl(1.46, 1.46, .07, 0xffffff, 0, 2.09, 0, { seg: 8, ao: 0 }).ball(.07, 0xffffff, 0, 2.64, 0, { dt: 0 }); },
  jemur(k) { k.box(.74, .1, 1.35, 0xfffaf0, 0, .36, -.22).box(.74, .1, .75, 0xfffaf0, 0, .55, .68, { rx: -.55 }).box(.5, .08, .22, 0x45c4d8, 0, .72, .8, { rx: -.55 }); [[-.3, -.75], [.3, -.75], [-.3, .35], [.3, .35]].forEach(([x, z]) => k.box(.07, .32, .07, 0xb9824d, x, .16, z)); },
  beanbag(k, ry, c) { k.ball(.55, c, 0, .3, 0, { sy: .62 }).ball(.34, c, 0, .56, .22, { sy: .8 }); },
  pelampung(k, ry, c) { for (let i = 0; i < 12; i++) k.at(0, 0, i * Math.PI / 6, 1, () => k.ball(.17, i % 3 ? c : 0xffffff, .42, .34, 0)); },
  bolaair(k) { k.ball(.24, 0xffffff, 0, .46, 0).ball(.245, 0xff5f6d, .02, .46, 0, { sx: .5 }); },
  mancur(k) { k.cyl(1.8, 1.9, .42, 0xf0e8d8, 0, .21, 0, { seg: 20 }).cyl(1.55, 1.55, .04, 0x4fd0ee, 0, .44, 0, { seg: 20, k: 'air' }).cyl(.2, .32, .9, 0xe6dcc8, 0, .7, 0).cyl(.85, .3, .22, 0xf0e8d8, 0, 1.2, 0, { seg: 16 }).cyl(.72, .72, .04, 0x7fe0f5, 0, 1.32, 0, { seg: 16, k: 'air' }).cyl(.1, .16, .5, 0xe6dcc8, 0, 1.55, 0).cyl(.36, .12, .14, 0xf0e8d8, 0, 1.82, 0); },
  gapura(k) { [-1.75, 1.75].forEach(z => { k.box(.8, .3, .8, 0xc9bda6, 0, .15, z).box(.6, 2.5, .6, 0xf6efe0, 0, 1.4, z).box(.76, .14, .76, 0xc9bda6, 0, 2.7, z).roof(1.1, .5, 1.1, 0, 0, 0xc8623f, 0, 3.02, z).box(.05, .4, .26, 0xffe7a3, -.33, 1.9, z, { k: 'nyala' }); k.box(.4, .8, 3.6, 0xf6efe0, 0, .4, z + Math.sign(z) * 2.3).box(.5, .1, 3.7, 0xc8623f, 0, .85, z + Math.sign(z) * 2.3); }); },
  pagar(k, ry, c, len) { for (let x = -len / 2; x <= len / 2 + .01; x += .8) k.cyl(.05, .06, .8, 0xd8bb74, x, .4, 0, { seg: 6 }); [.3, .62].forEach(y => k.box(len + .2, .07, .06, 0xc9a85e, 0, y, 0)); },
  sawah(k) { k.box(8, .18, 4.6, 0x8a6b43, 0, .03, 0); [[-1.95, 0], [1.95, 1]].forEach(([x, n]) => { k.box(3.6, .05, 4.1, 0x6cc3c9, x, .12, 0, { k: 'air' }); for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) k.box(.1, .42, .1, (i + j + n) % 3 ? 0x8fce4c : 0xb5dc5a, x - 1.5 + i * .43, .3, -1.8 + j * .45, { r: 0 }); });
    k.box(.07, 1.3, .07, 0x8a6240, .02, .75, .3).box(.9, .07, .07, 0x8a6240, .02, 1.1, .3).box(.42, .5, .2, 0xe0533d, .02, 1, .3).ball(.19, 0xf2d3a0, .02, 1.48, .3).cyl(.02, .36, .22, 0xe3c169, .02, 1.68, .3, { seg: 9 }); },
  warung(k) { k.box(2.8, .12, 2.5, 0xb98352, 0, .06, .5).box(2.6, 1.9, .1, 0xd7b06f, 0, 1, 1.6); [-1.25, 1.25].forEach(x => k.box(.1, 1.9, 1.5, 0xcaa261, x, 1, .9).box(.1, 2.1, .1, 0x7a5230, x, 1.05, -.6)); k.box(2.5, .9, .4, 0xa9703d, 0, .5, .1).box(2.7, .08, .6, 0xe3c28f, 0, .98, .05); [-.8, -.45, .5].forEach((x, i) => k.cyl(.09, .08, .24, [0xe8433a, 0xffca1f, 0x3fa7d6][i], x, 1.14, .05, { seg: 8 })); k.ball(.13, 0xf2f2f2, .9, 1.12, .05).roof(3.4, .7, 3.1, 2.4, .2, 0xc77a45, 0, 2.4, .45).box(1.6, .36, .06, 0xffca1f, 0, 1.75, -.72); k.box(2, .1, .36, 0xb98352, 0, .42, -1.3); [-.85, .85].forEach(x => k.box(.08, .4, .3, 0x7a5230, x, .2, -1.3)); },
  asbak(k) { k.cyl(.13, .13, .55, 0x33363b, 0, .28, 0).cyl(.16, .13, .1, 0xb7b2a8, 0, .6, 0); },
  sepeda(k) { [-.5, .5].forEach(x => { for (let i = 0; i < 10; i++) k.box(.05, .2, .05, 0x222222, x + Math.cos(i * .628) * .3, .33 + Math.sin(i * .628) * .3, 0, { rz: i * .628 }); }); k.box(.8, .05, .05, 0xe8433a, 0, .68, 0).box(.05, .5, .05, 0xe8433a, -.2, .55, 0, { rz: .3 }).box(.05, .6, .05, 0xe8433a, .42, .65, 0, { rz: .25 }).box(.26, .07, .14, 0x222222, -.28, .84, 0).box(.05, .05, .46, 0x222222, .35, .96, 0).box(.28, .2, .3, 0xc9a85e, .58, .82, 0); },
  mejamakan(k) { k.cyl(.7, .7, .08, 0xc48b55, 0, .74, 0, { seg: 16 }).cyl(.08, .3, .7, 0x5d4028, 0, .36, 0); [[1.3, 0], [-1.3, 0]].forEach(([x]) => k.box(.5, .1, .5, 0xfaf5e9, x, .42, 0).box(.08, .5, .5, 0xfaf5e9, x + Math.sign(x) * .24, .7, 0).box(.4, .4, .4, 0x8a5f38, x, .2, 0)); k.cyl(.2, .14, .07, 0xffffff, .28, .81, .1).cyl(.2, .14, .07, 0xffffff, -.28, .81, -.1).ball(.08, 0xff7a59, 0, .84, .28); },
  panggangan(k) { [-.35, .35].forEach(x => k.box(.06, .7, .4, 0x33363b, x, .35, 0)); k.box(.95, .28, .55, 0x26282c, 0, .82, 0).box(.85, .03, .45, 0xff7a3c, 0, .97, 0, { k: 'nyala' }); [-.25, 0, .25].forEach(x => k.box(.1, .06, .34, 0x9a4b2a, x, 1.01, 0)); },
  rumah(k) { const W = 0xfcf7ec, T = 0xb9824d, G = 0x9bd3e6;   // hadap selatan (+z)
    k.box(8.2, .3, 5.2, 0xd8ccb6, 0, .15, 0).box(7.8, 2.7, 4.6, W, 0, 1.6, -.1).box(8.6, .22, 5.6, 0xe9dfcc, 0, 3.05, .1);
    [[-2.7, 1.5], [2.7, 1.5]].forEach(([x, w]) => k.box(w + .24, 1.9, .1, T, x, 1.55, 2.2).box(w, 1.66, .08, G, x, 1.55, 2.26)); k.box(1.9, 2.2, .1, T, 0, 1.45, 2.2).box(.78, 2, .08, 0x7a4a26, -.43, 1.4, 2.27).box(.78, 2, .08, 0x7a4a26, .43, 1.4, 2.27); k.box(2.6, .12, 1.1, 0xc8623f, 0, 2.72, 2.7, { rx: .15 });
    k.box(4.8, 2.1, 3.4, W, -1.4, 4.2, -.6).box(3.4, 1.3, .1, T, -1.4, 4.25, 1.08).box(3.16, 1.1, .08, G, -1.4, 4.25, 1.13); k.roof(6, 1.25, 4.6, 2.6, .5, 0xc8623f, -1.4, 5.85, -.6).box(6.1, .1, 4.7, 0xa84f31, -1.4, 5.24, -.6);
    [[1.5, 2.6], [4.1, 2.6], [4.1, -2.4], [1.4, -2.4]].forEach(([x, z]) => k.box(.12, 1.7, .12, T, x, 4, z)); [2.6, 1.6, .6, -.4, -1.4, -2.4].forEach(z => k.box(3, .1, .14, T, 2.8, 4.86, z)); k.box(1.5, .3, .7, 0xffffff, 2.9, 3.35, -.6).box(1.4, .14, .6, 0xff7a59, 2.9, 3.55, -.6);
    for (let x = -4.1; x <= 4.15; x += .68) k.box(.06, .5, .06, 0xffffff, x, 3.42, 2.8, { r: 0 }); k.box(8.3, .07, .1, T, 0, 3.7, 2.8); k.box(.5, .8, .5, 0xe9dfcc, -3, 6.1, -1.4);
    [[-3.8, 2.7], [3.8, 2.7]].forEach(([x, z]) => k.at(x, z, 0, 1.3, () => P.tanaman(k))); },
  koi(k) { k.cyl(1.9, 2, .2, 0xb7b2a8, 0, .1, 0, { seg: 18 }).cyl(1.7, 1.7, .06, 0x2fa7b8, 0, .2, 0, { seg: 18, k: 'air' }); for (let i = 0; i < 14; i++) k.ball(.2 + (i % 3) * .06, [0xb7b2a8, 0xc7c2b8, 0xa7a298][i % 3], Math.cos(i * .449) * 1.88, .2, Math.sin(i * .449) * 1.88, { sy: .7 }); [[-.7, .6], [.8, -.7], [1.1, .1]].forEach(([x, z], i) => k.cyl(.28, .28, .03, 0x5fb255, x, .25, z, { seg: 9 }).ball(.08, i % 2 ? 0xffffff : 0xff8fb1, x, .32, z, { dt: 0 }));
    for (let i = 0; i < 7; i++) { const a = (i - 3) / 3; k.box(.56, .09, .95, i % 2 ? 0xc8623f : 0xd2704b, a * 1.95, .62 - a * a * .42, -.35, { rz: -a * .42 }); } [-.85, .15].forEach(z => { for (let i = -1; i <= 1; i++) k.box(.07, .5, .07, 0x8f3f26, i * 1.5, .85 - Math.abs(i) * .25, z); }); },
  gazebo(k) { k.box(3, .3, 3, 0xc48b55, 0, .15, 0).box(2.7, .06, 2.7, 0xb0773f, 0, .32, 0); [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(([x, z]) => k.box(.15, 2.1, .15, 0x7a5230, x, 1.35, z)); k.roof(3.9, .85, 3.9, .7, .7, 0xc9a45c, 0, 2.8, 0).roof(1.2, .5, 1.2, 0, 0, 0xb8924c, 0, 3.45, 0).box(1.1, .3, .7, 0x6b4428, 0, .5, 0).box(1.9, .12, .4, 0xff7a59, 0, .42, .85).box(1.9, .12, .4, 0xffca1f, 0, .42, -.85); },
  ayunan(k) { [-1.2, 1.2].forEach(x => k.box(.1, 2.1, .1, 0x7a5230, x, 1, -.4, { rx: -.35 }).box(.1, 2.1, .1, 0x7a5230, x, 1, .4, { rx: .35 })); k.box(2.7, .12, .12, 0x7a5230, 0, 1.98, 0).box(1.7, .1, .55, 0xe3c28f, 0, .45, 0).box(1.7, .42, .08, 0xe3c28f, 0, .75, .26); [-.8, .8].forEach(x => k.box(.03, 1.5, .03, 0x33363b, x, 1.2, 0)); },
  gawang(k) { [-.95, .95].forEach(x => k.box(.1, 1.3, .1, 0xffffff, x, .65, 0).box(.05, .05, .8, 0xffffff, x, .05, -.4)); k.box(2, .1, .1, 0xffffff, 0, 1.3, 0); for (let i = -4; i <= 4; i++) k.box(.02, 1.45, .02, 0xeef3f6, i * .21, .64, -.36, { rx: .56 }); for (let i = 1; i < 5; i++) k.box(1.9, .02, .02, 0xeef3f6, 0, i * .26, -.76 + i * .15); },
  apiunggun(k) { for (let i = 0; i < 9; i++) k.ball(.15, i % 2 ? 0x9a958b : 0xb7b2a8, Math.cos(i * .698) * .58, .1, Math.sin(i * .698) * .58); for (let i = 0; i < 4; i++) k.at(0, 0, i * .8, 1, () => k.cyl(.07, .07, .8, 0x6b4428, 0, .2, 0, { rz: 1.2, seg: 6 })); k.cyl(0, .26, .75, 0xff8a2b, 0, .55, 0, { seg: 6, k: 'nyala' }).cyl(0, .15, .48, 0xffe14d, .06, .5, .1, { seg: 6, k: 'nyala' }); },
  balok(k) { k.cyl(.2, .2, 1.7, 0x9a6f45, 0, .26, 0, { rz: Math.PI / 2, seg: 9 }).cyl(.15, .15, 1.72, 0xe0bd8b, 0, .26, 0, { rz: Math.PI / 2, seg: 9 }); },
  selancar(k, ry, c) { k.ball(1, c, 0, .95, 0, { sx: .28, sz: .06, sy: 1 }).box(.05, 1.6, .14, 0xffffff, 0, .95, 0); },
  dermaga(k) { for (let i = 0; i < 13; i++) k.box(.46, .1, 1.7, i % 2 ? 0xc08a55 : 0xb47e4a, -.5 + i * .5, .1, 0); for (let i = 0; i < 4; i++) [-.8, .8].forEach(z => k.cyl(.1, .1, 1.3, 0x7a5230, .4 + i * 1.75, .05, z, { seg: 7 })); [-.7, .7].forEach(z => k.box(.14, .5, .14, 0xffe7a3, 5.6, .85, z * 1.15, { k: 'nyala' })); },
  perahu(k) { k.box(2.7, .4, 1, 0xf6f1e6, 0, -.1, 0).roof(3, .3, 1.25, 2.7, 1, 0xf6f1e6, 0, -.2, 0, { rx: Math.PI }).box(2.76, .1, 1.08, 0xe0533d, 0, .1, 0).box(2.3, .06, .74, 0xb98352, -.05, .16, 0).box(.7, .4, .74, 0xffffff, .5, .36, 0).box(.06, .3, .6, 0x9bd3e6, .12, .5, 0); [-.7].forEach(x => k.box(.3, .1, .8, 0x7a5230, x, .28, 0)); },
};

/* o.atas = denah atas (atap 'a' dilewati). Mengembalikan geometri { padat, nyala, air }. */
export function buildVilla(THREE, o = {}) {
  const k = makeKit(THREE); let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
  const flat = { ao: 0, r: 0 }, deck = (x1, z1, x2, z2, c, y, h = .05) => { const n = Math.round((z2 - z1) / .42), d = (z2 - z1) / n; for (let i = 0; i < n; i++) k.box(x2 - x1, h, d - .035, mix(c, i % 2 ? 0xffffff : 0x000000, .04 + rnd() * .07), (x1 + x2) / 2, y, z1 + d * (i + .5), flat); k.box(x2 - x1, h * .6, z2 - z1, mix(c, 0x000000, .42), (x1 + x2) / 2, y - h * .3, (z1 + z2) / 2, flat); };
  const tiles = (x1, z1, x2, z2, c, y, s = 1.3) => { const nx = Math.round((x2 - x1) / s), nz = Math.round((z2 - z1) / s), dx = (x2 - x1) / nx, dz = (z2 - z1) / nz; k.box(x2 - x1, .03, z2 - z1, mix(c, 0x000000, .16), (x1 + x2) / 2, y - .02, (z1 + z2) / 2, flat); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.box(dx - .06, .04, dz - .06, mix(c, rnd() < .5 ? 0xffffff : 0xb89f7c, rnd() * .16), x1 + dx * (i + .5), y, z1 + dz * (j + .5), flat); };

  /* tanah: rumput villa + jalan desa, tepi pasir */
  const top = (x1, z1, x2, z2, c, y = -.06) => k.box(x2 - x1, .1, z2 - z1, c, (x1 + x2) / 2, y, (z1 + z2) / 2, flat), G = 0x86c765;
  top(8.2, LANE.z1, VX1 + .1, LANE.z2, G); top(VX1, OZ1, OFFICE_X2 - 6, OZ2, G);
  for (const [x1, z1, x2, z2] of [[8.2, LANE.z1, VX1, LANE.z2], [VX1, OZ1, OFFICE_X2, OZ2]]) k.box(x2 - x1 + 1.4, .4, z2 - z1 + 1.4, 0xefd9a6, (x1 + x2) / 2 + (x1 > 9 ? 0 : .7), -.33, (z1 + z2) / 2, flat);
  for (let i = 0; i < 150; i++) { const lane = i < 30, x = lane ? 8.8 + rnd() * 11 : VX1 + 1 + rnd() * (OFFICE_X2 - 8 - VX1), z = lane ? LANE.z1 + .8 + rnd() * 16 : OZ1 + 1 + rnd() * 31.5; k.cyl(.5 + rnd() * .9, .5 + rnd() * .9, .012, mix(G, rnd() < .5 ? 0x5fae4f : 0xb4dd7a, .35), x, -.004 + rnd() * .006, z, { ao: 0, seg: 9 }); }
  for (let i = 0; i < 90; i++) { const lane = i < 22, x = lane ? 8.8 + rnd() * 11 : VX1 + 1 + rnd() * (OFFICE_X2 - 8.5 - VX1), z = lane ? LANE.z1 + .8 + rnd() * 16 : OZ1 + 1 + rnd() * 31.5; if (ROOMS.some(r => x > r.x1 - 1 && x < r.x2 + 1 && z > r.z1 - 1 && z < r.z2 + 1) || FLOORS.some(f => x > f[0] && x < f[2] && z > f[1] && z < f[3])) continue; [-.07, 0, .07].forEach(d => k.box(.035, .2 + rnd() * .12, .035, DAUN[rnd() * 4 | 0], x + d, .1, z + d * (rnd() - .5) * 2, { r: 0 })); if (rnd() < .4) k.ball(.055, [0xffffff, 0xffca1f, 0xff8fb1][rnd() * 3 | 0], x, .27, z, { dt: 0 }); }

  /* jalan: tanah berkelok di desa, batu di villa */
  const path = (a, b, w, c, stone) => { const [x1, z1] = NODES[a], [x2, z2] = NODES[b], len = Math.hypot(x2 - x1, z2 - z1), ry = -Math.atan2(z2 - z1, x2 - x1); k.box(len, .03, w, c, (x1 + x2) / 2, .012, (z1 + z2) / 2, { ...flat, ry }); [[x1, z1], [x2, z2]].forEach(([x, z]) => k.cyl(w / 2, w / 2, .03, c, x, .0125, z, { ao: 0, seg: 16 }));
    if (stone) for (let d = .5; d < len - .2; d += .78) { const t = d / len, sx = (rnd() - .5) * w * .3, px = x1 + (x2 - x1) * t, pz = z1 + (z2 - z1) * t; if (FLOORS.some(f => px > f[0] - .3 && px < f[2] + .3 && pz > f[1] - .3 && pz < f[3] + .3)) continue; k.cyl(.27 + rnd() * .08, .3 + rnd() * .08, .05, mix(0xf4ecdc, 0xc9b999, rnd() * .6), x1 + (x2 - x1) * t - Math.sin(-ry) * sx, .035, z1 + (z2 - z1) * t + Math.cos(ry) * sx, { ao: 0, seg: 7, ry: rnd() * 3 }); } };
  EDGES.forEach(([a, b]) => { const desa = a === 'ENT' || a === 'L1' || a === 'L2'; path(a, b, desa ? 1.5 : 1.35, desa ? 0xd9b77e : 0xd6c5a2, true); });

  /* lantai area */
  FLOORS.forEach(([x1, z1, x2, z2, c, g]) => {
    if (g === 'batu') tiles(x1, z1, x2, z2, c, .045); else if (g === 'deck') deck(x1, z1, x2, z2, c, .05);
    else if (g === 'lapangan') { const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, n = 8, d = (x2 - x1) / n; for (let i = 0; i < n; i++) k.box(d, .05, z2 - z1, i % 2 ? 0x4aa956 : 0x59b964, x1 + d * (i + .5), .03, cz, flat); const W = (w, h, x, z) => k.box(w, .02, h, 0xffffff, x, .065, z, flat);
      W(x2 - x1 - .4, .09, cx, z1 + .25); W(x2 - x1 - .4, .09, cx, z2 - .25); [x1 + .25, x2 - .25, cx].forEach(x => W(.09, z2 - z1 - .5, x, cz)); for (let i = 0; i < 24; i++) k.box(.3, .02, .09, 0xffffff, cx + Math.cos(i * .2618) * 1.1, .066, cz + Math.sin(i * .2618) * 1.1, { ...flat, ry: -i * .2618 + Math.PI / 2 });
      [[x1 + .25, 1], [x2 - .25, -1]].forEach(([x, s]) => { W(1.5, .09, x + s * .75, cz - 1.7); W(1.5, .09, x + s * .75, cz + 1.7); W(.09, 3.4, x + s * 1.5, cz); }); }
    else if (g === 'pasir') { top(x1, z1, x2, z2, c, -.04); for (let i = 0; i < 46; i++) k.cyl(.3 + rnd() * .7, .3 + rnd() * .7, .01, mix(c, rnd() < .5 ? 0xffffff : 0xdcbf80, .3), x1 + .8 + rnd() * (x2 - x1 - 1.6), .012, z1 + 1 + rnd() * (z2 - z1 - 2), { ao: 0, seg: 9 }); for (let i = 0; i < 16; i++) k.ball(.07, [0xffffff, 0xffb59e, 0xf2d3a0][i % 3], x1 + 4 + rnd() * 2.2, .04, z1 + 1 + rnd() * (z2 - z1 - 2), { dt: 0, sy: .6 }); }
    else top(x1, z1, x2, z2, c, -.03); });
  /* teras kayu keliling paviliun */
  ROOMS.forEach(r => { deck(r.x1 - .7, r.z1 - .7, r.x2 + .7, r.z2 + .7, 0xb98352, .035, .05); });

  /* pagar tanaman villa (sisi pantai dibiarkan terbuka) */
  const hedge = (x1, z1, x2, z2) => { const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i < n; i++) { const t = (i + .5) / n, w = L / n; k.box(x1 === x2 ? .6 : w + .02, .72 + (i % 3) * .07, x1 === x2 ? w + .02 : .6, DAUN[i % 3], x1 + (x2 - x1) * t, .38, z1 + (z2 - z1) * t, { r: .1 }); } };
  if (o.atas) hedge(VX1, OZ1 + .3, OFFICE_X2 - 7, OZ1 + .3); hedge(VX1, OZ2 - .3, OFFICE_X2 - 7, OZ2 - .3); hedge(VX1 + .3, OZ1, VX1 + .3, -4.4); hedge(VX1 + .3, 7.6, VX1 + .3, OZ2);
  hedge(8.6, LANE.z1 + .3, VX1, LANE.z1 + .3); hedge(8.6, LANE.z2 - .3, VX1, LANE.z2 - .3);

  DECOR.forEach(([w, h, d, c, x, y, z, t]) => { if (t === 'a' && o.atas) return; k.box(w, h, d, c, x, y, z, t === 'w' ? { k: 'air', r: 0, ao: 0 } : t === 'g' ? { k: 'nyala', r: 0, ao: 0 } : {}); });
  PROPS.forEach(([t, x, z, s, ry, c]) => { if (!P[t]) return; if (t === 'pagar') return k.at(x, z, ry, 1, () => P.pagar(k, 0, c, s)); k.at(x, z, ry, s, () => P[t](k, ry, c)); });
  if (o.extra) o.extra(k, { deck, tiles, mix, rnd, P });
  return { padat: k.geo('padat'), nyala: k.geo('nyala'), air: k.geo('air') };
}
export const LAUT = { x: (8 + OFFICE_X2) / 2 - 4, z: (OZ1 + OZ2) / 2 };

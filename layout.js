/* LAYOUT KANTOR VILLA (dipakai office.js 3D, topview.js denah atas, dan villa.js penggambar, supaya posisi selalu sama).
   TOKO (x < 8.1) -> JALAN DESA pendek (x 8.2..20.2: sawah, warung, pagar bambu) -> VILLA (x 20.2..60) -> TAMAN + LAPANGAN + PANTAI (x 60..80).
   Semua koordinat villa ditulis dalam koordinat lama lalu digeser V ke timur, jadi menambah / memendekkan jalan desa cukup mengubah V.
   Tiap divisi punya paviliun sendiri; jalan antar tempat lewat graf NODES/EDGES di bawah. */
export const V = 12;             // panjang jalan desa antara toko dan villa
export const OFFICE_X2 = 68 + V;     // sisi timur pulau (pantai)
export const VX1 = 8.2 + V;          // batas barat villa (gapura)
export const LANE = { z1: -8, z2: 10 };   // lebar tanah di jalan desa (lebih sempit dari villa)
export const OX1 = 8.2, OZ1 = -16, OZ2 = 17.6;   // batas barat (dinding toko), utara, selatan
export const CORR_Z = 1.6;
const R2 = v => Math.round(v * 100) / 100;

/* ---- ruangan: koordinat lama + perpindahan (dx, dz) tiap ruangan ---- */
const MOVE = { MANAGER: [2.8 + V, -8.5], OPERASIONAL: [6.4 + V, -8.5], MARKETING: [10 + V, -8.5], DEVELOPMENT: [2.8 + V, 7.7], RAPAT: [6.6 + V, 7.7], KEUANGAN: [10.2 + V, 7.7] };
const ROOMS_O = [
  { name: 'MANAGER',     x1: 8.2,  x2: 14.6, z1: -6.1, z2: .5,  rug: 0x2a2f3a, lab: [11.4, -5.2] },
  { name: 'OPERASIONAL', x1: 14.6, x2: 21.0, z1: -6.1, z2: .5,  rug: 0xb5502f, lab: [17.8, -5.2] },
  { name: 'MARKETING',   x1: 21.0, x2: 27.6, z1: -6.1, z2: .5,  rug: 0x9b3d78, lab: [24.3, -5.2] },
  { name: 'DEVELOPMENT', x1: 8.2,  x2: 18.4, z1: 2.7,  z2: 6.1, rug: 0x24508f, lab: [16.9, 3.25] },
  { name: 'RAPAT',       x1: 18.4, x2: 22.8, z1: 2.7,  z2: 6.1, rug: 0x4a5a48, lab: [20.6, 3.25] },
  { name: 'KEUANGAN',    x1: 22.8, x2: 27.6, z1: 2.7,  z2: 6.1, rug: 0x1f7a4d, lab: [25.2, 3.25] },
];
const DOORS_O = [
  { name: 'MANAGER', x: 12.9, z: .5, w: 1.4, side: 1 }, { name: 'OPERASIONAL', x: 17.9, z: .5, w: 1.4, side: 1 }, { name: 'MARKETING', x: 24.3, z: .5, w: 1.4, side: 1 },
  { name: 'DEVELOPMENT', x: 11.4, z: 2.7, w: 1.4, side: -1 }, { name: 'RAPAT', x: 19.4, z: 2.7, w: 1.6, side: -1 }, { name: 'KEUANGAN', x: 26.0, z: 2.7, w: 1.4, side: -1 },
];
const AGENTS_O = [
  { role: 'MANAGER',   room: 'MANAGER',     x: 10.6, z: -4.2, w: 2.6, exit: [[12.4, -3.35], [12.9, -3.35], [12.9, 0], [12.9, 1.6]] },
  { role: 'COMMERCE',  room: 'OPERASIONAL', x: 16.4, z: -3.9, w: 2.0, exit: [[17.65, -3.05], [17.9, -3.05], [17.9, 0], [17.9, 1.6]] },
  { role: 'LOGISTIK',  room: 'OPERASIONAL', x: 19.4, z: -3.9, w: 2.0, exit: [[18.15, -3.05], [17.9, -3.05], [17.9, 0], [17.9, 1.6]] },
  { role: 'CREATIVE',  room: 'MARKETING',   x: 22.7, z: -3.9, w: 2.0, exit: [[23.95, -3.05], [24.3, -3.05], [24.3, 0], [24.3, 1.6]] },
  { role: 'KONTEN IG', room: 'MARKETING',   x: 25.9, z: -3.9, w: 2.0, exit: [[24.65, -3.05], [24.3, -3.05], [24.3, 0], [24.3, 1.6]] },
  { role: 'PEMASARAN', room: 'MARKETING',   x: 22.7, z: -1.45, w: 2.0, exit: [[23.95, -.6], [24.3, -.6], [24.3, 0], [24.3, 1.6]] },
  { role: 'DEVELOPER', room: 'DEVELOPMENT', x: 9.6,  z: 4.35, w: 2.2, exit: [[10.95, 5.2], [11.4, 5.2], [11.4, 3.3], [11.4, 1.6]] },
  { role: 'QA',        room: 'DEVELOPMENT', x: 13.2, z: 4.35, w: 2.2, exit: [[11.85, 5.2], [11.4, 5.2], [11.4, 3.3], [11.4, 1.6]] },
  { role: 'SECURITY',  room: 'DEVELOPMENT', x: 16.4, z: 4.35, w: 2.2, exit: [[14.8, 5.2], [14.8, 3.3], [11.4, 3.3], [11.4, 1.6]] },
  { role: 'KEUANGAN',  room: 'KEUANGAN',    x: 24.2, z: 4.35, w: 2.0, exit: [[25.6, 5.2], [26.0, 5.2], [26.0, 3.3], [26.0, 1.6]] },
];
/* meja cadangan: dipakai otomatis saat Worker melaporkan peran baru yang belum punya meja (lihat office.js hire) */
const CADANGAN_O = [
  { role: '', room: 'OPERASIONAL', x: 16.4, z: -1.45, w: 2.0, exit: [[17.65, -.6], [17.9, -.6], [17.9, 0], [17.9, 1.6]] },
  { role: '', room: 'MARKETING',   x: 25.9, z: -1.45, w: 2.0, exit: [[24.65, -.6], [24.3, -.6], [24.3, 0], [24.3, 1.6]] },
  { role: '', room: 'OPERASIONAL', x: 19.4, z: -1.45, w: 2.0, exit: [[18.15, -.6], [17.9, -.6], [17.9, 0], [17.9, 1.6]] },
  { role: '', room: 'MANAGER',     x: 10.2, z: -1.45, w: 2.0, exit: [[11.6, -.6], [12.9, -.6], [12.9, 0], [12.9, 1.6]] },
];
export const ROOMS = ROOMS_O.map(r => { const [dx, dz] = MOVE[r.name]; return { ...r, x1: R2(r.x1 + dx), x2: R2(r.x2 + dx), z1: R2(r.z1 + dz), z2: R2(r.z2 + dz), lab: [R2(r.lab[0] + dx), R2(r.lab[1] + dz)] }; });
export const DOORS = DOORS_O.map(d => { const [dx, dz] = MOVE[d.name]; return { ...d, x: R2(d.x + dx), z: R2(d.z + dz) }; });
const place = a => { const [dx, dz] = MOVE[a.room], exit = a.exit.map(([x, z]) => [R2(x + dx), R2(z + dz)]); return { ...a, x: R2(a.x + dx), z: R2(a.z + dz), exit, seat: [R2(a.x + dx), R2(a.z + dz + .85)], vis: exit[0] }; };
export const AGENTS = AGENTS_O.map(place), CADANGAN = CADANGAN_O.map(place);

/* dinding paviliun: keliling tiap ruangan, celah di pintu (bawah padat, atas kaca, digambar office.js) */
export const WALLS = ROOMS.flatMap(r => { const d = DOORS.find(q => q.name === r.name), zd = d.side > 0 ? r.z2 : r.z1, zo = d.side > 0 ? r.z1 : r.z2, g1 = d.x - d.w / 2, g2 = d.x + d.w / 2;
  return [[r.x1, zd, g1, zd], [g2, zd, r.x2, zd], [r.x1, zo, r.x2, zo], [r.x1, r.z1, r.x1, r.z2], [r.x2, r.z1, r.x2, r.z2]].map(w => w.map(R2)); });

/* ---- graf jalan: jalan antar ruangan lewat plaza / jalan utara / jalan selatan. Semua ujung exit[] harus jatuh tepat di salah satu node. ---- */
const NODES_O = { VG: [9.6, 1.6], AV: [13, 1.6], PW: [17.5, 1.6], PN: [25, -2.4], PS: [25, 5.6], PE: [32.5, 1.6],
  NM: [15.7, -6.9], NO: [24.3, -6.9], NK: [34.3, -6.9], SD: [14.2, 9.3], SR: [26, 9.3], SF: [36.2, 9.3],
  PO: [39.2, 1.6], LG: [39.2, -7.4], BRW: [39.4, 8.3], BR: [43.6, 8.5],
  GN: [48.9, -7.4], GC: [48.9, 1], GS: [48.9, 8.1], GM: [55.2, 1], PT: [61.2, 1], VL: [55.2, -6.4] };
export const NODES = { ENT: [9.6, 1.6], L1: [13, 3.1], L2: [17, .5], ...Object.fromEntries(Object.entries(NODES_O).map(([k, [x, z]]) => [k, [R2(x + V), z]])) };
export const EDGES = [['ENT', 'L1'], ['L1', 'L2'], ['L2', 'VG'], ['VG', 'AV'], ['AV', 'PW'], ['PW', 'PN'], ['PW', 'PS'], ['PN', 'PE'], ['PS', 'PE'], ['PW', 'NM'], ['NM', 'NO'], ['NO', 'NK'], ['PN', 'NO'], ['PE', 'NK'], ['AV', 'SD'], ['SD', 'SR'], ['SR', 'SF'], ['PS', 'SR'], ['PE', 'SF'],
  ['PE', 'PO'], ['NK', 'LG'], ['SF', 'BRW'], ['BRW', 'BR'], ['PO', 'BRW'], ['PO', 'LG'], ['LG', 'GN'], ['BR', 'GS'], ['GN', 'GC'], ['GC', 'GS'], ['GC', 'GM'], ['GM', 'PT'], ['GN', 'VL'], ['VL', 'GM']];
const nodeOf = p => Object.keys(NODES).find(k => Math.hypot(NODES[k][0] - p[0], NODES[k][1] - p[1]) < .05);
function route(a, b) {   // Dijkstra kecil di graf jalan: daftar titik dari a ke b (termasuk keduanya)
  const A = nodeOf(a), B = nodeOf(b); if (!A || !B) return [a, b]; if (A === B) return [a];
  const dist = { [A]: 0 }, prev = {}, todo = new Set(Object.keys(NODES)), nb = k => EDGES.filter(e => e.includes(k)).map(e => e[0] === k ? e[1] : e[0]);
  while (todo.size) { let u = null; todo.forEach(k => { if (dist[k] !== undefined && (u === null || dist[k] < dist[u])) u = k; }); if (u === null || u === B) break; todo.delete(u);
    nb(u).forEach(v => { const d = dist[u] + Math.hypot(NODES[u][0] - NODES[v][0], NODES[u][1] - NODES[v][1]); if (dist[v] === undefined || d < dist[v]) { dist[v] = d; prev[v] = u; } }); }
  const out = []; for (let k = B; k; k = prev[k]) out.unshift(NODES[k]); return out[0] && nodeOf(out[0]) === A ? out : [a, b]; }

/* sambung dua jalur keluar (seat -> jalan) jadi satu jalur A -> B. Satu ruangan: potong di titik yang sama. Beda ruangan: lewat graf jalan. */
export function joinPath(ex1, ex2) {
  for (let i = 0; i < ex1.length; i++) { const j = ex2.findIndex(p => p[0] === ex1[i][0] && p[1] === ex1[i][1]); if (j >= 0) return ex1.slice(0, i + 1).concat(ex2.slice(0, j).reverse()); }
  const a = ex1[ex1.length - 1], b = ex2[ex2.length - 1];
  return ex1.concat(route(a, b).slice(1)).concat(ex2.slice(0, -1).reverse());
}

/* ---- lantai berwarna: [x1, z1, x2, z2, warna, gaya]. gaya: 'batu' = ubin batu, 'deck' = papan kayu, 'rumput', 'pasir', 'rata' ---- */
const FL_O = [
  [15.5, -5, 34.5, 8.2, 0xddd5c6, 'batu'], [38.6, -6.4, 47.7, 6.6, 0xe9dfcc, 'batu'], [39.6, 9.6, 47.7, 16.9, 0x9a6a40, 'deck'], [39.8, -14.9, 47.7, -8.4, 0xb98352, 'deck'],
  [50, -15, 60.2, -7.2, 0xb98352, 'deck'], [50.2, 9.1, 60, 16.5, 0x4fae5b, 'lapangan'], [61.4, -16, 68, 17.6, 0xf3dfae, 'pasir'],
];
export const FLOORS = FL_O.map(([a, b, c, d, ...r]) => [R2(a + V), b, R2(c + V), d, ...r]);
/* zona terbuka (label di denah atas dan papan nama di 3D) */
export const ZONES = [...[['PLAZA', 25, 7.1], ['KOLAM', 43.7, -5.9], ['BAR', 43.6, 10.4], ['LOUNGE', 44.4, -10.2], ['VILLA', 55.2, -7.8], ['TAMAN', 52.4, 2.4], ['LAPANGAN', 55.1, 8.6], ['PANTAI', 64.6, -.9]].map(([name, x, z]) => ({ name, lab: [R2(x + V), z] })), { name: 'JALAN DESA', lab: [13, -1.4] }];

/* ---- benda kotak: [w, h, d, warna, x, y(tengah), z, jenis]. jenis 'w' = air, 'g' = menyala, 'a' = atap (tidak digambar di denah atas). SOLIDS = kotak tabrakan [x1,z1,x2,z2].
   PROPS = benda berbentuk (pohon, payung, rumah, dll): [jenis, x, z, skala, putaran, warna], digambar villa.js ---- */
export const DECOR = [], SOLIDS = [], PROPS = [];
let off = V;   // geser x: V untuk villa, 0 untuk jalan desa
const add = (w, h, d, c, x, y, z, k) => DECOR.push([w, h, d, c, x + off, y, z, k]), sol = (x1, z1, x2, z2) => SOLIDS.push([x1 + off, z1, x2 + off, z2]);
const prop = (t, x, z, s = 1, ry = 0, c = 0, hit = 0) => { PROPS.push([t, R2(x + off), z, s, ry, c]); if (hit) sol(x - hit, z - hit, x + hit, z + hit); };
const tree = (x, z, s = 1) => prop('pohon', x, z, s, x * 1.7 + z, 0, .45), palm = (x, z, s = 1) => prop('palem', x, z, s, x * 2.3 + z, 0, .3);
const bench = (x, z, face) => { prop('bangku', x, z, 1, face > 0 ? Math.PI : 0); sol(x - 1, z - .4, x + 1, z + .4); };

/* JALAN DESA: sawah di kiri kanan, warung kopi, pagar bambu, pohon pisang, gapura masuk villa */
off = 0;
prop('sawah', 14.2, -5.1, 1, 0); sol(10.2, -7.6, 18.2, -2.7); prop('sawah', 15.9, 7.7, .8, 0); sol(12.7, 5.7, 19.1, 9.7);
prop('warung', 10.6, 7.4, 1, 0); sol(9.2, 6.7, 12, 9.2);
for (const [x, z] of [[9.2, -3.6], [19.4, -6.6], [19.2, -3.4]]) prop('pisang', x, z, 1, x, 0, .3);
prop('pagar', 14, -2.2, 8, 0); prop('pagar', 15.6, 5.35, 5.6, 0);
for (const [x, z] of [[11.4, .9], [15.2, 3.7], [18.6, -.9]]) prop('lampu', x, z, .8, 0, 0, .15);
prop('sepeda', 12.7, 5.0, 1, .3); prop('asbak', 9.6, 5.3, 1);

/* VILLA */
off = V;
prop('gapura', 8.9, 1.6, 1, 0); sol(8.5, -.5, 9.3, .2); sol(8.5, 3, 9.3, 3.7);
/* PLAZA: air mancur + pohon besar di tengah (jalan memutar), bangku, pohon sudut */
prop('mancur', 25, 1.6); sol(23.2, -.2, 26.8, 3.4);
bench(21, -3.9, 1); bench(29, -3.9, 1); bench(21, 7.4, -1); bench(29, 7.4, -1);
[[17.6, -4.3], [32.6, -4.3], [17.6, 7.6], [32.6, 7.6]].forEach(([x, z]) => tree(x, z, .9));
[[19.2, 1.4], [30.6, 4.4], [19.2, 4.6], [30.8, -1.6]].forEach(([x, z]) => prop('bunga', x, z, 1, x, 0, .5));
[[17.2, -1.2], [32.9, 5.2], [22.6, -4.2], [27.4, -4.2], [22.6, 7.6], [27.4, 7.6]].forEach(([x, z]) => prop('lampu', x, z, 1, 0, 0, .15));
/* KOLAM RENANG: tepi batu + air (x 41..46.4, z -5..2.5), jacuzzi, tangga, mainan air, 4 kursi jemur + 2 payung */
add(6.2, .3, .4, 0xfaf5e9, 43.7, .15, -5.2); add(6.2, .3, .4, 0xfaf5e9, 43.7, .15, 2.7); add(.4, .3, 8, 0xfaf5e9, 40.8, .15, -1.25); add(.4, .3, 8, 0xfaf5e9, 46.6, .15, -1.25);
add(5.4, .06, 7.5, 0x35c3ea, 43.7, .22, -1.25, 'w'); [.9, 1.4].forEach(z => add(.05, 1, .05, 0xd5dbe0, 41.15, .8, z)); add(.05, .05, .6, 0xd5dbe0, 41.15, 1.28, 1.15); sol(40.6, -5.4, 46.8, 2.9);
prop('pelampung', 45.4, -3.4, 1, 0, 0xff7a59); prop('pelampung', 42.2, -4, .8, 0, 0xffd84d); prop('bolaair', 44.2, 1.5);
[41.7, 43.1, 44.9, 46.3].forEach(x => { prop('jemur', x, 4.9); sol(x - .4, 3.9, x + .4, 5.9); });
prop('payung', 42.4, 5.3, 1, 0, 0xf2f2f2); prop('payung', 45.6, 5.3, 1, 0, 0xff7a59);
palm(40.1, 6.1, .8); palm(47.2, 6.1, .85); palm(39.2, -5.9, .9); palm(47.3, -5.8, .9);
/* BAR: konter, rak botol, atap rumbia, 5 bangku */
add(6.4, 1.05, .9, 0x6b4428, 43.6, .52, 13.4); add(6.6, .1, 1.1, 0xe3c28f, 43.6, 1.1, 13.4); add(6.8, 2.1, .3, 0x4a3324, 43.6, 1.05, 15.9);
[1.1, 1.6].forEach(y => add(6, .06, .35, 0xc08a55, 43.6, y, 15.65)); for (let i = 0; i < 13; i++) { const x = 40.9 + i * .45; add(.12, .32, .12, [0x3f9e55, 0xe8643f, 0xe8ff3a, 0xbfe4fb][i % 4], x, 1.3, 15.65); if (i % 2) add(.12, .3, .12, [0xe8ff3a, 0x3f9e55, 0xe8643f][i % 3], x, 1.79, 15.65); }
[[40.2, 10.2], [47, 10.2], [40.2, 16.4], [47, 16.4]].forEach(([x, z]) => add(.16, 3, .16, 0x7a5230, x, 1.5, z)); add(7.4, .2, 6.8, 0xc9a45c, 43.6, 3.1, 13.3, 'a'); add(5.4, .3, 4.6, 0xb8924c, 43.6, 3.35, 13.3, 'a');
[41.2, 42.4, 43.6, 44.8, 46].forEach(x => { add(.42, .1, .42, 0xd9482b, x, .68, 12.3); add(.08, .6, .08, 0x333333, x, .34, 12.3); }); sol(40.3, 12.85, 46.9, 14); sol(40.2, 15.6, 47, 16.2);
/* LOUNGE: sofa menghadap selatan, meja kopi, meja biliar, 3 bean bag, layar nobar */
add(3.4, .45, 1, 0xf1e9da, 41.8, .22, -13.4); add(3.4, .6, .3, 0xe4d9c4, 41.8, .72, -13.95); [-1.6, 1.6].forEach(a => add(.3, .65, 1, 0xe4d9c4, 41.8 + a, .32, -13.4)); [-.9, .9].forEach((a, i) => add(.5, .4, .18, i ? 0xff7a59 : 0xffca1f, 41.8 + a, .65, -13.72)); sol(40, -14.2, 43.6, -12.8);
add(4.4, .03, 3.4, 0xd9674a, 41.8, .07, -12.1); add(4, .03, 3, 0xf3e6cf, 41.8, .09, -12.1); add(1.6, .4, .8, 0x6b4428, 41.8, .2, -11.6); add(.4, .06, .3, 0xffffff, 41.5, .43, -11.6); sol(41, -12, 42.6, -11.2);
add(2.6, .7, 1.4, 0x7a4a26, 45.4, .4, -13.2); add(2.25, .06, 1.05, 0x1f8a55, 45.4, .77, -13.2); [[-.6, .1, 0xffffff], [.3, -.2, 0xe8433a], [.6, .2, 0xffca1f], [.5, 0, 0x111111]].forEach(([a, b, c]) => add(.09, .09, .09, c, 45.4 + a, .84, -13.2 + b)); sol(44.1, -13.9, 46.7, -12.5);
[[46.9, -9.4, 0xe8643f], [46.9, -11.0, 0x2b8cff], [42.9, -9.4, 0xffca1f]].forEach(([x, z, c]) => { prop('beanbag', x, z, 1, 0, c); sol(x - .5, z - .5, x + .5, z + .5); });
add(3.4, 1.6, .08, 0x1a1a1a, 45.4, 1.3, -14.7); add(3.1, 1.3, .02, 0x3aa35a, 45.4, 1.3, -14.64, 'g'); add(.04, 1.3, .02, 0xffffff, 45.4, 1.3, -14.62, 'g'); prop('tanaman', 40.2, -14.4, 1.1); prop('tanaman', 47.2, -14.4, 1.1);
/* RUMAH VILLA dua lantai + teras makan */
prop('rumah', 55.1, -12.2); sol(51, -14.8, 59.2, -9.6); prop('mejamakan', 52.6, -8.5); sol(51.8, -9.1, 53.4, -7.9); prop('panggangan', 58.6, -8.6); sol(58.1, -9, 59.1, -8.2);
palm(50.4, -14.6, 1); palm(59.9, -14.6, 1.05); prop('tanaman', 50.5, -9.4, 1); prop('tanaman', 59.7, -9.4, 1);
/* TAMAN: kolam koi + jembatan, gazebo, ayunan, bunga */
prop('koi', 52.6, -2.6); sol(50.7, -4.2, 54.5, -1); prop('gazebo', 58.2, -3.2); sol(57, -4.4, 59.4, -2); prop('ayunan', 58.3, 5); sol(57, 4.4, 59.6, 5.6);
[[50.5, 3.2], [50.5, 5.2], [55.2, -3.4], [56.9, 2.9]].forEach(([x, z]) => prop('bunga', x, z, 1, x, 0, .5)); tree(50.6, 7.1, .8); tree(54.2, 5.4, 1.05); tree(60.3, 2.9, .85); tree(60.2, -5.4, .9); prop('batu', 51, -.3, 1, 1); prop('batu', 54.6, -4.5, 1.2, 2);
[[50, -5.6], [50, 0], [57, .1], [60.4, 6.9]].forEach(([x, z]) => prop('lampu', x, z, 1, 0, 0, .15));
/* LAPANGAN futsal mini: garis, gawang, bola */
prop('gawang', 50.7, 12.8, 1, Math.PI / 2); prop('gawang', 59.5, 12.8, 1, -Math.PI / 2); sol(50.2, 11.8, 50.9, 13.8); sol(59.3, 11.8, 60, 13.8);
/* PANTAI: palem, payung, kursi jemur, api unggun, papan selancar, dermaga + perahu */
[[62.4, -14.4, 1.2], [66.6, -11, 1], [62.3, -5, 1.05], [62.2, 6.6, 1.1], [66.8, 9.4, 1], [62.4, 15.8, 1.15]].forEach(([x, z, s]) => palm(x, z, s));
[[65, -7.6, 0xffca1f], [65, -3.6, 0x2bb89a]].forEach(([x, z, c]) => { prop('payung', x + .5, z, 1, 0, c); [-.9, .9].forEach(a => { prop('jemur', x, z + a, 1, -Math.PI / 2); sol(x - 1, z + a - .4, x + 1, z + a + .4); }); });
prop('apiunggun', 64.9, 12.4); sol(64.3, 11.8, 65.5, 13); [[64.9, 10.7, 0], [64.9, 14.1, 0], [63.2, 12.4, Math.PI / 2]].forEach(([x, z, r]) => prop('balok', x, z, 1, r));
prop('selancar', 62.4, 3.4, 1, .2, 0xff7a59); prop('selancar', 62.4, 4.1, 1, .1, 0x35b6ea); prop('dermaga', 68, 1); prop('perahu', 73.2, 3.4, 1, .25);
/* sekeliling paviliun: semak, pot, pohon */
[[12.4, 6.4], [12.4, -3.6], [10.2, 5.2], [10.2, -2.4]].forEach(([x, z]) => tree(x, z, .8)); [[37.6, 15.8], [9.8, 15.6], [9.8, -14.4], [20.2, -14.6], [36.6, -4.2], [36.4, 5.8]].forEach(([x, z]) => tree(x, z, .9));
[[18.2, 15.4], [23, 15.6], [29, 15.6], [33.4, 15.4], [13, 15.8]].forEach(([x, z]) => prop('cemara', x, z, 1, 0, 0, .4));
[[10.3, -9.4], [10.3, -12], [19.2, -9.2], [28.9, -9.2], [38.2, -9.4], [38.2, -12.4], [10.3, 11.4], [22.8, 11.6], [32.1, 11.6], [38.4, 12]].forEach(([x, z]) => prop('semak', x, z, 1, x + z));

/* ---- tempat santai (dipakai denah atas): ry 0 = hadap utara (-z), PI = selatan, PI/2 = barat, -PI/2 = timur. wp = titik belok agar tidak menembus benda.
   rokok = pegang rokok (hanya karyawan mode biasa) ---- */
const LEI_O = [
  ...[41.7, 43.1, 44.9, 46.3].map(x => ({ x, z: 5, ry: 0, pose: 'sit', via: 'POOL', say: 'berjemur', wp: [[39.6, 3.4], [x, 3.4]] })),
  { x: 43.2, z: -1.4, ry: -Math.PI / 2, pose: 'swim', via: 'POOL', say: 'berenang', wp: [[39.9, 1.15], [42, 1.1]] }, { x: 45.2, z: -.4, ry: Math.PI / 2, pose: 'swim', via: 'POOL', say: 'berenang', wp: [[39.9, 1.15], [42, 1.1]] },
  { x: 39.9, z: -.6, ry: -Math.PI / 2, pose: 'stand', via: 'POOL', say: 'ngopi di tepi kolam', cup: 1, wp: [[39.9, 1.6]] },
  ...[41.2, 42.4, 43.6, 44.8, 46].map((x, i) => ({ x, z: 12.3, ry: Math.PI, pose: 'sit', via: 'BAR', say: i === 4 ? 'ngerokok di bar' : 'nongkrong di bar', ...(i === 4 ? { rokok: 1 } : { cup: 1 }) })),
  { x: 41.0, z: -13.3, ry: Math.PI, pose: 'sit', via: 'LOUNGE', say: 'rebahan di sofa', wp: [[39.6, -10.6], [40.2, -12.4]] }, { x: 42.6, z: -13.3, ry: Math.PI, pose: 'sit', via: 'LOUNGE', say: 'ngobrol di sofa', wp: [[43.6, -8.2], [43.6, -12.4]] },
  { x: 45.4, z: -11.8, ry: 0, pose: 'stand', via: 'LOUNGE', say: 'main biliar', wp: [[43.9, -8.2], [45.4, -9]] },
  { x: 21, z: -3.7, ry: Math.PI, pose: 'sit', via: 'PLAZAN', say: 'duduk di plaza' }, { x: 29, z: -3.7, ry: Math.PI, pose: 'sit', via: 'PLAZAN', say: 'cari udara segar' },
  { x: 21, z: 7.1, ry: 0, pose: 'sit', via: 'PLAZAS', say: 'ngopi di plaza', cup: 1 }, { x: 29, z: 7.1, ry: 0, pose: 'sit', via: 'PLAZAS', say: 'ngerokok di plaza', rokok: 1 },
  { x: 52.4, z: -.4, ry: 0, pose: 'stand', via: 'TAMAN', say: 'kasih makan ikan koi' }, { x: 58.3, z: 4.9, ry: 0, pose: 'sit', via: 'TAMAN', say: 'main ayunan', wp: [[56, 2.2], [58.3, 3.4]] },
  { x: 53.6, z: 12, ry: -Math.PI / 2, pose: 'bola', via: 'LAPANGAN', say: 'main futsal', wp: [[49.6, 9.2]] }, { x: 56.6, z: 13.6, ry: Math.PI / 2, pose: 'bola', via: 'LAPANGAN', say: 'main futsal', wp: [[49.6, 9.2]] },
  { x: 64.9, z: 10.7, ry: Math.PI, pose: 'sit', via: 'PANTAI', say: 'api unggun di pantai', wp: [[63.4, 5]] }, { x: 63.2, z: 12.4, ry: -Math.PI / 2, pose: 'sit', via: 'PANTAI', say: 'ngerokok di pantai', rokok: 1, wp: [[63.4, 5]] },
  { x: 71.6, z: 1, ry: -Math.PI / 2, pose: 'stand', via: 'PANTAI', say: 'lihat laut di dermaga' }, { x: 53.9, z: -8.5, ry: Math.PI / 2, pose: 'sit', via: 'VILLA', say: 'makan siang di teras' },
];
export const LEISURE = [...LEI_O.map(q => ({ ...q, x: R2(q.x + V), ...(q.wp ? { wp: q.wp.map(([x, z]) => [R2(x + V), z]) } : {}) })),
  { x: 10.6, z: 6.1, ry: Math.PI, pose: 'sit', via: 'DESA', say: 'ngopi di warung', cup: 1 }, { x: 9.4, z: 5.9, ry: Math.PI, pose: 'stand', via: 'DESA', say: 'ngerokok di warung', rokok: 1 }];
export const BREAK_EXIT = { POOL: [NODES.PO], BAR: [NODES.BR], LOUNGE: [NODES.LG], PLAZAN: [NODES.PN], PLAZAS: [NODES.PS], TAMAN: [NODES.GM], LAPANGAN: [NODES.GS], PANTAI: [NODES.PT], VILLA: [NODES.VL], DESA: [NODES.L1] };
export const BREAK_NAME = { POOL: 'kolam', BAR: 'bar', LOUNGE: 'lounge', PLAZAN: 'plaza', PLAZAS: 'plaza', TAMAN: 'taman', LAPANGAN: 'lapangan', PANTAI: 'pantai', VILLA: 'villa', DESA: 'warung' };

/* siapa melapor ke siapa (saling samper): [dari, ke, teks] */
export const LINKS = [
  ['COMMERCE', 'MANAGER', 'lapor order'], ['LOGISTIK', 'COMMERCE', 'kabar resi'], ['CREATIVE', 'KONTEN IG', 'brief caption'],
  ['KONTEN IG', 'COMMERCE', 'jadwal promo'], ['DEVELOPER', 'QA', 'minta tes'], ['QA', 'SECURITY', 'hasil tes'],
  ['SECURITY', 'MANAGER', 'lapor keamanan'], ['DEVELOPER', 'MANAGER', 'status patch'], ['CREATIVE', 'MANAGER', 'lapor konten'],
  ['MANAGER', 'DEVELOPER', 'cek progres'], ['MANAGER', 'LOGISTIK', 'cek pengiriman'], ['LOGISTIK', 'MANAGER', 'lapor kirim'],
  ['PEMASARAN', 'KONTEN IG', 'arahan konten'], ['PEMASARAN', 'CREATIVE', 'brief kampanye'], ['PEMASARAN', 'MANAGER', 'lapor strategi'], ['KONTEN IG', 'PEMASARAN', 'data performa'],
  ['KEUANGAN', 'MANAGER', 'lapor kas'], ['COMMERCE', 'KEUANGAN', 'order lunas'], ['LOGISTIK', 'KEUANGAN', 'ongkir kurir'], ['MANAGER', 'KEUANGAN', 'cek kas'],
];

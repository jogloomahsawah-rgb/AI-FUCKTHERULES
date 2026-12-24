// Tampilan ATAS: denah lengkap = TOKO + JALAN DESA + KANTOR VILLA (paviliun, plaza, kolam, bar, lounge, taman, lapangan, pantai).
// Tanpa karakter pemain dan tanpa joystick. Geser = putar, dua jari = zoom + geser peta, scroll = zoom, ketuk karakter = info.
// Dua isi, satu tempat:
//   mode BIASA  = karyawan AI toko (status dari office.js). Saat tidak ada kerjaan mereka jalan ke kolam / bar / pantai / dll.
//   mode CLAUDE = karyawan per peran, memegang thread di proyek Claude (status dari Worker /claude): kerja = di ruangan sesuai fungsinya, menunggu pemilik = di depan pintu ruangannya, selesai = santai.
//   mode DUET   = sama dengan mode CLAUDE, tapi satu orang kartun per channel Duet dan datanya terpisah (Worker /duet). Perbedaannya ada di daftar KANTOR.
import { ROOMS, DOORS, AGENTS, CADANGAN, WALLS, BREAK_EXIT, BREAK_NAME, LEISURE, ZONES, NODES, LANE, VX1, joinPath, OFFICE_X2, OZ1, OZ2 } from './layout.js?v=5';
import { ruangDari } from './ruangan.js?v=1';
import { makeKit, buildVilla, waterTexture, LAUT } from './villa.js?v=1';

const HALUS = matchMedia('(pointer:coarse)').matches ? 2048 : 4096;   // ketajaman bayangan
const KOMP = matchMedia('(hover:hover) and (pointer:fine)').matches;   // komputer (mouse / trackpad)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), PI = Math.PI;
const jam = d => new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');

export function initTopView({ THREE, getState, getHangers, report, getClaude, setMode, getDuet, setModeDuet }) {
  const wrap = document.createElement('div'); wrap.id = 'tv'; wrap.hidden = true;
  wrap.innerHTML = `<canvas></canvas><div class="tv-labels"></div><div class="tv-cards"></div>
  <div class="tv-cbar" hidden><div class="tv-ct"><b>Kantor Claude</b><small></small></div><button class="tv-cek" data-cek aria-label="Cek info terbaru sekarang"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/></svg></button><button class="tv-lap" data-lap aria-haspopup="dialog"><span>Laporan</span><b>…</b></button><button class="tv-sw" data-anim role="switch" aria-checked="true"><span>Animasi</span><i></i></button></div>
  <div class="tv-zoom"><button data-z="-1" aria-label="Perbesar">+</button><button data-z="1" aria-label="Perkecil">−</button></div>
  <button class="tv-fit" aria-label="Lihat seluruh kantor"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
  <div class="tv-hint">${KOMP ? 'Geser untuk putar, klik kanan + geser untuk pindah, roda mouse untuk zoom, klik karakter untuk info' : 'Geser untuk putar, cubit untuk zoom, ketuk karakter untuk info'}</div>
  <div class="tv-info" hidden><button class="tv-ix" aria-label="Tutup">✕</button><b></b><em></em><p></p><div class="tv-ib"></div></div>
  <div class="tv-rep" hidden><div class="tv-rep-in"><pre></pre><div class="tv-rep-b"><button data-ai>Ringkas dengan AI</button><button data-x>Tutup</button></div></div></div>`;
  document.body.appendChild(wrap);
  const $ = s => wrap.querySelector(s), cv = $('canvas'), cards = $('.tv-cards'), labs = $('.tv-labels'), cbar = $('.tv-cbar'), info = $('.tv-info'), repEl = $('.tv-rep'), repPre = repEl.querySelector('pre');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;   // bayangan bangunan cukup digambar sekali; karakter pakai bayangan bulat
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 3, 520);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), sun = new THREE.DirectionalLight(0xffffff, 1); sc.add(hemi, sun, sun.target);
  sun.target.position.set(38, 0, 1); sun.castShadow = true; sun.shadow.mapSize.set(HALUS, HALUS); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
  { const c = sun.shadow.camera; c.left = -52; c.right = 52; c.top = 30; c.bottom = -30; c.near = 10; c.far = 130; }
  sc.fog = new THREE.Fog(0xffffff, 170, 420); sc.background = new THREE.Color();

  /* suasana: siang untuk kantor biasa, sore keemasan untuk kantor Claude, pagi ungu muda untuk kantor Duet */
  const laut = new THREE.MeshBasicMaterial({ map: waterTexture(THREE, '#2fb4e0', .28) }), dangkal = new THREE.MeshBasicMaterial(), buih = new THREE.MeshBasicMaterial();
  laut.map.repeat.set(110, 110);
  const TEMA = {
    biasa: { sky: 0xbfeaf7, laut: 0xffffff, dangkal: 0x7fdcec, buih: 0xe9fbfb, hs: 0xffffff, hg: 0xd9cfae, hi: 1.75, sc: 0xfff1d6, si: 2.0, sp: [14, 46, 30] },
    duet: { sky: 0xdcd8fb, laut: 0xd9d4f2, dangkal: 0x9ed6e6, buih: 0xf7f3ff, hs: 0xfaf4ff, hg: 0xc9bfd6, hi: 1.75, sc: 0xffe6cf, si: 2.0, sp: [-16, 38, 30] },
    claude: { sky: 0xffd9b8, laut: 0xe9c9c4, dangkal: 0x9fd2cf, buih: 0xfff0dd, hs: 0xffe6d2, hg: 0xd8a98a, hi: 1.7, sc: 0xffc58a, si: 2.1, sp: [2, 30, 30] },
  };

  /* ---------- dunia diam ---------- */
  const matV = new THREE.MeshLambertMaterial({ vertexColors: true }), matG = new THREE.MeshBasicMaterial({ vertexColors: true }), wT = waterTexture(THREE), matW = new THREE.MeshBasicMaterial({ map: wT });
  const blok = (g, m, sh) => { if (!g) return null; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = !!sh; sc.add(o); return o; };
  const DESKS = [...AGENTS, ...CADANGAN];
  const world = buildVilla(THREE, { atas: true, extra: (k, { deck, tiles, P }) => {
    const Wh = 0xfaf6ec, Tk = 0xb9824d;
    /* TOKO: lantai, dinding rendah, etalase, kasir, meja aksesoris */
    k.box(18.6, .4, 15.4, 0xd9d2c4, -.5, -.3, .2, { r: 0, ao: 0 }); tiles(-9.4, -7.2, 8.4, 7.6, 0xd8d2c6, -.06, 1.5); tiles(-8, -6, 8, 6, 0xf0ece2, .05, 1.35);
    const wall = (x1, z1, x2, z2, c = Wh, h = 1.15, cap = Tk) => { const w = Math.abs(x2 - x1) || .24, d = Math.abs(z2 - z1) || .24, x = (x1 + x2) / 2, z = (z1 + z2) / 2; k.box(w, h, d, c, x, h / 2, z).box(w + .06, .09, d + .06, cap, x, h + .04, z); };
    wall(-8.1, -6.1, 8.1, -6.1, Wh, 1.5, 0x1a1a1a); wall(-8.1, -6.1, -8.1, 6.1, Wh, 1.5, 0x1a1a1a); wall(8.1, -6.1, 8.1, .9, Wh, 1.5, 0x1a1a1a); wall(8.1, 2.3, 8.1, 6.1, Wh, 1.5, 0x1a1a1a); wall(-8.1, 6.1, -1, 6.1, 0xbfe3f2, 1, 0x1a1a1a); wall(1, 6.1, 8.1, 6.1, 0xbfe3f2, 1, 0x1a1a1a);
    k.box(3.2, 1.05, .9, 0x1e1e1e, 5, .52, 3.5).box(3.36, .1, 1.04, 0xfffdf3, 5, 1.1, 3.5).box(.5, .36, .06, 0x33363b, 4.4, 1.36, 3.4).box(3.2, 1.9, .3, 0x2b2b2b, 5, .95, 2.1); [.4, 1, 1.6].forEach((y, i) => { for (let j = 0; j < 6; j++) k.box(.4, .3, .25, [0x141414, 0xf2f2ee, 0xe8433a, 0x2c4a7a][(j + i) % 4], 3.75 + j * .48, y + .2, 2.3); });
    k.box(.9, .8, 2, 0xe3c28f, -7.3, .4, 1.85); for (let i = 0; i < 5; i++) k.box(.22, .16, .22, [0xffca1f, 0x141414, 0xe8433a, 0xffffff, 0x45e08f][i], -7.3, .88, 1.1 + i * .36); k.box(4.2, .1, 2.6, 0xe8433a, -.2, .05, 1.8, { r: 0, ao: 0 }).box(3.8, .1, 2.2, 0xffca1f, -.2, .056, 1.8, { r: 0, ao: 0 });
    k.box(1.8, .42, .8, 0x2b2f3a, -.2, .28, 2.2).box(1.8, .4, .22, 0x2b2f3a, -.2, .62, 2.52); [[-7.3, -5.3], [7.3, -5.3], [-7.3, 5.2]].forEach(([x, z]) => k.at(x, z, 0, 1.2, () => P.tanaman(k)));
    /* PAVILIUN: lantai + karpet, dinding, rangka kayu di pintu, isi tiap ruangan */
    ROOMS.forEach(q => { const cx = (q.x1 + q.x2) / 2, cz = (q.z1 + q.z2) / 2, w = q.x2 - q.x1, d = q.z2 - q.z1; tiles(q.x1, q.z1, q.x2, q.z2, 0xf3ead8, .075, 1.1); k.box(w - 1.5, .04, d - 1.1, q.rug, cx, .1, cz, { r: 0, ao: 0 }).box(w - 1.8, .04, d - 1.4, new THREE.Color(q.rug).lerp(new THREE.Color(0xffffff), .16).getHex(), cx, .106, cz, { r: 0, ao: 0 }); });
    WALLS.forEach(([a, b, c, d]) => wall(a, b, c, d, Wh, .95));
    DOORS.forEach(d => { [-1, 1].forEach(s => k.box(.2, 1.9, .34, Tk, d.x + s * d.w / 2, .95, d.z)); k.box(d.w + .5, .18, .4, Tk, d.x, 1.95, d.z); k.box(d.w, .04, .8, 0x3b3f45, d.x, .09, d.z + d.side * .62, { r: 0 }); });
    const rm = n => ROOMS.find(q => q.name === n), pot = (x, z, s = 1) => k.at(x, z, x + z, s, () => P.tanaman(k)), rak = (x, z, w) => { k.box(w, 1.25, .36, Tk, x, .7, z); [.42, .82].forEach((y, j) => { for (let i = 0; i < w / .17 - 1; i++) k.box(.12, .26 + (i * 7 + j) % 3 * .03, .2, [0xe8433a, 0xffca1f, 0x2b8cff, 0xffffff, 0x45b08f][(i * 3 + j) % 5], x - w / 2 + .16 + i * .17, y + .12, z + .14, { r: 0 }); }); };
    { const q = rm('MANAGER'); rak(q.x1 + 1.5, q.z1 + .4, 2); pot(q.x2 - .6, q.z1 + .6, 1.2); pot(q.x1 + .55, q.z2 - .55); k.cyl(.1, .16, .24, 0xffca1f, q.x1 + 2.2, 1.46, q.z1 + .4).ball(.14, 0xffca1f, q.x1 + 2.2, 1.68, q.z1 + .4); }
    { const q = rm('OPERASIONAL'); [[0, 0], [.72, 0], [.3, .62]].forEach(([a, y]) => k.box(.66, .58, .56, 0xc99b62, q.x1 + .8 + a, .4 + y, q.z1 + .65).box(.12, .59, .57, 0xe9d3a6, q.x1 + .8 + a, .4 + y, q.z1 + .65, { r: 0 })); rak(q.x2 - 1.5, q.z1 + .4, 1.9); pot(q.x2 - .55, q.z2 - .55); }
    { const q = rm('MARKETING'); [0x141414, 0xf4f1ea].forEach((c, i) => { const x = q.x1 + .8 + i * .85, z = q.z1 + .6; k.cyl(.2, .22, .06, 0x33363b, x, .12, z).box(.05, .7, .05, 0x33363b, x, .45, z).box(.44, .6, .26, c, x, 1.05, z).box(.76, .2, .22, c, x, 1.24, z).ball(.09, 0xe3c28f, x, 1.45, z); }); k.box(2, 1.05, .08, 0xffffff, q.x2 - 1.6, 1.05, q.z1 + .28); [[-.6, .2, 0xff5fa2], [0, .25, 0xffca1f], [.55, .1, 0x2bb8ff], [-.3, -.22, 0x45e08f], [.35, -.25, 0x141414]].forEach(([a, b, c]) => k.box(.42, .32, .04, c, q.x2 - 1.6 + a, 1.05 + b, q.z1 + .34, { r: 0 })); pot(q.x1 + .5, q.z2 - .5); }
    { const q = rm('DEVELOPMENT'); [0, .7].forEach(a => { k.box(.6, 1.5, .5, 0x23262c, q.x2 - .7 - a, .85, q.z1 + .5); for (let i = 0; i < 5; i++) k.box(.4, .05, .03, i % 2 ? 0x45e08f : 0x2bb8ff, q.x2 - .7 - a, .4 + i * .24, q.z1 + .77, { k: 'nyala', r: 0 }); }); pot(q.x1 + .5, q.z1 + .5); }
    { const q = rm('RAPAT'), x = (q.x1 + q.x2) / 2, z = (q.z1 + q.z2) / 2; k.box(2.5, .1, 1.15, 0xc48b55, x, .8, z).box(.9, .7, .5, 0x7a5230, x, .42, z).box(.4, .03, .3, 0xffffff, x - .5, .87, z).box(.4, .03, .3, 0xffffff, x + .5, .87, z + .1); [[-.6, -1], [.6, -1], [-.6, 1], [.6, 1]].forEach(([a, b]) => k.box(.54, .1, .5, 0x2f9c95, x + a, .48, z + b * .98).box(.54, .5, .1, 0x2f9c95, x + a, .78, z + b * 1.24).box(.1, .4, .1, 0x33363b, x + a, .26, z + b * .98)); k.box(2, 1, .08, 0xffffff, x + .5, 1.1, q.z2 - .28); }
    { const q = rm('KEUANGAN'); k.box(.8, .9, .7, 0x3c4650, q.x2 - .7, .55, q.z2 - .6).cyl(.17, .17, .08, 0xffca1f, q.x2 - .7, .6, q.z2 - .98, { rx: PI / 2 }); for (let i = 0; i < 3; i++) k.cyl(.12, .12, .06 + i * .08, 0xffca1f, q.x2 - .95 + i * .26, 1.04 + i * .04, q.z2 - .6); pot(q.x1 + .5, q.z1 + .5); }
    /* meja kerja + kursi (termasuk meja cadangan untuk karyawan baru) */
    DESKS.forEach((L, i) => { const { x, z, w } = L; k.box(w, .1, 1.05, 0xf0d9ae, x, .8, z).box(w - .3, .5, .06, 0xd8b981, x, .5, z - .42); [-1, 1].forEach(s => k.box(.1, .72, .9, 0xfffaf0, x + s * (w / 2 - .1), .42, z)); k.box(.34, .04, .24, 0x33363b, x, .87, z - .24).box(.07, .22, .07, 0x33363b, x, .97, z - .24).box(.96, .58, .07, 0x23262c, x, 1.33, z - .24).box(.62, .04, .22, 0xffffff, x, .87, z + .16).box(.12, .04, .16, 0xffffff, x + .44, .87, z + .18);
      k.cyl(.07, .06, .14, [0xe8433a, 0xffca1f, 0x2b8cff, 0x45b08f][i % 4], x - w / 2 + .28, .92, z + .12); if (i % 2) k.box(.3, .1, .38, 0xffffff, x + w / 2 - .32, .9, z - .1).box(.28, .06, .36, 0xe8433a, x + w / 2 - .32, .97, z - .1); else k.cyl(.09, .07, .13, 0xd98a5f, x + w / 2 - .28, .92, z - .2).ball(.13, 0x5fb255, x + w / 2 - .28, 1.08, z - .2);
      const c = 0x3f6fb0; k.box(.6, .12, .56, c, x, .5, z + .88).box(.6, .62, .12, c, x, .88, z + 1.2).cyl(.05, .05, .3, 0x33363b, x, .3, z + .88).cyl(.28, .3, .06, 0x33363b, x, .13, z + .88); });
  } });
  blok(world.padat, matV, true); blok(world.nyala, matG); blok(world.air, matW);

  /* laut + tepi pantai (persegi bersudut bulat) */
  const bulat = (x1, z1, x2, z2, rad, y, m) => { const s = new THREE.Shape(), w = x2 - x1, h = z2 - z1; s.moveTo(rad, 0); s.lineTo(w - rad, 0); s.quadraticCurveTo(w, 0, w, rad); s.lineTo(w, h - rad); s.quadraticCurveTo(w, h, w - rad, h); s.lineTo(rad, h); s.quadraticCurveTo(0, h, 0, h - rad); s.lineTo(0, rad); s.quadraticCurveTo(0, 0, rad, 0); const o = new THREE.Mesh(new THREE.ShapeGeometry(s, 8), m); o.rotation.x = PI / 2; o.position.set(x1, y, z1); m.side = THREE.DoubleSide; sc.add(o); return o; };
  { const o = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), laut); o.rotation.x = -PI / 2; o.position.set(LAUT.x, -.62, LAUT.z); sc.add(o); }
  const TANAH = [[-9.8, -7.5, 8.8, 7.9], [8, LANE.z1, VX1 + 1, LANE.z2], [VX1, OZ1, OFFICE_X2, OZ2]];
  TANAH.forEach(([a, b, c, d]) => { bulat(a - 4.2, b - 4.2, c + 4.2, d + 4.2, 4.6, -.58, dangkal); bulat(a - 1.7, b - 1.7, c + 1.7, d + 1.7, 2.2, -.54, buih); });

  /* nama ruangan: dicat di lantai, selalu sejajar dinding depan ruangan (sumbu x). Ukurannya tetap, jadi mengecil sendiri saat di-zoom out. */
  let balik = false; const papan = [], tulis = (txt, x, z) => { const c = document.createElement('canvas'), g = c.getContext('2d'), F = '800 44px Inter,system-ui,sans-serif'; g.font = F; const w = Math.ceil(g.measureText(txt).width) + 56; c.width = w; c.height = 72; g.font = F; g.fillStyle = '#111'; g.beginPath(); g.roundRect(0, 0, w, 72, 36); g.fill(); g.fillStyle = '#fffdf3'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, 38);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w / 72 * .95, .95), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -PI / 2; const h = new THREE.Group(); h.position.set(x, .16, z); h.add(m); sc.add(h); papan.push(h); };
  tulis('TOKO', -5.6, -4.6); ROOMS.forEach(q => tulis(q.name, (q.x1 + q.x2) / 2, q.lab[1] > 0 ? q.z1 - 1.95 : q.z2 + 1.6)); ZONES.forEach(z => tulis(z.name, z.lab[0], z.lab[1]));

  /* gantungan baju toko: mengikuti produk asli */
  let hgN = -1, hg = null; const PAL = [0x141414, 0xf2f2ee, 0xe8433a, 0x2c4a7a, 0xffca1f, 0x7d7d80];
  function syncRacks() { const H = (getHangers && getHangers()) || []; if (H.length === hgN) return; hgN = H.length; if (hg) { sc.remove(hg); hg.geometry.dispose(); } hg = null; if (!H.length) return; const k = makeKit(THREE);
    H.forEach((h, i) => k.at(h.x, h.z, 0, 1, () => { k.box(1.1, .06, .4, 0x222222, 0, .1, 0); [-.5, .5].forEach(s => k.box(.06, 1.6, .06, 0x222222, s, .85, 0)); k.box(1.05, .06, .06, 0x222222, 0, 1.6, 0); for (let j = 0; j < 3; j++) k.box(.26, .6, .1, PAL[(i + j * 2) % PAL.length], -.3 + j * .3, 1.22, 0); })); hg = blok(k.geo('padat'), matV, true); r.shadowMap.needsUpdate = true; dirty = 2; }

  /* layar komputer: garis kode berjalan kalau ada yang bekerja */
  const kode = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#12324a'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 8; i++) { let x = 4 + (i % 3) * 5; for (let j = 0; j < 3; j++) { const w = 6 + (i * 7 + j * 11) % 14; g.fillStyle = ['#8fe3ff', '#ffd76a', '#ffffff', '#8ff0b4'][(i + j) % 4]; g.fillRect(x, 2 + i * 8, w, 4); x += w + 3; } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const layarOn = new THREE.MeshBasicMaterial({ map: kode }), layarOff = new THREE.MeshBasicMaterial({ color: 0x35506a }), layarG = new THREE.PlaneGeometry(.86, .48);
  const LAYAR = new Map(DESKS.map(L => { const m = new THREE.Mesh(layarG, layarOff); m.position.set(L.x, 1.33, L.z - .2); sc.add(m); return [L.x + ',' + L.z, m]; })), layar = (L, on) => { LAYAR.get(L.x + ',' + L.z).material = on ? layarOn : layarOff; };

  /* ---------- karakter ---------- */
  const lunak = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const bayG = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-PI / 2), bayM = new THREE.MeshBasicMaterial({ map: lunak, color: 0x1d2a20, transparent: true, opacity: .38, depthWrite: false });
  const bagian = fn => { const k = makeKit(THREE); fn(k); const m = new THREE.Mesh(k.geo('padat'), matV); return m; };
  function rangka(b) {   // b: gambar badan, kaki, tangan + ukuran
    const g = new THREE.Group(), m = new THREE.Group(), bay = new THREE.Mesh(bayG, bayM); bay.position.y = .13; g.add(bay, m); m.add(bagian(b.badan));
    const sendi = (x, y, fn) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(bagian(fn)); m.add(p); return p; };
    const lL = sendi(-b.kx, b.ky, b.kaki), lR = sendi(b.kx, b.ky, b.kaki), aL = sendi(-b.tx, b.ty, b.tangan), aR = sendi(b.tx, b.ty, b.tangan);
    const cup = bagian(k => k.cyl(.09, .07, .18, 0xffffff, 0, b.gy, -.1)), rok = bagian(k => k.box(.04, .04, .2, 0xffffff, 0, b.gy, -.16).box(.05, .05, .05, 0xff5a1f, 0, b.gy, -.28)); cup.visible = rok.visible = false; aR.add(cup, rok);
    sc.add(g); return { g, m, lL, lR, aL, aR, cup, rok, bay, b, ph: Math.random() * 6, asap: null };
  }
  const RAMBUT = [0x3b2a1e, 0x1a1a2e, 0x7a4b30, 0x222222, 0x5a3825], KULIT = [0xf2c9a0, 0xe0ac7e, 0xc98d5e, 0xf5d5b3];
  const orang = (col, i, o = {}) => rangka({ kx: .14, ky: .72, tx: .37, ty: 1.3, gy: -.56, duduk: -.2, renang: -1.02, tinggi: 2.5,
    badan: k => { const s = KULIT[i % 4], h = RAMBUT[i % 5]; k.box(.58, .7, .36, col, 0, 1.06, 0, { r: .1 }).box(.6, .12, .38, o.pants || 0x26324a, 0, .74, 0).box(.52, .5, .48, s, 0, 1.68, 0, { r: .12, ao: 0 }).box(.07, .1, .03, 0x1a1a1a, -.12, 1.68, -.245, { ao: 0 }).box(.07, .1, .03, 0x1a1a1a, .12, 1.68, -.245, { ao: 0 });
      if (o.cap) k.box(.57, .2, .53, o.cap, 0, 1.94, .01, { r: .08, ao: 0 }).box(.5, .06, .26, o.cap, 0, 1.87, -.34, { ao: 0 }); else { k.box(.58, .2, .54, h, 0, 1.94, .02, { r: .09, ao: 0 }).box(.58, .36, .16, h, 0, 1.76, .23, { r: .06, ao: 0 }); if (i % 3 === 1) k.box(.5, .5, .14, h, 0, 1.46, .27, { ao: 0 }); if (i % 3 === 2) k.ball(.15, h, 0, 2.12, .1, { ao: 0 }); }
      if (i % 4 === 0 && !o.cap) k.box(.18, .14, .03, 0x111111, -.13, 1.68, -.255, { ao: 0, r: 0 }).box(.18, .14, .03, 0x111111, .13, 1.68, -.255, { ao: 0, r: 0 }); k.box(.2, .2, .02, 0xffffff, 0, 1.18, -.19, { ao: 0, r: 0 }); },
    kaki: k => k.box(.22, .62, .24, o.pants || 0x26324a, 0, -.3, 0).box(.24, .14, .36, o.shoes || 0xf4f1ea, 0, -.62, -.05), tangan: k => k.box(.17, .34, .2, col, 0, -.1, 0).box(.14, .3, .15, KULIT[i % 4], 0, -.38, 0).box(.16, .14, .16, KULIT[i % 4], 0, -.55, 0) });
  /* karakter Claude: badan kotak warna terakota, mata dua garis, topi / syal beda warna supaya tiap thread gampang dibedakan */
  const AKS = [0x2b8cff, 0xffca1f, 0x45b08f, 0xe8433a, 0x8a5cf0, 0xffffff, 0x1f2937, 0xff8fb1], TK = 0xd97757;
  const klod = (i, bos) => rangka({ kx: .25, ky: .4, tx: .56, ty: .98, gy: -.36, duduk: .16, renang: -.5, tinggi: 1.95,
    badan: k => { const c = AKS[i % 8]; k.box(1, .86, .66, TK, 0, .86, 0, { r: .13 }).box(.11, .24, .04, 0x1c1210, -.2, .98, -.335, { ao: 0 }).box(.11, .24, .04, 0x1c1210, .2, .98, -.335, { ao: 0 }); [-.34, .34].forEach(x => k.box(.13, .07, .03, 0xf2a88c, x, .8, -.335, { ao: 0, r: 0 }));
      if (bos) k.box(.7, .1, .5, 0xffca1f, 0, 1.34, 0, { ao: 0 }).box(.14, .22, .14, 0xffca1f, -.26, 1.46, 0, { ao: 0 }).box(.14, .3, .14, 0xffca1f, 0, 1.5, 0, { ao: 0 }).box(.14, .22, .14, 0xffca1f, .26, 1.46, 0, { ao: 0 });
      else if (i % 4 === 0) k.box(.86, .2, .6, c, 0, 1.36, 0, { r: .08, ao: 0 }).box(.7, .06, .3, c, 0, 1.3, -.42, { ao: 0 }); else if (i % 4 === 1) k.box(1.08, .16, .74, c, 0, .6, 0, { ao: 0 }).box(.18, .34, .1, c, .3, .44, -.36, { ao: 0 }); else if (i % 4 === 2) k.box(.14, .1, .14, 0x33363b, 0, 1.33, 0).box(1.02, .1, .14, 0x33363b, 0, 1.36, 0, { ao: 0 }).box(.14, .36, .34, c, -.55, 1.08, 0, { ao: 0 }).box(.14, .36, .34, c, .55, 1.08, 0, { ao: 0 }); else k.box(.06, .26, .06, 0x33363b, 0, 1.4, 0, { ao: 0 }).ball(.12, c, 0, 1.58, 0, { ao: 0 }); },
    kaki: k => k.box(.24, .42, .3, 0xc4633f, 0, -.18, 0), tangan: k => k.box(.18, .44, .24, 0xc4633f, 0, -.16, 0) });
  /* karakter Duet: orang kartun (kepala bulat besar, mata besar, senyum). Rambut, baju, kulit beda-beda supaya tiap channel gampang dibedakan */
  const BAJU = [0xff6b5e, 0x2f7de1, 0xffc530, 0x27a67a, 0xf2f2ee, 0x8a5cf0, 0xff8fb1, 0x2b2f3a], CLN = [0x2f3f63, 0x3a3a3f, 0x6b5a48, 0x26324a], KAIN = [0x2f9c95, 0xf3b6c4, 0x5b4bd6];
  const kartun = (i, bos) => rangka({ kx: .16, ky: .52, tx: .4, ty: 1.08, gy: -.46, duduk: .04, renang: -.78, tinggi: 2.35,
    badan: k => { const s = KULIT[(i * 3 + 1) % 4], h = RAMBUT[(i * 2 + (i >> 3)) % 5], c = bos ? 0x26324a : BAJU[i % 8], gaya = bos ? 0 : i % 8, baju = bos ? 9 : (i + (i >> 3)) % 4, a0 = { ao: 0 }, f = { ao: 0, r: 0 };
      k.box(.64, .64, .44, c, 0, .84, 0, { r: .13 }).box(.6, .16, .42, CLN[i % 4], 0, .57, 0, { r: .05, ao: 0 }).cyl(.12, .14, .12, s, 0, 1.17, 0, a0);
      if (baju === 0) k.box(.46, .2, .2, c, 0, 1.13, .2, { r: .08, ao: 0 }).box(.36, .18, .04, new THREE.Color(c).multiplyScalar(.78).getHex(), 0, .72, -.225, a0).box(.03, .2, .03, 0xffffff, -.08, 1, -.225, f).box(.03, .2, .03, 0xffffff, .08, 1, -.225, f);   // hoodie
      else if (baju === 1) { [-.19, 0, .19].forEach(x => k.box(.08, .5, .02, i % 8 === 4 ? 0x2b2f3a : 0xffffff, x, .84, -.225, f)); k.box(.3, .06, .1, i % 8 === 4 ? 0x2b2f3a : 0xffffff, 0, 1.15, -.15, f); }   // jersey garis
      else if (baju === 2) k.box(.24, .58, .03, 0xfffdf3, 0, .84, -.22, f).box(.05, .6, .05, 0x33363b, -.13, .84, -.225, f).box(.05, .6, .05, 0x33363b, .13, .84, -.225, f);   // jaket terbuka
      else if (baju === 3) k.box(.65, .14, .45, i % 8 === 2 ? 0x2f7de1 : 0xffca1f, 0, .88, 0, { r: .03, ao: 0 }).box(.14, .14, .02, 0xffffff, .16, 1.03, -.225, f);   // kaos bergaris dada
      else k.box(.22, .52, .03, 0xffffff, 0, .9, -.22, f).box(.07, .4, .03, 0xe8433a, 0, .92, -.24, f).box(.1, .1, .03, 0xffca1f, .22, 1, -.23, f);   // koordinator: jas + dasi
      /* kepala + wajah */
      k.ball(.49, s, 0, 1.62, 0, { dt: 3, sy: .95, sz: .95, ao: 0 }); [-1, 1].forEach(q => { k.ball(.13, 0xffffff, q * .17, 1.65, -.412, { dt: 2, sx: .82, sy: 1.12, sz: .4, ao: 0 }).ball(.07, 0x1a1a1a, q * .16, 1.64, -.452, { dt: 2, sy: 1.15, sz: .34, ao: 0 }).ball(.022, 0xffffff, q * .16 - .025, 1.675, -.478, a0).ball(.07, 0xff9d8a, q * .3, 1.49, -.345, { dt: 2, sy: .6, sz: .4, ao: 0 });
        if (gaya !== 4) k.ball(.09, s, q * .48, 1.6, .02, { dt: 2, sx: .6, ao: 0 }); k.box(.055, .035, .03, 0x5a1f1a, q * .1, 1.432, -.425, { ...f, rz: q * .7 }); });
      k.box(.17, .035, .03, 0x5a1f1a, 0, 1.412, -.432, f).ball(.045, new THREE.Color(s).multiplyScalar(.88).getHex(), 0, 1.55, -.468, { dt: 2, ao: 0 });
      if (!bos && i % 3 === 0) { [-1, 1].forEach(q => [[0, .15], [0, -.15]].forEach(([x, y]) => k.box(.3, .03, .03, 0x1a1a1a, q * .17 + x, 1.65 + y, -.485, f))); [-.32, -.03, .03, .32].forEach(x => k.box(.03, .3, .03, 0x1a1a1a, x, 1.65, -.485, f)); }   // kacamata
      /* rambut / penutup kepala */
      const topi = (cl, z = .07) => k.ball(.53, cl, 0, 1.83, z, { dt: 3, sy: .74, ao: 0 });
      if (gaya === 4) { const j = KAIN[(i >> 3) % 3]; k.ball(.555, j, 0, 1.66, .2, { dt: 3, ao: 0 }).ball(.43, j, 0, 1.13, .02, { dt: 2, sy: .42, ao: 0 }); }   // hijab
      else if (gaya === 5) { const j = [0xe8433a, 0x2b2f3a, 0x27a67a][(i >> 3) % 3]; k.box(.84, .3, .2, h, 0, 1.6, .36, { r: .08, ao: 0 }); topi(j, .1).box(.5, .05, .26, j, 0, 1.93, -.5, { r: .02, ao: 0 }).ball(.05, 0xffffff, 0, 2.23, .1, a0); }   // topi
      else { topi(h);
        if (gaya === 0) k.box(.5, .13, .2, h, .06, 1.95, -.33, { r: .05, ao: 0, rz: -.12 });
        else if (gaya === 1) k.ball(.19, h, 0, 2.27, .1, { dt: 2, ao: 0 }).cyl(.12, .12, .06, 0xffca1f, 0, 2.17, .09, a0);
        else if (gaya === 2) for (let a = 0; a < 11; a++) k.ball(.17, h, Math.cos(a * .5712) * .42, 1.98 + (a % 2) * .09, .08 + Math.sin(a * .5712) * .4, { ao: 0 }); 
        else if (gaya === 3) k.box(1, .78, .34, h, 0, 1.44, .3, { r: .12, ao: 0 }); 
        else if (gaya === 6) k.ball(.13, 0xff5fa2, 0, 1.92, .55, { dt: 2, ao: 0 }).ball(.19, h, 0, 1.68, .66, { dt: 2, sy: 1.6, ao: 0 });
        else for (let a = 0; a < 5; a++) k.cyl(0, .15, .4, h, (a - 2) * .19, 2.28 - Math.abs(a - 2) * .07, .02 + (a % 2) * .16, { ao: 0, seg: 7, rz: -(a - 2) * .26 }); }
      if (bos) k.box(1.06, .06, .1, 0x33363b, 0, 1.98, .02, { r: .02, ao: 0, rz: 0 }).box(.1, .24, .22, 0x5b4bd6, -.52, 1.64, 0, a0).box(.1, .24, .22, 0x5b4bd6, .52, 1.64, 0, a0).box(.05, .05, .4, 0x33363b, -.5, 1.48, -.22, f).ball(.05, 0x33363b, -.42, 1.46, -.44, a0); },   // headset
    kaki: k => k.box(.25, .36, .28, CLN[i % 4], 0, -.16, 0, { r: .06 }).box(.28, .17, .44, bos ? 0x1a1a1a : [0xffffff, 0xff6b5e, 0xffca1f, 0x2b2f3a][(i + 1) % 4], 0, -.43, -.07, { r: .06 }),
    tangan: k => k.box(.19, .34, .22, bos ? 0x26324a : BAJU[i % 8], 0, -.12, 0, { r: .06 }).ball(.115, KULIT[(i * 3 + 1) % 4], 0, -.38, 0, { dt: 2, ao: 0 }) });
  const diam = f => { f.lL.rotation.x = f.lR.rotation.x = f.aL.rotation.x = f.aR.rotation.x = f.aL.rotation.z = f.aR.rotation.z = 0; f.m.position.y = 0; f.m.rotation.set(0, 0, 0); f.bay.visible = true; };
  function pose(f, k, dt, t) {
    diam(f); const s = f.ph, pegang = f.cup.visible || f.rok.visible;
    if (k === 'walk') { f.ph += dt * 8; const w = Math.sin(f.ph) * .75; f.lL.rotation.x = w; f.lR.rotation.x = -w; f.aL.rotation.x = -w * .8; f.aR.rotation.x = pegang ? 1.1 : w * .8; f.m.position.y = Math.abs(Math.sin(f.ph)) * .08; f.m.rotation.z = Math.sin(f.ph) * .05; return; }
    if (k === 'berdiri' || k === 'periksa') { const m = k === 'berdiri'; f.aL.rotation.x = m ? 1.15 + Math.sin(t * 13 + s) * .14 : .15; f.aR.rotation.x = m ? 1.15 + Math.cos(t * 12 + s) * .14 : 1.75 + Math.sin(t * 3 + s) * .35; f.m.rotation.y = Math.sin(t * .8 + s) * .1; return; }
    if (k === 'sit' || k === 'type') { f.m.position.y = f.b.duduk; f.lL.rotation.x = f.lR.rotation.x = 1.5; if (k === 'type') { f.aL.rotation.x = 1.2 + Math.sin(t * 13 + s) * .16; f.aR.rotation.x = 1.2 + Math.cos(t * 12 + s) * .16; f.m.rotation.y = Math.sin(t * .8 + s) * .07; f.m.position.y += Math.abs(Math.sin(t * 6.5 + s)) * .015; } else { f.aL.rotation.x = .5; f.aR.rotation.x = pegang ? 1.3 + Math.max(0, Math.sin(t * .9 + s)) * .9 : .5; f.m.rotation.y = Math.sin(t * .5 + s) * .16; } }
    else if (k === 'swim') { f.m.position.y = f.b.renang + Math.sin(t * 2 + s) * .06; f.aL.rotation.x = 1.6 + Math.sin(t * 3 + s) * .8; f.aR.rotation.x = 1.6 - Math.sin(t * 3 + s) * .8; f.bay.visible = false; }
    else if (k === 'bola') { const w = Math.max(0, Math.sin(t * 2.2 + (f.g.position.x > 67 ? PI : 0))); f.lR.rotation.x = w * 1.2; f.aL.rotation.x = w * .7; f.m.position.y = w * .05; }
    else if (k === 'lambai') { f.aR.rotation.x = 0; f.aR.rotation.z = 2.5 + Math.sin(t * 7 + s) * .35; f.m.position.y = Math.abs(Math.sin(t * 2.6 + s)) * .1; }
    else { f.aR.rotation.x = pegang ? 1.2 + Math.max(0, Math.sin(t * .9 + s)) * 1 : 0; f.m.rotation.y = Math.sin(t * .6 + s) * .22; f.m.position.y = Math.sin(t * 1.8 + s) * .012; }
    if (f.rok.visible) asap(f, t); else if (f.asap) f.asap.visible = false;
  }
  const asapM = new THREE.SpriteMaterial({ map: lunak, color: 0xf4f4f4, transparent: true, opacity: .5, depthWrite: false });
  function asap(f, t) { if (!f.asap) { f.asap = new THREE.Group(); for (let i = 0; i < 4; i++) f.asap.add(new THREE.Sprite(asapM.clone())); f.g.add(f.asap); } f.asap.visible = true; f.asap.children.forEach((s, i) => { const q = (t * .35 + i / 4 + f.ph) % 1; s.position.set(.3 + Math.sin(q * 5 + i) * .12, 1.5 + q * 1.5, -.4); s.scale.setScalar(.18 + q * .55); s.material.opacity = .5 * (1 - q); }); }
  const turn = (f, to, dt) => { let d = to - f.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.g.rotation.y += d * Math.min(1, dt * 9); };
  const buang = f => { sc.remove(f.g); f.g.traverse(o => { if (o.isMesh && o.geometry !== bayG) o.geometry.dispose(); }); };
  /* maju sepanjang jalur; true kalau sudah sampai */
  function jalan(a, f, v, dt, t) { const p = f.g.position, w = a.path[a.pi]; if (!w) return true; const dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz), s = v * dt; if (d <= s + .02) { p.x = w[0]; p.z = w[1]; a.pi++; } else { p.x += dx / d * s; p.z += dz / d * s; turn(f, Math.atan2(-dx, -dz), dt); } pose(f, 'walk', dt, t); return a.pi >= a.path.length; }

  /* ---------- MODE BIASA: karyawan AI toko ---------- */
  const gBiasa = new THREE.Group(), gClaude = new THREE.Group(), gDuet = new THREE.Group(); sc.add(gBiasa, gClaude, gDuet); gClaude.visible = gDuet.visible = false;
  const COL = { MANAGER: 0x2b2f3a, COMMERCE: 0xe8643f, LOGISTIK: 0xf0b72a, CREATIVE: 0xa05fc4, 'KONTEN IG': 0xf06fb0, DEVELOPER: 0x5b9cff, QA: 0x2bb89a, SECURITY: 0x5a7088, KEUANGAN: 0x2bb86a, PEMASARAN: 0xf5a623 }, COL2 = [0x3aa6a0, 0xc2571a, 0x6c5ce7, 0x7f8c2d];
  let nAg = 0; const karyawan = (role, L) => { const i = nAg++, fig = orang(COL[role] || COL2[i % 4], i); gBiasa.add(fig.g); fig.g.position.set(L.seat[0], 0, L.seat[1]); return { role, name: role, seat: L.seat, L, fig, mode: 'desk', path: [], pi: 0, spot: null, idleT: 0, wait: 1.5 + (i * 1.7) % 5, dwell: 0, w: false, task: '', say: '' }; };
  const AG = AGENTS.map(L => karyawan(L.role, L));
  const walker = (role, col, i, o, x, z) => { const fig = orang(col, i, o); gBiasa.add(fig.g); fig.g.position.set(x, 0, z); return { role, name: role, fig, px: x, pz: z, ry: PI, say: '', w: false }; };
  const KS = walker('KASIR', 0x1a1a1a, 3, { cap: 0x1a1a1a, pants: 0x2a2a2a }, 5, 2.75), SB = walker('STOK-BOT', 0x2f6bff, 1, { cap: 0x2f6bff, shoes: 0xe8ff3a, pants: 0x1a1a1a }, -2.6, 3.8);
  const SPOTS = LEISURE.map(q => ({ ...q })), onBreak = () => AG.filter(a => a.mode !== 'desk' && a.mode !== 'visit').length;
  const bawa = (f, s) => { f.cup.visible = !!(s && s.cup); f.rok.visible = !!(s && s.rokok); };
  /* jalur keluar tempat santai: dari titiknya sampai jalan utama */
  const exSpot = s => [[s.x, s.z], ...(s.wp || []).slice().reverse(), BREAK_EXIT[s.via][0]];
  /* daftar karyawan mengikuti office.js (yang mengikuti Worker): peran baru muncul di meja cadangan, peran yang dihapus pulang */
  function roster(list) { for (const q of list) if (q.L && !AG.some(a => a.role === q.role)) AG.push(karyawan(q.role, q.L)); for (let i = AG.length - 1; i >= 0; i--) if (!list.some(q => q.role === AG[i].role)) { const a = AG[i]; if (a.spot) a.spot.busy = false; layar(a.L, false); buang(a.fig); gBiasa.remove(a.fig.g); AG.splice(i, 1); hapusLabel(a); } }
  function stepAgent(a, dt, t) {
    const f = a.fig, p = f.g.position;
    if (a.away) {                                   // lagi jalan lapor ke ruangan lain (posisi dari office.js)
      if (a.mode !== 'visit') { if (a.spot) a.spot.busy = false; a.spot = null; a.mode = 'visit'; bawa(f); }
      const q = a.vs, dx = q.x - p.x, dz = q.z - p.z; if (Math.hypot(dx, dz) > .003 && q.mv) turn(f, Math.atan2(-dx, -dz), dt); else if (q.talk && q.to) turn(f, Math.atan2(-(q.to.x - p.x), -(q.to.z - p.z)), dt);
      p.set(q.x, 0, q.z); layar(a.L, false); a.say = q.note; pose(f, q.mv ? 'walk' : 'stand', dt, t); return; }
    if (a.mode === 'visit') { a.mode = 'desk'; a.idleT = 0; a.wait = 4 + Math.random() * 5; }
    if (a.mode === 'desk') {
      layar(a.L, a.w); p.set(a.seat[0], 0, a.seat[1]); turn(f, 0, dt); bawa(f); pose(f, a.w ? 'type' : 'sit', dt, t); a.say = (a.w || a.live) ? a.task : '';
      if (a.w) a.idleT = 0; else { a.idleT += dt; if (a.idleT > a.wait && onBreak() < Math.ceil(AG.length * .6)) { const free = SPOTS.filter(s => !s.busy); if (free.length) { const s = free[Math.random() * free.length | 0]; a.path = joinPath([a.seat, ...a.L.exit], exSpot(s)); a.back = a.path.slice().reverse(); a.pi = 1; a.spot = s; s.busy = true; a.mode = 'toBreak'; a.say = 'ke ' + BREAK_NAME[s.via]; a.idleT = 0; } } } return; }
    layar(a.L, false);
    if (a.mode === 'toBreak' || a.mode === 'toDesk') { bawa(f); if (jalan(a, f, 2.3, dt, t)) { if (a.mode === 'toBreak') { a.mode = 'break'; a.dwell = a.dmax = 14 + Math.random() * 14; a.say = a.spot.say; bawa(f, a.spot); } else { a.mode = 'desk'; a.spot = null; a.idleT = 0; a.wait = 4 + Math.random() * 6; } } return; }
    if (a.mode === 'break') { turn(f, a.spot.ry, dt); pose(f, a.spot.pose, dt, t); a.dwell -= dt; if (a.dwell <= 0 || (a.w && a.dmax - a.dwell > 4)) { a.spot.busy = false; a.path = a.back; a.pi = 1; a.mode = 'toDesk'; a.say = 'balik kerja'; bawa(f); } }
  }
  function stepWalker(q, S, dt, t) { const f = q.fig, dx = S.x - q.px, dz = S.z - q.pz; q.w = !!S.w; q.say = S.note || ''; if (Math.hypot(dx, dz) > .003) q.ry = Math.atan2(-dx, -dz); else if (q.role === 'KASIR') q.ry = S.st === 'talk' ? PI / 2 : PI; q.px = S.x; q.pz = S.z; f.g.position.set(S.x, 0, S.z); turn(f, q.ry, dt); pose(f, S.mv ? 'walk' : 'stand', dt, t); }

  /* ---------- MODE CLAUDE + DUET: satu karakter per PERAN (Claude) atau per CHANNEL (Duet), tiap karakter memegang satu atau beberapa tugas ----------
     Semua logika di bawah dipakai dua kantor. Yang beda hanya isi KANTOR; K = kantor yang sedang dibuka. Isi tiap kantor disimpan sendiri saat pindah (tukar). */
  const ST = { working: ['kerja', 'Sedang kerja', '#22b866'], blocked: ['tunggu', 'Nunggu kamu', '#ff8a1f'], review_ready: ['tunggu', 'Siap kamu cek', '#ff8a1f'], done: ['santai', 'Selesai', '#5b9cff'], failed: ['santai', 'Gagal', '#e8433a'], stopped: ['santai', 'Berhenti', '#8a8a8a'] };
  const dekat = (x, z) => ['PN', 'PS', 'PW', 'PE'].map(n => NODES[n]).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0], PLZ = [37, 1.6];
  /* ruang rapat: 3 kursi untuk karyawan yang diberi tugas, koordinator berdiri di ujung timur meja */
  const RPT = (() => { const r = ROOMS.find(q => q.name === 'RAPAT'), d = DOORS.find(q => q.name === 'RAPAT'), x = (r.x1 + r.x2) / 2, z = (r.z1 + r.z2) / 2, pintu = [[d.x, r.z1 + .28], NODES.SR]; return { x, z, pintu, bos: [[x + 1.75, z], [x + 1.75, r.z1 + .28], ...pintu] }; })();
  /* tempat kerja tambahan supaya ruangan yang ramai tetap muat: meja berdiri (m) atau kerja di depan rak / papan / brankas. Hanya ada di kantor Claude dan Duet. [ruangan, x, z karakter, arah, m]: ukuran dari sudut barat-utara ruangan */
  const TAMBAH = [['MANAGER', 5.7, 2.75, 0, 1], ['MANAGER', 1.5, 1.05, 0, 0], ['OPERASIONAL', 2.5, 1.05, 0, 1], ['OPERASIONAL', 5, 1.05, 0, 0], ['MARKETING', 2.6, 1.05, 0, 1], ['MARKETING', 5, 1.05, 0, 0], ['DEVELOPMENT', 1.7, .8, 0, 1], ['DEVELOPMENT', 7.8, .8, 0, 1], ['KEUANGAN', 1.6, .8, 0, 1], ['KEUANGAN', 4.1, 1.85, PI, 0]]
    .map(([ruang, a, b, ry, m]) => { const q = ROOMS.find(k => k.name === ruang), d = DOORS.find(k => k.name === ruang), x = q.x1 + a, z = q.z1 + b, akhir = DESKS.find(L => L.room === ruang).exit.slice(-2); return { x, z, ry, pose: m ? 'berdiri' : 'periksa', m, ruang, ex: [[x, z], ...(d.side > 0 ? [[d.x, z]] : []), ...akhir] }; });
  const mejaT = bagian(k => TAMBAH.filter(s => s.m).forEach(({ x, z }) => { const y = z - .55; k.box(.92, .08, .44, 0xf0d9ae, x, .84, y).box(.1, .76, .1, 0x33363b, x, .44, y).box(.6, .05, .36, 0x33363b, x, .12, y).box(.44, .03, .26, 0x23262c, x, .9, y + .04).box(.44, .28, .04, 0x23262c, x, 1.04, y - .1); })); mejaT.castShadow = mejaT.receiveShadow = true; mejaT.visible = false; sc.add(mejaT);
  const TEMPAT = {
    kerja: [...DESKS.slice(1).map(L => ({ x: L.seat[0], z: L.seat[1], ry: 0, pose: 'type', L, ruang: L.room, ex: [L.seat, ...L.exit] })), ...TAMBAH],
    tunggu: [...DOORS.filter(d => d.name !== 'RAPAT').flatMap(d => { const q = ROOMS.find(k => k.name === d.name), utara = d.side > 0, z = utara ? q.z2 + .8 : q.z1 - .8, jl = DESKS.find(L => L.room === d.name).exit.slice(-1)[0];   // di depan pintu ruangannya, menghadap plaza
      return [-1.35, 1.35, -2.7, 2.7].map(a => d.x + a).filter(x => x > q.x1 + .2 && x < q.x2 + .1).map(x => ({ x, z, ry: utara ? PI : 0, pose: 'lambai', ruang: d.name, ex: [[x, z], jl] })); }),
    ...Array.from({ length: 14 }, (_, i) => { const a = i * 2.6928 + (i < 7 ? .4 : .85), R = i < 7 ? 3 : 4.6, x = PLZ[0] + Math.cos(a) * R * 1.25, z = PLZ[1] + Math.sin(a) * R * .95; return { x, z, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), pose: 'lambai', ex: [[x, z], dekat(x, z)] }; })],
    rapat: [[-.6, -.98, PI, [[-1.2, -.98]]], [-.6, .98, 0, [[-1.75, .8], [-1.75, -1.2]]], [.6, -.98, PI, [[.6, -1.42]]]].map(([a, b, ry, lewat]) => ({ x: RPT.x + a, z: RPT.z + b, ry, pose: 'sit', rapat: true, ex: [[RPT.x + a, RPT.z + b], ...lewat.map(([p, q]) => [RPT.x + p, RPT.z + q]), ...RPT.pintu] })),
    santai: LEISURE.filter(q => !q.rokok).map(q => ({ ...q, ex: exSpot(q) })),
  };
  /* peran ditebak dari judul thread di sini (tanpa AI, nol token), kecuali thread mengirim perannya sendiri. Urutan menentukan. */
  const PERAN = [[/\b(video|reels?|film|animasi intro)\b/i, 'EDITOR VIDEO'], [/^(perbaiki|tambah\w*|pisahkan|tutup|tampilkan|pasang|sambung\w*|hapus|sederhanakan|percepat|beri label)\b|\b(bug|kode|repo|worker|server)\b/i, 'PROGRAMMER'], [/^(uji|tes|cek|periksa)\b/i, 'PENGUJI'], [/\b(riset|pesaing|tren|pasar)\b/i, 'RISET'],
    [/\b(konten|caption|story|promo|instagram|ig|feed)\b/i, 'KONTEN'], [/\b(desain|foto|gambar|logo|lookbook|mockup)\b/i, 'DESAINER'], [/\b(jual|jualan|penjualan|penawaran|iklan|dm|kreator)\b/i, 'PENJUALAN'], [/\b(keuangan|untung|modal|biaya)\b/i, 'KEUANGAN'], [/\b(laporan|analisis|analisa|insight|angka|pelajari)\b/i, 'ANALIS'], [/\b(web|situs|halaman|toko|admin|game|city|kota)\b/i, 'PROGRAMMER']];
  const peranDari = q => { const r = String(q.peran || '').trim().toUpperCase(); if (/^[A-Z][A-Z ]{1,17}$/.test(r)) return r; const j = String(q.judul || ''), k = PERAN.find(([re]) => re.test(j)); return k ? k[1] : 'ASISTEN'; };
  /* tugas hilang dari kantor setelah sekian jam tanpa kabar (thread aslinya tidak disentuh). Peran tanpa tugas ikut keluar. */
  const SIMPAN = { done: 2, failed: 24, stopped: 2, working: 6, blocked: 24, review_ready: 24 }, URUT = ['working', 'blocked', 'review_ready', 'failed', 'done', 'stopped'];
  let CL = [], cData = null, cErr = '', cT = 0, bos = null;
  const aman = u => /^https:\/\/claude\.ai\//.test(u || '') ? u : '', kanalDari = q => String(q.peran || '').trim().toUpperCase().slice(0, 24) || 'DUET';
  const KANTOR = {
    claude: { id: 'claude', judul: 'Kantor Claude', grup: gClaude, aksen: '#d97757', ambil: getClaude, ganti: setMode, nama: peranDari, fig: (n, b) => klod(n, b),
      chat: 'chat proyek', buka: 'Buka chat proyek', cek: 'cek status kantor', nyala: 'nyalakan laporan kantor', tautan: q => { const u = aman(cData && cData.proyek); return u && u + '?thread=' + encodeURIComponent(q.id); } },
    duet: { id: 'duet', judul: 'Kantor Duet', grup: gDuet, aksen: '#5b4bd6', ambil: getDuet, ganti: setModeDuet, nama: kanalDari,
      fig: (n, b) => { if (b) return kartun(3, true); let i = n % 24; const ada = CL.map(c => c.rupa), beda = k => !ada.some(z => z % 8 === k % 8); for (let j = 0; j < 8 && !beda(i); j++) i = (i + 1) % 24; const f = kartun(i); f.rupa = i; return f; },   // selama belum lebih dari 8 orang, tidak ada yang kembar
      chat: 'channel utama Duet', buka: 'Buka Duet', cek: 'cek status kantor Duet', nyala: 'nyalakan laporan kantor Duet', tautan: q => { const k = ((cData && cData.kanal) || []).find(z => String(z.nama).trim().toUpperCase() === kanalDari(q)); return aman(k && k.tautan) || aman(cData && cData.proyek); } },
  };
  let K = KANTOR.claude;
  /* pilih tempat yang kosong. Kerja: ruangan sesuai fungsinya dulu, kalau penuh ruangan terdekat. Menunggu: depan pintu ruangannya, kalau penuh plaza. Santai: area yang paling sepi, jadi tersebar. */
  const tengah = n => { const q = ROOMS.find(k => k.name === n); return [(q.x1 + q.x2) / 2, (q.z1 + q.z2) / 2]; }, jarak = (a, b) => { const [p, q] = [tengah(a), tengah(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const kosong = (jenis, c) => {
    const l = TEMPAT[jenis].filter(s => !s.pakai);
    if (jenis === 'santai') { const area = s => s.via.replace(/^PLAZA.$/, 'PLAZA'), isi = {}; TEMPAT.santai.forEach(s => { if (s.pakai) isi[area(s)] = (isi[area(s)] || 0) + 1; }); const sepi = Math.min(...l.map(s => isi[area(s)] || 0)), via = [...new Set(l.filter(s => (isi[area(s)] || 0) === sepi).map(area))], v = via[Math.random() * via.length | 0], p = l.filter(s => area(s) === v); return p[Math.random() * p.length | 0]; }
    if (!c || jenis === 'rapat') return l[0]; const ru = ruangDari(c.name, c.tugas && c.tugas[0] && c.tugas[0].judul);
    if (jenis === 'tunggu') return l.find(s => s.ruang === ru) || l.find(s => !s.ruang) || l[0];
    return l.map((s, i) => [s, jarak(ru, s.ruang) * 100 + i]).sort((a, b) => a[1] - b[1]).map(q => q[0])[0];
  };
  function tempati(c, s, langsung) { const lama = c.s; if (lama) { lama.pakai = null; if (lama.L) layar(lama.L, false); } s.pakai = c; c.s = s; bawa(c.fig); if (langsung || !lama || !anim) { c.fig.g.position.set(s.x, 0, s.z); c.fig.g.rotation.y = s.ry; c.path = null; bawa(c.fig, s); } else { const p = c.fig.g.position, ex = c.path ? null : lama.ex; if (ex) { c.path = joinPath(ex, s.ex); } else { const n = Object.values(NODES).sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.z) - Math.hypot(b[0] - p.x, b[1] - p.z))[0]; c.path = [[p.x, p.z], ...joinPath([n], s.ex)]; } c.pi = 1; } c.dwell = 18 + Math.random() * 26; }
  /* ---- transisi, dipicu perubahan status yang nyata (jalan di browser, tanpa token) ----
     tugas baru : koordinator dan karyawan jalan ke RUANG RAPAT, tugas dibagi satu per satu di sana, lalu karyawan jalan ke meja di ruangan sesuai fungsinya (ruangan.js). Paling banyak 3 (jumlah kursi); sisanya langsung ke meja.
     selesai    : karyawan berdiri, lalu jalan ke area santai yang sepi. Karyawan baru masuk dari gapura, yang keluar jalan ke gapura. */
  let antre = [], pulang = [], pernah = false; const GAPURA = NODES.ENT, ucap = (e, teks, dtk) => { e.say = teks; e.sayT = dtk; };
  const pergiKe = (e, dari, ke) => { e.path = joinPath(dari, ke); e.pi = 1; if (e.path.length < 2) e.path.push(ke[0]); };
  const lepas = c => { if (c.s) { c.s.pakai = null; if (c.s.L) layar(c.s.L, false); } hapusLabel(c); }, hilang = c => { buang(c.fig); c.fig.g.removeFromParent(); };
  const keMeja = c => { c.tahan = 0; const s = kosong('kerja', c) || kosong('tunggu', c); if (s && !(c.s && TEMPAT.kerja.includes(c.s))) tempati(c, s); };
  function bosDuduk() { if (!bos) return; bos.mode = 'duduk'; bos.path = null; bos.c = null; bos.say = ''; bos.fig.g.position.set(bos.L.seat[0], 0, bos.L.seat[1]); }
  function rapikan() { antre = []; pulang.forEach(hilang); pulang = []; CL.forEach(c => { c.say = ''; if (c.tahan) keMeja(c); }); bosDuduk(); }   // animasi dimatikan: semua langsung di tempatnya
  function stepBos(dt, t) {
    const f = bos.fig, kerja = CL.some(c => c.jenis === 'kerja' && !c.tahan) || bos.tugas.some(q => q.state === 'working'), sah = c => c && CL.includes(c) && c.jenis === 'kerja' && c.s && c.s.rapat; antre = antre.filter(sah);
    if (antre.length && bos.mode === 'duduk') { pergiKe(bos, [bos.L.seat, ...bos.L.exit], RPT.bos); bos.mode = 'pergi'; }
    else if (antre.length && bos.mode === 'pulang' && bos.pi >= RPT.bos.length && bos.pi < bos.path.length - bos.L.exit.length) { const p = f.g.position, n = bos.path[bos.pi]; pergiKe(bos, [[p.x, p.z], n], RPT.bos); bos.mode = 'pergi'; }   // baru di jalan: balik ke ruang rapat
    if (bos.mode === 'duduk') { if (bos.tanya) ucap(bos, bos.tanya, 2); turn(f, 0, dt); pose(f, kerja ? 'type' : 'sit', dt, t); layar(bos.L, kerja); return; }
    layar(bos.L, false);
    if (bos.mode === 'pergi') { if (jalan(bos, f, 4.6, dt, t)) { bos.mode = 'bicara'; bos.c = null; } return; }
    if (bos.mode === 'bicara') {
      if (bos.c && !sah(bos.c)) { bos.c = null; bos.say = ''; } if (!bos.c && antre.length) { bos.c = antre.find(c => !c.path) || null; bos.T = 0; if (bos.c) ucap(bos, 'Tugas baru: ' + bos.c.arahan, 3); }   // yang sudah duduk dapat giliran dulu
      const c = bos.c, q = c ? c.fig.g.position : { x: RPT.x, z: RPT.z }; turn(f, Math.atan2(-(q.x - f.g.position.x), -(q.z - f.g.position.z)), dt); pose(f, 'stand', dt, t);
      if (c) { const T0 = bos.T; bos.T += dt; if (T0 < 1.6 && bos.T >= 1.6) ucap(c, 'Siap, kukerjakan!', 3); if (bos.T > 3) { antre = antre.filter(z => z !== c); bos.c = null; keMeja(c); } }
      else if (!antre.length) { pergiKe(bos, RPT.bos, [bos.L.seat, ...bos.L.exit]); bos.mode = 'pulang'; } return; }
    if (jalan(bos, f, 3.4, dt, t)) bosDuduk();
  }
  function terima(d) {   // data dari Worker: { diperbarui, proyek, mode, threads: [{ id, judul, state, aktif, peran? }] }
    cData = d; const kini = d.mode === 'mati' && d.diperbarui ? Date.parse(d.diperbarui) : Date.now(), tim = new Map(), utama = K.id === 'duet' ? kanalDari({ peran: d.utama || ' ' }) : '', tUtama = [], rata = s => s.replace(/[\s_-]+/g, ' ');   // utama = channel kepala, tugasnya dipegang karakter utama (bos), bukan karakter sendiri. laporan mati: umur dihitung dari data terakhir, jadi isi kantor ikut diam
    for (const q of d.threads || []) { const st = ST[q.state] ? q.state : 'stopped'; if (!((kini - Date.parse(q.aktif)) / 36e5 <= SIMPAN[st])) continue; const p = K.nama(q); if (d.utama && rata(p) === rata(utama)) { tUtama.push({ ...q, state: st }); continue; } if (!tim.has(p)) tim.set(p, []); tim.get(p).push({ ...q, state: st }); }
    const halus = anim && pernah && claude; pernah = true;
    CL = CL.filter(c => { if (tim.has(c.id)) return true; lepas(c); if (halus && c.s && !c.path) { bawa(c.fig); pergiKe(c, c.s.ex, [GAPURA]); pulang.push(c); } else hilang(c); return false; });
    const susun = l => l.sort((a, b) => URUT.indexOf(a.state) - URUT.indexOf(b.state) || String(b.aktif).localeCompare(String(a.aktif)));
    for (const [p, tugas] of tim) { susun(tugas);
      let c = CL.find(z => z.id === p); const baru = !c; if (!c) { const n = [...p].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7); const fig = K.fig(n); c = { id: p, name: p, say: '', fig, rupa: fig.rupa }; K.grup.add(c.fig.g); CL.push(c); }
      const [jenis, teks, warna] = ST[tugas[0].state], ganti = c.jenis !== jenis, lama = c.kerjaan, kini2 = tugas.filter(q => q.state === 'working').map(q => q.id); Object.assign(c, { tugas, jenis, status: teks, warna, kerjaan: kini2 });
      if (baru && halus) { c.s = { x: GAPURA[0], z: GAPURA[1], ry: 0, pose: 'stand', ex: [GAPURA] }; c.fig.g.position.set(GAPURA[0], 0, GAPURA[1]); }   // karyawan baru datang dari gapura
      if (halus && jenis === 'kerja' && !c.tahan && kosong('rapat') && (ganti || (lama && kini2.some(id => !lama.includes(id))))) { const q = tugas.find(q => q.state === 'working' && !(lama || []).includes(q.id)) || tugas[0]; c.arahan = q.judul || ''; tempati(c, kosong('rapat')); c.tahan = 45; antre = antre.filter(q => q !== c); antre.push(c); continue; }
      if (!ganti && c.s) continue; c.tahan = 0; if (halus && !baru) { const st = tugas[0].state; if (st === 'done') ucap(c, 'Selesai!', 6); else if (st === 'failed') ucap(c, 'Ada kendala', 6); else if (jenis === 'tunggu') ucap(c, teks, 6); }
      const s = kosong(jenis, c) || kosong('santai') || kosong('tunggu', c); if (s) tempati(c, s, baru && !halus); else c.fig.g.visible = false; }
    if (!bos) { bos = { id: 'bos', name: 'KOORDINATOR', fig: K.fig(0, true), jenis: 'bos', tugas: [], warna: K.aksen, say: '', status: 'Membagi pekerjaan' }; K.grup.add(bos.fig.g); const L = AGENTS[0]; bos.fig.g.position.set(L.seat[0], 0, L.seat[1]); bos.L = L; bosDuduk(); }
    const s0 = susun(tUtama)[0], ST0 = s0 && ST[s0.state], tanya = ST0 && ST0[0] === 'tunggu' ? ST0[1] : ''; if (!tanya && bos.say === bos.tanya) bos.say = '';
    Object.assign(bos, { name: d.utama ? utama : 'KOORDINATOR', tugas: tUtama, status: ST0 ? ST0[1] : 'Membagi pekerjaan', warna: ST0 ? ST0[2] : K.aksen, tanya }); if (tanya && bos.mode === 'duduk') ucap(bos, tanya, 2);
    segarkan(); if (sel && !info.hidden) isiInfo(sel); dirty = 3;
  }
  /* ambil data tiap 3 detik selama kantor Claude terbuka dan terlihat (tidak memakai token Claude). Digambar ulang hanya kalau isinya berubah, atau tiap menit supaya tugas lama keluar. */
  let sibuk = false, sidik = '', gambarT = 0;
  async function tarik() {
    if (!K.ambil || sibuk) return; sibuk = true; const m0 = gantiKe, k0 = K;
    try { const d = await Promise.race([K.ambil(), new Promise((_, no) => setTimeout(() => no(new Error('jaringan lambat')), 7e3))]), s = JSON.stringify(d); if (k0 !== K) return; if (m0 === gantiKe && (s !== sidik || cErr || Date.now() - gambarT > 6e4)) { sidik = s; gambarT = Date.now(); cErr = ''; terima(d); } }
    catch (e) { if (k0 !== K) return; cErr = e.message || 'gagal'; if (!cData) terima({ threads: [] }); segarkan(); }
    sibuk = false; cT = performance.now() + (cErr ? 5e3 : 3e3);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cT = 0; });
  /* seberapa sering thread melapor. Hanya laporan ini yang memakai token Claude. */
  const LAPOR = { mati: ['Mati', 'Mati', 'Status berhenti di data terakhir. 0 laporan.'], mulai: ['Hemat', 'Hemat', 'Mulai dan selesai muncul dalam hitungan detik. 2 laporan tiap kali tugas dikerjakan.'],
    10: ['Rinci', 'Rinci', 'Seperti Hemat, sama cepatnya. Di kartu tugas ada tambahan langkah yang sedang dikerjakan, diganti tiap 10 menit: paling banyak 6 laporan lagi per jam per tugas.'], 5: ['Rinci+', 'Lebih rinci', 'Seperti Rinci, tapi langkahnya diganti tiap 5 menit: paling banyak 12 laporan lagi per jam per tugas.'] };
  let gantiKe = 0; const lapB = $('[data-lap]'), mati = () => !!cData && cData.mode === 'mati', kapan = u => ((Date.now() - u) / 36e5 > 20 ? new Date(u).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ', ' : '') + jam(u);
  function segarkan() { const el = cbar.querySelector('small'), u = cData && cData.diperbarui ? Date.parse(cData.diperbarui) : 0; const siap = !!u || (K.id === 'duet' && !!cData && !!cData.mode); lapB.disabled = !siap; lapB.querySelector('b').textContent = siap ? (LAPOR[cData.mode] || LAPOR.mulai)[0] : '…'; lapB.classList.toggle('off', mati()); el.textContent = !u ? (siap ? 'Belum ada laporan masuk' : 'Status belum tersambung' + (cErr ? ': ' + cErr : '')) : (mati() ? 'Berhenti di ' : 'Kabar terakhir ') + kapan(u) + (cErr ? ' (terputus)' : ''); }
  function bukaLaporan(catatan, tautan) {
    tutupInfo(); const ib = info.querySelector('.tv-ib'), em = info.querySelector('em'); info.querySelector('b').textContent = 'Serinci apa tugas melapor?'; em.textContent = 'Laporan: ' + (LAPOR[cData.mode] || LAPOR.mulai)[1]; em.style.background = mati() ? '#ffca1f' : '#22b866';
    info.querySelector('p').textContent = catatan || 'Situs mengecek status tiap 3 detik tanpa token, di semua pilihan. Yang memakai token Claude hanya laporan dari tugas.'; ib.textContent = '';
    if (tautan && aman(cData.proyek)) { const a = document.createElement('a'); a.className = 'btn pri'; a.target = '_blank'; a.rel = 'noopener'; a.href = cData.proyek; a.textContent = K.buka; ib.append(a); }
    for (const k of ['mati', 'mulai', '10', '5']) { const b = document.createElement('button'), n = document.createElement('strong'), d = document.createElement('span'); b.className = 'tv-pil'; b.setAttribute('aria-pressed', String(k === cData.mode)); n.textContent = LAPOR[k][1]; d.textContent = LAPOR[k][2]; b.append(n, d); b.onclick = () => pilihLapor(k); ib.append(b); }
    info.hidden = false; info.scrollTop = 0;
  }
  async function pilihLapor(m) {
    const k0 = K; if (!K.ganti || m === cData.mode) return; info.querySelectorAll('.tv-pil').forEach(b => { b.disabled = true; });
    try { const d = await K.ganti(m); if (k0 !== K) return; gantiKe++; sidik = ''; cErr = ''; terima({ ...cData, mode: d.mode, catatan: d.catatan, ...(d.kanal ? { kanal: d.kanal } : {}) });
      if (K.id === 'duet') bukaLaporan(...catatanDuet(m));
      else if (m === 'mati' && d.catatan !== 'mati') bukaLaporan('Sudah mati. Tugas yang melapor berikutnya melihat ini sekali, mencatatnya, lalu semua berhenti melapor. Setelah itu nol token. Mau berhenti saat ini juga? Tulis "matikan laporan kantor" di chat proyek.', true);
      else if (m !== 'mati' && d.catatan === 'mati') bukaLaporan('Tinggal satu langkah: Claude masih mencatat laporan mati. Tulis "nyalakan laporan kantor" di chat proyek.', true);
      else bukaLaporan(m === 'mati' ? 'Sudah mati. Tidak ada token Claude yang dipakai untuk kantor ini.' : 'Tersimpan. Tugas mengikuti pilihan ini mulai laporan berikutnya.'); }
    catch (e) { if (k0 === K) bukaLaporan('Belum bisa diganti: ' + (e.message || 'coba lagi sebentar') + '.'); }
  }
  /* Duet: tiap channel mencatat sendiri nyala / mati di memorinya, jadi nol token tercapai kalau semua channel sudah mencatat mati. Angkanya dari tabel channel. */
  function catatanDuet(m) { const L = cData.kanal || [], n = L.length, x = L.filter(k => k.catatan === 'mati').length;
    if (m === 'mati') return x < n ? ['Sudah mati. ' + (n - x) + ' dari ' + n + ' channel belum tahu: masing-masing baru berhenti setelah satu laporan terakhir, lalu nol token. Mau nol token sekarang juga? Tulis "matikan laporan kantor Duet" di ' + K.chat + '.', true] : ['Sudah mati. Tidak ada token yang dipakai untuk kantor ini.'];
    return x ? [x + ' dari ' + n + ' channel masih mencatat laporan mati. Tulis "' + K.nyala + '" di ' + K.chat + '.', true] : ['Tersimpan. Channel mengikuti pilihan ini mulai laporan berikutnya.']; }
  /* cek sekarang: ambil data saat itu juga (tanpa token) dan tunjukkan kapan dicek */
  const cekB = $('[data-cek]'); cekB.onclick = async () => {
    if (cekB.disabled) return; cekB.disabled = true; cekB.classList.add('putar'); for (let i = 0; sibuk && i < 80; i++) await new Promise(ok => setTimeout(ok, 100)); sidik = ''; await Promise.all([tarik(), new Promise(ok => setTimeout(ok, 500))]); cekB.disabled = false; cekB.classList.remove('putar'); if (!claude) return;
    tutupInfo(); const ib = info.querySelector('.tv-ib'), em = info.querySelector('em'), baru = [...CL].sort((a, b) => String(b.tugas[0].aktif).localeCompare(String(a.tugas[0].aktif)))[0], n = k => CL.filter(c => c.jenis === k).length; ib.textContent = '';
    info.querySelector('b').textContent = cErr ? 'Belum bisa dicek' : 'Info terbaru'; em.textContent = 'Dicek ' + new Date().toLocaleTimeString('id-ID').replace(/\./g, ':'); em.style.background = cErr ? '#ffca1f' : '#22b866';
    info.querySelector('p').textContent = cErr ? 'Koneksi bermasalah: ' + cErr + '. Coba lagi sebentar.' : !baru ? 'Tidak ada tugas yang sedang berjalan.' : n('kerja') + ' karyawan sedang kerja, ' + n('tunggu') + ' menunggu kamu, ' + n('santai') + ' santai. Kabar terakhir ' + kapan(Date.parse(cData.diperbarui)) + '. Ada yang tidak cocok? Tulis "' + K.cek + '" di ' + K.chat + ' (memakai sedikit token).';
    if (!cErr && aman(cData.proyek)) { const a = document.createElement('a'); a.className = 'btn pri'; a.target = '_blank'; a.rel = 'noopener'; a.href = cData.proyek; a.textContent = K.buka; ib.append(a); }
    info.hidden = false; info.scrollTop = 0;
  };
  lapB.onclick = () => { if (!lapB.disabled) bukaLaporan(); };
  function stepClaude(dt, t) {
    const jln = CL.filter(c => c.path).length; [bos, ...CL].forEach(c => { if (c && c.say && (c.sayT -= dt) <= 0) c.say = ''; });
    CL.forEach(c => { const f = c.fig, s = c.s; if (!s) return; if (c.path) { if (jalan(c, f, 2.8, dt, t)) { c.path = null; bawa(f, s); } return; }
      if (c.tahan && (c.tahan -= dt) <= 0) { antre = antre.filter(q => q !== c); if (bos.c !== c) return keMeja(c); c.tahan = .1; }
      turn(f, s.ry, dt); pose(f, s.pose === 'lambai' && c.jenis !== 'tunggu' ? 'stand' : s.pose, dt, t); if (s.L) layar(s.L, true);
      if (c.jenis === 'santai') { c.dwell -= dt; if (c.dwell < 0) { const n = jln < 3 && kosong('santai'); if (n) tempati(c, n); else c.dwell = 8; } } });
    pulang = pulang.filter(c => { if (!jalan(c, c.fig, 2.8, dt, t)) return true; hilang(c); return false; });
    if (bos) stepBos(dt, t);
  }

  /* ---------- benda bergerak: bola futsal, ikan koi, air mancur, api ---------- */
  const lap = LEISURE.filter(q => q.pose === 'bola'), bola = bagian(k => k.ball(.2, 0xffffff, 0, 0, 0).ball(.205, 0x1a1a1a, 0, 0, 0, { sx: .55, sy: .55 })); bola.position.set(67, .28, 12.8); sc.add(bola);
  const KOI = [52.6 + 12, -2.6], ikan = [0xff7a2b, 0xffffff, 0xffb03a, 0xff5a2b].map(c => { const m = bagian(k => k.ball(.14, c, 0, 0, 0, { sx: .55, sy: .4, sz: 1.5 }).box(.16, .03, .14, c, 0, 0, .24)); sc.add(m); return m; });
  const NT = 70, tetes = new Float32Array(NT * 3), tG = new THREE.BufferGeometry(); tG.setAttribute('position', new THREE.BufferAttribute(tetes, 3)); const tP = new THREE.Points(tG, new THREE.PointsMaterial({ map: lunak, color: 0xffffff, size: .34, transparent: true, opacity: .9, depthWrite: false })); tP.frustumCulled = false; sc.add(tP);
  const pijar = new THREE.Sprite(new THREE.SpriteMaterial({ map: lunak, color: 0xffa040, transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending })); pijar.position.set(64.9 + 12, .7, 12.4); sc.add(pijar);
  function hiasan(t) {
    wT.offset.set(t * .025, t * .016); laut.map.offset.set(t * .012, t * .007); kode.offset.y = -Math.floor(t * 4) / 8;
    const main = lap.filter(l => (claude ? CL.some(c => !c.path && c.s && c.s.x === l.x && c.s.z === l.z) : AG.some(a => a.mode === 'break' && a.spot.x === l.x && a.spot.z === l.z)));
    if (main.length === 2) { const q = .5 - .5 * Math.cos(t * 2.2), [A, B] = lap; bola.position.set(A.x + .6 + (B.x - A.x - 1.2) * q, .28 + Math.abs(Math.sin(t * 2.2)) * .5, A.z + (B.z - A.z) * q); bola.rotation.z = -t * 6; } else if (main.length) { bola.position.set(main[0].x - Math.sin(main[0].ry) * .7, .3 + Math.abs(Math.sin(t * 4)) * .7, main[0].z); }
    ikan.forEach((m, i) => { const a = t * (.35 + i * .06) + i * 1.7, R = .7 + (i % 3) * .3; m.position.set(KOI[0] + Math.cos(a) * R, .26, KOI[1] + Math.sin(a) * R); m.rotation.y = -a + PI + Math.sin(t * 5 + i) * .15; });
    for (let i = 0; i < NT; i++) { const a = i * 2.4, q = (t * .75 + i / NT * 3.7) % 1, up = i % 3 === 0, R = up ? q * .55 : .75 + q * .55, y = up ? 1.9 + 1.5 * q * (1 - q) * 2.2 - q * .6 : 1.3 - q * q * .85; tetes[i * 3] = PLZ[0] + Math.cos(a) * R; tetes[i * 3 + 1] = y; tetes[i * 3 + 2] = PLZ[1] + Math.sin(a) * R; } tG.attributes.position.needsUpdate = true;
    pijar.scale.setScalar(2.6 + Math.sin(t * 11) * .25 + Math.sin(t * 7.3) * .2);
  }

  /* ---------- label: satu kapsul per karakter, tidak saling menumpuk. Yang tidak muat jadi titik kecil. ---------- */
  const LB = new Map(), hapusLabel = e => { const l = LB.get(e); if (l) { l.el.remove(); l.dot.remove(); LB.delete(e); } if (sel === e) tutupInfo(); };
  const ambilLabel = e => { let l = LB.get(e); if (!l) { const el = document.createElement('div'), dot = document.createElement('i'); el.className = 'tv-pill'; dot.className = 'tv-dot'; el.innerHTML = '<b><i></i><span></span></b><small></small>'; labs.append(dot, el); l = { el, dot, nm: el.querySelector('span'), sb: el.querySelector('small'), dt: el.querySelector('i'), key: '', oy: 0, tampil: false }; LB.set(e, l); } return l; };
  const potong = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  let sel = null; const v3 = new THREE.Vector3(), GESER = [[0, 0], [0, -22], [0, 24], [-.46, -6], [.46, -6], [-.4, -28], [.4, -28], [0, -44], [-.46, 18], [.46, 18], [0, 46], [0, -66]];   // [geser x (kali lebar kapsul), geser y (px)]
  function gambarLabel(w, h, t) {
    const L = claude ? [...(bos ? [bos] : []), ...CL.filter(c => c.s)] : [...AG, KS, SB], sempit = w < 620, maxOpen = sempit ? 3 : 7, atas = sempit ? 132 : 92, kotak = [];
    const bicara = L.filter(e => e.say), putar = Math.floor(t / 4.5) * maxOpen % Math.max(1, bicara.length), buka = new Set(bicara.length <= maxOpen ? bicara : Array.from({ length: maxOpen }, (_, i) => bicara[(putar + i) % bicara.length])); if (sel) buka.add(sel);
    LB.forEach((l, e) => { if (!L.includes(e)) { l.el.style.display = l.dot.style.display = 'none'; l.tampil = false; } });
    const urut = L.map(e => { const l = ambilLabel(e), g = e.fig.g.position; v3.set(g.x, e.fig.b.tinggi * e.fig.g.scale.y, g.z).project(cam); const x = (v3.x * .5 + .5) * w, y = (-v3.y * .5 + .5) * h; return { e, l, x, y, ada: v3.z < 1 && x > -10 && x < w + 10 && y > atas - 20 && y < h + 10, p: (e === sel ? 100 : 0) + (claude && e.say ? 60 : 0) + (e.role === 'MANAGER' || e.jenis === 'bos' ? 40 : 0) + (buka.has(e) ? 20 : 0) + (e.w || e.jenis === 'tunggu' ? 10 : 0) + (e.jenis === 'kerja' ? 30 : 0) + (l.tampil ? 5 : 0) }; }).sort((a, b) => b.p - a.p);
    urut.forEach(({ e, l, x, y, ada }) => {
      const on = claude ? 0 : (e.mode && e.mode !== 'desk' ? false : e.w), warna = claude ? e.warna : on ? '#22b866' : e.mode === 'break' ? '#ffb020' : '#a3a096', op = buka.has(e), nama = potong(e.name, sempit ? 17 : 30), sub = op ? potong(e.role === 'MANAGER' && S && S.mgrNote && e.mode === 'desk' ? S.mgrNote : e.say || '', 34) : '', key = nama + '|' + sub + '|' + warna + '|' + (e === sel);
      if (l.key !== key) { l.key = key; l.nm.textContent = nama; l.sb.textContent = sub; l.sb.style.display = sub ? '' : 'none'; l.dt.style.background = l.dot.style.background = warna; l.el.className = 'tv-pill' + (e.role === 'MANAGER' || e.jenis === 'bos' ? ' mgr' : '') + (e === sel ? ' sel' : '') + (claude && sub ? ' ucap' : ''); l.el.style.display = ''; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      let ok = null; if (ada) for (const g of l.g ? [l.g, ...GESER] : GESER) { const x1 = clamp(x - l.w / 2 + g[0] * l.w, 6, Math.max(6, w - l.w - 6)), oy = g[1], y2 = y + oy, q = [x1 - 3, y2 - l.h - 2, x1 + l.w + 3, y2 + 2]; if (q[1] < atas || y2 > h - 40) continue; if (!kotak.some(k => q[0] < k[2] && q[2] > k[0] && q[1] < k[3] && q[3] > k[1])) { ok = [x1, oy]; kotak.push(q); l.g = g; break; } }
      if (!ok) l.g = null; l.tampil = !!ok; l.el.style.display = ok ? '' : 'none'; l.dot.style.display = ada && !ok ? '' : 'none'; l.px = x; l.py = y; if (!ok) for (const k of kotak) if (x > k[0] - 6 && x < k[2] + 6 && y > k[1] - 6 && y < k[3] + 6) y = k[1] - 7;   // titik tidak menutupi tulisan
      if (ok) { l.oy += (ok[1] - l.oy) * (anim || !claude ? .2 : 1); l.el.style.transform = `translate(${ok[0].toFixed(1)}px,${(y + l.oy - l.h).toFixed(1)}px)`; l.rect = [ok[0], y + l.oy - l.h, ok[0] + l.w, y + l.oy]; } else { l.rect = null; l.dot.style.transform = `translate(${(x - 5).toFixed(1)}px,${(y - 5).toFixed(1)}px)`; }
    });
  }

  /* ---------- kartu info + laporan manager ---------- */
  function openRep(ai) { repEl.hidden = false; repPre.textContent = 'Menyusun laporan…'; report && report(ai).then(t => { repPre.textContent = t; }).catch(e => { repPre.textContent = 'Gagal: ' + e.message; }); }
  repEl.querySelector('[data-x]').onclick = () => { repEl.hidden = true; }; repEl.querySelector('[data-ai]').onclick = () => openRep(true);
  const tutupInfo = () => { sel = null; info.hidden = true; dirty = 2; };
  $('.tv-ix').onclick = tutupInfo;
  function isiInfo(e) {
    const [nm, st, ds, bt] = [info.querySelector('b'), info.querySelector('em'), info.querySelector('p'), info.querySelector('.tv-ib')]; bt.textContent = ''; nm.textContent = e.name;
    if (claude) { st.textContent = e.status; st.style.background = e.warna; st.style.color = e.warna === KANTOR.duet.aksen ? '#fff' : ''; const url = aman(cData && cData.proyek);
      const taut = (kelas, href) => { const a = document.createElement(href ? 'a' : 'div'); a.className = kelas; if (href) { a.target = '_blank'; a.rel = 'noopener'; a.href = href; } return a; };
      if (e.jenis === 'bos') { ds.textContent = 'Menerima permintaanmu di ' + (K.id === 'duet' && cData && cData.utama ? 'channel ini' : K.chat) + ', lalu membagikannya ke ' + (K.id === 'duet' ? 'tiap channel.' : 'karyawan.'); const u = (K.id === 'duet' && cData && cData.utama && K.tautan({ peran: cData.utama })) || url; if (u) { const a = taut('btn pri', u); a.textContent = K.buka; bt.append(a); } }
      else ds.textContent = e.tugas.length > 1 ? 'Memegang ' + e.tugas.length + ' tugas' : '';
      for (const q of e.tugas) { const a = taut('tv-tugas', K.tautan(q)), j = document.createElement('strong'), k = document.createElement('span'), w = document.createElement('i'); j.textContent = q.judul; w.style.background = ST[q.state][2]; k.append(w, ST[q.state][1] + ', diperbarui ' + kapan(Date.parse(q.aktif))); a.append(j); if (q.langkah && q.state === 'working') { const l = document.createElement('em'); l.textContent = q.langkah; a.append(l); } a.append(k); bt.append(a); } }
    else { st.textContent = e.w && (!e.mode || e.mode === 'desk') ? 'Kerja' : e.mode === 'break' ? 'Istirahat' : 'Santai'; st.style.background = e.w ? '#22b866' : '#ffb020'; ds.textContent = e.say || e.task || 'Belum ada tugas.'; if (e.role === 'MANAGER') { const b = document.createElement('button'); b.className = 'pri'; b.textContent = 'Lihat laporan'; b.onclick = () => openRep(false); bt.append(b); } }
  }
  function bukaInfo(e) {
    sel = e; $('.tv-hint').classList.add('off'); isiInfo(e); info.hidden = false; info.scrollTop = 0; const p = e.fig.g.position; O.tx = p.x; O.tz = p.z; O.rad = Math.min(O.rad, W < 620 ? 46 : 40); dirty = 2;
  }
  let S = null, stT = 0;
  function pull() {
    S = getState && getState(); if (!S) return; roster(S.agents); S.agents.forEach(q => { const a = AG.find(z => z.role === q.role); if (a) { a.w = !!q.w; a.task = q.task || ''; a.live = !!q.live; } });
    const act = S.agents.filter(q => q.w).length + S.walkers.filter(q => q.w).length, brk = AG.filter(a => a.mode === 'break').length, html = [['Agen aktif', act + '/' + (AG.length + 2)], ['Istirahat', brk], ['Token', Number(S.tok || 0).toLocaleString('id-ID')], ['Biaya hari ini', 'Rp 0']].map(([k, v]) => `<div class="tv-card"><small>${k}</small><b>${v}</b></div>`).join('');
    if (cards.innerHTML !== html) cards.innerHTML = html;
  }

  /* ---------- kamera orbit: O = tujuan, C = posisi sekarang (bergerak halus) ---------- */
  const O = { th: 0, ph: .8, rad: 90, tx: 36, tz: 1 }, C = { ...O }, ptr = new Map(); let pd = 0, pm = null, tap = null, dirty = 3, W = 0, H = 0, t = 0, disentuh = false;
  const letak = o => { const sp = Math.sin(o.ph), cp = Math.cos(o.ph); cam.position.set(o.tx + Math.sin(o.th) * sp * o.rad, cp * o.rad, o.tz + Math.cos(o.th) * sp * o.rad); cam.lookAt(o.tx, 0, o.tz); cam.updateMatrixWorld(); };
  /* sudut awal: layar tegak = kamera dari arah toko (jalan desa naik ke villa), layar lebar = dari selatan. Jarak dihitung supaya semuanya pas di layar. */
  function pas(lompat) {
    const tegak = W < H, B = [[-9, -7], [-9, 8], [VX1, OZ1], [VX1, OZ2], [OFFICE_X2 + 1, OZ1], [OFFICE_X2 + 1, OZ2]], up = (tegak ? 128 : 84) / H * 2, dn = (tegak ? 46 : 34) / H * 2, o = { th: tegak ? -PI / 2 + .16 : .3, ph: tegak ? .74 : .86, rad: 100, tx: 36, tz: 1 };
    for (let i = 0; i < 26; i++) { letak(o); let x1 = 9, x2 = -9, y1 = 9, y2 = -9; B.forEach(([x, z]) => [0, 2.5].forEach(y => { v3.set(x, y, z).project(cam); x1 = Math.min(x1, v3.x); x2 = Math.max(x2, v3.x); y1 = Math.min(y1, v3.y); y2 = Math.max(y2, v3.y); }));
      const sk = Math.max((x2 - x1) / 1.93, (y2 - y1) / (2 - up - dn)); o.rad = clamp(o.rad * (1 + (sk - 1) * .8), 20, 330); const f = o.rad * Math.tan(cam.fov * PI / 360), gx = (x1 + x2) / 2 * f * cam.aspect, gy = ((y1 + y2) / 2 - (dn - up) / 2) * f / Math.cos(o.ph); o.tx += (Math.cos(o.th) * gx - Math.sin(o.th) * gy) * .7; o.tz += (-Math.sin(o.th) * gx - Math.cos(o.th) * gy) * .7; }
    Object.assign(O, o); if (lompat) Object.assign(C, o); dirty = 3;
  }
  const geserPeta = (dx, py) => { const s = O.rad * Math.tan(cam.fov * PI / 360) * 2 / H, dy = py / Math.max(.35, Math.cos(O.ph)), c = Math.cos(O.th), q = Math.sin(O.th); O.tx = clamp(O.tx + (-c * dx - q * dy) * s, -10, OFFICE_X2 + 4); O.tz = clamp(O.tz + (q * dx - c * dy) * s, OZ1 - 2, OZ2 + 2); };
  $('.tv-fit').onclick = () => { tutupInfo(); pas(false); };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pd = 0; pm = null; tap = ptr.size === 1 ? [e.clientX, e.clientY, performance.now()] : null; });
  const up = e => { ptr.delete(e.pointerId); pd = 0; pm = null; }; cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerup', e => { up(e); if (!tap || performance.now() - tap[2] > 350) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 34; LB.forEach((l, q) => { if (l.el.style.display === 'none' && l.dot.style.display === 'none') return; const di = l.rect && x > l.rect[0] - 4 && x < l.rect[2] + 4 && y > l.rect[1] - 4 && y < l.rect[3] + 4 ? 0 : Math.hypot(x - l.px, y - l.py - 12); if (di < bd) { bd = di; best = q; } }); best ? bukaInfo(best) : tutupInfo(); });
  cv.addEventListener('pointermove', e => {
    const o = ptr.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY]; if (tap && Math.hypot(n[0] - tap[0], n[1] - tap[1]) > 9) tap = null; if (!tap && !disentuh) { disentuh = true; $('.tv-hint').classList.add('off'); } dirty = 2;
    if (ptr.size === 1) { if (tap) return; if (e.pointerType === 'mouse' && (e.buttons & 6 || e.shiftKey)) { geserPeta(n[0] - o[0], n[1] - o[1]); ptr.set(e.pointerId, n); return; } O.th -= (n[0] - o[0]) * .007; O.ph = clamp(O.ph - (n[1] - o[1]) * .005, .2, 1.3); ptr.set(e.pointerId, n); return; }
    ptr.set(e.pointerId, n); const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (pd) { O.rad = clamp(O.rad * pd / d, 12, 330); geserPeta(mid[0] - pm[0], mid[1] - pm[1]); } pd = d; pm = mid;
  });
  /* komputer: roda mouse / trackpad (zoom ke arah kursor), tombol + dan −, tombol + / - di keyboard */
  const lantai = (x, y) => { letak(O); v3.set(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(cam).sub(cam.position); if (v3.y > -.02) return null; const k = -cam.position.y / v3.y; return [cam.position.x + v3.x * k, cam.position.z + v3.z * k]; };
  const zoom = (f, x, y) => { const a = x === undefined ? null : lantai(x, y); O.rad = clamp(O.rad * f, 12, 330); const b = a && lantai(x, y); if (b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 60) { O.tx = clamp(O.tx + a[0] - b[0], -10, OFFICE_X2 + 4); O.tz = clamp(O.tz + a[1] - b[1], OZ1 - 2, OZ2 + 2); } dirty = 2; };
  cv.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), q = cv.getBoundingClientRect(); zoom(Math.exp(clamp(d * (e.ctrlKey ? .01 : .0018), -.35, .35)), e.clientX - q.left, e.clientY - q.top); }, { passive: false });
  wrap.querySelectorAll('[data-z]').forEach(b => { b.onclick = () => zoom(+b.dataset.z < 0 ? .75 : 1 / .75); });
  addEventListener('keydown', e => { if (wrap.hidden || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; if (e.key === '+' || e.key === '=') zoom(.75); else if (e.key === '-') zoom(1 / .75); });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- tombol animasi + ganti mode ---------- */
  let claude = false, anim = localStorage.getItem('fvckgame.claudeAnim') !== '0';
  const sw = $('[data-anim]'); const setAnim = v => { anim = v; localStorage.setItem('fvckgame.claudeAnim', v ? '1' : '0'); sw.setAttribute('aria-checked', String(v)); dirty = 3;
    if (!v) diamkan(); };
  function diamkan() { CL.forEach(c => { if (c.path) { c.path = null; c.fig.g.position.set(c.s.x, 0, c.s.z); c.fig.g.rotation.y = c.s.ry; bawa(c.fig, c.s); } }); rapikan(); }
  /* pindah antara kantor Claude dan Duet: isi kantor lama disimpan apa adanya, kursinya dikosongkan untuk kantor baru */
  function tukar(k) { if (K === k) return; Object.assign(K, { isi: { CL, cData, cErr, bos, antre, pulang, pernah, sidik, gambarT } }); CL.forEach(c => { if (c.s) c.s.pakai = null; }); K = k; sibuk = false; gantiKe++;
    ({ CL, cData, cErr, bos, antre, pulang, pernah, sidik, gambarT } = K.isi || { CL: [], cData: null, cErr: '', bos: null, antre: [], pulang: [], pernah: false, sidik: '', gambarT: 0 }); CL.forEach(c => { if (c.s) c.s.pakai = c; }); if (!anim) diamkan(); }
  sw.onclick = () => setAnim(!anim); setAnim(anim);
  function suasana() { const T = TEMA[claude ? K.id : 'biasa']; sc.background.set(T.sky); sc.fog.color.set(T.sky); laut.color.set(T.laut); dangkal.color.set(T.dangkal); buih.color.set(T.buih); hemi.color.set(T.hs); hemi.groundColor.set(T.hg); hemi.intensity = T.hi; sun.color.set(T.sc); sun.intensity = T.si; sun.position.set(38 + T.sp[0], T.sp[1], 1 + T.sp[2]); r.shadowMap.needsUpdate = true; dirty = 3; }
  suasana();
  const api = {
    isOn: () => !wrap.hidden,
    setActive(on) { if (on === !wrap.hidden) return; wrap.hidden = !on; if (on) { stT = 0; W = 0; cT = 0; } },
    kantor: () => claude ? K.id : 'biasa',
    setKantor(k) { if (k === api.kantor()) return; tutupInfo(); const on = k !== 'biasa'; if (on) tukar(KANTOR[k]); claude = on; gBiasa.visible = !on; gClaude.visible = k === 'claude'; gDuet.visible = k === 'duet'; mejaT.visible = on; cards.hidden = on; cbar.hidden = !on; cbar.querySelector('.tv-ct b').textContent = K.judul; wrap.classList.toggle('claude', k === 'claude'); wrap.classList.toggle('duet', k === 'duet'); LAYAR.forEach(m => { m.material = layarOff; }); suasana(); cT = 0; if (on) segarkan(); if (W) pas(false); },
    frame(dt) {
      if (wrap.hidden) return; dt = Math.min(dt, .1); const w = wrap.clientWidth, h = wrap.clientHeight; if (w !== W || h !== H) { W = w; H = h; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); pas(true); }
      syncRacks(); if (claude) { if (performance.now() >= cT) { cT = performance.now() + 3e3; tarik(); } }
      const jalanin = !claude || anim; if (jalanin) t += dt;
      if (!claude) { const st = getState && getState(); if (st) { S = st; st.walkers.forEach(q => stepWalker(q.role === 'KASIR' ? KS : SB, q, dt, t)); } stT -= dt; if (stT <= 0) { stT = .6; pull(); }
        if (st) st.agents.forEach(q => { const a = AG.find(z => z.role === q.role); if (a) { a.away = !!q.away; a.vs = q.away ? { x: q.x, z: q.z, mv: q.mv, talk: q.talk, note: q.note, to: { x: q.tx, z: q.tz } } : null; } });
        AG.forEach(a => { stepAgent(a, dt, t); if (a.mode === 'break' || a.mode === 'toBreak' || a.mode === 'toDesk') { const fo = window.fvckOffice; if (fo && fo.markBreak) fo.markBreak(a.role); } }); }   // office.js tidak memanggil agen yang sedang istirahat
      else if (jalanin || dirty) stepClaude(jalanin ? dt : 0, t);
      if (jalanin) hiasan(t);
      let gerak = 0; const kk = 1 - Math.exp(-dt * 9); for (const q in O) { const d = O[q] - C[q]; gerak += Math.abs(d); C[q] += d * kk; }
      if (!jalanin && !dirty && gerak < .004) return; if (dirty) dirty--;   // animasi mati: gambar ulang hanya kalau kamera / data berubah (hemat baterai)
      letak(C); const cz = Math.cos(C.th); if (balik ? cz > .35 : cz < -.35) { balik = !balik; papan.forEach(p => { p.rotation.y = balik ? PI : 0; }); }   // dilihat dari belakang: dibalik 180 derajat supaya tidak terbaca terbalik, tetap sejajar dinding
      const sk = clamp(C.rad / 75, 1, 1.4);   // dari jauh karakter sedikit dibesarkan supaya kebaca di HP
      [gBiasa, gClaude, gDuet].forEach(g => g.children.forEach(f => f.scale.setScalar(sk)));
      gambarLabel(w, h, t); r.render(sc, cam);
    }
  };
  return api;
}

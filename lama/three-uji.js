// KHUSUS UJI: browser uji tidak punya WebGL, jadi adegan digambar dengan JavaScript biasa (tanpa bayangan bangunan). Tidak ikut ke situs.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
export * from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const SS = +(new URLSearchParams(location.search).get('ss') || 1), G = new Uint8ClampedArray(4097); for (let i = 0; i < 4097; i++) { const c = i / 4096; G[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)); }
const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; S2L[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }
const enc = v => G[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0], teks = new WeakMap();
const ambil = t => { let d = teks.get(t); if (d && d.v === t.version) return d; const im = t.image; if (!im || !im.width) return null; let c = im; if (!im.getContext) { c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); } d = { v: t.version, w: c.width, h: c.height, p: c.getContext('2d').getImageData(0, 0, c.width, c.height).data, srgb: t.colorSpace === T.SRGBColorSpace }; teks.set(t, d); return d; };
export class WebGLRenderer {
  constructor({ canvas }) { this.domElement = this.cv = canvas; this.shadowMap = {}; this.pr = 1; this.capabilities = { getMaxAnisotropy: () => 1 }; this.info = { render: {}, memory: {} }; this.last = 0; this.w = this.h = 1; }
  setPixelRatio() {} getPixelRatio() { return 1; } clear() {} clearDepth() {} dispose() {} setClearColor() {} setRenderTarget() {} compile() {}
  setSize(w, h, st) { this.w = Math.max(1, Math.round(w * SS)); this.h = Math.max(1, Math.round(h * SS)); this.cv.width = this.w; this.cv.height = this.h; if (st !== false) { this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; } this.im = null; }
  render(sc, cam) {
    if (!this.cv.closest('#tv')) return; const now = performance.now(); clearTimeout(this.tm); if (now - this.last < this.jeda) { this.tm = setTimeout(() => this.render(sc, cam), 1300); return; }
    sc.updateMatrixWorld(); cam.updateMatrixWorld(); const W = this.w, H = this.h; if (!this.im) { this.im = this.cv.getContext('2d').createImageData(W, H); this.z = new Float32Array(W * H); }
    const px = this.im.data, zb = this.z, bg = sc.background, fog = sc.fog, br = bg ? enc(bg.r) : 0, bgn = bg ? enc(bg.g) : 0, bb = bg ? enc(bg.b) : 0; for (let i = 0; i < px.length; i += 4) { px[i] = br; px[i + 1] = bgn; px[i + 2] = bb; px[i + 3] = 255; } zb.fill(0);
    let hemi, sun; const L = []; const kum = o => { if (!o.visible) return; if (o.isHemisphereLight) hemi = o; else if (o.isDirectionalLight) sun = o; else if ((o.isMesh || o.isSprite) && o.material && o.material.visible !== false) L.push(o); o.children.forEach(kum); }; kum(sc);
    const sd = new T.Vector3(), tp = new T.Vector3(); if (sun) { sd.setFromMatrixPosition(sun.matrixWorld).sub(tp.setFromMatrixPosition(sun.target.matrixWorld)).normalize(); }
    const V = cam.matrixWorldInverse, P = cam.projectionMatrix, mv = new T.Matrix4(), jarak = o => tp.setFromMatrixPosition(o.matrixWorld).applyMatrix4(V).z;
    const buram = L.filter(o => !o.material.transparent), tembus = L.filter(o => o.material.transparent).map(o => [jarak(o), o]).sort((a, b) => a[1].renderOrder - b[1].renderOrder || a[0] - b[0]).map(z => z[1]);
    const near = cam.near, p0 = P.elements[0], p5 = P.elements[5], p8 = P.elements[8], p9 = P.elements[9];
    for (const o of [...buram, ...tembus]) {
      const m = o.material, g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = m.vertexColors && g.attributes.color, uv = g.attributes.uv, idx = g.index, n = pos.count, tx = m.map && ambil(m.map), lit = m.isMeshLambertMaterial || m.isMeshStandardMaterial, me = o.matrixWorld.elements;
      if (m.map && m.map.matrixAutoUpdate) m.map.updateMatrix(); const um = tx && m.map.matrix.elements;
      if (g.boundingSphere === null) g.computeBoundingSphere();
      mv.multiplyMatrices(V, o.matrixWorld); const e = mv.elements, A = new Float32Array(n * 8), sp = o.isSprite, sx = sp ? Math.hypot(me[0], me[1], me[2]) : 0, sy = sp ? Math.hypot(me[4], me[5], me[6]) : 0;
      const nl = lit && Math.hypot(me[0], me[1], me[2]) || 1, bl = m.blending === T.AdditiveBlending;
      for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = i * 8; if (sp) { A[k] = e[12] + (x) * sx; A[k + 1] = e[13] + y * sy; A[k + 2] = e[14]; } else { A[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; A[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; A[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
        let r = m.color.r, gg = m.color.g, b = m.color.b; if (col) { r *= col.getX(i); gg *= col.getY(i); b *= col.getZ(i); }
        if (lit && nor) { const a = nor.getX(i), c = nor.getY(i), d = nor.getZ(i), nx = (me[0] * a + me[4] * c + me[8] * d) / nl, ny = (me[1] * a + me[5] * c + me[9] * d) / nl, nz = (me[2] * a + me[6] * c + me[10] * d) / nl; const w = .5 * ny + .5, dl = sun ? Math.max(0, nx * sd.x + ny * sd.y + nz * sd.z) * sun.intensity : 0, hi = hemi ? hemi.intensity : 0, q = 1 / Math.PI, s = sun ? sun.color : { r: 0, g: 0, b: 0 }, hs = hemi.color, hg = hemi.groundColor;
          r *= q * ((hg.r + (hs.r - hg.r) * w) * hi + s.r * dl); gg *= q * ((hg.g + (hs.g - hg.g) * w) * hi + s.g * dl); b *= q * ((hg.b + (hs.b - hg.b) * w) * hi + s.b * dl); }
        A[k + 3] = r; A[k + 4] = gg; A[k + 5] = b; if (tx && uv) { const u = uv.getX(i), v = uv.getY(i); A[k + 6] = um[0] * u + um[3] * v + um[6]; A[k + 7] = um[1] * u + um[4] * v + um[7]; } }
      const op = m.transparent ? m.opacity : 1, dw = m.depthWrite, sisi = m.side, ff = fog && m.fog !== false, ulang = tx && m.map.wrapS === T.RepeatWrapping, nt = idx ? idx.count : n;
      const segi = (a, b, c) => {   // a,b,c = [vx,vy,vz,r,g,b,u,v] di depan kamera
        const f = q => { const iw = 1 / -q[2]; return [((q[0] * p0 * iw) * .5 + .5) * W, (.5 - (q[1] * p5 * iw) * .5) * H, iw]; };
        const pa = f(a), pb = f(b), pc = f(c), ar = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]); if (!ar || (sisi === T.FrontSide && !sp && ar > 0) || (sisi === T.BackSide && ar < 0)) return;
        const x0 = Math.max(0, Math.ceil(Math.min(pa[0], pb[0], pc[0]) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(pa[0], pb[0], pc[0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(pa[1], pb[1], pc[1]) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(pa[1], pb[1], pc[1]) - .5)); if (x0 > x1 || y0 > y1) return; const ia = 1 / ar;
        const dbx = (pc[1] - pa[1]) * ia, dcx = -(pb[1] - pa[1]) * ia;
        for (let y = y0; y <= y1; y++) { const Y = y + .5 - pa[1]; for (let x = x0; x <= x1; x++) { const X = x + .5 - pa[0], wb = X * dbx - Y * (pc[0] - pa[0]) * ia, wc = X * dcx + Y * (pb[0] - pa[0]) * ia, wa = 1 - wb - wc; if (wa < -1e-7 || wb < -1e-7 || wc < -1e-7) continue;
          const iw = wa * pa[2] + wb * pb[2] + wc * pc[2], i = y * W + x; if (iw < zb[i] * (1 - 1e-7)) continue; const d = 1 / iw, ka = wa * pa[2] * d, kb = wb * pb[2] * d, kc = wc * pc[2] * d;
          let r = ka * a[3] + kb * b[3] + kc * c[3], gg = ka * a[4] + kb * b[4] + kc * c[4], bb2 = ka * a[5] + kb * b[5] + kc * c[5], al = op;
          if (tx) { let u = ka * a[6] + kb * b[6] + kc * c[6], v = ka * a[7] + kb * b[7] + kc * c[7]; if (ulang) { u -= Math.floor(u); v -= Math.floor(v); } let tX = (u * tx.w) | 0, tY = ((1 - v) * tx.h) | 0; tX = tX < 0 ? 0 : tX >= tx.w ? tx.w - 1 : tX; tY = tY < 0 ? 0 : tY >= tx.h ? tx.h - 1 : tY; const t = (tY * tx.w + tX) * 4, D = tx.p; if (tx.srgb) { r *= S2L[D[t]]; gg *= S2L[D[t + 1]]; bb2 *= S2L[D[t + 2]]; } else { r *= D[t] / 255; gg *= D[t + 1] / 255; bb2 *= D[t + 2] / 255; } al *= D[t + 3] / 255; }
          if (m.transparent && al < .004) continue; if (ff) { let F = (d - fog.near) / (fog.far - fog.near); F = F < 0 ? 0 : F > 1 ? 1 : F * F * (3 - 2 * F); r += (fog.color.r - r) * F; gg += (fog.color.g - gg) * F; bb2 += (fog.color.b - bb2) * F; }
          const j = i * 4, R = enc(r), Gg = enc(gg), B = enc(bb2); if (bl) { px[j] += R * al; px[j + 1] += Gg * al; px[j + 2] += B * al; } else if (m.transparent) { px[j] += (R - px[j]) * al; px[j + 1] += (Gg - px[j + 1]) * al; px[j + 2] += (B - px[j + 2]) * al; } else { px[j] = R; px[j + 1] = Gg; px[j + 2] = B; }
          if (dw) zb[i] = iw; } } };
      const amb = i => A.subarray(i * 8, i * 8 + 8), pot = (a, b) => { const t = (-near - a[2]) / (b[2] - a[2]), q = new Float32Array(8); for (let i = 0; i < 8; i++) q[i] = a[i] + (b[i] - a[i]) * t; q[2] = -near; return q; };
      for (let i = 0; i + 2 < nt; i += 3) { const a = amb(idx ? idx.getX(i) : i), b = amb(idx ? idx.getX(i + 1) : i + 1), c = amb(idx ? idx.getX(i + 2) : i + 2), A1 = a[2] <= -near, B1 = b[2] <= -near, C1 = c[2] <= -near; if (A1 && B1 && C1) segi(a, b, c); else if (A1 || B1 || C1) { const q = [a, b, c], out = []; for (let j = 0; j < 3; j++) { const u = q[j], v = q[(j + 1) % 3], U = u[2] <= -near, Vv = v[2] <= -near; if (U) out.push(u); if (U !== Vv) out.push(pot(u, v)); } for (let j = 1; j + 1 < out.length; j++) segi(out[0], out[j], out[j + 1]); } }
    }
    this.cv.getContext('2d').putImageData(this.im, 0, 0); this.last = performance.now(); this.jeda = Math.min(1200, (this.last - now) * 1.5); window.__ms = this.last - now;
  }
}

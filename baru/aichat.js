// KHUSUS UJI: login dan data tiruan.
export const A = { user: { email: 'contoh', getIdToken: async () => 'x' }, ok: true, info: {} }, WORKER_OK = true;
export const getToken = async () => 'x', adminLogout = () => {}, mountGate = f => f && f();
const T0 = Date.now(), lalu = m => new Date(T0 - m * 6e4).toISOString(), q = (id, peran, state, m, judul, langkah) => ({ id, peran, state, aktif: lalu(m), judul, langkah: langkah || null });
const isi = { claude: { mode: 'mulai', t: [q('a', 'PROGRAMMER', 'working', 3, 'Contoh tugas satu', 'Menulis kode'), q('b', 'DESAINER', 'review_ready', 20, 'Contoh tugas dua'), q('c', 'RISET', 'done', 30, 'Contoh tugas tiga')] },
  duet: { mode: 'mulai', t: [q('1', 'PENGEMBANG', 'working', 2, 'Contoh: rapikan halaman', 'Menguji di HP'), q('2', 'KONTEN', 'working', 4, 'Contoh: tulis caption'), q('3', 'KEUANGAN', 'review_ready', 15, 'Contoh: rekap mingguan'), q('4', 'RISET', 'blocked', 25, 'Contoh: butuh jawaban'), q('5', 'JADWAL', 'done', 30, 'Contoh: susun kalender'), q('6', 'PELANGGAN', 'done', 40, 'Contoh: balas pertanyaan'), q('7', 'PENGEMBANG', 'done', 50, 'Contoh: perbaiki tombol'), q('8', 'GUDANG', 'failed', 60, 'Contoh: cek stok')] } };
const kanal = ['PENGEMBANG', 'KONTEN', 'KEUANGAN', 'RISET', 'JADWAL', 'PELANGGAN', 'GUDANG'].map((nama, i) => ({ nama, tautan: 'https://claude.ai/messages', catatan: 'nyala' }));
let mulai = 0;
export async function api(path, body) {
  await new Promise(r => setTimeout(r, 150)); const k = path.startsWith('/duet') ? 'duet' : path.startsWith('/claude') ? 'claude' : ''; if (!k) throw new Error('uji'); const D = isi[k];
  if (body) { D.mode = body.mode; return { mode: D.mode, ...(k === 'duet' ? { kanal } : { catatan: 'nyala' }) }; }
  if (k === 'duet') { mulai = mulai || Date.now(); if (Date.now() - mulai > 45e3 && !D.t.some(z => z.id === '9')) { D.t.unshift({ ...q('9', 'JADWAL', 'working', 0, 'Contoh: tugas baru masuk', 'Baru mulai'), aktif: new Date().toISOString() }); } }
  return { proyek: 'https://claude.ai/messages', mode: D.mode, ...(k === 'duet' ? { kanal } : { catatan: 'nyala' }), threads: D.t.map(z => ({ ...z })), diperbarui: D.t[0].aktif };
}
const lapor = m => { let e = document.getElementById('galat'); if (!e) { e = document.createElement('pre'); e.id = 'galat'; e.style.cssText = 'position:fixed;z-index:99999;bottom:0;left:0;right:0;margin:0;background:#a00;color:#fff;font-size:11px;white-space:pre-wrap;padding:6px'; document.body.append(e); } e.textContent += m + '\n'; };
addEventListener('error', e => lapor('ERROR ' + (e.message || (e.target && (e.target.src || e.target.href))))); addEventListener('unhandledrejection', e => lapor('REJECT ' + (e.reason && e.reason.message))); const ce = console.error; console.error = (...a) => { lapor(a.map(x => x && x.stack || x).join(' ').slice(0, 400)); ce(...a); };

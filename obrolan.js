/* Riwayat chat bersama (rute /obrolan, khusus admin). Tanya AI di admin dan Chat di HP kantor sama-sama lewat /chat, dan Worker yang mencatat ke D1 (tabel obrolan),
   jadi keduanya melihat percakapan yang sama. Kolom kerja = peran yang sedang mengerjakan perintah; kantor membacanya supaya karyawannya ikut bekerja. */
const TABEL = ["CREATE TABLE IF NOT EXISTS obrolan (id TEXT PRIMARY KEY, judul TEXT NOT NULL, pesan TEXT NOT NULL, diubah INTEGER NOT NULL, kerja TEXT NOT NULL DEFAULT '[]', hapus INTEGER NOT NULL DEFAULT 0)", 'CREATE INDEX IF NOT EXISTS obrolan_diubah ON obrolan (diubah)'];
const BASI = 3e5;      // perintah yang tidak selesai dalam 5 menit dianggap berhenti
const MAKS = 60;       // pesan per percakapan
const TAMBAH = `json_insert(CASE WHEN json_array_length(pesan) >= ${MAKS} THEN json_remove(pesan, '$[0]') ELSE pesan END, '$[#]', json(?2))`;   // satu perintah SQL, jadi dua pesan bersamaan tidak saling menimpa

export const idSah = id => /^[\w-]{4,40}$/.test(String(id));
const siap = async (DB, f) => { try { return await f(); } catch (x) { if (!/no such table/i.test(String(x && x.message))) throw x; for (const q of TABEL) await DB.prepare(q).run(); return f(); } };
const peran = l => (Array.isArray(l) ? l : []).map(r => String(r).slice(0, 30)).slice(0, 4);
const rapi = m => ({ role: m.role === 'user' ? 'user' : 'model', text: String(m.text ?? '').slice(0, 8000), ts: Number(m.ts) || 0, ...(m.agen ? { agen: peran(m.agen) } : {}), ...(m.langkah ? { langkah: m.langkah } : {}), ...(m.cek ? { cek: m.cek } : {}) });

export const mulai = (DB, { id, agen }, text, t = Date.now()) => siap(DB, () => DB.prepare(`INSERT INTO obrolan (id, judul, pesan, diubah, kerja) VALUES (?1, ?3, json_array(json(?2)), ?4, ?5)
  ON CONFLICT (id) DO UPDATE SET pesan = ${TAMBAH}, diubah = ?4, kerja = ?5, hapus = 0`).bind(id, JSON.stringify(rapi({ role: 'user', text, ts: t })), String(text).slice(0, 40), t, JSON.stringify(peran(agen))).run());

export async function selesai(DB, { id, agen }, r, t = Date.now()) {
  const p = rapi({ text: r.error ? 'AI gagal menjawab: ' + r.error : r.reply || 'Tidak ada jawaban.', ts: t, agen, langkah: [...new Set((r.log || []).filter(x => /^\w+:\w+$/.test(x)).map(x => x.split(':')[1]))], cek: r.cek && { maker: r.cek.maker, checker: r.cek.checker, verdict: r.cek.verdict } });
  await siap(DB, () => DB.prepare(`UPDATE obrolan SET pesan = ${TAMBAH}, diubah = ?3, kerja = '[]' WHERE id = ?1`).bind(id, JSON.stringify(p), t).run());
  return p;
}

const KERJA = "CASE WHEN diubah > ?1 THEN kerja ELSE '[]' END AS kerja";
const buka = r => ({ ...r, kerja: JSON.parse(r.kerja) });
/* baru = hanya yang berubah 5 menit terakhir, dibaca kantor tiap beberapa detik. */
export const daftar = async (DB, baru, t = Date.now()) => ({ items: (await siap(DB, () => DB.prepare(`SELECT id, judul, diubah, json_array_length(pesan) AS n, substr(json_extract(pesan, '$[#-1].text'), 1, 60) AS tugas, ${KERJA} FROM obrolan WHERE hapus = 0 AND diubah > ?2 ORDER BY diubah DESC LIMIT 40`).bind(t - BASI, baru ? t - BASI : 0).all())).results.map(buka) });
export async function satu(DB, id, t = Date.now()) {
  const r = await siap(DB, () => DB.prepare(`SELECT id, judul, diubah, pesan, ${KERJA} FROM obrolan WHERE id = ?2 AND hapus = 0`).bind(t - BASI, id).first());
  return r && { ...buka(r), pesan: JSON.parse(r.pesan) };
}
/* Baris yang dihapus tetap ada sebagai penanda kosong, supaya riwayat lama dari perangkat lain tidak memunculkannya lagi. */
export const hapus = (DB, id) => siap(DB, () => DB.prepare("UPDATE obrolan SET hapus = 1, judul = '', pesan = '[]', kerja = '[]' WHERE id = ?1").bind(id).run());
/* Riwayat lama dari browser atau Firestore. Percakapan yang sudah ada di server tidak ditimpa. */
export async function impor(DB, l, t = Date.now()) {
  for (const c of (Array.isArray(l) ? l : []).slice(0, 40).filter(c => c && idSah(c.id) && Array.isArray(c.pesan) && c.pesan.length))
    await siap(DB, () => DB.prepare('INSERT INTO obrolan (id, judul, pesan, diubah) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO NOTHING').bind(c.id, String(c.judul || 'Chat').slice(0, 40), JSON.stringify(c.pesan.slice(-MAKS).map(({ role, text, ts, agen }) => rapi({ role, text, ts, agen }))), Math.min(Number(c.diubah) || 1, t)).run());
}

// Tes riwayat chat bersama lewat rute Worker, tanpa jaringan: Google, Gemini, dan D1 ditiru. Semua isi fiktif.
// Jalankan: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mulai, daftar, satu } from './obrolan.js';
import worker from './worker.js';

const d1 = () => { const db = new DatabaseSync(':memory:'); return { db, prepare: q => { let a = []; const s = { bind: (...x) => { a = x; return s; }, run: async () => { db.prepare(q).run(...a); }, all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) || null }; return s; } }; };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
let gemini;
globalThis.fetch = async (u, o = {}) => { u = String(u);
  if (u.includes('accounts:lookup')) return J({ users: [{ emailVerified: true, email: JSON.parse(o.body).idToken === 'admin' ? 'a@tes' : 'x@tes' }] });
  if (u.includes('generativelanguage')) return gemini();
  return J({}, 404); };
const env = () => ({ ADMIN_EMAILS: 'a@tes', ALLOWED_ORIGINS: 'https://admin.tes', FIREBASE_PROJECT_ID: 'p', GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm', MAKER_ORDER: 'gemini', CROSSCHECK: 'off', CLAUDE_DB: d1() });
const minta = (e, path, body, tok = 'admin') => worker.fetch(new Request('https://w.tes' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + tok }, body: body && JSON.stringify(body) }), e, { waitUntil() {} });
const kirim = (e, id, text) => minta(e, '/chat', { obrolan: { id, agen: ['KEUANGAN', 'ORCHESTRATOR'] }, messages: [{ role: 'user', text }] });
const jawab = t => J({ candidates: [{ content: { parts: [{ text: t }] } }] });

test('perintah dari admin: kantor melihat agen bekerja, lalu riwayatnya lengkap', async () => {
  const e = env(); let lepas; gemini = () => new Promise(r => { lepas = () => r(jawab('Kas aman.')); });
  const p = kirim(e, 'cadmin1', 'Laporan kas bulan ini'); while (!lepas) await new Promise(r => setTimeout(r, 5));
  let [c] = (await (await minta(e, '/obrolan?baru=1')).json()).items;
  assert.deepEqual([c.id, c.judul, c.tugas, c.n, c.kerja], ['cadmin1', 'Laporan kas bulan ini', 'Laporan kas bulan ini', 1, ['KEUANGAN', 'ORCHESTRATOR']]);
  lepas(); const j = await (await p).json(); assert.equal(j.pesan.text, 'Kas aman.');
  const s = await (await minta(e, '/obrolan?id=cadmin1')).json();
  assert.deepEqual(s.kerja, []); assert.deepEqual(s.pesan.map(m => [m.role, m.text]), [['user', 'Laporan kas bulan ini'], ['model', 'Kas aman.']]);
  assert.deepEqual(s.pesan[1], j.pesan); assert.deepEqual(s.pesan[1].agen, ['KEUANGAN', 'ORCHESTRATOR']);
  gemini = async () => jawab('Lanjut.'); await kirim(e, 'cadmin1', 'terus?');
  [c] = (await (await minta(e, '/obrolan')).json()).items; assert.equal(c.n, 4); assert.equal(c.judul, 'Laporan kas bulan ini');
});
test('AI gagal: tercatat sebagai jawaban dan agen berhenti bekerja', async () => {
  const e = env(); gemini = async () => J({}, 500);
  assert.equal((await kirim(e, 'cgagal1', 'halo gagal')).status, 502);
  const s = await (await minta(e, '/obrolan?id=cgagal1')).json(); assert.deepEqual(s.kerja, []); assert.match(s.pesan[1].text, /^AI gagal menjawab/);
});
test('D1 rusak tidak menggagalkan jawaban', async () => {
  const e = { ...env(), CLAUDE_DB: { prepare() { throw new Error('rusak'); } } }; gemini = async () => jawab('Tetap jawab.');
  const r = await kirim(e, 'crusak1', 'halo rusak'); assert.equal(r.status, 200); assert.equal((await r.json()).reply, 'Tetap jawab.');
});
test('impor tidak menimpa, yang dihapus tidak muncul lagi', async () => {
  const e = env(), c = { id: 'clama1', judul: 'Lama', diubah: 5, pesan: [{ role: 'user', text: 'a', ts: 1, extra: '<img>' }] };
  await minta(e, '/obrolan', { impor: [c, { id: '../x', pesan: [{}] }, null] }); await minta(e, '/obrolan', { impor: [{ ...c, judul: 'Timpa' }] });
  let l = (await (await minta(e, '/obrolan')).json()).items; assert.deepEqual(l.map(x => [x.id, x.judul]), [['clama1', 'Lama']]);
  assert.deepEqual((await (await minta(e, '/obrolan?id=clama1')).json()).pesan, [{ role: 'user', text: 'a', ts: 1 }]);
  await minta(e, '/obrolan', { hapus: 'clama1' }); await minta(e, '/obrolan', { impor: [c] });
  l = (await (await minta(e, '/obrolan')).json()).items; assert.equal(l.length, 0); assert.equal((await minta(e, '/obrolan?id=clama1')).status, 404);
});
test('paling banyak 60 pesan, dan perintah yang macet dianggap berhenti setelah 5 menit', async () => {
  const D = d1(), o = { id: 'cmacet1', agen: ['QA'] }; for (let i = 1; i <= 65; i++) await mulai(D, o, 'p' + i, i);
  const s = await satu(D, 'cmacet1', 100); assert.equal(s.pesan.length, 60); assert.equal(s.pesan[59].text, 'p65'); assert.deepEqual(s.kerja, ['QA']);
  assert.deepEqual((await daftar(D, false, 65 + 3e5)).items[0].kerja, []);
});
test('bukan admin ditolak', async () => { assert.equal((await minta(env(), '/obrolan', null, 'lain')).status, 403); });

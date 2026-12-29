// Tes halaman pemakaian kuota tanpa jaringan: Google, Cloudflare, dan D1 ditiru. Semua angka di sini fiktif.
// Jalankan: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { catat, pemakaian, kepalaGroq, awalHariPasifik, hariDi, lupakan } from './pemakaian.js';
import worker from './worker.js';

const d1 = () => { const db = new DatabaseSync(':memory:'); return { db, prepare: q => { let a = []; const s = { bind: (...x) => { a = x; return s; }, run: async () => { db.prepare(q).run(...(q.includes('?1') ? a : [])); }, all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) || null }; return s; } }; };
const T = Date.parse('2026-12-29T16:30:00Z');
const alat = { saToken: async () => 'tok', anggaran: async () => ({ terpakai: 12, batas: 120 }), punya: { gemini: true } };
const cfIsi = { worker: [{ sum: { requests: 200 }, dimensions: { scriptName: 'a' } }, { sum: { requests: 600 }, dimensions: { scriptName: 'b' } }], halaman: [{ sum: { requests: 5 } }], ai: [{ count: 3, sum: { totalNeurons: 300.5 }, dimensions: { modelId: 'm' } }], d1: [{ sum: { rowsRead: 10, rowsWritten: 2 } }], kv: [{ sum: { requests: 88 }, dimensions: { actionType: 'read' } }, { sum: { requests: 53 }, dimensions: { actionType: 'write' } }], doMinta: [{ sum: { requests: 7 } }], doJalan: [{ sum: { duration: 1.5, rowsRead: 9, rowsWritten: 1 } }], rakit: [{ sum: { buildMinutes: 11.7 } }] };
let minta, jawab;
globalThis.fetch = async (u, o = {}) => { minta.push([String(u), o]); return jawab(String(u), o); };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
test.beforeEach(() => { minta = []; lupakan(); jawab = () => J({}, 500); });

test('catat: tabel dibuat sendiri, jumlah dan gagal bertambah, info terakhir disimpan', async () => {
  const D = d1();
  await catat(D, 'groq', true, { sisa: 5 }, T); await catat(D, 'groq', false, null, T);
  assert.deepEqual({ ...D.db.prepare('SELECT n, gagal, info FROM pemakaian').get() }, { n: 2, gagal: 1, info: '{"sisa":5}' });
});
test('catat: D1 rusak atau tidak ada tidak pernah melempar galat', async () => {
  await catat(undefined, 'gemini', true);
  await catat({ prepare: () => { throw new Error('rusak'); } }, 'gemini', true);
});
test('hari dihitung menurut zona reset masing-masing', async () => {
  const D = d1(), t = Date.parse('2026-12-29T03:00:00Z');                // 10.00 WIB: di Pasifik masih tanggal 28
  await catat(D, 'gemini', true, null, t); await catat(D, 'cfai', true, null, t);
  assert.deepEqual(D.db.prepare('SELECT layanan, hari FROM pemakaian ORDER BY layanan').all().map(r => [r.layanan, r.hari]), [['cfai', '2026-12-29'], ['gemini', '2026-12-28']]);
  const v = await pemakaian({ CLAUDE_DB: D }, alat, T);                   // 23.30 WIB = 08.30 Pasifik tanggal 29: jatah Gemini sudah penuh lagi
  assert.equal(v.ai.isi.gemini.n, 0); assert.equal(v.ai.isi.cfai.n, 1);
});
test('tengah malam Pasifik: musim dingin 08.00 UTC, musim panas 07.00 UTC', () => {
  assert.equal(new Date(awalHariPasifik(T)).toISOString(), '2026-12-29T08:00:00.000Z');
  assert.equal(new Date(awalHariPasifik(Date.parse('2027-07-01T05:00:00Z'))).toISOString(), '2027-06-30T07:00:00.000Z');
  assert.equal(hariDi('America/Los_Angeles', T), '2026-12-29');
});
test('kepala Groq', () => {
  assert.deepEqual(kepalaGroq(new Headers({ 'x-ratelimit-limit-requests': '1000', 'x-ratelimit-remaining-requests': '990', 'x-ratelimit-reset-requests': '2m59s' }), 1), { batas: 1000, sisa: 990, pulih: '2m59s', waktu: 1 });
  assert.equal(kepalaGroq(new Headers()), null);
});
test('tanpa rahasia apa pun: status belum, tidak ada permintaan keluar', async () => {
  const v = await pemakaian({}, alat, T);
  assert.equal(v.cloudflare.status, 'belum'); assert.equal(v.coba.status, 'belum'); assert.deepEqual(v.firestore, {}); assert.equal(v.emailSa, null); assert.equal(v.anggaran.terpakai, 12); assert.equal(minta.length, 0);
});
test('Cloudflare: angka dijumlah per akun, satu akun ditolak tidak merusak yang lain, disimpan 5 menit', async () => {
  const a = 'a'.repeat(32), b = 'b'.repeat(32), e = { CF_ANALYTICS_TOKEN: 'rahasia', CF_AKUN: `toko:${a},wfactory:${b}` };
  jawab = (u, o) => JSON.parse(o.body).variables.a === a ? J({ data: { viewer: { accounts: [cfIsi] } }, errors: null }) : J({ data: null, errors: [{ message: 'not authorized for that account' }] });
  const v = await pemakaian(e, alat, T), t = v.cloudflare.akun.toko;
  assert.equal(t.permintaan, 805); assert.equal(t.neuron, 300.5); assert.equal(t.kvTulis, 53); assert.equal(t.perWorker[0][0], 'b'); assert.equal(v.cloudflare.akun.wfactory.status, 'ditolak');
  assert.deepEqual(JSON.parse(minta[0][1].body).variables, { a, h: '2026-12-29', t: '2026-12-29T00:00:00Z', b: '2026-12-01' });
  assert.ok(!JSON.stringify(v).includes('rahasia'));
  await pemakaian(e, alat, T + 6e4); assert.equal(minta.length, 2);
});
test('Firestore: dijumlah dari Cloud Monitoring, 403 menjadi ditolak', async () => {
  const e = { FIREBASE_SA: '{"project_id":"p","private_key":"RAHASIA"}' };
  jawab = u => J({ timeSeries: [{ points: [{ value: { int64Value: u.includes('read_count') ? '120' : '4' } }] }] });
  let v = await pemakaian(e, alat, T); assert.deepEqual(v.firestore.toko, { status: 'ok', projek: 'p', baca: 120, tulis: 4, hapus: 4 });
  assert.match(decodeURIComponent(minta[0][0]), /interval.startTime=2026-12-29T08:00:00.000Z/);
  assert.deepEqual(Object.keys(v.firestore), ['toko']);
  lupakan(); jawab = () => J({}, 403); v = await pemakaian(e, alat, T); assert.equal(v.firestore.toko.status, 'ditolak'); assert.ok(!JSON.stringify(v).includes('RAHASIA'));
});
test('Firestore: ditolak karena tagihan dibedakan dari ditolak karena izin, kodenya ikut', async () => {
  const e = { FIREBASE_SA: JSON.stringify({ project_id: 'a', client_email: 'sa@tes', private_key: 'RAHASIA' }), FB_PROYEK: 'toko:a,jurnal:b,kota:c' };
  lupakan(); jawab = u => u.includes('/projects/a/') ? J({ error: { message: 'This API method requires billing to be enabled.', details: [{ reason: 'BILLING_DISABLED' }] } }, 403) : u.includes('/projects/b/') ? J({ error: { message: 'Permission denied' } }, 403) : J({}, 500);
  const v = await pemakaian(e, alat, T); assert.deepEqual(['toko', 'jurnal', 'kota'].map(k => [v.firestore[k].status, v.firestore[k].kode]), [['tagihan', 403], ['ditolak', 403], ['gagal', 500]]); assert.equal(v.firestore.jurnal.alasan, 'Permission denied');
});
test('Firestore: satu akun layanan membaca semua proyek, yang ditolak atau mati tidak merusak yang lain', async () => {
  const e = { FIREBASE_SA: '{"project_id":"a","client_email":"sa@tes","private_key":"RAHASIA"}', FB_PROYEK: 'toko:a,jurnal:b,kota:c' };
  jawab = u => u.includes('/projects/a/') ? J({ timeSeries: [{ points: [{ value: { int64Value: '7' } }] }] }) : u.includes('/projects/b/') ? J({ error: {} }, 403) : J({ error: { details: [{ reason: 'SERVICE_DISABLED' }] } }, 403);
  const v = await pemakaian(e, alat, T);
  assert.equal(v.firestore.toko.baca, 7); assert.equal(v.firestore.jurnal.status, 'ditolak'); assert.equal(v.firestore.kota.status, 'mati'); assert.equal(v.emailSa, 'sa@tes'); assert.ok(!JSON.stringify(v).includes('RAHASIA'));
  lupakan(); assert.deepEqual((await pemakaian(e, { ...alat, saToken: async () => { throw new Error('x'); } }, T)).firestore, {});
});
test('Cloudflare: akun kota memakai tokennya sendiri dan bisa jalan sendirian', async () => {
  const c = 'c'.repeat(32); jawab = () => J({ data: { viewer: { accounts: [cfIsi] } }, errors: null });
  const v = await pemakaian({ CF_AKUN: 'toko:' + 'a'.repeat(32), CF_AKUN_KOTA: c, CF_ANALYTICS_TOKEN_KOTA: 'tk' }, alat, T);
  assert.deepEqual(Object.keys(v.cloudflare.akun), ['kota']); assert.equal(minta[0][1].headers.Authorization, 'Bearer tk');
});
test('rute /pemakaian: bukan admin 403, admin 200 dengan CORS admin', async () => {
  const e = { ALLOWED_ORIGINS: 'https://admin.tes', ADMIN_EMAILS: 'a@tes', FIREBASE_API_KEY: 'k' };
  const buka = tok => worker.fetch(new Request('https://w.tes/pemakaian', { headers: { Origin: 'https://admin.tes', Authorization: 'Bearer ' + tok } }), e, { waitUntil() {} });
  jawab = (u, o) => J({ users: [{ emailVerified: true, email: JSON.parse(o.body).idToken === 'admin' ? 'a@tes' : 'b@tes' }] });
  assert.equal((await buka('lain')).status, 403);
  const r = await buka('admin'); assert.equal(r.status, 200); assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://admin.tes'); assert.equal((await r.json()).cloudflare.status, 'belum');
});
test('chat: panggilan Groq tercatat bersama sisa jatahnya', async () => {
  const D = d1(), e = { ALLOWED_ORIGINS: '', ADMIN_EMAILS: 'a@tes', FIREBASE_API_KEY: 'k', GROQ_API_KEY: 'g', GROQ_MODEL: 'm', MAKER_ORDER: 'groq', CROSSCHECK: 'off', CLAUDE_DB: D, FIREBASE_PROJECT_ID: 'p' };
  jawab = u => u.includes('groq.com') ? new Response(JSON.stringify({ choices: [{ message: { content: 'halo' } }] }), { headers: { 'x-ratelimit-limit-requests': '1000', 'x-ratelimit-remaining-requests': '998', 'x-ratelimit-reset-requests': '1m' } }) : J({ users: [{ emailVerified: true, email: 'a@tes' }] });
  const r = await worker.fetch(new Request('https://w.tes/chat', { method: 'POST', headers: { Authorization: 'Bearer admin' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'halo' }] }) }), e, { waitUntil() {} });
  assert.equal(r.status, 200, await r.clone().text());
  const b = D.db.prepare('SELECT * FROM pemakaian').get(); assert.equal(b.layanan, 'groq'); assert.ok(b.n >= 1); assert.equal(JSON.parse(b.info).sisa, 998);
});

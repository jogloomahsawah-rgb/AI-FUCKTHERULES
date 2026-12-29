/* Pemakaian kuota untuk halaman "Pemakaian Kuota" di admin (rute /pemakaian, khusus admin, hanya membaca).
   Dua hal di sini:
   1. catat(): menghitung panggilan tiap penyedia AI ke D1 (tabel pemakaian), supaya ada angka untuk penyedia yang tidak punya API pemakaian.
   2. pemakaian(): mengumpulkan angka Cloudflare (GraphQL Analytics), Firestore (Cloud Monitoring), "Coba di badanmu" (D1), dan hitungan di atas.
   Bagian yang rahasianya belum dipasang dibalas {status:'belum'}, bukan galat, jadi halaman tetap jalan.
   Rahasia (opsional): npx wrangler secret put CF_ANALYTICS_TOKEN  (token Cloudflare dengan satu izin saja: Account, Account Analytics, Read). */

export const hariDi = (zona, t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: zona });
// Hari dihitung menurut zona reset penyedianya: Gemini tengah malam waktu Pasifik, Workers AI 00.00 UTC, sisanya hari WIB.
export const ZONA = { gemini: 'America/Los_Angeles', cfai: 'UTC', groq: 'Asia/Jakarta', bansos: 'Asia/Jakarta' };

const TABEL = 'CREATE TABLE IF NOT EXISTS pemakaian (layanan TEXT NOT NULL, hari TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, gagal INTEGER NOT NULL DEFAULT 0, info TEXT, waktu INTEGER NOT NULL, PRIMARY KEY (layanan, hari))';
const belumAda = x => /no such table/i.test(String(x && x.message));

/* Menambah satu panggilan. Tidak pernah melempar galat dan menyerah setelah 1 detik: mencatat tidak boleh mengganggu jawaban AI. */
export async function catat(DB, layanan, ok, info, t = Date.now()) {
  if (!DB) return;
  const tulis = () => DB.prepare('INSERT INTO pemakaian (layanan, hari, n, gagal, info, waktu) VALUES (?1, ?2, 1, ?3, ?4, ?5) ON CONFLICT (layanan, hari) DO UPDATE SET n = n + 1, gagal = gagal + ?3, info = COALESCE(?4, info), waktu = ?5')
    .bind(layanan, hariDi(ZONA[layanan] || 'UTC', t), ok ? 0 : 1, info ? JSON.stringify(info) : null, t).run();
  const kerja = (async () => { try { await tulis(); } catch (x) { if (belumAda(x)) { await DB.prepare(TABEL).run(); await tulis(); } else throw x; } })().catch(x => console.error('catat pemakaian', String(x && x.message).slice(0, 120)));
  let jam; await Promise.race([kerja, new Promise(r => { jam = setTimeout(r, 1000); })]); clearTimeout(jam);
}

/* Groq menulis jatah harian di header jawabannya: limit/remaining-requests = per hari, reset-requests = lama sampai jatah penuh lagi. */
export function kepalaGroq(h, t = Date.now()) {
  const batas = Number(h.get('x-ratelimit-limit-requests')), sisa = h.get('x-ratelimit-remaining-requests');
  return batas > 0 && sisa !== null && sisa !== '' ? { batas, sisa: Number(sisa), pulih: String(h.get('x-ratelimit-reset-requests') || '').slice(0, 20), waktu: t } : null;
}

async function hitunganAi(DB, t) {
  if (!DB) return { status: 'belum' };
  let baris = [];
  try { baris = (await DB.prepare('SELECT layanan, hari, n, gagal, info, waktu FROM pemakaian WHERE hari >= ?1').bind(new Date(t - 2 * 864e5).toISOString().slice(0, 10)).all()).results || []; } catch (x) { if (!belumAda(x)) throw x; }
  const isi = {};
  for (const k of Object.keys(ZONA)) {
    const r = baris.find(b => b.layanan === k && b.hari === hariDi(ZONA[k], t));
    let info = null; try { info = r && r.info ? JSON.parse(r.info) : null; } catch { /* abaikan */ }
    isi[k] = { n: r ? r.n : 0, gagal: r ? r.gagal : 0, waktu: r ? r.waktu : null, info };
  }
  return { status: 'ok', isi };
}

async function cobaBaju(DB, t) {
  if (!DB) return { status: 'belum' };
  const r = await DB.prepare('SELECT neuron FROM pakai WHERE hari = ?1').bind(hariDi('UTC', t)).first();
  return { status: 'ok', neuron: r ? r.neuron : 0 };
}

const TANYA_CF = `query($a: string!, $h: Date!, $t: Time!, $b: Date!) { viewer { accounts(filter: { accountTag: $a }) {
  worker: workersInvocationsAdaptive(limit: 100, filter: { datetime_geq: $t }) { sum { requests } dimensions { scriptName } }
  halaman: pagesFunctionsInvocationsAdaptiveGroups(limit: 100, filter: { datetime_geq: $t }) { sum { requests } }
  ai: aiInferenceAdaptiveGroups(limit: 100, filter: { datetime_geq: $t }) { count sum { totalNeurons } dimensions { modelId } }
  d1: d1AnalyticsAdaptiveGroups(limit: 100, filter: { date_geq: $h }) { sum { rowsRead rowsWritten } }
  kv: kvOperationsAdaptiveGroups(limit: 100, filter: { date_geq: $h }) { sum { requests } dimensions { actionType } }
  doMinta: durableObjectsInvocationsAdaptiveGroups(limit: 100, filter: { date_geq: $h }) { sum { requests } }
  doJalan: durableObjectsPeriodicGroups(limit: 100, filter: { date_geq: $h }) { sum { duration rowsRead rowsWritten } }
  rakit: workersBuildsBuildMinutesAdaptiveGroups(limit: 100, filter: { date_geq: $b }) { sum { buildMinutes } }
} } }`;
const jumlah = (l, f) => (l || []).reduce((a, x) => a + (Number(f(x)) || 0), 0);
export function ringkasCf(x) {
  const kv = j => jumlah((x.kv || []).filter(v => v.dimensions.actionType === j), v => v.sum.requests);
  return {
    permintaan: jumlah(x.worker, v => v.sum.requests) + jumlah(x.halaman, v => v.sum.requests),
    perWorker: (x.worker || []).map(v => [v.dimensions.scriptName, v.sum.requests]).sort((a, b) => b[1] - a[1]).slice(0, 8),
    neuron: jumlah(x.ai, v => v.sum.totalNeurons),
    perModel: (x.ai || []).map(v => [v.dimensions.modelId, v.count, v.sum.totalNeurons]).sort((a, b) => b[2] - a[2]).slice(0, 6),
    d1Baca: jumlah(x.d1, v => v.sum.rowsRead), d1Tulis: jumlah(x.d1, v => v.sum.rowsWritten),
    kvBaca: kv('read'), kvTulis: kv('write'),
    doMinta: jumlah(x.doMinta, v => v.sum.requests), doJalan: jumlah(x.doJalan, v => v.sum.duration), doBaca: jumlah(x.doJalan, v => v.sum.rowsRead), doTulis: jumlah(x.doJalan, v => v.sum.rowsWritten),
    menitRakit: jumlah(x.rakit, v => v.sum.buildMinutes)
  };
}
const pasangan = s => String(s || '').split(',').map(x => x.trim().split(':')).filter(a => a[0] && a[1]);
// Akun kota (bolasepak) milik login Cloudflare lain, jadi tokennya sendiri. Dua-duanya secret supaya tidak terhapus saat Worker diterbitkan ulang.
async function cloudflare(e, t) {
  const akun = [...(e.CF_ANALYTICS_TOKEN ? pasangan(e.CF_AKUN).map(a => [...a, e.CF_ANALYTICS_TOKEN]) : []), ...(e.CF_ANALYTICS_TOKEN_KOTA && e.CF_AKUN_KOTA ? [['kota', String(e.CF_AKUN_KOTA).trim(), e.CF_ANALYTICS_TOKEN_KOTA]] : [])].filter(a => /^[0-9a-f]{32}$/.test(a[1]));
  if (!akun.length) return { status: 'belum' };
  const hari = hariDi('UTC', t), isi = {};
  await Promise.all(akun.map(async ([nama, id, token]) => {
    try {
      const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', signal: AbortSignal.timeout(12000), headers: { Authorization: 'Bearer ' + String(token).trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: TANYA_CF, variables: { a: id, h: hari, t: hari + 'T00:00:00Z', b: hari.slice(0, 8) + '01' } }) });
      const d = await r.json().catch(() => ({})), x = d.data && d.data.viewer && d.data.viewer.accounts && d.data.viewer.accounts[0];
      if (!r.ok || !x || (d.errors && d.errors.length)) { console.error('cloudflare analytics', nama, r.status, String(d.errors && d.errors[0] && d.errors[0].message).slice(0, 160)); isi[nama] = { status: r.status === 401 || r.status === 403 || /auth|not authorized/i.test(JSON.stringify(d.errors || '')) ? 'ditolak' : 'gagal' }; return; }
      isi[nama] = { status: 'ok', ...ringkasCf(x) };
    } catch { isi[nama] = { status: 'gagal' }; }
  }));
  return { status: 'ok', akun: isi };
}

/* Firestore: angka dari Cloud Monitoring, dihitung sejak tengah malam waktu Pasifik (saat jatah Spark direset). 
   Satu akun layanan (FIREBASE_SA, milik proyek toko) membaca semua proyek di FB_PROYEK. Pemilik memberi emailnya peran "Monitoring Viewer" di tiap proyek. */
export function awalHariPasifik(t = Date.now()) {
  const jam = x => Number(new Date(x).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }));
  let x = Math.floor(t / 36e5) * 36e5;
  for (let i = 0; i < 26 && jam(x) !== 0; i++) x -= 36e5;
  return x;
}
async function firestoreSemua(e, saToken, t) {
  if (!e.FIREBASE_SA) return {};
  const sa = JSON.parse(e.FIREBASE_SA), daftar = pasangan(e.FB_PROYEK), tok = await saToken(e, 'FIREBASE_SA', 'https://www.googleapis.com/auth/monitoring.read');
  if (!daftar.length) daftar.push(['toko', sa.project_id]);
  return Object.fromEntries(await Promise.all(daftar.map(async ([nama, projek]) => [nama, await firestore(projek, tok, t).catch(() => ({ status: 'gagal', projek }))])));
}
async function firestore(projek, tok, t) {
  const mulai = awalHariPasifik(t), detik = Math.max(60, Math.ceil((t - mulai) / 1000)), isi = {};
  let status = 'ok', kode = 0, alasan = '';
  await Promise.all([['baca', 'read_count'], ['tulis', 'write_count'], ['hapus', 'delete_count']].map(async ([k, m]) => {
    const q = new URLSearchParams({ filter: `metric.type="firestore.googleapis.com/document/${m}"`, 'interval.startTime': new Date(mulai).toISOString(), 'interval.endTime': new Date(t).toISOString(), 'aggregation.alignmentPeriod': detik + 's', 'aggregation.perSeriesAligner': 'ALIGN_SUM', 'aggregation.crossSeriesReducer': 'REDUCE_SUM' });
    const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${projek}/timeSeries?${q}`, { headers: { Authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) {   // mati = Cloud Monitoring API belum dinyalakan di proyek toko. tagihan = Google hanya melayani akun layanan kalau proyeknya memasang tagihan (Blaze), jadi izin saja tidak cukup
      const s = await r.text().catch(() => ''); kode = r.status; try { alasan = String(JSON.parse(s).error.message || '').slice(0, 200); } catch { /* bukan JSON */ }
      status = /SERVICE_DISABLED/.test(s) ? 'mati' : /BILLING_DISABLED|billing/i.test(s) ? 'tagihan' : kode === 401 || kode === 403 ? 'ditolak' : 'gagal';
      return;
    }
    const d = await r.json();
    isi[k] = jumlah((d.timeSeries || []).flatMap(s => s.points || []), p => p.value.int64Value ?? p.value.doubleValue);
  }));
  return status === 'ok' ? { status, projek, ...isi } : { status, projek, kode, alasan };
}

let SIMPAN = { t: 0, v: null };   // 5 menit per isolate: membuka halaman berulang kali tidak ikut menghabiskan kuota
export async function pemakaian(e, { saToken, anggaran, punya }, t = Date.now()) {
  if (SIMPAN.v && t - SIMPAN.t < 3e5) return SIMPAN.v;
  const aman = async (n, f) => { try { return await f(); } catch (x) { console.error('pemakaian', n, String(x && x.message).slice(0, 160)); return { status: 'gagal' }; } };
  const [cf, ai, coba, fb, jatah] = await Promise.all([
    aman('cloudflare', () => cloudflare(e, t)), aman('ai', () => hitunganAi(e.CLAUDE_DB, t)), aman('coba', () => cobaBaju(e.COBA_DB, t)),
    aman('firestore', () => firestoreSemua(e, saToken, t)),
    aman('anggaran', async () => ({ status: 'ok', ...await anggaran() }))
  ]);
  let emailSa = null; try { emailSa = JSON.parse(e.FIREBASE_SA).client_email || null; } catch { /* belum diisi */ }   // bukan rahasia: hanya untuk disalin admin ke menu IAM
  const v = { waktu: t, cloudflare: cf, ai, coba, firestore: fb.status ? {} : fb, emailSa, anggaran: jatah, penyedia: punya };
  SIMPAN = { t, v }; return v;
}
export const lupakan = () => { SIMPAN = { t: 0, v: null }; };   // untuk tes

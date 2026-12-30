// Aplikasi di dalam HP AI OFFICE (khusus admin): Chat, Ringkasan, Karyawan, Persetujuan, Draf, Laporan, Rutin, Setelan.
// Semua data lewat Worker (api). Angka di Ringkasan/Karyawan dihitung kode, bukan AI.
import { A, api, adminLogout, WORKER_OK } from './aichat.js?v=2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ago = iso => { const t = Date.parse(iso); if (!t) return '-'; const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'baru saja' : m < 60 ? m + ' mnt lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : Math.round(m / 1440) + ' hari lalu'; };
const rp = n => 'Rp' + Math.round(+n || 0).toLocaleString('id-ID');
const load = el => { el.innerHTML = '<div class="ai-muted">Memuat…</div>'; };
const fail = (el, x) => { el.innerHTML = `<div class="ai-card bad"><b>Belum bisa dimuat</b><br>${esc(x.message || x)}<br><button class="ai-btn" data-retry>Coba lagi</button></div>`; };
const copy = async (btn, t) => { try { await navigator.clipboard.writeText(t); btn.textContent = 'Tersalin ✓'; } catch { btn.textContent = 'Gagal menyalin'; } };
const confirm2 = (btn, run, label = 'Yakin?') => { if (btn.dataset.arm) return run(); btn.dataset.arm = 1; const o = btn.textContent; btn.textContent = label; btn.classList.add('arm'); setTimeout(() => { delete btn.dataset.arm; btn.textContent = o; btn.classList.remove('arm'); }, 4000); };
const guard = (el, f) => async () => { try { await f(); } catch (x) { fail(el, x); } };

/* ---------------- Chat: beri tugas ke agen ---------------- */
/* Riwayat chat ada di Worker (/obrolan), sama dengan Tanya AI di admin. Peran agen yang terkait ikut tampil bekerja di kantor (3D dan tampak atas). */
let convs = [], cur = null, dilihat = 0, lokal = null, lihat = null;   // lokal = id percakapan yang sedang dikirim dari layar ini; lihat = penyegar layar chat yang terbuka
/* Riwayat lama di browser ini dipindah sekali ke server; salinan di browser tidak dihapus. */
async function pindah() {
  if (localStorage.getItem('ftr_ai_pindah')) return;
  const baca = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
  let l = baca('ftr_ai_convs'); if (!l.length) { const m = baca('ftr_ai_chat'); if (m.length) l = [{ id: 'c' + Date.now().toString(36), title: (m.find(x => x.role === 'user') || { text: 'Chat' }).text, msgs: m, updatedAt: Date.now() }]; }
  if (l.length) await api('/obrolan', { impor: l.map(c => ({ id: c.id, judul: c.title, diubah: c.updatedAt, pesan: c.msgs })) });
  localStorage.setItem('ftr_ai_pindah', '1');
}
const ROUTE = [[/pemasaran|marketing|promosi|iklan|strategi|sepi|campaign|kampanye|jualan|laris/i, ['PEMASARAN', 'KONTEN IG']], [/konten|\big\b|instagram|caption|postingan|reels|tiktok|upload/i, ['KONTEN IG', 'CREATIVE']], [/desain|visual|poster|kreatif|creative|gambar|foto/i, ['CREATIVE']], [/stok|kirim|pengiriman|resi|ekspedisi|gudang|logistik|paket/i, ['LOGISTIK']], [/keuangan|\buang\b|\bkas\b|laba|rugi|biaya|pengeluaran|pemasukan|omzet/i, ['KEUANGAN']], [/order|pesanan|produk|harga|katalog|pembayaran|lunas|\bdp\b/i, ['COMMERCE']], [/\bbug\b|error|eror|\bweb\b|situs|website|lambat|rusak|fitur|database/i, ['QA', 'DEVELOPER']], [/aman|keamanan|hack|spam|bahaya|phishing/i, ['SECURITY']], [/laporan|ringkas|rangkum|evaluasi|gimana|bagaimana/i, ['ORCHESTRATOR']]];
const routeRoles = text => { const out = []; ROUTE.forEach(([re, rs]) => { if (re.test(text)) rs.forEach(r => { if (!out.includes(r)) out.push(r); }); }); if (!out.length || (out.length > 1 && !out.includes('ORCHESTRATOR'))) out.push('ORCHESTRATOR'); return out.slice(0, 4); };
const work = (roles, on, task) => { try { window.fvckOffice && window.fvckOffice.work && window.fvckOffice.work(roles, on, task); } catch { } };
/* Perintah dari Tanya AI di admin (atau perangkat lain): karyawan di kantor ini ikut bekerja sampai jawabannya selesai. Tidak memakai token AI. */
let luar = {};
(async function pantau() {
  if (WORKER_OK && A.ok && !document.hidden) try {
    const { items } = await api('/obrolan?baru=1'), kini = {};
    items.forEach(c => { if (c.id !== lokal) c.kerja.forEach(r => { kini[r] = c.tugas; }); });
    Object.keys(luar).filter(r => !(r in kini)).forEach(r => work([r], false)); Object.entries(kini).forEach(([r, t]) => work([r], true, t));
    luar = kini; if (lihat) await lihat(items);
  } catch { /* dicoba lagi putaran berikutnya */ }
  setTimeout(pantau, 4000);
})();
const jam = ts => new Date(ts || 0).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const CHIPS = [['Ringkas order', 'Ringkas order: jumlah per status dan yang belum lunas.'], ['Cek stok', 'Cek stok: varian mana yang menipis dan perlu restok?'], ['Cek pengiriman', 'Ringkas kondisi pengiriman dan pelacakan.'], ['Ide konten', 'Buat 1 ide konten Instagram hari ini lalu simpan sebagai draf.'], ['Keuangan', 'Ringkas keuangan bulan ini, bandingkan dengan bulan lalu, dan cek apakah ada order yang belum tersinkron ke keuangan.'], ['Kondisi sistem', 'Cek situs dan database, lalu ringkas laporan agen terbaru.']];
const kaki = m => (m.langkah?.length ? `<div class="ai-steps">Langkah agen: ${m.langkah.map(esc).join(' → ')}</div>` : '') + (m.agen?.length ? `<div class="ai-steps">Dikerjakan: ${m.agen.map(esc).join(', ')}</div>` : '')
  + (m.cek ? `<div class="ai-steps">${esc(m.cek.maker)}${m.cek.checker ? ' → dicek ' + esc(m.cek.checker) + ': ' + esc(m.cek.verdict) : ' · ' + esc(m.cek.verdict)}</div>` : '') + (m.langkah?.includes('ajukan_aksi') ? '<button class="ai-btn" data-go="persetujuan">Buka Persetujuan</button>' : '');
export async function chat(el, ctx) {
  el.innerHTML = `<div class="ai-hbar"><button class="ai-hb" data-h>☰ Riwayat</button><b class="ai-ttl" id="aiT"></b><button class="ai-hb" data-new>＋ Baru</button></div><div class="ai-hist" id="aiH" hidden></div><div class="ai-crew" id="aiC" hidden></div>
  <div class="ai-chips">${CHIPS.map(([n], i) => `<button data-c="${i}">${n}</button>`).join('')}</div><div class="ai-msgs" id="aiM"></div>
  <form class="ai-form" id="aiF"><input id="aiQ" placeholder="Beri tugas atau tanya…" autocomplete="off"><button class="ai-send">Kirim</button></form>`;
  const M = el.querySelector('#aiM'), H = el.querySelector('#aiH'), CR = el.querySelector('#aiC'), T = el.querySelector('#aiT'), bub = (t, me, extra = '') => { M.insertAdjacentHTML('beforeend', `<div class="ai-b ${me ? 'me' : ''}">${esc(t)}${extra}</div>`); M.scrollTop = 1e9; return M.lastChild; };
  if (!WORKER_OK) return bub('URL Worker belum diisi di config.js.');
  let busy = true;   // sampai riwayat terbaca
  const paintTitle = () => { T.textContent = cur ? cur.judul : 'Chat baru'; };
  const showCrew = roles => { CR.hidden = !roles || !roles.length; CR.innerHTML = (roles || []).map(r => `<span class="ai-ag">${esc(r)} bekerja <span class="ai-dots"><i></i><i></i><i></i></span></span>`).join(''); };
  const paintMsgs = () => {
    M.innerHTML = ''; if (!cur || !cur.pesan.length) bub('Halo admin. Beri aku tugas: cek order, stok, pengiriman, bikin draf konten, atau jadwalkan tugas rutin. Aku ambil data nyata lewat tool; perubahan penting selalu minta persetujuanmu. Agen yang terkait akan terlihat bekerja di kantor.'); else cur.pesan.forEach(m => bub(m.text, m.role === 'user', kaki(m)));
    const k = cur && cur.kerja || []; showCrew(k); if (k.length) bub('Mengerjakan…').classList.add('wait'); paintTitle();
  };
  const paintHist = () => { H.innerHTML = (convs.length ? convs.map(c => `<div class="ai-hi"><button class="o ${cur && cur.id === c.id ? 'on' : ''}" data-o="${esc(c.id)}">${esc(c.judul)}<small>${c.kerja.length ? 'Sedang dikerjakan' : esc(jam(c.diubah))} · ${c.n} pesan</small></button><button class="d" data-d="${esc(c.id)}" aria-label="Hapus">🗑</button></div>`).join('') : '<small class="mute" style="padding:8px;display:block">Belum ada riwayat.</small>'); };
  const buka = async id => { busy = true; try { cur = await api('/obrolan?id=' + encodeURIComponent(id)); paintMsgs(); } finally { busy = false; } };
  const send = async t => {
    if (!t || busy) return; busy = true; const roles = routeRoles(t), t0 = Date.now();
    if (!cur) cur = { id: 'c' + t0.toString(36), judul: t.slice(0, 40), pesan: [] };
    const c = cur; lokal = c.id; c.kerja = []; c.pesan.push({ role: 'user', text: t, ts: t0 }); H.hidden = true; paintMsgs();
    const w = bub('Mengerjakan…'); w.classList.add('wait');
    showCrew(roles); roles.forEach((r, i) => setTimeout(() => { if (busy) work([r], true, t); }, i * 900));
    const tm = setInterval(() => { if (w.firstChild) w.firstChild.nodeValue = 'Mengerjakan… ' + Math.round((Date.now() - t0) / 1000) + ' dtk'; }, 1000);
    try { const j = await api('/chat', { obrolan: { id: c.id, agen: roles }, messages: c.pesan.slice(-30).map(({ role, text }) => ({ role, text })) }); c.pesan.push(j.pesan || { role: 'model', text: j.reply || 'Tidak ada jawaban.' }); }
    catch (x) { c.pesan.push({ role: 'model', text: 'Gagal: ' + x.message + (x.log?.length ? '\n\nDetail:\n- ' + x.log.join('\n- ') : '') }); }
    clearInterval(tm); work(roles, false); busy = false; lokal = null; paintMsgs();
  };
  el.querySelector('#aiF').onsubmit = e => { e.preventDefault(); if (busy) return; const q = el.querySelector('#aiQ'), t = q.value.trim(); q.value = ''; send(t); };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) send(CHIPS[+b.dataset.c][1]);
    if (b.dataset.go) ctx.go(b.dataset.go);
    if (b.dataset.h !== undefined) { H.hidden = !H.hidden; if (!H.hidden) paintHist(); }
    if (b.dataset.new !== undefined) { if (busy) return; cur = null; H.hidden = true; paintMsgs(); }
    if (b.dataset.o) { if (busy) return; H.hidden = true; buka(b.dataset.o).catch(x => bub('Belum bisa dibuka: ' + x.message)); }
    if (b.dataset.d) { if (busy) return; if (!confirm('Hapus percakapan ini? Di Tanya AI admin juga ikut terhapus.')) return; try { await api('/obrolan', { hapus: b.dataset.d }); } catch (x) { return bub('Gagal menghapus: ' + x.message); } convs = convs.filter(c => c.id !== b.dataset.d); if (cur && cur.id === b.dataset.d) { cur = null; paintMsgs(); } paintHist(); }
  });
  paintTitle(); bub('Memuat riwayat…');
  try { await pindah(); } catch (x) { console.warn('riwayat lama belum pindah', x); }
  try { convs = (await api('/obrolan')).items; const a = convs[0]; if (a && (!cur || a.diubah > dilihat)) await buka(a.id); else paintMsgs(); dilihat = a ? a.diubah : 0; }
  catch (x) { paintMsgs(); bub('Riwayat belum bisa dimuat: ' + x.message); }
  lihat = async items => {
    if (!el.isConnected) return; convs = [...items, ...convs.filter(c => !items.some(i => i.id === c.id))]; if (!H.hidden) paintHist();
    const a = cur && items.find(i => i.id === cur.id); if (a && !busy && a.diubah !== cur.diubah) await buka(a.id);
  };
  busy = false; if (ctx.kirim) send(ctx.kirim);
}

/* ---------------- Ringkasan ---------------- */
export async function ringkasan(el, ctx) {
  load(el); const d = await api('/ringkasan'), o = d.order, an = d.anggaran_ai, kpi = (n, l, go) => `<button class="ai-kpi" ${go ? `data-go="${go}"` : ''}><b>${n ?? '-'}</b><span>${l}</span></button>`;
  el.innerHTML = `<div class="ai-grid">${kpi(o?.total, 'Order', '')}${kpi(o?.belum_lunas, 'Belum lunas', '')}${kpi(d.stok?.perlu_restok, 'Perlu restok', '')}${kpi(d.persetujuan?.pending, 'Menunggu setuju', 'persetujuan')}${kpi(d.draf?.belum_diposting + d.draf?.siap_upload || 0, 'Draf belum posting', 'draf')}${kpi(d.agen.perhatian, 'Agen perlu cek', 'karyawan')}</div>
  ${o ? `<div class="ai-card"><b>Order per status</b><div class="ai-row">${Object.entries(o.per_status).map(([k, v]) => `<span class="ai-pill">${esc(k)} ${v.jumlah}</span>`).join('') || '-'}</div></div>` : ''}
  ${d.stok?.daftar.length ? `<div class="ai-card"><b>Stok menipis (≤ ${d.stok.batas})</b>${d.stok.daftar.map(p => `<div class="ai-li">${esc(p.produk)}<small>${esc(p.menipis.join(', '))}</small></div>`).join('')}</div>` : ''}
  ${d.perhatian.length ? `<div class="ai-card bad"><b>Perlu perhatian</b>${d.perhatian.map(p => `<div class="ai-li">${esc(p.agen)}: ${esc(p.label)}<small>${ago(p.waktu)}</small></div>`).join('')}</div>` : ''}
  ${d.keuangan ? `<div class="ai-card ${d.keuangan.perhatian.length ? 'bad' : ''}"><b>Keuangan ${esc(d.keuangan.bulan)}</b><div class="ai-row"><span class="ai-pill">Saldo ${rp(d.keuangan.saldo)}</span><span class="ai-pill">Masuk ${rp(d.keuangan.masuk)}</span><span class="ai-pill">Keluar ${rp(d.keuangan.keluar)}</span><span class="ai-pill">Laba kaos ${rp(d.keuangan.laba_kaos)}</span></div>${d.keuangan.perhatian.map(p => `<div class="ai-li">${esc(p)}</div>`).join('')}</div>` : ''}
  ${d.laporan_terakhir ? `<div class="ai-card"><b>Laporan terakhir</b> <small>${ago(d.laporan_terakhir.waktu)}</small><div class="ai-pre">${esc(d.laporan_terakhir.teks)}</div></div>` : ''}
  ${an ? `<div class="ai-card"><b>Anggaran AI hari ini</b> <small>${an.terpakai}/${an.batas} panggilan (perkiraan)</small><div class="ai-meter"><i style="width:${Math.min(100, an.terpakai / an.batas * 100)}%"></i></div></div>` : ''}
  ${d.gagal ? `<div class="ai-card bad"><b>Sebagian data gagal dibaca</b><br><small>${esc(d.gagal.join(' | '))}</small></div>` : ''}
  <button class="ai-btn pri" data-ask>Minta saran AI dari ringkasan ini</button>`;
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go) ctx.go(b.dataset.go); if (b.dataset.ask) ctx.go('chat', { kirim: 'Dari kondisi order, stok, pengiriman, dan laporan agen saat ini, apa 3 hal paling penting yang harus aku kerjakan hari ini?' }); if (b.dataset.retry) ctx.refresh(); };
}

/* ---------------- Karyawan (agen) ---------------- */
export async function karyawan(el, ctx) {
  load(el); const d = await api('/agen'), col = { kerja: 'on', selesai: 'ok', santai: '' }; let open = '';
  const draw = () => {
    el.innerHTML = d.agents.map(a => `<div class="ai-card ${a.flag || a.ok === false ? 'bad' : ''}"><div class="ai-h"><b>${esc(a.emoji)} ${esc(a.role)}</b><span class="ai-st ${col[a.mode]}">${a.mode === 'kerja' ? 'BEKERJA' : a.mode === 'selesai' ? 'SELESAI' : 'STANDBY'}</span></div>
      <div>${esc(a.tugas)}</div><small>Terakhir: ${a.lastAt ? esc(a.label || '-') + ' · ' + ago(a.lastAt) : 'belum pernah jalan'} · hari ini ${a.n}× · jam ${esc(a.jam)} · berikut ${esc(a.berikut)} · ${a.ai ? 'pakai AI' : 'tanpa AI'}${a.ok === false ? ' · GAGAL' : ''}${a.flag ? ' · ⚠ perlu perhatian' : ''}</small>
      ${a.mode === 'santai' ? `<small class="mute">Standby: ${esc(a.aktivitas)} (hiburan kantor, bukan pekerjaan nyata)</small>` : ''}
      <div class="ai-row"><button class="ai-btn" data-o="${esc(a.role)}">${open === a.role ? 'Tutup riwayat' : 'Riwayat (' + a.riwayat.length + ')'}</button><button class="ai-btn" data-run="${esc(a.role)}">Jalankan sekarang</button></div>
      ${open === a.role ? (a.riwayat.length ? a.riwayat.map(r => `<div class="ai-li ${r.flag ? 'bad' : ''}"><b>${esc(r.label)}</b> <small>${ago(r.waktu)}</small><div class="ai-pre">${esc(r.hasil) || '-'}</div></div>`).join('') : '<small class="mute">Belum ada hasil tercatat.</small>') : ''}</div>`).join('')
      + `<div class="ai-card"><b>Tugas dari chat & rutin</b>${d.tugas.length ? d.tugas.map(t => `<div class="ai-li ${t.flag ? 'bad' : ''}">${esc(t.agent === 'CHAT' ? '💬' : '🔁')} ${esc(t.label)} <small>${ago(t.waktu)}</small>${t.langkah ? `<small>Langkah: ${esc(t.langkah)}</small>` : ''}<div class="ai-pre">${esc(t.hasil).slice(0, 300)}</div></div>`).join('') : '<small class="mute">Belum ada.</small>'}</div>
      <small class="mute">Anggaran AI: ${d.anggaran_ai.terpakai}/${d.anggaran_ai.batas} (perkiraan). Tugas terjadwal berhenti memakai AI saat batas tercapai; chat tetap jalan.</small>`;
  };
  draw();
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o !== undefined) { open = open === b.dataset.o ? '' : b.dataset.o; return draw(); }
    if (b.dataset.retry) return ctx.refresh();
    if (b.dataset.run) { b.disabled = true; b.textContent = 'Berjalan…'; try { const r = await api('/agen/jalankan', { role: b.dataset.run }); b.textContent = r.skip ? 'Tidak ada perubahan' : r.ok ? 'Selesai ✓' : 'Gagal'; setTimeout(ctx.refresh, 1200); } catch (x) { b.textContent = x.message.slice(0, 40); } }
  };
}

/* ---------------- Persetujuan ---------------- */
const ST = { pending: 'Menunggu', dijalankan: 'Dijalankan', disetujui_manual: 'Disetujui · kerjakan manual', ditolak: 'Ditolak', gagal: 'Gagal', approved: 'Disetujui', rejected: 'Ditolak' };
export async function persetujuan(el, ctx) {
  load(el); const d = await api('/persetujuan'), tab = ctx.tab || 'pending', L = d.items.filter(x => (x.status === 'pending') === (tab === 'pending'));
  el.innerHTML = `<div class="ai-chips"><button class="${tab === 'pending' ? 'on' : ''}" data-t="pending">Menunggu (${d.pending})</button><button class="${tab === 'riwayat' ? 'on' : ''}" data-t="riwayat">Riwayat</button></div>`
    + (L.length ? L.map(x => `<div class="ai-card"><div class="ai-h"><b>${esc(x.aksi)}</b><span class="ai-st ${x.status === 'dijalankan' ? 'ok' : x.status === 'gagal' || x.status === 'ditolak' || x.status === 'rejected' ? 'no' : ''}">${esc(ST[x.status] || x.status)}</span></div>
      <div class="ai-pre">${esc(x.detail)}</div>${x.alasan ? `<small>Alasan: ${esc(x.alasan)}</small>` : ''}<small class="mute">${x.otomatis ? 'Setelah disetujui, sistem menjalankannya.' : 'Perubahan toko/posting: sistem hanya mencatat, kamu yang mengerjakan.'} · ${ago(x.waktu)}</small>
      ${x.hasil ? `<div class="ai-li"><small>Hasil: ${esc(x.hasil)}</small></div>` : ''}
      ${x.status === 'pending' ? `<div class="ai-row"><button class="ai-btn pri" data-d="setuju" data-id="${esc(x.id)}">Setujui</button><button class="ai-btn" data-d="tolak" data-id="${esc(x.id)}">Tolak</button></div>` : ''}</div>`).join('') : '<div class="ai-empty"><b>Kosong</b>Belum ada persetujuan di sini.</div>');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.t) { ctx.tab = b.dataset.t; return ctx.refresh(); } if (b.dataset.retry) return ctx.refresh();
    if (b.dataset.d) confirm2(b, async () => { b.disabled = true; try { await api('/persetujuan/putuskan', { id: b.dataset.id, keputusan: b.dataset.d }); } catch (x) { alert(x.message); } ctx.refresh(); }, b.dataset.d === 'setuju' ? 'Ya, setujui' : 'Ya, tolak');
  };
}

/* ---------------- Draf ---------------- */
export async function draf(el, ctx) {
  load(el); const d = await api('/draf'), f = ctx.f || 'all', F = [['all', 'Semua'], ['siap_upload', 'Siap upload'], ['konten', 'Konten harian'], ['strategi', 'Strategi'], ['lain', 'Lainnya']];
  const L = d.items.filter(x => f === 'all' || (f === 'lain' ? !['konten', 'siap_upload', 'strategi'].includes(x.jenis) : x.jenis === f));
  el.innerHTML = `<div class="ai-chips">${F.map(([k, n]) => `<button class="${f === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>`
    + (L.length ? L.map(x => `<div class="ai-card"><div class="ai-h"><b>${esc(x.judul || x.jenis)}</b><span class="ai-st ${x.diposting ? 'ok' : ''}">${x.diposting ? 'DIPOSTING' : esc(String(x.status || x.jenis).toUpperCase())}</span></div><small>${esc(x.jenis)} · ${ago(x.waktu)}</small><div class="ai-pre ai-clip" data-p>${esc(x.isi)}</div>
      <div class="ai-row"><button class="ai-btn" data-more>Buka penuh</button><button class="ai-btn" data-cp="${esc(x.id)}">Salin</button><button class="ai-btn" data-post="${esc(x.id)}" data-v="${x.diposting ? '' : 1}">${x.diposting ? 'Batal tandai' : 'Tandai diposting'}</button></div></div>`).join('') : '<div class="ai-empty"><b>Belum ada draf</b>Minta di Chat atau tunggu agen konten jam 09:00–10:00 WIB.</div>');
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.retry) return ctx.refresh(); if (b.dataset.f) { ctx.f = b.dataset.f; return ctx.refresh(); }
    if (b.dataset.more !== undefined) { const p = b.closest('.ai-card').querySelector('[data-p]'); p.classList.toggle('ai-clip'); b.textContent = p.classList.contains('ai-clip') ? 'Buka penuh' : 'Ciutkan'; }
    if (b.dataset.cp) copy(b, d.items.find(x => x.id === b.dataset.cp)?.isi || '');
    if (b.dataset.post) { b.disabled = true; try { await api('/draf/status', { id: b.dataset.post, diposting: !!b.dataset.v }); } catch (x) { alert(x.message); } ctx.refresh(); }
  };
}

/* ---------------- Laporan ---------------- */
export async function laporan(el, ctx) {
  load(el); const d = await api('/laporan');
  el.innerHTML = `<button class="ai-btn pri" data-new>Buat laporan sekarang (pakai AI)</button><div id="aiMsg" class="ai-muted"></div>
  ${d.perhatian.length ? `<div class="ai-card bad"><b>Perlu perhatian</b>${d.perhatian.map(p => `<div class="ai-li"><b>${esc(p.agent)}</b>: ${esc(p.label)} <small>${ago(p.waktu)}</small><div class="ai-pre">${esc(p.hasil).slice(0, 300)}</div></div>`).join('')}</div>` : ''}
  ${d.laporan.length ? d.laporan.map(r => `<div class="ai-card"><b>${esc(r.label)}</b> <small>${ago(r.waktu)} · ${esc(new Date(r.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small><div class="ai-pre">${esc(r.hasil)}</div><div class="ai-row"><button class="ai-btn" data-cp="${esc(r.waktu)}">Salin</button></div></div>`).join('') : '<div class="ai-empty"><b>Belum ada laporan</b>Laporan otomatis jam 08:00 dan 20:00 WIB, atau buat sekarang.</div>'}`;
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.retry) return ctx.refresh();
    if (b.dataset.cp) copy(b, d.laporan.find(r => r.waktu === b.dataset.cp)?.hasil || '');
    if (b.dataset.new !== undefined) { b.disabled = true; b.textContent = 'AI sedang menulis…'; try { const r = await api('/laporan/buat', {}); if (r.ok) return ctx.refresh(); el.querySelector('#aiMsg').textContent = r.label; } catch (x) { el.querySelector('#aiMsg').textContent = x.message; } b.disabled = false; b.textContent = 'Buat laporan sekarang (pakai AI)'; }
  };
}

/* ---------------- Rutin: tugas berulang buatan admin ---------------- */
export async function rutin(el, ctx) {
  load(el); const d = await api('/rutin');
  el.innerHTML = `<div class="ai-card"><b>Tugas rutin</b><br><small>Agen mengerjakan perintahmu otomatis tiap hari di jam pilihan (WIB). Maks ${d.maks}. Tiap rutin memakai ±1–4 panggilan AI per hari.</small></div>
  ${d.rutin.map(r => `<div class="ai-card ${r.aktif === false ? 'dim' : ''}"><div class="ai-h"><b>Jam ${String(r.jam).padStart(2, '0')}:00</b><span class="ai-st ${r.aktif === false ? '' : 'ok'}">${r.aktif === false ? 'DIJEDA' : 'AKTIF'}</span></div><div class="ai-pre">${esc(r.perintah)}</div><small>Terakhir jalan: ${esc(r.lastHari || 'belum')}</small>
    <div class="ai-row"><button class="ai-btn" data-a="${r.aktif === false ? 'lanjut' : 'jeda'}" data-id="${esc(r.id)}">${r.aktif === false ? 'Lanjutkan' : 'Jeda'}</button><button class="ai-btn" data-a="jalankan" data-id="${esc(r.id)}">Jalankan sekarang</button><button class="ai-btn" data-a="hapus" data-id="${esc(r.id)}">Hapus</button></div><div class="ai-muted" data-out></div></div>`).join('')}
  ${d.rutin.length < d.maks ? `<div class="ai-card"><b>Tambah tugas rutin</b><textarea id="rP" rows="3" maxlength="400" placeholder="mis. Cek stok menipis dan ringkas order belum lunas"></textarea><div class="ai-row"><select id="rJ">${Array.from({ length: 24 }, (_, i) => `<option value="${i}"${i === 7 ? ' selected' : ''}>${String(i).padStart(2, '0')}:00 WIB</option>`).join('')}</select><button class="ai-btn pri" data-add>Tambah</button></div><div id="rM" class="ai-muted"></div></div>` : ''}`;
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.retry) return ctx.refresh();
    if (b.dataset.add !== undefined) { try { await api('/rutin', { aksi: 'buat', perintah: el.querySelector('#rP').value, jam: +el.querySelector('#rJ').value }); ctx.refresh(); } catch (x) { el.querySelector('#rM').textContent = x.message; } return; }
    const a = b.dataset.a; if (!a) return;
    const run = async () => { b.disabled = true; const out = b.closest('.ai-card').querySelector('[data-out]'); if (a === 'jalankan') out.textContent = 'Agen bekerja (bisa 10–30 detik)…'; try { const r = await api('/rutin', { aksi: a, id: b.dataset.id }); if (a === 'jalankan') { out.textContent = r.hasil || 'Selesai.'; b.disabled = false; return; } ctx.refresh(); } catch (x) { out.textContent = x.message; b.disabled = false; } };
    a === 'hapus' ? confirm2(b, run, 'Yakin hapus?') : run();
  };
}

/* ---------------- Setelan: konten harian, koneksi, memori, akun ---------------- */
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export async function setelan(el, ctx) {
  load(el); let d = await api('/settings'), mem = []; try { mem = (await api('/memori')).catatan; } catch { }
  const c = d.settings, T = d.tema, i = A.info || {}, opts = sel => Object.entries(T).map(([k, n]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const draw = () => {
    el.innerHTML = `<div class="ai-card"><b>Koneksi</b><div class="ai-row">${['gemini', 'groq', 'bansos', 'cfai'].map(k => `<span class="ai-pill ${i.penyedia?.[k] ? 'ok' : 'no'}">${k === 'cfai' ? 'Workers AI' : k === 'bansos' ? 'BansosAI (opsional)' : k} ${i.penyedia?.[k] ? '✓' : '✗'}</span>`).join('')}<span class="ai-pill ${i.sa ? 'ok' : 'no'}">Service account ${i.sa ? '✓' : '✗'}</span><span class="ai-pill ${i.keuangan ? 'ok' : ''}">Keuangan ${i.keuangan ? '✓' : 'belum'}</span></div><small>${esc(A.user?.email || '')}${i.sa ? '' : ' · FIREBASE_SA belum diisi: monitoring dan tugas rutin tidak jalan.'}</small></div>
    <div class="ai-card"><b>Hari ini</b><br>Tema: <b>${esc(d.hariIni.label)}</b> (${d.hariIni.urutan}/${d.hariIni.dari}) · mode <b>${esc(c.mode)}</b><br><small>Satu ide + caption matang per hari. Posting tetap manual (auto-post Instagram belum ada).</small></div>
    <div class="ai-card"><b>Mode konten</b><div class="ai-row"><button class="ai-btn ${c.mode === 'otomatis' ? 'pri' : ''}" data-m="otomatis">Otomatis</button><button class="ai-btn ${c.mode === 'manual' ? 'pri' : ''}" data-m="manual">Manual</button></div></div>
    <div class="ai-card"><b>Upload per minggu</b> <select id="sPm">${[0, 1, 2, 3].map(n => `<option${n === c.perMinggu ? ' selected' : ''}>${n}</option>`).join('')}</select><div class="ai-row">${HARI.map((h, k) => `<button class="ai-btn ${c.hariUpload.includes(k) ? 'pri' : ''}" data-h="${k}">${h}</button>`).join('')}</div></div>
    <div class="ai-card"><b>Rotasi tema harian</b>${c.rotasi.map((t, k) => `<div class="ai-row"><select data-r="${k}">${opts(t)}</select><button class="ai-btn" data-x="${k}">×</button></div>`).join('')}${c.rotasi.length < 7 ? '<button class="ai-btn" data-add>+ Tambah hari</button>' : ''}</div>
    <div class="ai-card"><b>Catatan brand</b><textarea id="sBr" rows="3" maxlength="1500">${esc(c.catatanBrand)}</textarea><b>Momen & tren terkini</b><textarea id="sMo" rows="2" maxlength="600">${esc(c.momen || '')}</textarea><b>Metrik Instagram minggu ini</b><textarea id="sMt" rows="3" maxlength="600" placeholder="Isi sendiri: follower +, reel terbaik, klik link bio, order dari IG/DM…">${esc(c.metrik || '')}</textarea><b>Sasaran bulan ini</b><input id="sSs" maxlength="300" placeholder="mis. 30 order / 500 follower baru" value="${esc(c.sasaran || '')}"><b>Produk selanjutnya</b><input id="sPn" maxlength="80" placeholder="Nama / kode" value="${esc(c.produkNext.nama)}"><textarea id="sPc" rows="3" maxlength="600" placeholder="Konsep, warna, rencana rilis…">${esc(c.produkNext.catatan)}</textarea></div>
    <button class="ai-btn pri" data-save>Simpan setelan</button><div id="sMsg" class="ai-muted"></div>
    <div class="ai-card"><b>Buat konten sekarang</b> <small>(manual, maks 10 aksi AI/hari)</small><div class="ai-row"><select id="sTm">${opts(d.hariIni.tema)}</select><button class="ai-btn pri" data-gen>Buat</button></div><div id="sGen" class="ai-pre"></div></div>
    <div class="ai-card"><b>Memori agen</b> <small>(${mem.length}/20 catatan yang agen simpan sendiri)</small>${mem.length ? mem.map((m, k) => `<div class="ai-li">${esc(m.teks)} <small>${esc(m.t || '')}</small> <button class="ai-btn" data-dm="${k}">Hapus</button></div>`).join('') : '<br><small class="mute">Kosong. Agen mencatat preferensimu saat kamu memintanya mengingat sesuatu.</small>'}</div>
    <div class="ai-card"><b>Akun</b><div class="ai-row"><button class="ai-btn" data-out>Keluar</button></div></div>`;
  };
  const grab = () => { c.catatanBrand = el.querySelector('#sBr').value; c.momen = el.querySelector('#sMo').value; c.metrik = el.querySelector('#sMt').value; c.sasaran = el.querySelector('#sSs').value; c.produkNext = { nama: el.querySelector('#sPn').value, catatan: el.querySelector('#sPc').value }; c.perMinggu = +el.querySelector('#sPm').value; c.hariUpload = c.hariUpload.slice(0, c.perMinggu); };
  const msg = (t, bad) => { const m = el.querySelector('#sMsg'); m.style.color = bad ? '#b3261e' : '#16a34a'; m.textContent = t; };
  draw();
  el.onchange = e => { if (e.target.id === 'sPm') { grab(); draw(); } if (e.target.dataset.r !== undefined) c.rotasi[+e.target.dataset.r] = e.target.value; };
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.retry) return ctx.refresh(); if (D.out !== undefined) return adminLogout();
    if (D.m) { grab(); c.mode = D.m; draw(); } else if (D.h) { grab(); const h = +D.h, k = c.hariUpload.indexOf(h); if (k >= 0) c.hariUpload.splice(k, 1); else if (c.hariUpload.length < c.perMinggu) c.hariUpload.push(h); draw(); }
    else if (D.x) { grab(); if (c.rotasi.length > 1) c.rotasi.splice(+D.x, 1); draw(); } else if (D.add !== undefined) { grab(); c.rotasi.push('instagram'); draw(); }
    else if (D.save !== undefined) { grab(); msg('Menyimpan…'); try { const r = await api('/settings', c); d = r; Object.assign(c, r.settings); msg('Tersimpan.'); } catch (x) { msg('Gagal: ' + x.message, true); } }
    else if (D.gen !== undefined) { const g = el.querySelector('#sGen'); b.disabled = true; g.textContent = 'AI sedang menulis (10–30 detik)…'; try { const r = await api('/konten/buat', { tema: el.querySelector('#sTm').value }); g.textContent = r.tema + ' — tersimpan di Draf.\n\n' + r.isi; } catch (x) { g.textContent = 'Gagal: ' + x.message; } b.disabled = false; }
    else if (D.dm !== undefined) { try { mem = (await api('/memori', { aksi: 'hapus', i: +D.dm })).catatan; draw(); } catch (x) { alert(x.message); } }
  };
}

export const APPS = {
  chat: { t: 'Chat', fn: chat, flex: true }, ringkasan: { t: 'Ringkasan', fn: ringkasan }, karyawan: { t: 'Karyawan', fn: karyawan }, persetujuan: { t: 'Persetujuan', fn: persetujuan },
  draf: { t: 'Draf', fn: draf }, laporan: { t: 'Laporan', fn: laporan }, rutin: { t: 'Rutin', fn: rutin }, setelan: { t: 'Setelan', fn: setelan },
};
export const wrap = (fn, el, ctx) => guard(el, () => fn(el, ctx))();

/* Ruangan kerja untuk karakter kantor Claude dan Duet, ditebak dari KATA KUNCI FUNGSI di nama peran / channel, lalu dari judul tugasnya.
   Jalan di browser: tanpa AI, nol token. Peran atau channel baru langsung ikut aturan ini. Urutan menentukan: yang paling atas menang.
   Kata biasa cocok dari awal kata ("promo" = promosi, promosikan). Kata dengan akhiran "." harus persis satu kata ("ig." tidak cocok dengan "iga").
   Repo ini publik: tulis kata fungsi saja, jangan daftar nama channel. */
const DAFTAR = [
  ['KEUANGAN', 'uang keuang kas. kasir bayar pembayar pajak modal anggaran biaya gaji tagihan invoice untung laba rugi. omzet akuntan pembukuan finance budget'],
  ['MANAGER', 'manager manajer manajemen kepala koordinator koordinasi pimpinan direktur ceo. owner strategi jadwal penjadwal agenda kalender rencana perencana rapat laporan analis analisa insight'],
  ['MARKETING', 'promo pemasar marketing iklan ads. ig. instagram tiktok medsos sosmed sosial konten caption story feed. reels reel. video editor foto fotografer desain desainer gambar logo lookbook mockup brand branding kreatif creative kreator influencer jual jualan penjual sales kampanye campaign riset tren pasar pesaing seo. dm.'],
  ['DEVELOPMENT', 'dev. developer development kembang pengembang program pemrogram kode koding coding web website situs halaman server worker database data. bug bugs repo aplikasi app. game integrasi sambung sistem teknis teknisi teknik it. uji penguji tes. test tester qa. keamanan security api. perbaiki otomatis bot.'],
  ['OPERASIONAL', 'operasi gudang stok logistik kirim pengirim paket pesanan pemesan order produksi pabrik vendor supplier belanja pembeli pelanggan customer cs. layanan toko commerce admin'],
].map(([ruang, kata]) => [ruang, new RegExp('(?:^|[^a-z0-9])(?:' + kata.split(' ').map(k => k.endsWith('.') ? k.slice(0, -1) + '(?![a-z0-9])' : k).join('|') + ')', 'i')]);
export const RUANG_UMUM = 'OPERASIONAL';   // fungsi yang tidak dikenali
const cari = teks => { const d = DAFTAR.find(([, re]) => re.test(String(teks || ''))); return d && d[0]; };
export const ruangDari = (nama, judul) => cari(nama) || cari(judul) || RUANG_UMUM;

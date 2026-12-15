# Pemantauan Ruang Server RSDI Kendal

Aplikasi pencatatan dan dashboard kondisi ruang server **RSU Muhammadiyah Darul Istiqomah Kendal (RSDI Kendal)**.

- **Cek suhu**: 2 kali tiap hari kerja, Pagi 08.00 dan Siang 13.00 WIB.
- **Kartu Kontrol**: 18 item (A1–E2), 1 kali tiap hari kerja.
- **Ceklis keamanan**: 5 item, 1 kali per minggu.

Hari kerja adalah Senin sampai Sabtu. Minggu dan tanggal di `data/holidays.json` berstatus **Libur**: tidak dihitung terlewat dan tidak masuk hitungan kepatuhan.

| Halaman | Akses | Untuk |
| --- | --- | --- |
| `/` | Publik, tanpa PIN | Dashboard 24 jam untuk TV atau HP. Hanya menampilkan ringkasan dari server. |
| `/cek` | PIN | Form petugas: Cek Suhu, Kartu Kontrol (5 langkah A–E), dan Keamanan mingguan saat jatuh tempo. |
| `/riwayat` | PIN | Filter, detail koreksi dan susulan, ekspor CSV, kalender kepatuhan 1 tahun. |
| `/laporan` | PIN | Laporan bulanan siap cetak atau PDF. |
| `/tv` | – | Dialihkan ke `/` (alamat lama tetap jalan). |

Teknologi: Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4, Motion, Recharts, Zod, dan Vercel Blob (private). Tidak ada database lain.

## Menjalankan di komputer lokal

Butuh Node.js 22 atau lebih baru.

```bash
npm install
cp .env.example .env.local     # lalu isi CHECK_PIN, misalnya 1234
npm run dev                    # buka http://localhost:3000
```

Tanpa `BLOB_READ_WRITE_TOKEN`, isian disimpan di memori server lokal dan hilang saat server dihentikan. Mode ini hanya untuk mencoba. Di Vercel, aplikasi menolak menyimpan tanpa Blob supaya data tidak pernah hilang diam-diam.

Perintah lain:

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm test            # uji ambang, kepatuhan + libur, zona waktu, gabung seed+Blob, konflik tulis, ringkasan dari seed asli, CSV
npm run build       # build produksi
npm run seed:cek    # periksa data/seed.json, harus mencetak LOLOS
npm run seed:buat   # buat ulang data/seed.json dari scripts/generate-seed.mjs
```

## Variabel lingkungan

| Nama | Wajib | Keterangan |
| --- | --- | --- |
| `CHECK_PIN` | Ya | PIN petugas untuk `/cek`, `/riwayat`, dan `/laporan`. Hanya dicek di server. Salah 5 kali berarti dikunci 15 menit. Sesi berlaku 12 jam di cookie httpOnly. |
| `DEMO_MODE` | Tidak | `true` (bawaan) menampilkan data contoh 1 tahun dengan lencana **Data contoh** di setiap slide. Isi `false` begitu petugas mulai mengisi data nyata. Nama lama `SHOW_SEED_DATA` masih dibaca. |
| `BLOB_READ_WRITE_TOKEN` | Ya di Vercel | Diisi otomatis saat Blob store dihubungkan ke proyek. |

## Data contoh

`data/seed.json` berisi 1 tahun data contoh (15 Des 2025 sampai 16 Des 2026, jadi hari akreditasi 15 dan 16 Des ikut terisi) dengan kejadian nyata untuk diuji, misalnya:

- AC mati 10–12 Februari.
- Suhu pagi di bawah 18 °C pada 2–14 Maret.
- PLN padam pada 22 April dan 8 Oktober.
- Backup gagal 13–14 Oktober.
- MCB AC trip pada 3 November (33,2 °C, kritis).
- Disk hampir penuh 24–25 November.
- Dua hari terlewat pada 26–27 Oktober.

Cara kerjanya:

- Data contoh hanya dibaca di server (`lib/seed.ts`), tidak pernah ditulis ke Blob, dan tidak memakai operasi Blob.
- Data contoh digabung dengan data Blob. Jika id sama, data Blob yang menang.
- Selama ada data contoh, semua halaman menampilkan label **Data contoh**.
- Data contoh **tidak pernah** masuk ke `/laporan` atau ekspor CSV.
- Tanggal data contoh tidak digeser. Jika sudah lewat, dashboard menampilkan "Data sudah lama".
- Record contoh yang jamnya belum tiba (misalnya sesi siang besok) belum ditampilkan.
- Form `/cek` mengabaikan data contoh, jadi petugas tetap bisa mengisi sesi hari ini dengan data nyata. Data nyata menggantikan data contoh pada sesi yang sama.

**Mematikan data contoh di produksi.** Isi `DEMO_MODE=false` di **Settings → Environment Variables** di Vercel, lalu redeploy. Dashboard, riwayat, dan form langsung hanya memakai data Blob.

**Membuat ulang data contoh.** File `data/seed.json`, `data/holidays.json`, dan kedua script di `scripts/` berasal dari paket data dan sebaiknya tidak diubah. Jika memang perlu dibuat ulang:

1. Jalankan `npm run seed:buat` (rentang 365 hari sampai kemarin), atau perpanjang tanpa mengubah tanggal lama, misalnya `node scripts/generate-seed.mjs --start=2025-12-15 --end=2026-12-16`. Isi tiap tanggal selalu sama untuk tanggal dan benih yang sama.
2. Jalankan `npm run seed:cek` dan pastikan hasilnya **LOLOS**.

**Mencoba waktu lain saat development.** Tambahkan `?simulasi=` ke dashboard, misalnya `/?simulasi=2026-11-03T10:00:00+07:00` (kritis) atau `/?simulasi=2026-08-17T10:00:00+07:00` (libur). Parameter ini diabaikan di produksi.

## Dashboard 24 jam (TV)

Buka `https://<domain>/` di TV, lalu tekan **F** untuk layar penuh.

**Tata letak**
- Di layar ≥1024 px, dashboard memenuhi layar tanpa scroll. Ukuran huruf mengikuti ukuran layar dan tidak pernah dikecilkan supaya isi muat. Pada 1920×1080: label 20 px, isi 24 px, suhu utama 200 px.
- Jika semua panel muat, tampil satu layar statis. Jika tidak, panel dibagi menjadi slide yang berganti otomatis, 12 detik per slide dan 18 detik untuk slide grafik (`config/slideshow.ts`).
- Slide yang berisi masalah tampil lebih dulu dan lebih lama. Banner masalah terlihat di semua slide.
- Di HP, dashboard tampil sebagai satu halaman yang bisa di-scroll.

**Kontrol**
- Gerakkan mouse untuk memunculkan tombol jeda, sebelumnya, berikutnya, dan layar penuh.
- Keyboard: **Spasi** untuk jeda (berakhir otomatis setelah 2 menit), **panah kiri/kanan** untuk pindah slide.

**Ketahanan 24 jam**
- Data diambil tiap 60 detik dari cache server. Saat internet putus, data terakhir tetap tampil dengan jamnya, lalu dicoba lagi bertahap.
- Halaman dimuat ulang pukul 03.00 WIB (hanya jika server terjangkau) dan saat ada versi baru.
- Layar dijaga tetap menyala dengan Wake Lock. Tampilan bergeser 2 px tiap 10 menit untuk mencegah burn-in.
- Pukul 21.00 sampai 05.00 WIB, tampilan memakai tema gelap yang lebih redup.

Dashboard publik tidak menerima nama petugas, isi catatan, atau detail keamanan.

**Rak server 3D (WebGL)**

Panel suhu menampilkan model rak server sederhana dengan 5 unit, yaitu kelompok Kartu Kontrol A–E. Lampu tiap unit mengikuti status: aksen untuk normal, kuning untuk waspada, merah untuk kritis. Status yang sama juga ditulis dengan ikon dan teks di sebelah rak.

- **Teknologi.** Hanya memakai `three` (lisensi MIT) dengan satu canvas untuk seluruh umur halaman.
- **Kapan dimuat.** Dimuat lewat dynamic import 1 detik setelah data pertama tampil, dan hanya di layar ≥1024 px.
- **Batas beban.** Maksimal 30 FPS, dpr maksimal 1,5, antialias mati di layar ≥1920 px. Render berhenti saat tab tidak terlihat atau saat slide tanpa rak tampil.
- **Versi statis (SVG) dipakai jika:**
  - URL memakai `?efek=off`.
  - Pengguna memilih gerak dikurangi (`prefers-reduced-motion`).
  - WebGL tidak tersedia.
  - Konteks WebGL hilang.
  - FPS halaman di bawah 30 selama 5 detik berturut-turut. Efek dimatikan otomatis, tanpa bertanya.
- **Ruang tampil.** Rak hanya memakai sisa ruang di panel. Jika ruangnya tidak cukup, rak tidak ditampilkan, sehingga jumlah slide tidak berubah.

## Membuat Blob store private dan menghubungkannya

1. Buka proyek di dashboard Vercel, lalu pilih tab **Storage**.
2. Klik **Create Database**, pilih **Blob**, lalu pilih akses **Private**. Pilih region yang dekat, misalnya Singapura (`sin1`).
3. Hubungkan store ke proyek untuk environment **Production** dan **Preview**. Vercel menambahkan `BLOB_READ_WRITE_TOKEN` secara otomatis.
4. Untuk mencoba Blob dari komputer lokal, jalankan `vercel env pull .env.local`.

Data tersimpan sebagai satu file per bulan, misalnya `checks/2026-12.json`, berisi `{ "suhu": [], "kartu": [], "keamanan": [] }`.

## Deploy ke Vercel

1. Di Vercel pilih **Add New → Project**, lalu impor repositori GitHub ini. Framework terdeteksi otomatis (Next.js); tidak perlu mengubah perintah build.
2. Isi variabel di **Settings → Environment Variables**:
   - `CHECK_PIN`: wajib, PIN petugas.
   - `DEMO_MODE`: `true` selama akreditasi (data contoh tampil dengan lencana), `false` begitu petugas mengisi data nyata.
3. Hubungkan Blob store private (lihat bagian sebelumnya), lalu klik **Deploy**.

Tanpa Blob store, dashboard tetap jalan dengan data contoh, tetapi setiap kiriman form ditolak dengan pesan jelas bahwa data belum tersimpan.

Perubahan variabel lingkungan baru berlaku setelah redeploy.

## Hemat kuota Blob

- **Tanpa `list()`.** Aplikasi tidak pernah memanggil `list()`. Nama file dihitung dari tanggal.
- **Cache server.** Hasil baca tiap bulan di-cache dengan `'use cache: remote'` dan tag `checks-YYYY-MM`, dan bertahan sampai ada input baru. Dashboard yang refresh tiap 60 detik tidak memicu operasi Blob.
- **Biaya satu kiriman form.** Satu kiriman memakai 1 baca tanpa cache, 1 tulis, lalu 1 baca untuk mengisi ulang cache bulan itu.
- **Aman untuk penulisan bersamaan.** Penulisan membaca versi terbaru, menggabungkan, lalu menulis dengan `ifMatch` (ETag), dicoba ulang maksimal 3 kali. File pertama tiap bulan dibuat tanpa izin menimpa.
- **Pesan saat gagal.** Jika Blob gagal, form menampilkan pesan jelas bahwa data **belum** tersimpan, dan isian tetap tersimpan sebagai draf di HP.

## Isi cek, susulan, dan koreksi

- **Pilih sesi.** Sesi suhu dipilih otomatis sesuai jam. Kelembapan boleh dikosongkan.
- **Kartu Kontrol.** Tidak ada nilai bawaan dan tidak ada tombol "centang semua". Item "Masalah" wajib diberi catatan. Data UPS (beban dan estimasi cadangan) boleh dikosongkan.
- **Susulan.** Isian setelah batas waktu (Pagi 11.00, Siang 16.00, Kartu 15.00, di `config/jadwal.ts`) ditandai **Susulan** dan wajib diberi alasan. Batasnya 31 hari ke belakang.
- **Koreksi.** Nilai lama tetap tercatat bersama nilai baru, petugas, waktu, dan alasan.
- **Waktu input dan draf.** Waktu input selalu diambil dari server. Draf form tersimpan di HP (localStorage) dan dipulihkan otomatis. PIN tidak pernah disimpan.

## Laporan bulanan

1. Buka `/laporan` dan pilih bulan.
2. Klik **Cetak atau simpan PDF**.

Laporan berisi 3 bagian:

1. **Checklist Suhu**, A4 tegak.
2. **Kartu Kontrol**, A4 mendatar. Hari libur ditandai blok abu-abu.
3. **Catatan Pemeriksaan**, berisi item bermasalah dengan format `tanggal | item | catatan`.

Kolom paraf dan ruang tanda tangan ("Mengetahui (Ka Unit IT)" dan "Yang Membuat (IT Support)") dibiarkan kosong untuk ditandatangani langsung. Nama pejabat bisa diisi di `config/organisasi.ts`.

## Backup CSV bulanan

Lakukan di awal tiap bulan untuk bulan sebelumnya:

1. Buka `/riwayat`.
2. Isi **Dari** dengan tanggal 1 dan **Sampai** dengan tanggal terakhir bulan lalu, lalu klik **Terapkan**.
3. Klik **Unduh CSV**. Bisa juga langsung, misalnya `https://<domain>/riwayat/csv?dari=2026-11-01&sampai=2026-11-30`.
4. Simpan file di drive bersama unit IT.

Format CSV mengikuti Excel Indonesia: pemisah titik koma, desimal koma, dan UTF-8 dengan BOM. Data contoh tidak ikut diekspor.

## Pengaturan

| File | Isi |
| --- | --- |
| `config/thresholds.ts` | Ambang suhu (normal 18–27 °C, waspada 15–32 °C), kelembapan (normal 40–60%, waspada 30–70%), cadangan UPS (waspada <30 menit, kritis <15 menit), beban UPS (waspada >70%, kritis >85%). Item bermasalah berstatus waspada, kecuali A1 dan C1 yang kritis. |
| `config/jadwal.ts` | Jam sesi, jam buka, dan batas susulan |
| `config/kartu.ts` | Teks 18 item Kartu Kontrol dan 5 item keamanan |
| `config/holidays.ts` | Membaca `data/holidays.json` |
| `config/slideshow.ts` | Durasi slide dan interval ambil data |
| `config/organisasi.ts` | Nama resmi dan nama penanda tangan laporan |

## Struktur folder

```text
app/                  halaman, server action (/cek/actions.ts), route CSV dan API ringkasan
components/dasbor/    dashboard: tata letak adaptif, slide, panel, grafik
components/cek/       form petugas
config/               ambang, jadwal, item kartu, libur, slideshow, organisasi
lib/storage.ts        SEMUA akses data: Blob, memori lokal, cache, penulisan ber-ETag, gabung seed
lib/seed.ts           data contoh (hanya server)
lib/ringkasan.ts      ringkasan publik untuk dashboard
lib/schema.ts         model data dan validasi Zod
lib/status.ts         penilaian normal/waspada/kritis
lib/compliance.ts     status sesi, libur, dan kepatuhan
lib/sesi.ts           token sesi PIN dan pembatas percobaan
lib/riwayat.ts        filter URL, baris riwayat, CSV
lib/time.ts           zona waktu WIB dan format Indonesia
data/, scripts/       data contoh dan hari libur dari paket data (jangan diubah)
public/sw.js          cache offline dashboard
public/logo-rsdi.svg  slot logo: ganti dengan logo resmi
```

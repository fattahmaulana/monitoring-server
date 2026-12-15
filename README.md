# Pemantauan Ruang Server RSDI Kendal

Aplikasi pencatatan dan dashboard kondisi ruang server **RSU Muhammadiyah Darul Istiqomah Kendal (RSDI Kendal)**.

- **Cek suhu**: 2 kali tiap hari kerja, Pagi 08.00 dan Siang 13.00 WIB.
- **Kartu Kontrol**: 18 item (A1–E2), 1 kali tiap hari kerja.
- **Ceklis keamanan**: 5 item, 1 kali per minggu.

Hari kerja adalah Senin sampai Sabtu. Minggu dan tanggal di `data/holidays.json` berstatus **Libur**: tidak dihitung terlewat dan tidak masuk hitungan kepatuhan.

Hanya ada **satu halaman**: `/`. Semua alamat lain (termasuk `/cek`, `/riwayat`, `/laporan`, dan `/tv`) dialihkan ke `/`.

- **Dashboard** publik tanpa PIN, untuk TV atau HP. Hanya menerima ringkasan dari server.
- **Isi pemeriksaan**: tombol lime di navbar membuka popup (tanpa PIN) berisi form Suhu Pagi/Siang, Kartu Kontrol 18 item, Keamanan mingguan, dan Koreksi.
- **Riwayat 1 tahun** menjadi slide kedua dashboard. Halaman laporan cetak dan ekspor CSV tidak lagi disediakan.

Teknologi: Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind CSS 4, shadcn/ui, lucide-react, Motion, Recharts, Zod, dan Vercel Blob (private). Tidak ada database lain. Daftar komponen dan lisensinya ada di [docs/LISENSI.md](docs/LISENSI.md).

## Menjalankan di komputer lokal

Butuh Node.js 22 atau lebih baru.

```bash
npm install
cp .env.example .env.local
npm run dev                    # buka http://localhost:3000
```

Tanpa `BLOB_READ_WRITE_TOKEN`, isian disimpan di memori server lokal dan hilang saat server dihentikan. Mode ini hanya untuk mencoba. Di Vercel, aplikasi menolak menyimpan tanpa Blob supaya data tidak pernah hilang diam-diam.

Perintah lain:

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm test            # uji ambang, kepatuhan + libur, zona waktu, gabung seed+Blob, konflik tulis, ringkasan dari seed asli
npm run build       # build produksi
npm run seed:cek    # periksa data/seed.json, harus mencetak LOLOS
npm run seed:buat   # buat ulang data/seed.json dari scripts/generate-seed.mjs
```

## Variabel lingkungan

| Nama | Wajib | Keterangan |
| --- | --- | --- |
| `FORM_ALLOWED_IPS` | Tidak | Daftar IP dipisah koma yang boleh mengirim form, misalnya IP publik jaringan rumah sakit. Kosong = semua IP boleh (dengan batas kiriman di bawah). |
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
- Selama `DEMO_MODE` aktif, item **Sekarang** di navbar berlencana **Contoh** (bukan **Live**).
- Tanggal data contoh tidak digeser. Jika sudah lewat, dashboard menampilkan "Data sudah lama".
- Record contoh yang jamnya belum tiba (misalnya sesi siang besok) belum ditampilkan.
- Form di panel **Isi pemeriksaan** mengabaikan data contoh, jadi petugas tetap bisa mengisi sesi hari ini dengan data nyata. Data nyata menggantikan data contoh pada sesi yang sama.

**Mematikan data contoh di produksi.** Isi `DEMO_MODE=false` di **Settings → Environment Variables** di Vercel, lalu redeploy. Dashboard, riwayat, dan form langsung hanya memakai data Blob.

**Membuat ulang data contoh.** File `data/seed.json`, `data/holidays.json`, dan kedua script di `scripts/` berasal dari paket data dan sebaiknya tidak diubah. Jika memang perlu dibuat ulang:

1. Jalankan `npm run seed:buat` (rentang 365 hari sampai kemarin), atau perpanjang tanpa mengubah tanggal lama, misalnya `node scripts/generate-seed.mjs --start=2025-12-15 --end=2026-12-16`. Isi tiap tanggal selalu sama untuk tanggal dan benih yang sama.
2. Jalankan `npm run seed:cek` dan pastikan hasilnya **LOLOS**.

**Mencoba waktu lain saat development.** Tambahkan `?simulasi=` ke dashboard, misalnya `/?simulasi=2026-11-03T10:00:00+07:00` (kritis) atau `/?simulasi=2026-08-17T10:00:00+07:00` (libur). Parameter ini diabaikan di produksi.

## Dashboard 24 jam (TV)

Buka `https://<domain>/` di TV, lalu tekan **F** untuk layar penuh.

**Tata letak (layar ≥1280 px: TV dan laptop)**
- Satu layar 100% tinggi, tanpa scroll. Grid 12 kolom × 6 baris, jarak 12 px, tepi 24 px, navbar 56 px (pada 1920×1080). Ukuran ikut membesar di TV 4K.
- **Slide 1, Sekarang**, tiga tingkat:
  - Tingkat 1 (dominan, angka 48–60 px): Pemeriksaan hari ini (5 kolom, 2 baris), Suhu ruang, Kelembapan, UPS beban. Tiap kartu angka punya bar 8 pemeriksaan terakhir dan perubahan dibanding sebelumnya.
  - Tingkat 2: grafik suhu dan kelembapan (8 kolom, rentang 7H/30H/3B/1T, garis abu = periode sebelumnya) dan Kejadian terbaru (4 kolom, dengan keadaan kosong yang jelas).
  - Tingkat 3 (kecil, padat, aksen diredam ±65%): Kartu Kontrol per kelompok, Kepatuhan 8 minggu, Ringkasan 30 hari (suhu tertinggi, rata-rata kelembapan, pemeriksaan terisi/wajib, terlewat), Kecepatan internet.
- **Slide 2, Riwayat:** **Log pemeriksaan** sebagai pusat (9 kolom) dan keamanan mingguan di sampingnya. Grafik 12 bulan dan heatmap 26 minggu sudah dihapus dari Riwayat.
- **Pindah slide otomatis:** tiap 10 detik (Sekarang lalu Riwayat, bergantian). Gerak kursor, klik, atau tombol keyboard menjeda 30 detik. Saat peringatan aktif, layar tetap di Sekarang. Ubah di konstanta `DURASI` (satu angka per slide) pada `components/dasbor/dasbor.tsx`.
- **Tablet (768–1279 px):** 2 kolom, scroll biasa. **HP (<768 px):** 1 kolom. Urutan sama dengan prioritas di atas.
- **Kecepatan internet** (kartu kecil kanan bawah): uji unduh 2 MB dari browser dashboard ke server ini lewat `/api/speedtest` (byte acak, tanpa data apa pun) plus latensi. Diulang tiap 15 menit (±190 MB/hari per layar), tombol uji ulang manual. Penilaian: ≥25 Mbps Cepat, ≥10 Cukup, di bawahnya Lambat. Ini mengukur koneksi layar ke Vercel, bukan jaringan server ruang server; upload tidak diukur dan akurasinya turun di atas ±200 Mbps. Tidak mempengaruhi status waspada/kritis.
- **Navbar notch** (satu-satunya header, 56 px): logo RSDI Kendal (PNG transparan, tanpa kotak) di kiri, notch hitam di tengah berisi **Sekarang** dan **Riwayat**, dan pulau kanan berisi jam WIB, tombol tema, dan **Isi pemeriksaan**. Item navbar mengikuti slide; klik item memindah slide dan menjeda 30 detik. Di HP: menu laci dengan **Isi pemeriksaan** paling atas.
- **Animasi notch** (gaya Dynamic Island): tepi atas rata dengan lengkung melebar di kiri dan kanan. Awalnya hanya mata. Tiap slide berpindah (otomatis atau klik), notch melebar dengan pegas halus selama 4 detik, nama slide muncul huruf demi huruf (kabur lalu jelas) seperti animasi sambutan, penanda lime bergeser ke slide baru, lalu notch mengecil lagi jadi mata. Arahkan kursor, sentuh, atau fokus dengan keyboard untuk melebarkannya kapan saja. Dengan *reduced motion* tanpa animasi huruf dan pegas. Di HP notch tetap hanya mata (navigasi lewat menu).
- **Mata di notch** hanya hiasan (`aria-hidden`): mengikuti kursor, melirik tiap ±10 detik di TV, berkedip acak. Waspada: kelopak setengah turun dan cincin oranye tipis. Kritis: mata melebar dan cincin merah, satu denyut saat berubah. Popup terbuka: melihat ke bawah. Setelah simpan: menyipit senang 1,2 detik. Dengan *reduced motion* mata diam.
- **Tanpa banner.** Saat waspada atau kritis **dari isian petugas**, hanya kartu yang terdampak diberi garis tipis warna status, ikon, dan label (mis. "Waspada +7,3 °C vs kemarin"). Di navbar muncul lencana kecil "⚠ n"; klik untuk melihat daftar peringatan.
- **Tampilan tenang.** Data contoh tidak pernah memicu peringatan (tanpa garis status, tanpa warna oranye/merah, tidak masuk daftar kejadian). Riwayat ditampilkan netral: daftar kejadian tanpa warna status, ringkasan 30 hari tanpa kata status, dan grafik tanpa penanda oranye/merah di titik lama. Peringatan hanya muncul untuk isian petugas terbaru yang bermasalah.
- Isi tiap kartu diukur. Jika ada yang tidak muat di tempatnya, kartu itu dipindah ke slide berikutnya, bukan dipotong atau di-scroll.

**Pergantian slide**
- Pindah otomatis tiap 10 detik. Slide aktif ditandai di notch.
- Ada status waspada atau kritis dari isian petugas: dashboard **terkunci di slide 1** sampai pulih.
- Gerakan mouse atau sentuhan menjeda 30 detik. Slide juga berhenti selama popup Isi pemeriksaan terbuka.
- Keyboard: **panah kiri/kanan** untuk pindah slide, **F** untuk layar penuh.

**Tema**
- Hitam dan lime. Gelap sebagai utama, terang sebagai opsi (tombol matahari/bulan di navbar, diingat di perangkat).
- Pukul 21.00 sampai 04.59 WIB tema gelap dibuat lebih redup: aksen turun sekitar 20 % dan teks utama #C9C9CC.
- Satu aksen lime, satu abu, dan warna status (oranye waspada, merah kritis) hanya untuk masalah.
- Lime dan oranye sulit dibedakan oleh pengguna buta warna merah-hijau. Karena itu status selalu ditulis dengan ikon dan kata, tidak pernah warna saja.
- Kontras: teks ≥4,5:1, teks utama ≥7:1, diuji untuk ketiga tema. Huruf Geist; label kecil Geist Mono huruf besar.

**Ketahanan 24 jam**
- Data diambil tiap 60 detik dari cache server. Saat internet putus, data terakhir tetap tampil dan ikon **Terputus** muncul di navbar; pengambilan dicoba lagi bertahap.
- Halaman dimuat ulang pukul 03.00 WIB (hanya jika server terjangkau) dan saat ada versi baru.
- Layar dijaga tetap menyala dengan Wake Lock. Tampilan bergeser 2 px tiap 10 menit untuk mencegah burn-in.

Ringkasan dashboard (`/api/ringkasan`) tidak berisi nama petugas, isi catatan, atau rincian item keamanan. Form juga tidak menerima nama petugas atau catatan dari server.

**Log pemeriksaan (tab Riwayat)**
- Mode **Mingguan** (linimasa per hari Sen–Min, terbaru di atas, hari libur ditandai), **Bulanan** (ringkasan per minggu: jumlah, % kepatuhan, temuan; bisa dibuka), **Tahunan** (per bulan: kepatuhan, rata-rata suhu dan kelembapan, jumlah kejadian; klik bulan untuk ke Bulanan).
- Navigasi periode ‹ ›, pemilih bulan/tahun, filter petugas, sesi, status (Selesai, Terlewat, Ada catatan), dan cari di catatan.
- Tiap entri: jam, sesi, petugas, nilai (suhu, RH, UPS), status 5 kelompok Kartu Kontrol, catatan, tanda **Ada temuan**, tingkat (Info / Perlu tindak lanjut), dan kategori.
- Kepala log menampilkan hitungan periode: selesai, terlewat, kepatuhan, dan ada temuan.
- Ekspor **CSV** dan **PDF** untuk periode dan filter yang dipilih. PDF berupa laporan A4 lanskap: kop dengan logo, ringkasan, tabel per hari (jam, sesi, status, petugas, nilai dan Kartu Kontrol, catatan, temuan) dengan baris temuan diberi latar, tanpa kolom tanda tangan. Di dialog cetak pilih "Simpan sebagai PDF". Entri **Contoh** tidak ikut diekspor.
- Data disimpan di file bulanan Blob yang sama (tanpa tabel baru). Form "Isi pemeriksaan" punya kolom **Catatan**, lalu **Kategori temuan** dan **Tingkat** muncul setelah catatan ditulis. Entri baru langsung tampil di log.
- **Privasi:** log menampilkan nama petugas dan catatan kepada siapa pun yang membuka dashboard (atas permintaan). Server action `muatLog` hanya dijaga pemeriksaan Origin dan `FORM_ALLOWED_IPS`. Isi `FORM_ALLOWED_IPS` jika dashboard bisa diakses dari luar jaringan rumah sakit.

**Tema**
- Mengikuti `prefers-color-scheme` perangkat sampai dipilih lewat tombol matahari/bulan di navbar; pilihan diingat di perangkat.
- Mode terang monokrom: latar #F5F5F5, kartu putih bergaris #E5E5E5, teks #0A0A0A / #525252, tombol utama hitam. Warna hanya untuk status (#2F7D00 selesai/normal, #B45309 waspada, #B91C1C kritis), selalu disertai ikon atau teks. Semua warna lewat token CSS di `app/globals.css`.

## Membuat Blob store private dan menghubungkannya

1. Buka proyek di dashboard Vercel, lalu pilih tab **Storage**.
2. Klik **Create Database**, pilih **Blob**, lalu pilih akses **Private**. Pilih region yang dekat, misalnya Singapura (`sin1`).
3. Hubungkan store ke proyek untuk environment **Production** dan **Preview**. Vercel menambahkan `BLOB_READ_WRITE_TOKEN` secara otomatis.
4. Untuk mencoba Blob dari komputer lokal, jalankan `vercel env pull .env.local`.

Data tersimpan sebagai satu file per bulan, misalnya `checks/2026-12.json`, berisi `{ "suhu": [], "kartu": [], "keamanan": [] }`.

## Deploy ke Vercel

1. Di Vercel pilih **Add New → Project**, lalu impor repositori GitHub ini. Framework terdeteksi otomatis (Next.js); tidak perlu mengubah perintah build.
2. Isi variabel di **Settings → Environment Variables**:
   - `FORM_ALLOWED_IPS`: opsional, batasi pengirim form ke IP jaringan rumah sakit.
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

## Isi pemeriksaan, susulan, dan koreksi

1. Klik **Isi pemeriksaan** di navbar. Tidak ada PIN. Di layar ≥768 px terbuka dialog (lebar maks. 720 px); di HP laci dari bawah.
2. Pilih salah satu dari tiga pilihan besar: **Suhu**, **Kartu Kontrol**, **Keamanan mingguan**. Pilihan awal mengikuti jam (sebelum 13.00 Suhu Pagi, sesudahnya Suhu Siang) dan melewati yang sudah diisi. Baris **Hari ini** menunjukkan Pagi, Siang, dan Kartu Kontrol.
3. Simpan. Muncul layar **Tersimpan pukul HH.MM** (menutup sendiri 4 detik), notifikasi dengan tombol **Batalkan** selama 30 detik, dan dashboard langsung diperbarui.

- **Suhu.** Tanggal hari ini terkunci; **Isi susulan tanggal lain** membuka pilihan tanggal dan alasan wajib. Tombol −/+ 0,1 mulai dari nilai terakhir sesi yang sama. Rentang suhu 10–45 °C, kelembapan 0–100 %. Nilai kritis harus dikonfirmasi ("Suhu 33,2 °C tergolong kritis. Sudah benar?").
- **Kartu Kontrol.** Akordeon A–E, satu kelompok terbuka, penghitung "3 dari 5 kelompok selesai". Semua item mulai "Belum dicek". **Tandai kelompok ini normal** hanya mengisi item yang belum dicek. Tombol simpan aktif setelah 18 item dinilai; item **Bermasalah** wajib bercatatan. Data UPS boleh kosong.
- **Sudah diisi.** Sesi yang sudah diisi menampilkan "Pagi sudah diisi pukul 08.12" dengan tombol **Koreksi**. Koreksi tidak menghapus: nilai lama, nilai baru, petugas, waktu, dan alasan tercatat di riwayat koreksi.
- **Susulan.** Isian setelah batas waktu (Pagi 11.00, Siang 16.00, Kartu 15.00, di `config/jadwal.ts`) ditandai **Susulan** dan wajib diberi alasan. Batasnya 31 hari ke belakang.
- **Form ringkas.** Satu baris pilihan (Suhu Pagi, Suhu Siang, Kartu Kontrol, Keamanan) dengan status tiap pilihan; yang pertama belum terisi dipilih otomatis. Catatan dan kategori temuan tersembunyi di balik **Tambah catatan**. Nama petugas yang sudah diingat tampil satu baris dengan tombol Ubah. Latar belakang popup diburamkan.
- **Draf dan nama.** Draf tersimpan otomatis di perangkat (localStorage) dan kembali saat popup dibuka lagi. Nama petugas diingat di perangkat itu. Waktu input selalu dari server.
- **Menutup.** Esc dan tombol X selalu menutup; klik di luar hanya menutup jika form kosong. Popup menutup sendiri setelah 3 menit tanpa aktivitas.

**Pengaman tanpa PIN**
- Validasi Zod di server, body maksimal 8 KB, tanggal masa depan ditolak, waktu input diisi server.
- Header `Origin` wajib dan harus sama dengan host; kolom jebakan tersembunyi untuk bot.
- Batas per IP: 10 kiriman per menit dan 60 per jam (di memori satu instance server).
- Batas global 40 isian per hari, dihitung dari data tersimpan: "Batas harian tercapai. Hubungi admin."
- Hanya menambah: tidak ada hapus atau timpa dari tampilan publik. Satu-satunya pengecualian adalah **Batalkan** dalam 30 detik untuk isian baru, dari perangkat yang menyimpan (token sekali pakai; server hanya menyimpan hash-nya).
- `FORM_ALLOWED_IPS` opsional untuk membatasi ke jaringan rumah sakit.
- Nama petugas tidak pernah dikirim dari server ke browser. Data contoh tidak pernah masuk laporan resmi.

## Pengaturan

| File | Isi |
| --- | --- |
| `config/thresholds.ts` | Ambang suhu (normal 18–27 °C, waspada 15–32 °C), kelembapan (normal 40–60%, waspada 30–70%), cadangan UPS (waspada <30 menit, kritis <15 menit), beban UPS (waspada >70%, kritis >85%), dan kepatuhan. Item bermasalah berstatus waspada, kecuali A1 dan C1 yang kritis. |
| `config/jadwal.ts` | Jam sesi, jam buka, dan batas susulan |
| `config/kartu.ts` | Teks 18 item Kartu Kontrol dan 5 item keamanan |
| `config/holidays.ts` | Membaca `data/holidays.json` |

## Struktur folder

```text
app/page.tsx          satu-satunya halaman
app/aksi.ts           server action: data form, simpan isian, batalkan
app/api/ringkasan/    API ringkasan publik untuk dashboard
proxy.ts              semua path lain diarahkan ke "/"
components/ui/        komponen shadcn/ui dan notch-nav.tsx
components/dasbor/    dashboard: slide, kartu bento, grafik, mata notch, popup Isi pemeriksaan
components/cek/       form petugas (dipakai di popup)
config/               ambang, jadwal, item kartu, libur
lib/storage.ts        SEMUA akses data: Blob, memori lokal, cache, penulisan ber-ETag, gabung seed
lib/seed.ts           data contoh (hanya server)
lib/ringkasan.ts      ringkasan publik untuk dashboard
lib/schema.ts         model data dan validasi Zod
lib/status.ts         penilaian normal/waspada/kritis
lib/compliance.ts     status sesi, libur, dan kepatuhan
lib/jaga.ts           pengaman form: Origin, batas per IP, daftar IP
lib/time.ts           zona waktu WIB dan format Indonesia
data/, scripts/       data contoh dan hari libur dari paket data (jangan diubah)
docs/LISENSI.md       daftar komponen dan lisensi
public/sw.js          cache offline dashboard
```

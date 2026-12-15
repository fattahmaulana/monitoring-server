# PROMPT 2: REVISI FORMULIR RSDI, DASHBOARD 24 JAM, DAN DATA CONTOH

Ini lanjutan Prompt 1. Bagian di sini menggantikan bagian Prompt 1 yang bertentangan.
Bagian Prompt 1 yang tidak disebut tetap berlaku: teknologi, desain, aturan Vercel Blob, dan kualitas.
Jika kode sudah ada, ubah kode itu. Jangan tulis ulang dari nol tanpa alasan.

## 1. FILE YANG SUDAH SAYA SEDIAKAN
Di folder proyek sudah ada:
- data/seed.json: data contoh 365 hari, 15 Des 2025 sampai 14 Des 2026
- data/holidays.json: libur nasional dan cuti bersama
- scripts/generate-seed.mjs: pembuat seed.json
- scripts/validate-seed.mjs: pemeriksa seed.json

Aturan:
- Jangan ubah atau buat ulang file itu. Jangan ganti dengan data buatan sendiri.
- Jalankan node scripts/validate-seed.mjs. Hasilnya harus LOLOS.
- Tambahkan skrip npm "seed:buat" dan "seed:cek".
- File .mjs ini menggantikan rencana scripts/generate-seed.ts di Prompt 1.
- Buat config/holidays.ts yang membaca data/holidays.json.
- Baca seed.json hanya di server lewat lib/seed.ts. Jangan impor ke kode klien.

Bentuk seed.json: { meta, suhu[], kartu[], keamanan[] }. Semua record bertanda sumber "contoh".

Isi yang sengaja dibuat untuk menguji tampilan:
- 10 sampai 12 Feb 2026: AC mati, suhu naik sampai 30,4 °C, lalu pulih
- 2 sampai 14 Mar 2026: AC disetel dingin, suhu pagi di bawah 18 °C (waspada)
- 14 Apr: internet terganggu karena ISP
- 22 Apr: PLN padam siang, UPS menahan beban
- 17 sampai 19 Sep: UPS hanya bertahan sekitar 20 menit, baterai diganti 20 Sep
- 8 Okt: PLN padam malam, UPS habis, server mati
- 13 sampai 14 Okt: auto backup gagal
- 3 Nov: MCB AC trip, suhu pagi 33,2 °C (kritis)
- 24 sampai 25 Nov: disk data hampir penuh
- 26 dan 27 Okt: tidak ada isian suhu dan Kartu Kontrol (contoh dua hari terlewat berturut-turut)
- Sekitar 4 persen sesi terlewat, 3 koreksi isian, dan beberapa isian susulan

Cara memakai data contoh:
- SHOW_SEED_DATA=true sebagai bawaan. Jika false, abaikan seed sepenuhnya.
- Gabungkan seed dengan data Blob di server. Jika id sama, data Blob menang.
- Selama ada record contoh yang tampil, pasang label "Data contoh" yang jelas di semua halaman.
- Record contoh tidak boleh masuk /laporan dan ekspor CSV.
- Seed tidak ditulis ke Blob dan tidak memakai operasi Blob.
- Jangan menggeser tanggal seed agar tampak terbaru. Jika data sudah lama, tampilkan status "data lama".

## 2. IDENTITAS DAN JADWAL
Nama resmi: RSU Muhammadiyah Darul Istiqomah Kendal. Singkatan: RSDI Kendal.
- Cek suhu dan kelembapan: Pagi 08.00 dan Siang 13.00. Ganti jadwal 3 sesi di Prompt 1.
- Kartu Kontrol 18 item: satu kali per hari kerja.
- Hari kerja: Senin sampai Sabtu.
- Minggu dan tanggal di holidays.json berstatus "Libur". Tidak dihitung terlewat dan tidak mengurangi kepatuhan.
- Hitung nama hari dari tanggal. Jangan mengetiknya manual.
- Tolak tanggal yang belum terjadi dan tanggal yang tidak ada.
- Batas terlewat di config/jadwal.ts: Pagi 11.00, Siang 16.00, Kartu 15.00. Mudah diubah.
- Ceklis keamanan: satu kali per minggu, pada hari kerja pertama.

## 3. MODEL DATA (ganti CheckRecord di Prompt 1)
Gunakan Zod. Bentuknya sama dengan seed.json.

```ts
type Sesi = "pagi" | "siang";
type Koreksi = {
  waktu: string; petugas: string; alasan: string;
  nilaiLama: { suhu?: number; kelembapan?: number };
  nilaiBaru: { suhu?: number; kelembapan?: number };
};
type SuhuRecord = {
  id: string;            // "2026-02-10_pagi"
  tanggal: string;       // "2026-02-10"
  sesi: Sesi;
  suhu: number;          // °C
  kelembapan?: number;   // %RH, opsional
  petugas: string;
  waktuInput: string;    // ISO +07:00, dari server
  keterangan?: string;
  susulan?: boolean; alasanSusulan?: string;
  koreksi?: Koreksi[];
  sumber: "contoh" | "petugas";
};
type KartuKontrolRecord = {
  id: string;            // "2026-02-10"
  tanggal: string; petugas: string; waktuInput: string;
  items: Record<KodeItem, "normal" | "masalah">;
  catatan: Partial<Record<KodeItem, string>>;   // wajib untuk item masalah
  catatanUmum?: string;
  ups?: { bebanPersen: number; estimasiCadanganMenit: number };  // opsional
  susulan?: boolean; alasanSusulan?: string;
  koreksi?: Koreksi[];
  sumber: "contoh" | "petugas";
};
type KeamananRecord = {
  id: string;            // "2026-W19"
  mingguMulai: string;   // tanggal Senin
  tanggal: string; petugas: string; waktuInput: string;
  items: Record<"pintuTerkunci" | "rakTerkunci" | "stikerTerpasang" | "cctvBerfungsi" | "atasRakBersih", "baik" | "masalah">;
  catatan: Record<string, string>;
  catatanUmum?: string;
  sumber: "contoh" | "petugas";
};
```
Penyimpanan Blob tetap satu file per bulan, checks/2026-12.json, berisi { suhu, kartu, keamanan }.

## 4. 18 ITEM KARTU KONTROL
A. Semua Server
- A1 Server hidup sesuai jam operasional
- A2 Tidak ada lampu indikator warning yang hidup
- A3 Tidak ada warning atau error di Event Viewer (application, security, system)
- A4 Kapasitas harddisk memadai

B. Switch Hub, Router, dan Internet
- B1 Kabel LAN terpasang rapi ke switch dan router
- B2 Switch menyala normal
- B3 Router menyala normal
- B4 Modem sumber internet menyala normal
- B5 Router dapat diakses melalui aplikasi

C. Aplikasi dan Backup Database
- C1 SIMRS dapat dibuka normal
- C2 Auto backup database bekerja baik
- C3 Server dapat mengakses internet
- C4 Semua aplikasi di server dapat diakses

D. UPS dan Stabilizer
- D1 Lampu indikator UPS normal
- D2 UPS bertahan lebih dari 30 menit
- D3 Lampu indikator stabilizer normal

E. Kelistrikan dan AC
- E1 Semua perangkat di ruang server menyala baik
- E2 AC bekerja baik

Aturan:
- Pilihan "Normal" selalu berarti kondisi baik, termasuk A2 dan A3.
- Formulir kertas memberi tanda X di A2 dan A3 setiap hari karena jawabannya "tidak ada". Di aplikasi, "Normal" berarti tidak ada warning.
- "Masalah" wajib disertai catatan. Format di laporan: tanggal | kode item | catatan.
- Tanpa nilai awal. Jangan sediakan tombol "Centang semua".
- Persen beban UPS dan estimasi cadangan (menit) bersifat opsional. Jika kosong, sembunyikan grafiknya.

Ceklis keamanan mingguan: pintu terkunci, rak terkunci, stiker "Akses Terbatas" terpasang, CCTV berfungsi, atas rak bersih.

## 5. AMBANG BATAS (ganti bagian UPS di Prompt 1)
Simpan di config/thresholds.ts.
- Suhu: normal 18 sampai 27 °C. Waspada 15 sampai <18 atau >27 sampai 32. Kritis <15 atau >32.
- Kelembapan: normal 40 sampai 60 persen. Waspada 30 sampai <40 atau >60 sampai 70. Kritis <30 atau >70.
- Estimasi cadangan UPS: waspada <30 menit, kritis <15 menit.
- Beban UPS: waspada >70 persen, kritis >85 persen.
- Item Kartu Kontrol bermasalah: waspada. Kritis jika A1 atau C1 bermasalah. Daftar item kritis ada di config.
- Status ruangan adalah yang terburuk dari semua sumber di atas.
- Status selalu memakai warna, ikon, dan teks.

## 6. AKSES
- "/" langsung menampilkan dashboard. Tanpa PIN, login, atau klik awal.
- "/tv" dialihkan ke "/".
- /cek, /riwayat, dan /laporan memakai CHECK_PIN. Periksa di server. Batasi percobaan. Sesi di cookie httpOnly.
- Dashboard publik hanya menerima ringkasan dari server. Jangan kirim nama petugas, isi catatan, atau detail keamanan ke browser.
- Kejadian di dashboard ditulis sebagai label item dan status, misalnya "E2 AC bekerja baik: bermasalah". Tanpa isi catatan.
- Keamanan mingguan di dashboard hanya "sudah diperiksa" atau "belum diperiksa".
- Pasang noindex di semua halaman.

## 7. HALAMAN
/cek:
- Pilihan "Cek Suhu" dan "Kartu Kontrol". Ceklis keamanan muncul sebagai pilihan ketiga saat jatuh tempo.
- Sesi terpilih otomatis menurut jam. Kelembapan boleh dikosongkan.
- Kartu Kontrol dibagi 5 langkah, A sampai E.
- Draf form disimpan di localStorage dan dipulihkan jika internet putus. Jangan simpan PIN.
- Isian susulan wajib memakai alasan dan diberi label "Susulan".
- Koreksi menyimpan nilai lama, nilai baru, petugas, waktu, dan alasan.
- Waktu input diambil dari server. Petugas tidak bisa mengubahnya.

/riwayat: tabel dengan filter tanggal, petugas, jenis, dan status. Detail koreksi dan susulan. Ekspor CSV. Kalender kepatuhan 1 tahun. Simpan filter di URL.

/laporan: pilih bulan, lalu cetak atau simpan PDF lewat tampilan cetak browser.
1. Checklist Suhu Ruangan Server: A4 tegak. Kolom No, Hari, Tanggal, Pagi (08.00), Siang (13.00), Ket, Paraf Petugas.
2. Kartu Kontrol Server dan Jaringan: A4 mendatar. Kolom sesuai jumlah hari bulan itu. Hari libur diberi blok abu.
3. Catatan Pemeriksaan: terisi otomatis dari item bermasalah dengan format tanggal | item | catatan.
- Beri ruang tanda tangan kosong: Mengetahui (Ka Unit IT) dan Yang Membuat (IT Support). Nama diatur di config/organisasi.ts.
- Jangan membuat tanda tangan tiruan.
- Data contoh tidak ikut tercetak.

## 8. DASHBOARD 24 JAM DAN SLIDESHOW OTOMATIS
Tata letak:
- Layar 1024px ke atas: satu layar penuh 100dvh, tanpa scroll.
- Ukur ruang dengan ResizeObserver. Jika semua panel muat pada ukuran huruf minimum, tampilkan satu layar diam.
- Jika tidak muat, bagi panel menjadi beberapa slide dan putar otomatis.
- Jangan mengecilkan huruf agar muat. Jangan memotong isi panel.
- Huruf minimum di 1920x1080: label 20px, isi 24px, suhu utama 200px.
- Hitung ulang saat ukuran layar berubah, tanpa kedipan.
- HP: scroll biasa tanpa slideshow.
- Bilah tetap di semua slide: RSDI Kendal, jam, suhu terakhir, status, dan waktu data terakhir.

Urutan slide:
1. Kondisi sekarang: suhu besar, kelembapan, status ruangan
2. Kartu Kontrol hari ini: 18 item dalam kelompok A sampai E, dan status sesi suhu
3. UPS, stabilizer, AC, SIMRS, dan auto backup
4. Grafik suhu dan kelembapan 30 hari, dua panel dengan sumbu waktu sama
5. Tren 1 tahun, kalender kepatuhan, dan kejadian terakhir
Gabungkan slide jika layar cukup besar.

Pemutaran:
- 12 detik per slide. Slide grafik 18 detik. Atur di config/slideshow.ts.
- Jika ada masalah, tampilkan slide terkait lebih dulu dan lebih lama.
- Banner masalah tetap terlihat di semua slide.
- Gerakan mouse memunculkan kontrol: jeda, sebelum, berikut, layar penuh. Kontrol hilang setelah 3 detik. Jeda berakhir otomatis setelah 2 menit.

## 9. ANIMASI
Satu gaya gerak untuk seluruh dashboard: presisi, seperti alat ukur.
- Perpindahan slide 900 ms. Panel lama keluar berurutan, lalu panel baru masuk dengan clip-path dan geser 32px. Jeda antarpanel 60 ms.
- Elemen yang ada di dua slide berpindah posisi dengan layoutId dari Motion. Angka suhu besar mengecil menuju bilah atas.
- Digit suhu bergulir satu per satu seperti meter.
- Garis grafik tergambar dari kiri ke kanan selama 1,4 detik. Area batas normal muncul lebih dulu. Titik terakhir muncul paling akhir.
- 18 item terisi berurutan menurut kelompok. Tanda centang tergambar.
- Kalender 1 tahun terisi per minggu, maksimal 1,2 detik.
- Data baru: hanya angka yang berubah yang bergerak.
- Status berubah: warna menyapu dari panel penyebab ke bilah status, 700 ms.
- Garis progres slide berjalan sesuai durasi.
- Easing cubic-bezier(0.22, 1, 0.36, 1). Animasikan hanya transform, opacity, clip-path, dan stroke SVG.
- Hormati prefers-reduced-motion: ganti semua gerak dengan fade pendek.
- Dilarang: partikel, confetti, putaran 3D, glow berdenyut, gradien bergerak, efek ketik.

## 10. TAHAN MENYALA 24 JAM
- Ambil data tiap 60 detik dari cache server, bukan langsung dari Blob.
- Jika internet putus, tahan data terakhir dan tulis waktunya. Coba lagi bertahap dan pulih sendiri.
- Simpan data terakhir di localStorage untuk menghadapi reload saat offline.
- Ganti hari otomatis pukul 00.00 WIB, termasuk status libur.
- Muat ulang halaman pukul 03.00 WIB hanya jika server bisa dijangkau.
- Jika versi baru sudah dideploy, muat ulang di antara dua slide.
- Aktifkan Wake Lock dan minta ulang saat halaman kembali terlihat.
- Geser seluruh tampilan 2px tiap 10 menit untuk mengurangi risiko burn-in.
- Pukul 21.00 sampai 05.00 WIB pakai tema gelap yang lebih redup.
- Bersihkan timer, listener, dan animasi saat slide berganti.
- Jika satu panel error, panel lain tetap berjalan.

## 11. PENGUJIAN WAJIB
- Uji dengan seed.json asli. Pastikan tiap kejadian di bagian 1 tampil benar: status, banner, grafik, dan slide.
- Uji 1366x768, 1920x1080, 3840x2160, dan HP 390x844.
- Jalankan 200 pergantian slide. Pastikan memori tidak terus naik.
- Matikan internet 5 menit lalu pastikan dashboard pulih sendiri.
- Simulasikan ganti hari, Minggu, libur (17 Agustus), dan status kritis.
- Uji fungsi: ambang batas, kepatuhan tanpa menghitung hari libur, zona waktu, penggabungan seed dengan data Blob, dan konflik penulisan.
- Ambil screenshot tiap perpindahan slide. Perbaiki yang patah.

## 12. HASIL AKHIR
- .env.example: CHECK_PIN dan SHOW_SEED_DATA
- README bahasa Indonesia: cara memakai data contoh, mematikannya saat produksi (SHOW_SEED_DATA=false), cara membuat ulang seed, dan backup CSV bulanan
- Satu ringkasan pendek: apa yang sudah jalan, apa yang belum, dan apa yang perlu saya putuskan

Kerjakan sampai selesai tanpa menunggu persetujuan di tiap langkah.

#!/usr/bin/env node
// Generator data contoh Dashboard Ruang Server RSDI Kendal.
// Hasil: data/seed.json (365 hari). Semua isinya DATA CONTOH, bukan data resmi.
//
// Jalankan:  node scripts/generate-seed.mjs
// Opsi:      --end=2026-12-14   tanggal terakhir (bawaan: kemarin, WIB)
//            --seed=teks        benih acak (bawaan: rsdi-kendal-2026)
//
// Isi satu hari tidak bergantung pada tanggal lain. Tanggal yang sama
// dan benih yang sama selalu menghasilkan angka yang sama.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const i = a.indexOf('=');
      return i < 0 ? [a.slice(2), 'true'] : [a.slice(2, i), a.slice(i + 1)];
    })
);

const SEED = args.seed ?? 'rsdi-kendal-2026';

// ---------- tanggal ----------
const DAY = 86400000;
const toMs = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const fmt = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (s, n) => fmt(toMs(s) + n * DAY);
const dow = (s) => new Date(toMs(s)).getUTCDay(); // 0 = Minggu
const doy = (s) => {
  const y = new Date(toMs(s)).getUTCFullYear();
  return Math.floor((toMs(s) - Date.UTC(y, 0, 0)) / DAY);
};

const wibToday = fmt(Date.now() + 7 * 3600e3);
const END = args.end ?? addDays(wibToday, -1);
const START = args.start ?? addDays(END, -364);

// ---------- angka acak ----------
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rngFor(key) {
  let a = hash(SEED + '|' + key);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r) => {
  const u = 1 - r();
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const round1 = (x) => Math.round(x * 10) / 10;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const pad = (n) => String(n).padStart(2, '0');
// waktu dari menit sejak 00.00
const iso = (tgl, menit, detik = 0) =>
  `${tgl}T${pad(Math.floor(menit / 60))}:${pad(menit % 60)}:${pad(detik)}+07:00`;
const acakMenit = (r, dari, sampai) => Math.floor(dari + r() * (sampai - dari));

// ---------- libur ----------
const libur = new Map(
  JSON.parse(readFileSync(resolve(root, 'data/holidays.json'), 'utf8')).hari.map((h) => [h.tanggal, h.nama])
);
const hariKerja = (tgl) => dow(tgl) !== 0 && !libur.has(tgl);

// ---------- 18 item Kartu Kontrol ----------
const KODE = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'B5', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'E1', 'E2'];

const MASALAH_KECIL = [
  ['B1', 'Kabel LAN ke switch longgar. Sudah dipasang ulang dan dirapikan.'],
  ['E1', 'Satu perangkat tidak menyala karena colokan longgar. Sudah dipasang ulang.'],
  ['C4', 'Satu aplikasi lambat dibuka. Layanan dimulai ulang, kembali normal.'],
  ['B5', 'Router sulit diakses lewat aplikasi. Normal setelah koneksi diulang.'],
  ['A3', 'Event Viewer menampilkan satu peringatan layanan. Sudah diperiksa, tidak berdampak.']
];

const ALASAN_SUSULAN = [
  'Lupa mengisi saat jam cek. Diisi setelah pekerjaan lain selesai.',
  'Petugas dipanggil ke ruang rawat, pengisian menyusul.',
  'Halaman form tidak bisa dibuka saat jam cek. Diisi menyusul.'
];

// ---------- kejadian gangguan (tetap, mudah dicari saat uji) ----------
// suhu: isi sesi yang diganti. kartu: jam isi, item bermasalah, UPS, catatan umum.
const KEJADIAN = {
  // 1. AC mati, tiga hari sampai pulih
  '2026-02-10': {
    suhu: { siang: { suhu: 28.9, kelembapan: 45, ket: 'AC mati sekitar 11.30. Teknisi dihubungi. Kipas portable dipasang.' } },
    kartu: { jam: [13, 40], masalah: { E2: 'AC mati sejak sekitar 11.30, kompresor trip. Teknisi dipanggil, kipas portable dipasang.' } }
  },
  '2026-02-11': {
    suhu: {
      pagi: { suhu: 30.4, kelembapan: 44, ket: 'AC belum pulih. Pintu ruangan dibuka dan kipas portable menyala.' },
      siang: { suhu: 26.2, kelembapan: 47, ket: 'AC sementara dipasang pukul 11.00.' }
    },
    kartu: { jam: [8, 35], masalah: { E2: 'AC utama belum normal. AC sementara dipasang pukul 11.00. Menunggu suku cadang.' } }
  },
  '2026-02-12': {
    suhu: { siang: { suhu: 21.9, kelembapan: 50, ket: 'AC utama sudah diperbaiki.' } },
    kartu: { jam: [8, 40], masalah: {}, umum: 'Kompresor AC diganti teknisi pada 11 Februari.' }
  },
  // 2. Internet ISP terganggu
  '2026-04-14': {
    kartu: {
      jam: [10, 30],
      masalah: {
        B4: 'Tidak ada internet sejak 09.15. Modem menyala normal, gangguan dari ISP. Tiket dibuat, pulih 11.40.',
        C3: 'Server tidak bisa mengakses internet karena gangguan ISP.'
      }
    }
  },
  // 3. PLN padam siang hari, UPS menahan
  '2026-04-22': {
    suhu: { siang: { suhu: 24.6, kelembapan: 49, ket: 'PLN padam 10.40 sampai 12.30. UPS menahan beban, AC mati sementara.' } },
    kartu: {
      jam: [13, 40],
      masalah: {
        D1: 'Indikator UPS mode baterai saat PLN padam 10.40 sampai 12.30. Normal setelah PLN menyala.',
        E2: 'AC mati saat PLN padam, menyala kembali 12.40.'
      }
    }
  },
  // 4. UPS baterai lemah, ganti hari Minggu
  '2026-09-17': {
    kartu: {
      jam: [8, 45],
      masalah: { D2: 'UPS hanya bertahan sekitar 18 menit saat uji beban. Baterai diduga lemah.' },
      ups: { bebanPersen: 44, estimasiCadanganMenit: 19 }
    }
  },
  '2026-09-18': {
    kartu: {
      jam: [8, 50],
      masalah: { D2: 'Estimasi cadangan UPS 21 menit. Vendor dijadwalkan mengganti baterai Minggu 20 September.' },
      ups: { bebanPersen: 43, estimasiCadanganMenit: 21 }
    }
  },
  '2026-09-19': {
    kartu: {
      jam: [8, 40],
      masalah: { D2: 'Estimasi cadangan UPS 22 menit. Beban server non kritis dikurangi sementara.' },
      ups: { bebanPersen: 38, estimasiCadanganMenit: 24 }
    }
  },
  '2026-09-21': {
    kartu: { jam: [8, 30], masalah: {}, umum: 'Baterai UPS baru dipasang vendor pada 20 September.', ups: { bebanPersen: 45, estimasiCadanganMenit: 63 } }
  },
  // 5. PLN padam malam, genset gagal, server mati
  '2026-10-08': {
    suhu: {
      pagi: { suhu: 28.3, kelembapan: 53, ket: 'PLN padam 03.10 sampai 07.30. Ruangan hangat setelah AC mati 4 jam.' },
      siang: { suhu: 22.4, kelembapan: 51 }
    },
    kartu: {
      jam: [9, 30],
      masalah: {
        A1: 'Server mati sejak 04.05 karena UPS habis. Dinyalakan ulang 07.55. Semua layanan normal 08.40.',
        C2: 'Auto backup malam gagal karena server mati.',
        D1: 'Indikator UPS merah saat dicek, sedang mengisi ulang.',
        E2: 'AC mati selama PLN padam. Menyala kembali 07.35.'
      },
      umum: 'Genset tidak menyala otomatis. Teknisi genset diminta memeriksa.',
      ups: { bebanPersen: 46, estimasiCadanganMenit: 41 }
    }
  },
  // 6. Backup gagal karena disk penuh
  '2026-10-13': {
    kartu: { jam: [8, 40], masalah: { C2: 'Auto backup semalam gagal. Disk backup penuh 100 persen. Data lama dibersihkan.' } }
  },
  '2026-10-14': {
    kartu: { jam: [8, 40], masalah: { C2: 'Backup ulang berhasil sebagian. Menunggu penambahan kapasitas disk backup.' } }
  },
  // 7. AC trip dan suhu kritis
  '2026-11-03': {
    suhu: {
      pagi: { suhu: 33.2, kelembapan: 41, ket: 'MCB AC trip pada malam hari. Dinaikkan 08.15, pintu dibuka.' },
      siang: { suhu: 25.8, kelembapan: 46, ket: 'Suhu turun. AC normal.' }
    },
    kartu: {
      jam: [8, 50],
      masalah: {
        A2: 'Lampu warning server hidup pukul 07.50 sampai 08.30 karena suhu tinggi.',
        A3: 'Event Viewer mencatat peringatan suhu tinggi pada server utama.',
        E2: 'MCB AC trip, suhu ruangan 33,2 saat pagi. MCB dinaikkan 08.15. Perlu cek beban MCB.'
      }
    }
  },
  '2026-11-04': {
    suhu: { pagi: { suhu: 21.4, kelembapan: 50, ket: 'MCB AC diganti dengan kapasitas lebih besar.' } },
    kartu: { jam: [8, 35], masalah: {}, umum: 'MCB AC diganti. Suhu stabil.' }
  },
  // 8. Disk data hampir penuh
  '2026-11-24': {
    kartu: { jam: [8, 40], masalah: { A4: 'Kapasitas disk data 91 persen. Log lama diarsipkan.' } }
  },
  '2026-11-25': {
    kartu: { jam: [8, 40], masalah: { A4: 'Disk data 87 persen setelah arsip log. Dipantau tiap hari.' } }
  }
};

// Tiga koreksi isian (salah ketik) untuk menguji fitur koreksi.
const KOREKSI = {
  '2026-01-22': { sesi: 'pagi', jenis: 'suhu', selisih: 10, alasan: 'Salah ketik angka depan.' },
  '2026-05-19': { sesi: 'siang', jenis: 'suhu', selisih: 10, alasan: 'Salah ketik angka depan.' },
  '2026-09-29': { sesi: 'pagi', jenis: 'kelembapan', lama: 5, alasan: 'Salah ketik, angka kurang satu digit.' }
};

// Dua hari ketika tidak ada petugas (contoh rentang kosong).
const HARI_KOSONG = new Set(['2026-10-26', '2026-10-27']);

// Periode AC disetel lebih dingin, menghasilkan status waspada di bawah 18.
const PERIODE_DINGIN = { dari: '2026-03-02', sampai: '2026-03-14' };

const NAMA = ['Petugas A', 'Petugas B', 'Petugas C', 'Petugas D'];

// ---------- ceklis keamanan mingguan ----------
const ITEM_KEAMANAN = ['pintuTerkunci', 'rakTerkunci', 'stikerTerpasang', 'cctvBerfungsi', 'atasRakBersih'];
// kunci: tanggal Senin pada minggu itu
const KEAMANAN_KEJADIAN = {
  '2026-05-04': { masalah: { cctvBerfungsi: 'CCTV selasar selatan timur tidak merekam. Teknisi CCTV dihubungi.' } },
  '2026-05-11': { masalah: {}, umum: 'CCTV selasar sudah diperbaiki pada 8 Mei.' },
  '2026-09-14': { masalah: { atasRakBersih: 'Ada kardus kosong di atas rak. Sudah dipindahkan.' } }
};
function isoWeek(s) {
  const d = new Date(toMs(s));
  const nomorHari = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - nomorHari + 3);
  const kamisPertama = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const minggu = 1 + Math.round(((d - kamisPertama) / DAY - 3 + ((kamisPertama.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${pad(minggu)}`;
}

// ---------- bangun data ----------
const suhu = [];
const kartu = [];
const keamanan = [];

for (let tgl = START; tgl <= END; tgl = addDays(tgl, 1)) {
  if (!hariKerja(tgl)) continue;

  const r = rngFor(tgl);
  const kej = KEJADIAN[tgl];
  const dingin = tgl >= PERIODE_DINGIN.dari && tgl <= PERIODE_DINGIN.sampai;
  const kosong = HARI_KOSONG.has(tgl);

  // petugas: bergilir per minggu, kadang diganti
  const minggu = Math.floor(toMs(tgl) / DAY / 7);
  const utama = NAMA[minggu % 4];
  const lain = (n) => pick(r, NAMA.filter((x) => x !== n));
  const petPagi = r() < 0.82 ? utama : lain(utama);
  const petSiang = r() < 0.85 ? petPagi : lain(petPagi);

  // suhu dasar
  const musim = 0.25 * Math.sin((2 * Math.PI * (doy(tgl) - 30)) / 365);
  let tPagi = dingin ? 17.9 + gauss(r) * 0.45 : 20.3 + musim + gauss(r) * 0.45;
  tPagi = clamp(tPagi, dingin ? 16.8 : 18.9, dingin ? 19.0 : 21.8);
  let tSiang = tPagi + 0.9 + gauss(r) * 0.3;
  tSiang = clamp(tSiang, tPagi + 0.2, tPagi + 1.8);

  // kelembapan dasar, lebih tinggi pada musim hujan
  const rhMusim = 52 + 4 * Math.cos((2 * Math.PI * (doy(tgl) - 20)) / 365);
  let rhPagi = rhMusim + gauss(r) * 1.6;
  let rhSiang = rhPagi - 1.6 + gauss(r) * 0.8;
  const lonjakan = r();
  if (lonjakan < 0.013) {
    rhPagi = 60.6 + r() * 2.2;
    rhSiang = rhPagi - 1;
  } else if (lonjakan > 0.991) {
    rhPagi = 37.5 + r() * 2;
    rhSiang = rhPagi + 1;
  } else {
    rhPagi = clamp(rhPagi, 42, 59);
    rhSiang = clamp(rhSiang, 42, 59);
  }

  const sesi = [
    { nama: 'pagi', petugas: petPagi, suhu: round1(tPagi), rh: Math.round(rhPagi), jamDari: 480, jamSampai: 508, miss: 0.025 },
    { nama: 'siang', petugas: petSiang, suhu: round1(tSiang), rh: Math.round(rhSiang), jamDari: 780, jamSampai: 806, miss: 0.045 }
  ];

  for (const s of sesi) {
    const ov = kej?.suhu?.[s.nama];
    const koreksi = KOREKSI[tgl]?.sesi === s.nama ? KOREKSI[tgl] : null;
    const susulanR = r();
    const tidakIsi = r() < s.miss;
    const waktuR = r();
    const jamKoreksiR = r();
    if (kosong) continue;
    if (tidakIsi && !ov && !koreksi) continue;

    let suhuAkhir = s.suhu;
    let rhAkhir = s.rh;
    let ket = '';
    if (dingin && tgl === PERIODE_DINGIN.dari && s.nama === 'pagi') ket = 'Setelan AC diturunkan teknisi menjadi 18 derajat.';
    if (ov) {
      suhuAkhir = ov.suhu ?? suhuAkhir;
      rhAkhir = ov.kelembapan ?? rhAkhir;
      ket = ov.ket ?? ket;
    }

    let menit = Math.floor(s.jamDari + waktuR * (s.jamSampai - s.jamDari));
    const rec = {
      id: `${tgl}_${s.nama}`,
      tanggal: tgl,
      sesi: s.nama,
      suhu: suhuAkhir,
      kelembapan: rhAkhir,
      petugas: s.petugas
    };

    // isian susulan
    if (!ov && !koreksi && susulanR < 0.012) {
      menit = s.nama === 'pagi' ? acakMenit(r, 14 * 60, 16 * 60 + 30) : acakMenit(r, 17 * 60, 19 * 60);
      rec.susulan = true;
      rec.alasanSusulan = pick(r, ALASAN_SUSULAN);
    }
    rec.waktuInput = iso(tgl, menit, Math.floor(waktuR * 60));
    if (ket) rec.keterangan = ket;

    if (koreksi) {
      const lama = {};
      const baru = {};
      if (koreksi.jenis === 'suhu') {
        lama.suhu = round1(suhuAkhir + koreksi.selisih);
        baru.suhu = suhuAkhir;
      } else {
        lama.kelembapan = koreksi.lama;
        baru.kelembapan = rhAkhir;
      }
      rec.koreksi = [
        {
          waktu: iso(tgl, menit + 25 + Math.floor(jamKoreksiR * 40)),
          petugas: s.petugas,
          nilaiLama: lama,
          nilaiBaru: baru,
          alasan: koreksi.alasan
        }
      ];
    }
    rec.sumber = 'contoh';
    suhu.push(rec);
  }

  // Kartu Kontrol
  const kMiss = r() < 0.03;
  const kSusulan = r();
  const kMenitR = r();
  const kKecil = r();
  const kKecilPilih = pick(r, MASALAH_KECIL);
  const upsAda = r() < 0.92;
  const upsBeban = clamp(Math.round(42 + gauss(r) * 2.2), 36, 49);
  const upsCad = clamp(Math.round(56 + gauss(r) * 3), 49, 64);
  if (!kosong && !(kMiss && !kej?.kartu)) {
    const masalah = { ...(kej?.kartu?.masalah ?? {}) };
    if (!kej && kKecil < 0.022) masalah[kKecilPilih[0]] = kKecilPilih[1];

    const items = {};
    for (const k of KODE) items[k] = masalah[k] ? 'masalah' : 'normal';

    // jam isi normal: 08.10 sampai 09.50
    let menit = kej?.kartu?.jam ? kej.kartu.jam[0] * 60 + kej.kartu.jam[1] : Math.floor(8 * 60 + 10 + kMenitR * 100);
    const rec = {
      id: tgl,
      tanggal: tgl,
      petugas: petPagi,
      waktuInput: '',
      items,
      catatan: masalah
    };
    if (kej?.kartu?.umum) rec.catatanUmum = kej.kartu.umum;
    const ups = kej?.kartu?.ups ?? (upsAda ? { bebanPersen: upsBeban, estimasiCadanganMenit: upsCad } : null);
    if (ups) rec.ups = ups;
    if (!kej && kSusulan < 0.015) {
      // susulan: 15.00 sampai 17.30
      menit = acakMenit(r, 15 * 60, 17 * 60 + 30);
      rec.susulan = true;
      rec.alasanSusulan = pick(r, ALASAN_SUSULAN);
    }
    rec.waktuInput = iso(tgl, menit, Math.floor(kMenitR * 60));
    rec.sumber = 'contoh';
    kartu.push(rec);
  }
}

// Ceklis keamanan: sekali seminggu, pada hari kerja pertama minggu itu.
{
  const senin0 = addDays(START, -((dow(START) + 6) % 7));
  for (let senin = senin0; senin <= END; senin = addDays(senin, 7)) {
    const kandidat = [0, 1, 2, 3, 4, 5].map((n) => addDays(senin, n)).filter((t) => t >= START && t <= END && hariKerja(t));
    if (!kandidat.length) continue;
    const r = rngFor('keamanan|' + senin);
    const kej = KEAMANAN_KEJADIAN[senin];
    const tidakIsi = r() < 0.04;
    const menit = acakMenit(r, 9 * 60, 10 * 60 + 30);
    const petugas = pick(r, NAMA);
    if (tidakIsi && !kej) continue;
    const masalah = kej?.masalah ?? {};
    const items = {};
    for (const k of ITEM_KEAMANAN) items[k] = masalah[k] ? 'masalah' : 'baik';
    const rec = {
      id: isoWeek(senin),
      mingguMulai: senin,
      tanggal: kandidat[0],
      petugas,
      waktuInput: iso(kandidat[0], menit, Math.floor(r() * 60)),
      items,
      catatan: masalah
    };
    if (kej?.umum) rec.catatanUmum = kej.umum;
    rec.sumber = 'contoh';
    keamanan.push(rec);
  }
}

const out = {
  meta: {
    peringatan: 'DATA CONTOH. Bukan data resmi RSDI Kendal. Jangan masukkan ke laporan atau ekspor resmi.',
    versi: 1,
    benih: SEED,
    mulai: START,
    akhir: END,
    zonaWaktu: 'Asia/Jakarta',
    jumlah: { suhu: suhu.length, kartu: kartu.length, keamanan: keamanan.length },
    aturanHari: 'Senin sampai Sabtu. Minggu dan tanggal di holidays.json berstatus libur dan tidak ada isian.',
    petugas: NAMA
  },
  suhu,
  kartu,
  keamanan
};

mkdirSync(resolve(root, 'data'), { recursive: true });
writeFileSync(resolve(root, 'data/seed.json'), JSON.stringify(out) + '\n');
console.log(`seed.json dibuat: ${START} sampai ${END}`);
console.log(`  suhu: ${suhu.length} sesi, kartu: ${kartu.length} hari, keamanan: ${keamanan.length} minggu`);

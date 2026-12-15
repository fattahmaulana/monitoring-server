#!/usr/bin/env node
// Pemeriksa data contoh. Keluar dengan kode 1 jika ada pelanggaran aturan.
// Jalankan: node scripts/validate-seed.mjs

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(readFileSync(resolve(root, 'data/seed.json'), 'utf8'));
const libur = new Set(JSON.parse(readFileSync(resolve(root, 'data/holidays.json'), 'utf8')).hari.map((h) => h.tanggal));

const KODE = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'B5', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'E1', 'E2'];
const salah = [];
const cek = (kondisi, pesan) => {
  if (!kondisi) salah.push(pesan);
};
const dow = (s) => new Date(s + 'T00:00:00Z').getUTCDay();

// status suhu dan kelembapan menurut config/thresholds.ts
const statusSuhu = (t) => (t < 15 || t > 32 ? 'kritis' : t < 18 || t > 27 ? 'waspada' : 'normal');
const statusRh = (h) => (h < 30 || h > 70 ? 'kritis' : h < 40 || h > 60 ? 'waspada' : 'normal');

const ids = new Set();
const hitung = { suhu: { normal: 0, waspada: 0, kritis: 0 }, rh: { normal: 0, waspada: 0, kritis: 0 } };
let minT = 99;
let maxT = -99;

for (const s of seed.suhu) {
  cek(!ids.has(s.id), `ID ganda: ${s.id}`);
  ids.add(s.id);
  cek(s.id === `${s.tanggal}_${s.sesi}`, `ID tidak cocok: ${s.id}`);
  cek(['pagi', 'siang'].includes(s.sesi), `Sesi salah: ${s.id}`);
  cek(dow(s.tanggal) !== 0, `Isian di hari Minggu: ${s.id}`);
  cek(!libur.has(s.tanggal), `Isian di hari libur: ${s.id}`);
  cek(s.tanggal >= seed.meta.mulai && s.tanggal <= seed.meta.akhir, `Di luar rentang: ${s.id}`);
  cek(s.waktuInput.startsWith(s.tanggal), `Waktu input beda hari: ${s.id}`);
  cek(typeof s.suhu === 'number' && typeof s.kelembapan === 'number', `Angka bukan number: ${s.id}`);
  cek(s.sumber === 'contoh', `Sumber salah: ${s.id}`);
  cek(!s.susulan || !!s.alasanSusulan, `Susulan tanpa alasan: ${s.id}`);
  hitung.suhu[statusSuhu(s.suhu)]++;
  hitung.rh[statusRh(s.kelembapan)]++;
  minT = Math.min(minT, s.suhu);
  maxT = Math.max(maxT, s.suhu);
}

const kid = new Set();
let itemMasalah = 0;
for (const k of seed.kartu) {
  cek(!kid.has(k.id), `ID kartu ganda: ${k.id}`);
  kid.add(k.id);
  cek(dow(k.tanggal) !== 0, `Kartu di hari Minggu: ${k.id}`);
  cek(!libur.has(k.tanggal), `Kartu di hari libur: ${k.id}`);
  cek(KODE.every((c) => k.items[c] === 'normal' || k.items[c] === 'masalah'), `Item tidak lengkap: ${k.id}`);
  for (const c of KODE) {
    if (k.items[c] === 'masalah') {
      itemMasalah++;
      cek(!!k.catatan[c], `Masalah tanpa catatan: ${k.id} ${c}`);
    }
  }
  cek(Object.keys(k.catatan).every((c) => k.items[c] === 'masalah'), `Catatan untuk item normal: ${k.id}`);
  cek(k.waktuInput.startsWith(k.tanggal), `Waktu kartu beda hari: ${k.id}`);
  cek(!k.susulan || !!k.alasanSusulan, `Kartu susulan tanpa alasan: ${k.id}`);
}

const KEAMANAN = ['pintuTerkunci', 'rakTerkunci', 'stikerTerpasang', 'cctvBerfungsi', 'atasRakBersih'];
const wid = new Set();
for (const w of seed.keamanan ?? []) {
  cek(!wid.has(w.id), `ID keamanan ganda: ${w.id}`);
  wid.add(w.id);
  cek(/^\d{4}-W\d{2}$/.test(w.id), `Format minggu salah: ${w.id}`);
  cek(dow(w.mingguMulai) === 1, `Minggu tidak mulai Senin: ${w.id}`);
  cek(dow(w.tanggal) !== 0 && !libur.has(w.tanggal), `Keamanan di hari libur: ${w.id}`);
  cek(KEAMANAN.every((c) => w.items[c] === 'baik' || w.items[c] === 'masalah'), `Item keamanan tidak lengkap: ${w.id}`);
  for (const c of KEAMANAN) if (w.items[c] === 'masalah') cek(!!w.catatan[c], `Keamanan masalah tanpa catatan: ${w.id} ${c}`);
}

// kelengkapan terhadap hari kerja
const hariKerja = [];
for (let ms = Date.parse(seed.meta.mulai); ms <= Date.parse(seed.meta.akhir); ms += 86400000) {
  const t = new Date(ms).toISOString().slice(0, 10);
  if (dow(t) !== 0 && !libur.has(t)) hariKerja.push(t);
}
const adaPagi = seed.suhu.filter((s) => s.sesi === 'pagi').length;
const adaSiang = seed.suhu.filter((s) => s.sesi === 'siang').length;
const pct = (a, b) => ((a / b) * 100).toFixed(1) + '%';

// kejadian yang harus ada
const harus = {
  'AC mati': () => seed.kartu.some((k) => k.tanggal === '2026-02-10' && k.items.E2 === 'masalah'),
  'ISP terganggu': () => seed.kartu.some((k) => k.tanggal === '2026-04-14' && k.items.B4 === 'masalah'),
  'PLN padam siang': () => seed.kartu.some((k) => k.tanggal === '2026-04-22' && k.items.D1 === 'masalah'),
  'UPS lemah': () => seed.kartu.filter((k) => k.items.D2 === 'masalah').length >= 3,
  'PLN padam, server mati': () => seed.kartu.some((k) => k.tanggal === '2026-10-08' && k.items.A1 === 'masalah'),
  'Backup gagal': () => seed.kartu.some((k) => k.tanggal === '2026-10-13' && k.items.C2 === 'masalah'),
  'Suhu kritis': () => seed.suhu.some((s) => s.tanggal === '2026-11-03' && s.sesi === 'pagi' && statusSuhu(s.suhu) === 'kritis'),
  'Disk hampir penuh': () => seed.kartu.some((k) => k.tanggal === '2026-11-24' && k.items.A4 === 'masalah')
};
const jejak = {};
for (const [nama, fn] of Object.entries(harus)) {
  const ok = fn();
  jejak[nama] = ok ? 'ada' : 'HILANG';
  if (seed.meta.mulai <= '2026-02-10' && seed.meta.akhir >= '2026-11-25') cek(ok, `Kejadian hilang: ${nama}`);
}

console.log(`Rentang           : ${seed.meta.mulai} sampai ${seed.meta.akhir}`);
console.log(`Hari kerja        : ${hariKerja.length}`);
console.log(`Sesi pagi         : ${adaPagi} (${pct(adaPagi, hariKerja.length)})`);
console.log(`Sesi siang        : ${adaSiang} (${pct(adaSiang, hariKerja.length)})`);
console.log(`Kartu Kontrol     : ${seed.kartu.length} (${pct(seed.kartu.length, hariKerja.length)})`);
console.log(`Suhu min / maks   : ${minT} / ${maxT}`);
console.log(`Status suhu       :`, hitung.suhu);
console.log(`Status kelembapan :`, hitung.rh);
console.log(`Item bermasalah   : ${itemMasalah}`);
console.log(`Keamanan mingguan : ${(seed.keamanan ?? []).length} minggu, bermasalah ${(seed.keamanan ?? []).filter((w) => Object.values(w.items).includes('masalah')).length}`);
console.log(`Isian susulan     : suhu ${seed.suhu.filter((s) => s.susulan).length}, kartu ${seed.kartu.filter((k) => k.susulan).length}`);
console.log(`Koreksi           : ${seed.suhu.filter((s) => s.koreksi).length}`);
console.log(`Kejadian          :`, jejak);

if (salah.length) {
  console.error(`\nGAGAL, ${salah.length} pelanggaran:`);
  for (const m of salah.slice(0, 30)) console.error(' - ' + m);
  process.exit(1);
}
console.log('\nLOLOS. Tidak ada pelanggaran aturan.');

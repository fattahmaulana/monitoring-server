import { test } from "node:test";
import assert from "node:assert/strict";
import { levelBeban, levelCadangan, levelItem, levelKelembapan, levelSuhu, masalahKartu } from "../lib/status";
import { kepatuhanBulanan, kepatuhanHarian, statusSlot } from "../lib/compliance";
import { geserHari, idMinggu, isoWib, tanggalJakarta, tanggalValid } from "../lib/time";
import { KonflikError, gabung, memoryBackend, ubahBulan, type Backend } from "../lib/storage";
import { dataKosong, kartuSchema, type Data, type SuhuRecord } from "../lib/schema";
import { namaLibur } from "../config/holidays";
import { KODE_ITEM } from "../config/kartu";
import { seedData } from "../lib/seed";
import { ringkas } from "../lib/ringkasan";
import { asalSah, batasIp, ipDiizinkan } from "../lib/jaga";
import { buatLog, hitungLog, logKeCsv, logKeHtml } from "../lib/log";

const wib = (s: string) => new Date(s + "+07:00");
const suhu = (id: string, nilai: number, sumber: "contoh" | "petugas" = "petugas"): SuhuRecord => ({
  id, tanggal: id.slice(0, 10), sesi: id.endsWith("pagi") ? "pagi" : "siang", suhu: nilai, petugas: "Petugas A",
  waktuInput: id.slice(0, 10) + (id.endsWith("pagi") ? "T08:05:00+07:00" : "T13:05:00+07:00"), sumber,
});

test("ambang suhu, kelembapan, UPS, dan item kritis", () => {
  assert.deepEqual([17.9, 18, 27, 27.1, 32, 32.1, 14.9].map(levelSuhu), ["waspada", "normal", "normal", "waspada", "waspada", "kritis", "kritis"]);
  assert.deepEqual([39, 40, 60, 71, 29].map(levelKelembapan), ["waspada", "normal", "normal", "kritis", "kritis"]);
  assert.deepEqual([30, 29, 15, 14].map(levelCadangan), ["normal", "waspada", "waspada", "kritis"]);
  assert.deepEqual([70, 71, 85, 86].map(levelBeban), ["normal", "waspada", "waspada", "kritis"]);
  assert.equal(levelItem("A1", "masalah"), "kritis");
  assert.equal(levelItem("C1", "masalah"), "kritis");
  assert.equal(levelItem("E2", "masalah"), "waspada");
  assert.equal(levelItem("A2", "normal"), "normal"); // Normal selalu berarti baik, termasuk A2/A3
  const items = Object.fromEntries(KODE_ITEM.map((k) => [k, "normal"])) as Record<(typeof KODE_ITEM)[number], "normal" | "masalah">;
  assert.deepEqual(masalahKartu({ items: { ...items, E2: "masalah" } }).map((m) => m.judul), ["E2 AC bekerja baik: bermasalah"]);
});

test("catatan wajib untuk item masalah", () => {
  const items = Object.fromEntries(KODE_ITEM.map((k) => [k, "normal"]));
  const dasar = { id: "2026-03-02", tanggal: "2026-03-02", petugas: "Petugas A", waktuInput: "2026-03-02T09:00:00+07:00", sumber: "petugas", catatan: {} };
  assert.ok(kartuSchema.safeParse({ ...dasar, items }).success);
  assert.ok(!kartuSchema.safeParse({ ...dasar, items: { ...items, B2: "masalah" } }).success);
  assert.ok(kartuSchema.safeParse({ ...dasar, items: { ...items, B2: "masalah" }, catatan: { B2: "Switch mati, sudah dinyalakan" } }).success);
});

test("zona waktu WIB, minggu ISO, dan tanggal tidak sah", () => {
  assert.equal(tanggalJakarta(new Date("2026-03-01T17:30:00Z")), "2026-03-02");
  assert.equal(tanggalJakarta(new Date("2026-03-01T16:59:00Z")), "2026-03-01");
  assert.equal(isoWib(new Date("2026-03-01T17:30:00Z")), "2026-03-02T00:30:00+07:00");
  assert.equal(idMinggu("2026-01-01"), "2026-W01");
  assert.equal(idMinggu("2027-01-01"), "2026-W53");
  assert.equal(geserHari("2026-02-28", 1), "2026-03-01");
  assert.ok(!tanggalValid("2026-02-30"));
  assert.ok(tanggalValid("2028-02-29"));
});

test("kepatuhan: Minggu dan 17 Agustus tidak dihitung", () => {
  assert.equal(namaLibur("2026-08-16"), "Minggu");
  assert.ok(namaLibur("2026-08-17")); // Hari Kemerdekaan dari data/holidays.json
  const now = wib("2026-09-01T12:00:00");
  const h = kepatuhanHarian("2026-08-16", "2026-08-18", { suhu: new Set(), kartu: new Set(["2026-08-18"]) }, now);
  assert.deepEqual(h.map((x) => [x.wajib, x.terisi]), [[0, 0], [0, 0], [3, 1]]);
  assert.deepEqual(h[2].terlewat, ["Suhu Pagi", "Suhu Siang"]);
  assert.equal(kepatuhanBulanan(h)[0].persen?.toFixed(1), "33.3");
  assert.equal(statusSlot("2026-08-17", "pagi", false, now), "libur");
});

test("status sesi mengikuti jam buka dan batas", () => {
  assert.equal(statusSlot("2026-03-02", "pagi", false, wib("2026-03-02T06:59:00")), "belum");
  assert.equal(statusSlot("2026-03-02", "pagi", false, wib("2026-03-02T10:59:00")), "perlu");
  assert.equal(statusSlot("2026-03-02", "pagi", false, wib("2026-03-02T11:01:00")), "terlewat");
  assert.equal(statusSlot("2026-03-02", "kartu", false, wib("2026-03-02T15:01:00")), "terlewat");
});

test("gabung seed + Blob: Blob menang untuk id yang sama", () => {
  const seed: Data = { ...dataKosong(), suhu: [suhu("2026-03-02_pagi", 22, "contoh"), suhu("2026-03-02_siang", 23, "contoh")] };
  const blob: Data = { ...dataKosong(), suhu: [suhu("2026-03-02_pagi", 25)] };
  const g = gabung([seed, blob], "2026-03-01", "2026-03-31");
  assert.deepEqual(g.suhu.map((r) => [r.id, r.suhu, r.sumber]), [["2026-03-02_pagi", 25, "petugas"], ["2026-03-02_siang", 23, "contoh"]]);
  assert.equal(gabung([seed], "2026-03-03", "2026-03-31").suhu.length, 0);
});

test("tulis: file pertama dibuat, konflik dicoba ulang, gagal setelah 3 kali", async () => {
  const mem = memoryBackend();
  await ubahBulan("2026-03", (d) => ({ ...d, suhu: [...d.suhu, suhu("2026-03-02_pagi", 22)] }), mem);
  // Dua tulisan bersamaan: keduanya harus tersimpan (ETag + coba ulang).
  await Promise.all([
    ubahBulan("2026-03", (d) => ({ ...d, suhu: [...d.suhu, suhu("2026-03-02_siang", 23)] }), mem),
    ubahBulan("2026-03", (d) => ({ ...d, suhu: [...d.suhu, suhu("2026-03-03_pagi", 24)] }), mem),
  ]);
  const isi = JSON.parse((await mem.read("checks/2026-03.json"))!.text) as Data;
  assert.equal(isi.suhu.length, 3);

  let n = 0;
  const selaluKonflik: Backend = { read: mem.read, write: async () => { n++; throw new KonflikError(); } };
  await assert.rejects(ubahBulan("2026-03", (d) => d, selaluKonflik), KonflikError);
  assert.equal(n, 3);

  const putus: Backend = { read: mem.read, write: async () => { throw new Error("network"); } };
  await assert.rejects(ubahBulan("2026-03", (d) => d, putus), /network/);
});

test("ringkasan dari seed asli: kejadian, libur, dan data lama", () => {
  const seed = seedData();
  // Logika status diuji seolah isian petugas; data contoh sendiri tidak pernah memicu peringatan (lihat di bawah).
  const sbgPetugas = <T extends { sumber: string }>(l: T[]) => l.map((x) => ({ ...x, sumber: "petugas" as const }));
  const asli: Data = { suhu: sbgPetugas(seed.suhu), kartu: sbgPetugas(seed.kartu), keamanan: sbgPetugas(seed.keamanan) };
  const r = (t: string) => ringkas(asli, wib(t));
  const contoh = ringkas(seed, wib("2026-11-03T10:00:00"));
  assert.equal(contoh.level, "normal");
  assert.equal(contoh.masalah.length, 0);
  assert.equal(contoh.kejadian.length, 0);
  const kritis = r("2026-11-03T10:00:00"); // MCB AC trip, 33,2 °C
  assert.equal(kritis.level, "kritis");
  assert.match(kritis.kalimat, /33,2/);
  assert.equal(r("2026-11-03T14:00:00").suhu?.nilai, 25.8); // siang sudah pulih
  assert.equal(r("2026-02-11T14:00:00").level === "normal", false); // AC mati 10-12 Feb
  const agustus = r("2026-08-17T10:00:00");
  assert.ok(agustus.libur);
  assert.deepEqual(agustus.sesiHariIni.map((s) => s.status), ["libur", "libur"]);
  assert.equal(r("2026-11-01T10:00:00").libur, "Minggu");
  assert.match(r("2026-10-27T17:00:00").dataLama ?? "", /Data sudah lama: \d+ sesi/); // 26-27 Okt terlewat
  // Data yang dibuat setelah "sekarang" tidak boleh ikut.
  assert.ok(Date.parse(r("2026-11-03T07:30:00").waktuDataTerakhir ?? "0") < Date.parse("2026-11-03T07:30:00+07:00"));
  // Tidak ada nama petugas atau catatan di ringkasan publik.
  const json = JSON.stringify(r("2026-10-14T14:00:00"));
  assert.ok(!/Petugas [A-D]/.test(json));
  assert.ok(seed.kartu.every((k) => Object.values(k.catatan).every((c) => !c || !json.includes(c))));
});

test("ringkasan tidak gagal di setiap hari dalam setahun", () => {
  const seed = seedData();
  for (let t = "2025-12-15"; t <= "2026-12-14"; t = geserHari(t, 1)) {
    const x = ringkas(seed, wib(`${t}T14:00:00`));
    assert.ok(["normal", "waspada", "kritis"].includes(x.level), t);
  }
});

test("pengaman form tanpa PIN: Origin, batas per IP, daftar IP", () => {
  assert.ok(asalSah("https://rsdi.example", "rsdi.example"));
  assert.ok(!asalSah(null, "rsdi.example"));
  assert.ok(!asalSah("https://jahat.example", "rsdi.example"));
  assert.ok(!asalSah("bukan url", "rsdi.example"));
  const t = Date.parse("2026-12-15T08:00:00Z");
  for (let i = 0; i < 10; i++) assert.equal(batasIp("10.0.0.9", t + i * 1000), null);
  assert.match(batasIp("10.0.0.9", t + 11_000) ?? "", /satu menit/); // permintaan ke-11 dalam satu menit
  assert.equal(batasIp("10.0.0.8", t + 11_000), null); // IP lain tidak terpengaruh
  for (let m = 1; m <= 5; m++) for (let i = 0; i < 10; i++) assert.equal(batasIp("10.0.0.9", t + m * 120_000 + i), null);
  assert.match(batasIp("10.0.0.9", t + 6 * 120_000) ?? "", /satu jam/); // 60 per jam
  assert.ok(ipDiizinkan("1.2.3.4", ""));
  assert.ok(ipDiizinkan("1.2.3.4", "5.6.7.8, 1.2.3.4"));
  assert.ok(!ipDiizinkan("1.2.3.4", "5.6.7.8"));
});

test("log pemeriksaan: urutan, terlewat, temuan, dan CSV tanpa contoh", () => {
  // Senin 14 Des 2026: Pagi terisi (30 °C, perlu tindak lanjut), Siang terlewat. Selasa: hanya contoh.
  const d: Data = { ...dataKosong(), suhu: [
    { ...suhu("2026-12-14_pagi", 30), keterangan: "AC 2 mati", kategori: "suhu-ac", tingkat: "tindak" },
    suhu("2026-12-15_pagi", 23, "contoh"),
  ] };
  const log = buatLog(d, "2026-12-14", "2026-12-15", wib("2026-12-15T10:00:00"));
  const pagi14 = log.find((e) => e.id === "2026-12-14_pagi")!;
  assert.equal(pagi14.temuan, true);
  assert.deepEqual(pagi14.catatan, ["AC 2 mati"]);
  assert.equal(pagi14.jam, "08.05");
  assert.ok(log.some((e) => e.id === "2026-12-14_siang" && e.status === "terlewat"));
  assert.ok(log.some((e) => e.id === "2026-12-14_kartu" && e.status === "terlewat"));
  // Selasa pukul 10.00 belum ada yang terlewat.
  assert.ok(!log.some((e) => e.tanggal === "2026-12-15" && e.status === "terlewat"));
  assert.equal(log[0].id, "2026-12-15_pagi"); // terbaru di atas
  const csv = logKeCsv(log);
  assert.ok(csv.includes("AC 2 mati") && csv.includes("tindak") && !csv.includes("2026-12-15"));
});

test("laporan cetak: tanpa data contoh, catatan di-escape, ringkasan benar", () => {
  const d: Data = { ...dataKosong(), suhu: [
    { ...suhu("2026-12-14_pagi", 30), keterangan: "AC <mati> & bocor", kategori: "suhu-ac", tingkat: "tindak" },
    suhu("2026-12-15_pagi", 23, "contoh"),
  ] };
  const log = buatLog(d, "2026-12-14", "2026-12-15", wib("2026-12-15T10:00:00"));
  const h = hitungLog(log.filter((e) => !e.contoh));
  assert.equal(h.selesai, 1);
  assert.equal(h.terlewat, 2); // Siang dan Kartu Kontrol Senin
  assert.equal(h.temuan, 1);
  assert.equal(h.kepatuhan, 33);
  const html = logKeHtml(log, { periode: "Minggu 14–20 Des 2026", filter: "", logoUrl: "/logo-rsdi.png", dicetak: "x", kategori: { "suhu-ac": "Suhu dan AC" }, tingkat: { tindak: "Perlu tindak lanjut" } });
  assert.ok(html.includes("AC &lt;mati&gt; &amp; bocor") && !html.includes("<mati>"));
  assert.ok(html.includes("Suhu dan AC") && html.includes("Perlu tindak lanjut"));
  assert.ok(!html.includes("Selasa, 15 Desember"), "hari yang hanya berisi contoh tidak muncul");
});

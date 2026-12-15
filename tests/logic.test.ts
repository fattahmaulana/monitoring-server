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
import { bacaFilter, barisRiwayat, keCsv } from "../lib/riwayat";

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
  const r = (t: string) => ringkas(seed, wib(t));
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

test("CSV: kutip aman dan tanpa data contoh dari filter", () => {
  const d: Data = { ...dataKosong(), suhu: [{ ...suhu("2026-03-02_pagi", 22), keterangan: '=HYPERLINK("x")' }] };
  const csv = keCsv(barisRiwayat(d, bacaFilter({ dari: "2026-03-01", sampai: "2026-03-31" }, "2026-03-31")));
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.equal(csv.trim().split("\r\n").length, 2);
});

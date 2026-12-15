import { z } from "zod";
import { KODE_ITEM, KODE_KEAMANAN, type KodeItem, type KodeKeamanan } from "@/config/kartu";
import { SESI, tanggalValid } from "@/lib/time";
import { KODE_KATEGORI } from "@/config/temuan";

const tanggal = z.string().refine(tanggalValid, "Tanggal tidak valid");
const waktu = z.iso.datetime({ offset: true });
const sumber = z.enum(["contoh", "petugas"]);
const teks = (maks = 500) => z.string().trim().min(1).max(maks, `Maksimal ${maks} karakter`);

export const koreksiSchema = z.object({
  waktu,
  petugas: z.string(),
  alasan: teks(),
  nilaiLama: z.object({ suhu: z.number().optional(), kelembapan: z.number().optional() }),
  nilaiBaru: z.object({ suhu: z.number().optional(), kelembapan: z.number().optional() }),
  // Tambahan untuk koreksi Kartu Kontrol: item yang berubah.
  itemLama: z.record(z.string(), z.string()).optional(),
  itemBaru: z.record(z.string(), z.string()).optional(),
});
export type Koreksi = z.infer<typeof koreksiSchema>;

const susulan = { susulan: z.boolean().optional(), alasanSusulan: teks().optional() };
/** sha256 token "Batalkan" (30 detik, perangkat yang menyimpan saja). Token aslinya hanya ada di perangkat itu. */
const batal = { batal: z.string().regex(/^[0-9a-f]{64}$/).optional() };
/** Kategori dan tingkat temuan untuk catatan petugas (opsional). */
const temuan = { kategori: z.enum(KODE_KATEGORI).optional(), tingkat: z.enum(["info", "tindak"]).optional() };

export const suhuSchema = z.object({
  id: z.string().regex(/^\d{4}-\d{2}-\d{2}_(pagi|siang)$/),
  tanggal,
  sesi: z.enum(SESI),
  suhu: z.number().min(0).max(60),
  kelembapan: z.number().min(0).max(100).optional(),
  petugas: z.string(),
  waktuInput: waktu,
  keterangan: teks().optional(),
  ...temuan,
  ...susulan,
  koreksi: z.array(koreksiSchema).optional(),
  sumber,
  ...batal,
});
export type SuhuRecord = z.infer<typeof suhuSchema>;

const statusItem = z.enum(["normal", "masalah"]);
export const kartuSchema = z.object({
  id: tanggal,
  tanggal,
  petugas: z.string(),
  waktuInput: waktu,
  items: z.object(Object.fromEntries(KODE_ITEM.map((k) => [k, statusItem])) as Record<KodeItem, typeof statusItem>),
  catatan: z.partialRecord(z.enum(KODE_ITEM as [KodeItem, ...KodeItem[]]), teks()),
  catatanUmum: teks().optional(),
  ups: z.object({ bebanPersen: z.number().min(0).max(100), estimasiCadanganMenit: z.number().min(0).max(1440) }).optional(),
  ...temuan,
  ...susulan,
  koreksi: z.array(koreksiSchema).optional(),
  sumber,
  ...batal,
}).superRefine((k, ctx) => {
  for (const kode of KODE_ITEM)
    if (k.items[kode] === "masalah" && !k.catatan[kode]) ctx.addIssue({ code: "custom", path: ["catatan", kode], message: "Catatan wajib untuk item bermasalah" });
});
export type KartuRecord = z.infer<typeof kartuSchema>;

const statusKeamanan = z.enum(["baik", "masalah"]);
export const keamananSchema = z.object({
  id: z.string().regex(/^\d{4}-W\d{2}$/),
  mingguMulai: tanggal,
  tanggal,
  petugas: z.string(),
  waktuInput: waktu,
  items: z.object(Object.fromEntries(KODE_KEAMANAN.map((k) => [k, statusKeamanan])) as Record<KodeKeamanan, typeof statusKeamanan>),
  catatan: z.record(z.string(), teks()),
  catatanUmum: teks().optional(),
  sumber,
  ...batal,
}).superRefine((k, ctx) => {
  for (const kode of KODE_KEAMANAN)
    if (k.items[kode] === "masalah" && !k.catatan[kode]) ctx.addIssue({ code: "custom", path: ["catatan", kode], message: "Catatan wajib untuk item bermasalah" });
});
export type KeamananRecord = z.infer<typeof keamananSchema>;

/** Isi satu file bulanan di Blob dan bentuk seed.json (tanpa meta). */
export const dataSchema = z.object({
  suhu: z.array(suhuSchema).default([]),
  kartu: z.array(kartuSchema).default([]),
  keamanan: z.array(keamananSchema).default([]),
});
export type Data = z.infer<typeof dataSchema>;
export const dataKosong = (): Data => ({ suhu: [], kartu: [], keamanan: [] });

// ---------- Isian form (dikirim klien, divalidasi ulang di server) ----------
const isiPetugas = z.string("Tulis nama petugas").trim().min(2, "Tulis nama petugas").max(60, "Maksimal 60 karakter");
const isiKoreksi = z.object({ alasan: teks().optional() });
const isiTanggal = tanggal;
const alasanSusulan = z.string().trim().max(500).optional();

export const isianSuhuSchema = z.object({
  jenis: z.literal("suhu"),
  tanggal: isiTanggal,
  sesi: z.enum(SESI, "Pilih sesi"),
  petugas: isiPetugas,
  suhu: z.number("Isi suhu").min(10, "Suhu antara 10 dan 45 °C").max(45, "Suhu antara 10 dan 45 °C"),
  kelembapan: z.number("Kelembapan harus angka").min(0, "Minimal 0").max(100, "Maksimal 100").optional(),
  keterangan: z.string().trim().max(500, "Maksimal 500 karakter").optional(),
  ...temuan,
  alasanSusulan,
  koreksi: isiKoreksi.optional(),
});

export const isianKartuSchema = z.object({
  jenis: z.literal("kartu"),
  tanggal: isiTanggal,
  petugas: isiPetugas,
  items: z.object(Object.fromEntries(KODE_ITEM.map((k) => [k, z.enum(["normal", "masalah"], "Pilih Normal atau Masalah")])) as Record<KodeItem, typeof statusItem>),
  catatan: z.partialRecord(z.enum(KODE_ITEM as [KodeItem, ...KodeItem[]]), z.string().trim().max(500)),
  catatanUmum: z.string().trim().max(500).optional(),
  ...temuan,
  ups: z.object({
    bebanPersen: z.number("Beban harus angka").min(0, "Minimal 0").max(100, "Maksimal 100").optional(),
    estimasiCadanganMenit: z.number("Estimasi harus angka").min(0, "Minimal 0").max(1440, "Terlalu besar").optional(),
  }).optional(),
  alasanSusulan,
  koreksi: isiKoreksi.optional(),
}).superRefine((k, ctx) => {
  for (const kode of KODE_ITEM)
    if (k.items[kode] === "masalah" && !k.catatan[kode]) ctx.addIssue({ code: "custom", path: ["catatan", kode], message: "Catatan wajib untuk item bermasalah" });
  const u = k.ups;
  if (u && (u.bebanPersen === undefined) !== (u.estimasiCadanganMenit === undefined))
    ctx.addIssue({ code: "custom", path: ["ups"], message: "Isi beban dan estimasi cadangan sekaligus, atau kosongkan keduanya" });
});

export const isianKeamananSchema = z.object({
  jenis: z.literal("keamanan"),
  tanggal: isiTanggal,
  petugas: isiPetugas,
  items: z.object(Object.fromEntries(KODE_KEAMANAN.map((k) => [k, z.enum(["baik", "masalah"], "Pilih Baik atau Masalah")])) as Record<KodeKeamanan, typeof statusKeamanan>),
  catatan: z.record(z.string(), z.string().trim().max(500)),
  catatanUmum: z.string().trim().max(500).optional(),
}).superRefine((k, ctx) => {
  for (const kode of KODE_KEAMANAN)
    if (k.items[kode] === "masalah" && !k.catatan[kode]) ctx.addIssue({ code: "custom", path: ["catatan", kode], message: "Catatan wajib untuk item bermasalah" });
});

export const isianSchema = z.discriminatedUnion("jenis", [isianSuhuSchema, isianKartuSchema, isianKeamananSchema]);
export type Isian = z.infer<typeof isianSchema>;

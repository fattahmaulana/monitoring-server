"use server";
import { createHash, randomBytes } from "node:crypto";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { getData } from "@/lib/storage";
import { JADWAL } from "@/config/jadwal";
import { namaLibur } from "@/config/holidays";
import { KODE_ITEM, type KodeItem } from "@/config/kartu";
import { jendela, lewatBatas } from "@/lib/compliance";
import { BATAS, asalSah, batasIp, ipDiizinkan } from "@/lib/jaga";
import { buatLog, type EntriLog } from "@/lib/log";
import { isianSchema, type Data, type KartuRecord, type KeamananRecord, type Koreksi, type SuhuRecord } from "@/lib/schema";
import { KonflikError, loadMonth, tagBulan, ubahBulan } from "@/lib/storage";
import { bulanDari, fmtJamMenit, geserHari, tanggalValid, idMinggu, idSuhu, isoWib, pada, seninDari, tanggalJakarta, type Sesi } from "@/lib/time";

/**
 * Data untuk form, tanpa PIN. Sengaja tanpa nama petugas, catatan, dan rincian keamanan:
 * hanya apa yang sudah diisi (dan kapan), nilai suhu, dan status item Kartu Kontrol (sama dengan dashboard publik).
 */
export type DataForm = {
  sekarang: string;
  suhu: { id: string; sesi: Sesi; waktu: string; suhu: number; kelembapan: number | null }[];
  kartu: { id: string; waktu: string; items: KartuRecord["items"]; ups: KartuRecord["ups"] | null }[];
  keamanan: { id: string; waktu: string }[];
};

async function pengirim() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || "lokal";
  if (!ipDiizinkan(ip)) return { ip, tolak: "Form hanya bisa diisi dari jaringan rumah sakit." };
  if (!asalSah(h.get("origin"), h.get("x-forwarded-host") ?? h.get("host"))) return { ip, tolak: "Permintaan ditolak: asal halaman tidak dikenal." };
  return { ip, tolak: null };
}

const rentangForm = (hariIni: string) => [geserHari(hariIni, -JADWAL.susulanMaksHari - 7), hariIni] as const;

export async function bukaForm(): Promise<{ ok: true; form: DataForm } | { ok: false; pesan: string }> {
  const p = await pengirim();
  if (p.tolak) return { ok: false, pesan: p.tolak };
  const now = new Date();
  // Tanpa data contoh: record contoh tidak boleh membuat sesi tampak "sudah diisi" bagi petugas.
  const d = await getData(...rentangForm(tanggalJakarta(now)), { tanpaContoh: true });
  return {
    ok: true,
    form: {
      sekarang: now.toISOString(),
      suhu: d.suhu.map((r) => ({ id: r.id, sesi: r.sesi, waktu: r.waktuInput, suhu: r.suhu, kelembapan: r.kelembapan ?? null })),
      kartu: d.kartu.map((r) => ({ id: r.id, waktu: r.waktuInput, items: r.items, ups: r.ups ?? null })),
      keamanan: d.keamanan.map((r) => ({ id: r.id, waktu: r.waktuInput })),
    },
  };
}

export type HasilKirim =
  | { ok: true; jenis: "suhu" | "kartu" | "keamanan"; id: string; tanggal: string; waktu: string; koreksi: boolean; token?: string }
  | { ok: false; pesan: string; galat?: Record<string, string> };

class Tolak extends Error {}
const tolak = (pesan: string): never => { throw new Tolak(pesan); };
const galatDari = (issues: { path: PropertyKey[]; message: string }[]) => Object.fromEntries(issues.map((i) => [i.path.join("."), i.message]));
const kosongJadiUndefined = (s?: string) => (s ? s : undefined);
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** Jumlah isian (termasuk koreksi) yang dibuat hari ini, dari data tersimpan. */
const isianHariIni = (d: Data, hariIni: string) =>
  [...d.suhu, ...d.kartu, ...d.keamanan].reduce((n, r) =>
    n + (r.waktuInput.startsWith(hariIni) ? 1 : 0) + ("koreksi" in r ? (r.koreksi ?? []).filter((k) => k.waktu.startsWith(hariIni)).length : 0), 0);

export async function kirimIsian(input: unknown): Promise<HasilKirim> {
  const p = await pengirim();
  if (p.tolak) return { ok: false, pesan: p.tolak };
  // Kolom jebakan tersembunyi: hanya bot yang mengisinya.
  if (input && typeof input === "object" && (input as { situs?: unknown }).situs) return { ok: false, pesan: "Permintaan ditolak." };
  if (JSON.stringify(input ?? null).length > BATAS.bodiByte) return { ok: false, pesan: "Isian terlalu panjang." };
  const batas = batasIp(p.ip);
  if (batas) return { ok: false, pesan: batas };

  const v = isianSchema.safeParse(input);
  if (!v.success) return { ok: false, pesan: "Periksa kembali isian yang ditandai.", galat: galatDari(v.error.issues) };
  const x = v.data;

  // Waktu dan tanggal ditentukan dan diperiksa di server.
  const now = new Date();
  const hariIni = tanggalJakarta(now);
  if (x.tanggal > hariIni) return { ok: false, pesan: "Tanggal belum terjadi.", galat: { tanggal: "Tanggal belum terjadi" } };
  if (x.tanggal < geserHari(hariIni, -JADWAL.susulanMaksHari))
    return { ok: false, pesan: `Isian susulan paling lama ${JADWAL.susulanMaksHari} hari ke belakang.`, galat: { tanggal: "Terlalu lama" } };
  const libur = namaLibur(x.tanggal);
  if (libur) return { ok: false, pesan: `${libur}: hari libur, tidak ada isian.`, galat: { tanggal: "Hari libur" } };

  let susulan = false;
  if (x.jenis !== "keamanan") {
    const j = jendela(x.jenis === "suhu" ? x.sesi : "kartu");
    if (now < pada(x.tanggal, j.buka)) return { ok: false, pesan: `Belum waktunya. Pengisian dibuka pukul ${fmtJamMenit(j.buka)} WIB.` };
    susulan = lewatBatas(x.tanggal, x.jenis === "suhu" ? x.sesi : "kartu", now) && !x.koreksi;
    if (susulan && !x.alasanSusulan) return { ok: false, pesan: "Isian ini susulan. Tulis alasannya.", galat: { alasanSusulan: "Alasan susulan wajib diisi" } };
  }
  if (x.jenis !== "keamanan" && x.koreksi && !x.koreksi.alasan)
    return { ok: false, pesan: "Tulis alasan koreksi.", galat: { "koreksi.alasan": "Alasan koreksi wajib diisi" } };

  const waktu = isoWib(now);
  const ym = bulanDari(x.tanggal);
  const token = randomBytes(18).toString("base64url");
  let hasil = null as { id: string; koreksi: boolean } | null;

  try {
    // Batas harian global: dihitung dari data tersimpan, jadi berlaku di semua instance server.
    if (isianHariIni(await getData(...rentangForm(hariIni), { tanpaContoh: true }), hariIni) >= BATAS.perHari)
      tolak("Batas harian tercapai. Hubungi admin.");

    if (x.jenis === "keamanan") {
      // Minggu bisa melintasi dua bulan: periksa juga bulan Senin-nya.
      const id = idMinggu(x.tanggal);
      const senin = seninDari(x.tanggal);
      if (bulanDari(senin) !== ym && (await loadMonth(bulanDari(senin))).keamanan.some((r) => r.id === id)) tolak("Ceklis keamanan minggu ini sudah diisi.");
      await ubahBulan(ym, (d): Data => {
        if (d.keamanan.some((r) => r.id === id)) tolak("Ceklis keamanan minggu ini sudah diisi.");
        const catatan = Object.fromEntries(Object.entries(x.catatan).filter(([k, t]) => t && x.items[k as keyof typeof x.items] === "masalah"));
        const rec: KeamananRecord = { id, mingguMulai: senin, tanggal: x.tanggal, petugas: x.petugas, waktuInput: waktu, items: x.items, catatan, catatanUmum: kosongJadiUndefined(x.catatanUmum), sumber: "petugas", batal: sha(token) };
        hasil = { id, koreksi: false };
        return { ...d, keamanan: [...d.keamanan, rec] };
      });
    } else if (x.jenis === "suhu") {
      const id = idSuhu(x.tanggal, x.sesi);
      await ubahBulan(ym, (d): Data => {
        const lama = d.suhu.find((r) => r.id === id);
        if (lama && !x.koreksi) tolak(`Sesi ini sudah diisi pukul ${jamDari(lama.waktuInput)}. Pilih Koreksi jika perlu.`);
        let rec: SuhuRecord;
        if (lama) {
          // Koreksi tidak menghapus: nilai lama, alasan, dan waktu tercatat di riwayat koreksi.
          const k: Koreksi = { waktu, petugas: x.petugas, alasan: x.koreksi!.alasan!, nilaiLama: { suhu: lama.suhu, kelembapan: lama.kelembapan }, nilaiBaru: { suhu: x.suhu, kelembapan: x.kelembapan } };
          rec = { ...lama, suhu: x.suhu, kelembapan: x.kelembapan, keterangan: kosongJadiUndefined(x.keterangan) ?? lama.keterangan, kategori: x.kategori ?? lama.kategori, tingkat: x.tingkat ?? lama.tingkat, koreksi: [...(lama.koreksi ?? []), k], batal: undefined };
        } else {
          rec = {
            id, tanggal: x.tanggal, sesi: x.sesi, suhu: x.suhu, kelembapan: x.kelembapan, petugas: x.petugas, waktuInput: waktu,
            keterangan: kosongJadiUndefined(x.keterangan), kategori: x.kategori, tingkat: x.tingkat, ...(susulan ? { susulan: true, alasanSusulan: x.alasanSusulan } : {}), sumber: "petugas", batal: sha(token),
          };
        }
        hasil = { id, koreksi: !!lama };
        return { ...d, suhu: [...d.suhu.filter((r) => r.id !== id), rec] };
      });
    } else {
      const id = x.tanggal;
      const catatan = Object.fromEntries(KODE_ITEM.filter((k) => x.items[k] === "masalah" && x.catatan[k]).map((k) => [k, x.catatan[k]!])) as KartuRecord["catatan"];
      const ups = x.ups?.bebanPersen !== undefined && x.ups.estimasiCadanganMenit !== undefined
        ? { bebanPersen: x.ups.bebanPersen, estimasiCadanganMenit: x.ups.estimasiCadanganMenit } : undefined;
      await ubahBulan(ym, (d): Data => {
        const lama = d.kartu.find((r) => r.id === id);
        if (lama && !x.koreksi) tolak(`Kartu Kontrol tanggal ini sudah diisi pukul ${jamDari(lama.waktuInput)}. Pilih Koreksi jika perlu.`);
        let rec: KartuRecord;
        if (lama) {
          const berubah = KODE_ITEM.filter((k) => lama.items[k] !== x.items[k]);
          const k: Koreksi = {
            waktu, petugas: x.petugas, alasan: x.koreksi!.alasan!, nilaiLama: {}, nilaiBaru: {},
            itemLama: Object.fromEntries(berubah.map((c) => [c, lama.items[c]])), itemBaru: Object.fromEntries(berubah.map((c: KodeItem) => [c, x.items[c]])),
          };
          // Catatan lama tetap ada; catatan baru ditambahkan untuk item yang kini bermasalah.
          rec = { ...lama, items: x.items, catatan: { ...lama.catatan, ...catatan }, catatanUmum: kosongJadiUndefined(x.catatanUmum) ?? lama.catatanUmum, kategori: x.kategori ?? lama.kategori, tingkat: x.tingkat ?? lama.tingkat, ups: ups ?? lama.ups, koreksi: [...(lama.koreksi ?? []), k], batal: undefined };
        } else {
          rec = {
            id, tanggal: x.tanggal, petugas: x.petugas, waktuInput: waktu, items: x.items, catatan, catatanUmum: kosongJadiUndefined(x.catatanUmum), ups, kategori: x.kategori, tingkat: x.tingkat,
            ...(susulan ? { susulan: true, alasanSusulan: x.alasanSusulan } : {}), sumber: "petugas", batal: sha(token),
          };
        }
        hasil = { id, koreksi: !!lama };
        return { ...d, kartu: [...d.kartu.filter((r) => r.id !== id), rec] };
      });
    }
  } catch (e) {
    if (e instanceof Tolak) return { ok: false, pesan: e.message };
    if (e instanceof KonflikError) return { ok: false, pesan: "Data sedang diubah bersamaan oleh perangkat lain. Isian Anda masih ada, silakan kirim lagi. Data belum tersimpan." };
    console.error("Gagal menyimpan ke Blob", e);
    return { ok: false, pesan: "Penyimpanan tidak dapat dihubungi. Data belum tersimpan. Isian Anda masih ada, coba kirim lagi beberapa saat." };
  }

  updateTag(tagBulan(ym));
  const h = hasil!;
  // Nama petugas tidak dikirim balik ke browser.
  return { ok: true, jenis: x.jenis, id: h.id, tanggal: x.tanggal, waktu, koreksi: h.koreksi, ...(h.koreksi ? {} : { token }) };
}

const jamDari = (iso: string) => iso.slice(11, 16).replace(":", ".");

/**
 * "Batalkan" dalam 30 detik setelah menyimpan, hanya dari perangkat yang menyimpan (token sekali pakai).
 * Satu-satunya penghapusan yang ada: isian baru milik pengirim sendiri, sebelum dipakai siapa pun. Koreksi tidak bisa dibatalkan.
 */
export async function batalkanIsian(input: { jenis: "suhu" | "kartu" | "keamanan"; id: string; tanggal: string; token: string }): Promise<{ ok: boolean; pesan: string }> {
  const p = await pengirim();
  if (p.tolak) return { ok: false, pesan: p.tolak };
  const batas = batasIp(p.ip);
  if (batas) return { ok: false, pesan: batas };
  if (!input || typeof input.token !== "string" || typeof input.id !== "string" || typeof input.tanggal !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.tanggal))
    return { ok: false, pesan: "Permintaan tidak valid." };
  const kunci = input.jenis === "suhu" ? "suhu" : input.jenis === "kartu" ? "kartu" : input.jenis === "keamanan" ? "keamanan" : null;
  if (!kunci) return { ok: false, pesan: "Permintaan tidak valid." };
  const ym = bulanDari(input.tanggal);
  try {
    await ubahBulan(ym, (d): Data => {
      const list = d[kunci] as { id: string; waktuInput: string; batal?: string }[];
      const r = list.find((x) => x.id === input.id);
      if (!r || !r.batal || r.batal !== sha(input.token)) tolak("Isian ini tidak bisa dibatalkan dari perangkat ini.");
      if (Date.now() - Date.parse(r!.waktuInput) > (BATAS.batalDetik + 5) * 1000) tolak("Waktu membatalkan sudah lewat. Gunakan Koreksi.");
      return { ...d, [kunci]: list.filter((x) => x !== r) };
    });
  } catch (e) {
    if (e instanceof Tolak) return { ok: false, pesan: e.message };
    console.error("Gagal membatalkan", e);
    return { ok: false, pesan: "Penyimpanan tidak dapat dihubungi. Isian belum dibatalkan." };
  }
  updateTag(tagBulan(ym));
  return { ok: true, pesan: "Isian dibatalkan." };
}

/**
 * Log pemeriksaan untuk tab Riwayat: berisi nama petugas dan catatan atas permintaan pengguna.
 * Dilindungi pemeriksaan Origin dan FORM_ALLOWED_IPS yang sama dengan form. Data contoh ikut (ditandai) selama DEMO_MODE.
 */
export async function muatLog(dari: string, sampai: string): Promise<{ ok: true; entri: EntriLog[] } | { ok: false; pesan: string }> {
  const p = await pengirim();
  if (p.tolak) return { ok: false, pesan: p.tolak };
  const now = new Date();
  const hariIni = tanggalJakarta(now);
  if (typeof dari !== "string" || typeof sampai !== "string" || !tanggalValid(dari) || !tanggalValid(sampai) || dari > sampai)
    return { ok: false, pesan: "Periode tidak valid." };
  const akhir = sampai > hariIni ? hariIni : sampai;
  if (dari > akhir) return { ok: true, entri: [] };
  if (Date.parse(akhir) - Date.parse(dari) > 370 * 86_400_000) return { ok: false, pesan: "Periode paling panjang satu tahun." };
  try {
    return { ok: true, entri: buatLog(await getData(dari, akhir), dari, akhir, now) };
  } catch (e) {
    console.error("Gagal memuat log", e);
    return { ok: false, pesan: "Penyimpanan tidak dapat dihubungi. Log belum bisa dimuat." };
  }
}

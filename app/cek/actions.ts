"use server";
import { updateTag } from "next/cache";
import { JADWAL } from "@/config/jadwal";
import { namaLibur } from "@/config/holidays";
import { KODE_ITEM, type KodeItem } from "@/config/kartu";
import { jendela, lewatBatas } from "@/lib/compliance";
import { isianSchema, type Data, type KartuRecord, type KeamananRecord, type Koreksi, type SuhuRecord } from "@/lib/schema";
import { sesiValid } from "@/lib/sesi-server";
import { KonflikError, loadMonth, tagBulan, ubahBulan } from "@/lib/storage";
import { bulanDari, fmtJamMenit, geserHari, idMinggu, idSuhu, isoWib, pada, seninDari, tanggalJakarta } from "@/lib/time";

export type HasilKirim =
  | { ok: true; jenis: "suhu"; record: SuhuRecord }
  | { ok: true; jenis: "kartu"; record: KartuRecord }
  | { ok: true; jenis: "keamanan"; record: KeamananRecord }
  | { ok: false; pesan: string; galat?: Record<string, string>; masukUlang?: boolean };

class Tolak extends Error {}
const tolak = (pesan: string): never => { throw new Tolak(pesan); };
const galatDari = (issues: { path: PropertyKey[]; message: string }[]) => Object.fromEntries(issues.map((i) => [i.path.join("."), i.message]));
const kosongJadiUndefined = (s?: string) => (s ? s : undefined);

export async function kirimIsian(input: unknown): Promise<HasilKirim> {
  if (!(await sesiValid())) return { ok: false, masukUlang: true, pesan: "Sesi berakhir. Masuk ulang dengan PIN, isian Anda tersimpan sebagai draf." };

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
  let simpan = null as SuhuRecord | KartuRecord | KeamananRecord | null;

  try {
    if (x.jenis === "keamanan") {
      // Minggu bisa melintasi dua bulan: periksa juga bulan Senin-nya.
      const id = idMinggu(x.tanggal);
      const senin = seninDari(x.tanggal);
      if (bulanDari(senin) !== ym && (await loadMonth(bulanDari(senin))).keamanan.some((r) => r.id === id)) tolak("Ceklis keamanan minggu ini sudah diisi.");
      await ubahBulan(ym, (d): Data => {
        if (d.keamanan.some((r) => r.id === id)) tolak("Ceklis keamanan minggu ini sudah diisi.");
        const catatan = Object.fromEntries(Object.entries(x.catatan).filter(([k, t]) => t && x.items[k as keyof typeof x.items] === "masalah"));
        simpan = { id, mingguMulai: senin, tanggal: x.tanggal, petugas: x.petugas, waktuInput: waktu, items: x.items, catatan, catatanUmum: kosongJadiUndefined(x.catatanUmum), sumber: "petugas" };
        return { ...d, keamanan: [...d.keamanan, simpan] };
      });
    } else if (x.jenis === "suhu") {
      const id = idSuhu(x.tanggal, x.sesi);
      await ubahBulan(ym, (d): Data => {
        const lama = d.suhu.find((r) => r.id === id);
        if (lama && !x.koreksi) tolak("Sesi ini sudah diisi. Muat ulang halaman untuk melihat isinya, lalu pilih koreksi jika perlu.");
        let rec: SuhuRecord;
        if (lama) {
          const k: Koreksi = { waktu, petugas: x.petugas, alasan: x.koreksi!.alasan!, nilaiLama: { suhu: lama.suhu, kelembapan: lama.kelembapan }, nilaiBaru: { suhu: x.suhu, kelembapan: x.kelembapan } };
          rec = { ...lama, suhu: x.suhu, kelembapan: x.kelembapan, keterangan: kosongJadiUndefined(x.keterangan), koreksi: [...(lama.koreksi ?? []), k] };
        } else {
          rec = {
            id, tanggal: x.tanggal, sesi: x.sesi, suhu: x.suhu, kelembapan: x.kelembapan, petugas: x.petugas, waktuInput: waktu,
            keterangan: kosongJadiUndefined(x.keterangan), ...(susulan ? { susulan: true, alasanSusulan: x.alasanSusulan } : {}), sumber: "petugas",
          };
        }
        simpan = rec;
        return { ...d, suhu: [...d.suhu.filter((r) => r.id !== id), rec] };
      });
    } else {
      const id = x.tanggal;
      const catatan = Object.fromEntries(KODE_ITEM.filter((k) => x.items[k] === "masalah" && x.catatan[k]).map((k) => [k, x.catatan[k]!])) as KartuRecord["catatan"];
      const ups = x.ups?.bebanPersen !== undefined && x.ups.estimasiCadanganMenit !== undefined
        ? { bebanPersen: x.ups.bebanPersen, estimasiCadanganMenit: x.ups.estimasiCadanganMenit } : undefined;
      await ubahBulan(ym, (d): Data => {
        const lama = d.kartu.find((r) => r.id === id);
        if (lama && !x.koreksi) tolak("Kartu Kontrol tanggal ini sudah diisi. Muat ulang halaman untuk melihat isinya, lalu pilih koreksi jika perlu.");
        let rec: KartuRecord;
        if (lama) {
          const berubah = KODE_ITEM.filter((k) => lama.items[k] !== x.items[k]);
          const k: Koreksi = {
            waktu, petugas: x.petugas, alasan: x.koreksi!.alasan!, nilaiLama: {}, nilaiBaru: {},
            itemLama: Object.fromEntries(berubah.map((c) => [c, lama.items[c]])), itemBaru: Object.fromEntries(berubah.map((c: KodeItem) => [c, x.items[c]])),
          };
          rec = { ...lama, items: x.items, catatan, catatanUmum: kosongJadiUndefined(x.catatanUmum), ups, koreksi: [...(lama.koreksi ?? []), k] };
        } else {
          rec = {
            id, tanggal: x.tanggal, petugas: x.petugas, waktuInput: waktu, items: x.items, catatan, catatanUmum: kosongJadiUndefined(x.catatanUmum), ups,
            ...(susulan ? { susulan: true, alasanSusulan: x.alasanSusulan } : {}), sumber: "petugas",
          };
        }
        simpan = rec;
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
  const r = simpan!;
  return x.jenis === "suhu" ? { ok: true, jenis: "suhu", record: r as SuhuRecord }
    : x.jenis === "kartu" ? { ok: true, jenis: "kartu", record: r as KartuRecord }
    : { ok: true, jenis: "keamanan", record: r as KeamananRecord };
}

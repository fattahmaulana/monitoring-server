import { ITEM_KEAMANAN, KELOMPOK_KARTU, KODE_KEAMANAN, type KodeKeamanan } from "@/config/kartu";
import type { Data, KartuRecord, KeamananRecord, SuhuRecord } from "@/lib/schema";
import { levelDari, masalahKartu, masalahSuhu, type Level } from "@/lib/status";
import { SESI_INFO, fmt1, geserHari, tanggalValid } from "@/lib/time";

export const JENIS = { suhu: "Cek suhu", kartu: "Kartu Kontrol", keamanan: "Keamanan mingguan" } as const;
export const STATUS = { normal: "Normal", masalah: "Ada masalah", susulan: "Susulan", koreksi: "Dikoreksi" } as const;
export type Jenis = keyof typeof JENIS;
export type Filter = { dari: string; sampai: string; petugas: string; jenis: Jenis | ""; status: keyof typeof STATUS | ""; hal: number };

export type Baris =
  | { jenis: "suhu"; r: SuhuRecord; level: Level; ringkas: string }
  | { jenis: "kartu"; r: KartuRecord; level: Level; ringkas: string }
  | { jenis: "keamanan"; r: KeamananRecord; level: Level; ringkas: string };

/** Baca filter dari URL. Nilai tidak sah diganti nilai bawaan (30 hari terakhir). */
export function bacaFilter(q: Record<string, string | string[] | undefined>, hariIni: string): Filter {
  const s = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  let dari = tanggalValid(s("dari")) ? s("dari") : geserHari(hariIni, -29);
  let sampai = tanggalValid(s("sampai")) ? s("sampai") : hariIni;
  if (dari > sampai) [dari, sampai] = [sampai, dari];
  if (sampai > hariIni) sampai = hariIni;
  if (dari < geserHari(sampai, -365)) dari = geserHari(sampai, -365); // batasi 1 tahun: 13 file bulan maksimal
  const jenis = s("jenis") in JENIS ? (s("jenis") as Jenis) : "";
  const status = s("status") in STATUS ? (s("status") as Filter["status"]) : "";
  return { dari, sampai, petugas: s("petugas").slice(0, 60), jenis, status, hal: Math.max(1, Number.parseInt(s("hal")) || 1) };
}

const masalahKeamanan = (r: KeamananRecord) => KODE_KEAMANAN.filter((k) => r.items[k] === "masalah");

export function barisRiwayat(d: Data, f: Filter): Baris[] {
  const semua: Baris[] = [
    ...d.suhu.map((r) => {
      const m = masalahSuhu(r);
      return { jenis: "suhu" as const, r, level: levelDari(m), ringkas: `${SESI_INFO[r.sesi].label}: ${fmt1(r.suhu)} °C${r.kelembapan === undefined ? "" : `, ${r.kelembapan}%`}` };
    }),
    ...d.kartu.map((r) => {
      const m = masalahKartu(r);
      return { jenis: "kartu" as const, r, level: levelDari(m), ringkas: m.length ? m.map((x) => x.kunci).join(", ") + " bermasalah" : "18 item normal" };
    }),
    ...d.keamanan.map((r) => {
      const m = masalahKeamanan(r);
      return { jenis: "keamanan" as const, r, level: (m.length ? "waspada" : "normal") as Level, ringkas: m.length ? `${m.length} item bermasalah` : "5 item baik" };
    }),
  ];
  return semua
    .filter((b) => (!f.jenis || b.jenis === f.jenis) && (!f.petugas || b.r.petugas === f.petugas))
    .filter((b) => {
      if (f.status === "normal") return b.level === "normal";
      if (f.status === "masalah") return b.level !== "normal";
      if (f.status === "susulan") return "susulan" in b.r && !!b.r.susulan;
      if (f.status === "koreksi") return "koreksi" in b.r && !!b.r.koreksi?.length;
      return true;
    })
    .sort((a, b) => b.r.waktuInput.localeCompare(a.r.waktuInput));
}

// ---------- CSV ----------
// Format Excel Indonesia: pemisah titik koma, desimal koma.
const sel = (v: unknown) => {
  const s = v === undefined || v === null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v);
  // Cegah formula injection di Excel; kutip semua sel.
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};
const KODE_KARTU = KELOMPOK_KARTU.flatMap((g) => g.item.map(([k]) => k));

export function keCsv(b: Baris[]): string {
  const kepala = ["jenis", "id", "tanggal", "sesi", "petugas", "waktu_input", "suhu_c", "kelembapan_persen", "status", "susulan", "alasan_susulan",
    ...KODE_KARTU, "ups_beban_persen", "ups_cadangan_menit", ...KODE_KEAMANAN.map((k) => `keamanan_${k}`), "catatan", "jumlah_koreksi", "koreksi"];
  const baris = b.map(({ jenis, r, level }) => {
    const sr = jenis === "suhu" ? (r as SuhuRecord) : undefined;
    const kr = jenis === "kartu" ? (r as KartuRecord) : undefined;
    const ar = jenis === "keamanan" ? (r as KeamananRecord) : undefined;
    const catatan = [
      ...Object.entries(kr?.catatan ?? {}).map(([k, v]) => `${k}: ${v}`),
      ...Object.entries(ar?.catatan ?? {}).map(([k, v]) => `${ITEM_KEAMANAN[k as KodeKeamanan]}: ${v}`),
      sr?.keterangan, kr?.catatanUmum, ar?.catatanUmum,
    ].filter(Boolean).join(" | ");
    const kor = (sr ?? kr)?.koreksi ?? [];
    return [jenis, r.id, r.tanggal, sr ? sr.sesi : "", r.petugas, r.waktuInput, sr?.suhu, sr?.kelembapan, level, (sr ?? kr)?.susulan ? "ya" : "", (sr ?? kr)?.alasanSusulan,
      ...KODE_KARTU.map((k) => kr?.items[k] ?? ""), kr?.ups?.bebanPersen, kr?.ups?.estimasiCadanganMenit, ...KODE_KEAMANAN.map((k) => ar?.items[k] ?? ""),
      catatan, kor.length || "", kor.map((k) => `${k.waktu} ${k.petugas}: ${k.alasan}`).join(" | ")].map(sel).join(";");
  });
  return "\uFEFF" + [kepala.map(sel).join(";"), ...baris].join("\r\n") + "\r\n";
}

import { JADWAL } from "@/config/jadwal";

// Asia/Jakarta = UTC+7 tanpa DST, jadi offset tetap aman dipakai untuk aritmetika tanggal.
const OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86400_000;

export const SESI = ["pagi", "siang"] as const;
export type Sesi = (typeof SESI)[number];
const jamTeks = ([j, m]: readonly [number, number]) => `${String(j).padStart(2, "0")}.${String(m).padStart(2, "0")}`;
export const SESI_INFO: Record<Sesi, { label: string; jam: string }> = {
  pagi: { label: JADWAL.sesi.pagi.label, jam: jamTeks(JADWAL.sesi.pagi.jam) },
  siang: { label: JADWAL.sesi.siang.label, jam: jamTeks(JADWAL.sesi.siang.jam) },
};
export const fmtJamMenit = jamTeks;

/** "YYYY-MM-DD" menurut kalender Jakarta. */
export function tanggalJakarta(d: Date = new Date()): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
/** Menit sejak 00.00 WIB. */
export const menitJakarta = (d: Date) => Math.floor(((d.getTime() + OFFSET_MS) % DAY_MS) / 60_000);

export function geserHari(tanggal: string, n: number): string {
  return new Date(Date.parse(tanggal + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
}

/** Tanggal benar-benar ada di kalender (menolak 2026-02-30). */
export const tanggalValid = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(t + "T00:00:00Z").toISOString().startsWith(t);

/** Waktu UTC untuk jam WIB tertentu pada tanggal Jakarta. */
export function pada(tanggal: string, [j, m]: readonly [number, number]): Date {
  return new Date(Date.parse(tanggal + "T00:00:00Z") + (j * 60 + m) * 60_000 - OFFSET_MS);
}
export const waktuSesi = (tanggal: string, sesi: Sesi) => pada(tanggal, JADWAL.sesi[sesi].jam);

/** ISO dengan offset WIB, misalnya 2026-12-15T08:22:47+07:00 (format seed dan Blob). */
export const isoWib = (d: Date) => new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 19) + "+07:00";

export const idSuhu = (tanggal: string, sesi: Sesi) => `${tanggal}_${sesi}`;
export const bulanDari = (tanggal: string) => tanggal.slice(0, 7);

/** Senin pada minggu tanggal tersebut. */
export const seninDari = (t: string) => geserHari(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7));
/** ID minggu ISO 8601, misalnya "2026-W19". */
export function idMinggu(t: string): string {
  const kamis = geserHari(seninDari(t), 3);
  const tahun = kamis.slice(0, 4);
  const minggu = Math.floor((Date.parse(kamis) - Date.parse(`${tahun}-01-01`)) / (7 * DAY_MS)) + 1;
  return `${tahun}-W${String(minggu).padStart(2, "0")}`;
}

/** Daftar "YYYY-MM" dari tanggal awal sampai akhir (inklusif). */
export function daftarBulan(dari: string, sampai: string): string[] {
  const out: string[] = [];
  let [y, m] = dari.slice(0, 7).split("-").map(Number);
  const akhir = sampai.slice(0, 7);
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    out.push(ym);
    if (ym >= akhir) return out;
    if (++m > 12) { m = 1; y++; }
  }
}
export const hariDalamBulan = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

const TZ = "Asia/Jakarta";
const fTanggal = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
const fTanggalPendek = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: TZ });
const fJam = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const fHari = new Intl.DateTimeFormat("id-ID", { weekday: "long", timeZone: TZ });
const fHariLengkap = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const fBulan = new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric", timeZone: TZ });
const fBulanPanjang = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: TZ });

const asDate = (d: Date | string) => (typeof d === "string" ? new Date(d.length === 10 ? d + "T05:00:00Z" : d) : d);
/** 15 Des 2026 */
export const fmtTanggal = (d: Date | string) => fTanggal.format(asDate(d));
export const fmtTanggalPendek = (d: Date | string) => fTanggalPendek.format(asDate(d));
/** 08.00 */
export const fmtJam = (d: Date | string) => fJam.format(asDate(d));
/** 15 Des 2026, 08.00 WIB */
export const fmtWaktu = (d: Date | string) => `${fmtTanggal(d)}, ${fmtJam(d)} WIB`;
/** Nama hari dihitung dari tanggal, misalnya "Selasa". */
export const namaHari = (d: Date | string) => fHari.format(asDate(d));
export const fmtHari = (d: Date | string) => fHariLengkap.format(asDate(d));
export const fmtBulan = (ym: string) => fBulan.format(asDate(ym + "-15"));
export const fmtBulanPanjang = (ym: string) => fBulanPanjang.format(asDate(ym + "-15"));

/** 22,4 */
export const fmt1 = (n: number) => n.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Terima "22,4" atau "22.4". Kembalikan null jika bukan angka. */
export function parseDesimal(s: string): number | null {
  const t = s.trim();
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(",", "."));
}

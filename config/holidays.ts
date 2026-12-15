import data from "@/data/holidays.json";
import { JADWAL } from "@/config/jadwal";

const LIBUR = new Map(data.hari.map((h) => [h.tanggal, h.nama]));

export const hariDalamMinggu = (tanggal: string) => new Date(tanggal + "T00:00:00Z").getUTCDay(); // 0 = Minggu

/** null jika hari kerja; selain itu nama liburnya ("Minggu" atau nama hari besar). */
export function namaLibur(tanggal: string): string | null {
  const libur = LIBUR.get(tanggal);
  if (libur) return libur;
  return (JADWAL.hariKerja as readonly number[]).includes(hariDalamMinggu(tanggal)) ? null : "Minggu";
}
export const isHariKerja = (tanggal: string) => namaLibur(tanggal) === null;

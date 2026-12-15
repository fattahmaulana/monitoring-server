import "server-only";
import { getData } from "@/lib/storage";
import { ringkas } from "@/lib/ringkasan";
import { seedAktif } from "@/lib/seed";
import { geserHari, tanggalJakarta } from "@/lib/time";

export const VERSI = process.env.NEXT_PUBLIC_VERSI ?? "dev";

export async function getRingkasan(now: Date) {
  const hariIni = tanggalJakarta(now);
  const r = ringkas(await getData(geserHari(hariIni, -364), hariIni), now, VERSI);
  // Selama mode demo aktif, lencana "Data contoh" selalu tampil di setiap slide.
  return { ...r, dataContoh: r.dataContoh || seedAktif() };
}

/** Waktu tiruan untuk menguji tampilan (Minggu, libur, kejadian lama). Hanya di development. */
export function waktuUji(simulasi: unknown): Date {
  if (process.env.NODE_ENV !== "production" && typeof simulasi === "string" && !Number.isNaN(Date.parse(simulasi))) return new Date(simulasi);
  return new Date();
}

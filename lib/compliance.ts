import { JADWAL } from "@/config/jadwal";
import { namaLibur } from "@/config/holidays";
import { SESI, type Sesi, geserHari, bulanDari, pada } from "@/lib/time";

export type StatusSlot = "selesai" | "belum" | "perlu" | "terlewat" | "libur";
export const LABEL_SLOT: Record<StatusSlot, string> = {
  selesai: "Selesai",
  belum: "Belum waktunya",
  perlu: "Menunggu diisi",
  terlewat: "Terlewat",
  libur: "Libur",
};

type Jendela = { buka: readonly [number, number]; batas: readonly [number, number] };
export const jendela = (jenis: Sesi | "kartu"): Jendela => (jenis === "kartu" ? JADWAL.kartu : JADWAL.sesi[jenis]);

/** Status satu kewajiban (sesi suhu atau Kartu Kontrol) pada satu tanggal. */
export function statusSlot(tanggal: string, jenis: Sesi | "kartu", terisi: boolean, now: Date): StatusSlot {
  if (terisi) return "selesai";
  if (namaLibur(tanggal)) return "libur";
  const j = jendela(jenis);
  if (now < pada(tanggal, j.buka)) return "belum";
  if (now <= pada(tanggal, j.batas)) return "perlu";
  return "terlewat";
}

/** Isian setelah batas waktu dianggap susulan. */
export const lewatBatas = (tanggal: string, jenis: Sesi | "kartu", waktu: Date) => waktu > pada(tanggal, jendela(jenis).batas);

export type HariKepatuhan = { tanggal: string; libur: string | null; terisi: number; wajib: number; terlewat: string[] };

/**
 * Kepatuhan harian: 2 sesi suhu + 1 Kartu Kontrol per hari kerja.
 * Hari libur tidak wajib. "wajib" hanya menghitung yang sudah lewat batas atau sudah terisi.
 */
export function kepatuhanHarian(dari: string, sampai: string, ada: { suhu: Set<string>; kartu: Set<string> }, now: Date): HariKepatuhan[] {
  const out: HariKepatuhan[] = [];
  for (let t = dari; t <= sampai; t = geserHari(t, 1)) {
    const libur = namaLibur(t);
    let terisi = 0, wajib = 0;
    const terlewat: string[] = [];
    const cek = (jenis: Sesi | "kartu", isi: boolean, label: string) => {
      const st = statusSlot(t, jenis, isi, now);
      if (st === "selesai") { terisi++; if (!libur) wajib++; }
      else if (st === "terlewat") { wajib++; terlewat.push(label); }
    };
    for (const s of SESI) cek(s, ada.suhu.has(`${t}_${s}`), `Suhu ${JADWAL.sesi[s].label}`);
    cek("kartu", ada.kartu.has(t), "Kartu Kontrol");
    out.push({ tanggal: t, libur, terisi: libur ? 0 : terisi, wajib, terlewat });
  }
  return out;
}

export function kepatuhanBulanan(hari: HariKepatuhan[]) {
  const m = new Map<string, { terisi: number; wajib: number }>();
  for (const h of hari) {
    const b = m.get(bulanDari(h.tanggal)) ?? { terisi: 0, wajib: 0 };
    b.terisi += h.terisi;
    b.wajib += h.wajib;
    m.set(bulanDari(h.tanggal), b);
  }
  return [...m].map(([bulan, v]) => ({ bulan, ...v, persen: v.wajib ? (v.terisi / v.wajib) * 100 : null }));
}

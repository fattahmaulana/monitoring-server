import { AMBANG, ITEM_KRITIS } from "@/config/thresholds";
import { KODE_ITEM, LABEL_ITEM, type KodeItem } from "@/config/kartu";
import type { KartuRecord, SuhuRecord } from "@/lib/schema";

export type Level = "normal" | "waspada" | "kritis";
const RANK: Record<Level, number> = { normal: 0, waspada: 1, kritis: 2 };
export const terburuk = (ls: (Level | null | undefined)[]): Level =>
  ls.reduce<Level>((a, b) => (b && RANK[b] > RANK[a] ? b : a), "normal");

function rentang(v: number, a: { normal: readonly number[]; waspada: readonly number[] }): Level {
  if (v >= a.normal[0] && v <= a.normal[1]) return "normal";
  if (v >= a.waspada[0] && v <= a.waspada[1]) return "waspada";
  return "kritis";
}
export const levelSuhu = (v: number) => rentang(v, AMBANG.suhu);
export const levelKelembapan = (v: number) => rentang(v, AMBANG.kelembapan);
export const levelCadangan = (menit: number): Level =>
  menit < AMBANG.cadanganUps.kritisDiBawah ? "kritis" : menit < AMBANG.cadanganUps.waspadaDiBawah ? "waspada" : "normal";
export const levelBeban = (v: number): Level =>
  v > AMBANG.beban.kritisDiAtas ? "kritis" : v > AMBANG.beban.waspadaDiAtas ? "waspada" : "normal";
export const levelItem = (kode: KodeItem, s: "normal" | "masalah"): Level =>
  s === "normal" ? "normal" : (ITEM_KRITIS as readonly string[]).includes(kode) ? "kritis" : "waspada";

/** Panel dashboard tempat masalah ditampilkan, untuk urutan slide dan banner. */
export type Panel = "kondisi" | "kartu" | "perangkat";
export type Masalah = { kunci: string; judul: string; level: Level; panel: Panel };

const id = (v: number) => v.toLocaleString("id-ID");

export function masalahSuhu(r: Pick<SuhuRecord, "suhu" | "kelembapan">): Masalah[] {
  const out: Masalah[] = [];
  const ls = levelSuhu(r.suhu);
  if (ls !== "normal") out.push({ kunci: "suhu", panel: "kondisi", level: ls, judul: `Suhu ${r.suhu > AMBANG.suhu.normal[1] ? "di atas" : "di bawah"} batas (${id(r.suhu)} °C)` });
  if (r.kelembapan !== undefined) {
    const lk = levelKelembapan(r.kelembapan);
    if (lk !== "normal") out.push({ kunci: "kelembapan", panel: "kondisi", level: lk, judul: `Kelembapan ${r.kelembapan > AMBANG.kelembapan.normal[1] ? "di atas" : "di bawah"} batas (${r.kelembapan}%)` });
  }
  return out;
}

const PANEL_PERANGKAT = new Set<string>(["C1", "C2", "D1", "D2", "D3", "E1", "E2"]);

/** Masalah Kartu Kontrol ditulis sebagai label item dan status, tanpa isi catatan. */
export function masalahKartu(k: Pick<KartuRecord, "items" | "ups">): Masalah[] {
  const out: Masalah[] = [];
  for (const kode of KODE_ITEM)
    if (k.items[kode] === "masalah")
      out.push({ kunci: kode, panel: PANEL_PERANGKAT.has(kode) ? "perangkat" : "kartu", level: levelItem(kode, "masalah"), judul: `${kode} ${LABEL_ITEM[kode]}: bermasalah` });
  if (k.ups) {
    const lc = levelCadangan(k.ups.estimasiCadanganMenit);
    if (lc !== "normal") out.push({ kunci: "cadangan", panel: "perangkat", level: lc, judul: `Cadangan UPS ${k.ups.estimasiCadanganMenit} menit` });
    const lb = levelBeban(k.ups.bebanPersen);
    if (lb !== "normal") out.push({ kunci: "beban", panel: "perangkat", level: lb, judul: `Beban UPS ${k.ups.bebanPersen}%` });
  }
  return out;
}

export const urutMasalah = (m: Masalah[]) => [...m].sort((a, b) => RANK[b.level] - RANK[a.level]);
export const levelDari = (m: Masalah[]) => terburuk(m.map((x) => x.level));

export const LABEL_LEVEL: Record<Level, string> = { normal: "Normal", waspada: "Waspada", kritis: "Kritis" };

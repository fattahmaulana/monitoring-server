import { KELOMPOK_KARTU } from "@/config/kartu";
import { namaLibur } from "@/config/holidays";
import { statusSlot } from "@/lib/compliance";
import type { Data } from "@/lib/schema";
import { masalahKartu, masalahSuhu } from "@/lib/status";
import { SESI, geserHari, idSuhu } from "@/lib/time";

/** Satu baris log pemeriksaan: isian petugas (selesai) atau sesi yang terlewat. */
export type EntriLog = {
  id: string;
  tanggal: string;
  /** "08.12" WIB; null untuk sesi terlewat. */
  jam: string | null;
  sesi: "pagi" | "siang" | "kartu";
  status: "selesai" | "terlewat";
  petugas: string | null;
  suhu: number | null;
  kelembapan: number | null;
  ups: number | null;
  /** Per kelompok A–E: normal atau masalah (hanya Kartu Kontrol). */
  kelompok: Record<string, "normal" | "masalah"> | null;
  catatan: string[];
  kategori: string | null;
  tingkat: "info" | "tindak" | null;
  /** Ada nilai di luar batas, item bermasalah, atau catatan "Perlu tindak lanjut". */
  temuan: boolean;
  contoh: boolean;
  susulan: boolean;
  koreksi: number;
};

const jamDari = (iso: string) => iso.slice(11, 16).replace(":", ".");

/**
 * Log untuk rentang tanggal (inklusif). Hari sebelum isian pertama dalam rentang tidak dihitung terlewat.
 * shortcut: "mulai" dihitung dari data di rentang ini saja; rentang yang diawali hari kosong menganggap pemantauan belum mulai.
 */
export function buatLog(d: Data, dari: string, sampai: string, now: Date): EntriLog[] {
  const out: EntriLog[] = [];
  for (const r of d.suhu) {
    if (r.tanggal < dari || r.tanggal > sampai) continue;
    out.push({
      id: r.id, tanggal: r.tanggal, jam: jamDari(r.waktuInput), sesi: r.sesi, status: "selesai", petugas: r.petugas,
      suhu: r.suhu, kelembapan: r.kelembapan ?? null, ups: null, kelompok: null,
      catatan: r.keterangan ? [r.keterangan] : [], kategori: r.kategori ?? null, tingkat: r.tingkat ?? null,
      temuan: masalahSuhu(r).length > 0 || r.tingkat === "tindak", contoh: r.sumber === "contoh", susulan: !!r.susulan, koreksi: r.koreksi?.length ?? 0,
    });
  }
  for (const r of d.kartu) {
    if (r.tanggal < dari || r.tanggal > sampai) continue;
    out.push({
      id: `${r.id}_kartu`, tanggal: r.tanggal, jam: jamDari(r.waktuInput), sesi: "kartu", status: "selesai", petugas: r.petugas,
      suhu: null, kelembapan: null, ups: r.ups?.bebanPersen ?? null,
      kelompok: Object.fromEntries(KELOMPOK_KARTU.map((g) => [g.kode, g.item.some(([c]) => r.items[c] === "masalah") ? "masalah" : "normal"])),
      catatan: [...Object.entries(r.catatan).map(([k, v]) => `${k}: ${v}`), ...(r.catatanUmum ? [r.catatanUmum] : [])],
      kategori: r.kategori ?? null, tingkat: r.tingkat ?? null,
      temuan: masalahKartu(r).length > 0 || r.tingkat === "tindak", contoh: r.sumber === "contoh", susulan: !!r.susulan, koreksi: r.koreksi?.length ?? 0,
    });
  }
  const ada = new Set(out.map((e) => (e.sesi === "kartu" ? `${e.tanggal}_kartu` : idSuhu(e.tanggal, e.sesi))));
  const mulai = out.map((e) => e.tanggal).sort()[0];
  if (mulai)
    for (let t = mulai; t <= sampai; t = geserHari(t, 1)) {
      if (namaLibur(t)) continue;
      for (const s of [...SESI, "kartu" as const]) {
        const id = s === "kartu" ? `${t}_kartu` : idSuhu(t, s);
        if (!ada.has(id) && statusSlot(t, s, false, now) === "terlewat")
          out.push({ id, tanggal: t, jam: null, sesi: s, status: "terlewat", petugas: null, suhu: null, kelembapan: null, ups: null, kelompok: null,
            catatan: [], kategori: null, tingkat: null, temuan: false, contoh: false, susulan: false, koreksi: 0 });
      }
    }
  // Terbaru di atas.
  const urut = (e: EntriLog) => `${e.tanggal}${e.jam ?? (e.sesi === "pagi" ? "11.00" : "16.00")}`;
  return out.sort((a, b) => urut(b).localeCompare(urut(a)));
}

const csvSel = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** CSV resmi: data contoh tidak pernah ikut. */
export function logKeCsv(entri: EntriLog[]): string {
  const kepala = ["tanggal", "jam", "sesi", "status", "petugas", "suhu", "kelembapan", "ups_beban", "status_kartu_kontrol", "catatan", "tingkat", "kategori", "susulan"];
  const baris = entri.filter((e) => !e.contoh).map((e) => [
    e.tanggal, e.jam, e.sesi, e.status, e.petugas, e.suhu, e.kelembapan, e.ups,
    e.kelompok ? Object.entries(e.kelompok).map(([k, v]) => `${k}=${v}`).join(" ") : "",
    e.catatan.join(" | "), e.tingkat, e.kategori, e.susulan ? "ya" : "",
  ].map(csvSel).join(","));
  return [kepala.join(","), ...baris].join("\n");
}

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

export const LABEL_SESI_LOG: Record<EntriLog["sesi"], string> = { pagi: "Suhu Pagi", siang: "Suhu Siang", kartu: "Kartu Kontrol" };
export const NAMA_KELOMPOK_LOG: Record<string, string> = { A: "Server", B: "Jaringan", C: "Aplikasi dan backup", D: "UPS dan stabilizer", E: "Listrik dan AC" };

/** Hitungan ringkas untuk kepala log dan laporan. Kepatuhan = selesai / (selesai + terlewat). */
export function hitungLog(entri: EntriLog[]) {
  const selesai = entri.filter((e) => e.status === "selesai").length, terlewat = entri.filter((e) => e.status === "terlewat").length;
  return { selesai, terlewat, temuan: entri.filter((e) => e.temuan).length, catatan: entri.filter((e) => e.catatan.length > 0).length,
    kepatuhan: selesai + terlewat ? Math.round((selesai / (selesai + terlewat)) * 100) : null };
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const f1 = (n: number) => n.toFixed(1).replace(".", ",");
const TGL = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Halaman laporan cetak (A4 lanskap). Data contoh tidak pernah ikut. Tanpa kolom tanda tangan.
 * Dipakai lewat jendela cetak browser; pilih "Simpan sebagai PDF".
 */
export function logKeHtml(entri: EntriLog[], o: { periode: string; filter: string; logoUrl: string; dicetak: string; kategori: Record<string, string>; tingkat: Record<string, string> }): string {
  const resmi = entri.filter((e) => !e.contoh);
  const h = hitungLog(resmi);
  const hari = [...new Set(resmi.map((e) => e.tanggal))];
  const baris = hari.map((t) => {
    const es = resmi.filter((e) => e.tanggal === t);
    return `<tr class="hari"><th colspan="7">${esc(TGL.format(new Date(t + "T00:00:00Z")))}${namaLibur(t) ? ` · Libur: ${esc(namaLibur(t))}` : ""}</th></tr>` + es.map((e) => {
      const nilai = [e.suhu != null && `Suhu ${f1(e.suhu)} °C`, e.kelembapan != null && `RH ${e.kelembapan}%`, e.ups != null && `UPS ${e.ups}%`].filter(Boolean).join("<br>");
      const kel = e.kelompok ? Object.entries(e.kelompok).map(([k, v]) => `${esc(NAMA_KELOMPOK_LOG[k])}: ${v === "masalah" ? "<b>Masalah</b>" : "Normal"}`).join("<br>") : "";
      const tag = [e.temuan && "<b>Ada temuan</b>", e.tingkat && esc(o.tingkat[e.tingkat]), e.kategori && esc(o.kategori[e.kategori] ?? e.kategori), e.susulan && "Susulan", e.koreksi > 0 && `Dikoreksi ${e.koreksi}×`].filter(Boolean).join(" · ");
      return `<tr class="${e.temuan ? "temuan" : ""}"><td class="jam">${esc(e.jam ?? "–")}</td><td>${esc(LABEL_SESI_LOG[e.sesi])}</td>
<td>${e.status === "terlewat" ? "<i>Terlewat</i>" : "Selesai"}</td><td>${esc(e.petugas ?? "–")}</td><td>${nilai || "–"}${kel ? `<br>${kel}` : ""}</td>
<td>${e.catatan.map((c) => esc(c)).join("<br>") || "–"}</td><td>${tag || "–"}</td></tr>`;
    }).join("");
  }).join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Log pemeriksaan ${esc(o.periode)}</title>
<style>
@page{size:A4 landscape;margin:12mm}
*{box-sizing:border-box}body{font:11px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#0a0a0a;margin:0}
.kop{display:flex;align-items:center;gap:16px;border-bottom:2px solid #0a0a0a;padding-bottom:8px}.kop img{height:44px}
h1{font-size:16px;margin:0}.kop p{margin:2px 0 0;color:#525252}
.ring{display:flex;gap:10px;margin:10px 0}.ring div{flex:1;border:1px solid #d4d4d4;border-radius:6px;padding:6px 10px}.ring b{display:block;font-size:18px}
table{border-collapse:collapse;width:100%;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}
th,td{border:1px solid #d4d4d4;padding:4px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
thead th{background:#f0f0f0}tr.hari th{background:#fafafa;font-size:11px}tr.temuan td{background:#fff7ed}
td.jam{font-family:ui-monospace,Consolas,monospace;white-space:nowrap}
.cat{margin-top:8px;color:#525252;font-size:10px}
</style></head><body>
<div class="kop"><img src="${esc(o.logoUrl)}" alt=""><div><h1>Log pemeriksaan ruang server</h1><p>${esc(o.periode)}${o.filter ? ` · Filter: ${esc(o.filter)}` : ""}</p></div></div>
<div class="ring"><div><b>${h.selesai}</b>Pemeriksaan selesai</div><div><b>${h.terlewat}</b>Terlewat</div><div><b>${h.kepatuhan == null ? "–" : h.kepatuhan + "%"}</b>Kepatuhan</div><div><b>${h.temuan}</b>Ada temuan</div></div>
<table><colgroup><col style="width:6%"><col style="width:10%"><col style="width:8%"><col style="width:12%"><col style="width:22%"><col style="width:28%"><col style="width:14%"></colgroup>
<thead><tr><th>Jam</th><th>Sesi</th><th>Status</th><th>Petugas</th><th>Nilai dan Kartu Kontrol</th><th>Catatan</th><th>Temuan</th></tr></thead>
<tbody>${baris || `<tr><td colspan="7">Tidak ada entri pada periode ini.</td></tr>`}</tbody></table>
<p class="cat">Dicetak ${esc(o.dicetak)}. Data contoh tidak disertakan. Zona waktu WIB.</p>
<script>addEventListener("load",()=>setTimeout(()=>print(),150))</script></body></html>`;
}

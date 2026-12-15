"use client";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, FileText, Search, TriangleAlert } from "lucide-react";
import { muatLog } from "@/app/aksi";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Input } from "@/components/ui/input";
import { namaLibur } from "@/config/holidays";
import { KATEGORI_TEMUAN, TINGKAT_TEMUAN, type KategoriTemuan } from "@/config/temuan";
import { logKeCsv, type EntriLog } from "@/lib/log";
import { fmt1, fmtBulanPanjang, fmtTanggal, fmtTanggalPendek, geserHari, hariDalamBulan, namaHari, seninDari } from "@/lib/time";

type Mode = "minggu" | "bulan" | "tahun";
const LABEL_SESI: Record<EntriLog["sesi"], string> = { pagi: "Suhu Pagi", siang: "Suhu Siang", kartu: "Kartu Kontrol" };
const NAMA_KELOMPOK: Record<string, string> = { A: "Server", B: "Jaringan", C: "Aplikasi dan backup", D: "UPS dan stabilizer", E: "Listrik dan AC" };
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function periode(mode: Mode, jangkar: string) {
  if (mode === "minggu") { const s = seninDari(jangkar); return { dari: s, sampai: geserHari(s, 6) }; }
  if (mode === "bulan") { const ym = jangkar.slice(0, 7); return { dari: `${ym}-01`, sampai: `${ym}-${String(hariDalamBulan(ym)).padStart(2, "0")}` }; }
  const y = jangkar.slice(0, 4);
  return { dari: `${y}-01-01`, sampai: `${y}-12-31` };
}
function geser(mode: Mode, jangkar: string, arah: 1 | -1) {
  if (mode === "minggu") return geserHari(seninDari(jangkar), arah * 7);
  const [y, m] = jangkar.split("-").map(Number);
  if (mode === "bulan") { const b = new Date(Date.UTC(y, m - 1 + arah, 1)); return b.toISOString().slice(0, 10); }
  return `${y + arah}-01-01`;
}
const persen = (es: EntriLog[]) => { const w = es.length; return w ? Math.round((es.filter((e) => e.status === "selesai").length / w) * 100) : null; };
const rata = (v: (number | null)[]) => { const x = v.filter((n): n is number => n != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };

/** Log pemeriksaan petugas: mingguan (linimasa per hari), bulanan (per minggu), tahunan (per bulan). */
export function LogPemeriksaan({ segar, hariIni, contoh }: { segar: number; hariIni: string; contoh: boolean }) {
  const [mode, setMode] = useState<Mode>("minggu");
  const [jangkar, setJangkar] = useState(hariIni);
  const [data, setData] = useState<{ kunci: string; entri: EntriLog[] } | null>(null);
  const [gagal, setGagal] = useState<string | null>(null);
  const [petugas, setPetugas] = useState("semua");
  const [sesi, setSesi] = useState("semua");
  const [status, setStatus] = useState("semua");
  const [q, setQ] = useState("");
  const [buka, setBuka] = useState<string | null>(null);
  const { dari, sampai } = periode(mode, jangkar);
  const kunci = `${dari}_${sampai}_${segar}`;

  useEffect(() => {
    let hidup = true;
    muatLog(dari, sampai)
      .then((r) => { if (!hidup) return; if (r.ok) { setData({ kunci, entri: r.entri }); setGagal(null); } else setGagal(r.pesan); })
      .catch(() => { if (hidup) setGagal("Tidak dapat terhubung ke server. Log belum bisa dimuat."); });
    return () => { hidup = false; };
  }, [dari, sampai, kunci]);

  const semua = useMemo(() => data?.entri ?? [], [data]);
  const memuat = data?.kunci !== kunci && !gagal;
  const daftarPetugas = useMemo(() => [...new Set(semua.map((e) => e.petugas).filter((p): p is string => !!p))].sort(), [semua]);
  const cari = q.trim().toLowerCase();
  const tampil = semua.filter((e) => (petugas === "semua" || e.petugas === petugas) && (sesi === "semua" || e.sesi === sesi)
    && (status === "semua" || (status === "catatan" ? e.catatan.length > 0 : e.status === status))
    && (!cari || e.catatan.join(" ").toLowerCase().includes(cari)));
  const bisaMaju = geser(mode, jangkar, 1) <= hariIni;
  const label = mode === "minggu" ? `Minggu ${fmtTanggalPendek(dari)}–${fmtTanggal(sampai)}` : mode === "bulan" ? fmtBulanPanjang(dari.slice(0, 7)) : `Tahun ${dari.slice(0, 4)}`;
  const tahunIni = Number(hariIni.slice(0, 4));

  function unduh(nama: string, isi: string, tipe: string) {
    const url = URL.createObjectURL(new Blob([isi], { type: tipe }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nama });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const resmi = tampil.filter((e) => !e.contoh);
  // PDF: halaman cetak sederhana; pilih "Simpan sebagai PDF" di dialog cetak browser.
  function cetak() {
    const w = window.open("", "_blank");
    if (!w) return;
    const sel = (v: unknown) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
    w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Log pemeriksaan ${dari} sampai ${sampai}</title>
<style>body{font:12px system-ui,sans-serif;color:#0a0a0a;margin:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d4d4d4;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f5f5f5}</style></head><body>
<h1 style="font-size:16px">Log pemeriksaan ruang server RSDI Kendal</h1><p>${sel(label)} · ${resmi.length} entri · dicetak ${sel(new Date().toLocaleString("id-ID"))}</p>
<table><thead><tr><th>Tanggal</th><th>Jam</th><th>Sesi</th><th>Status</th><th>Petugas</th><th>Suhu</th><th>RH</th><th>UPS</th><th>Kartu Kontrol</th><th>Catatan</th><th>Tingkat</th></tr></thead><tbody>
${resmi.map((e) => `<tr><td>${sel(e.tanggal)}</td><td>${sel(e.jam)}</td><td>${sel(LABEL_SESI[e.sesi])}</td><td>${e.status === "terlewat" ? "Terlewat" : "Selesai"}</td><td>${sel(e.petugas)}</td><td>${e.suhu == null ? "" : sel(fmt1(e.suhu))}</td><td>${sel(e.kelembapan)}</td><td>${sel(e.ups)}</td><td>${e.kelompok ? sel(Object.entries(e.kelompok).filter(([, v]) => v === "masalah").map(([k]) => NAMA_KELOMPOK[k]).join(", ") || "Semua normal") : ""}</td><td>${sel(e.catatan.join(" | "))}</td><td>${e.tingkat ? sel(TINGKAT_TEMUAN[e.tingkat]) : ""}</td></tr>`).join("")}
</tbody></table><script>print()</script></body></html>`);
    w.document.close();
  }

  const pilih = "h-9 rounded-lg border border-line-2 bg-panel px-2 text-ink";
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {/* Kontrol: mode, periode, filter, cari, ekspor. */}
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => { if (v) { setMode(v as Mode); setBuka(null); } }} aria-label="Mode log">
          {(["minggu", "bulan", "tahun"] as Mode[]).map((m) => (
            <ToggleGroupItem key={m} value={m} className="h-9 px-3 data-[state=on]:bg-brand data-[state=on]:text-brand-ink">{m === "minggu" ? "Mingguan" : m === "bulan" ? "Bulanan" : "Tahunan"}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex items-center gap-1">
          <button type="button" className={`${pilih} grid w-9 place-items-center px-0`} aria-label="Periode sebelumnya" onClick={() => setJangkar(geser(mode, jangkar, -1))}><ChevronLeft className="size-4" aria-hidden /></button>
          <span className="min-w-[11rem] px-1 text-center font-medium" aria-live="polite">{label}</span>
          <button type="button" className={`${pilih} grid w-9 place-items-center px-0 disabled:opacity-40`} aria-label="Periode berikutnya" disabled={!bisaMaju} onClick={() => setJangkar(geser(mode, jangkar, 1))}><ChevronRight className="size-4" aria-hidden /></button>
        </div>
        {mode === "bulan" && <input type="month" aria-label="Pilih bulan" className={pilih} value={dari.slice(0, 7)} max={hariIni.slice(0, 7)} onChange={(e) => e.target.value && setJangkar(`${e.target.value}-01`)} />}
        {mode === "tahun" && (
          <select aria-label="Pilih tahun" className={pilih} value={dari.slice(0, 4)} onChange={(e) => setJangkar(`${e.target.value}-01-01`)}>
            {[tahunIni - 1, tahunIni].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button type="button" className={`${pilih} inline-flex items-center gap-1.5`} onClick={() => unduh(`log-pemeriksaan-${dari}-${sampai}.csv`, "﻿" + logKeCsv(tampil), "text/csv;charset=utf-8")}><Download className="size-4" aria-hidden />CSV</button>
          <button type="button" className={`${pilih} inline-flex items-center gap-1.5`} onClick={cetak}><FileText className="size-4" aria-hidden />PDF</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Filter petugas" className={pilih} value={petugas} onChange={(e) => setPetugas(e.target.value)}>
          <option value="semua">Semua petugas</option>
          {daftarPetugas.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select aria-label="Filter sesi" className={pilih} value={sesi} onChange={(e) => setSesi(e.target.value)}>
          <option value="semua">Semua sesi</option><option value="pagi">Pagi</option><option value="siang">Siang</option><option value="kartu">Kartu Kontrol</option>
        </select>
        <select aria-label="Filter status" className={pilih} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="semua">Semua status</option><option value="selesai">Selesai</option><option value="terlewat">Terlewat</option><option value="catatan">Ada catatan</option>
        </select>
        <label className="relative min-w-[10rem] flex-1">
          <span className="sr-only">Cari di catatan</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari di catatan…" className="h-9 bg-panel pl-8" />
        </label>
      </div>
      {contoh && <p className="text-[0.75rem] text-ink-3">Entri bertanda <b>Contoh</b> adalah data contoh, bukan isian petugas, dan tidak ikut diekspor.</p>}

      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-line" aria-busy={memuat}>
        {gagal ? <p role="alert" className="p-4 font-medium text-crit">{gagal}</p>
          : memuat ? <p className="p-4 text-ink-2">Memuat log…</p>
          : mode === "minggu" ? <Mingguan entri={tampil} dari={dari} sampai={sampai > hariIni ? hariIni : sampai} />
          : mode === "bulan" ? <Bulanan entri={tampil} semua={semua} dari={dari} sampai={sampai} buka={buka} setBuka={setBuka} />
          : <Tahunan semua={semua} tampil={tampil} tahun={dari.slice(0, 4)} hariIni={hariIni} pilihBulan={(ym) => { setMode("bulan"); setJangkar(`${ym}-01`); setBuka(null); }} />}
      </div>
    </div>
  );
}

function Mingguan({ entri, dari, sampai }: { entri: EntriLog[]; dari: string; sampai: string }) {
  const hari: string[] = [];
  for (let t = sampai; t >= dari; t = geserHari(t, -1)) hari.push(t);
  if (!hari.length) return <Kosong />;
  return (
    <div>
      {hari.map((t) => {
        const es = entri.filter((e) => e.tanggal === t), libur = namaLibur(t);
        return (
          <section key={t} className="border-b border-line last:border-0">
            <h3 className="sticky top-0 z-10 flex items-center gap-2 bg-panel-2 px-3 py-1.5 font-semibold">
              {namaHari(t)}, {fmtTanggalPendek(t)}
              {libur && <span className="rounded-full border border-line-2 px-2 text-[0.75rem] font-normal text-ink-2">Libur: {libur}</span>}
            </h3>
            {es.length ? <ul>{es.map((e) => <Baris key={e.id} e={e} />)}</ul> : <p className="px-3 py-2 text-ink-3">{libur ? "Tidak ada pemeriksaan (libur)." : "Tidak ada entri yang cocok."}</p>}
          </section>
        );
      })}
    </div>
  );
}

function Bulanan({ entri, semua, dari, sampai, buka, setBuka }: { entri: EntriLog[]; semua: EntriLog[]; dari: string; sampai: string; buka: string | null; setBuka: (s: string | null) => void }) {
  const minggu: string[] = [];
  for (let s = seninDari(dari); s <= sampai; s = geserHari(s, 7)) minggu.push(s);
  return (
    <ul>
      {minggu.reverse().map((s) => {
        const a = s < dari ? dari : s, b = geserHari(s, 6) > sampai ? sampai : geserHari(s, 6);
        const di = (e: EntriLog) => e.tanggal >= a && e.tanggal <= b;
        const es = entri.filter(di), sm = semua.filter(di);
        const p = persen(sm), terbuka = buka === s;
        return (
          <li key={s} className="border-b border-line last:border-0">
            <button type="button" aria-expanded={terbuka} onClick={() => setBuka(terbuka ? null : s)}
              className="grid w-full grid-cols-[1fr_auto_auto_auto_auto] items-center gap-4 px-3 py-2.5 text-left hover:bg-panel-2">
              <span className="font-medium">{fmtTanggalPendek(a)}–{fmtTanggalPendek(b)}</span>
              <span className="text-ink-2">{sm.filter((e) => e.status === "selesai").length} pemeriksaan</span>
              <span className="text-ink-2">Kepatuhan <b className="text-ink">{p == null ? "–" : `${p}%`}</b></span>
              <span className="text-ink-2">{sm.filter((e) => e.temuan).length} temuan</span>
              <ChevronDown className={`size-4 text-ink-3 transition-transform ${terbuka ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {terbuka && (es.length ? <ul className="border-t border-line bg-panel-2/50">{es.map((e) => <Baris key={e.id} e={e} tanggal />)}</ul> : <p className="px-3 pb-2 text-ink-3">Tidak ada entri yang cocok.</p>)}
          </li>
        );
      })}
    </ul>
  );
}

function Tahunan({ semua, tampil, tahun, hariIni, pilihBulan }: { semua: EntriLog[]; tampil: EntriLog[]; tahun: string; hariIni: string; pilihBulan: (ym: string) => void }) {
  const bulan = BULAN.map((_, i) => `${tahun}-${String(i + 1).padStart(2, "0")}`).filter((ym) => ym <= hariIni.slice(0, 7)).reverse();
  if (!bulan.length) return <Kosong />;
  return (
    <table className="w-full">
      <caption className="sr-only">Ringkasan per bulan tahun {tahun}. Pilih bulan untuk melihat rincian.</caption>
      <thead className="sticky top-0 bg-panel-2 text-left text-ink-2">
        <tr><th className="px-3 py-1.5 font-medium">Bulan</th><th className="px-3 font-medium">Kepatuhan</th><th className="px-3 font-medium">Rata-rata suhu</th><th className="px-3 font-medium">Rata-rata RH</th><th className="px-3 font-medium">Kejadian</th></tr>
      </thead>
      <tbody>
        {bulan.map((ym) => {
          const sm = semua.filter((e) => e.tanggal.startsWith(ym)), es = tampil.filter((e) => e.tanggal.startsWith(ym));
          const p = persen(sm), s = rata(es.map((e) => e.suhu)), r = rata(es.map((e) => e.kelembapan));
          return (
            <tr key={ym} className="border-t border-line">
              <td className="px-3 py-2"><button type="button" className="font-medium underline-offset-4 hover:underline" onClick={() => pilihBulan(ym)}>{fmtBulanPanjang(ym)}</button></td>
              <td className="px-3">{p == null ? "–" : `${p}%`}</td>
              <td className="px-3">{s == null ? "–" : `${fmt1(s)} °C`}</td>
              <td className="px-3">{r == null ? "–" : `${Math.round(r)}%`}</td>
              <td className="px-3">{sm.filter((e) => e.temuan).length}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Kosong() {
  return <p className="p-4 text-ink-3">Belum ada data untuk periode ini.</p>;
}

function Baris({ e, tanggal }: { e: EntriLog; tanggal?: boolean }) {
  const nilai = [e.suhu != null && `Suhu ${fmt1(e.suhu)} °C`, e.kelembapan != null && `RH ${e.kelembapan}%`, e.ups != null && `UPS ${e.ups}%`].filter(Boolean).join(" · ");
  const chip = "rounded-full border px-2 text-[0.75rem]";
  // Data contoh tidak diberi warna peringatan agar tidak memicu panik.
  const warna = e.contoh ? "text-ink-2" : "text-warn";
  return (
    <li className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-x-2 border-t border-line px-3 py-2 first:border-0">
      <span className="pt-0.5 font-mono text-ink-2">{e.jam ?? "–"}</span>
      <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {tanggal && <span className="text-ink-2">{fmtTanggalPendek(e.tanggal)}</span>}
        <span className="font-medium">{LABEL_SESI[e.sesi]}</span>
        {e.petugas && <span className="text-ink-2">· {e.petugas}</span>}
        {e.status === "terlewat" && <span className={`${chip} border-line-2 text-ink-2`}>Terlewat</span>}
        {e.temuan && <span className={`${chip} inline-flex items-center gap-1 ${e.contoh ? "border-line-2" : "border-warn/40"} ${warna}`}><TriangleAlert className="size-3" aria-hidden />Ada temuan</span>}
        {e.tingkat && <span className={`${chip} border-line-2 text-ink-2`}>{TINGKAT_TEMUAN[e.tingkat]}</span>}
        {e.kategori && <span className={`${chip} border-line-2 text-ink-2`}>{KATEGORI_TEMUAN[e.kategori as KategoriTemuan] ?? e.kategori}</span>}
        {e.susulan && <span className={`${chip} border-line-2 text-ink-2`}>Susulan</span>}
        {e.koreksi > 0 && <span className={`${chip} border-line-2 text-ink-2`}>Dikoreksi {e.koreksi}×</span>}
        {e.contoh && <span className={`${chip} border-line-2 font-mono text-[0.625rem] uppercase text-ink-3`}>Contoh</span>}
      </div>
      {(nilai || e.kelompok) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
          {nilai && <span>{nilai}</span>}
          {e.kelompok && Object.entries(e.kelompok).map(([k, v]) => (
            <span key={k} className={`inline-flex items-center gap-1 ${v === "masalah" ? warna : ""}`}>
              {v === "masalah" ? <TriangleAlert className="size-3.5" aria-hidden /> : <CircleCheck className="size-3.5 text-ok" aria-hidden />}
              {NAMA_KELOMPOK[k]}<span className="sr-only">: {v === "masalah" ? "ada masalah" : "normal"}</span>
            </span>
          ))}
        </div>
      )}
      {e.catatan.map((c, i) => <p key={i} className="mt-1 text-ink">{c}</p>)}
      </div>
    </li>
  );
}

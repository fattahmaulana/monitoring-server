"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarOff, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleMinus, Download, FileText, Search, TriangleAlert, User } from "lucide-react";
import { muatLog } from "@/app/aksi";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Input } from "@/components/ui/input";
import { namaLibur } from "@/config/holidays";
import { KATEGORI_TEMUAN, TINGKAT_TEMUAN, type KategoriTemuan } from "@/config/temuan";
import { LABEL_SESI_LOG as LABEL_SESI, NAMA_KELOMPOK_LOG as NAMA_KELOMPOK, hitungLog, logKeCsv, logKeHtml, type EntriLog } from "@/lib/log";
import { fmt1, fmtBulanPanjang, fmtTanggal, fmtTanggalPendek, geserHari, hariDalamBulan, namaHari, seninDari } from "@/lib/time";

type Mode = "minggu" | "bulan" | "tahun";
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
  // PDF: halaman laporan A4 lanskap lewat dialog cetak browser ("Simpan sebagai PDF").
  function cetak() {
    const w = window.open("", "_blank");
    if (!w) { alert("Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini, lalu coba lagi."); return; }
    const filter = [petugas !== "semua" && `petugas ${petugas}`, sesi !== "semua" && `sesi ${LABEL_SESI[sesi as EntriLog["sesi"]]}`, status !== "semua" && `status ${status}`, cari && `kata "${q.trim()}"`].filter(Boolean).join(", ");
    w.document.write(logKeHtml(tampil, { periode: label, filter, logoUrl: `${location.origin}/logo-rsdi.png`, dicetak: new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB", kategori: KATEGORI_TEMUAN, tingkat: TINGKAT_TEMUAN }));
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
      {!gagal && !memuat && <Statistik h={hitungLog(tampil)} />}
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

function Statistik({ h }: { h: ReturnType<typeof hitungLog> }) {
  const sel = [[h.selesai, "Selesai", CircleCheck, "text-ok"], [h.terlewat, "Terlewat", CircleMinus, h.terlewat ? "text-warn" : "text-ink-2"],
    [h.kepatuhan == null ? "–" : `${h.kepatuhan}%`, "Kepatuhan", CircleCheck, "text-ink-2"], [h.temuan, "Ada temuan", TriangleAlert, h.temuan ? "text-warn" : "text-ink-2"]] as const;
  return (
    <dl className="grid grid-cols-4 gap-2 max-xl:grid-cols-2" aria-label="Ringkasan periode">
      {sel.map(([n, k, Ikon, warna]) => (
        <div key={k} className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-1.5">
          <Ikon className={`size-4 shrink-0 ${warna}`} aria-hidden />
          <dd className="text-[1.1rem] leading-none font-semibold text-ink">{n}</dd>
          <dt className="text-ink-2">{k}</dt>
        </div>
      ))}
    </dl>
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
            <h3 className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-panel-2 px-3 py-1.5 font-semibold">
              {namaHari(t)}, {fmtTanggalPendek(t)}
              {libur && <span className="inline-flex items-center gap-1 rounded-full border border-line-2 px-2 text-[0.75rem] font-normal text-ink-2"><CalendarOff className="size-3" aria-hidden />Libur: {libur}</span>}
              {es.length > 0 && <span className="ml-auto text-[0.75rem] font-normal text-ink-2">{es.length} entri</span>}
            </h3>
            {es.length ? <ul>{es.map((e) => <Baris key={e.id} e={e} />)}</ul> : <p className="px-3 py-2.5 text-ink-3">{libur ? "Tidak ada pemeriksaan (libur)." : "Tidak ada entri yang cocok."}</p>}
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
  const chip = "inline-flex items-center gap-1 rounded-full border px-2 py-px text-[0.75rem]";
  // Data contoh tidak diberi warna peringatan agar tidak memicu panik.
  const peringatan = e.temuan && !e.contoh;
  const nilai = [e.suhu != null && ["Suhu", `${fmt1(e.suhu)} °C`], e.kelembapan != null && ["Kelembapan", `${e.kelembapan}%`], e.ups != null && ["Beban UPS", `${e.ups}%`]].filter(Boolean) as string[][];
  return (
    <li className={`grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 border-t border-line px-3 py-3 first:border-0 ${peringatan ? "border-l-[3px] border-l-warn" : ""}`}>
      <div className="pt-0.5">
        <p className="font-mono font-medium text-ink">{e.jam ?? "–"}</p>
        {tanggal && <p className="text-[0.75rem] text-ink-2">{fmtTanggalPendek(e.tanggal)}</p>}
      </div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold text-ink">{LABEL_SESI[e.sesi]}</span>
          {e.status === "terlewat"
            ? <span className={`${chip} border-line-2 text-ink-2`}><CircleMinus className="size-3" aria-hidden />Terlewat</span>
            : <span className={`${chip} border-transparent px-0 text-ok`}><CircleCheck className="size-3.5" aria-hidden />Selesai</span>}
          {e.petugas && <span className="inline-flex items-center gap-1 text-ink-2"><User className="size-3.5" aria-hidden />{e.petugas}</span>}
          <span className="ml-auto flex flex-wrap items-center gap-1.5">
            {e.contoh && <span className={`${chip} border-line-2 font-mono text-[0.625rem] uppercase text-ink-3`}>Contoh</span>}
            {e.susulan && <span className={`${chip} border-line-2 text-ink-2`}>Susulan</span>}
            {e.koreksi > 0 && <span className={`${chip} border-line-2 text-ink-2`}>Dikoreksi {e.koreksi}×</span>}
            {e.temuan && <span className={`${chip} ${peringatan ? "border-warn/50 font-medium text-warn" : "border-line-2 text-ink-2"}`}><TriangleAlert className="size-3" aria-hidden />Ada temuan</span>}
          </span>
        </div>
        {nilai.length > 0 && (
          <dl className="flex flex-wrap gap-2">
            {nilai.map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-1.5 rounded-md bg-panel-2 px-2.5 py-1"><dt className="text-ink-2">{k}</dt><dd className="font-semibold text-ink">{v}</dd></div>
            ))}
          </dl>
        )}
        {e.kelompok && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Status kelompok Kartu Kontrol">
            {Object.entries(e.kelompok).map(([k, v]) => (
              <li key={k} className={`inline-flex items-center gap-1 ${v === "masalah" ? (e.contoh ? "font-medium text-ink" : "font-medium text-warn") : "text-ink-2"}`}>
                {v === "masalah" ? <TriangleAlert className="size-3.5" aria-hidden /> : <CircleCheck className="size-3.5 text-ok" aria-hidden />}
                {NAMA_KELOMPOK[k]}<span className="sr-only">: {v === "masalah" ? "ada masalah" : "normal"}</span>
              </li>
            ))}
          </ul>
        )}
        {e.catatan.map((c, i) => (
          <p key={i} className="rounded-r-md border-l-2 border-ink-3 bg-panel-2 px-2.5 py-1.5 text-ink"><span className="mr-1.5 font-medium text-ink-2">Catatan:</span>{c}</p>
        ))}
        {(e.tingkat || e.kategori) && (
          <p className="flex flex-wrap gap-1.5 text-[0.75rem] text-ink-2">
            {e.tingkat && <span className={`${chip} border-line-2`}>{TINGKAT_TEMUAN[e.tingkat]}</span>}
            {e.kategori && <span className={`${chip} border-line-2`}>{KATEGORI_TEMUAN[e.kategori as KategoriTemuan] ?? e.kategori}</span>}
          </p>
        )}
      </div>
    </li>
  );
}

"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import dynamic from "next/dynamic";
import type { LucideIcon } from "lucide-react";
import { CalendarOff, CircleCheck, CircleMinus, ClipboardList, Clock, Droplets, History, ShieldCheck, Sun, Sunrise, Thermometer, Zap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Digit } from "@/components/dasbor/digit";
import { KELEMBAPAN, SUHU, type Titik } from "@/components/dasbor/grafik";
import { StatusLevel, StatusSesi, WARNA_LEVEL } from "@/components/status";
import { KELOMPOK_KARTU, SINGKAT_ITEM, type KodeItem } from "@/config/kartu";
import { AMBANG } from "@/config/thresholds";
import type { Ringkasan } from "@/lib/ringkasan";
import { levelBeban, levelCadangan, levelItem, levelKelembapan, levelSuhu, terburuk, type Level } from "@/lib/status";
import { SESI_INFO, fmt1, fmtJam, fmtTanggal, fmtTanggalPendek, geserHari, seninDari, tanggalJakarta } from "@/lib/time";

// Recharts dimuat terpisah supaya halaman cepat siap; placeholder mengisi ruang yang sama.
const Grafik = dynamic(() => import("@/components/dasbor/grafik").then((m) => m.Grafik), { ssr: false, loading: () => <div className="h-full" /> });

const DAY = 86400_000;
export type IdKartu = "suhu" | "kelembapan" | "ups" | "tanpa" | "grafik" | "ringkasan" | "cincin" | "kelompok" | "heatmap" | "kejadian" | "tahun" | "keamanan" | "kepatuhan" | "log";
/** 1 = dominan, 2 = sedang, 3 = diredam (kecil, padat, aksen redup). */
export type Tingkat = 1 | 2 | 3;

/** Masuk saat dibuka: bergantian 40 ms, naik 8 px, 450 ms. */
export const MASUK: Variants = {
  awal: { opacity: 0, y: 8 },
  tampil: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

/** Kartu bento: radius 20 px, border tipis, tepi atas lebih terang, sorot radial hanya untuk kartu bermasalah atau aktif. */
export function Kotak({ id, judul, kanan, sorot, polos, tingkat = 2, className = "", style, children }: {
  id: IdKartu; judul: string; kanan?: ReactNode; sorot?: Level | null; polos?: boolean; tingkat?: Tingkat; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  const t3 = tingkat === 3;
  return (
    <motion.div variants={MASUK} className={`min-h-0 min-w-0 ${className}`} style={style}>
      <Card data-kartu={id} aria-labelledby={`judul-${id}`} role="region"
        className={`kartu kartu-latar transisi-status h-full min-h-0 rounded-2xl bg-transparent ring-0 ${t3 ? "redam gap-2 p-4 text-[0.75rem]" : "gap-3 p-5 text-[0.833rem]"} ${sorot ? `sorot-${sorot}` : ""}`}>
        {polos ? <h2 id={`judul-${id}`} className="sr-only">{judul}</h2> : (
          <header className={`flex items-center justify-between gap-3 max-xl:flex-wrap ${t3 ? "min-h-6" : "min-h-8"}`}>
            <h2 id={`judul-${id}`} className={t3 ? "font-medium text-ink-2" : "font-semibold text-ink"}>{judul}</h2>
            {kanan}
          </header>
        )}
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </Card>
    </motion.div>
  );
}

/** Ikon di kotak bulat 36 px: isian lembut dan garis tipis warna aksen (atau warna status jika bermasalah). */
function IkonBulat({ Ikon, level = "normal" }: { Ikon: LucideIcon; level?: Level | "netral" }) {
  const w = level === "netral" ? "bg-panel-2 border-line text-ink-2" : level === "normal" ? "bg-brand-soft border-brand-line text-brand" : level === "waspada" ? "bg-warn-soft border-warn/40 text-warn" : "bg-crit-soft border-crit/40 text-crit";
  return <span className={`grid size-9 shrink-0 place-items-center rounded-full border transisi-status ${w}`} aria-hidden><Ikon className="size-4.5" /></span>;
}

// ---------- Baris 1: kartu angka ----------

type Delta = { teks: string; arah: -1 | 0 | 1 } | null;

/** Delta terhadap pemeriksaan sebelumnya pada jam sesi yang sama. Membaik = mendekati tengah batas normal. */
function delta(titik: Ringkasan["titik"], idx: 1 | 2, tengah: number, satuan: string): Delta {
  const i = titik.findLastIndex((x) => x[idx] != null);
  if (i < 0) return null;
  const t0 = titik[i][0], v0 = titik[i][idx]!;
  const j = titik.findLastIndex((x, k) => k < i && x[idx] != null && (t0 - x[0]) % DAY === 0);
  if (j < 0) return null;
  const v1 = titik[j][idx]!, beda = Math.round((v0 - v1) * 10) / 10;
  const pembanding = t0 - titik[j][0] === DAY ? "kemarin" : fmtTanggalPendek(new Date(titik[j][0]));
  if (!beda) return { teks: `Sama dengan ${pembanding}`, arah: 0 };
  return { teks: `${beda > 0 ? "+" : "−"}${fmt1(Math.abs(beda)).replace(/,0$/, "")}${satuan} vs ${pembanding}`, arah: Math.abs(v0 - tengah) <= Math.abs(v1 - tengah) ? 1 : -1 };
}

/** 8 bar vertikal kecil: nilai 8 pemeriksaan terakhir. Tinggi proporsional terhadap rentang nilai. Tumbuh dari bawah, bergantian 30 ms. */
function Bar8({ nilai, label }: { nilai: (number | null)[]; label: string }) {
  const ada = nilai.filter((v): v is number => v != null);
  const lo = Math.min(...ada), hi = Math.max(...ada);
  return (
    <div className="flex h-full max-h-16 items-end gap-1 self-center" role="img" aria-label={`${label}: ${nilai.map((v) => (v == null ? "kosong" : fmt1(v))).join(", ")}`}>
      {nilai.map((v, i) => (
        <span key={i} className={`w-1 origin-bottom rounded-[2px] ${v == null ? "bg-track" : "bg-linear-to-b from-brand to-brand-bar"}`}
          style={{ height: v == null ? "12%" : `${hi > lo ? 30 + ((v - lo) / (hi - lo)) * 70 : 70}%`, animation: `tumbuh 450ms var(--ease-ukur) ${i * 30}ms both` }} />
      ))}
    </div>
  );
}

/** Kartu angka tingkat 1: angka utama 48–60 px, kontras tinggi, bar 8 pemeriksaan terakhir di bawah. */
function Angka({ Ikon, label, nilai, satuan, sub, level, bawah, bar }: {
  Ikon: LucideIcon; label: string; nilai: string; satuan: string; sub?: ReactNode; level: Level; bawah: ReactNode; bar?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex items-center gap-2.5">
        <IkonBulat Ikon={Ikon} level={level} />
        <span className="label-mono min-w-0 truncate">{label}</span>
      </div>
      <div className="mt-auto flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-baseline gap-1.5">
            <Digit teks={nilai} className="text-[3rem] leading-none font-semibold tracking-tight text-ink xl:text-[2.5rem]" />
            <span className="text-[0.833rem] text-ink-2">{satuan}</span>
          </p>
          {sub && <p className="mt-1 text-[0.75rem] text-ink-2">{sub}</p>}
        </div>
        {bar && <div className="flex h-12 shrink-0">{bar}</div>}
      </div>
      <div className="text-[0.75rem] text-ink-2">{bawah}</div>
    </div>
  );
}

function BarisDelta({ level, d }: { level: Level; d: Delta }) {
  return (
    <>
      {level !== "normal" && <><StatusLevel level={level} className="text-[0.75rem]" />{" "}</>}
      {d ? <span className={d.arah > 0 ? "text-ok" : d.arah < 0 ? "text-warn" : ""}>{d.teks}</span> : "Belum ada pembanding"}
    </>
  );
}

/** Isian UPS terakhir (Kartu Kontrol hari ini bisa tanpa data UPS). */
const upsTerakhir = (d: Ringkasan) => { const u = d.upsTitik.at(-1); return u ? { t: u[0], beban: u[1], cadangan: u[2] } : null; };
/** Warna status hanya untuk isian petugas asli. Data contoh tidak pernah memicu warna oranye/merah. */
export const tenang = (contoh: boolean | undefined, lv: Level): Level => (contoh ? "normal" : lv);
export const levelUps = (d: Ringkasan): Level => {
  const u = upsTerakhir(d);
  return u ? tenang(d.kartu?.contoh, terburuk([levelBeban(u.beban), levelCadangan(u.cadangan)])) : "normal";
};

export function KartuSuhu({ d }: { d: Ringkasan }) {
  const lv = d.suhu ? tenang(d.suhu.contoh, levelSuhu(d.suhu.nilai)) : "normal";
  return (
    <Angka Ikon={Thermometer} label="Suhu ruang" nilai={d.suhu ? fmt1(d.suhu.nilai) : "–"} satuan="°C" level={lv}
      bawah={<BarisDelta level={lv} d={delta(d.titik, 1, (AMBANG.suhu.normal[0] + AMBANG.suhu.normal[1]) / 2, " °C")} />}
      bar={<Bar8 nilai={d.titik.slice(-8).map((x) => x[1])} label="Suhu 8 sesi terakhir" />} />
  );
}

export function KartuKelembapan({ d }: { d: Ringkasan }) {
  const rh = d.suhu?.kelembapan ?? null;
  const lv = rh == null ? "normal" : tenang(d.suhu?.contoh, levelKelembapan(rh));
  return (
    <Angka Ikon={Droplets} label="Kelembapan" nilai={rh == null ? "–" : String(rh)} satuan="%" level={lv}
      bawah={<BarisDelta level={lv} d={delta(d.titik, 2, (AMBANG.kelembapan.normal[0] + AMBANG.kelembapan.normal[1]) / 2, " %")} />}
      bar={<Bar8 nilai={d.titik.slice(-8).map((x) => x[2])} label="Kelembapan 8 sesi terakhir" />} />
  );
}

export function KartuUps({ d }: { d: Ringkasan }) {
  const u = upsTerakhir(d);
  const lv = levelUps(d);
  const t = d.upsTitik;
  const beda = t.length > 1 ? t.at(-1)![1] - t.at(-2)![1] : null;
  const pembanding = t.length > 1 ? fmtTanggalPendek(new Date(t.at(-2)![0])) : "";
  // Beban turun = membaik.
  const dl: Delta = beda == null ? null : !beda ? { teks: `Sama dengan ${pembanding}`, arah: 0 } : { teks: `${beda > 0 ? "+" : "−"}${Math.abs(beda)} % vs ${pembanding}`, arah: beda < 0 ? 1 : -1 };
  return (
    <Angka Ikon={Zap} label="UPS beban" nilai={u ? String(u.beban) : "–"} satuan="%" level={lv}
      sub={u ? `Cadangan ${u.cadangan} menit${tanggalJakarta(new Date(u.t)) === d.hariIni ? "" : ` · ${fmtTanggalPendek(new Date(u.t))}`}` : undefined}
      bawah={<BarisDelta level={lv} d={dl} />}
      bar={t.length ? <Bar8 nilai={t.slice(-8).map((x) => x[1])} label="Beban UPS 8 Kartu Kontrol terakhir" /> : undefined} />
  );
}

const HARI6 = ["Sn", "Sl", "Rb", "Km", "Jm", "Sb"];
/** Hari tanpa kejadian, dengan titik Senin sampai Sabtu minggu ini. */
export function KartuTanpa({ d }: { d: Ringkasan }) {
  const terakhir = d.kejadian[0];
  const n = terakhir ? Math.round((Date.parse(d.hariIni) - Date.parse(terakhir.tanggal)) / DAY) : null;
  const senin = seninDari(d.hariIni);
  const ada = new Set(d.kejadian.map((k) => k.tanggal));
  const teks = { nanti: "belum lewat", kejadian: "ada kejadian", aman: "tanpa kejadian" } as const;
  const hari = HARI6.map((h, i) => {
    const t = geserHari(senin, i);
    return { h, t, k: (t > d.hariIni ? "nanti" : ada.has(t) ? "kejadian" : "aman") as keyof typeof teks };
  });
  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-2">
      <p className="flex items-baseline gap-1.5">
        <Digit teks={n == null ? "≥365" : String(n)} className="text-[1.5rem] leading-none font-semibold text-ink" />
        <span className="text-ink-2">hari</span>
      </p>
      <p className="text-ink-2">{terakhir ? `Terakhir ${terakhir.kode}, ${fmtTanggalPendek(terakhir.tanggal)}` : "Tidak ada kejadian setahun"}</p>
      <ul className="grid grid-cols-6 gap-1.5" aria-label="Minggu ini">
        {hari.map((x) => (
          <li key={x.t} className="flex flex-col items-center gap-1" title={`${fmtTanggal(x.t)}: ${teks[x.k]}`}>
            <span className="font-mono text-[0.583rem] text-ink-3">{x.h}</span>
            {/* Bentuk berbeda, bukan hanya warna: penuh = aman, cincin tebal = ada kejadian, cincin tipis = belum lewat. */}
            <span className={`block size-2.5 rounded-full ${x.k === "aman" ? "bg-brand" : x.k === "kejadian" ? "border-2 border-ink-2" : "border border-line-2"}`} aria-hidden />
            <span className="sr-only">{teks[x.k]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Ringkasan 30 hari (kartu ringkas, menggantikan carousel) ----------

export function KartuRingkasan30({ d }: { d: Ringkasan }) {
  const dari = geserHari(d.hariIni, -29), akhir = Date.parse(d.dibuat);
  const hari = d.kepatuhan.filter((h) => h.tanggal >= dari && !h.libur);
  const wajib = hari.reduce((a, h) => a + h.wajib, 0), terisi = hari.reduce((a, h) => a + Math.min(h.terisi, h.wajib), 0);
  const terlewat = hari.reduce((a, h) => a + h.terlewat.length, 0);
  const t30 = d.titik.filter(([t]) => t > akhir - 30 * DAY);
  const puncak = t30.reduce<[number, number] | null>((m, [t, v]) => (v != null && (!m || v > m[1]) ? [t, v] : m), null);
  const rh = t30.map((x) => x[2]).filter((v): v is number => v != null);
  const rata = rh.length ? Math.round(rh.reduce((a, b) => a + b, 0) / rh.length) : null;
  const stat: [string, string, string, string][] = [
    ["Suhu tertinggi", puncak ? fmt1(puncak[1]) : "–", "°C", puncak ? `${fmtTanggalPendek(new Date(puncak[0]))}, ${fmtJam(new Date(puncak[0]))}` : "Tidak ada data"],
    ["Rata-rata kelembapan", rata == null ? "–" : String(rata), "%", `Dari ${rh.length} isian`],
    ["Pemeriksaan", `${terisi}/${wajib}`, "", wajib ? `Kepatuhan ${Math.round((terisi / wajib) * 100)}%` : "Belum ada kewajiban"],
    ["Terlewat", String(terlewat), "sesi", terlewat ? "Bisa diisi susulan" : "Semua terisi"],
  ];
  return (
    <dl className="grid h-full min-h-0 grid-cols-2 content-between gap-x-4 gap-y-2">
      {stat.map(([k, v, sat, ket]) => (
        <div key={k} className="min-w-0">
          <dt className="leading-tight text-ink-2">{k}</dt>
          <dd className="font-semibold text-ink"><span className="text-[1.25rem] leading-tight">{v}</span>{sat && <span className="ml-1 font-normal text-ink-2">{sat}</span>}</dd>
          <dd className="leading-tight text-ink-3">{ket}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- Grafik dengan pilihan rentang ----------

export type Rentang = "7H" | "30H" | "3B" | "1T";
const RENTANG: Record<Rentang, { hari: number; label: string }> = {
  "7H": { hari: 7, label: "7 hari" }, "30H": { hari: 30, label: "30 hari" }, "3B": { hari: 91, label: "3 bulan" }, "1T": { hari: 364, label: "1 tahun" },
};
const awalHari = (t: number) => Date.parse(tanggalJakarta(new Date(t)) + "T00:00:00+07:00");
const awalMinggu = (t: number) => Date.parse(seninDari(tanggalJakarta(new Date(t))) + "T00:00:00+07:00");

/** Rata-rata per kelompok (hari atau minggu) dengan min–maks. Kelompok tanpa nilai = celah (null). */
function kelompokkan(titik: Ringkasan["titik"], idx: 1 | 2, kunci: ((t: number) => number) | null): Titik[] {
  if (!kunci) return titik.map((x) => ({ t: x[0], v: x[idx] }));
  const per = new Map<number, number[]>();
  for (const x of titik) {
    const k = kunci(x[0]);
    if (!per.has(k)) per.set(k, []);
    if (x[idx] != null) per.get(k)!.push(x[idx]!);
  }
  return [...per.entries()].sort((a, b) => a[0] - b[0]).map(([t, vs]) => vs.length
    ? { t, v: Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 10) / 10, min: Math.min(...vs), max: Math.max(...vs) }
    : { t, v: null });
}

/** Periode ini dan periode sebelumnya (digeser ke periode ini). 7 dan 30 hari: per sesi; 3 bulan: per hari; 1 tahun: per minggu. */
function seriRentang(d: Ringkasan, idx: 1 | 2, r: Rentang) {
  const hari = RENTANG[r].hari, span = hari * DAY, akhir = Date.parse(d.dibuat), awal = akhir - span;
  const kunci = hari <= 30 ? null : hari <= 91 ? awalHari : awalMinggu;
  const kini = kelompokkan(d.titik.filter(([t]) => t > awal && t <= akhir), idx, kunci);
  const lalu = kelompokkan(d.titik.filter(([t]) => t > awal - span && t <= awal), idx, kunci).map((p) => ({ ...p, t: p.t + span }));
  return { awal, akhir, kini, lalu, adaLalu: lalu.some((p) => p.v != null) };
}

export function KartuGrafik({ d, rentang }: { d: Ringkasan; rentang: Rentang }) {
  const s = seriRentang(d, 1, rentang), k = seriRentang(d, 2, rentang);
  return (
    <div className="grid h-full min-h-0 grid-rows-2 gap-3">
      <Grafik seri={SUHU} awal={s.awal} akhir={s.akhir} sumbuX={false} titik={rentang === "7H"} data={s.kini} banding={s.adaLalu ? s.lalu : undefined} />
      <Grafik seri={KELEMBAPAN} awal={k.awal} akhir={k.akhir} titik={rentang === "7H"} data={k.kini} banding={k.adaLalu ? k.lalu : undefined} />
    </div>
  );
}

/** Legenda kecil dan pilihan rentang (7H, 30H, 3B, 1T) di kanan atas kartu grafik. */
export function KepalaGrafik({ d, rentang, setRentang }: { d: Ringkasan; rentang: Rentang; setRentang: (r: Rentang) => void }) {
  const adaLalu = seriRentang(d, 1, rentang).adaLalu;
  return (
    <div className="flex items-center gap-4 max-xl:w-full max-xl:flex-wrap max-xl:gap-2">
      <ul className="flex items-center gap-3 text-[0.75rem] text-ink-2" aria-label="Legenda">
        <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" aria-hidden />Periode ini</li>
        {adaLalu && <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-2" aria-hidden />Sebelumnya</li>}
      </ul>
      <ToggleGroup type="single" value={rentang} onValueChange={(v) => v && setRentang(v as Rentang)} aria-label="Rentang grafik"
        className="rounded-full border border-line p-0.5">
        {(Object.keys(RENTANG) as Rentang[]).map((r) => (
          <ToggleGroupItem key={r} value={r} aria-label={RENTANG[r].label}
            className="h-7 rounded-full! px-2.5 font-mono text-[0.583rem] text-ink-2 data-[state=on]:bg-panel-2 data-[state=on]:text-ink">{r}</ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

// ---------- Cincin pemeriksaan hari ini ----------

const IKON_SESI = { pagi: Sunrise, siang: Sun } as const;

export function KartuCincin({ d }: { d: Ringkasan }) {
  const kurangi = useReducedMotion();
  const baris = [
    ...d.sesiHariIni.map((s) => ({ id: s.sesi, nama: `Suhu ${SESI_INFO[s.sesi].label}`, Ikon: IKON_SESI[s.sesi], status: s.status, nilai: s.suhu == null ? SESI_INFO[s.sesi].jam : `${fmt1(s.suhu)} °C` })),
    { id: "kartu", nama: "Kartu Kontrol", Ikon: ClipboardList, status: d.kartuStatus, nilai: "15.00" },
  ];
  const wajib = baris.filter((b) => b.status !== "libur").length;
  const selesai = baris.filter((b) => b.status === "selesai").length;
  const persen = wajib ? Math.round((selesai / wajib) * 100) : null;
  const R = [90, 74, 58];
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center gap-4 max-xl:grid-cols-1">
      <figure className="mx-auto w-full max-w-[8.5rem] max-xl:max-w-[12rem]">
        <span className="relative block aspect-square">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden>
          {baris.map((b, i) => (
            <g key={b.id}>
              <circle cx="100" cy="100" r={R[i]} fill="none" stroke="var(--track)" strokeWidth="10" />
              <motion.circle cx="100" cy="100" r={R[i]} fill="none" stroke="var(--brand)" strokeWidth="10" strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: b.status === "selesai" ? 1 : 0, opacity: b.status === "selesai" ? 1 : 0 }}
                transition={{ duration: kurangi ? 0 : 0.9, delay: kurangi ? 0 : 0.15 + i * 0.1, ease: [0.22, 1, 0.36, 1] }} />
            </g>
          ))}
        </svg>
        <span className="absolute inset-0 grid place-content-center" aria-hidden>
          <span className="flex items-baseline justify-center gap-0.5">
            <Digit teks={persen == null ? "–" : String(persen)} className="text-[2rem] leading-none font-semibold text-ink" />
            {persen != null && <span className="text-[0.75rem] text-ink-2">%</span>}
          </span>
        </span>
        </span>
        <figcaption className="mt-2 text-center text-[0.75rem] text-ink-2">{d.libur ? `Libur: ${d.libur}` : `${selesai} dari ${wajib} selesai`}</figcaption>
      </figure>
      <ul className="flex min-w-0 flex-col">
        {baris.map((b) => (
          <li key={b.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
            <IkonBulat Ikon={b.Ikon} level={b.status === "terlewat" || b.status === "perlu" ? "waspada" : "normal"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-ink">{b.nama}</span>
              <span className="flex items-center gap-1.5 text-[0.75rem] text-ink-2">
                <StatusSesi status={b.status} className="shrink-0 text-[0.75rem]" />
                <span className="truncate">· {b.nilai}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Kartu Kontrol per kelompok ----------

const NAMA_KELOMPOK: Record<string, string> = { A: "Server", B: "Jaringan", C: "Aplikasi dan backup", D: "UPS dan stabilizer", E: "Listrik dan AC" };
const ISI_BAR: Record<Level, string> = { normal: "bg-brand", waspada: "bg-warn-fill", kritis: "bg-crit-fill" };

/** Bar progres per kelompok: bagian item yang baik pada Kartu Kontrol terakhir. */
export function KartuKelompok({ d }: { d: Ringkasan }) {
  const k = d.kartu;
  if (!k) return <p className="text-ink-2">Belum ada Kartu Kontrol.</p>;
  return (
    <ul className="grid min-h-0 flex-1 grid-rows-5 max-xl:auto-rows-[2.75rem]">
      {KELOMPOK_KARTU.map((g) => {
        const lv = g.item.map(([c]) => levelItem(c, k.items[c]));
        const buruk = tenang(k.contoh, terburuk(lv));
        const masalah = g.item.filter((_, i) => lv[i] !== "normal").map(([c]) => c);
        const persen = Math.round(((g.item.length - masalah.length) / g.item.length) * 100);
        return (
          <li key={g.kode} className="flex min-h-0 items-center gap-3 border-b border-line last:border-0">
            <span className="w-5 shrink-0 font-mono text-ink-3">{g.kode}</span>
            <span className="w-[8.5rem] shrink-0 whitespace-nowrap text-ink">{NAMA_KELOMPOK[g.kode]}</span>
            <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-track" role="img" aria-label={`${persen}% item baik`}>
              <motion.span className={`absolute inset-y-0 left-0 rounded-full transisi-status ${ISI_BAR[buruk]}`}
                initial={{ width: 0 }} animate={{ width: `${persen}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
            </span>
            {buruk === "normal"
              ? <span className="min-w-[3rem] shrink-0 text-right font-mono font-medium text-brand">{persen}%</span>
              : <span className="flex shrink-0 flex-col items-end leading-tight">
                  <StatusLevel level={buruk} className="text-[0.75rem]" />
                  <span className={`font-mono text-[0.583rem] ${WARNA_LEVEL[buruk]}`}>{masalah.join(", ")}</span>
                </span>}
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Heatmap kepatuhan (satu warna, intensitas lime) ----------

type Sel = { t: string; h: Ringkasan["kepatuhan"][number] | undefined };
const HARI7 = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
// Lengkap = 70 % aksen di atas panel (tidak menyilaukan pada blok besar); kosong = warna jalur.
const intensitas = (f: number) => (f === 0 ? "var(--track)" : `color-mix(in srgb, var(--brand) ${Math.round(22 + f * 48)}%, var(--panel))`);
function warnaSel({ t, h }: Sel, hariIni: string): CSSProperties {
  if (t > hariIni || !h || (h.wajib === 0 && !h.libur)) return { background: "transparent" };
  if (h.libur) return { background: "transparent", boxShadow: "inset 0 0 0 1px var(--line-2)" };
  return { background: intensitas(Math.min(1, h.terisi / h.wajib)) };
}
const keadaanSel = ({ t, h }: Sel, hariIni: string) =>
  t > hariIni || !h ? "belum lewat" : h.libur ? `libur (${h.libur})` : h.wajib === 0 ? "belum dimulai" : `${h.terisi} dari ${h.wajib} terisi`;

/** minggu = jumlah minggu. tegak: minggu sebagai baris (7 kolom hari); mendatar: minggu sebagai kolom. Muncul bergantian per kolom, 20 ms. */
export function Heatmap({ d, minggu, tegak }: { d: Ringkasan; minggu: number; tegak?: boolean }) {
  const kurangi = useReducedMotion();
  const peta = new Map(d.kepatuhan.map((h) => [h.tanggal, h]));
  const mulai = geserHari(seninDari(d.hariIni), -(minggu - 1) * 7);
  const sel: Sel[][] = Array.from({ length: minggu }, (_, w) => Array.from({ length: 7 }, (_, i) => { const t = geserHari(mulai, w * 7 + i); return { t, h: peta.get(t) }; }));
  const lewat = sel.flat().filter((s) => s.t <= d.hariIni && s.h && !s.h.libur);
  const wajib = lewat.reduce((a, s) => a + s.h!.wajib, 0), terisi = lewat.reduce((a, s) => a + Math.min(s.h!.terisi, s.h!.wajib), 0);
  const persen = wajib ? Math.round((terisi / wajib) * 100) : null;
  const kotak = (s: Sel, kol: number) => (
    <span key={s.t} title={`${fmtTanggal(s.t)}: ${keadaanSel(s, d.hariIni)}`} className="min-h-0 min-w-0 rounded-[4px]"
      style={{ ...warnaSel(s, d.hariIni), animation: kurangi ? undefined : `muncul 300ms var(--ease-ukur) ${kol * 20}ms both` }} />
  );
  return (
    <figure className="flex h-full min-h-0 flex-col gap-3">
      <div className="min-h-0 flex-1 max-xl:h-[14rem] max-xl:flex-none" aria-hidden>
        {tegak ? (
          <div className="grid h-full grid-rows-[1fr_auto] gap-1.5">
            <div className="grid min-h-0 grid-cols-7 gap-1" style={{ gridTemplateRows: `repeat(${minggu}, minmax(0, 1fr))` }}>
              {sel.flatMap((w) => w.map((s, i) => kotak(s, i)))}
            </div>
            <div className="grid grid-cols-7 gap-1">{HARI7.map((h) => <span key={h} className="text-center font-mono text-[0.583rem] text-ink-3">{h}</span>)}</div>
          </div>
        ) : (
          <div className="grid h-full grid-cols-[auto_1fr] gap-2">
            <div className="grid grid-rows-7 gap-1">{HARI7.map((h) => <span key={h} className="flex items-center font-mono text-[0.583rem] text-ink-3">{h}</span>)}</div>
            <div className="grid min-h-0 grid-flow-col grid-rows-7 gap-1" style={{ gridTemplateColumns: `repeat(${minggu}, minmax(0, 1fr))` }}>
              {sel.flatMap((w, k) => w.map((s) => kotak(s, k)))}
            </div>
          </div>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.75rem] text-ink-2">
        <span className="flex items-center gap-1.5">
          Kosong
          {[0, 0.34, 0.67, 1].map((f) => <span key={f} className="size-3 rounded-[3px]" style={{ background: intensitas(f) }} aria-hidden />)}
          Lengkap
        </span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] shadow-[inset_0_0_0_1px_var(--line-2)]" aria-hidden />Libur</span>
        {persen != null && <span className="ml-auto">Kepatuhan <span className="font-mono font-medium text-brand">{persen}%</span></span>}
      </figcaption>
      <div className="sr-only"><table>
        <caption>Kepatuhan pengisian {minggu} minggu terakhir</caption>
        <thead><tr><th scope="col">Tanggal</th><th scope="col">Keadaan</th></tr></thead>
        <tbody>{sel.flat().filter((s) => s.t <= d.hariIni && s.h).map((s) => <tr key={s.t}><td>{fmtTanggal(s.t)}</td><td>{keadaanSel(s, d.hariIni)}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}

// ---------- Kejadian terbaru ----------

/** Jumlah baris setinggi `rem` yang muat di wadah: tidak ada baris terpotong, tidak ada scroll. */
function useMuat(rem: number, awal: number) {
  const ref = useRef<HTMLOListElement>(null);
  const [n, setN] = useState(awal);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const px = rem * parseFloat(getComputedStyle(document.documentElement).fontSize);
      setN(Math.max(1, Math.floor((el.clientHeight + 1) / px)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [rem]);
  return [ref, n] as const;
}

const LABEL_KODE: Record<string, string> = { Suhu: "Suhu ruangan", RH: "Kelembapan", UPS: "UPS" };

/** Daftar: ikon bulat, judul, subjudul (kode dan tanggal), status dengan ikon dan kata. */
export function KartuKejadian({ d }: { d: Ringkasan }) {
  const [ref, n] = useMuat(2.75, 5);
  if (!d.kejadian.length) return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
      <IkonBulat Ikon={ShieldCheck} />
      <p className="font-medium text-ink">Tidak ada kejadian</p>
      <p className="max-w-[16rem] text-[0.75rem] text-ink-2">Belum ada nilai di luar batas dari isian petugas.</p>
    </div>
  );
  return (
    <ol ref={ref} className="flex min-h-0 flex-1 flex-col overflow-hidden max-xl:min-h-[13.75rem]">
      {d.kejadian.slice(0, n).map((k) => (
        <li key={k.id} className="flex h-[2.75rem] shrink-0 items-center gap-3 border-b border-line last:border-0">
          {/* Riwayat ditampilkan netral (tanpa warna status) agar tidak menimbulkan kepanikan. */}
          <IkonBulat Ikon={History} level="netral" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ink">{LABEL_KODE[k.kode] ?? SINGKAT_ITEM[k.kode as KodeItem] ?? k.kode}</span>
            <span className="block truncate font-mono text-[0.583rem] uppercase text-ink-3">{k.kode} · {fmtTanggal(k.tanggal)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---------- Slide 2 ----------

export function KartuTahun({ d }: { d: Ringkasan }) {
  const akhir = Date.parse(d.dibuat), awal = akhir - 365 * DAY;
  const t = d.titik.filter(([x]) => x > awal);
  return (
    <div className="grid h-full min-h-0 grid-rows-2 gap-3">
      <Grafik seri={SUHU} mingguan awal={awal} akhir={akhir} sumbuX={false} data={kelompokkan(t, 1, awalMinggu)} />
      <Grafik seri={KELEMBAPAN} mingguan awal={awal} akhir={akhir} data={kelompokkan(t, 2, awalMinggu)} />
    </div>
  );
}

/** Pemeriksaan keamanan mingguan: selesai atau belum saja, tanpa rincian item. */
export function KartuKeamanan({ d }: { d: Ringkasan }) {
  const m = d.keamananMinggu;
  const wajib = m.filter((x) => x.status !== "libur").length, sudah = m.filter((x) => x.status === "sudah").length;
  const ini = m.at(-1)?.senin;
  const persen = wajib ? Math.round((sudah / wajib) * 100) : 0;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div>
        <p className="flex items-baseline justify-between">
          <span className="text-ink-2">{sudah} dari {wajib} minggu selesai</span>
          <span className="font-mono font-medium text-brand">{persen}%</span>
        </p>
        <span className="relative mt-2 block h-2 overflow-hidden rounded-full bg-track" aria-hidden>
          <motion.span className="absolute inset-y-0 left-0 rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${persen}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
        </span>
      </div>
      <ul className="grid min-h-0 flex-1 grid-rows-8 max-xl:auto-rows-[2.5rem]">
        {[...m].reverse().map((x) => {
          const [Ikon, teks, warna] = x.status === "sudah" ? [CircleCheck, "Selesai", "text-ok"] as const
            : x.status === "libur" ? [CalendarOff, "Libur", "text-ink-2"] as const
            : x.senin === ini ? [Clock, "Belum diisi", "text-ink-2"] as const
            : [CircleMinus, "Tidak diisi", "text-warn"] as const;
          return (
            <li key={x.senin} className="flex min-h-0 items-center justify-between gap-3 border-b border-line last:border-0">
              <span className="text-ink">{x.senin === ini ? "Minggu ini" : `Minggu ${fmtTanggalPendek(x.senin)}`}</span>
              <span className={`inline-flex items-center gap-1.5 text-[0.75rem] font-medium ${warna}`}><Ikon className="size-[1.1em]" aria-hidden />{teks}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

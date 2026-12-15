"use client";
import { Component, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Digit } from "@/components/dasbor/digit";
import dynamic from "next/dynamic";
import { CADANGAN, KELEMBAPAN, SUHU } from "@/components/dasbor/seri";

// Recharts dimuat terpisah: grafik baru bisa digambar setelah ukurannya diketahui di browser.
// Placeholder berukuran sama dengan mode ukur, jadi perhitungan slide tidak berubah.
const Grafik = dynamic(() => import("@/components/dasbor/grafik").then((m) => m.Grafik), {
  ssr: false,
  loading: () => <div className="h-full min-h-[7rem]" />,
});
import { Kalender } from "@/components/kalender";
import { Rak } from "@/components/dasbor/rak";
import { IKON_LEVEL } from "@/components/ikon";
import { StatusLevel, StatusSesi, WARNA_LEVEL } from "@/components/status";
import { AMBANG } from "@/config/thresholds";
import { ITEM_PERANGKAT, KELOMPOK_KARTU, LABEL_ITEM } from "@/config/kartu";
import type { Ringkasan } from "@/lib/ringkasan";
import { levelBeban, levelCadangan, levelItem, levelKelembapan, levelSuhu, type Level } from "@/lib/status";
import { SESI_INFO, fmt1, fmtTanggal, fmtWaktu } from "@/lib/time";

export type IdPanel = "kondisi" | "kartu" | "perangkat" | "grafik" | "tahun";
export type PropsPanel = { d: Ringkasan; ukur?: boolean; layoutSuhu?: boolean };
const DAY = 86400_000;

function Kerangka({ id, judul, kanan, children }: { id: IdPanel; judul: string; kanan?: ReactNode; children: ReactNode }) {
  return (
    <section data-panel={id} aria-labelledby={`judul-${id}`} className="flex min-h-0 flex-col overflow-hidden px-5 py-4 lg:h-full">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`judul-${id}`} className="text-[0.833rem] font-semibold text-ink-2">{judul}</h2>
        {kanan && <div className="text-[0.833rem]">{kanan}</div>}
      </header>
      <div className="mt-3 flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/** Posisi nilai terhadap batas normal dan waspada. */
function Rentang({ nilai, normal, waspada, satuan }: { nilai: number; normal: readonly number[]; waspada: readonly number[]; satuan: string }) {
  const min = waspada[0] - (waspada[1] - waspada[0]) * 0.15, max = waspada[1] + (waspada[1] - waspada[0]) * 0.15;
  const pos = (v: number) => `${((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100}%`;
  return (
    <div role="img" aria-label={`Normal ${normal[0]} sampai ${normal[1]}${satuan}`}>
      <div className="relative h-[0.4rem]">
        <div className="absolute inset-0 rounded-sm bg-crit-soft" />
        <div className="absolute inset-y-0 bg-warn-soft" style={{ left: pos(waspada[0]), right: `calc(100% - ${pos(waspada[1])})` }} />
        <div className="absolute inset-y-0 bg-accent-soft" style={{ left: pos(normal[0]), right: `calc(100% - ${pos(normal[1])})` }} />
        <div className="absolute -inset-y-[0.25rem] w-[0.2rem] -translate-x-1/2 rounded-full bg-ink transition-[left] duration-700 ease-ukur" style={{ left: pos(nilai) }} />
      </div>
      <p className="mt-1 text-[0.833rem] text-ink-2">Normal {normal[0]}–{normal[1]}{satuan}</p>
    </div>
  );
}

export function PanelKondisi({ d, ukur, layoutSuhu }: PropsPanel) {
  const s = d.suhu;
  if (!s) return <Kerangka id="kondisi" judul="Kondisi sekarang"><p>Belum ada data suhu.</p></Kerangka>;
  const ls = levelSuhu(s.nilai);
  const selisih = d.suhuSebelumnya ? s.nilai - d.suhuSebelumnya.nilai : null;
  const angka = <Digit teks={fmt1(s.nilai)} />;
  return (
    <Kerangka id="kondisi" judul="Suhu ruangan" kanan={<StatusLevel level={ls} />}>
      <p className={`font-medium tracking-tight ${WARNA_LEVEL[ls] === "text-accent" ? "" : WARNA_LEVEL[ls]}`}>
        <span className="text-[8.333rem] leading-none">
          {layoutSuhu && !ukur ? <motion.span layoutId="suhu-utama" className="inline-block">{angka}</motion.span> : angka}
        </span>
        <span className="ml-2 align-top text-[3rem] font-normal text-ink-2">°C</span>
      </p>
      <p className="mt-2 text-ink-2">
        {selisih == null ? "Belum ada pemeriksaan sebelumnya" : Math.abs(selisih) < 0.05 ? "Sama dengan pemeriksaan sebelumnya"
          : `${selisih > 0 ? "↑ Naik" : "↓ Turun"} ${fmt1(Math.abs(selisih))} °C dari pemeriksaan sebelumnya`}
      </p>
      <div className="mt-3"><Rentang nilai={s.nilai} normal={AMBANG.suhu.normal} waspada={AMBANG.suhu.waspada} satuan=" °C" /></div>
      <p className="mt-2 text-[0.833rem] text-ink-2">Sesi {SESI_INFO[s.sesi].label}, {fmtWaktu(s.waktu)}</p>

      <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <span className="text-[0.833rem] font-semibold text-ink-2">Kelembapan</span>
        {s.kelembapan != null && <StatusLevel level={levelKelembapan(s.kelembapan)} className="text-[0.833rem]" />}
      </div>
      {s.kelembapan == null ? <p className="text-ink-2">Tidak diisi pada pemeriksaan terakhir</p> : (
        <>
          <p className="text-[3rem] font-medium leading-tight"><Digit teks={String(s.kelembapan)} /><span className="ml-1 text-[1.5rem] text-ink-2">%</span></p>
          <Rentang nilai={s.kelembapan} normal={AMBANG.kelembapan.normal} waspada={AMBANG.kelembapan.waspada} satuan="%" />
        </>
      )}
      <Rak d={d} ukur={ukur} />
    </Kerangka>
  );
}

function SesiSuhu({ d }: { d: Ringkasan }) {
  return (
    <ul className="grid grid-cols-2 gap-x-6 border-b border-line pb-3">
      {d.sesiHariIni.map((s) => (
        <li key={s.sesi}>
          <span className="text-[0.833rem] text-ink-2">Suhu {SESI_INFO[s.sesi].label} {SESI_INFO[s.sesi].jam}</span>
          <span className="block"><StatusSesi status={s.status} />{s.suhu != null && <StatusLevel level={s.level ?? "normal"} teks={`${fmt1(s.suhu)} °C`} className="ml-3" />}</span>
        </li>
      ))}
    </ul>
  );
}

export function PanelKartu({ d, ukur }: PropsPanel) {
  const k = d.kartu;
  const kurangi = useReducedMotion();
  const animasi = !ukur && !kurangi;
  return (
    <Kerangka id="kartu" judul="Kartu Kontrol hari ini" kanan={<StatusSesi status={d.kartuStatus} />}>
      <SesiSuhu d={d} />
      {!k ? <p className="mt-3">Belum ada Kartu Kontrol.</p> : (
        <>
          {!k.hariIni && <p className="mt-2 text-[0.833rem] text-ink-2">Belum diisi hari ini. Menampilkan isian terakhir, {fmtTanggal(k.tanggal)}.</p>}
          <div className="mt-3 gap-x-6 sm:columns-2">
            {KELOMPOK_KARTU.map((g, gi) => (
              <section key={g.kode} className="mb-3 break-inside-avoid">
                <h3 className="text-[0.833rem] font-semibold text-ink-2">{g.kode}. {g.judul}</h3>
                <ul>
                  {g.item.map(([kode, label], ii) => {
                    const lv = levelItem(kode, k.items[kode]);
                    const Ikon = IKON_LEVEL[lv];
                    return (
                      <motion.li key={kode} className={`flex items-start gap-2 py-[0.15rem] leading-snug ${lv === "normal" ? "" : WARNA_LEVEL[lv] + " font-medium"}`}
                        initial={animasi ? { opacity: 0, x: 12 } : false} animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.3, delay: gi * 0.12 + ii * 0.04, ease: [0.22, 1, 0.36, 1] }}>
                        <Ikon className={`mt-[0.2em] size-[1em] shrink-0 ${WARNA_LEVEL[lv]}`} />
                        <span><span className="font-semibold">{kode}</span> {label}<span className="sr-only">: {lv === "normal" ? "normal" : "bermasalah"}</span></span>
                      </motion.li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </Kerangka>
  );
}

export function PanelPerangkat({ d, ukur }: PropsPanel) {
  const k = d.kartu;
  const ups = k?.ups;
  const akhir = Date.parse(d.dibuat);
  const baris: [string, Level | null, string][] = [
    ...ITEM_PERANGKAT.map((kode): [string, Level | null, string] => [`${kode} ${LABEL_ITEM[kode]}`, k ? levelItem(kode, k.items[kode]) : null, k ? (k.items[kode] === "normal" ? "Normal" : "Masalah") : "–"]),
    ...(ups ? [
      ["Beban UPS", levelBeban(ups.bebanPersen), `${ups.bebanPersen}%`] as [string, Level, string],
      ["Estimasi cadangan UPS", levelCadangan(ups.estimasiCadanganMenit), `${ups.estimasiCadanganMenit} menit`] as [string, Level, string],
    ] : []),
  ];
  return (
    <Kerangka id="perangkat" judul="UPS, stabilizer, AC, SIMRS, dan backup" kanan={k && <span className="text-ink-2">Kartu {fmtTanggal(k.tanggal)}</span>}>
      <dl className="divide-y divide-line">
        {baris.map(([label, lv, teks]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-[0.3rem]">
            <dt className="text-ink-2">{label}</dt>
            <dd className="shrink-0">{lv ? <StatusLevel level={lv} teks={teks} /> : teks}</dd>
          </div>
        ))}
      </dl>
      {d.upsTitik.length > 1 && (
        <div className="mt-3 flex min-h-[8rem] flex-1 flex-col">
          <Grafik ukur={ukur} seri={CADANGAN} awal={akhir - 30 * DAY} akhir={akhir} data={d.upsTitik.map(([t, , c]) => ({ t, v: c }))} />
        </div>
      )}
    </Kerangka>
  );
}

export function PanelGrafik({ d, ukur }: PropsPanel) {
  const akhir = Date.parse(d.dibuat), awal = akhir - 30 * DAY;
  const titik = d.titik.filter(([t]) => t >= awal);
  return (
    <Kerangka id="grafik" judul="Suhu dan kelembapan, 30 hari">
      <div className="flex min-h-[9rem] flex-1 flex-col"><Grafik ukur={ukur} seri={SUHU} awal={awal} akhir={akhir} sumbuX={false} data={titik.map(([t, s]) => ({ t, v: s }))} /></div>
      <div className="mt-2 flex min-h-[10rem] flex-1 flex-col"><Grafik ukur={ukur} seri={KELEMBAPAN} awal={awal} akhir={akhir} data={titik.map(([t, , k]) => ({ t, v: k }))} /></div>
    </Kerangka>
  );
}

export function PanelTahun({ d, ukur }: PropsPanel) {
  const akhir = Date.parse(d.dibuat);
  return (
    <Kerangka id="tahun" judul="Tren 1 tahun, kepatuhan, dan kejadian">
      <div className="flex min-h-[7rem] flex-1 flex-col">
        <Grafik ukur={ukur} seri={SUHU} awal={akhir - 365 * DAY} akhir={akhir} data={d.titik.map(([t, s]) => ({ t, v: s }))} />
      </div>
      <div className="mt-3 grid grid-cols-[minmax(30rem,1.6fr)_minmax(16rem,1fr)] gap-6 max-lg:grid-cols-1">
        <Kalender hari={d.kepatuhan} animasi={!ukur} />
        <div>
          <h3 className="text-[0.833rem] font-semibold text-ink-2">Kejadian terakhir</h3>
          {d.kejadian.length === 0 ? <p className="text-ink-2">Tidak ada kejadian di luar batas.</p> : (
            <ol className="divide-y divide-line">
              {d.kejadian.slice(0, 4).map((k) => (
                <li key={k.id} className="py-[0.3rem]">
                  <StatusLevel level={k.level} teks={k.judul} />
                  <span className="block text-[0.833rem] text-ink-2">{k.waktu}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Kerangka>
  );
}

export const PANEL: Record<IdPanel, (p: PropsPanel) => ReactNode> = {
  kondisi: PanelKondisi, kartu: PanelKartu, perangkat: PanelPerangkat, grafik: PanelGrafik, tahun: PanelTahun,
};

/** Satu panel gagal tidak menghentikan panel lain. */
export class BatasGalat extends Component<{ nama: string; children: ReactNode }, { galat: boolean }> {
  state = { galat: false };
  static getDerivedStateFromError() { return { galat: true }; }
  componentDidCatch(e: unknown) { console.error(`Panel ${this.props.nama} gagal`, e); }
  render() {
    return this.state.galat
      ? <section data-panel={this.props.nama} className="px-5 py-4 text-ink-2">Panel ini gagal ditampilkan. Panel lain tetap berjalan; halaman akan dimuat ulang otomatis pukul 03.00.</section>
      : this.props.children;
  }
}

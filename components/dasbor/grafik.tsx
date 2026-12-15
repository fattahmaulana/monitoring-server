"use client";
import { CartesianGrid, Line, LineChart, ReferenceArea, Tooltip, XAxis, YAxis } from "recharts";
import { useSyncExternalStore } from "react";
import { useReducedMotion } from "motion/react";
import type { Seri } from "@/components/dasbor/seri";

const fTgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
const fBln = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "Asia/Jakarta" });
const fLengkap = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" });
const DAY = 86400_000;

/**
 * Grafik garis satu seri. Urutan muncul: area batas normal, garis (1,4 detik, kiri ke kanan), lalu titik terakhir.
 * Garis terputus di sesi terlewat. Tidak ada sumbu Y ganda.
 */
export function Grafik({ data, awal, akhir, seri, sumbuX = true, ukur = false }: {
  data: { t: number; v: number | null }[]; awal: number; akhir: number; seri: Seri; sumbuX?: boolean; ukur?: boolean;
}) {
  const kurangi = useReducedMotion();
  const lebar = useLebar();
  if (ukur) return <div className="h-full min-h-[7rem]" />; // ruang yang sama untuk pengukuran tata letak
  const nilai = data.flatMap((d) => (d.v == null ? [] : [d.v]));
  const domain: [number, number] = [Math.floor(Math.min(seri.domain[0], ...nilai)), Math.ceil(Math.max(seri.domain[1], ...nilai))];
  const hari = (akhir - awal) / DAY;
  const ticks: number[] = [];
  if (hari <= 40) for (let t = akhir; t >= awal; t -= 7 * DAY) ticks.unshift(t);
  else for (let i = 11; i >= 0; i--) { const d = new Date(akhir); const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1); if (t >= awal) ticks.push(t); }
  const akhirIdx = data.findLastIndex((d) => d.v != null);
  const normalTampil = [Math.max(seri.normal[0], domain[0]), Math.min(seri.normal[1], domain[1])];
  return (
    <div className="relative h-full min-h-[7rem]" role="img"
      aria-label={`Grafik ${seri.nama.toLowerCase()}. Area berwarna adalah batas normal ${seri.normal[0]} sampai ${seri.normal[1]}${seri.satuan}.`}>
      <span className="absolute left-[3.2em] top-0 z-10 text-[0.833rem] font-medium text-ink-2">{seri.nama} ({seri.satuan.trim()})</span>
      <LineChart responsive style={{ width: "100%", height: "100%" }} data={data} margin={{ top: 28, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-line)" horizontalValues={seri.ticks} />
        <ReferenceArea y1={normalTampil[0]} y2={normalTampil[1]} fill="var(--color-accent-soft)" fillOpacity={1} ifOverflow="hidden" className="muncul" />
        <XAxis dataKey="t" type="number" scale="time" domain={[awal, akhir]} ticks={ticks} hide={!sumbuX} height={sumbuX ? 32 : 0}
          tickFormatter={(t: number) => (hari > 40 ? fBln : fTgl).format(t)} tick={{ fill: "var(--color-ink-2)", fontSize: "0.833rem" }} stroke="var(--color-line-2)" tickLine={false} />
        <YAxis domain={domain} ticks={seri.ticks} interval={0} width={56} tick={{ fill: "var(--color-ink-2)", fontSize: "0.833rem" }} axisLine={false} tickLine={false} />
        <Tooltip labelFormatter={(t) => `${fLengkap.format(Number(t))} WIB`} formatter={(v) => [`${Number(v).toLocaleString("id-ID")}${seri.satuan}`, seri.nama]}
          contentStyle={{ background: "var(--color-panel)", border: "1px solid var(--color-line-2)", borderRadius: 6, color: "var(--color-ink)" }} />
        <Line dataKey="v" type="monotone" stroke="var(--color-ink)" strokeWidth={2} connectNulls={false}
          isAnimationActive={!kurangi && lebar} animationBegin={250} animationDuration={1400} animationEasing="ease-out"
          dot={(p: { cx?: number; cy?: number; value?: number | null; index?: number }) => {
            if (p.cx == null || p.cy == null || p.value == null) return <g key={p.index} />;
            const luar = p.value < seri.normal[0] || p.value > seri.normal[1];
            if (p.index === akhirIdx) return <circle key={p.index} cx={p.cx} cy={p.cy} r={5} className="titik-akhir" fill={luar ? "var(--color-crit-fill)" : "var(--color-ink)"} />;
            return luar ? <circle key={p.index} cx={p.cx} cy={p.cy} r={3} className="titik-luar" fill="var(--color-crit-fill)" /> : <g key={p.index} />;
          }} />
      </LineChart>
    </div>
  );
}

/** Animasi garis hanya di layar lebar (TV). Di HP garis langsung tampil: animasi JS tiap frame terlalu berat. */
const mq = () => window.matchMedia("(min-width: 1024px)");
function useLebar() {
  return useSyncExternalStore(
    (cb) => { const m = mq(); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => mq().matches,
    () => false,
  );
}

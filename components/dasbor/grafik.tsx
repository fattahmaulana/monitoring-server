"use client";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, Tooltip, XAxis, YAxis } from "recharts";
import { useId } from "react";
import { useReducedMotion } from "motion/react";
import { AMBANG } from "@/config/thresholds";

export type Seri = { nama: string; satuan: string; normal: readonly number[]; waspada: readonly number[]; domain: [number, number]; ticks: number[] };
const urut = (a: readonly number[], b: readonly number[]) => [...a, ...b].sort((x, y) => x - y);
export const SUHU: Seri = { nama: "Suhu", satuan: " °C", normal: AMBANG.suhu.normal, waspada: AMBANG.suhu.waspada, domain: [14, 34], ticks: urut(AMBANG.suhu.normal, AMBANG.suhu.waspada) };
export const KELEMBAPAN: Seri = { nama: "Kelembapan", satuan: "%", normal: AMBANG.kelembapan.normal, waspada: AMBANG.kelembapan.waspada, domain: [26, 74], ticks: urut(AMBANG.kelembapan.normal, AMBANG.kelembapan.waspada) };

export type Titik = { t: number; v: number | null; min?: number | null; max?: number | null };

const fTgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
const fBln = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "Asia/Jakarta" });
const fLengkap = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" });
const DAY = 86400_000;
const angka = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });

/**
 * Grafik garis: periode ini (aksen 2 px, area gradien 25 % ke 0) dan periode sebelumnya (abu 1,5 px, digeser ke periode ini).
 * Pita batas normal datar. Pita min–maks (opsional) tipis. Titik di tiap data hanya jika `titik` (rentang 7 hari).
 * Garis tergambar 1,4 detik. Tabel setara (sr-only) memuat semua titik.
 */
export function Grafik({ data, banding, awal, akhir, seri, sumbuX = true, mingguan = false, titik = false, judul }: {
  data: Titik[]; banding?: Titik[]; awal: number; akhir: number; seri: Seri; sumbuX?: boolean; mingguan?: boolean; titik?: boolean; judul?: string;
}) {
  const kurangi = useReducedMotion();
  const idGrad = `g${useId().replace(/:/g, "")}`;
  const garis = "var(--brand)";
  const nilai = [...data, ...(banding ?? [])].flatMap((d) => [d.v, d.min, d.max].filter((x): x is number => x != null));
  const domain: [number, number] = [Math.floor(Math.min(seri.domain[0], ...nilai)), Math.ceil(Math.max(seri.domain[1], ...nilai))];
  const hari = (akhir - awal) / DAY;
  const ticks: number[] = [];
  if (hari <= 10) for (let t = akhir; t >= awal; t -= DAY) ticks.unshift(t);
  else if (hari <= 40) for (let t = akhir; t >= awal; t -= 7 * DAY) ticks.unshift(t);
  else for (let i = 11; i >= 0; i--) { const d = new Date(akhir); const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1); if (t >= awal + 3 * DAY) ticks.push(t); }
  const akhirIdx = data.findLastIndex((d) => d.v != null);
  const ada = akhirIdx >= 0;
  const tick = { fill: "var(--ink-3)", fontSize: "0.5rem", fontFamily: "var(--font-mono)" };

  return (
    <figure className="relative flex h-full min-h-0 flex-col">
      <figcaption className="label-mono">{judul ?? `${seri.nama} (${seri.satuan.trim()})${mingguan ? ", rata-rata mingguan dan rentang min–maks" : ""}`}</figcaption>
      <div className="relative min-h-0 flex-1" aria-hidden>
        {!ada ? <p className="pt-4 text-ink-2">Belum ada data.</p> : (
          <ComposedChart responsive style={{ width: "100%", height: "100%" }} data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={idGrad} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" horizontalValues={seri.ticks} />
            <ReferenceArea y1={Math.max(seri.normal[0], domain[0])} y2={Math.min(seri.normal[1], domain[1])} fill="var(--track)" fillOpacity={0.6} ifOverflow="hidden" />
            <XAxis dataKey="t" type="number" scale="time" domain={[awal, akhir]} ticks={ticks} hide={!sumbuX} height={sumbuX ? 28 : 0}
              tickFormatter={(t: number) => (hari > 40 ? fBln : fTgl).format(t)} tick={tick} stroke="var(--line-2)" tickLine={false} />
            <YAxis domain={domain} ticks={seri.ticks} interval={0} width={28} tick={tick} axisLine={false} tickLine={false} />
            <Tooltip labelFormatter={(t) => `${fLengkap.format(Number(t))} WIB`} formatter={(v) => [Array.isArray(v) ? v.map(Number).map(angka).join("–") : angka(Number(v)), seri.nama]}
              contentStyle={{ background: "var(--panel-2)", border: "1px solid var(--line-2)", borderRadius: 10, color: "var(--ink)" }} />
            {banding && (
              <Line data={banding} dataKey="v" name="Sebelumnya" type="monotone" stroke="var(--chart-2)" strokeWidth={1.5} dot={false} activeDot={false} connectNulls={false}
                isAnimationActive={!kurangi} animationDuration={1400} animationEasing="ease-out" />
            )}
            {!mingguan && (
              <Area dataKey="v" type="monotone" stroke="none" fill={`url(#${idGrad})`} connectNulls={false} isAnimationActive={!kurangi} animationBegin={200} animationDuration={1400} tooltipType="none" />
            )}
            {mingguan && (
              <Area dataKey={(d: Titik) => (d.min == null || d.max == null ? null : [d.min, d.max])} stroke="none" fill={garis} fillOpacity={0.18}
                isAnimationActive={!kurangi} animationDuration={1400} connectNulls={false} />
            )}
            <Line dataKey="v" name="Periode ini" type="monotone" stroke={garis} strokeWidth={2} connectNulls={false}
              isAnimationActive={!kurangi} animationBegin={200} animationDuration={1400} animationEasing="ease-out"
              dot={(p: { cx?: number; cy?: number; value?: number | null; index?: number }) => {
                if (p.cx == null || p.cy == null || p.value == null) return <g key={p.index} />;
                const akhir = p.index === akhirIdx;
                // Riwayat ditampilkan tenang: tanpa penanda oranye/merah, hanya titik terakhir (pita normal sudah memberi konteks).
                if (!titik && !akhir) return <g key={p.index} />;
                return <circle key={p.index} cx={p.cx} cy={p.cy} r={akhir ? 4 : 3} className="titik-akhir" stroke="var(--panel)" strokeWidth={2} fill={garis} />;
              }} />
          </ComposedChart>
        )}
      </div>
      <div className="sr-only"><table>
        <caption>{seri.nama}{mingguan ? " per minggu" : ""}. Batas normal {seri.normal[0]} sampai {seri.normal[1]}{seri.satuan}.</caption>
        <thead><tr><th scope="col">Waktu</th><th scope="col">{mingguan ? "Rata-rata" : "Nilai"}</th>{mingguan && <><th scope="col">Minimum</th><th scope="col">Maksimum</th></>}</tr></thead>
        <tbody>
          {data.filter((d) => d.v != null).map((d) => (
            <tr key={d.t}>
              <td>{mingguan ? `Minggu mulai ${fTgl.format(d.t)}` : `${fLengkap.format(d.t)} WIB`}</td><td>{angka(d.v!)}{seri.satuan}</td>
              {mingguan && <><td>{d.min == null ? "–" : angka(d.min)}</td><td>{d.max == null ? "–" : angka(d.max)}</td></>}
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}

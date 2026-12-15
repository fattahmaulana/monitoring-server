"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { StatusLevel } from "@/components/status";
import { KELOMPOK_KARTU } from "@/config/kartu";
import type { Ringkasan } from "@/lib/ringkasan";
import { levelItem, terburuk, type Level } from "@/lib/status";

/** Satu canvas WebGL untuk seluruh umur halaman; null = pakai versi statis. */
export type RakGL = { canvas: HTMLCanvasElement; setLevel: (l: (Level | null)[]) => void };
export const EfekRak = createContext<RakGL | null>(null);

/** Unit rak = kelompok Kartu Kontrol A–E; lampu = status terburuk di kelompok itu. */
export function levelKelompok(d: Ringkasan) {
  const k = d.kartu;
  return KELOMPOK_KARTU.map((g) => ({
    kode: g.kode, judul: g.judul,
    level: k ? terburuk(g.item.map(([c]) => levelItem(c, k.items[c]))) : null,
  }));
}

const SINGKAT: Record<string, string> = { A: "Server", B: "Jaringan", C: "Aplikasi, backup", D: "UPS, stabilizer", E: "Listrik, AC" };
const WARNA_LAMPU: Record<Level, string> = { normal: "fill-accent", waspada: "fill-warn-fill", kritis: "fill-crit-fill" };

/**
 * Rak server: visual di kiri, keterangan teks di kanan (status selalu warna + ikon + teks).
 * Hanya memakai sisa ruang panel; jika sisa ruang terlalu kecil, rak tidak ditampilkan
 * sehingga tidak pernah mengubah jumlah slide.
 */
export function Rak({ d, ukur }: { d: Ringkasan; ukur?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [muat, setMuat] = useState(false);
  const gl = useContext(EfekRak);
  const kel = levelKelompok(d);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setMuat(e.contentRect.height >= parseFloat(getComputedStyle(document.documentElement).fontSize) * 6));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} className="mt-4 min-h-0 flex-1 border-t border-line pt-3" aria-hidden={ukur || !muat}>
      {!ukur && muat && (
        <div className="grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <div className="relative h-full min-h-0">
            {gl ? <SlotGL gl={gl} level={kel.map((k) => k.level)} /> : <RakStatis level={kel.map((k) => k.level)} />}
          </div>
          <ul className="text-[0.833rem] leading-snug">
            {kel.map((k) => (
              <li key={k.kode}>
                <span className="mr-2 inline-block min-w-[8.5em] text-ink-2"><span className="mr-1.5 font-semibold">{k.kode}</span>{SINGKAT[k.kode]}</span>
                {k.level ? <StatusLevel level={k.level} /> : <span className="text-ink-3">Belum diisi</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Menempelkan canvas WebGL yang sama ke slot ini. Konteks WebGL tidak dibuat ulang saat slide berganti. */
function SlotGL({ gl, level }: { gl: RakGL; level: (Level | null)[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.appendChild(gl.canvas); }, [gl]);
  const kunci = level.join();
  useEffect(() => { gl.setLevel(kunci.split(",").map((x) => (x || null) as Level | null)); }, [gl, kunci]);
  return <div ref={ref} className="absolute inset-0" role="img" aria-label="Model rak server; status tiap unit tertulis di sebelahnya" />;
}

/** Versi statis (tanpa WebGL, gerak dikurangi, ?efek=off, atau perangkat lambat). */
export function RakStatis({ level }: { level: (Level | null)[] }) {
  return (
    <svg viewBox="0 0 120 150" className="h-full w-full" role="img" aria-label="Rak server; status tiap unit tertulis di sebelahnya" preserveAspectRatio="xMidYMid meet">
      <rect x={20} y={4} width={80} height={142} rx={2} className="fill-none stroke-line-2" strokeWidth={1.5} />
      {level.map((l, i) => (
        <g key={i} transform={`translate(26 ${12 + i * 26})`}>
          <rect width={68} height={20} rx={1.5} className="fill-panel stroke-line-2" />
          <path d="M8 7h28M8 13h20" className="stroke-line-2" strokeWidth={1.5} />
          <rect x={54} y={7} width={7} height={6} rx={1} className={l ? WARNA_LAMPU[l] : "fill-line-2"} />
        </g>
      ))}
    </svg>
  );
}

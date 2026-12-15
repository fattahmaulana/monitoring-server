"use client";
import { useCallback, useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { CircleAlert, CircleCheck, CircleMinus, Loader2, RefreshCw } from "lucide-react";

type Hasil = { mbps: number; ping: number; waktu: number };

const UKURAN = 2_000_000; // byte yang diunduh tiap uji
const ULANG_MS = 15 * 60_000; // uji otomatis tiap 15 menit (≈190 MB/hari per layar)
const MIN_MANUAL_MS = 10_000;
const SKALA = [50, 100, 250, 500, 1000];
const SEGMEN = 5;

// Hasil terakhir disimpan di modul: kartu dibuat ulang tiap slide berganti, ujinya tidak ikut diulang.
let terakhir: Hasil | null = null;

const ms = () => performance.now();
const acak = () => Math.random().toString(36).slice(2);

/** Unduh 2 MB dari server ini. shortcut: satu aliran unduh, kurang akurat di atas ±200 Mbps; upload tidak diukur. */
async function ukur(): Promise<Hasil> {
  const pings: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t = ms();
    const r = await fetch(`/api/speedtest?b=0&n=${acak()}`, { cache: "no-store" });
    if (!r.ok) throw new Error("ping");
    await r.arrayBuffer();
    pings.push(ms() - t);
  }
  const ping = Math.min(...pings);
  const t = ms();
  const r = await fetch(`/api/speedtest?b=${UKURAN}&n=${acak()}`, { cache: "no-store" });
  if (!r.ok) throw new Error("unduh");
  const n = (await r.arrayBuffer()).byteLength;
  const detik = Math.max((ms() - t - ping) / 1000, 0.02);
  return { mbps: (n * 8) / detik / 1e6, ping: Math.round(ping), waktu: Date.now() };
}

const fmt = (n: number) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(".", ","));
const jam = (t: number) => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).replace(":", ".");

/** Penilaian kecepatan: selalu pakai ikon dan kata, bukan warna saja. */
function nilai(mbps: number) {
  return mbps >= 25 ? { teks: "Cepat", Ikon: CircleCheck, warna: "text-ok" }
    : mbps >= 10 ? { teks: "Cukup", Ikon: CircleMinus, warna: "text-warn" }
    : { teks: "Lambat", Ikon: CircleAlert, warna: "text-warn" };
}

// Busur setengah lingkaran: sudut 180° (kiri) sampai 0° (kanan) lewat atas.
const titik = (r: number, deg: number) => `${(100 + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(100 - r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
const busur = (a0: number, a1: number, r0: number, r1: number) =>
  `M ${titik(r1, a0)} A ${r1} ${r1} 0 0 1 ${titik(r1, a1)} L ${titik(r0, a1)} A ${r0} ${r0} 0 0 0 ${titik(r0, a0)} Z`;

function Alat({ mbps, maks }: { mbps: number | null; maks: number }) {
  const kurangi = useReducedMotion();
  const p = mbps == null ? 0 : Math.min(1, mbps / maks);
  // Jarum mulai dari 0 lalu berputar ke nilainya setelah tampil.
  const [sudut, setSudut] = useState(0);
  useEffect(() => { const t = setTimeout(() => setSudut(p), 80); return () => clearTimeout(t); }, [p]);
  const celah = 3; // derajat antar segmen
  const lebar = (180 - celah * (SEGMEN - 1)) / SEGMEN;
  return (
    <svg viewBox="0 0 200 112" className="mx-auto h-full max-h-full w-full" role="img" aria-label={mbps == null ? "Kecepatan belum diukur" : `Kecepatan unduh ${fmt(mbps)} Mbps dari skala ${maks}`}>
      {Array.from({ length: SEGMEN }, (_, i) => {
        const a0 = 180 - i * (lebar + celah), a1 = a0 - lebar;
        const terisi = mbps != null && p > i / SEGMEN; // segmen menyala bila nilai sudah melewati awalnya
        return <path key={i} d={busur(a0, a1, 62, 92)} fill="var(--brand)" opacity={terisi ? 0.45 + 0.11 * i : 0.12} />;
      })}
      <circle cx="100" cy="100" r="50" fill="var(--panel-2)" />
      {/* Jarum: berputar dari kiri (0) ke kanan (skala penuh). */}
      <g style={{ transform: `rotate(${-90 + sudut * 180}deg)`, transformOrigin: "100px 100px", transition: kurangi ? "none" : "transform 1.2s cubic-bezier(0.22, 1, 0.36, 1)" }}>
        <path d="M 97.5 100 L 100 40 L 102.5 100 Z" fill="var(--ink)" />
      </g>
      <circle cx="100" cy="100" r="7" fill="var(--panel)" stroke="var(--ink)" strokeWidth="3" />
      <text x="14" y="111" fontSize="8" fill="var(--ink-3)" fontFamily="var(--font-mono)">0</text>
      <text x="186" y="111" fontSize="8" fill="var(--ink-3)" fontFamily="var(--font-mono)" textAnchor="end">{maks}</text>
    </svg>
  );
}

/** Uji kecepatan internet dari browser dashboard (unduh dan latensi ke server). */
export function KartuInternet() {
  const [h, setH] = useState<Hasil | null>(terakhir);
  const [jalan, setJalan] = useState(false);
  const [gagal, setGagal] = useState(false);

  const uji = useCallback(async () => {
    setJalan(true);
    try {
      const r = await ukur();
      terakhir = r; setH(r); setGagal(false);
    } catch {
      setGagal(true);
    } finally {
      setJalan(false);
    }
  }, []);

  // Uji pertama saat belum ada hasil (atau sudah basi), lalu tiap 15 menit selama kartu tampil.
  useEffect(() => {
    const cek = () => { if (!document.hidden && !jalan && (!terakhir || Date.now() - terakhir.waktu > ULANG_MS)) void uji(); };
    cek();
    const t = setInterval(cek, 60_000);
    return () => clearInterval(t);
  }, [uji, jalan]);

  const maks = SKALA.find((s) => (h?.mbps ?? 0) <= s) ?? SKALA.at(-1)!;
  const n = h ? nilai(h.mbps) : null;
  return (
    <div className="flex h-full min-h-0 flex-col gap-1">
      <div className="min-h-0 flex-1"><Alat mbps={h?.mbps ?? null} maks={maks} /></div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-baseline gap-1.5">
            <span className="text-[1.5rem] leading-none font-semibold tabular-nums text-ink">{h ? fmt(h.mbps) : "–"}</span>
            <span className="text-ink-2">Mbps</span>
            {n && <span className={`ml-1 inline-flex items-center gap-1 font-medium ${n.warna}`}><n.Ikon className="size-3.5" aria-hidden />{n.teks}</span>}
          </p>
          <p className="mt-0.5 text-ink-2" aria-live="polite">
            {jalan ? "Mengukur…" : gagal ? "Tidak bisa mengukur" : h ? `Latensi ${h.ping} ms · diuji ${jam(h.waktu)}` : "Belum diukur"}
          </p>
        </div>
        <button type="button" onClick={() => { if (!terakhir || Date.now() - terakhir.waktu > MIN_MANUAL_MS) void uji(); }} disabled={jalan} aria-label="Uji ulang kecepatan internet" title="Uji ulang"
          className="grid size-8 shrink-0 place-items-center rounded-full border border-line-2 text-ink-2 hover:bg-panel-2 disabled:opacity-40">
          {jalan ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

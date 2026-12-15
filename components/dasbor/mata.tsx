"use client";
import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion, useSpring } from "motion/react";

export type Ekspresi = "normal" | "waspada" | "kritis" | "bawah" | "senang";

const PUTIH = "#F5F5F6";
const PUPIL = "#0A0A0C";
const MAKS = 3; // px, gerak pupil maksimal

/**
 * Dua mata di notch (gaya Dynamic Island). Hiasan saja: status tetap ditulis dengan ikon dan kata di tempat lain.
 * Mengikuti kursor; tanpa kursor (TV) melirik kiri/kanan tiap ±10 detik. Berkedip acak 4–7 detik, berhenti saat tab tersembunyi.
 */
export function Mata({ ekspresi, className = "" }: { ekspresi: Ekspresi; className?: string }) {
  const kurangi = useReducedMotion();
  const ref = useRef<SVGSVGElement>(null);
  const x = useSpring(0, { stiffness: 260, damping: 22 });
  const y = useSpring(0, { stiffness: 260, damping: 22 });
  const [kedip, setKedip] = useState(false);
  const uid = "mata" + useId().replace(/[^a-zA-Z0-9_-]/g, "");

  // Ikuti kursor, atau melirik jika tidak ada kursor.
  useEffect(() => {
    if (kurangi) return;
    let terakhir = 0;
    const gerak = (e: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r || e.pointerType === "touch") return;
      terakhir = Date.now();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 200);
      x.set((dx / d) * MAKS * k);
      y.set((dy / d) * MAKS * k);
    };
    let arah = 1;
    const lirik = setInterval(() => {
      if (Date.now() - terakhir < 10_000 || document.hidden) return;
      x.set(MAKS * arah); y.set(0); arah = -arah;
      setTimeout(() => { if (Date.now() - terakhir >= 10_000) x.set(0); }, 1200);
    }, 10_000);
    window.addEventListener("pointermove", gerak);
    return () => { window.removeEventListener("pointermove", gerak); clearInterval(lirik); };
  }, [kurangi, x, y]);

  // Kedip acak 4–7 detik, 120 ms.
  useEffect(() => {
    if (kurangi) return;
    let t: ReturnType<typeof setTimeout>;
    const jadwal = () => {
      t = setTimeout(() => {
        if (!document.hidden) { setKedip(true); setTimeout(() => setKedip(false), 120); }
        jadwal();
      }, 4000 + Math.random() * 3000);
    };
    jadwal();
    return () => clearTimeout(t);
  }, [kurangi]);

  // Kelopak atas (0 = terbuka, 1 = tertutup) dan ukuran per ekspresi.
  const kelopak = kedip ? 1 : ekspresi === "waspada" ? 0.42 : 0;
  const besar = ekspresi === "kritis" ? 1.15 : 1;
  const rPupil = ekspresi === "kritis" ? 2 : 3.2;
  const turun = ekspresi === "bawah" ? 3 : 0;
  const transisi = kurangi ? { duration: 0 } : { duration: kedip ? 0.06 : 0.25, ease: "easeOut" as const };

  return (
    <svg ref={ref} viewBox="0 0 44 22" className={className} aria-hidden focusable="false" data-ekspresi={ekspresi}>
      <defs>
        {[11, 33].map((cx) => (
          <clipPath key={cx} id={`${uid}-${cx}`}><ellipse cx={cx} cy="11" rx={7 * besar} ry={8 * besar} /></clipPath>
        ))}
      </defs>
      {[11, 33].map((cx) =>
        ekspresi === "senang" ? (
          // Mata menyipit senang: lengkung ke atas.
          <motion.path key={cx} d={`M${cx - 6} 13 Q${cx} 5 ${cx + 6} 13`} fill="none" stroke={PUTIH} strokeWidth="3" strokeLinecap="round"
            initial={kurangi ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }} />
        ) : (
          <g key={cx} clipPath={`url(#${uid}-${cx})`}>
            <motion.ellipse cx={cx} cy="11" fill={PUTIH} initial={false} animate={{ rx: 7 * besar, ry: 8 * besar }} transition={transisi} />
            <motion.circle cx={cx} cy={11 + turun} fill={PUPIL} style={kurangi ? undefined : { x, y }} initial={false} animate={{ r: rPupil, cy: 11 + turun }} transition={transisi} />
            {/* Kelopak: warna notch, turun dari atas. */}
            <motion.rect x={cx - 9} y="1" width="18" height="20" fill="#060607" style={{ originY: 0 }} initial={false}
              animate={{ scaleY: kelopak }} transition={transisi} />
          </g>
        ),
      )}
    </svg>
  );
}

"use client";

/**
 * Angka bergaya meter: tiap digit adalah gulungan 0 sampai 9 yang bergeser vertikal.
 * Hanya digit yang berubah yang bergerak. Render awal tanpa gerak.
 */
export function Digit({ teks, className = "" }: { teks: string; className?: string }) {
  const chars = [...teks];
  return (
    <span className={`inline-flex leading-none tabular-nums ${className}`} aria-label={teks} role="text">
      {chars.map((c, i) => {
        const key = chars.length - i; // posisi dari kanan supaya digit sejajar saat panjang berubah
        if (!/\d/.test(c)) return <span key={key} aria-hidden>{c}</span>;
        return (
          <span key={key} aria-hidden className="relative inline-block h-[1em] w-[0.6em] overflow-hidden">
            <span className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-[650ms] ease-ukur" style={{ transform: `translateY(-${Number(c) * 10}%)` }}>
              {"0123456789".split("").map((d) => <span key={d} className="h-[1em] text-center">{d}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

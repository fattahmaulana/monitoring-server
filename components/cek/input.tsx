"use client";
import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { StatusLevel } from "@/components/status";
import { parseDesimal } from "@/lib/time";
import type { Level } from "@/lib/status";

export function Galat({ id, teks }: { id?: string; teks?: string }) {
  return teks ? <p id={id} className="mt-1 text-sm font-medium text-crit">{teks}</p> : null;
}

export function Bagian({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 border-t border-line pt-4">
      <h2 className="mb-3 text-sm font-semibold text-ink-2">{judul}</h2>
      {children}
    </section>
  );
}

export function InputAngka({ id, label, satuan, nilai, ubah, galat, level, contoh, opsional = false }: {
  id: string; label: string; satuan: string; nilai: string; ubah: (v: string) => void; galat?: string;
  level?: (v: number) => Level; contoh: string; opsional?: boolean;
}) {
  const v = parseDesimal(nilai);
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label} <span className="font-normal text-ink-2">({satuan}{opsional ? ", boleh kosong" : ""})</span>
      </label>
      <input id={id} inputMode="decimal" autoComplete="off" value={nilai} placeholder={`contoh ${contoh}`}
        onChange={(e) => ubah(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={!!galat} aria-describedby={`${id}-ket`}
        className="mt-1.5 min-h-12 w-full rounded-md border border-line-2 bg-panel px-3 text-xl font-medium placeholder:text-base placeholder:font-normal placeholder:text-ink-3 aria-invalid:border-crit" />
      <div id={`${id}-ket`} className="mt-1 min-h-5 text-sm" aria-live="polite">
        {galat ? <span className="font-medium text-crit">{galat}</span> : v != null && level && <StatusLevel level={level(v)} />}
      </div>
    </div>
  );
}

export function Teks({ id, label, nilai, ubah, galat, wajib = false, baris = 2 }: {
  id: string; label: string; nilai: string; ubah: (v: string) => void; galat?: string; wajib?: boolean; baris?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label} {wajib ? <span className="text-crit">(wajib)</span> : <span className="font-normal text-ink-2">(opsional)</span>}
      </label>
      <textarea id={id} rows={baris} value={nilai} maxLength={500} onChange={(e) => ubah(e.target.value)}
        aria-invalid={!!galat} aria-describedby={galat ? `${id}-g` : undefined}
        className="mt-1.5 w-full rounded-md border border-line-2 bg-panel px-3 py-2 aria-invalid:border-crit" />
      <Galat id={`${id}-g`} teks={galat} />
    </div>
  );
}

export function PilihPetugas({ daftar, nilai, ubah, galat }: { daftar: readonly string[]; nilai: string; ubah: (v: string) => void; galat?: string }) {
  const id = useId();
  return (
    <fieldset aria-describedby={galat ? `${id}-g` : undefined}>
      <legend className="sr-only">Nama petugas</legend>
      <div className="grid grid-cols-2 gap-2">
        {daftar.map((p, i) => (
          <label key={p} className="flex min-h-touch cursor-pointer items-center gap-2 rounded-md border border-line-2 bg-panel px-3 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-accent">
            <input type="radio" name="petugas" value={p} checked={nilai === p} onChange={() => ubah(p)} className="size-4 accent-[var(--color-ink)]" data-galat={i === 0 && galat ? "" : undefined} />
            {p}
          </label>
        ))}
      </div>
      <Galat id={`${id}-g`} teks={galat} />
    </fieldset>
  );
}

/** Dua pilihan tanpa nilai awal. Tanda tergambar saat dipilih (180 ms). */
export function DuaPilihan<T extends string>({ nama, label, kode, nilai, ubah, galat, opsi }: {
  nama: string; label: string; kode?: string; nilai: T | undefined; ubah: (v: T) => void; galat?: string; opsi: [T, string, T];
}) {
  const id = useId();
  const [baik, labelBaik, buruk] = opsi;
  return (
    <div role="radiogroup" aria-labelledby={`${id}-l`} aria-describedby={galat ? `${id}-g` : undefined}
      className="grid items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[3fr_2fr]">
      <span id={`${id}-l`} className="font-medium">
        {kode && <span className="mr-2 font-semibold text-ink-2">{kode}</span>}{label}
      </span>
      <div className="flex min-w-0 gap-2 sm:justify-end">
        {([baik, buruk] as T[]).map((v) => {
          const pilih = nilai === v;
          const ok = v === baik;
          return (
            <label key={v}
              className={`flex min-h-touch flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-accent sm:max-w-36 ${
                pilih ? (ok ? "border-accent bg-accent text-accent-ink" : "border-warn-fill bg-warn-soft text-warn") : `bg-panel text-ink ${galat ? "border-crit" : "border-line-2"}`}`}>
              <input type="radio" name={nama} className="sr-only" checked={pilih} onChange={() => ubah(v)} data-galat={ok && galat ? "" : undefined} />
              <Tanda aktif={pilih} silang={!ok} />
              {ok ? labelBaik : "Masalah"}
            </label>
          );
        })}
      </div>
      <div className="sm:col-span-2"><Galat id={`${id}-g`} teks={galat} /></div>
    </div>
  );
}

function Tanda({ aktif, silang }: { aktif: boolean; silang: boolean }) {
  const kurangi = useReducedMotion();
  const t = { initial: { pathLength: kurangi ? 1 : 0 }, animate: { pathLength: 1 }, transition: { duration: 0.18 } };
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {aktif && (silang ? <motion.path d="M4 4l8 8M12 4l-8 8" {...t} /> : <motion.path d="M3 8.5l3.2 3.2L13 4.8" {...t} />)}
    </svg>
  );
}

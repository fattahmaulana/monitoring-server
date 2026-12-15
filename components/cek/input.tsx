"use client";
import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CircleAlert, Minus, Plus } from "lucide-react";
import { StatusLevel } from "@/components/status";
import { fmt1, parseDesimal } from "@/lib/time";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Level } from "@/lib/status";

/** Pesan galat: ikon + teks, terhubung ke kolom lewat aria-describedby. */
export function Galat({ id, teks }: { id?: string; teks?: string }) {
  return teks ? <p id={id} className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-crit"><CircleAlert className="size-4 shrink-0" aria-hidden />{teks}</p> : null;
}

/** Angka dengan tombol − / + (48 px). Tombol mulai dari `awal` jika kolom masih kosong. */
export function InputAngka({ id, label, satuan, nilai, ubah, galat, level, langkah, awal, min, max, opsional = false, autoFocus = false }: {
  id: string; label: string; satuan: string; nilai: string; ubah: (v: string) => void; galat?: string;
  level?: (v: number) => Level; langkah: number; awal: number; min: number; max: number; opsional?: boolean; autoFocus?: boolean;
}) {
  const v = parseDesimal(nilai);
  const tulis = (n: number) => ubah(langkah < 1 ? fmt1(n) : String(Math.round(n)));
  const geser = (arah: 1 | -1) => tulis(Math.min(max, Math.max(min, Math.round(((v ?? awal - arah * langkah) + arah * langkah) * 10) / 10)));
  const tombol = "flex size-sentuh shrink-0 items-center justify-center rounded-xl border border-line-2 bg-panel-2 text-ink hover:border-brand-line focus-visible:outline-2 focus-visible:outline-brand";
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label} <span className="font-normal text-ink-2">({satuan})</span>
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <button type="button" className={tombol} onClick={() => geser(-1)} aria-label={`Kurangi ${label.toLowerCase()} ${String(langkah).replace(".", ",")}`}><Minus className="size-5" aria-hidden /></button>
        <Input id={id} inputMode="decimal" autoComplete="off" autoFocus={autoFocus} value={nilai} placeholder={langkah < 1 ? fmt1(awal) : String(awal)}
          onChange={(e) => ubah(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={!!galat} aria-describedby={`${id}-ket`}
          className="h-sentuh min-w-0 flex-1 bg-bg text-center text-xl font-semibold tabular-nums md:text-xl placeholder:font-normal placeholder:text-ink-3" />
        <button type="button" className={tombol} onClick={() => geser(1)} aria-label={`Tambah ${label.toLowerCase()} ${String(langkah).replace(".", ",")}`}><Plus className="size-5" aria-hidden /></button>
      </div>
      <div id={`${id}-ket`} className="mt-1 min-h-5 text-sm" aria-live="polite">
        {galat ? <Galat teks={galat} /> : v != null && level ? <StatusLevel level={level(v)} /> : <span className="text-ink-3">Rentang {min}–{max}{opsional ? ", boleh kosong" : ""}</span>}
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
        {label} {wajib ? <span className="text-crit">(wajib)</span> : <span className="font-normal text-ink-2">(boleh kosong)</span>}
      </label>
      <Textarea id={id} rows={baris} value={nilai} maxLength={300} onChange={(e) => ubah(e.target.value)}
        aria-invalid={!!galat} aria-describedby={galat ? `${id}-g` : undefined} aria-required={wajib}
        className="mt-1.5 min-h-0 bg-bg" />
      <Galat id={`${id}-g`} teks={galat} />
    </div>
  );
}

/** Dua pilihan, awalnya "Belum dicek". Tanda tergambar saat dipilih (180 ms). */
export function DuaPilihan<T extends string>({ nama, label, kode, nilai, ubah, galat, opsi }: {
  nama: string; label: string; kode?: string; nilai: T | undefined; ubah: (v: T) => void; galat?: string; opsi: [T, string, T, string];
}) {
  const id = useId();
  const [baik, labelBaik, buruk, labelBuruk] = opsi;
  return (
    <div role="radiogroup" aria-labelledby={`${id}-l`} aria-describedby={galat ? `${id}-g` : undefined}
      className="grid items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[3fr_2fr]">
      <span id={`${id}-l`} className="font-medium">
        {kode && <span className="mr-2 font-mono text-ink-2">{kode}</span>}{label}
        {!nilai && <span className="ml-2 text-sm font-normal text-ink-3">Belum dicek</span>}
      </span>
      <div className="flex min-w-0 gap-2 sm:justify-end">
        {([baik, buruk] as T[]).map((v) => {
          const pilih = nilai === v;
          const ok = v === baik;
          return (
            <label key={v}
              className={`flex min-h-sentuh flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-brand sm:max-w-36 ${
                pilih ? (ok ? "border-brand bg-brand text-brand-ink" : "border-warn-fill bg-warn-soft text-warn") : `bg-panel text-ink ${galat ? "border-crit" : "border-line-2"}`}`}>
              <input type="radio" name={nama} className="sr-only" checked={pilih} onChange={() => ubah(v)} />
              <Tanda aktif={pilih} silang={!ok} />
              {ok ? labelBaik : labelBuruk}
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

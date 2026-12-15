"use client";
import { useActionState } from "react";
import { masuk } from "@/app/masuk/actions";
import { IkonKritis } from "@/components/ikon";

export function FormMasuk({ ke }: { ke: string }) {
  const [galat, aksi, menunggu] = useActionState(masuk, null);
  return (
    <form action={aksi} className="mt-6">
      <input type="hidden" name="ke" value={ke} />
      <label htmlFor="pin" className="block font-medium">PIN petugas</label>
      <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="off" required autoFocus maxLength={8}
        aria-invalid={!!galat} aria-describedby={galat ? "pin-galat" : undefined}
        className="mt-1.5 min-h-12 w-full rounded-md border border-line-2 bg-panel px-3 text-xl tracking-[0.3em] aria-invalid:border-crit" />
      <div id="pin-galat" role="alert" className="min-h-6">
        {galat && <p className="mt-2 flex items-start gap-2 text-sm font-medium text-crit"><IkonKritis className="mt-0.5 size-4 shrink-0" />{galat}</p>}
      </div>
      <button type="submit" disabled={menunggu} className="mt-3 min-h-12 w-full rounded-md bg-ink text-lg font-semibold text-bg disabled:opacity-60">
        {menunggu ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}

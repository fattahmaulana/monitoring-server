import { IKON_LEVEL, IKON_SLOT } from "@/components/ikon";
import { LABEL_LEVEL, type Level } from "@/lib/status";
import { LABEL_SLOT, type StatusSlot } from "@/lib/compliance";

export const WARNA_LEVEL: Record<Level, string> = { normal: "text-accent", waspada: "text-warn", kritis: "text-crit" };
export const WARNA_SLOT: Record<StatusSlot, string> = { selesai: "text-accent", belum: "text-ink-3", perlu: "text-warn", terlewat: "text-crit", libur: "text-ink-3" };

/** Status selalu: warna + ikon + teks. */
export function StatusLevel({ level, teks, className = "" }: { level: Level; teks?: string; className?: string }) {
  const Ikon = IKON_LEVEL[level];
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${WARNA_LEVEL[level]} ${className}`}>
      <Ikon className="size-[1.1em] shrink-0" />
      {teks ?? LABEL_LEVEL[level]}
    </span>
  );
}

export function StatusSesi({ status, className = "" }: { status: StatusSlot; className?: string }) {
  const Ikon = IKON_SLOT[status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${WARNA_SLOT[status]} ${className}`}>
      <Ikon className="size-[1.1em] shrink-0" />
      {LABEL_SLOT[status]}
    </span>
  );
}

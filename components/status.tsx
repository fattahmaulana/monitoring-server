import { IKON_LEVEL, IKON_SLOT } from "@/components/ikon";
import { Badge } from "@/components/ui/badge";
import { LABEL_LEVEL, type Level } from "@/lib/status";
import { LABEL_SLOT, type StatusSlot } from "@/lib/compliance";

export const WARNA_LEVEL: Record<Level, string> = { normal: "text-ok", waspada: "text-warn", kritis: "text-crit" };
export const WARNA_SLOT: Record<StatusSlot, string> = { selesai: "text-ok", belum: "text-ink-2", perlu: "text-warn", terlewat: "text-crit", libur: "text-ink-2" };
/** Latar lembut untuk chip status. */
export const LATAR_LEVEL: Record<Level, string> = { normal: "bg-ok-soft", waspada: "bg-warn-soft", kritis: "bg-crit-soft" };
const LATAR_SLOT: Record<StatusSlot, string> = { selesai: "bg-ok-soft", belum: "bg-line", perlu: "bg-warn-soft", terlewat: "bg-crit-soft", libur: "bg-line" };
/** Chip: label mono kecil huruf besar. */
const CHIP = "h-auto gap-1.5 rounded-full px-2.5 py-1 font-mono text-[0.75rem] uppercase tracking-[0.04em] transisi-status [&>svg]:size-[1.1em]!";

/** Status selalu: warna + ikon + teks. */
export function StatusLevel({ level, teks, pil, className = "" }: { level: Level; teks?: string; pil?: boolean; className?: string }) {
  const Ikon = IKON_LEVEL[level];
  if (pil) return <Badge className={`${CHIP} ${WARNA_LEVEL[level]} ${LATAR_LEVEL[level]} ${className}`}><Ikon aria-hidden />{teks ?? LABEL_LEVEL[level]}</Badge>;
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium transisi-status ${WARNA_LEVEL[level]} ${className}`}>
      <Ikon className="size-[1.1em] shrink-0" aria-hidden />
      {teks ?? LABEL_LEVEL[level]}
    </span>
  );
}

export function StatusSesi({ status, pil, className = "" }: { status: StatusSlot; pil?: boolean; className?: string }) {
  const Ikon = IKON_SLOT[status];
  if (pil) return <Badge className={`${CHIP} ${WARNA_SLOT[status]} ${LATAR_SLOT[status]} ${className}`}><Ikon aria-hidden />{LABEL_SLOT[status]}</Badge>;
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${WARNA_SLOT[status]} ${className}`}>
      <Ikon className="size-[1.1em] shrink-0" aria-hidden />
      {LABEL_SLOT[status]}
    </span>
  );
}

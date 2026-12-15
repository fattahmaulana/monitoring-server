import { CalendarOff, CircleCheck, CircleDashed, CircleMinus, Clock, OctagonX, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Level } from "@/lib/status";
import type { StatusSlot } from "@/lib/compliance";

// Semua ikon dari lucide-react. Status selalu: warna + ikon + teks.
export const IkonNormal = CircleCheck;
export const IkonWaspada = TriangleAlert;
export const IkonKritis = OctagonX;

export const IKON_LEVEL: Record<Level, LucideIcon> = { normal: CircleCheck, waspada: TriangleAlert, kritis: OctagonX };
export const IKON_SLOT: Record<StatusSlot, LucideIcon> = { selesai: CircleCheck, belum: Clock, perlu: CircleDashed, terlewat: CircleMinus, libur: CalendarOff };

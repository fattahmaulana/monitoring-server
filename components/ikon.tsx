import type { Level } from "@/lib/status";
import type { StatusSlot } from "@/lib/compliance";

type P = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", viewBox: "0 0 24 24", "aria-hidden": true } as const;

export const IkonNormal = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></svg>
);
export const IkonWaspada = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 3.5 2.5 20h19L12 3.5Z" /><path d="M12 10v4.5M12 17.2v.3" /></svg>
);
export const IkonKritis = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8.2 2.8h7.6l5.4 5.4v7.6l-5.4 5.4H8.2l-5.4-5.4V8.2Z" /><path d="m9 9 6 6M15 9l-6 6" /></svg>
);
export const IkonJam = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const IkonTunggu = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="9" strokeDasharray="3 3" /><path d="M12 8v4" /><path d="M12 15.5v.5" /></svg>
);
export const IkonTerlewat = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>
);

export const IkonLibur = ({ className }: P) => (
  <svg {...base} className={className}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);

export const IKON_LEVEL: Record<Level, (p: P) => React.ReactElement> = { normal: IkonNormal, waspada: IkonWaspada, kritis: IkonKritis };
export const IKON_SLOT: Record<StatusSlot, (p: P) => React.ReactElement> = { selesai: IkonNormal, belum: IkonJam, perlu: IkonTunggu, terlewat: IkonTerlewat, libur: IkonLibur };

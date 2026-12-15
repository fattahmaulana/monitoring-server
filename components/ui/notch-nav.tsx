"use client";
// Adaptive notch navigation bar. Ditulis sendiri (API_KEY_21ST tidak tersedia), mengikuti API komponen
// "Adaptive Notch Navigation Bar" karya @arunachalam di 21st.dev (MIT): items, activeId, onActiveChange,
// position, showLogo, showRightContent, rightContent. Animasi memakai motion (bukan framer-motion).
import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Menu, type LucideIcon } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

export type NotchItem = { id: string; label: string; icon: LucideIcon; badge?: string };

/** Notch selalu hitam (seperti Dynamic Island), di tema gelap maupun terang. */
const NOTCH = "#060607";

/** Teks muncul huruf demi huruf (kabur lalu jelas), seperti animasi sambutan "hello". */
function Huruf({ teks }: { teks: string }) {
  return (
    <span className="relative inline-flex" aria-label={teks}>
      {[...teks].map((c, i) => (
        <motion.span key={i} aria-hidden className="inline-block" initial={{ opacity: 0, y: 7, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ delay: 0.2 + i * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>{c}</motion.span>
      ))}
    </span>
  );
}

export function NotchNav({ items, activeId, onActiveChange, position = "top", showLogo = true, logo, showRightContent = true, rightContent,
  center, ring = null, mobileMenu }: {
  items: NotchItem[]; activeId: string | null; onActiveChange: (id: string) => void; position?: "top";
  showLogo?: boolean; logo?: ReactNode; showRightContent?: boolean; rightContent?: ReactNode;
  /** Isi tengah notch (misalnya mata). */
  center?: ReactNode;
  /** Cincin tipis di notch: oranye (waspada) atau merah (kritis). */
  ring?: "waspada" | "kritis" | null;
  /** Isi teratas drawer di HP. */
  mobileMenu?: ReactNode;
}) {
  const kurangi = useReducedMotion();
  const [menu, setMenu] = useState(false);
  const tengah = Math.ceil(items.length / 2);
  const pegas = kurangi ? { duration: 0.15 } : { type: "spring" as const, stiffness: 520, damping: 38 };
    // Bayangan lembut + garis cahaya tipis di tepi bawah (kesan kaca gelap).
  const warnaRing = `0 12px 28px -10px rgba(0,0,0,0.55), inset 0 -1px 0 rgba(255,255,255,0.08)`;
  // Cincin status mengikuti bentuk notch (termasuk lengkung atas) lewat drop-shadow.
  const sinar = ring === "kritis" ? "drop-shadow(0 0 5px var(--crit-fill))" : ring === "waspada" ? "drop-shadow(0 0 5px var(--warn-fill))" : "none";

  // Awalnya hanya mata. Notch melebar saat slide berpindah (4 detik) atau saat disentuh/difokus, lalu mengecil lagi.
  const [tahan, setTahan] = useState(false);
  const [kilas, setKilas] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- melebar setiap slide aktif berganti
    setKilas(true);
    const t = setTimeout(() => setKilas(false), 4000);
    return () => clearTimeout(t);
  }, [activeId]);
  const terbuka = tahan || kilas;
  const ruang = kurangi ? { duration: 0 } : { type: "spring" as const, stiffness: 190, damping: 25 };

  const tombol = (it: NotchItem) => {
    const aktif = it.id === activeId;
    const Ikon = it.icon;
    return (
      <motion.span key={it.id} className="flex overflow-hidden" initial={false} animate={{ width: terbuka ? "auto" : 0, opacity: terbuka ? 1 : 0 }} transition={ruang}>
        <button type="button" onClick={() => onActiveChange(it.id)} aria-current={aktif ? "page" : undefined} tabIndex={terbuka ? 0 : -1}
          className={`relative mx-1 flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.75rem] font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-notch-aktif ${aktif ? "text-notch-aktif-ink" : "text-[#F5F5F6]/70 hover:text-[#F5F5F6]"}`}>
          {aktif && (kurangi
            ? <motion.span className="absolute inset-0 rounded-full bg-notch-aktif" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={pegas} />
            : <motion.span layoutId="notch-aktif" className="absolute inset-0 rounded-full bg-notch-aktif shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]" transition={ruang} />)}
          <Ikon className="relative size-4" aria-hidden />
          {aktif && terbuka && !kurangi ? <Huruf teks={it.label} /> : <span className="relative">{it.label}</span>}
          {it.badge && (
            <span className={`relative rounded-full px-1.5 py-px font-mono text-[0.5rem] uppercase tracking-[0.08em] ${aktif ? "bg-black/10" : "bg-white/10 text-[#F5F5F6]/80"}`}>{it.badge}</span>
          )}
        </button>
      </motion.span>
    );
  };

  // Lengkung melebar di kiri dan kanan tepi atas (seperti notch/Dynamic Island): notch menyatu dengan tepi layar.
  const lengkung = (sisi: "kiri" | "kanan") => (
    <span aria-hidden className={`pointer-events-none absolute top-0 size-5 ${sisi === "kiri" ? "right-full" : "left-full"}`}
      style={{ background: `radial-gradient(ellipse 100% 100% at ${sisi === "kiri" ? "0" : "100%"} 100%, transparent 96%, #0d0d10 100%)` }} />
  );
  const notch = (kecil: boolean) => (
    <div className="relative" style={{ filter: sinar }}>
      {lengkung("kiri")}{lengkung("kanan")}
      <motion.nav aria-label="Slide" key={ring ?? "normal"} data-ring={ring ?? "normal"}
        onPointerEnter={() => setTahan(true)} onPointerLeave={() => setTahan(false)} onFocus={() => setTahan(true)} onBlur={() => setTahan(false)}
        className={`flex items-center rounded-b-[1.75rem] ${kecil ? "h-10 px-4" : "h-[3.25rem] px-3"}`}
        style={{ background: `linear-gradient(180deg, #0d0d10, ${NOTCH})`, boxShadow: warnaRing }}
        // Satu denyut saat status berubah menjadi kritis, lalu diam.
        initial={ring === "kritis" && !kurangi ? { scale: 1.06 } : false} animate={{ scale: 1 }} transition={{ duration: 0.5, ease: "easeOut" }}>
        {!kecil && items.slice(0, tengah).map(tombol)}
        {center && <span className={`flex items-center ${kecil ? "" : "h-9 rounded-full bg-white/[0.06] px-3.5 ring-1 ring-inset ring-white/[0.08]"}`}>{center}</span>}
        {!kecil && items.slice(tengah).map(tombol)}
      </motion.nav>
    </div>
  );

  const pulau = "flex h-12 items-center gap-2 rounded-full border px-4";
  return (
    <header data-position={position} className="relative z-30 flex h-14 shrink-0 items-start justify-between gap-3 px-4">
      <div className="flex h-full translate-y-2 items-center">{showLogo && <div className="flex h-12 items-center">{logo}</div>}</div>

      <div className="absolute top-0 left-1/2 -translate-x-1/2 max-md:hidden">{notch(false)}</div>
      <div className="absolute top-0 left-1/2 -translate-x-1/2 md:hidden">{notch(true)}</div>

      <div className="flex h-full translate-y-2 items-center">
        {showRightContent && <div className={`${pulau} border-line bg-panel-2 max-md:hidden`}>{rightContent}</div>}
        <button type="button" onClick={() => setMenu(true)} aria-label="Buka menu" aria-expanded={menu}
          className="flex size-11 items-center justify-center rounded-full border border-line bg-panel-2 text-ink md:hidden">
          <Menu className="size-5" aria-hidden />
        </button>
      </div>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="right" className="w-[min(20rem,85vw)] gap-0 bg-panel p-5">
          <SheetTitle className="text-base font-semibold">Menu</SheetTitle>
          <SheetDescription className="sr-only">Isi pemeriksaan, pilih tampilan, dan pengaturan.</SheetDescription>
          <div className="mt-4 grid gap-2" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) setMenu(false); }}>
            {mobileMenu}
            {items.map((it) => (
              <button key={it.id} type="button" onClick={() => onActiveChange(it.id)} aria-current={it.id === activeId ? "page" : undefined}
                className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-4 text-left aria-[current=page]:border-brand-line aria-[current=page]:bg-brand-soft">
                <it.icon className="size-5 text-brand" aria-hidden />{it.label}
                {it.badge && <span className="ml-auto font-mono text-[0.625rem] uppercase text-ink-2">{it.badge}</span>}
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

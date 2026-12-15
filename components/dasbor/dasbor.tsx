"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, type Variants } from "motion/react";
import { BatasGalat, PANEL, type IdPanel } from "@/components/dasbor/panel";
import { EfekRak, type RakGL } from "@/components/dasbor/rak";
import { Digit } from "@/components/dasbor/digit";
import { Jam } from "@/components/jam";
import { IKON_LEVEL, IkonWaspada } from "@/components/ikon";
import { WARNA_LEVEL } from "@/components/status";
import { SLIDESHOW } from "@/config/slideshow";
import type { Ringkasan } from "@/lib/ringkasan";
import { LABEL_LEVEL } from "@/lib/status";
import { fmt1, fmtJam, fmtWaktu, menitJakarta } from "@/lib/time";

type Slide = { kolom: IdPanel[][]; lebar: string };
/** Kandidat tata letak, dari paling padat ke paling longgar. Dipilih yang pertama muat tanpa memotong isi. */
const TATA: Slide[][] = [
  [{ kolom: [["kondisi", "perangkat"], ["kartu"], ["grafik", "tahun"]], lebar: "1fr 1.2fr 1.3fr" }],
  [{ kolom: [["kondisi"], ["kartu"], ["perangkat"]], lebar: "1fr 1.4fr 1fr" }, { kolom: [["grafik"], ["tahun"]], lebar: "1fr 1fr" }],
  [{ kolom: [["kondisi"], ["kartu"]], lebar: "1fr 1.5fr" }, { kolom: [["perangkat"], ["grafik"]], lebar: "1fr 1.6fr" }, { kolom: [["tahun"]], lebar: "1fr" }],
  (["kondisi", "kartu", "perangkat", "grafik", "tahun"] as IdPanel[]).map((p) => ({ kolom: [[p]], lebar: "1fr" })),
];
const URUT: IdPanel[] = ["kondisi", "kartu", "perangkat", "grafik", "tahun"];
const EASE = [0.22, 1, 0.36, 1] as const;
const LOKAL = "rsdi-ringkasan";
const GESER: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2]];

/** Pertahankan referensi bagian yang tidak berubah supaya hanya angka yang berubah yang bergerak. */
function stabil(lama: Ringkasan, baru: Ringkasan): Ringkasan {
  const out = { ...baru } as Record<string, unknown>;
  for (const k of Object.keys(baru) as (keyof Ringkasan)[])
    if (JSON.stringify(lama[k]) === JSON.stringify(baru[k])) out[k] = lama[k];
  return out as Ringkasan;
}

/** Milidetik sampai jam WIB berikutnya (misal 0 = tengah malam). */
const sampaiJam = (jam: number, menit = 0) => {
  const now = new Date();
  const kini = menitJakarta(now) * 60_000 + now.getSeconds() * 1000;
  const target = (jam * 60 + menit) * 60_000;
  return ((target - kini + 86400_000) % 86400_000) || 86400_000;
};

export function Dasbor({ awal }: { awal: Ringkasan }) {
  const [d, setD] = useState(awal);
  const [putus, setPutus] = useState(false);
  const [lebar, setLebar] = useState<boolean | null>(null);
  const [tata, setTata] = useState<number | null>(null);
  const [coba, setCoba] = useState<number | null>(0);
  const [i, setI] = useState(0);
  const [jeda, setJeda] = useState(false);
  const [kontrol, setKontrol] = useState(false);
  const [malam, setMalam] = useState(false);
  const [geser, setGeser] = useState(0);
  const [gl, setGl] = useState<RakGL | null>(null);
  const kurangi = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const ukurRef = useRef<HTMLDivElement>(null);
  const muatUlang = useRef(false);
  const jumlahSlide = useRef(1);

  // ---------- Tata letak ----------
  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const set = () => setLebar(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  // Ukur ulang saat ukuran layar berubah. Lapisan lama tetap tampil sampai yang baru terpilih: tanpa kedipan.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !lebar) return;
    let t: ReturnType<typeof setTimeout>;
    let ukuranLama = "";
    const ro = new ResizeObserver(([e]) => {
      const u = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
      if (u === ukuranLama) return;
      ukuranLama = u;
      clearTimeout(t);
      t = setTimeout(() => setCoba(0), 150);
    });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [lebar]);

  useLayoutEffect(() => {
    if (coba === null || !lebar || !ukurRef.current) return;
    const panel = [...ukurRef.current.querySelectorAll<HTMLElement>("[data-panel]")];
    const muat = panel.length > 0 && panel.every((el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1);
    if (muat || coba === TATA.length - 1) {
      setTata((lama) => { if (lama !== coba) setI(0); return coba; });
      setCoba(null);
    } else setCoba(coba + 1);
  }, [coba, lebar, d]);

  // Slide yang memuat masalah tampil lebih dulu dan lebih lama.
  const panelMasalah = useMemo(() => new Set<IdPanel>([...d.masalah.map((m) => m.panel), ...(d.dataLama ? ["kondisi" as const] : [])]), [d.masalah, d.dataLama]);
  const slides = useMemo(() => {
    const s = (tata === null ? [] : TATA[tata]).map((sl) => {
      const isi = sl.kolom.flat();
      const masalah = isi.some((p) => panelMasalah.has(p));
      const dasar = isi.includes("grafik") ? SLIDESHOW.durasiGrafik : SLIDESHOW.durasi;
      return { ...sl, isi, masalah, durasi: masalah ? dasar * SLIDESHOW.faktorMasalah : dasar };
    });
    return [...s.filter((x) => x.masalah), ...s.filter((x) => !x.masalah)];
  }, [tata, panelMasalah]);
  useEffect(() => { jumlahSlide.current = lebar ? slides.length : 1; }, [slides.length, lebar]);
  const idx = slides.length ? i % slides.length : 0;
  const slide = slides[idx];

  const pindah = useCallback((n: number) => {
    if (muatUlang.current) return location.reload(); // versi baru atau jadwal 03.00: muat ulang di antara slide
    setI((x) => (x + n + slides.length) % Math.max(1, slides.length));
  }, [slides.length]);

  const layarPenuh = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else rootRef.current?.requestFullscreen().catch(() => {});
  }, []);

  // ---------- Kontrol ----------
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const gerak = () => { setKontrol(true); clearTimeout(t); t = setTimeout(() => setKontrol(false), SLIDESHOW.kontrolHilang); };
    const tombol = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("button") && (e.key === " " || e.key === "Enter")) return;
      if (e.key === " ") { e.preventDefault(); setJeda((x) => !x); gerak(); }
      else if (e.key === "ArrowRight") { pindah(1); gerak(); }
      else if (e.key === "ArrowLeft") { pindah(-1); gerak(); }
      else if (e.key === "f" || e.key === "F") layarPenuh();
    };
    window.addEventListener("mousemove", gerak);
    window.addEventListener("keydown", tombol);
    return () => { window.removeEventListener("mousemove", gerak); window.removeEventListener("keydown", tombol); clearTimeout(t); };
  }, [pindah, layarPenuh]);

  // Jeda berakhir sendiri setelah 2 menit supaya layar tidak tertahan selamanya.
  useEffect(() => {
    if (!jeda) return;
    const t = setTimeout(() => setJeda(false), SLIDESHOW.jedaMaksimal);
    return () => clearTimeout(t);
  }, [jeda]);

  // ---------- Data 24 jam ----------
  useEffect(() => {
    let hidup = true;
    let t: ReturnType<typeof setTimeout>;
    let gagal = 0;
    try {
      const s = localStorage.getItem(LOKAL);
      const lokal = s ? (JSON.parse(s) as Ringkasan) : null;
      // Halaman dimuat ulang saat offline: pakai ringkasan terakhir di perangkat jika lebih baru.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage hanya bisa dibaca setelah mount
      if (lokal && lokal.dibuat > awal.dibuat) { setD((x) => stabil(x, lokal)); setCoba(0); }
    } catch { /* abaikan data lokal rusak */ }

    const ambil = async () => {
      clearTimeout(t);
      try {
        const r = await fetch(`/api/ringkasan${location.search}`, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const baru = (await r.json()) as Ringkasan;
        if (!hidup) return;
        setD((x) => stabil(x, baru));
        setCoba(0); // data baru bisa mengubah tinggi panel: ukur lagi
        setPutus(false);
        gagal = 0;
        try { localStorage.setItem(LOKAL, JSON.stringify(baru)); } catch { /* penuh: abaikan */ }
        if (baru.versi && baru.versi !== process.env.NEXT_PUBLIC_VERSI) {
          muatUlang.current = true;
          if (jumlahSlide.current <= 1) location.reload();
        }
      } catch {
        if (!hidup) return;
        gagal++;
        setPutus(true);
      }
      // Coba lagi bertahap saat gagal: 10 dtk, 20, 40, ... maksimal 5 menit.
      if (hidup) t = setTimeout(ambil, gagal ? Math.min(300_000, 10_000 * 2 ** (gagal - 1)) : SLIDESHOW.ambilData);
    };
    t = setTimeout(ambil, SLIDESHOW.ambilData);

    // Ganti hari pukul 00.00 WIB (status libur ikut berganti).
    let tHari: ReturnType<typeof setTimeout>;
    const jadwalHari = () => { tHari = setTimeout(() => { ambil(); jadwalHari(); }, sampaiJam(0) + 5_000); };
    jadwalHari();
    // Muat ulang pukul 03.00 WIB, hanya jika server bisa dijangkau.
    let tPagi: ReturnType<typeof setTimeout>;
    const jadwalPagi = () => {
      tPagi = setTimeout(async () => {
        try {
          if ((await fetch("/api/ringkasan", { method: "HEAD", cache: "no-store" })).ok) {
            muatUlang.current = true;
            if (jumlahSlide.current <= 1) location.reload();
          }
        } catch { /* server tidak terjangkau: tetap tampilkan data terakhir */ }
        jadwalPagi();
      }, sampaiJam(3));
    };
    jadwalPagi();

    const online = () => ambil();
    const offline = () => setPutus(true);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      hidup = false;
      clearTimeout(t); clearTimeout(tHari); clearTimeout(tPagi);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [awal.dibuat]);

  // Wake Lock, tema malam, geser anti burn-in, service worker untuk muat ulang saat offline.
  useEffect(() => {
    let kunci: WakeLockSentinel | null = null;
    const minta = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try { kunci = await navigator.wakeLock.request("screen"); } catch { /* ditolak browser */ }
    };
    minta();
    document.addEventListener("visibilitychange", minta);
    const cekMalam = () => { const m = menitJakarta(new Date()); setMalam(m >= 21 * 60 || m < 5 * 60); };
    cekMalam();
    const tMalam = setInterval(cekMalam, 60_000);
    const tGeser = setInterval(() => setGeser((g) => (g + 1) % GESER.length), 10 * 60_000);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      document.removeEventListener("visibilitychange", minta);
      kunci?.release().catch(() => {});
      clearInterval(tMalam); clearInterval(tGeser);
    };
  }, []);

  // Efek WebGL (rak 3D): dimuat paling akhir, setelah data pertama tampil. Satu canvas untuk seluruh umur halaman.
  // Tidak dimuat di HP, saat gerak dikurangi, atau dengan ?efek=off. FPS rendah atau konteks hilang -> versi statis.
  useEffect(() => {
    if (!lebar || kurangi || new URLSearchParams(location.search).get("efek") === "off") return;
    let g: (RakGL & { dispose: () => void }) | null = null;
    let batal = false;
    const t = setTimeout(async () => {
      const { buatRakGL } = await import("@/components/dasbor/rak-gl");
      if (batal) return;
      g = buatRakGL(() => { g?.dispose(); g = null; setGl(null); });
      setGl(g);
    }, 1000);
    return () => { batal = true; clearTimeout(t); g?.dispose(); setGl(null); };
  }, [lebar, kurangi]);

  // ---------- Tampilan ----------
  const varianWadah: Variants = {
    masuk: {}, tampil: { transition: { staggerChildren: 0.06 } }, keluar: { transition: { staggerChildren: 0.06 } },
  };
  const varianPanel: Variants = kurangi
    ? { masuk: { opacity: 0 }, tampil: { opacity: 1, transition: { duration: 0.15 } }, keluar: { opacity: 0, transition: { duration: 0.15 } } }
    : {
        masuk: { opacity: 0, x: 32, clipPath: "inset(0 100% 0 0)" },
        tampil: { opacity: 1, x: 0, clipPath: "inset(0 0% 0 0)", transition: { duration: 0.5, ease: EASE } },
        keluar: { opacity: 0, x: -32, clipPath: "inset(0 0 0 100%)", transition: { duration: 0.28, ease: EASE } },
      };
  const kondisiTampil = !lebar || !!slide?.isi.includes("kondisi");
  const Ikon = IKON_LEVEL[d.level];
  const bisaSlide = !!lebar && slides.length > 1;

  return (
    <div ref={rootRef} className={`dasbor ${malam ? "tema-malam" : ""} flex min-h-dvh flex-col bg-bg text-ink lg:h-dvh lg:overflow-hidden`}
      style={{ transform: `translate(${GESER[geser][0]}px, ${GESER[geser][1]}px)` }}>
      <EfekRak.Provider value={gl}>
      <LayoutGroup>
        {/* Bilah tetap di semua slide */}
        <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-5 py-2.5">
          <div className="leading-tight">
            <p className="font-semibold">RSDI Kendal</p>
            <p className="text-[0.833rem] text-ink-2">Ruang server</p>
          </div>
          <div className="flex min-w-[6.5rem] items-baseline gap-1 text-[1.6rem] font-medium">
            {d.suhu && !kondisiTampil && (
              <><span className="sr-only">Suhu terakhir</span><motion.span layoutId="suhu-utama" className="inline-block"><Digit teks={fmt1(d.suhu.nilai)} /></motion.span><span className="text-[1rem] text-ink-2">°C</span></>
            )}
          </div>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.p key={d.level} className={`flex items-center gap-1.5 font-semibold ${WARNA_LEVEL[d.level]}`}
              initial={{ clipPath: "inset(0 100% 0 0)" }} animate={{ clipPath: "inset(0 0% 0 0)" }} exit={{ opacity: 0 }}
              transition={{ duration: kurangi ? 0.15 : 0.7, ease: EASE }}>
              <Ikon className={`size-[1.1em] ${d.level === "kritis" ? "denyut" : ""}`} />Status {LABEL_LEVEL[d.level].toLowerCase()}
            </motion.p>
          </AnimatePresence>
          <p className="text-[0.833rem] text-ink-2">
            {d.waktuDataTerakhir ? <>Data terakhir {fmtWaktu(d.waktuDataTerakhir)}</> : "Belum ada data"}
            {putus && <span className="ml-2 font-medium text-warn">· Koneksi terputus, data per {fmtJam(d.dibuat)} WIB. Mencoba lagi…</span>}
          </p>
          <div className="ml-auto flex items-center gap-5">
            {d.dataContoh && <span className="rounded-sm border border-warn-fill px-2 py-0.5 text-[0.833rem] font-medium text-warn">Data contoh</span>}
            {d.libur && <span className="text-[0.833rem] font-medium text-ink-2">Libur: {d.libur}</span>}
            <Link href="/cek" className="text-[0.833rem] font-medium text-ink-2 underline-offset-4 hover:underline lg:hidden">Isi cek</Link>
            <Jam tanggal={false} className="text-[1.5rem]" />
          </div>
        </header>

        {/* Banner masalah tetap terlihat di semua slide */}
        {(d.level !== "normal" || d.dataLama) && (
          <div role="alert" className={`flex items-start gap-3 px-5 py-2 font-medium ${
            d.level === "kritis" ? "bg-crit-fill text-white" : "bg-warn-soft text-warn"}`}>
            {d.level === "kritis" ? <Ikon className="denyut mt-[0.15em] size-[1.2em] shrink-0" /> : <IkonWaspada className="mt-[0.15em] size-[1.2em] shrink-0" />}
            <p>
              {d.level !== "normal" ? d.kalimat : d.dataLama}
              {d.masalah.length > 1 && <span className="font-normal"> · {d.masalah.slice(1, 4).map((m) => m.judul).join(" · ")}{d.masalah.length > 4 ? ` · dan ${d.masalah.length - 4} lainnya` : ""}</span>}
              {d.level !== "normal" && d.dataLama && <span className="font-normal"> · {d.dataLama}</span>}
            </p>
          </div>
        )}

        {bisaSlide && (
          <div className="h-[3px] bg-line" aria-hidden>
            <div key={`${idx}-${slides.length}-${slide?.durasi}`} className="h-full origin-left bg-accent"
              style={{ animation: `progres ${slide?.durasi}ms linear forwards`, animationPlayState: jeda ? "paused" : "running" }}
              onAnimationEnd={() => pindah(1)} />
          </div>
        )}

        {lebar === false && (
          <main className="divide-y divide-line">
            {URUT.map((p, i) => { const C = PANEL[p]; const isi = <BatasGalat key={p} nama={p}><C d={d} /></BatasGalat>; return i === 0 ? isi : <Tunda key={p}>{isi}</Tunda>; })}
          </main>
        )}

        {lebar !== false && (
          <main ref={stageRef} className={`relative min-h-0 flex-1 ${tata === null ? "invisible" : ""}`}
            aria-roledescription={bisaSlide ? "slideshow" : undefined} aria-label={bisaSlide ? `Slide ${idx + 1} dari ${slides.length}` : undefined}>
            {coba !== null && lebar && (
              <div ref={ukurRef} aria-hidden className="pointer-events-none invisible absolute inset-0">
                {TATA[coba].map((sl, si) => <IsiSlide key={si} slide={sl} d={d} ukur />)}
              </div>
            )}
            {slide && (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${tata}-${idx}`} className="absolute inset-0" initial="masuk" animate="tampil" exit="keluar" variants={varianWadah}>
                  <IsiSlide slide={slide} d={d} varian={varianPanel} />
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        )}
      </LayoutGroup>
      </EfekRak.Provider>

      {lebar && (
        <div className={`fixed bottom-4 right-4 flex gap-1 rounded-md border border-line-2 bg-panel p-1 transition-opacity duration-300 ${kontrol ? "opacity-100" : "pointer-events-none opacity-0"}`}
          aria-label="Kontrol slide" role="toolbar" onFocus={() => setKontrol(true)}>
          {bisaSlide && <>
            <Tombol label="Sebelumnya (panah kiri)" onClick={() => pindah(-1)}><path d="M15 6l-6 6 6 6" /></Tombol>
            <Tombol label={jeda ? "Lanjut (spasi)" : "Jeda (spasi)"} onClick={() => setJeda((x) => !x)}>{jeda ? <path d="M8 5v14l11-7z" /> : <path d="M9 5v14M15 5v14" />}</Tombol>
            <Tombol label="Berikutnya (panah kanan)" onClick={() => pindah(1)}><path d="M9 6l6 6-6 6" /></Tombol>
          </>}
          <Tombol label="Layar penuh (F)" onClick={layarPenuh}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Tombol>
        </div>
      )}
    </div>
  );
}

/** HP: panel di bawah layar baru dirender saat hampir terlihat, supaya halaman cepat siap dipakai. */
function Tunda({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tampil, setTampil] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setTampil(true); io.disconnect(); } }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={tampil ? undefined : "min-h-[60vh]"}>{tampil && children}</div>;
}

function IsiSlide({ slide, d, ukur = false, varian }: { slide: Slide; d: Ringkasan; ukur?: boolean; varian?: Variants }) {
  return (
    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: slide.lebar }}>
      {slide.kolom.map((kol, ci) => (
        <div key={ci} className="flex min-h-0 min-w-0 flex-col border-l border-line first:border-l-0">
          {kol.map((p) => {
            const C = PANEL[p];
            return (
              <motion.div key={p} variants={varian} className="flex min-h-0 min-w-0 flex-[1_1_auto] flex-col overflow-hidden border-t border-line first:border-t-0">
                <BatasGalat nama={p}><C d={d} ukur={ukur} layoutSuhu={!ukur} /></BatasGalat>
              </motion.div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Tombol({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid size-11 place-items-center rounded-md text-ink-2 hover:bg-line hover:text-ink">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
    </button>
  );
}

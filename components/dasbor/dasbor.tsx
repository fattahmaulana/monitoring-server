"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";
import { ChevronUp, ClipboardCheck, Gauge, History, Moon, Sun, TriangleAlert, WifiOff } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StatusLevel } from "@/components/status";
import { LogPemeriksaan } from "@/components/dasbor/log";
import { NotchNav } from "@/components/ui/notch-nav";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Jam } from "@/components/jam";
import { PanelIsi } from "@/components/dasbor/panel-isi";
import { Mata, type Ekspresi } from "@/components/dasbor/mata";
import { Heatmap, KartuCincin, KartuGrafik, KartuKeamanan, KartuKejadian, KartuKelembapan, KartuKelompok, KartuSuhu, KartuTahun, KartuTanpa, KartuUps, KartuRingkasan30, KepalaGrafik, Kotak, levelUps, tenang, type IdKartu, type Rentang, type Tingkat } from "@/components/dasbor/kartu";
import type { Ringkasan } from "@/lib/ringkasan";
import { levelItem, levelKelembapan, levelSuhu, terburuk, type Level } from "@/lib/status";
import { KODE_ITEM } from "@/config/kartu";
import { fmtTanggalPendek, menitJakarta } from "@/lib/time";

// ---------- Slide ----------
type Tempat = { id: IdKartu; area: string };
type Slide = { nama: string; isi: Tempat[] };
/** Grid 12 kolom × 6 baris pada 1920×1080 (gridArea: baris-mulai / kolom-mulai / baris-akhir / kolom-akhir). */
// Urutan isi = urutan prioritas di tablet (2 kolom) dan HP (1 kolom).
const SLIDE: Slide[] = [
  { nama: "Sekarang", isi: [
    // Tingkat 1: paling dominan.
    { id: "cincin", area: "1 / 1 / 3 / 6" },
    { id: "suhu", area: "1 / 6 / 3 / 8" },
    { id: "kelembapan", area: "1 / 8 / 3 / 10" },
    { id: "ups", area: "1 / 10 / 3 / 13" },
    // Tingkat 2.
    { id: "grafik", area: "3 / 1 / 5 / 9" },
    { id: "kejadian", area: "3 / 9 / 5 / 13" },
    // Tingkat 3: kecil dan diredam.
    { id: "kelompok", area: "5 / 1 / 7 / 4" },
    { id: "heatmap", area: "5 / 4 / 7 / 7" },
    { id: "ringkasan", area: "5 / 7 / 7 / 10" },
    { id: "tanpa", area: "5 / 10 / 7 / 13" },
  ] },
  { nama: "Riwayat 1 tahun", isi: [
    { id: "tahun", area: "1 / 1 / 3 / 9" },
    { id: "keamanan", area: "1 / 9 / 3 / 13" },
    { id: "log", area: "3 / 1 / 7 / 9" },
    { id: "kepatuhan", area: "3 / 9 / 7 / 13" },
  ] },
];
const JUDUL: Record<IdKartu, string> = {
  suhu: "Suhu ruang", kelembapan: "Kelembapan", ups: "UPS", tanpa: "Hari tanpa kejadian",
  grafik: "Suhu dan kelembapan", ringkasan: "Ringkasan 30 hari", cincin: "Pemeriksaan hari ini",
  kelompok: "Kartu Kontrol per kelompok", heatmap: "Kepatuhan 8 minggu", kejadian: "Kejadian terbaru",
  tahun: "Riwayat 12 bulan", keamanan: "Keamanan mingguan", kepatuhan: "Kepatuhan 26 minggu", log: "Log pemeriksaan",
};
const TINGKAT: Partial<Record<IdKartu, Tingkat>> = {
  cincin: 1, suhu: 1, kelembapan: 1, ups: 1,
  kelompok: 3, heatmap: 3, ringkasan: 3, tanpa: 3, keamanan: 3, kepatuhan: 3,
};
const ANGKA: IdKartu[] = ["suhu", "kelembapan", "ups"];
const DURASI = 15_000;
const JEDA_INTERAKSI = 30_000;
const AMBIL = 60_000;
const LOKAL = "rsdi-ringkasan";
const GESER: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2]];

/** Pertahankan referensi bagian yang tidak berubah: kartu canvas tidak digambar ulang tanpa perlu. */
function stabil(lama: Ringkasan, baru: Ringkasan): Ringkasan {
  const out = { ...baru } as Record<string, unknown>;
  for (const k of Object.keys(baru) as (keyof Ringkasan)[])
    if (JSON.stringify(lama[k]) === JSON.stringify(baru[k])) out[k] = lama[k];
  return out as Ringkasan;
}
/** Milidetik sampai jam WIB berikutnya. */
const sampaiJam = (jam: number) => {
  const now = new Date();
  const kini = menitJakarta(now) * 60_000 + now.getSeconds() * 1000;
  return ((jam * 3_600_000 - kini + 86_400_000) % 86_400_000) || 86_400_000;
};

export function Dasbor({ awal }: { awal: Ringkasan }) {
  const [d, setD] = useState(awal);
  const [putus, setPutus] = useState(false);
  const [lebar, setLebar] = useState<boolean | null>(null); // ≥1280 px: grid slide TV/laptop
  const [sedang, setSedang] = useState(true); // ≥768 px: popup berupa dialog, bukan laci
  const [segarLog, setSegarLog] = useState(0);
  const [idx, setIdx] = useState(0);
  const [jedaUser, setJedaUser] = useState(false);
  const [panel, setPanel] = useState(false);
  const [senang, setSenang] = useState(false);
  const [pindah, setPindah] = useState<IdKartu[]>([]);
  const [geser, setGeser] = useState(0);
  const [rentang, setRentang] = useState<Rentang>("30H");
  const kurangi = useReducedMotion();
  const { resolvedTheme, setTheme } = useTheme();
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const ambilRef = useRef<() => void>(() => {});
  const muatUlang = useRef(false);

  // ---------- Layar ----------
  useEffect(() => {
    const mq = matchMedia("(min-width: 1280px)"), mqs = matchMedia("(min-width: 768px)");
    const set = () => { setLebar(mq.matches); setSedang(mqs.matches); setPindah([]); };
    set();
    mq.addEventListener("change", set); mqs.addEventListener("change", set);
    const ro = () => setPindah([]);
    window.addEventListener("resize", ro);
    return () => { mq.removeEventListener("change", set); mqs.removeEventListener("change", set); window.removeEventListener("resize", ro); };
  }, []);

  // Slide 3 hanya ada jika ada kartu yang tidak muat di tempatnya.
  const slides = useMemo<Slide[]>(() => {
    const s = SLIDE.map((x) => ({ ...x, isi: x.isi.filter((t) => !pindah.includes(t.id)) }));
    if (pindah.length) s.push({ nama: "Lanjutan", isi: pindah.map((id) => ({ id, area: "auto" })) });
    return s;
  }, [pindah]);
  const n = slides.length;
  const i = idx % n;
  const terkunci = d.level !== "normal"; // waspada atau kritis: tetap di slide 1 sampai pulih
  const jeda = panel || jedaUser;
  // Interaksi pointer atau tombol: jeda 30 detik sejak interaksi terakhir.
  const tJeda = useRef<ReturnType<typeof setTimeout>>(undefined);
  const jedakan = useCallback(() => {
    setJedaUser(true);
    clearTimeout(tJeda.current);
    tJeda.current = setTimeout(() => setJedaUser(false), JEDA_INTERAKSI);
  }, []);

  // Ukur: kartu yang isinya melebihi tempatnya dipindah ke slide berikutnya. Tidak pernah membuat scroll.
  useLayoutEffect(() => {
    if (!lebar || !mainRef.current) return;
    const t = setTimeout(() => {
      const lebih = [...mainRef.current!.querySelectorAll<HTMLElement>("[data-kartu]")]
        .filter((el) => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.dataset.kartu as IdKartu)
        .filter((id) => id !== "log") // log punya scroll sendiri
        .filter((id) => !pindah.includes(id) && slides[i]?.nama !== "Lanjutan");
      if (lebih.length) setPindah((p) => [...p, ...lebih]);
    }, 800);
    return () => clearTimeout(t);
  }, [lebar, i, d, pindah, slides]);

  // ---------- Pergantian slide ----------
  const ke = useCallback((x: number) => {
    if (muatUlang.current) return location.reload(); // versi baru atau jadwal 03.00: muat ulang di antara slide
    setIdx(((x % n) + n) % n);
  }, [n]);

  useEffect(() => {
    if (!lebar || jeda) return;
    if (terkunci) { if (i !== 0) ke(0); return; }
    const t = setTimeout(() => ke(i + 1), DURASI);
    return () => clearTimeout(t);
  }, [lebar, jeda, terkunci, i, ke]);

  useEffect(() => {
    const tombol = (e: KeyboardEvent) => {
      if (panel || (e.target instanceof HTMLElement && e.target.closest("input, textarea, [role=dialog]"))) return;
      if (e.key === "ArrowRight") { ke(i + 1); jedakan(); }
      else if (e.key === "ArrowLeft") { ke(i - 1); jedakan(); }
      else if (e.key === "f" || e.key === "F") { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else rootRef.current?.requestFullscreen().catch(() => {}); }
    };
    window.addEventListener("pointerdown", jedakan);
    window.addEventListener("pointermove", jedakan);
    window.addEventListener("keydown", tombol);
    return () => { window.removeEventListener("pointerdown", jedakan); window.removeEventListener("pointermove", jedakan); window.removeEventListener("keydown", tombol); };
  }, [i, ke, panel, jedakan]);

  // ---------- Data 24 jam ----------
  useEffect(() => {
    let hidup = true, gagal = 0;
    let t: ReturnType<typeof setTimeout>;
    // Server merender ulang halaman (misalnya setelah isian disimpan): pakai data barunya. Tanpa ini data baru
    // baru tampil di pengambilan berikutnya (60 detik), karena pengambilan yang sedang berjalan dibatalkan di bawah.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sinkron dengan prop dari server
    setD((x) => (awal.dibuat > x.dibuat ? stabil(x, awal) : x));
    try {
      const s = localStorage.getItem(LOKAL);
      const lokal = s ? (JSON.parse(s) as Ringkasan) : null;
      // Dimuat ulang saat offline: pakai ringkasan terakhir di perangkat jika lebih baru.
      if (lokal && lokal.dibuat > awal.dibuat) setD((x) => stabil(x, lokal));
    } catch { /* abaikan data lokal rusak */ }

    const ambil = async () => {
      clearTimeout(t);
      try {
        const r = await fetch(`/api/ringkasan${location.search}`, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const baru = (await r.json()) as Ringkasan;
        if (!hidup) return;
        setD((x) => stabil(x, baru));
        setPutus(false);
        gagal = 0;
        try { localStorage.setItem(LOKAL, JSON.stringify(baru)); } catch { /* penuh */ }
        if (baru.versi && baru.versi !== process.env.NEXT_PUBLIC_VERSI) muatUlang.current = true;
      } catch {
        if (!hidup) return;
        gagal++;
        setPutus(true);
      }
      // Gagal: coba lagi 10 dtk, 20, 40, ... maksimal 5 menit.
      if (hidup) t = setTimeout(ambil, gagal ? Math.min(300_000, 10_000 * 2 ** (gagal - 1)) : AMBIL);
    };
    ambilRef.current = ambil;
    t = setTimeout(ambil, AMBIL);

    let tHari: ReturnType<typeof setTimeout>, tPagi: ReturnType<typeof setTimeout>;
    const jadwalHari = () => { tHari = setTimeout(() => { ambil(); jadwalHari(); }, sampaiJam(0) + 5_000); };
    jadwalHari();
    // Muat ulang pukul 03.00 WIB, hanya jika server bisa dijangkau.
    const jadwalPagi = () => {
      tPagi = setTimeout(async () => {
        try { if ((await fetch("/api/ringkasan", { method: "HEAD", cache: "no-store" })).ok) muatUlang.current = true; } catch { /* tetap tampilkan data terakhir */ }
        jadwalPagi();
      }, sampaiJam(3));
    };
    jadwalPagi();
    const online = () => ambil(), offline = () => setPutus(true);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      hidup = false;
      clearTimeout(t); clearTimeout(tHari); clearTimeout(tPagi);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [awal]);

  // Muat ulang tertunda (versi baru, 03.00): dilakukan saat slide berganti, atau langsung jika slide terkunci/HP.
  useEffect(() => {
    const t = setInterval(() => { if (muatUlang.current && (terkunci || !lebar) && !panel) location.reload(); }, 30_000);
    return () => clearInterval(t);
  }, [terkunci, lebar, panel]);

  // Wake Lock, redup malam, geser anti burn-in, service worker.
  const [malam, setMalam] = useState(false);
  useEffect(() => {
    let kunci: WakeLockSentinel | null = null;
    const minta = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try { kunci = await navigator.wakeLock.request("screen"); } catch { /* ditolak browser */ }
    };
    minta();
    document.addEventListener("visibilitychange", minta);
    const cek = () => { const m = menitJakarta(new Date()); setMalam(m >= 21 * 60 || m < 5 * 60); };
    cek();
    const tMalam = setInterval(cek, 60_000);
    const tGeser = setInterval(() => setGeser((g) => (g + 1) % GESER.length), 10 * 60_000);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => { document.removeEventListener("visibilitychange", minta); kunci?.release().catch(() => {}); clearInterval(tMalam); clearInterval(tGeser); };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("redup", malam); }, [malam]);

  // Sorot kartu hanya saat ringkasan bermasalah karena isian petugas asli (bukan data contoh atau riwayat).
  const lvSuhu: Level = d.suhu ? tenang(d.suhu.contoh, levelSuhu(d.suhu.nilai)) : "normal";
  const lvKartu: Level = d.kartu ? tenang(d.kartu.contoh, terburuk(KODE_ITEM.map((c) => levelItem(c, d.kartu!.items[c])))) : "normal";
  const lvRh: Level = d.suhu?.kelembapan == null ? "normal" : tenang(d.suhu.contoh, levelKelembapan(d.suhu.kelembapan));
  const sorot: Partial<Record<IdKartu, Level | null>> = {
    suhu: lvSuhu === "normal" ? null : lvSuhu, kelembapan: lvRh === "normal" ? null : lvRh,
    ups: levelUps(d) === "normal" ? null : levelUps(d), kelompok: lvKartu === "normal" ? null : lvKartu,
  };
  const isi: Record<IdKartu, React.ReactNode> = {
    suhu: <KartuSuhu d={d} />, kelembapan: <KartuKelembapan d={d} />, ups: <KartuUps d={d} />, tanpa: <KartuTanpa d={d} />,
    grafik: <KartuGrafik d={d} rentang={rentang} />,
    ringkasan: <KartuRingkasan30 d={d} />,
    cincin: <KartuCincin d={d} />,
    kelompok: <KartuKelompok d={d} />,
    heatmap: <Heatmap d={d} minggu={8} tegak />,
    kejadian: <KartuKejadian d={d} />,
    tahun: <KartuTahun d={d} />,
    keamanan: <KartuKeamanan d={d} />,
    kepatuhan: <Heatmap d={d} minggu={26} tegak />,
    log: <LogPemeriksaan segar={segarLog} hariIni={d.hariIni} contoh={d.dataContoh} />,
  };
  const kanan: Partial<Record<IdKartu, React.ReactNode>> = {
    grafik: <KepalaGrafik d={d} rentang={rentang} setRentang={setRentang} />,
    kelompok: d.kartu && !d.kartu.hariIni ? <span className="label-mono">Kartu {fmtTanggalPendek(d.kartu.tanggal)}</span> : undefined,
  };
  // Tablet (2 kolom) dan HP (1 kolom): tinggi tetap untuk grafik dan log; kartu lebar mengisi 2 kolom di tablet.
  const ALIR: Partial<Record<IdKartu, string>> = {
    cincin: "md:max-xl:col-span-2", grafik: "max-xl:h-[30rem] md:max-xl:col-span-2", tahun: "max-xl:h-[26rem] md:max-xl:col-span-2",
    log: "max-xl:h-[42rem] md:max-xl:col-span-2", suhu: "max-xl:h-[12rem]", kelembapan: "max-xl:h-[12rem]", ups: "max-xl:h-[12rem]",
    kejadian: "max-xl:min-h-[12rem]",
  };
  const kotak = (t: Tempat, grid: boolean) => (
    <Kotak key={t.id} id={t.id} judul={JUDUL[t.id]} kanan={kanan[t.id]} sorot={sorot[t.id]} polos={ANGKA.includes(t.id)} tingkat={TINGKAT[t.id]}
      className={ALIR[t.id] ?? ""} {...(grid && t.area !== "auto" ? { style: { gridArea: t.area } } : {})}>
      {isi[t.id]}
    </Kotak>
  );
  const ekspresi: Ekspresi = senang ? "senang" : panel ? "bawah" : d.level;
  const tombolTema = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={resolvedTheme === "light" ? "Ganti ke mode gelap" : "Ganti ke mode terang"} className="size-8 rounded-full text-ink"
          onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}>
          {/* Ikon dipilih lewat CSS (kelas .dark), sama di server dan browser. */}
          <Moon className="dark:hidden" /><Sun className="hidden dark:block" />
        </Button>
      </TooltipTrigger>
      <TooltipContent><span className="dark:hidden">Mode gelap</span><span className="hidden dark:inline">Mode terang</span></TooltipContent>
    </Tooltip>
  );
  // Peringatan aktif: lencana kecil "⚠ n" di navbar, daftar lengkap saat diklik. Tanpa banner.
  const peringatan = d.masalah.length > 0 && (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`${d.masalah.length} peringatan aktif, lihat daftar`}
          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 font-mono text-[0.75rem] font-semibold ${d.level === "kritis" ? "border-crit/50 bg-crit-soft text-crit" : "border-warn/50 bg-warn-soft text-warn"}`}>
          <TriangleAlert className="size-3.5" aria-hidden />{d.masalah.length}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 border-line-2 bg-panel text-ink">
        <p className="mb-2 font-semibold">Peringatan aktif</p>
        <ul className="grid gap-2 text-sm">
          {d.masalah.map((m) => <li key={m.kunci}><StatusLevel level={m.level} teks={m.judul} /></li>)}
        </ul>
        <p className="mt-3 text-xs text-ink-2">{d.kalimat}</p>
      </PopoverContent>
    </Popover>
  );

  const tampil = slides[i];
  return (
    <div ref={rootRef} className="flex min-h-dvh flex-col bg-bg text-ink xl:h-dvh xl:overflow-hidden"
      style={{ transform: `translate(${GESER[geser][0]}px, ${GESER[geser][1]}px)` }}>
      {/* Navbar notch 56 px: logo, notch hitam dengan slide dan mata, jam, tema, tombol isi. */}
      <NotchNav position="top" showLogo showRightContent
        items={[{ id: "sekarang", label: "Sekarang", icon: Gauge }, { id: "riwayat", label: "Riwayat", icon: History }]}
        activeId={lebar === false ? null : i === 0 ? "sekarang" : "riwayat"}
        onActiveChange={(id) => {
          jedakan();
          if (lebar) ke(id === "sekarang" ? 0 : 1);
          else document.querySelector(`[data-kartu=${id === "sekarang" ? "suhu" : "tahun"}]`)?.scrollIntoView({ behavior: kurangi ? "auto" : "smooth" });
        }}
        ring={d.level === "normal" ? null : d.level}
        center={<Mata ekspresi={ekspresi} className="h-[1.375rem] w-11" />}
        logo={<span className="flex items-center gap-2"><ChevronUp className="size-5 text-brand max-sm:hidden" strokeWidth={3} aria-hidden /><span className="text-[0.75rem] font-semibold uppercase tracking-[0.22em] max-sm:tracking-[0.08em]">RSDI Kendal</span></span>}
        rightContent={<>
          {peringatan}
          {putus && (
            <Tooltip>
              <TooltipTrigger asChild><span tabIndex={0} className="flex items-center text-ink-2"><WifiOff className="size-4" aria-hidden /><span className="sr-only">Terputus</span></span></TooltipTrigger>
              <TooltipContent>Koneksi ke server terputus. Data terakhir tetap tampil, dicoba lagi otomatis.</TooltipContent>
            </Tooltip>
          )}
          {d.dataLama && d.level === "normal" && (
            <Tooltip>
              <TooltipTrigger asChild><span tabIndex={0} className="rounded-full border border-line-2 px-2 py-0.5 text-[0.625rem] text-ink-2">Data lama</span></TooltipTrigger>
              <TooltipContent>{d.dataLama}</TooltipContent>
            </Tooltip>
          )}
          <Jam tanggal={false} className="font-mono text-[0.833rem]" />
          {tombolTema}
          <Button onClick={() => setPanel(true)} className="h-8 rounded-full px-3.5 font-semibold"><ClipboardCheck aria-hidden />Isi pemeriksaan</Button>
        </>}
        mobileMenu={<>
          {peringatan && <div className="flex items-center justify-between rounded-xl border border-line px-4 py-2"><span>Peringatan</span>{peringatan}</div>}
          <Button onClick={() => setPanel(true)} className="h-12 w-full rounded-xl text-base font-semibold"><ClipboardCheck aria-hidden />Isi pemeriksaan</Button>
          <div className="flex items-center justify-between rounded-xl border border-line px-4 py-1.5"><Jam tanggal={false} className="font-mono" />{tombolTema}</div>
        </>} />

      {lebar === false ? (
        // Tablet 2 kolom, HP 1 kolom: scroll biasa, tanpa slide otomatis, urutan prioritas sama.
        <motion.main ref={mainRef} className="grid gap-3 p-3 md:grid-flow-row-dense md:grid-cols-2 md:p-4" initial="awal" animate="tampil" transition={{ staggerChildren: 0.04 }}>
          {SLIDE.flatMap((s) => s.isi).map((t) => kotak(t, false))}
        </motion.main>
      ) : (
        <main ref={mainRef} className={`relative min-h-0 flex-1 ${lebar === null ? "invisible" : ""}`} aria-roledescription="slideshow" aria-label={`${tampil?.nama}, slide ${i + 1} dari ${n}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tampil?.nama} className={`absolute inset-0 grid gap-3 p-6 ${tampil?.nama === "Lanjutan" ? "grid-cols-2 grid-rows-1" : "grid-cols-12 grid-rows-6"}`}
              initial={kurangi ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={kurangi ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <motion.div className="contents" initial="awal" animate="tampil" transition={{ staggerChildren: 0.04 }}>
                {tampil?.isi.map((t) => kotak(t, true))}
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </main>
      )}

      <PanelIsi buka={panel} setBuka={setPanel} lebar={sedang} onTersimpan={() => {
        ambilRef.current();
        setSegarLog((x) => x + 1);
        setSenang(true);
        setTimeout(() => setSenang(false), 1200);
      }} />
    </div>
  );
}

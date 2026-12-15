import type { HariKepatuhan } from "@/lib/compliance";
import { fmtTanggal, geserHari } from "@/lib/time";

const SEL = 11, JARAK = 3, L = SEL + JARAK;
const NAMA_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/**
 * Kalender kepatuhan: kolom = minggu (Senin di atas). Bentuk ikut menyandikan nilai, bukan hanya warna:
 * penuh = kotak penuh, sebagian = terisi sebagian, nol = silang, libur = garis miring abu.
 * `animasi`: terisi per minggu dari kiri, total maksimal 1,2 detik.
 */
export function Kalender({ hari, className = "", animasi = false }: { hari: HariKepatuhan[]; className?: string; animasi?: boolean }) {
  if (!hari.length) return null;
  const hariKe = (t: string) => (new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7; // Senin = 0
  const awal = geserHari(hari[0].tanggal, -hariKe(hari[0].tanggal));
  const kolom = (t: string) => Math.round((Date.parse(t) - Date.parse(awal)) / (7 * 86400_000));
  const nKolom = kolom(hari.at(-1)!.tanggal) + 1;
  const W = 26 + nKolom * L, H = 16 + 7 * L;
  const perMinggu = new Map<number, HariKepatuhan[]>();
  for (const h of hari) perMinggu.set(kolom(h.tanggal), [...(perMinggu.get(kolom(h.tanggal)) ?? []), h]);
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Kalender kepatuhan pengisian 1 tahun">
        {hari.filter((h) => h.tanggal.endsWith("-01")).map((h) => (
          <text key={h.tanggal} x={26 + kolom(h.tanggal) * L} y={9} fontSize={9} className="fill-ink-2">{NAMA_BULAN[Number(h.tanggal.slice(5, 7)) - 1]}</text>
        ))}
        {["Sen", "Rab", "Jum"].map((n, i) => <text key={n} x={0} y={16 + i * 2 * L + 9} fontSize={8} className="fill-ink-3">{n}</text>)}
        {[...perMinggu].map(([k, list]) => (
          <g key={k} className={animasi ? "muncul" : undefined} style={animasi ? { animationDelay: `${(k / nKolom) * 1.2}s` } : undefined}>
            {list.map((h) => <Sel key={h.tanggal} h={h} x={26 + k * L} y={16 + hariKe(h.tanggal) * L} />)}
          </g>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.833rem] text-ink-2">
        <Kunci teks="Lengkap"><rect width={11} height={11} rx={2} className="fill-accent" /></Kunci>
        <Kunci teks="Ada yang terlewat"><rect x={0.5} y={0.5} width={10} height={10} rx={2} className="fill-none stroke-warn-fill" /><rect x={1.5} y={4.5} width={8} height={5} className="fill-warn-fill" /></Kunci>
        <Kunci teks="Tidak ada isian"><rect x={0.5} y={0.5} width={10} height={10} rx={2} className="fill-crit-soft stroke-crit" /><path d="M3 3l5 5m0-5l-5 5" className="stroke-crit" /></Kunci>
        <Kunci teks="Libur"><rect x={0.5} y={0.5} width={10} height={10} rx={2} className="fill-none stroke-line-2" /><path d="M2.5 8.5l6-6" className="stroke-ink-3" /></Kunci>
      </figcaption>
    </figure>
  );
}

function Sel({ h, x, y }: { h: HariKepatuhan; x: number; y: number }) {
  const ket = h.libur ? `libur (${h.libur})` : h.wajib === 0 ? "belum ada kewajiban"
    : `${h.terisi} dari ${h.wajib} isian${h.terlewat.length ? `, terlewat: ${h.terlewat.join(", ")}` : ""}`;
  const isi = h.wajib ? h.terisi / h.wajib : 0;
  return (
    <g>
      <title>{`${fmtTanggal(h.tanggal)}: ${ket}`}</title>
      {h.libur ? (
        <>
          <rect x={x + 0.5} y={y + 0.5} width={SEL - 1} height={SEL - 1} rx={2} className="fill-none stroke-line-2" />
          <path d={`M${x + 2.5} ${y + 8.5}l6-6`} className="stroke-ink-3" />
        </>
      ) : h.wajib === 0 ? (
        <rect x={x + 0.5} y={y + 0.5} width={SEL - 1} height={SEL - 1} rx={2} className="fill-none stroke-line-2" />
      ) : isi === 1 ? (
        <rect x={x} y={y} width={SEL} height={SEL} rx={2} className="fill-accent" />
      ) : isi === 0 ? (
        <>
          <rect x={x + 0.5} y={y + 0.5} width={SEL - 1} height={SEL - 1} rx={2} className="fill-crit-soft stroke-crit" />
          <path d={`M${x + 3} ${y + 3}l5 5m0-5l-5 5`} className="stroke-crit" strokeWidth={1.2} />
        </>
      ) : (
        <>
          <rect x={x + 0.5} y={y + 0.5} width={SEL - 1} height={SEL - 1} rx={2} className="fill-none stroke-warn-fill" />
          <rect x={x + 1.5} y={y + 1.5 + (SEL - 3) * (1 - isi)} width={SEL - 3} height={(SEL - 3) * isi} className="fill-warn-fill" />
        </>
      )}
    </g>
  );
}

function Kunci({ teks, children }: { teks: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 11 11" className="size-[0.8em]" aria-hidden>{children}</svg>
      {teks}
    </span>
  );
}

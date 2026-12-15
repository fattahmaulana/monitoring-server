import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Header } from "@/components/header";
import { Kalender } from "@/components/kalender";
import { StatusLevel } from "@/components/status";
import { IsiKartu, IsiKeamanan, IsiSuhu } from "@/components/cek/ringkasan-isi";
import { kepatuhanBulanan, kepatuhanHarian } from "@/lib/compliance";
import { JENIS, STATUS, bacaFilter, barisRiwayat, type Filter } from "@/lib/riwayat";
import { PETUGAS, type KartuRecord, type KeamananRecord, type SuhuRecord } from "@/lib/schema";
import { adaContoh, getData } from "@/lib/storage";
import { fmtBulan, fmtTanggal, fmtWaktu, geserHari, namaHari, tanggalJakarta } from "@/lib/time";

export const metadata: Metadata = { title: "Riwayat pemeriksaan" };
const PER_HAL = 50;

export default function HalamanRiwayat({ searchParams }: PageProps<"/riwayat">) {
  return (
    <Suspense fallback={<><Header aktif="/riwayat" masuk /><p className="px-6 py-10 text-ink-2" aria-busy="true">Memuat riwayat…</p></>}>
      <Isi searchParams={searchParams} />
    </Suspense>
  );
}

async function Isi({ searchParams }: { searchParams: PageProps<"/riwayat">["searchParams"] }) {
  await connection();
  const now = new Date();
  const hariIni = tanggalJakarta(now);
  const f = bacaFilter(await searchParams, hariIni);
  const awalTahun = geserHari(hariIni, -364);
  // Satu kali baca 1 tahun (dari cache server) untuk kalender sekaligus daftar.
  const tahun = await getData(awalTahun < f.dari ? awalTahun : f.dari, hariIni);
  const rentang = { suhu: tahun.suhu.filter((r) => r.tanggal >= f.dari && r.tanggal <= f.sampai), kartu: tahun.kartu.filter((r) => r.tanggal >= f.dari && r.tanggal <= f.sampai), keamanan: tahun.keamanan.filter((r) => r.tanggal >= f.dari && r.tanggal <= f.sampai) };
  const baris = barisRiwayat(rentang, f);
  const halaman = Math.min(f.hal, Math.max(1, Math.ceil(baris.length / PER_HAL)));
  const tampil = baris.slice((halaman - 1) * PER_HAL, halaman * PER_HAL);
  const mulai = [tahun.suhu[0]?.tanggal, tahun.kartu[0]?.tanggal].filter(Boolean).sort()[0] ?? hariIni;
  const hari = kepatuhanHarian(awalTahun, hariIni, { suhu: new Set(tahun.suhu.map((r) => r.id)), kartu: new Set(tahun.kartu.map((r) => r.id)) }, now)
    .map((h) => (h.tanggal < mulai && !h.libur ? { ...h, wajib: 0, terisi: 0, terlewat: [] } : h));
  const bulanan = kepatuhanBulanan(hari).filter((b) => b.wajib > 0).reverse();
  const contoh = adaContoh(tahun);
  const url = (p: Partial<Filter>) => {
    const q = new URLSearchParams(Object.entries({ ...f, ...p }).filter(([k, v]) => v !== "" && !(k === "hal" && v === 1)).map(([k, v]) => [k, String(v)]));
    return `?${q}`;
  };

  return (
    <>
      <Header aktif="/riwayat" masuk dataContoh={contoh} />
      <main className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6">
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Riwayat pemeriksaan</h1>

        <form method="get" className="mt-4 grid grid-cols-2 items-end gap-3 border-b border-line pb-4 sm:grid-cols-3 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
          <Bidang label="Dari"><input type="date" name="dari" defaultValue={f.dari} max={hariIni} className={INPUT} /></Bidang>
          <Bidang label="Sampai"><input type="date" name="sampai" defaultValue={f.sampai} max={hariIni} className={INPUT} /></Bidang>
          <Bidang label="Petugas">
            <select name="petugas" defaultValue={f.petugas} className={INPUT}><option value="">Semua</option>{PETUGAS.map((p) => <option key={p}>{p}</option>)}</select>
          </Bidang>
          <Bidang label="Jenis">
            <select name="jenis" defaultValue={f.jenis} className={INPUT}><option value="">Semua</option>{Object.entries(JENIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Bidang>
          <Bidang label="Status">
            <select name="status" defaultValue={f.status} className={INPUT}><option value="">Semua</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Bidang>
          <button className="min-h-touch rounded-md bg-ink px-4 font-medium text-bg">Terapkan</button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink-2" aria-live="polite">{baris.length} isian, {fmtTanggal(f.dari)} sampai {fmtTanggal(f.sampai)}</p>
          <div className="text-right">
            <a href={`/riwayat/csv${url({ hal: 1 })}`} className="inline-flex min-h-touch items-center rounded-md border border-ink px-4 font-medium">Unduh CSV</a>
            {contoh && <p className="mt-1 text-sm text-ink-2">Data contoh tidak ikut diekspor.</p>}
          </div>
        </div>

        {tampil.length === 0 ? <p className="mt-6 text-ink-2">Tidak ada isian yang cocok dengan filter.</p> : (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {tampil.map((b) => (
              <li key={`${b.jenis}-${b.r.id}`}>
                <details className="group">
                  <summary className="grid min-h-touch cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[11rem_10rem_1fr_9rem_auto]">
                    <span className="font-medium">{namaHari(b.r.tanggal)}, {fmtTanggal(b.r.tanggal)}</span>
                    <span className="text-ink-2 max-sm:order-3">{JENIS[b.jenis]}</span>
                    <span className="max-sm:order-4">
                      <StatusLevel level={b.level} teks={b.ringkas} />
                      {"susulan" in b.r && b.r.susulan && <Label teks="Susulan" />}
                      {"koreksi" in b.r && !!b.r.koreksi?.length && <Label teks={`Dikoreksi ${b.r.koreksi.length}×`} />}
                      {b.r.sumber === "contoh" && <Label teks="Contoh" />}
                    </span>
                    <span className="text-sm text-ink-2 max-sm:order-5">{b.r.petugas}</span>
                    <span aria-hidden className="text-ink-3 transition-transform group-open:rotate-90 max-sm:order-2">›</span>
                  </summary>
                  <div className="max-w-2xl pb-5">
                    <p className="text-sm text-ink-2">Dikirim {fmtWaktu(b.r.waktuInput)}</p>
                    {b.jenis === "suhu" ? <IsiSuhu r={b.r as SuhuRecord} /> : b.jenis === "kartu" ? <IsiKartu r={b.r as KartuRecord} /> : <IsiKeamanan r={b.r as KeamananRecord} />}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}

        {baris.length > PER_HAL && (
          <nav aria-label="Halaman" className="mt-4 flex items-center gap-3">
            {halaman > 1 && <Link href={url({ hal: halaman - 1 })} className="min-h-touch content-center rounded-md border border-line-2 px-4">Sebelumnya</Link>}
            <span className="text-ink-2">Halaman {halaman} dari {Math.ceil(baris.length / PER_HAL)}</span>
            {halaman * PER_HAL < baris.length && <Link href={url({ hal: halaman + 1 })} className="min-h-touch content-center rounded-md border border-line-2 px-4">Berikutnya</Link>}
          </nav>
        )}

        <section aria-labelledby="judul-patuh" className="mt-12">
          <h2 id="judul-patuh" className="text-lg font-semibold">Kepatuhan 1 tahun</h2>
          <p className="text-sm text-ink-2">Setiap hari kerja wajib 2 cek suhu dan 1 Kartu Kontrol. Minggu dan hari libur tidak dihitung.</p>
          <div className="relative mt-3 overflow-x-auto"><Kalender hari={hari} className="min-w-[720px]" /></div>
          <div className="relative mt-6 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <caption className="sr-only">Kepatuhan per bulan</caption>
              <thead className="text-left text-ink-2"><tr className="border-b border-line"><th className="py-2 font-medium">Bulan</th><th className="py-2 text-right font-medium">Terisi</th><th className="py-2 text-right font-medium">Wajib</th><th className="py-2 text-right font-medium">Kepatuhan</th></tr></thead>
              <tbody className="divide-y divide-line tabular-nums">
                {bulanan.map((b) => (
                  <tr key={b.bulan}>
                    <td className="py-1.5">{fmtBulan(b.bulan)}</td><td className="text-right">{b.terisi}</td><td className="text-right">{b.wajib}</td>
                    <td className="text-right font-medium">{b.persen!.toFixed(1).replace(".", ",")}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}

const INPUT = "mt-1 min-h-touch w-full rounded-md border border-line-2 bg-panel px-2";
const Bidang = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block text-sm font-medium">{label}{children}</label>;
const Label = ({ teks }: { teks: string }) => <span className="ml-2 rounded-sm border border-warn-fill px-1.5 text-xs font-medium text-warn">{teks}</span>;

import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Header } from "@/components/header";
import { TombolCetak } from "@/components/tombol-cetak";
import { namaLibur } from "@/config/holidays";
import { KELOMPOK_KARTU, LABEL_ITEM, type KodeItem } from "@/config/kartu";
import { ORGANISASI } from "@/config/organisasi";
import { statusSlot } from "@/lib/compliance";
import type { SuhuRecord } from "@/lib/schema";
import { seedAktif } from "@/lib/seed";
import { getData } from "@/lib/storage";
import { SESI, SESI_INFO, bulanDari, fmt1, fmtBulanPanjang, fmtTanggal, hariDalamBulan, idSuhu, namaHari, tanggalJakarta } from "@/lib/time";

export const metadata: Metadata = { title: "Laporan bulanan" };

export default function HalamanLaporan({ searchParams }: PageProps<"/laporan">) {
  return (
    <Suspense fallback={<><Header aktif="/laporan" masuk /><p className="px-6 py-10 text-ink-2" aria-busy="true">Menyusun laporan…</p></>}>
      <Isi searchParams={searchParams} />
    </Suspense>
  );
}

async function Isi({ searchParams }: { searchParams: PageProps<"/laporan">["searchParams"] }) {
  await connection();
  const now = new Date();
  const bulanIni = bulanDari(tanggalJakarta(now));
  const q = (await searchParams).bulan;
  const ym = typeof q === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(q) && q <= bulanIni ? q : bulanIni;
  const n = hariDalamBulan(ym);
  const hari = Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
  // Laporan resmi: data contoh tidak pernah dicetak.
  const d = await getData(hari[0], hari[n - 1], { tanpaContoh: true });
  const suhu = new Map(d.suhu.map((r) => [r.id, r]));
  const kartu = new Map(d.kartu.map((r) => [r.id, r]));
  const catatan = d.kartu.flatMap((k) => Object.entries(k.catatan).filter(([c]) => k.items[c as KodeItem] === "masalah").map(([c, isi]) => ({ tanggal: k.tanggal, kode: c, isi })));
  const kosong = !d.suhu.length && !d.kartu.length;

  return (
    <>
      <Header aktif="/laporan" masuk />
      <main className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6 print:max-w-none print:p-0">
        <div className="print:hidden">
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Laporan bulanan</h1>
          <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">Bulan
              <input type="month" name="bulan" defaultValue={ym} max={bulanIni} className="mt-1 block min-h-touch rounded-md border border-line-2 bg-panel px-2" />
            </label>
            <button className="min-h-touch rounded-md border border-ink px-4 font-medium">Tampilkan</button>
            <TombolCetak />
          </form>
          <p className="mt-3 max-w-2xl text-sm text-ink-2">
            Bagian 1 dicetak A4 tegak, bagian 2 A4 mendatar. Pada dialog cetak pilih &ldquo;Simpan sebagai PDF&rdquo; untuk arsip. Kolom paraf dan tanda tangan dibiarkan kosong untuk ditandatangani langsung.
            {seedAktif() && " Data contoh tidak dicetak."}
          </p>
          {kosong && <p className="mt-3 font-medium text-warn">Belum ada isian petugas untuk {fmtBulanPanjang(ym)}. Lembar tetap bisa dicetak kosong untuk diisi tangan.</p>}
        </div>

        {/* 1. Checklist Suhu */}
        <section className="hal-potret lembar mx-auto mt-8 max-w-[210mm] border border-line bg-white p-[12mm] text-[10pt] text-black">
          <Kop judul="Checklist Suhu Ruang Server" ym={ym} />
          <table className="mt-3 w-full border-collapse text-center [&_td]:border [&_td]:border-neutral-500 [&_td]:px-1 [&_td]:py-[0.5pt] [&_th]:border [&_th]:border-neutral-500 [&_th]:px-1 [&_th]:py-1">
            <thead><tr><th className="w-[8mm]">No</th><th className="w-[20mm]">Hari</th><th className="w-[28mm]">Tanggal</th>
              {SESI.map((s) => <th key={s} className="w-[22mm]">{SESI_INFO[s].label} ({SESI_INFO[s].jam})</th>)}<th>Ket</th><th className="w-[22mm]">Paraf Petugas</th></tr></thead>
            <tbody>
              {hari.map((t, i) => {
                const libur = namaLibur(t);
                const rs = SESI.map((s) => suhu.get(idSuhu(t, s)));
                const ket = libur ?? ket1(rs, t, now);
                return (
                  <tr key={t} className={libur ? "libur-cetak bg-neutral-200" : ""}>
                    <td>{i + 1}</td><td className="text-left">{namaHari(t)}</td><td>{fmtTanggal(t)}</td>
                    {rs.map((r, j) => <td key={j} className="tabular-nums">{libur ? "" : r ? `${fmt1(r.suhu)} °C${r.kelembapan === undefined ? "" : ` / ${r.kelembapan}%`}` : ""}</td>)}
                    <td className="text-left text-[8pt]">{ket}</td><td />
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-1 text-[8pt]">Nilai: suhu °C / kelembapan %RH. Normal suhu 18–27 °C, kelembapan 40–60%. Baris abu-abu: hari libur.</p>
          <TandaTangan />
        </section>

        {/* 2. Kartu Kontrol */}
        <section className="hal-lanskap lembar mx-auto mt-8 max-w-[297mm] overflow-x-auto border border-line bg-white p-[10mm] text-[7.5pt] text-black">
          <Kop judul="Kartu Kontrol Ruang Server" ym={ym} />
          <table className="mt-2 w-full border-collapse text-center [&_td]:border [&_td]:border-neutral-500 [&_td]:p-0 [&_th]:border [&_th]:border-neutral-500 [&_th]:p-0">
            <thead><tr><th className="w-[60mm] px-1 text-left">Item pemeriksaan</th>{hari.map((t) => <th key={t} className={`w-[6mm] ${namaLibur(t) ? "libur-cetak bg-neutral-200" : ""}`}>{Number(t.slice(8))}</th>)}</tr></thead>
            <tbody>
              {KELOMPOK_KARTU.map((g) => [
                <tr key={g.kode}><td colSpan={n + 1} className="bg-neutral-100 px-1 text-left font-semibold">{g.kode}. {g.judul}</td></tr>,
                ...g.item.map(([kode]) => (
                  <tr key={kode}>
                    <td className="px-1 text-left leading-tight">{kode} {LABEL_ITEM[kode]}</td>
                    {hari.map((t) => {
                      const k = kartu.get(t);
                      if (namaLibur(t)) return <td key={t} className="libur-cetak bg-neutral-200" aria-label="libur" />;
                      return <td key={t} className="font-semibold">{!k ? "" : k.items[kode] === "normal" ? "✓" : "✗"}</td>;
                    })}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
          <p className="mt-1">✓ normal · ✗ masalah (lihat Catatan Pemeriksaan) · kosong: tidak diisi · abu-abu: hari libur.</p>
          <TandaTangan />
        </section>

        {/* 3. Catatan Pemeriksaan */}
        <section className="hal-potret lembar mx-auto mt-8 max-w-[210mm] border border-line bg-white p-[12mm] text-[10pt] text-black">
          <Kop judul="Catatan Pemeriksaan" ym={ym} />
          {catatan.length === 0 ? <p className="mt-4">Tidak ada item bermasalah pada bulan ini.</p> : (
            <table className="mt-3 w-full border-collapse [&_td]:border [&_td]:border-neutral-500 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-neutral-500 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left">
              <thead><tr><th className="w-[30mm]">Tanggal</th><th className="w-[60mm]">Item</th><th>Catatan</th></tr></thead>
              <tbody>{catatan.map((c) => <tr key={c.tanggal + c.kode}><td>{fmtTanggal(c.tanggal)}</td><td>{c.kode} {LABEL_ITEM[c.kode as KodeItem]}</td><td>{c.isi}</td></tr>)}</tbody>
            </table>
          )}
          <TandaTangan />
        </section>
      </main>
    </>
  );
}

function ket1(rs: (SuhuRecord | undefined)[], t: string, now: Date) {
  const bagian: string[] = [];
  SESI.forEach((s, i) => {
    const r = rs[i];
    if (r?.susulan) bagian.push(`${SESI_INFO[s].label} susulan`);
    if (r?.koreksi?.length) bagian.push(`${SESI_INFO[s].label} dikoreksi`);
    if (r?.keterangan) bagian.push(r.keterangan);
    if (!r && statusSlot(t, s, false, now) === "terlewat") bagian.push(`${SESI_INFO[s].label} tidak diisi`);
  });
  const ket = bagian.join("; ");
  return ket === SESI.map((s) => `${SESI_INFO[s].label} tidak diisi`).join("; ") ? "Tidak diisi" : ket;
}

function Kop({ judul, ym }: { judul: string; ym: string }) {
  return (
    <header className="border-b-2 border-black pb-2 text-center">
      <p className="text-[11pt] font-semibold">{ORGANISASI.namaResmi}</p>
      <p className="text-[12pt] font-bold uppercase">{judul}</p>
      <p>{ORGANISASI.unit} · Bulan {fmtBulanPanjang(ym)}</p>
    </header>
  );
}

/** Ruang tanda tangan kosong. Nama diisi dari config/organisasi.ts, atau ditulis tangan. */
function TandaTangan() {
  return (
    <div className="mt-4 grid grid-cols-2 gap-10 text-center break-inside-avoid">
      {[["Mengetahui", ORGANISASI.mengetahui], ["Yang Membuat", ORGANISASI.pembuat]].map(([peran, o]) => {
        const org = o as { jabatan: string; nama: string };
        return (
          <div key={peran as string}>
            <p>{peran as string} ({org.jabatan})</p>
            <div className="h-[16mm]" />
            <p className="mx-auto w-[55mm] border-t border-black pt-0.5">{org.nama || " "}</p>
          </div>
        );
      })}
    </div>
  );
}

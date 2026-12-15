import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Header } from "@/components/header";
import { FormCek } from "@/components/cek/form-cek";
import { JADWAL } from "@/config/jadwal";
import { getData } from "@/lib/storage";
import { seedAktif } from "@/lib/seed";
import { geserHari, tanggalJakarta } from "@/lib/time";

export const metadata: Metadata = { title: "Isi cek ruang server" };

export default function HalamanCek() {
  return (
    <Suspense fallback={<><Header aktif="/cek" masuk /><p className="mx-auto max-w-2xl px-4 py-10 text-ink-2" aria-busy="true">Memuat form…</p></>}>
      <Isi />
    </Suspense>
  );
}

async function Isi() {
  await connection();
  const now = new Date();
  const hariIni = tanggalJakarta(now);
  // Isian yang sudah ada untuk rentang susulan (termasuk minggu berjalan untuk ceklis keamanan).
  // Tanpa data contoh: record contoh tidak boleh membuat sesi tampak "sudah diisi" bagi petugas.
  const data = await getData(geserHari(hariIni, -JADWAL.susulanMaksHari - 7), hariIni, { tanpaContoh: true });
  return (
    <>
      <Header aktif="/cek" masuk dataContoh={seedAktif()} />
      <main className="mx-auto max-w-2xl px-4 pb-32 sm:px-6">
        <FormCek data={data} sekarang={now.toISOString()} />
      </main>
    </>
  );
}

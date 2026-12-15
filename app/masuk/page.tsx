import { Suspense } from "react";
import type { Metadata } from "next";
import { Header } from "@/components/header";
import { FormMasuk } from "@/components/form-masuk";

export const metadata: Metadata = { title: "Masuk petugas" };

export default function HalamanMasuk({ searchParams }: PageProps<"/masuk">) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-sm px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Masuk petugas</h1>
        <p className="mt-1 text-ink-2">Masukkan PIN petugas untuk mengisi cek, melihat riwayat, dan mencetak laporan.</p>
        <Suspense>
          <Tujuan searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Tujuan({ searchParams }: { searchParams: PageProps<"/masuk">["searchParams"] }) {
  const ke = (await searchParams).ke;
  return <FormMasuk ke={typeof ke === "string" ? ke : "/cek"} />;
}

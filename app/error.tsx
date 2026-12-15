"use client";
import { IkonKritis } from "@/components/ikon";

export default function Galat({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <IkonKritis className="size-8 text-crit" />
      <h1 className="mt-3 text-2xl font-semibold">Data tidak dapat dimuat</h1>
      <p className="mt-2 text-ink-2">
        Penyimpanan data (Vercel Blob) tidak merespons atau belum dikonfigurasi. Tidak ada data yang berubah.
        Coba lagi beberapa saat, atau hubungi pengelola aplikasi jika berulang.
      </p>
      <button type="button" onClick={reset} className="mt-6 min-h-touch rounded-md bg-ink px-5 font-medium text-bg">Coba lagi</button>
    </main>
  );
}

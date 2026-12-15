import { Suspense } from "react";
import { connection } from "next/server";
import { Dasbor } from "@/components/dasbor/dasbor";
import { getRingkasan, waktuUji } from "@/lib/ringkasan-server";

/** Dashboard 24 jam. Publik, tanpa PIN: hanya menerima ringkasan dari server. */
export default function Beranda({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="p-6 text-ink-2" aria-busy="true">Memuat data ruang server…</p>}>
      <Isi searchParams={searchParams} />
    </Suspense>
  );
}

async function Isi({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const { simulasi } = await searchParams;
  return <Dasbor awal={await getRingkasan(waktuUji(simulasi))} />;
}

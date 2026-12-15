import Link from "next/link";
import Image from "next/image";
import { Jam } from "@/components/jam";
import { keluar } from "@/app/masuk/actions";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/cek", label: "Isi cek" },
  { href: "/riwayat", label: "Riwayat" },
  { href: "/laporan", label: "Laporan" },
] as const;

export function Header({ aktif, dataContoh, masuk }: { aktif?: (typeof NAV)[number]["href"]; dataContoh?: boolean; masuk?: boolean }) {
  return (
    <header className="border-b border-line print:hidden">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:gap-x-8 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          {/* Slot logo resmi: ganti /public/logo-rsdi.svg dengan logo rumah sakit. */}
          <Image src="/logo-rsdi.svg" alt="" width={32} height={32} className="size-8" />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">RSDI Kendal</span>
            <span className="block text-sm text-ink-2">Pemantauan Ruang Server</span>
          </span>
        </Link>
        <nav aria-label="Menu utama" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={aktif === n.href ? "page" : undefined}
              className="flex min-h-touch items-center whitespace-nowrap rounded-md px-3 text-sm font-medium text-ink-2 hover:bg-accent-soft hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-right text-sm">
          {dataContoh && (
            <span className="rounded-sm border border-warn-fill px-2 py-0.5 text-xs font-medium text-warn" title="Matikan dengan DEMO_MODE=false">
              Data contoh
            </span>
          )}
          <Jam tanggalClass="hidden sm:block" />
          {masuk && (
            <form action={keluar}>
              <button type="submit" className="min-h-touch rounded-md px-3 text-sm font-medium text-ink-2 hover:bg-accent-soft hover:text-ink">Keluar</button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}

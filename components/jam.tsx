"use client";
import { useEffect, useState } from "react";

const f = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" });
const fh = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

/** Jam berjalan WIB. Kosong saat render server supaya tidak ada selisih hidrasi. */
export function Jam({ className = "", tanggal = true, tanggalClass = "" }: { className?: string; tanggal?: boolean; tanggalClass?: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={className}>
      <time className="block font-medium tabular-nums" suppressHydrationWarning>{now ? `${f.format(now)} WIB` : "--.--.-- WIB"}</time>
      {tanggal && <span className={`block text-ink-2 ${tanggalClass}`} suppressHydrationWarning>{now ? fh.format(now) : " "}</span>}
    </div>
  );
}

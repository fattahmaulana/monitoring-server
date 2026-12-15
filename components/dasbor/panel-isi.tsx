"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { bukaForm, type DataForm } from "@/app/aksi";
import { FormCek } from "@/components/cek/form-cek";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtHari, tanggalJakarta } from "@/lib/time";

const DIAM_MS = 3 * 60_000;

/** Popup "Isi pemeriksaan": Dialog di layar ≥768 px, Drawer dari bawah di HP. Tanpa PIN. Dashboard tetap berjalan di belakang. */
export function PanelIsi({ buka, setBuka, lebar, onTersimpan }: { buka: boolean; setBuka: (b: boolean) => void; lebar: boolean; onTersimpan: () => void }) {
  const [form, setForm] = useState<DataForm | null>(null);
  const [gagal, setGagal] = useState<string | null>(null);
  const [kotor, setKotor] = useState(false);
  const [kunci, setKunci] = useState(0);
  const tutup = useCallback(() => setBuka(false), [setBuka]);
  // Popup dibuka dari state (tanpa DialogTrigger): ingat elemen terakhir di luar dialog agar fokus kembali ke pemicunya.
  const asal = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const f = (e: FocusEvent) => { const t = e.target as HTMLElement; if (!t.closest?.("[role=dialog]")) asal.current = t; };
    document.addEventListener("focusin", f);
    return () => document.removeEventListener("focusin", f);
  }, []);
  const kembali = (e: Event) => { e.preventDefault(); asal.current?.focus(); };

  // Setiap kali dibuka: ambil status isian terbaru (tanpa nama petugas dan catatan).
  useEffect(() => {
    if (!buka) return;
    let hidup = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset saat popup dibuka
    setForm(null); setGagal(null); setKotor(false); setKunci((k) => k + 1);
    bukaForm().then((r) => { if (hidup) { if (r.ok) setForm(r.form); else setGagal(r.pesan); } })
      .catch(() => { if (hidup) setGagal("Tidak dapat terhubung ke server. Periksa sinyal atau Wi-Fi, lalu buka lagi."); });
    return () => { hidup = false; };
  }, [buka]);

  // Tutup sendiri setelah 3 menit tanpa sentuhan. Draf tetap tersimpan di perangkat.
  useEffect(() => {
    if (!buka) return;
    let t = setTimeout(tutup, DIAM_MS);
    const aktif = () => { clearTimeout(t); t = setTimeout(tutup, DIAM_MS); };
    const ev = ["pointerdown", "keydown", "input", "scroll"] as const;
    ev.forEach((e) => window.addEventListener(e, aktif, true));
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, aktif, true)); };
  }, [buka, tutup]);

  // Klik di luar hanya menutup jika form masih kosong. Esc dan tombol X selalu menutup; draf tetap tersimpan.
  const luar = (e: Event) => { if (kotor) e.preventDefault(); };
  const judul = "Isi pemeriksaan";
  const sub = `${fmtHari(tanggalJakarta())} · waktu isian dicatat server`;

  const isi = gagal ? (
    <p role="alert" className="m-6 rounded-xl border border-crit/40 bg-crit-soft p-4 font-medium text-crit">{gagal}</p>
  ) : !form ? (
    <div className="grid gap-3 px-6 pb-6" aria-busy><Skeleton className="h-10" /><Skeleton className="h-16" /><Skeleton className="h-40" /></div>
  ) : (
    <FormCek key={kunci} form={form} onTersimpan={onTersimpan} onSelesai={tutup} onKotor={setKotor} />
  );

  if (!lebar)
    return (
      <Drawer open={buka} onOpenChange={setBuka}>
        <DrawerContent className="max-h-[92dvh] bg-panel text-base text-ink" onInteractOutside={luar} onCloseAutoFocus={kembali}>
          <div className="flex items-start gap-3 px-5 pt-3 pb-3">
            <div className="min-w-0 flex-1">
              <DrawerTitle className="text-lg font-semibold">{judul}</DrawerTitle>
              <DrawerDescription className="text-sm text-ink-2">{sub}</DrawerDescription>
            </div>
            <button type="button" onClick={tutup} aria-label="Tutup" className="flex size-sentuh shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-panel-2"><X className="size-5" aria-hidden /></button>
          </div>
          {isi}
        </DrawerContent>
      </Drawer>
    );

  return (
    <Dialog open={buka} onOpenChange={setBuka}>
      <DialogContent showCloseButton={false} onInteractOutside={luar} onCloseAutoFocus={kembali}
        className="flex max-h-[90dvh] w-full max-w-[min(720px,calc(100%-2rem))] flex-col gap-0 overflow-hidden rounded-3xl border border-line-2 bg-panel p-0 text-base text-ink shadow-2xl ring-0 sm:max-w-[min(720px,calc(100%-2rem))]">
        <div className="flex shrink-0 items-start gap-3 border-b border-line px-6 py-4">
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-xl font-semibold">{judul}</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-ink-2">{sub}</DialogDescription>
          </div>
          <DialogClose className="flex size-sentuh shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-brand" aria-label="Tutup">
            <X className="size-5" aria-hidden />
          </DialogClose>
        </div>
        <div className="flex min-h-0 flex-1 flex-col pt-4">{isi}</div>
      </DialogContent>
    </Dialog>
  );
}

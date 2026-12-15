"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { CalendarClock, CircleCheck, Circle, ClipboardCheck, ChevronDown, Loader2, Plus, ShieldCheck, Sun, Sunrise, type LucideIcon } from "lucide-react";
import { batalkanIsian, bukaForm, kirimIsian, type DataForm, type HasilKirim } from "@/app/aksi";
import { DuaPilihan, Galat, InputAngka, Teks } from "@/components/cek/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Input } from "@/components/ui/input";
import { JADWAL } from "@/config/jadwal";
import { namaLibur } from "@/config/holidays";
import { KATEGORI_TEMUAN, TINGKAT_TEMUAN } from "@/config/temuan";
import { ITEM_KEAMANAN, KELOMPOK_KARTU, KODE_ITEM, KODE_KEAMANAN, type KodeItem, type KodeKeamanan } from "@/config/kartu";
import { jendela, lewatBatas, statusSlot, LABEL_SLOT } from "@/lib/compliance";
import { isianSchema } from "@/lib/schema";
import { levelBeban, levelCadangan, levelKelembapan, levelSuhu } from "@/lib/status";
import { SESI_INFO, fmt1, fmtHari, fmtJam, fmtJamMenit, geserHari, idMinggu, idSuhu, menitJakarta, parseDesimal, tanggalJakarta, type Sesi } from "@/lib/time";

type Jenis = "suhu" | "kartu" | "keamanan";
type Isi = {
  suhu: string; kelembapan: string; keterangan: string;
  items: Partial<Record<KodeItem, "normal" | "masalah">>; catatan: Partial<Record<string, string>>; catatanUmum: string; beban: string; cadangan: string;
  kItems: Partial<Record<KodeKeamanan, "baik" | "masalah">>; kCatatan: Record<string, string>; kUmum: string;
  alasanSusulan: string; alasanKoreksi: string; kategori: string; tingkat: string;
};
const kosong = (): Isi => ({
  suhu: "", kelembapan: "", keterangan: "", items: {}, catatan: {}, catatanUmum: "", beban: "", cadangan: "",
  kItems: {}, kCatatan: {}, kUmum: "", alasanSusulan: "", alasanKoreksi: "", kategori: "", tingkat: "",
});
const adaIsi = (f: Isi) => JSON.stringify(f) !== JSON.stringify(kosong());
const angka = (s: string) => (s.trim() === "" ? undefined : (parseDesimal(s) ?? NaN));
const opsional = (s: string) => s.trim() || undefined;
const JUDUL: Record<Jenis, string> = { suhu: "Suhu", kartu: "Kartu Kontrol", keamanan: "Keamanan mingguan" };

// localStorage selalu dibungkus try/catch: mode privat atau penyimpanan penuh tidak boleh merusak form.
const baca = <T,>(k: string): T | null => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
const tulis = (k: string, v: unknown) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } };
const LS_PETUGAS = "rsdi-petugas";
const LS_BATAL = "rsdi-batal";
const kunciDraf = (jenis: Jenis, tanggal: string, sesi: Sesi) => `rsdi-draf:${jenis}:${tanggal}${jenis === "suhu" ? `:${sesi}` : ""}`;

/** Batalkan isian terakhir dari perangkat ini (token sekali pakai, 30 detik). Dipanggil dari tombol di toast. */
async function batalkanTerakhir() {
  const b = baca<{ jenis: Jenis; id: string; tanggal: string; token: string; sampai: number }>(LS_BATAL);
  tulis(LS_BATAL, null);
  if (!b || b.sampai < Date.now()) return void toast.error("Waktu membatalkan sudah lewat. Gunakan Koreksi.");
  try {
    const h = await batalkanIsian(b);
    if (h.ok) toast(h.pesan); else toast.error(h.pesan);
  } catch {
    toast.error("Tidak dapat terhubung ke server. Isian belum dibatalkan.");
  }
}

/** Pilihan awal menurut jam: sebelum 13.00 Suhu Pagi, sesudahnya Suhu Siang; yang sudah diisi dilewati. */
function pilihAwal(data: DataForm, now: Date): { jenis: Jenis; sesi: Sesi } {
  const t = tanggalJakarta(now);
  const sesi: Sesi = menitJakarta(now) < 13 * 60 ? "pagi" : "siang";
  if (!data.suhu.some((r) => r.id === idSuhu(t, sesi))) return { jenis: "suhu", sesi };
  if (!data.kartu.some((r) => r.id === t)) return { jenis: "kartu", sesi };
  if (!data.keamanan.some((r) => r.id === idMinggu(t))) return { jenis: "keamanan", sesi };
  return { jenis: "suhu", sesi };
}

export function FormCek({ form, onTersimpan, onSelesai, onKotor }: {
  form: DataForm; onTersimpan: () => void; onSelesai: () => void; onKotor: (kotor: boolean) => void;
}) {
  const hariIni = tanggalJakarta(new Date(form.sekarang));
  const [data, setData] = useState(form);
  const [awal] = useState(() => pilihAwal(form, new Date(form.sekarang)));
  const [jenis, setJenis] = useState<Jenis>(awal.jenis);
  const [sesi, setSesi] = useState<Sesi>(awal.sesi);
  const [tanggal, setTanggal] = useState(hariIni);
  const [lainHari, setLainHari] = useState(false);
  const [petugas, setPetugas] = useState("");
  const [draf, setDraf] = useState<{ k: string; f: Isi }>({ k: "", f: kosong() });
  const f = draf.f;
  const setF: React.Dispatch<React.SetStateAction<Isi>> = useCallback((v) => setDraf((x) => ({ ...x, f: typeof v === "function" ? v(x.f) : v })), []);
  const [dipulihkan, setDipulihkan] = useState(false);
  const [koreksi, setKoreksi] = useState(false);
  const [yakin, setYakin] = useState(false);
  const [buka, setBuka] = useState(0);
  const [galat, setGalat] = useState<Record<string, string>>({});
  const [pesan, setPesan] = useState<string | null>(null);
  const [tersimpan, setTersimpan] = useState<{ waktu: string; label: string } | null>(null);
  const [mengirim, mulai] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const now = new Date();

  const libur = namaLibur(tanggal);
  const ada = {
    suhu: data.suhu.find((r) => r.id === idSuhu(tanggal, sesi)),
    kartu: data.kartu.find((r) => r.id === tanggal),
    keamanan: data.keamanan.find((r) => r.id === idMinggu(tanggal)),
  };
  const lama = ada[jenis];
  const slot = jenis === "keamanan" ? null : jenis === "suhu" ? sesi : "kartu";
  const status = slot ? statusSlot(tanggal, slot, !!lama, now) : null;
  const susulan = !!slot && !lama && lewatBatas(tanggal, slot, now);
  const kunci = kunciDraf(jenis, tanggal, sesi);
  const tampilForm = !libur && status !== "belum" && (!lama || koreksi);

  // Nama petugas diingat di perangkat ini.
  useEffect(() => {
    const p = baca<string>(LS_PETUGAS);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage hanya bisa dibaca setelah mount
    if (p) setPetugas(p);
  }, []);

  // Pulihkan draf saat jenis, tanggal, atau sesi berganti.
  useEffect(() => {
    const d = baca<Isi>(kunci);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage hanya bisa dibaca setelah mount
    setDraf({ k: kunci, f: d ? { ...kosong(), ...d } : kosong() });
    setDipulihkan(!!d);
    setKoreksi(false); setYakin(false); setBuka(0); setGalat({}); setPesan(null);
  }, [kunci]);

  // Simpan draf setiap ada perubahan.
  useEffect(() => { if (draf.k) tulis(draf.k, adaIsi(draf.f) ? draf.f : null); }, [draf]);
  useEffect(() => { onKotor(adaIsi(f) && !tersimpan); }, [f, tersimpan, onKotor]);

  // Layar berhasil menutup sendiri setelah 4 detik.
  useEffect(() => {
    if (!tersimpan) return;
    const t = setTimeout(onSelesai, 4000);
    return () => clearTimeout(t);
  }, [tersimpan, onSelesai]);

  const hapusGalat = (k: string) => setGalat((g) => (k in g ? Object.fromEntries(Object.entries(g).filter(([x]) => x !== k)) : g));
  const ubah = (p: Partial<Isi>, k?: string) => { setF((x) => ({ ...x, ...p })); setYakin(false); if (k) hapusGalat(k); };

  const input = useMemo(() => {
    const temuan = jenis !== "keamanan" && (jenis === "suhu" ? f.keterangan : f.catatanUmum).trim() ? { kategori: f.kategori || undefined, tingkat: f.tingkat || undefined } : {};
    const dasar = { tanggal, petugas: petugas.trim() || undefined, ...temuan, ...(koreksi ? { koreksi: { alasan: opsional(f.alasanKoreksi) } } : {}) };
    if (jenis === "suhu")
      return { jenis: "suhu", ...dasar, sesi, suhu: angka(f.suhu), kelembapan: angka(f.kelembapan), keterangan: opsional(f.keterangan), alasanSusulan: opsional(f.alasanSusulan) };
    if (jenis === "kartu")
      return {
        jenis: "kartu", ...dasar, items: f.items, catatan: Object.fromEntries(Object.entries(f.catatan).filter(([k, v]) => v?.trim() && f.items[k as KodeItem] === "masalah")),
        catatanUmum: opsional(f.catatanUmum), alasanSusulan: opsional(f.alasanSusulan),
        ups: f.beban || f.cadangan ? { bebanPersen: angka(f.beban), estimasiCadanganMenit: angka(f.cadangan) } : undefined,
      };
    return { jenis: "keamanan", ...dasar, items: f.kItems, catatan: Object.fromEntries(Object.entries(f.kCatatan).filter(([, v]) => v.trim())), catatanUmum: opsional(f.kUmum) };
  }, [f, jenis, tanggal, sesi, koreksi, petugas]);

  // Kartu Kontrol dan keamanan: tombol simpan aktif hanya jika semua item sudah dinilai dan item bermasalah bercatatan.
  const sisaKartu = KODE_ITEM.filter((k) => !f.items[k] || (f.items[k] === "masalah" && !f.catatan[k]?.trim())).length;
  const sisaKeamanan = KODE_KEAMANAN.filter((k) => !f.kItems[k] || (f.kItems[k] === "masalah" && !f.kCatatan[k]?.trim())).length;
  const sisa = jenis === "kartu" ? sisaKartu : jenis === "keamanan" ? sisaKeamanan : 0;

  function periksa(): Record<string, string> {
    const v = isianSchema.safeParse(input);
    const g: Record<string, string> = v.success ? {} : Object.fromEntries(v.error.issues.map((i) => [i.path.join("."), i.message]));
    if (susulan && !f.alasanSusulan.trim()) g.alasanSusulan = "Alasan susulan wajib diisi";
    if (koreksi && !f.alasanKoreksi.trim()) g["koreksi.alasan"] = "Alasan koreksi wajib diisi";
    return g;
  }
  const fokusGalat = () => requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-yakin]")?.focus());

  // Nilai kritis perlu dikonfirmasi sekali sebelum dikirim.
  const kritis = jenis === "suhu" ? [
    ...(parseDesimal(f.suhu) != null && levelSuhu(parseDesimal(f.suhu)!) === "kritis" ? [`Suhu ${f.suhu} °C`] : []),
    ...(parseDesimal(f.kelembapan) != null && levelKelembapan(parseDesimal(f.kelembapan)!) === "kritis" ? [`Kelembapan ${f.kelembapan}%`] : []),
  ] : [];

  function kirim(e: React.FormEvent) {
    e.preventDefault();
    if (mengirim || sisa) return;
    const g = periksa();
    setGalat(g);
    if (Object.keys(g).length) { setPesan("Periksa kembali isian yang ditandai."); fokusGalat(); return; }
    if (kritis.length && !yakin) { setYakin(true); setPesan(null); fokusGalat(); return; }
    setPesan(null);
    mulai(async () => {
      let h: HasilKirim;
      try {
        h = await kirimIsian(input);
      } catch {
        h = { ok: false, pesan: "Tidak dapat terhubung ke server. Data belum tersimpan; isian tetap ada sebagai draf di perangkat ini." };
      }
      if (!h.ok) {
        setPesan(h.pesan);
        setGalat(h.galat ?? {});
        // Diisi dari perangkat lain sementara form terbuka: muat ulang status supaya tombol Koreksi muncul.
        if (/sudah diisi/.test(h.pesan)) bukaForm().then((r) => r.ok && setData(r.form)).catch(() => {});
        return;
      }
      tulis(kunci, null);
      tulis(LS_PETUGAS, petugas.trim());
      if (h.token) tulis(LS_BATAL, { jenis: h.jenis, id: h.id, tanggal: h.tanggal, token: h.token, sampai: Date.now() + 30_000 });
      const ups = input.jenis === "kartu" && f.beban && f.cadangan ? { bebanPersen: Number(angka(f.beban)), estimasiCadanganMenit: Number(angka(f.cadangan)) } : null;
      setData((d) => h.jenis === "suhu"
        ? { ...d, suhu: [...d.suhu.filter((r) => r.id !== h.id), { id: h.id, sesi, waktu: h.waktu, suhu: angka(f.suhu)!, kelembapan: angka(f.kelembapan) ?? null }] }
        : h.jenis === "kartu" ? { ...d, kartu: [...d.kartu.filter((r) => r.id !== h.id), { id: h.id, waktu: h.waktu, items: f.items as Record<KodeItem, "normal" | "masalah">, ups }] }
        : { ...d, keamanan: [...d.keamanan, { id: h.id, waktu: h.waktu }] });
      const jam = fmtJam(h.waktu);
      toast.success(`${h.koreksi ? "Koreksi tersimpan" : "Tersimpan"} pukul ${jam}`, h.token
        ? { duration: 30_000, action: { label: "Batalkan", onClick: () => { batalkanTerakhir(); } } }
        : { duration: 4000 });
      setTersimpan({ waktu: jam, label: `${jenis === "suhu" ? `Suhu sesi ${SESI_INFO[sesi].label}` : JUDUL[jenis]}, ${fmtHari(tanggal)}` });
      onTersimpan();
    });
  }

  if (tersimpan) return <Berhasil {...tersimpan} lagi={() => { setTersimpan(null); setDraf({ k: kunci, f: kosong() }); setKoreksi(false); setYakin(false); }} selesai={onSelesai} />;

  const pilihJenis = (j: Jenis, s?: Sesi) => { setJenis(j); if (s) setSesi(s); if (!lainHari) setTanggal(hariIni); };
  const jamIsi = (w?: string) => (w ? fmtJam(w) : null);
  // Satu baris pilihan: apa yang mau diisi. Status tiap pilihan terlihat langsung.
  const keamananIni = data.keamanan.find((r) => r.id === idMinggu(hariIni));
  const pilihan: { label: string; Ikon: LucideIcon; ket: string; sudah: boolean; aktif: boolean; pilih: () => void }[] = [
    ...(["pagi", "siang"] as Sesi[]).map((s) => {
      const w = data.suhu.find((r) => r.id === idSuhu(hariIni, s))?.waktu;
      return { label: `Suhu ${SESI_INFO[s].label}`, Ikon: s === "pagi" ? Sunrise : Sun, sudah: !!w, aktif: jenis === "suhu" && sesi === s,
        ket: w ? `Sudah ${jamIsi(w)}` : namaLibur(hariIni) ? "Libur" : LABEL_SLOT[statusSlot(hariIni, s, false, now)], pilih: () => pilihJenis("suhu", s) };
    }),
    (() => {
      const w = data.kartu.find((r) => r.id === hariIni)?.waktu;
      return { label: "Kartu Kontrol", Ikon: ClipboardCheck, sudah: !!w, aktif: jenis === "kartu",
        ket: w ? `Sudah ${jamIsi(w)}` : namaLibur(hariIni) ? "Libur" : LABEL_SLOT[statusSlot(hariIni, "kartu", false, now)], pilih: () => pilihJenis("kartu") };
    })(),
    { label: "Keamanan", Ikon: ShieldCheck, sudah: !!keamananIni, aktif: jenis === "keamanan", ket: keamananIni ? `Sudah ${jamIsi(keamananIni.waktu)}` : "Mingguan", pilih: () => pilihJenis("keamanan") },
  ];

  return (
    <form ref={formRef} onSubmit={kirim} noValidate className="flex min-h-0 flex-1 flex-col">
      {/* Kolom jebakan untuk bot: tersembunyi dari orang dan pembaca layar. */}
      <input type="text" name="situs" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-6">
        <div role="radiogroup" aria-label="Yang akan diisi" className="grid grid-cols-4 gap-2 max-sm:grid-cols-2">
          {pilihan.map((c) => (
            <button key={c.label} type="button" role="radio" aria-checked={c.aktif} onClick={c.pilih}
              className="flex min-h-[4.5rem] flex-col items-start justify-between gap-1 rounded-2xl border border-line-2 bg-panel px-3.5 py-3 text-left transition-colors hover:bg-panel-2 aria-checked:border-brand aria-checked:bg-brand-soft aria-checked:ring-1 aria-checked:ring-brand-line">
              <c.Ikon className="size-5 text-ink-2" aria-hidden />
              <span className="block font-semibold leading-tight">{c.label}</span>
              <span className={`flex items-center gap-1 text-[0.8rem] ${c.sudah ? "text-ok" : "text-ink-2"}`}>
                {c.sudah ? <CircleCheck className="size-3.5" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}{c.ket}
              </span>
            </button>
          ))}
        </div>

        {/* Tanggal: hari ini terkunci; susulan lewat tautan. */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          {lainHari ? (
            <label className="flex items-center gap-2">
              <span className="font-medium">Tanggal</span>
              <Input type="date" value={tanggal} max={hariIni} min={geserHari(hariIni, -JADWAL.susulanMaksHari)} className="h-sentuh w-auto bg-bg"
                onChange={(e) => e.target.value && setTanggal(e.target.value)} aria-invalid={!!galat.tanggal} />
            </label>
          ) : (
            <p className="text-ink-2"><span className="font-medium text-ink">{fmtHari(tanggal)}</span> (hari ini)</p>
          )}
          {jenis !== "keamanan" && (
            <button type="button" className="inline-flex min-h-sentuh items-center gap-1.5 text-sm font-medium text-brand underline-offset-4 hover:underline"
              onClick={() => { setLainHari(!lainHari); setTanggal(hariIni); }}>
              <CalendarClock className="size-4" aria-hidden />{lainHari ? "Kembali ke hari ini" : "Isi susulan tanggal lain"}
            </button>
          )}
        </div>
        <Galat teks={galat.tanggal} />

        {libur && <Info>{libur}: hari libur. Tidak ada isian.</Info>}
        {!libur && status === "belum" && slot && <Info>Belum waktunya. Pengisian dibuka pukul {fmtJamMenit(jendela(slot).buka)} WIB.</Info>}

        {!libur && lama && !koreksi && (
          <div className="mt-5 rounded-xl border border-line-2 bg-panel-2 p-4">
            <p className="flex items-center gap-2 font-semibold">
              <CircleCheck className="size-5 text-ok" aria-hidden />
              {jenis === "suhu" ? `${SESI_INFO[sesi].label} sudah diisi pukul ${jamIsi(lama.waktu)}`
                : jenis === "kartu" ? `Kartu Kontrol sudah diisi pukul ${jamIsi(lama.waktu)}` : `Keamanan minggu ini sudah diisi pukul ${jamIsi(lama.waktu)}`}
              {jenis === "suhu" && ada.suhu && <span className="font-normal text-ink-2">({fmt1(ada.suhu.suhu)} °C)</span>}
            </p>
            {jenis !== "keamanan" && (
              <>
                <p className="mt-1 text-sm text-ink-2">Koreksi disimpan sebagai catatan baru beserta alasannya. Nilai lama tetap tercatat.</p>
                <button type="button" className="mt-3 min-h-sentuh rounded-xl border border-line-2 px-5 font-medium hover:border-brand-line" onClick={() => {
                  setKoreksi(true);
                  setF((x) => {
                    if (adaIsi(x)) return x; // draf koreksi yang belum terkirim dipertahankan
                    if (jenis === "suhu" && ada.suhu) return { ...kosong(), suhu: fmt1(ada.suhu.suhu), kelembapan: ada.suhu.kelembapan == null ? "" : String(ada.suhu.kelembapan) };
                    if (jenis === "kartu" && ada.kartu) return { ...kosong(), items: ada.kartu.items, beban: ada.kartu.ups ? String(ada.kartu.ups.bebanPersen) : "", cadangan: ada.kartu.ups ? String(ada.kartu.ups.estimasiCadanganMenit) : "" };
                    return x;
                  });
                }}>Koreksi</button>
              </>
            )}
          </div>
        )}

        {tampilForm && (
          <>
            {dipulihkan && <p className="mt-4 text-sm text-ink-2">Draf yang belum terkirim dipulihkan dari perangkat ini.</p>}
            {susulan && <p className="mt-4 text-sm font-medium text-ink-2">Lewat batas waktu: isian ditandai susulan dan perlu alasan.</p>}

            {jenis === "suhu" && <FormSuhu f={f} ubah={ubah} galat={galat} awal={{
              suhu: data.suhu.filter((r) => r.sesi === sesi).at(-1)?.suhu ?? 22,
              rh: data.suhu.filter((r) => r.sesi === sesi && r.kelembapan != null).at(-1)?.kelembapan ?? 50,
            }} />}
            {jenis === "kartu" && <FormKartu f={f} setF={setF} ubah={ubah} galat={galat} hapusGalat={hapusGalat} buka={buka} setBuka={setBuka} />}
            {jenis === "keamanan" && <FormKeamanan f={f} setF={setF} ubah={ubah} galat={galat} hapusGalat={hapusGalat} />}

            <div className="mt-5 grid gap-4">
              {susulan && <Teks id="alasanSusulan" label="Alasan susulan" wajib nilai={f.alasanSusulan} ubah={(v) => ubah({ alasanSusulan: v }, "alasanSusulan")} galat={galat.alasanSusulan} />}
              {koreksi && <Teks id="alasanKoreksi" label="Alasan koreksi" wajib nilai={f.alasanKoreksi} ubah={(v) => ubah({ alasanKoreksi: v }, "koreksi.alasan")} galat={galat["koreksi.alasan"]} />}
              <Petugas nilai={petugas} ubah={(v) => { setPetugas(v); hapusGalat("petugas"); }} galat={galat.petugas} />
            </div>
          </>
        )}
      </div>

      {tampilForm && (
        <footer className="shrink-0 border-t border-line bg-panel px-5 py-4 sm:px-6">
          <div role="alert" aria-live="assertive">
            {pesan && <Galat teks={pesan} />}
            {yakin && kritis.length > 0 && (
              <p data-yakin tabIndex={-1} className="mb-3 rounded-xl border border-crit/40 bg-crit-soft p-3 font-medium text-crit outline-none">
                {kritis.join(" dan ")} tergolong kritis. Sudah benar? Tekan simpan sekali lagi untuk mengirim, atau ubah nilainya.
              </p>
            )}
          </div>
          <div className="flex items-center justify-end gap-3">
            {sisa > 0 && <p className="mr-auto text-sm text-ink-2" aria-live="polite">{sisa} item belum lengkap</p>}
            <button type="submit" disabled={mengirim || sisa > 0} aria-busy={mengirim}
              className="flex min-h-sentuh min-w-[min(100%,16rem)] items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-brand-ink disabled:opacity-50 max-sm:flex-1">
              {mengirim && <Loader2 className="size-5 animate-spin" aria-hidden />}
              {mengirim ? "Menyimpan…" : yakin && kritis.length ? "Ya, simpan" : koreksi ? "Simpan koreksi"
                : jenis === "suhu" ? `Simpan suhu ${SESI_INFO[sesi].label.toLowerCase()}` : jenis === "kartu" ? "Simpan Kartu Kontrol" : "Simpan keamanan"}
            </button>
          </div>
        </footer>
      )}
    </form>
  );
}

function Berhasil({ waktu, label, lagi, selesai }: { waktu: string; label: string; lagi: () => void; selesai: () => void }) {
  const kurangi = useReducedMotion();
  return (
    <section className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center" aria-live="polite">
      <svg viewBox="0 0 52 52" className="size-16 text-brand" aria-hidden fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <motion.circle cx="26" cy="26" r="23" initial={{ pathLength: kurangi ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35 }} />
        <motion.path d="M15 27l7 7 15-16" initial={{ pathLength: kurangi ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3, delay: kurangi ? 0 : 0.3 }} />
      </svg>
      <h2 className="mt-4 text-2xl font-semibold">Tersimpan pukul {waktu}</h2>
      <p className="mt-1 text-ink-2">{label}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={lagi} className="min-h-sentuh rounded-xl border border-line-2 px-5 font-medium">Isi pemeriksaan lain</button>
        <button type="button" onClick={selesai} autoFocus className="min-h-sentuh rounded-xl bg-brand px-6 font-semibold text-brand-ink">Selesai</button>
      </div>
      <p className="mt-4 text-sm text-ink-3">Menutup sendiri dalam 4 detik.</p>
    </section>
  );
}

function Info({ children }: { children: React.ReactNode }) {
  return <p className="mt-5 rounded-xl border border-line-2 bg-panel-2 px-4 py-3 text-ink-2">{children}</p>;
}

type SubProps = { f: Isi; ubah: (p: Partial<Isi>, k?: string) => void; galat: Record<string, string> };

function FormSuhu({ f, ubah, galat, awal }: SubProps & { awal: { suhu: number; rh: number } }) {
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      <InputAngka id="suhu" label="Suhu" satuan="°C" langkah={0.1} awal={awal.suhu} min={10} max={45} autoFocus
        nilai={f.suhu} ubah={(v) => ubah({ suhu: v }, "suhu")} galat={galat.suhu} level={levelSuhu} />
      <InputAngka id="kelembapan" label="Kelembapan" satuan="%RH" langkah={1} awal={awal.rh} min={0} max={100} opsional
        nilai={f.kelembapan} ubah={(v) => ubah({ kelembapan: v }, "kelembapan")} galat={galat.kelembapan} level={levelKelembapan} />
      <div className="sm:col-span-2">
        <Lipat terisi={!!f.keterangan.trim()}>
          <Teks id="keterangan" label="Catatan" nilai={f.keterangan} ubah={(v) => ubah({ keterangan: v }, "keterangan")} galat={galat.keterangan} />
          {f.keterangan.trim() && <Temuan f={f} ubah={ubah} />}
        </Lipat>
      </div>
    </div>
  );
}

type SetF = React.Dispatch<React.SetStateAction<Isi>>;

/** Akordeon A–E: satu kelompok terbuka. Kelompok selesai otomatis membuka kelompok berikutnya. */
function FormKartu({ f, setF, ubah, galat, hapusGalat, buka, setBuka }: SubProps & { setF: SetF; hapusGalat: (k: string) => void; buka: number; setBuka: (n: number) => void }) {
  const selesai = (i: number) => KELOMPOK_KARTU[i].item.every(([c]) => f.items[c] && (f.items[c] === "normal" || f.catatan[c]?.trim()));
  const nSelesai = KELOMPOK_KARTU.filter((_, i) => selesai(i)).length;
  const lanjut = (i: number, items: Isi["items"]) => {
    if (KELOMPOK_KARTU[i].item.every(([c]) => items[c] === "normal")) {
      const berikut = KELOMPOK_KARTU.findIndex((g, j) => j > i && !g.item.every(([c]) => items[c]));
      if (berikut >= 0) setBuka(berikut);
    }
  };
  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-medium text-ink-2" aria-live="polite">{nSelesai} dari 5 kelompok selesai</p>
      <div className="divide-y divide-line rounded-xl border border-line-2">
        {KELOMPOK_KARTU.map((g, i) => {
          const terbuka = buka === i;
          const dinilai = g.item.filter(([c]) => f.items[c]).length;
          const salah = g.item.some(([c]) => galat[`items.${c}`] || galat[`catatan.${c}`]);
          return (
            <section key={g.kode}>
              <h3>
                <button type="button" aria-expanded={terbuka} aria-controls={`kel-${g.kode}`} onClick={() => setBuka(terbuka ? -1 : i)}
                  className="flex min-h-sentuh w-full items-center gap-3 px-4 py-2 text-left">
                  <span className="font-mono text-ink-2">{g.kode}</span>
                  <span className="min-w-0 flex-1 font-semibold">{g.judul}</span>
                  <span className={`text-sm ${salah ? "text-crit" : "text-ink-2"}`}>
                    {selesai(i) ? <span className="inline-flex items-center gap-1 text-ok"><CircleCheck className="size-4" aria-hidden />Selesai</span> : `${dinilai}/${g.item.length} dicek`}
                  </span>
                  <ChevronDown className={`size-5 text-ink-3 transition-transform ${terbuka ? "rotate-180" : ""}`} aria-hidden />
                </button>
              </h3>
              {terbuka && (
                <div id={`kel-${g.kode}`} className="px-4 pb-4">
                  <button type="button" className="min-h-sentuh rounded-xl border border-brand-line px-4 text-sm font-medium text-brand hover:bg-brand-soft"
                    onClick={() => {
                      // Hanya item yang belum dicek; item yang sudah ditandai bermasalah tidak diubah.
                      const items = { ...f.items };
                      for (const [c] of g.item) items[c] ??= "normal";
                      setF((x) => ({ ...x, items }));
                      g.item.forEach(([c]) => hapusGalat(`items.${c}`));
                      lanjut(i, items);
                    }}>Tandai kelompok ini normal</button>
                  <div className="divide-y divide-line">
                    {g.item.map(([kode, label]) => (
                      <div key={kode}>
                        <DuaPilihan nama={`items.${kode}`} kode={kode} label={label} nilai={f.items[kode]} opsi={["normal", "Normal", "masalah", "Bermasalah"]} galat={galat[`items.${kode}`]}
                          ubah={(v) => { const items = { ...f.items, [kode]: v }; setF((x) => ({ ...x, items })); hapusGalat(`items.${kode}`); lanjut(i, items); }} />
                        {f.items[kode] === "masalah" && (
                          <div className="pb-3">
                            <Teks id={`catatan-${kode}`} label={`Catatan ${kode}`} wajib nilai={f.catatan[kode] ?? ""} galat={galat[`catatan.${kode}`]}
                              ubah={(v) => { setF((x) => ({ ...x, catatan: { ...x.catatan, [kode]: v } })); hapusGalat(`catatan.${kode}`); }} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {g.kode === "D" && (
                    <div className="mt-3">
                      <p className="text-sm text-ink-2">Data UPS boleh dikosongkan. Jika diisi, isi keduanya.</p>
                      <div className="mt-2 grid gap-4 sm:grid-cols-2">
                        <InputAngka id="beban" label="Beban UPS" satuan="%" langkah={1} awal={45} min={0} max={100} opsional nilai={f.beban}
                          ubah={(v) => ubah({ beban: v }, "ups")} galat={galat["ups.bebanPersen"] ?? galat.ups} level={levelBeban} />
                        <InputAngka id="cadangan" label="Estimasi cadangan" satuan="menit" langkah={1} awal={50} min={0} max={1440} opsional nilai={f.cadangan}
                          ubah={(v) => ubah({ cadangan: v }, "ups")} galat={galat["ups.estimasiCadanganMenit"]} level={levelCadangan} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <Lipat terisi={!!f.catatanUmum.trim()}>
        <Teks id="catatanUmum" label="Catatan" nilai={f.catatanUmum} ubah={(v) => ubah({ catatanUmum: v })} />
        {f.catatanUmum.trim() && <Temuan f={f} ubah={ubah} />}
      </Lipat>
    </div>
  );
}

function FormKeamanan({ f, setF, ubah, galat, hapusGalat }: SubProps & { setF: SetF; hapusGalat: (k: string) => void }) {
  return (
    <div className="mt-5">
      <button type="button" className="min-h-sentuh rounded-xl border border-brand-line px-4 text-sm font-medium text-brand hover:bg-brand-soft"
        onClick={() => { setF((x) => { const kItems = { ...x.kItems }; for (const k of KODE_KEAMANAN) kItems[k] ??= "baik"; return { ...x, kItems }; }); KODE_KEAMANAN.forEach((k) => hapusGalat(`items.${k}`)); }}>
        Tandai semua baik
      </button>
      <div className="divide-y divide-line">
        {KODE_KEAMANAN.map((k) => (
          <div key={k}>
            <DuaPilihan nama={`k.${k}`} label={ITEM_KEAMANAN[k]} nilai={f.kItems[k]} opsi={["baik", "Baik", "masalah", "Bermasalah"]} galat={galat[`items.${k}`]}
              ubah={(v) => { setF((x) => ({ ...x, kItems: { ...x.kItems, [k]: v } })); hapusGalat(`items.${k}`); }} />
            {f.kItems[k] === "masalah" && (
              <div className="pb-3">
                <Teks id={`kcatatan-${k}`} label="Catatan" wajib nilai={f.kCatatan[k] ?? ""} galat={galat[`catatan.${k}`]}
                  ubah={(v) => { setF((x) => ({ ...x, kCatatan: { ...x.kCatatan, [k]: v } })); hapusGalat(`catatan.${k}`); }} />
              </div>
            )}
          </div>
        ))}
      </div>
      <Lipat terisi={!!f.kUmum.trim()}><Teks id="kUmum" label="Catatan umum" nilai={f.kUmum} ubah={(v) => ubah({ kUmum: v })} /></Lipat>
    </div>
  );
}

/** Kategori dan tingkat temuan: muncul setelah catatan ditulis. */
function Temuan({ f, ubah }: Pick<SubProps, "f" | "ubah">) {
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="font-medium">Kategori temuan <span className="font-normal text-ink-2">(boleh kosong)</span></span>
        <select value={f.kategori} onChange={(e) => ubah({ kategori: e.target.value })} className="mt-1.5 h-sentuh w-full rounded-md border border-line-2 bg-bg px-3">
          <option value="">Pilih kategori</option>
          {Object.entries(KATEGORI_TEMUAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <div>
        <span id="tingkat-l" className="block font-medium">Tingkat</span>
        <ToggleGroup type="single" variant="outline" value={f.tingkat} onValueChange={(v) => ubah({ tingkat: v })} aria-labelledby="tingkat-l" className="mt-1.5 w-full">
          {Object.entries(TINGKAT_TEMUAN).map(([k, v]) => (
            <ToggleGroupItem key={k} value={k} className="h-sentuh flex-1 data-[state=on]:bg-brand data-[state=on]:text-brand-ink">{v}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  );
}

/** Catatan disembunyikan dulu agar form singkat; terbuka otomatis jika sudah ada isinya (misalnya dari draf). */
function Lipat({ terisi, children }: { terisi: boolean; children: React.ReactNode }) {
  const [b, setB] = useState(false);
  if (!b && !terisi)
    return (
      <button type="button" onClick={() => setB(true)} className="mt-4 inline-flex min-h-sentuh items-center gap-1.5 rounded-xl px-1 text-sm font-medium text-brand hover:underline">
        <Plus className="size-4" aria-hidden />Tambah catatan
      </button>
    );
  return <div className="mt-4">{children}</div>;
}

/** Nama petugas: setelah diingat, cukup satu baris dengan tombol Ubah. */
function Petugas({ nilai, ubah, galat }: { nilai: string; ubah: (v: string) => void; galat?: string }) {
  const [edit, setEdit] = useState(false);
  if (nilai.trim() && !edit && !galat)
    return (
      <p className="flex min-h-sentuh items-center gap-2 rounded-xl bg-panel-2 px-4 text-ink-2">
        Petugas: <span className="font-semibold text-ink">{nilai}</span>
        <button type="button" onClick={() => setEdit(true)} className="ml-auto text-sm font-medium text-brand hover:underline">Ubah</button>
      </p>
    );
  return (
    <div>
      <label htmlFor="petugas" className="block font-medium">Nama petugas <span className="text-crit">(wajib)</span></label>
      <Input id="petugas" value={nilai} maxLength={60} autoComplete="name" onChange={(e) => ubah(e.target.value)}
        aria-invalid={!!galat} aria-describedby={galat ? "petugas-g" : "petugas-k"} aria-required className="mt-1.5 h-sentuh bg-bg" />
      {galat ? <Galat id="petugas-g" teks={galat} /> : <p id="petugas-k" className="mt-1 text-sm text-ink-3">Diingat di perangkat ini. Tidak tampil di dashboard.</p>}
    </div>
  );
}

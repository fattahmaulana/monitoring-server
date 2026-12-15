"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { kirimIsian, type HasilKirim } from "@/app/cek/actions";
import { StatusLevel, StatusSesi } from "@/components/status";
import { IkonKritis, IkonWaspada } from "@/components/ikon";
import { Bagian, DuaPilihan, Galat, InputAngka, PilihPetugas, Teks } from "@/components/cek/input";
import { IsiKartu, IsiKeamanan, IsiSuhu } from "@/components/cek/ringkasan-isi";
import { JADWAL } from "@/config/jadwal";
import { namaLibur } from "@/config/holidays";
import { ITEM_KEAMANAN, KELOMPOK_KARTU, KODE_ITEM, KODE_KEAMANAN, type KodeItem, type KodeKeamanan } from "@/config/kartu";
import { jendela, lewatBatas, statusSlot } from "@/lib/compliance";
import { isianSchema, PETUGAS, type Data, type KartuRecord, type KeamananRecord, type SuhuRecord } from "@/lib/schema";
import { levelBeban, levelCadangan, levelKelembapan, levelSuhu, masalahKartu, masalahSuhu } from "@/lib/status";
import { SESI, SESI_INFO, fmt1, fmtHari, fmtJamMenit, geserHari, idMinggu, idSuhu, namaHari, parseDesimal, tanggalJakarta, type Sesi } from "@/lib/time";

type Jenis = "suhu" | "kartu" | "keamanan";
type Isi = {
  petugas: string; suhu: string; kelembapan: string; keterangan: string;
  items: Partial<Record<KodeItem, "normal" | "masalah">>; catatan: Partial<Record<string, string>>; catatanUmum: string; beban: string; cadangan: string;
  kItems: Partial<Record<KodeKeamanan, "baik" | "masalah">>; kCatatan: Record<string, string>; kUmum: string;
  alasanSusulan: string; alasanKoreksi: string;
};
const kosong = (petugas = ""): Isi => ({
  petugas, suhu: "", kelembapan: "", keterangan: "", items: {}, catatan: {}, catatanUmum: "", beban: "", cadangan: "",
  kItems: {}, kCatatan: {}, kUmum: "", alasanSusulan: "", alasanKoreksi: "",
});
const angka = (s: string) => (s.trim() === "" ? undefined : (parseDesimal(s) ?? NaN));
const opsional = (s: string) => s.trim() || undefined;
const LANGKAH = KELOMPOK_KARTU.map((g) => g.kode);

/** Draf disimpan di perangkat ini supaya isian tidak hilang saat internet putus. PIN tidak pernah disimpan. */
const kunciDraf = (jenis: Jenis, tanggal: string, sesi: Sesi) => `rsdi-draf:${jenis}:${tanggal}${jenis === "suhu" ? `:${sesi}` : ""}`;
const bacaDraf = (k: string): Isi | null => { try { const s = localStorage.getItem(k); return s ? { ...kosong(), ...JSON.parse(s) } : null; } catch { return null; } };

export function FormCek({ data: awal, sekarang }: { data: Data; sekarang: string }) {
  const hariIni = tanggalJakarta(new Date(sekarang));
  const [data, setData] = useState(awal);
  const [tanggal, setTanggal] = useState(hariIni);
  const [sesi, setSesi] = useState<Sesi>(() => {
    const now = new Date(sekarang);
    const st = SESI.map((s) => statusSlot(hariIni, s, awal.suhu.some((r) => r.id === idSuhu(hariIni, s)), now));
    return SESI[st.indexOf("perlu")] ?? SESI[st.indexOf("terlewat")] ?? (st[1] === "belum" ? "pagi" : "siang");
  });
  const [jenis, setJenis] = useState<Jenis>("suhu");
  // Isian selalu disimpan bersama kunci drafnya, supaya isian lama tidak tertulis ke kunci baru.
  const [draf, setDraf] = useState<{ k: string; f: Isi }>({ k: "", f: kosong() });
  const f = draf.f;
  const setF: React.Dispatch<React.SetStateAction<Isi>> = useCallback(
    (v) => setDraf((x) => ({ ...x, f: typeof v === "function" ? v(x.f) : v })), []);
  const [dipulihkan, setDipulihkan] = useState(false);
  const [koreksi, setKoreksi] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [langkah, setLangkah] = useState(0);
  const [galat, setGalat] = useState<Record<string, string>>({});
  const [pesan, setPesan] = useState<{ teks: string; masukUlang?: boolean } | null>(null);
  const [tersimpan, setTersimpan] = useState<HasilKirim & { ok: true } | null>(null);
  const [mengirim, mulai] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const now = new Date();

  const libur = namaLibur(tanggal);
  const minggu = idMinggu(tanggal);
  const ada = {
    suhu: data.suhu.find((r) => r.id === idSuhu(tanggal, sesi)),
    kartu: data.kartu.find((r) => r.id === tanggal),
    keamanan: data.keamanan.find((r) => r.id === minggu),
  };
  const keamananJatuhTempo = !libur && !ada.keamanan;
  const tersedia: Jenis[] = keamananJatuhTempo ? ["suhu", "kartu", "keamanan"] : ["suhu", "kartu"];
  const jenisAktif = tersedia.includes(jenis) ? jenis : "suhu";
  const lama = ada[jenisAktif];
  const slot = jenisAktif === "keamanan" ? null : jenisAktif === "suhu" ? sesi : "kartu";
  const status = slot ? statusSlot(tanggal, slot, !!lama, now) : null;
  const susulan = !!slot && !lama && lewatBatas(tanggal, slot, now);
  const kunci = kunciDraf(jenisAktif, tanggal, sesi);

  // Pulihkan draf saat jenis, tanggal, atau sesi berganti. Nama petugas dipertahankan.
  useEffect(() => {
    const d = bacaDraf(kunci);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage hanya bisa dibaca setelah mount
    setDraf((x) => ({ k: kunci, f: d ?? kosong(x.f.petugas) }));
    setDipulihkan(!!d);
    setKoreksi(false); setKonfirmasi(false); setLangkah(0); setGalat({}); setPesan(null);
  }, [kunci]);

  // Simpan draf setiap ada perubahan (bukan untuk mode lihat).
  useEffect(() => {
    if (!draf.k) return;
    const kosongan = JSON.stringify({ ...draf.f, petugas: "" }) === JSON.stringify(kosong());
    try { if (kosongan) localStorage.removeItem(draf.k); else localStorage.setItem(draf.k, JSON.stringify(draf.f)); } catch { /* penyimpanan penuh: abaikan */ }
  }, [draf]);

  const hapusGalat = (k: string) => setGalat((g) => (k in g ? Object.fromEntries(Object.entries(g).filter(([x]) => x !== k)) : g));
  const ubah = (p: Partial<Isi>, k?: string) => { setF((x) => ({ ...x, ...p })); if (k) hapusGalat(k); };

  const input = useMemo(() => {
    const dasar = { tanggal, petugas: f.petugas || undefined, ...(koreksi ? { koreksi: { alasan: opsional(f.alasanKoreksi) } } : {}) };
    if (jenisAktif === "suhu")
      return { jenis: "suhu", ...dasar, sesi, suhu: angka(f.suhu), kelembapan: angka(f.kelembapan), keterangan: opsional(f.keterangan), alasanSusulan: opsional(f.alasanSusulan) };
    if (jenisAktif === "kartu")
      return {
        jenis: "kartu", ...dasar, items: f.items, catatan: Object.fromEntries(Object.entries(f.catatan).filter(([, v]) => v?.trim())),
        catatanUmum: opsional(f.catatanUmum), alasanSusulan: opsional(f.alasanSusulan),
        ups: f.beban || f.cadangan ? { bebanPersen: angka(f.beban), estimasiCadanganMenit: angka(f.cadangan) } : undefined,
      };
    return { jenis: "keamanan", ...dasar, items: f.kItems, catatan: Object.fromEntries(Object.entries(f.kCatatan).filter(([, v]) => v.trim())), catatanUmum: opsional(f.kUmum) };
  }, [f, jenisAktif, tanggal, sesi, koreksi]);

  function periksa(): Record<string, string> {
    const v = isianSchema.safeParse(input);
    const g: Record<string, string> = v.success ? {} : Object.fromEntries(v.error.issues.map((i) => [i.path.join("."), i.message]));
    if (susulan && !f.alasanSusulan.trim()) g.alasanSusulan = "Alasan susulan wajib diisi";
    if (koreksi && !f.alasanKoreksi.trim()) g["koreksi.alasan"] = "Alasan koreksi wajib diisi";
    return g;
  }

  const fokusGalat = () => requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-galat]")?.focus());

  function lanjutLangkah() {
    const kode = LANGKAH[langkah];
    const g = Object.fromEntries(Object.entries(periksa()).filter(([k]) => k === "petugas" || k.startsWith(`items.${kode}`) || k.startsWith(`catatan.${kode}`) || (kode === "D" && k.startsWith("ups"))));
    setGalat(g);
    if (Object.keys(g).length) { setPesan({ teks: "Lengkapi isian di langkah ini." }); fokusGalat(); return; }
    setPesan(null);
    setLangkah((l) => l + 1);
    window.scrollTo({ top: 0 });
  }

  function kirim(e: React.FormEvent) {
    e.preventDefault();
    if (mengirim) return; // cegah kirim ganda
    if (jenisAktif === "kartu" && langkah < LANGKAH.length - 1) return lanjutLangkah();
    const g = periksa();
    setGalat(g);
    if (Object.keys(g).length) {
      // Kembali ke langkah pertama yang belum lengkap.
      if (jenisAktif === "kartu") {
        const kode = LANGKAH.find((k) => Object.keys(g).some((x) => x.startsWith(`items.${k}`) || x.startsWith(`catatan.${k}`)));
        if (kode) setLangkah(LANGKAH.indexOf(kode));
      }
      setPesan({ teks: "Periksa kembali isian yang ditandai." });
      fokusGalat();
      return;
    }
    setPesan(null);
    mulai(async () => {
      let h: HasilKirim;
      try {
        h = await kirimIsian(input);
      } catch {
        h = { ok: false, pesan: "Tidak dapat terhubung ke server. Periksa sinyal atau Wi-Fi. Data belum tersimpan; isian disimpan sebagai draf di HP ini." };
      }
      if (!h.ok) {
        setPesan({ teks: h.pesan, masukUlang: h.masukUlang });
        setGalat(h.galat ?? {});
        return;
      }
      try { localStorage.removeItem(kunci); } catch { /* abaikan */ }
      setData((d) => h.jenis === "suhu" ? { ...d, suhu: [...d.suhu.filter((r) => r.id !== h.record.id), h.record] }
        : h.jenis === "kartu" ? { ...d, kartu: [...d.kartu.filter((r) => r.id !== h.record.id), h.record] }
        : { ...d, keamanan: [...d.keamanan, h.record] });
      setTersimpan(h);
      window.scrollTo({ top: 0 });
    });
  }

  if (tersimpan)
    return (
      <section className="py-6" aria-labelledby="judul-berhasil">
        <h1 id="judul-berhasil" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <StatusLevel level="normal" teks="" className="text-2xl" /> Tersimpan
        </h1>
        <p className="mt-1 text-ink-2">
          {tersimpan.jenis === "suhu" ? `Cek suhu sesi ${SESI_INFO[tersimpan.record.sesi].label}` : tersimpan.jenis === "kartu" ? "Kartu Kontrol" : "Ceklis keamanan mingguan"}, {fmtHari(tersimpan.record.tanggal)}
        </p>
        {tersimpan.jenis === "suhu" ? <IsiSuhu r={tersimpan.record} /> : tersimpan.jenis === "kartu" ? <IsiKartu r={tersimpan.record} /> : <IsiKeamanan r={tersimpan.record} />}
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/" className="flex min-h-touch items-center rounded-md bg-ink px-4 font-medium text-bg">Lihat dashboard</Link>
          <button type="button" onClick={() => { setTersimpan(null); setF(kosong(f.petugas)); setKoreksi(false); setLangkah(0); }}
            className="min-h-touch rounded-md border border-line-2 px-4 font-medium">Isi pemeriksaan lain</button>
        </div>
      </section>
    );

  const tampilForm = !libur && status !== "belum" && (!lama || koreksi);

  return (
    <form ref={formRef} onSubmit={kirim} noValidate className="py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Cek ruang server</h1>

      <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-3">
        <div>
          <label htmlFor="tanggal" className="block font-medium">Tanggal</label>
          <input id="tanggal" type="date" value={tanggal} max={hariIni} min={geserHari(hariIni, -JADWAL.susulanMaksHari)}
            onChange={(e) => e.target.value && setTanggal(e.target.value)} aria-invalid={!!galat.tanggal}
            className="mt-1.5 min-h-touch w-full rounded-md border border-line-2 bg-panel px-3" />
        </div>
        <p className="pb-2.5 text-ink-2">{namaHari(tanggal)}</p>
      </div>
      <Galat teks={galat.tanggal} />

      <div role="tablist" aria-label="Jenis pemeriksaan" className={`mt-4 grid gap-2 ${tersedia.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {tersedia.map((j) => (
          <button key={j} type="button" role="tab" aria-selected={jenisAktif === j} onClick={() => setJenis(j)}
            className="min-h-touch rounded-md border border-line-2 bg-panel px-2 py-2 text-sm font-semibold aria-selected:border-ink aria-selected:bg-ink aria-selected:text-bg">
            {j === "suhu" ? "Cek Suhu" : j === "kartu" ? "Kartu Kontrol" : "Keamanan mingguan"}
          </button>
        ))}
      </div>

      {jenisAktif === "suhu" && !libur && (
        <div role="radiogroup" aria-label="Sesi" className="mt-3 grid grid-cols-2 gap-2">
          {SESI.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={sesi === s} onClick={() => setSesi(s)}
              className="min-h-touch rounded-md border border-line-2 bg-panel px-3 py-2 text-left aria-checked:border-ink aria-checked:ring-1 aria-checked:ring-ink">
              <span className="block font-semibold">{SESI_INFO[s].label} <span className="font-normal text-ink-2">{SESI_INFO[s].jam}</span></span>
              <StatusSesi status={statusSlot(tanggal, s, data.suhu.some((r) => r.id === idSuhu(tanggal, s)), now)} className="text-xs" />
            </button>
          ))}
        </div>
      )}

      {libur && <Info>{libur}: hari libur. Tidak ada cek suhu dan Kartu Kontrol.</Info>}
      {!libur && status === "belum" && slot && <Info>Belum waktunya. Pengisian dibuka pukul {fmtJamMenit(jendela(slot).buka)} WIB.</Info>}

      {!libur && lama && !koreksi && (
        <section className="mt-6 border-t border-line pt-4" aria-labelledby="judul-ada">
          <h2 id="judul-ada" className="font-semibold">
            {jenisAktif === "suhu" ? `Sesi ${SESI_INFO[sesi].label} sudah diisi` : jenisAktif === "kartu" ? "Kartu Kontrol tanggal ini sudah diisi" : "Ceklis keamanan minggu ini sudah diisi"}
          </h2>
          {jenisAktif === "suhu" ? <IsiSuhu r={lama as SuhuRecord} /> : jenisAktif === "kartu" ? <IsiKartu r={lama as KartuRecord} /> : <IsiKeamanan r={lama as KeamananRecord} />}
          {jenisAktif !== "keamanan" && (konfirmasi ? (
            <div className="mt-4 border-l-[3px] border-warn-fill bg-warn-soft p-3" role="alertdialog" aria-labelledby="judul-konfirmasi">
              <p id="judul-konfirmasi" className="font-medium text-warn">Nilai lama tetap tercatat di riwayat koreksi bersama alasan Anda. Lanjutkan koreksi?</p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="min-h-touch rounded-md bg-ink px-4 font-medium text-bg" onClick={() => {
                  setKoreksi(true); setKonfirmasi(false);
                  if (jenisAktif === "suhu") { const r = lama as SuhuRecord; setF(() => ({ ...kosong(), petugas: f.petugas, suhu: fmt1(r.suhu), kelembapan: r.kelembapan === undefined ? "" : String(r.kelembapan), keterangan: r.keterangan ?? "" })); }
                  else { const r = lama as KartuRecord; setF(() => ({ ...kosong(), petugas: f.petugas, items: r.items, catatan: r.catatan, catatanUmum: r.catatanUmum ?? "", beban: r.ups ? String(r.ups.bebanPersen) : "", cadangan: r.ups ? String(r.ups.estimasiCadanganMenit) : "" })); }
                }}>Ya, koreksi</button>
                <button type="button" onClick={() => setKonfirmasi(false)} className="min-h-touch rounded-md border border-line-2 px-4 font-medium">Batal</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setKonfirmasi(true)} className="mt-4 min-h-touch rounded-md border border-ink px-4 font-medium">Koreksi data ini</button>
          ))}
        </section>
      )}

      {tampilForm && (
        <>
          {dipulihkan && <Info>Draf yang belum terkirim dipulihkan dari HP ini.</Info>}
          {koreksi && <Info>Mode koreksi. Nilai lama tetap tercatat beserta alasan.</Info>}
          {susulan && (
            <p className="mt-4 flex items-center gap-2 text-sm font-medium text-warn">
              <span className="rounded-sm border border-warn-fill px-1.5 text-xs">Susulan</span>
              Batas waktu sudah lewat. Isian akan ditandai susulan.
            </p>
          )}

          <Bagian judul="Petugas">
            <PilihPetugas daftar={PETUGAS} nilai={f.petugas} galat={galat.petugas} ubah={(v) => ubah({ petugas: v }, "petugas")} />
          </Bagian>

          {jenisAktif === "suhu" && <FormSuhu f={f} ubah={ubah} galat={galat} />}
          {jenisAktif === "kartu" && <FormKartu f={f} setF={setF} ubah={ubah} galat={galat} hapusGalat={hapusGalat} langkah={langkah} setLangkah={setLangkah} />}
          {jenisAktif === "keamanan" && <FormKeamanan f={f} setF={setF} ubah={ubah} galat={galat} hapusGalat={hapusGalat} />}

          {susulan && (jenisAktif !== "kartu" || langkah === LANGKAH.length - 1) && (
            <Bagian judul="Susulan">
              <Teks id="alasanSusulan" label="Alasan susulan" wajib nilai={f.alasanSusulan} ubah={(v) => ubah({ alasanSusulan: v }, "alasanSusulan")} galat={galat.alasanSusulan} />
            </Bagian>
          )}
          {koreksi && (jenisAktif !== "kartu" || langkah === LANGKAH.length - 1) && (
            <Bagian judul="Koreksi">
              <Teks id="alasanKoreksi" label="Alasan koreksi" wajib nilai={f.alasanKoreksi} ubah={(v) => ubah({ alasanKoreksi: v }, "koreksi.alasan")} galat={galat["koreksi.alasan"]} />
            </Bagian>
          )}

          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg px-4 py-3">
            <div className="mx-auto max-w-2xl">
              <div role="alert" aria-live="assertive">
                {pesan && (
                  <p className="mb-2 flex items-start gap-2 text-sm font-medium text-crit">
                    <IkonKritis className="mt-0.5 size-4 shrink-0" />
                    <span>{pesan.teks}{pesan.masukUlang && <> <Link href="/masuk?ke=/cek" className="underline">Masuk ulang</Link></>}</span>
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {jenisAktif === "kartu" && langkah > 0 && (
                  <button type="button" onClick={() => { setLangkah((l) => l - 1); setPesan(null); }} className="min-h-12 rounded-md border border-line-2 px-4 font-medium">Kembali</button>
                )}
                <button type="submit" disabled={mengirim} aria-busy={mengirim} className="min-h-12 flex-1 rounded-md bg-ink px-5 text-lg font-semibold text-bg disabled:opacity-60">
                  {mengirim ? "Menyimpan…"
                    : jenisAktif === "kartu" && langkah < LANGKAH.length - 1 ? `Lanjut ke ${LANGKAH[langkah + 1]}`
                    : koreksi ? "Simpan koreksi" : jenisAktif === "suhu" ? `Kirim cek sesi ${SESI_INFO[sesi].label}` : jenisAktif === "kartu" ? "Kirim Kartu Kontrol" : "Kirim ceklis keamanan"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </form>
  );
}

function Info({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-4 flex items-start gap-2 border-l-[3px] border-warn-fill bg-warn-soft px-3 py-2 text-sm font-medium text-warn">
      <IkonWaspada className="mt-0.5 size-4 shrink-0" /><span>{children}</span>
    </p>
  );
}

type SubProps = { f: Isi; ubah: (p: Partial<Isi>, k?: string) => void; galat: Record<string, string> };

function FormSuhu({ f, ubah, galat }: SubProps) {
  const s = parseDesimal(f.suhu), k = parseDesimal(f.kelembapan);
  const m = s == null ? [] : masalahSuhu({ suhu: s, kelembapan: k ?? undefined });
  return (
    <>
      <Bagian judul="Suhu dan kelembapan">
        <div className="grid grid-cols-2 gap-4">
          <InputAngka id="suhu" label="Suhu" satuan="°C" contoh="22,4" nilai={f.suhu} ubah={(v) => ubah({ suhu: v }, "suhu")} galat={galat.suhu} level={levelSuhu} />
          <InputAngka id="kelembapan" label="Kelembapan" satuan="%RH" contoh="50" opsional nilai={f.kelembapan} ubah={(v) => ubah({ kelembapan: v }, "kelembapan")} galat={galat.kelembapan} level={levelKelembapan} />
        </div>
      </Bagian>
      <Bagian judul="Keterangan">
        {m.length > 0 && <ul className="mb-2 space-y-0.5 text-sm">{m.map((x) => <li key={x.kunci}><StatusLevel level={x.level} teks={x.judul} /></li>)}</ul>}
        <Teks id="keterangan" label="Keterangan" nilai={f.keterangan} ubah={(v) => ubah({ keterangan: v }, "keterangan")} galat={galat.keterangan} />
      </Bagian>
    </>
  );
}

function FormKartu({ f, setF, ubah, galat, hapusGalat, langkah, setLangkah }: SubProps & {
  setF: React.Dispatch<React.SetStateAction<Isi>>; hapusGalat: (k: string) => void; langkah: number; setLangkah: (n: number) => void;
}) {
  const g = KELOMPOK_KARTU[langkah];
  const terisi = (kode: string) => KELOMPOK_KARTU.find((x) => x.kode === kode)!.item.every(([c]) => f.items[c]);
  const lengkap = KODE_ITEM.every((c) => f.items[c]);
  const m = lengkap ? masalahKartu({ items: f.items as Record<KodeItem, "normal" | "masalah">, ups: undefined }) : [];
  return (
    <>
      <nav aria-label="Langkah Kartu Kontrol" className="mt-6">
        <ol className="grid grid-cols-5 gap-1">
          {KELOMPOK_KARTU.map((x, i) => (
            <li key={x.kode}>
              <button type="button" onClick={() => i <= langkah && setLangkah(i)} aria-current={i === langkah ? "step" : undefined} disabled={i > langkah}
                className={`flex min-h-touch w-full flex-col items-center justify-center rounded-md border text-sm font-semibold ${i === langkah ? "border-ink bg-ink text-bg" : terisi(x.kode) ? "border-accent text-accent" : "border-line-2 text-ink-3"}`}>
                {x.kode}<span className="sr-only">. {x.judul}{terisi(x.kode) ? ", lengkap" : ""}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <Bagian judul={`${g.kode}. ${g.judul}`}>
        <div className="divide-y divide-line">
          {g.item.map(([kode, label]) => (
            <div key={kode}>
              <DuaPilihan nama={`items.${kode}`} kode={kode} label={label} nilai={f.items[kode]} opsi={["normal", "Normal", "masalah"]} galat={galat[`items.${kode}`]}
                ubah={(v) => { setF((x) => ({ ...x, items: { ...x.items, [kode]: v } })); hapusGalat(`items.${kode}`); }} />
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
          <div className="mt-4">
            <p className="text-sm text-ink-2">Data UPS boleh dikosongkan. Jika diisi, isi keduanya.</p>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <InputAngka id="beban" label="Beban UPS" satuan="%" contoh="45" opsional nilai={f.beban} ubah={(v) => ubah({ beban: v }, "ups")} galat={galat["ups.bebanPersen"] ?? galat.ups} level={levelBeban} />
              <InputAngka id="cadangan" label="Estimasi cadangan" satuan="menit" contoh="50" opsional nilai={f.cadangan} ubah={(v) => ubah({ cadangan: v }, "ups")} galat={galat["ups.estimasiCadanganMenit"]} level={levelCadangan} />
            </div>
          </div>
        )}
        {g.kode === "E" && (
          <div className="mt-4">
            {m.length > 0 && <ul className="mb-2 space-y-0.5 text-sm">{m.map((x) => <li key={x.kunci}><StatusLevel level={x.level} teks={x.judul} /></li>)}</ul>}
            <Teks id="catatanUmum" label="Catatan umum" nilai={f.catatanUmum} ubah={(v) => ubah({ catatanUmum: v })} />
          </div>
        )}
      </Bagian>
    </>
  );
}

function FormKeamanan({ f, setF, ubah, galat, hapusGalat }: SubProps & { setF: React.Dispatch<React.SetStateAction<Isi>>; hapusGalat: (k: string) => void }) {
  return (
    <Bagian judul="Ceklis keamanan mingguan">
      <div className="divide-y divide-line">
        {KODE_KEAMANAN.map((k) => (
          <div key={k}>
            <DuaPilihan nama={`k.${k}`} label={ITEM_KEAMANAN[k]} nilai={f.kItems[k]} opsi={["baik", "Baik", "masalah"]} galat={galat[`items.${k}`]}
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
      <div className="mt-4"><Teks id="kUmum" label="Catatan umum" nilai={f.kUmum} ubah={(v) => ubah({ kUmum: v })} /></div>
    </Bagian>
  );
}

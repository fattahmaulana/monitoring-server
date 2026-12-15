import type { KodeItem } from "@/config/kartu";
import { namaLibur } from "@/config/holidays";
import { kepatuhanHarian, statusSlot, type HariKepatuhan, type StatusSlot } from "@/lib/compliance";
import type { Data, KartuRecord, SuhuRecord } from "@/lib/schema";
import { levelDari, levelKelembapan, levelSuhu, terburuk, masalahKartu, masalahSuhu, urutMasalah, type Level, type Masalah } from "@/lib/status";
import { SESI, SESI_INFO, fmtTanggalPendek, fmtWaktu, geserHari, idMinggu, idSuhu, pada, seninDari, tanggalJakarta, waktuSesi, type Sesi } from "@/lib/time";
import { JADWAL } from "@/config/jadwal";

/**
 * Ringkasan PUBLIK untuk dashboard. Sengaja tanpa nama petugas, isi catatan,
 * dan detail keamanan: dashboard bisa dibuka tanpa PIN.
 */
export type Ringkasan = {
  dibuat: string;
  versi: string;
  hariIni: string;
  libur: string | null;
  dataContoh: boolean;
  suhu: { nilai: number; kelembapan: number | null; tanggal: string; sesi: Sesi; waktu: string; contoh: boolean } | null;
  suhuSebelumnya: { nilai: number; kelembapan: number | null } | null;
  level: Level;
  kalimat: string;
  masalah: Masalah[];
  dataLama: string | null;
  waktuDataTerakhir: string | null;
  sesiHariIni: { sesi: Sesi; status: StatusSlot; suhu: number | null; kelembapan: number | null; level: Level | null }[];
  kartuStatus: StatusSlot;
  kartu: { tanggal: string; hariIni: boolean; items: Record<KodeItem, "normal" | "masalah">; ups: KartuRecord["ups"] | null; contoh: boolean } | null;
  keamanan: "sudah" | "belum" | "libur";
  /** 8 minggu terakhir (lama ke baru): selesai atau belum saja, tanpa rincian item. */
  keamananMinggu: { senin: string; status: "sudah" | "belum" | "libur" }[];
  /** [waktu ms, suhu, kelembapan]; null = sesi terlewat (garis terputus). Hari libur tidak punya titik. */
  titik: [number, number | null, number | null][];
  /** [waktu ms, beban %, cadangan menit] dari Kartu Kontrol 30 hari, hanya yang diisi. */
  upsTitik: [number, number, number][];
  /** kode: kode item Kartu Kontrol, atau Suhu, RH, UPS. */
  kejadian: { id: string; kode: string; tanggal: string; waktu: string; judul: string; level: Level }[];
  kepatuhan: HariKepatuhan[];
};

const KODE_KEJADIAN: Record<string, string> = { suhu: "Suhu", kelembapan: "RH", cadangan: "UPS", beban: "UPS" };

const labelSesi = (r: { tanggal: string; sesi: Sesi }, hariIni: string) =>
  r.tanggal === hariIni ? `sesi ${SESI_INFO[r.sesi].label}` : `${fmtTanggalPendek(r.tanggal)}, sesi ${SESI_INFO[r.sesi].label}`;

/** Fungsi murni: mudah diuji dengan waktu tiruan (Minggu, 17 Agustus, ganti hari). */
export function ringkas(semua: Data, now: Date, versi = ""): Ringkasan {
  // Abaikan record setelah `now` (berguna saat menguji dengan waktu tiruan).
  const sudah = (r: { waktuInput: string }) => Date.parse(r.waktuInput) <= now.getTime();
  const d = { suhu: semua.suhu.filter(sudah), kartu: semua.kartu.filter(sudah), keamanan: semua.keamanan.filter(sudah) };
  const hariIni = tanggalJakarta(now);
  const dari = geserHari(hariIni, -364);
  const suhuById = new Map(d.suhu.map((r) => [r.id, r]));
  const kartuById = new Map(d.kartu.map((r) => [r.id, r]));

  const s = d.suhu.at(-1) ?? null;
  const sPrev = d.suhu.at(-2) ?? null;
  const k = d.kartu.at(-1) ?? null;

  // Masalah utama dan sejak kapan (mundur selama record sebelumnya punya masalah yang sama).
  const sejak = <T extends SuhuRecord | KartuRecord>(list: T[], fn: (r: T) => Masalah[], kunci: string) => {
    let awal = list.at(-1)!;
    for (let i = list.length - 2; i >= 0 && fn(list[i]).some((m) => m.kunci === kunci); i--) awal = list[i];
    return awal;
  };
  // Data contoh tidak pernah memicu peringatan: status hanya dari isian petugas.
  const asli = (r: { sumber: string }) => r.sumber !== "contoh";
  const mSuhu = s && asli(s) ? masalahSuhu(s) : [];
  const mKartu = k && asli(k) ? masalahKartu(k) : [];
  const masalah = urutMasalah([...mSuhu, ...mKartu]);
  const level = levelDari(masalah);

  let kalimat = s || k ? "Ruang server normal" : "Belum ada data pemeriksaan";
  if (masalah.length) {
    const utama = masalah[0];
    if (mSuhu.includes(utama)) kalimat = `${utama.judul} sejak ${labelSesi(sejak(d.suhu, masalahSuhu, utama.kunci), hariIni)}`;
    else {
      const awal = sejak(d.kartu, masalahKartu, utama.kunci);
      kalimat = `${utama.judul}${awal.tanggal === hariIni ? " hari ini" : ` sejak ${fmtTanggalPendek(awal.tanggal)}`}`;
    }
  }

  // Data dianggap lama jika sesi hari kerja terakhir yang sudah lewat batas masih kosong.
  // Hitung sesi kosong berturut-turut sampai ketemu sesi yang terisi.
  let terlewat = 0;
  outer: for (let i = 0; i < 60; i++) {
    const t = geserHari(hariIni, -i);
    if (namaLibur(t)) continue;
    for (const ss of [...SESI].reverse()) {
      if (pada(t, JADWAL.sesi[ss].batas) >= now) continue;
      // Berhenti di sesi terisi, atau jika ada isian yang lebih baru (misal sesi siang sudah diisi).
      if (suhuById.has(idSuhu(t, ss)) || (s && waktuSesi(s.tanggal, s.sesi) > waktuSesi(t, ss))) break outer;
      terlewat++;
    }
  }
  const dataLama = !terlewat ? null
    : !s ? "Belum ada isian pemeriksaan suhu dari petugas"
    : `Data sudah lama: ${terlewat >= 60 ? "lebih dari 30 hari" : `${terlewat} sesi`} tidak diisi${s ? `, isian terakhir ${fmtWaktu(s.waktuInput)}` : ""}`;
  if (dataLama && !masalah.length && s) kalimat = "Ruang server normal pada pemeriksaan terakhir";

  // Hari sebelum data pertama tidak dihitung terlewat (pemantauan belum dimulai).
  const mulai = [d.suhu[0]?.tanggal, d.kartu[0]?.tanggal].filter(Boolean).sort()[0] ?? hariIni;
  const titik: Ringkasan["titik"] = [];
  for (let t = mulai > dari ? mulai : dari; t <= hariIni; t = geserHari(t, 1))
    for (const ss of SESI) {
      const r = suhuById.get(idSuhu(t, ss));
      if (r) titik.push([waktuSesi(t, ss).getTime(), r.suhu, r.kelembapan ?? null]);
      else if (statusSlot(t, ss, false, now) === "terlewat") titik.push([waktuSesi(t, ss).getTime(), null, null]);
    }

  const batasUps = geserHari(hariIni, -29);
  const upsTitik: Ringkasan["upsTitik"] = d.kartu
    .filter((r) => r.tanggal >= batasUps && r.ups)
    .map((r) => [pada(r.tanggal, [9, 0]).getTime(), r.ups!.bebanPersen, r.ups!.estimasiCadanganMenit]);

  const kejadian: Ringkasan["kejadian"] = [
    ...d.suhu.filter(asli).flatMap((r) => masalahSuhu(r).map((m) => ({ id: `${r.id}-${m.kunci}`, t: r.waktuInput, tanggal: r.tanggal, waktu: fmtWaktu(r.waktuInput), judul: m.judul, level: m.level, kode: KODE_KEJADIAN[m.kunci] ?? m.kunci }))),
    ...d.kartu.filter(asli).flatMap((r) => masalahKartu(r).map((m) => ({ id: `${r.id}-${m.kunci}`, t: r.waktuInput, tanggal: r.tanggal, waktu: fmtWaktu(r.waktuInput), judul: m.judul, level: m.level, kode: KODE_KEJADIAN[m.kunci] ?? m.kunci }))),
  ].sort((a, b) => b.t.localeCompare(a.t)).slice(0, 12).map(({ id, kode, tanggal, waktu, judul, level }) => ({ id, kode, tanggal, waktu, judul, level }));

  const idKeamanan = new Set(d.keamanan.map((r) => r.id));
  const statusMinggu = (senin: string) => {
    if (idKeamanan.has(idMinggu(senin))) return "sudah" as const;
    for (let t = senin; t <= hariIni && t < geserHari(senin, 7); t = geserHari(t, 1)) if (!namaLibur(t)) return "belum" as const;
    return "libur" as const;
  };
  const senin = seninDari(hariIni);

  return {
    dibuat: now.toISOString(),
    versi,
    hariIni,
    libur: namaLibur(hariIni),
    dataContoh: d.suhu.some((r) => r.sumber === "contoh") || d.kartu.some((r) => r.sumber === "contoh"),
    suhu: s && { nilai: s.suhu, kelembapan: s.kelembapan ?? null, tanggal: s.tanggal, sesi: s.sesi, waktu: s.waktuInput, contoh: !asli(s) },
    suhuSebelumnya: sPrev && { nilai: sPrev.suhu, kelembapan: sPrev.kelembapan ?? null },
    level,
    kalimat,
    masalah,
    dataLama,
    waktuDataTerakhir: [s?.waktuInput, k?.waktuInput].filter(Boolean).sort().at(-1) ?? null,
    sesiHariIni: SESI.map((ss) => {
      const r = suhuById.get(idSuhu(hariIni, ss));
      return {
        sesi: ss, status: statusSlot(hariIni, ss, !!r, now), suhu: r?.suhu ?? null, kelembapan: r?.kelembapan ?? null,
        level: r ? terburuk([levelSuhu(r.suhu), r.kelembapan === undefined ? null : levelKelembapan(r.kelembapan)]) : null,
      };
    }),
    kartuStatus: statusSlot(hariIni, "kartu", kartuById.has(hariIni), now),
    kartu: k && { tanggal: k.tanggal, hariIni: k.tanggal === hariIni, items: k.items, ups: k.ups ?? null, contoh: !asli(k) },
    keamanan: statusMinggu(senin),
    keamananMinggu: Array.from({ length: 8 }, (_, i) => geserHari(senin, (i - 7) * 7)).map((m) => ({ senin: m, status: statusMinggu(m) })),
    titik,
    upsTitik,
    kejadian,
    kepatuhan: kepatuhanHarian(dari, hariIni, { suhu: new Set(suhuById.keys()), kartu: new Set(kartuById.keys()) }, now)
      .map((h) => (h.tanggal < mulai && !h.libur ? { ...h, wajib: 0, terisi: 0, terlewat: [] } : h)),
  };
}

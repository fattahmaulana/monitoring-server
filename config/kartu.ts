// 18 item Kartu Kontrol Server dan Jaringan, sesuai formulir kertas RSDI Kendal.
export const KELOMPOK_KARTU = [
  { kode: "A", judul: "Semua Server", item: [
    ["A1", "Server hidup sesuai jam operasional"],
    ["A2", "Tidak ada lampu indikator warning yang hidup"],
    ["A3", "Tidak ada warning atau error di Event Viewer (application, security, system)"],
    ["A4", "Kapasitas harddisk memadai"],
  ] },
  { kode: "B", judul: "Switch Hub, Router, dan Internet", item: [
    ["B1", "Kabel LAN terpasang rapi ke switch dan router"],
    ["B2", "Switch menyala normal"],
    ["B3", "Router menyala normal"],
    ["B4", "Modem sumber internet menyala normal"],
    ["B5", "Router dapat diakses melalui aplikasi"],
  ] },
  { kode: "C", judul: "Aplikasi dan Backup Database", item: [
    ["C1", "SIMRS dapat dibuka normal"],
    ["C2", "Auto backup database bekerja baik"],
    ["C3", "Server dapat mengakses internet"],
    ["C4", "Semua aplikasi di server dapat diakses"],
  ] },
  { kode: "D", judul: "UPS dan Stabilizer", item: [
    ["D1", "Lampu indikator UPS normal"],
    ["D2", "UPS bertahan lebih dari 30 menit"],
    ["D3", "Lampu indikator stabilizer normal"],
  ] },
  { kode: "E", judul: "Kelistrikan dan AC", item: [
    ["E1", "Semua perangkat di ruang server menyala baik"],
    ["E2", "AC bekerja baik"],
  ] },
] as const;

export type KodeItem = (typeof KELOMPOK_KARTU)[number]["item"][number][0];
const SEMUA_ITEM = (KELOMPOK_KARTU as readonly { item: readonly (readonly [KodeItem, string])[] }[]).flatMap((k) => k.item);
export const KODE_ITEM = SEMUA_ITEM.map((i) => i[0]);
export const LABEL_ITEM = Object.fromEntries(SEMUA_ITEM) as Record<KodeItem, string>;

/** Nama pendek item untuk dashboard TV; nama lengkap tetap dipakai di form, riwayat, dan laporan. */
export const SINGKAT_ITEM: Record<KodeItem, string> = {
  A1: "Server hidup", A2: "Lampu warning", A3: "Event Viewer", A4: "Harddisk",
  B1: "Kabel LAN", B2: "Switch", B3: "Router", B4: "Modem", B5: "Akses router",
  C1: "SIMRS", C2: "Auto backup", C3: "Internet server", C4: "Aplikasi",
  D1: "Lampu UPS", D2: "UPS > 30 menit", D3: "Stabilizer",
  E1: "Perangkat menyala", E2: "AC",
};

/** Item yang tampil di panel perangkat dashboard. */
export const ITEM_PERANGKAT = ["D1", "D2", "D3", "E2", "C1", "C2"] as const satisfies readonly KodeItem[];

export const ITEM_KEAMANAN = {
  pintuTerkunci: "Pintu terkunci",
  rakTerkunci: "Rak terkunci",
  stikerTerpasang: "Stiker \"Akses Terbatas\" terpasang",
  cctvBerfungsi: "CCTV berfungsi",
  atasRakBersih: "Atas rak bersih",
} as const;
export type KodeKeamanan = keyof typeof ITEM_KEAMANAN;
export const KODE_KEAMANAN = Object.keys(ITEM_KEAMANAN) as KodeKeamanan[];

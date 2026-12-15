// Kategori dan tingkat temuan pada catatan petugas.
export const KATEGORI_TEMUAN = {
  "suhu-ac": "Suhu dan AC",
  kelembapan: "Kelembapan",
  "listrik-ups": "Listrik dan UPS",
  jaringan: "Jaringan",
  server: "Server",
  "aplikasi-backup": "Aplikasi dan backup",
  "kebersihan-keamanan": "Kebersihan dan keamanan",
  lainnya: "Lainnya",
} as const;
export type KategoriTemuan = keyof typeof KATEGORI_TEMUAN;
export const KODE_KATEGORI = Object.keys(KATEGORI_TEMUAN) as [KategoriTemuan, ...KategoriTemuan[]];

export const TINGKAT_TEMUAN = { info: "Info", tindak: "Perlu tindak lanjut" } as const;
export type TingkatTemuan = keyof typeof TINGKAT_TEMUAN;

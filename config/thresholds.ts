// Ubah angka di sini untuk menyesuaikan batas. Sisi normal selalu inklusif.
export const AMBANG = {
  suhu: { normal: [18, 27], waspada: [15, 32] }, // di luar rentang waspada = kritis
  kelembapan: { normal: [40, 60], waspada: [30, 70] },
  cadanganUps: { waspadaDiBawah: 30, kritisDiBawah: 15 }, // menit
  beban: { waspadaDiAtas: 70, kritisDiAtas: 85 }, // persen
} as const;

/** Item Kartu Kontrol yang langsung kritis jika bermasalah. Item lain: waspada. */
export const ITEM_KRITIS = ["A1", "C1"] as const;

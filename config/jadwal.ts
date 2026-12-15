// Jadwal pemeriksaan. Jam dalam WIB, format [jam, menit].
export const JADWAL = {
  sesi: {
    pagi: { label: "Pagi", jam: [8, 0], buka: [7, 0], batas: [11, 0] },
    siang: { label: "Siang", jam: [13, 0], buka: [12, 0], batas: [16, 0] },
  },
  kartu: { buka: [7, 0], batas: [15, 0] },
  /** Hari kerja: 1 = Senin ... 6 = Sabtu. Minggu (0) dan tanggal di data/holidays.json libur. */
  hariKerja: [1, 2, 3, 4, 5, 6],
  /** Isian susulan boleh untuk tanggal paling lama sekian hari ke belakang. */
  susulanMaksHari: 31,
} as const;

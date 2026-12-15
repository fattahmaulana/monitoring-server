import { AMBANG } from "@/config/thresholds";

export type Seri = { nama: string; satuan: string; normal: readonly number[]; domain: [number, number]; ticks: number[]; naikBuruk?: boolean };
const urut = (a: readonly number[], b: readonly number[]) => [...a, ...b].sort((x, y) => x - y);
export const SUHU: Seri = { nama: "Suhu", satuan: " °C", normal: AMBANG.suhu.normal, domain: [12, 35], ticks: urut(AMBANG.suhu.normal, AMBANG.suhu.waspada) };
export const KELEMBAPAN: Seri = { nama: "Kelembapan", satuan: "%", normal: AMBANG.kelembapan.normal, domain: [25, 75], ticks: urut(AMBANG.kelembapan.normal, AMBANG.kelembapan.waspada) };
export const CADANGAN: Seri = { nama: "Estimasi cadangan UPS", satuan: " menit", normal: [AMBANG.cadanganUps.waspadaDiBawah, 1440], domain: [0, 90], ticks: [AMBANG.cadanganUps.kritisDiBawah, AMBANG.cadanganUps.waspadaDiBawah, 60, 90] };

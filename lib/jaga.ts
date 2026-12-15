// Pengaman form tanpa PIN. Fungsi murni supaya mudah diuji.

export const BATAS = { perMenit: 10, perJam: 60, perHari: 40, bodiByte: 8 * 1024, batalDetik: 30 } as const;

// shortcut: hitungan per IP disimpan di memori satu instance server (hilang saat restart, tidak dibagi antar instance
// Vercel). Cukup untuk menghambat spam dari satu perangkat; jika perlu batas bersama, simpan hitungan di Blob.
const jejak = new Map<string, number[]>();

/** Catat satu permintaan. Kembalikan pesan penolakan, atau null jika boleh. */
export function batasIp(ip: string, now = Date.now()): string | null {
  const t = (jejak.get(ip) ?? []).filter((x) => x > now - 3_600_000);
  if (t.filter((x) => x > now - 60_000).length >= BATAS.perMenit) return "Terlalu banyak kiriman dalam satu menit. Tunggu sebentar, lalu coba lagi.";
  if (t.length >= BATAS.perJam) return "Terlalu banyak kiriman dalam satu jam. Coba lagi nanti.";
  t.push(now);
  jejak.set(ip, t);
  return null;
}

/** Origin wajib ada dan sama dengan host halaman. Next.js sendiri melewatkan pemeriksaan jika Origin kosong. */
export function asalSah(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

/** FORM_ALLOWED_IPS kosong = semua IP boleh. */
export function ipDiizinkan(ip: string, daftar = process.env.FORM_ALLOWED_IPS): boolean {
  const izin = (daftar ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return !izin.length || izin.includes(ip);
}

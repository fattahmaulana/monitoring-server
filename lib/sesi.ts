import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Tidak memakai "server-only" karena file ini juga dipakai proxy.ts.
export const COOKIE_SESI = "rsdi_sesi";
export const UMUR_SESI_DETIK = 12 * 3600;

// Kunci diturunkan dari CHECK_PIN: mengganti PIN otomatis mengakhiri semua sesi lama.
const kunci = () => createHash("sha256").update("rsdi-sesi|" + (process.env.CHECK_PIN ?? "")).digest();
const tanda = (exp: string) => createHmac("sha256", kunci()).update(exp).digest("base64url");
const sama = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export function buatToken(now = Date.now()) {
  const exp = String(Math.floor(now / 1000) + UMUR_SESI_DETIK);
  return `${exp}.${tanda(exp)}`;
}

export function tokenValid(token: string | undefined, now = Date.now()) {
  if (!token || !process.env.CHECK_PIN) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) * 1000 < now) return false;
  return sama(tanda(exp), sig);
}

export const pinCocok = (pin: string) => !!process.env.CHECK_PIN && sama(pin, process.env.CHECK_PIN);

// shortcut: hitungan PIN salah disimpan di memori per instance server. Cukup untuk menghambat
// tebakan dari satu perangkat; jika perlu batas global, simpan hitungan di penyimpanan bersama.
const MAKS_GAGAL = 5;
const KUNCI_MS = 15 * 60_000;
const gagal = new Map<string, { n: number; sampai: number }>();

/** null jika boleh mencoba; selain itu waktu (ms) sampai kunci dibuka. */
export const terkunci = (ip: string, now = Date.now()) => {
  const c = gagal.get(ip);
  return c && c.sampai > now ? c.sampai : null;
};
export function catatGagal(ip: string, now = Date.now()) {
  const c = gagal.get(ip) ?? { n: 0, sampai: 0 };
  c.n++;
  if (c.n >= MAKS_GAGAL) Object.assign(c, { n: 0, sampai: now + KUNCI_MS });
  gagal.set(ip, c);
  return { sisa: MAKS_GAGAL - c.n, dikunci: c.sampai > now };
}
export const hapusGagal = (ip: string) => gagal.delete(ip);

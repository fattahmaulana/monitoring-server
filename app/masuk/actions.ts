"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESI, UMUR_SESI_DETIK, buatToken, catatGagal, hapusGagal, pinCocok, terkunci } from "@/lib/sesi";
import { fmtJam } from "@/lib/time";

const tujuanAman = (ke: unknown) => (typeof ke === "string" && /^\/(cek|riwayat|laporan)(\/|\?|$)/.test(ke) ? ke : "/cek");

export async function masuk(_: string | null, form: FormData): Promise<string | null> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "lokal";
  const kunci = terkunci(ip);
  if (kunci) return `Terlalu banyak PIN salah. Coba lagi setelah pukul ${fmtJam(new Date(kunci))} WIB.`;
  if (!process.env.CHECK_PIN) return "PIN petugas belum diatur di server (CHECK_PIN). Hubungi pengelola aplikasi.";
  const pin = form.get("pin");
  if (typeof pin !== "string" || !pinCocok(pin)) {
    const { sisa, dikunci } = catatGagal(ip);
    await new Promise((r) => setTimeout(r, 600)); // perlambat tebakan beruntun
    return dikunci ? "PIN salah 5 kali. Masuk dikunci 15 menit." : `PIN salah. Sisa ${sisa} percobaan.`;
  }
  hapusGagal(ip);
  (await cookies()).set(COOKIE_SESI, buatToken(), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: UMUR_SESI_DETIK,
  });
  redirect(tujuanAman(form.get("ke")));
}

export async function keluar() {
  (await cookies()).delete(COOKIE_SESI);
  redirect("/");
}

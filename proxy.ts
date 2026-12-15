import { NextResponse, type NextRequest } from "next/server";

/** Hanya ada satu halaman: "/". Semua path lain (termasuk /cek, /riwayat, /laporan, /tv) diarahkan ke sana. */
export function proxy(req: NextRequest) {
  return NextResponse.redirect(new URL("/", req.url));
}

// Kecualikan "/", API, aset Next.js, dan berkas di public/.
export const config = { matcher: ["/((?!api/|_next/|sw\\.js$|robots\\.txt$|favicon\\.ico$|icon\\.svg$|logo-rsdi\\.png$).+)"] };

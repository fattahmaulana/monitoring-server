import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESI, tokenValid } from "@/lib/sesi";

/** Halaman petugas wajib sesi PIN. Dashboard "/" tetap publik. */
export function proxy(req: NextRequest) {
  if (tokenValid(req.cookies.get(COOKIE_SESI)?.value)) return NextResponse.next();
  if (req.method !== "GET") return new NextResponse("Sesi berakhir. Masuk ulang dengan PIN.", { status: 401 });
  const ke = req.nextUrl.pathname + req.nextUrl.search;
  return NextResponse.redirect(new URL(`/masuk?ke=${encodeURIComponent(ke)}`, req.url));
}

export const config = { matcher: ["/cek/:path*", "/riwayat/:path*", "/laporan/:path*"] };

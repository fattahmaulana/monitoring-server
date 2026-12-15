import { connection, type NextRequest } from "next/server";
import { getRingkasan, waktuUji } from "@/lib/ringkasan-server";

/** Dipanggil dashboard tiap 60 detik. Membaca dari cache server; tidak memicu operasi Blob. */
export async function GET(req: NextRequest) {
  await connection();
  try {
    return Response.json(await getRingkasan(waktuUji(req.nextUrl.searchParams.get("simulasi"))), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Data tidak dapat dimuat" }, { status: 503 });
  }
}

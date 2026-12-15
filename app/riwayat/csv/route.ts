import { connection, type NextRequest } from "next/server";
import { sesiValid } from "@/lib/sesi-server";
import { bacaFilter, barisRiwayat, keCsv } from "@/lib/riwayat";
import { getData } from "@/lib/storage";
import { tanggalJakarta } from "@/lib/time";

/** Ekspor CSV sesuai filter. Data contoh tidak pernah ikut. */
export async function GET(req: NextRequest) {
  await connection();
  if (!(await sesiValid())) return new Response("Sesi berakhir. Masuk ulang dengan PIN.", { status: 401 });
  const f = bacaFilter(Object.fromEntries(req.nextUrl.searchParams), tanggalJakarta());
  try {
    const csv = keCsv(barisRiwayat(await getData(f.dari, f.sampai, { tanpaContoh: true }), f));
    return new Response(csv, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ruang-server-${f.dari}_${f.sampai}.csv"`, "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error(e);
    return new Response("Penyimpanan tidak dapat dihubungi. CSV belum dibuat; coba lagi.", { status: 503 });
  }
}

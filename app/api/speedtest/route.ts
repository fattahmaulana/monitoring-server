import { connection, type NextRequest } from "next/server";

const MAKS = 2_000_000; // 2 MB per uji
const POTONG = 65_536; // batas getRandomValues per panggilan

/**
 * Bahan uji kecepatan unduh dari browser dashboard ke server ini.
 * Byte acak (tidak bisa dikompresi) supaya hasil tidak palsu. Tidak membaca atau menulis data apa pun.
 * shortcut: tanpa batas per IP; ukuran tetap ≤2 MB. Tambah batas jika alamat ini disalahgunakan.
 */
export async function GET(req: NextRequest) {
  await connection();
  const b = Math.min(MAKS, Math.max(0, Math.floor(Number(req.nextUrl.searchParams.get("b")) || 0)));
  const isi = new Uint8Array(b);
  for (let i = 0; i < b; i += POTONG) crypto.getRandomValues(isi.subarray(i, Math.min(i + POTONG, b)));
  return new Response(isi, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

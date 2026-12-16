import "server-only";
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";
import { cacheLife, cacheTag } from "next/cache";
import { dataKosong, dataSchema, type Data } from "@/lib/schema";
import { seedAktif, seedData } from "@/lib/seed";
import { SESI, daftarBulan } from "@/lib/time";

export const tagBulan = (ym: string) => `checks-${ym}`;
const pathBulan = (ym: string) => `checks/${ym}.json`;

export class KonflikError extends Error {}

/** Lapisan paling bawah: baca/tulis satu file. Blob di produksi, memori untuk development. */
export interface Backend {
  read(path: string): Promise<{ text: string; etag: string } | null>;
  /** etag null = buat file baru, gagal jika sudah ada. Lempar KonflikError jika ETag tidak cocok. */
  write(path: string, text: string, etag: string | null): Promise<void>;
}

const blobBackend: Backend = {
  async read(path) {
    // useCache:false = selalu dari origin. Cache diatur oleh loadMonth.
    // ETag untuk ifMatch diambil dari head() (API Blob), bukan header HTTP get():
    // format keduanya bisa beda (weak ETag) dan put() selalu menolaknya sebagai konflik.
    let meta;
    try { meta = await head(path); } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
    const r = await get(path, { access: "private", useCache: false });
    if (!r || r.statusCode !== 200) return null;
    return { text: await new Response(r.stream).text(), etag: meta.etag };
  },
  async write(path, text, etag) {
    try {
      await put(path, text, {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: etag !== null,
        ifMatch: etag ?? undefined,
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError || /already exists/i.test(String(e))) throw new KonflikError();
      throw e;
    }
  },
};

export function memoryBackend(): Backend {
  const files = new Map<string, { text: string; etag: string }>();
  let n = 0;
  return {
    async read(path) { return files.get(path) ?? null; },
    async write(path, text, etag) {
      if ((files.get(path)?.etag ?? null) !== etag) throw new KonflikError();
      files.set(path, { text, etag: `m${++n}` });
    },
  };
}

const tanpaBlob: Backend = {
  async read() { return null; },
  async write() { throw new Error("Penyimpanan belum dikonfigurasi: hubungkan Blob store di Vercel."); },
};

const g = globalThis as unknown as { __memBackend?: Backend };
function backend(): Backend {
  // Vercel Blob baru memakai OIDC: BLOB_STORE_ID + token OIDC runtime, tanpa BLOB_READ_WRITE_TOKEN.
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return blobBackend;
  // Di Vercel tanpa Blob: dashboard tetap jalan (data contoh saja), tetapi setiap kiriman form gagal dengan pesan jelas.
  if (process.env.VERCEL) return tanpaBlob;
  // shortcut: data hilang saat server lokal restart; hanya untuk development tanpa Blob.
  return (g.__memBackend ??= memoryBackend());
}

async function readMonth(b: Backend, ym: string) {
  const r = await b.read(pathBulan(ym));
  if (!r) return { data: dataKosong(), etag: null };
  return { data: dataSchema.parse(JSON.parse(r.text)), etag: r.etag };
}

/** Bacaan ber-cache. Hanya dibaca ulang dari Blob setelah updateTag(tagBulan(ym)). */
export async function loadMonth(ym: string): Promise<Data> {
  "use cache: remote";
  cacheLife("max");
  cacheTag(tagBulan(ym));
  return (await readMonth(backend(), ym)).data;
}

/**
 * Ubah satu file bulanan: baca versi terbaru tanpa cache, terapkan perubahan, tulis dengan ifMatch.
 * Ulangi maksimal 3 kali jika ada penulis lain di antara baca dan tulis.
 * `ubah` boleh melempar error (misalnya data sudah ada); error itu diteruskan apa adanya.
 */
export async function ubahBulan(ym: string, ubah: (d: Data) => Data, b: Backend = backend()) {
  for (let i = 0; i < 3; i++) {
    const { data, etag } = await readMonth(b, ym);
    try {
      await b.write(pathBulan(ym), JSON.stringify(dataSchema.parse(ubah(data))), etag);
      return;
    } catch (e) {
      if (!(e instanceof KonflikError)) throw e;
    }
  }
  throw new KonflikError("Data sedang diubah bersamaan. Coba kirim lagi.");
}

/** Gabungkan beberapa sumber; sumber belakangan menang jika id sama. Hasil urut kronologis. */
export function gabung(sumber: Data[], dari: string, sampai: string): Data {
  function pilih<T extends { id: string; tanggal: string; sesi?: string }>(list: T[][]): T[] {
    const m = new Map<string, T>();
    for (const l of list) for (const r of l) if (r.tanggal >= dari && r.tanggal <= sampai) m.set(r.id, r);
    const kunci = (r: T) => r.tanggal + (r.sesi ? SESI.indexOf(r.sesi as never) : "");
    return [...m.values()].sort((a, b) => kunci(a).localeCompare(kunci(b)));
  }
  return { suhu: pilih(sumber.map((d) => d.suhu)), kartu: pilih(sumber.map((d) => d.kartu)), keamanan: pilih(sumber.map((d) => d.keamanan)) };
}

/**
 * Semua record pada rentang tanggal (inklusif). Data contoh ikut jika DEMO_MODE tidak "false"
 * dan `tanpaContoh` tidak diminta. Record dari Blob menang jika id sama.
 */
export async function getData(dari: string, sampai: string, opts: { tanpaContoh?: boolean } = {}): Promise<Data> {
  const blob = await Promise.all(daftarBulan(dari, sampai).map(loadMonth));
  if (!seedAktif() || opts.tanpaContoh) return gabung(blob, dari, sampai);
  // Data contoh yang jamnya belum tiba (misal sesi siang besok) belum ditampilkan.
  const kini = Date.now(), sudah = (r: { waktuInput: string }) => Date.parse(r.waktuInput) <= kini;
  const s = seedData();
  return gabung([{ suhu: s.suhu.filter(sudah), kartu: s.kartu.filter(sudah), keamanan: s.keamanan.filter(sudah) }, ...blob], dari, sampai);
}

export const adaContoh = (d: Data) => d.suhu.some((r) => r.sumber === "contoh") || d.kartu.some((r) => r.sumber === "contoh");

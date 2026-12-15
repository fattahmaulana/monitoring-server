// Import file bulanan checks/YYYY-MM.json ke Vercel Blob private.
// Pakai: vercel env pull .env.local  lalu  node scripts/import-data.mjs <folder-berisi-file-json>
// Record yang sudah ada di Blob menang jika id sama, jadi isian petugas lewat form tidak tertimpa.
import { readdir, readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { get, put, BlobPreconditionFailedError } from "@vercel/blob";

if (!process.env.BLOB_READ_WRITE_TOKEN && existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(?:"([^"]*)"|(.*))$/);
    if (m) process.env[m[1]] ??= m[2] ?? m[3];
  }
}
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN kosong. Jalankan dulu: vercel env pull .env.local");
  process.exit(1);
}

const folder = process.argv[2] ?? "checks-import";
const files = (await readdir(folder)).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort();
if (!files.length) { console.error(`Tidak ada file YYYY-MM.json di ${folder}`); process.exit(1); }

const gabung = (lama, baru) => {
  const out = {};
  for (const k of ["suhu", "kartu", "keamanan"]) {
    const m = new Map((baru[k] ?? []).map((r) => [r.id, r]));
    for (const r of lama[k] ?? []) m.set(r.id, r); // data lama di Blob menang
    out[k] = [...m.values()].sort((a, b) => (a.tanggal + a.id).localeCompare(b.tanggal + b.id));
  }
  return out;
};

for (const f of files) {
  const ym = f.slice(0, 7);
  const baru = JSON.parse(await readFile(path.join(folder, f), "utf8"));
  for (let coba = 0; coba < 3; coba++) {
    const r = await get(`checks/${ym}.json`, { access: "private", useCache: false });
    const lama = r && r.statusCode === 200 ? JSON.parse(await new Response(r.stream).text()) : { suhu: [], kartu: [], keamanan: [] };
    const hasil = gabung(lama, baru);
    try {
      await put(`checks/${ym}.json`, JSON.stringify(hasil), {
        access: "private", contentType: "application/json", addRandomSuffix: false,
        allowOverwrite: Boolean(r), ifMatch: r?.blob.etag,
      });
      console.log(ym, "suhu", hasil.suhu.length, "kartu", hasil.kartu.length, "keamanan", hasil.keamanan.length);
      break;
    } catch (e) {
      if (coba === 2 || !(e instanceof BlobPreconditionFailedError)) throw e;
    }
  }
}
console.log("Selesai. Set DEMO_MODE=false di Vercel lalu redeploy agar data contoh hilang.");

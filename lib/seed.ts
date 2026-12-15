import "server-only";
import raw from "@/data/seed.json";
import { dataSchema, type Data } from "@/lib/schema";

// Data contoh hanya dibaca di server. Tidak pernah ditulis ke Blob.
let parsed: Data | null = null;
// DEMO_MODE adalah saklar utama; SHOW_SEED_DATA tetap dibaca sebagai nama lama. Bawaan: aktif.
export const seedAktif = () => (process.env.DEMO_MODE ?? process.env.SHOW_SEED_DATA) !== "false";
export const seedData = (): Data => (parsed ??= dataSchema.parse(raw));

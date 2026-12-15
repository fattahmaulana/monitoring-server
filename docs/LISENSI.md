# Komponen dan lisensi

Semua komponen tampilan di bawah ini berlisensi terbuka (MIT, ISC, Apache-2.0, atau OFL untuk huruf).
Versi sesuai `package-lock.json`.

| Komponen | Dipakai untuk | Versi | Lisensi |
| --- | --- | --- | --- |
| shadcn/ui (kode di `components/ui/`, dibuat lewat `shadcn` CLI) | Card, Sheet, Dialog, Drawer, Popover, Badge, Button, Tooltip, Sonner, Skeleton, ToggleGroup, Input, Textarea | CLI 4.24.1 | MIT |
| radix-ui | Dasar Sheet, Dialog, Popover, Tooltip, ToggleGroup | 1.8.4 | MIT |
| vaul | Laci "Isi pemeriksaan" di HP (shadcn Drawer) | 1.1.2 | MIT |
| sonner | Notifikasi "Tersimpan" | 2.0.8 | MIT |
| next-themes | Pengalih tema gelap dan terang | 0.4.6 | MIT |
| lucide-react | Semua ikon | 1.92.0 | ISC |
| class-variance-authority | Varian gaya komponen shadcn | 0.7.1 | Apache-2.0 |
| cn | Penggabung kelas Tailwind (pengganti clsx + tailwind-merge dari tim shadcn) | 0.5.2 | MIT |
| tw-animate-css | Animasi buka/tutup Sheet | 1.5.0 | MIT |
| Recharts | Grafik suhu dan kelembapan | 3.11.3 | MIT |
| Motion | Animasi kartu, slide, notch, dan mata (satu-satunya pustaka animasi; framer-motion tidak dipasang) | 15.0.2 | MIT |
| Geist dan Geist Mono (lewat `next/font/google`) | Huruf | – | SIL Open Font License 1.1 |

## Warp Carousel

Dihapus. Ringkasan 30 hari kini kartu biasa; three.js tidak lagi dipakai.

## Referensi gaya

Template Framer "Mira Bio" hanya dipakai sebagai inspirasi suasana (lembut, label mono kecil, chip status).
Lisensinya "Limited": tidak ada kode, teks, atau aset yang disalin.

## Adaptive Notch Navigation Bar

`components/ui/notch-nav.tsx` **ditulis sendiri** dengan meniru API komponen "Adaptive Notch Navigation Bar"
karya @arunachalam di 21st.dev (MIT): `items`, `activeId`, `onActiveChange`, `position`, `showLogo`,
`showRightContent`, `rightContent`. Perintah instal butuh `API_KEY_21ST`, dan kunci itu tidak ada di `.env.local`,
jadi kode asli tidak diunduh atau disalin. Animasi memakai `motion/react` (bukan framer-motion) supaya tidak ada
dua pustaka animasi. Mata di notch (`components/dasbor/mata.tsx`) juga ditulis sendiri dengan SVG.

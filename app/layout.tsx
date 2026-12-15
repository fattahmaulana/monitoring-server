import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "Pemantauan Ruang Server · RSDI Kendal", template: "%s · RSDI Kendal" },
  description: "Dashboard pemantauan ruang server RSU Muhammadiyah Darul Istiqomah Kendal.",
  robots: { index: false, follow: false, nocache: true },
};
export const viewport: Viewport = { themeColor: "#f2f6f3" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${plex.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

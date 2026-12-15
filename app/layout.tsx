import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Pemantauan Ruang Server · RSDI Kendal",
  description: "Dashboard pemantauan ruang server RSU Muhammadiyah Darul Istiqomah Kendal.",
  robots: { index: false, follow: false, nocache: true },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#050507" }, { media: "(prefers-color-scheme: light)", color: "#f5f5f5" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geist.variable} ${geistMono.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full">
        {/* Awalnya mengikuti prefers-color-scheme perangkat; pilihan lewat tombol matahari/bulan diingat di perangkat. */}
        <ThemeProvider attribute="class" defaultTheme="system" themes={["dark", "light"]} enableSystem disableTransitionOnChange>
          <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
          <Toaster position="bottom-left" />
        </ThemeProvider>
      </body>
    </html>
  );
}

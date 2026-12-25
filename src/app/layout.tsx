import type { Metadata, Viewport } from "next";
import { Figtree, Kanit, Vazirmatn } from "next/font/google";
import { site } from "@/lib/site";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin", "latin-ext"] });
const kanit = Kanit({ variable: "--font-kanit", subsets: ["latin", "latin-ext"], weight: "900", style: "italic" });
const vazirmatn = Vazirmatn({ variable: "--font-vazirmatn", subsets: ["arabic"] });

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#2b0b70", viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${kanit.variable} ${vazirmatn.variable} antialiased`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}

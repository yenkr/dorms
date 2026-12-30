import type { Metadata } from "next";
import { Playfair_Display, Poppins } from "next/font/google";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { site } from "@/config/site";
import "./globals.css";

const display = Playfair_Display({ variable: "--font-display-face", subsets: ["latin"], weight: ["500", "700"] });
const body = Poppins({ variable: "--font-body", subsets: ["latin", "devanagari"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: `${site.name} · Dorm stays in Varanasi`, template: `%s · ${site.name}` },
  description: `${site.tagline}. Book a single bed, a group of beds or an entire hall.`,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}

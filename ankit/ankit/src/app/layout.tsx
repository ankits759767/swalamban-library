import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Poppins, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-poppins",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "Swalamban Physical Academy | Training, Library & Hostel Portal",
  description:
    "Swalamban Physical Academy portal for physical training, study library, seat & shift allotment, fee collection, and hostel management.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased bg-[#FFE4EC] text-slate-900 selection:bg-[#4B5320] selection:text-[#F5E6C4]">
        {children}
      </body>
    </html>
  );
}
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
  title: "Swalamban Physical Academy | Study Library & Hostel",
  description:
    "Swalamban Physical Academy: online admission, study seat and shift booking, hostel rooms and UPI fee payment.",
  applicationName: "Swalamban Physical Academy",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased selection:bg-[#4B5320] selection:text-white">
        {children}
      </body>
    </html>
  );
}

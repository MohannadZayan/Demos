import type { Metadata } from "next";
import { Anton, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import SmoothScroll from "@/components/SmoothScroll";
import CustomCursor from "@/components/CustomCursor";

const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

const jbm = JetBrains_Mono({
  variable: "--font-jbm",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "VAG Engineering — Precision Performance",
  description:
    "Engineering solutions, unlimited performance. ECU & TCU tuning, diagnostics and dyno calibration for the VAG platform. Nasr City, Cairo.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${anton.variable} ${inter.variable} ${jbm.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-bg text-ink">
        <SmoothScroll />
        <CustomCursor />
        <div className="grain" />
        <div className="vignette" />
        {children}
      </body>
    </html>
  );
}

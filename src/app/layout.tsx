import type { Metadata } from "next";
import { Anton, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "14th November ★ — Long-Distance Photo Booth",
  description:
    "4 poses, 5 seconds, 2 cities. Take your half of the photo strip and send the link to your friend anywhere in the world.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${anton.variable} ${inter.variable} ${mono.variable}`}
    >
      <body className="font-sans antialiased selection:bg-[#141414] selection:text-[#FAF8F3]">
        {children}
      </body>
    </html>
  );
}

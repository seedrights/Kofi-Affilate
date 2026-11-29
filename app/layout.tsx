import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Seed-Affilate | Seed Garden",
  description: "A private affiliate calendar for tracking support brought to Seed Garden.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

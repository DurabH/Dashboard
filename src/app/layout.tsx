import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Administration Department Dashboard | Riphah International University",
  description:
    "Internal operations and management oversight dashboard for Riphah Administration Department.",
  icons: {
    icon: "/riphah-logo.png",
    apple: "/riphah-logo.png",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

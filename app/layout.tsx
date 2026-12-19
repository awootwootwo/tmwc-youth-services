import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TMWC Youth Site",
  description:
    "Request help from the youth ministry of The Master's Work Church.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
        <footer>The Master&apos;s Work Church &middot; TMWC Youth</footer>
      </body>
    </html>
  );
}
import { Header } from "./client";

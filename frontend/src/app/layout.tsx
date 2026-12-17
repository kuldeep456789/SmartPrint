import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartPrint — QR Self-Service Printing",
  description:
    "Phase 1 customer prototype for QR-based self-service document printing with transparent pricing and live mock order tracking.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#155EEF",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased selection:bg-[#155EEF]/15 selection:text-[#155EEF]">
        {children}
      </body>
    </html>
  );
}

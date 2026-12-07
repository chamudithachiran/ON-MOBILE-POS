import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ON Mobile | MOBIX REPAIR POS",
  description: "ON Mobile Repair Shop Management and Point of Sale System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

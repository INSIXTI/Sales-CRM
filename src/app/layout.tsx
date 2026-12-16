import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Insixti Sales CRM",
  description: "Brands, contacts, deals and follow-ups for the Insixti sales team",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Insixti CRM", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#047857",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="antialiased text-slate-900">{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import SwRegister from "@/components/SwRegister";

export const metadata: Metadata = {
  title: "Trilha – Registro de Atividades",
  description:
    "Grave caminhadas, corridas, pedaladas e viagens com GPS. Mapa online e offline.",
  applicationName: "Trilha",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/pwa-icon/192",
    apple: "/pwa-icon/180",
  },
  appleWebApp: { capable: true, title: "Trilha", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b1120",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-slate-950 text-slate-100 antialiased">
        {children}
        <SwRegister />
      </body>
    </html>
  );
}

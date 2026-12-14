import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { FestiveBanner } from "@/components/marketing/FestiveBanner";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "DuesPilot — Receivables Management Software for Indian MSMEs",
    template: "%s | DuesPilot",
  },
  description:
    "DuesPilot helps Indian manufacturers, distributors and B2B wholesalers track outstanding invoices, automate payment follow-ups, manage disputes and get complete receivables visibility.",
  keywords: [
    "receivables management software India",
    "invoice tracking software",
    "outstanding payment management",
    "payment reminder software",
    "accounts receivable management",
    "MSME receivables management",
    "payment follow-up software",
    "B2B invoice management",
  ],
  openGraph: {
    title: "DuesPilot — Receivables Management Software for Indian MSMEs",
    description:
      "Track outstanding invoices, automate payment follow-ups and manage disputes in one platform built for Indian B2B businesses.",
    url: SITE_URL,
    siteName: "DuesPilot",
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "DuesPilot — Receivables Management Software for Indian MSMEs",
    description:
      "Stop chasing payments. Start managing receivables — built for Indian manufacturers, distributors and wholesalers.",
  },
  robots: {
    index: true,
    follow: true,
  },
  // Makes the dashboard installable as a mobile app ("Add to Home Screen")
  // on Android/Chrome and iOS/Safari — no app-store build involved, but it
  // gives SME owners who work mostly from their phone a real home-screen
  // icon and a full-screen, no-browser-chrome experience.
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "DuesPilot",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#10243a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-bg text-ink">
        <FestiveBanner />
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}

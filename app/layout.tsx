import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "Readdo — Read what you want. Then be done.";
const description =
  "An old-school RSS reader for a better relationship with the internet. No algorithms. No endless feed. Just reading.";

// Pages set their own full titles ("Sources — Readdo"), so there is no template.
// The share image comes from app/opengraph-image.tsx.
export const metadata: Metadata = {
  metadataBase: new URL("https://www.readdo.app"),
  title,
  description,
  applicationName: "Readdo",
  openGraph: { type: "website", siteName: "Readdo", title, description, url: "/" },
  twitter: { card: "summary_large_image", title, description },
  // iOS reads these for "Add to Home Screen"; the manifest link and icon
  // tags come from app/manifest.ts, app/icon.tsx and app/apple-icon.tsx.
  appleWebApp: { capable: true, title: "Readdo", statusBarStyle: "default" },
};

// Matches the page background in globals.css (light and dark).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#151515" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

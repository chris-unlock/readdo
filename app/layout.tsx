import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Readdo",
  description: "A reader that does what you want.",
  applicationName: "Readdo",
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

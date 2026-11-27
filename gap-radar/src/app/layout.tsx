import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { TrackingProvider } from "@/components/tracking-provider";
import { publicPages, siteOrigin } from "@/lib/site-metadata";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: publicPages["/"].title,
  description: publicPages["/"].description,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <TrackingProvider>
          <ThemeProvider defaultTheme="system" storageKey="demandradar-theme">
            {children}
            <Toaster />
          </ThemeProvider>
        </TrackingProvider>
      </body>
    </html>
  );
}

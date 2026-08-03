import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "tagIdentity.io",
  description: "Identity infrastructure for Africa",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="https://web-button.metamap.com/button.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}

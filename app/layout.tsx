import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Teleflow — Your words. Your pace.",
  description:
    "A voice-following teleprompter for creators. Local scripts, live word tracking, second-screen display, and a phone remote. No account required.",
  icons: { icon: "/favicon.svg" },
  robots: { index: true, follow: true },
  referrer: "no-referrer",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

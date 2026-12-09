import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Teleflow — Teleprompter Studio",
  description:
    "A voice-following teleprompter for creators. Local scripts, live word tracking, and a second-screen display. No account required.",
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
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}

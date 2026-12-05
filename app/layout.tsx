import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "G-valuate Fraud Shield — Stop the Digital Arrest Scam",
  description: "Checks a suspicious police or CBI video call in seconds and tells elderly users, in plain English, to hang up and call 1930.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

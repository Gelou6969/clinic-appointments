import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Carepoint | Clinic Management",
  description: "Manage patients, providers, services, and clinic appointments.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

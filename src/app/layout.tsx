import type { Metadata } from "next";
// @ts-ignore
import "./globals.css";

import Nav from "@/components/Nav";
import { AuthProvider } from "../contexts/AuthContext";

export const metadata: Metadata = {
  title: "Book Recommendation System",
  description: "Discover your favorite books",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-bgPrimary text-primaryText" suppressHydrationWarning>
        <AuthProvider>
          <Nav />
          <div className="pt-16">
            <main className="">
              {children}
            </main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}



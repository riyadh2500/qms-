import type { Metadata } from "next";
import "./globals.css";
import { PriceProvider } from "@/lib/priceContext";

export const metadata: Metadata = {
  title: "QMS Finance — Dashboard",
  description: "Quantum-resistant blockchain dashboard",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PriceProvider>
          {children}
        </PriceProvider>
      </body>
    </html>
  );
}

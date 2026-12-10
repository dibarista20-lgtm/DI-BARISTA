import React from "react";
import type { Metadata } from "next";
import { AdminPrefsProvider } from "@/lib/admin-i18n";

export const metadata: Metadata = {
  title: { absolute: "Admin | DI BARISTA" },
  description: "DI BARISTA COFFEE store management.",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminPrefsProvider>
      <div className="min-h-screen bg-canvas text-ink antialiased">
        {children}
      </div>
    </AdminPrefsProvider>
  );
}

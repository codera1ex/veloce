import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://fitmantra.in'),
  title: 'FitMantra — Multi-Tenant Gym Management SaaS',
  description:
    'Manage gym memberships, partial payments, dues, and staff permissions from one dedicated FitMantra portal.',
  openGraph: {
    title: 'FitMantra — Multi-Tenant Gym Management SaaS',
    description:
      'Manage gym memberships, partial payments, dues, and staff permissions from one dedicated FitMantra portal.',
    type: 'website'
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

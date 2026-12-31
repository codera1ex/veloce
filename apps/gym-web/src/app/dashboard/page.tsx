import type { Metadata } from 'next';
import { ErpDashboard } from './erp-dashboard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'ExGYM — Gym Owner & Staff Dashboard',
  description: 'Manage gym members, plans, renewals, and payments.',
  robots: { index: false, follow: false }
};

export default function DashboardPage() {
  return <ErpDashboard />;
}

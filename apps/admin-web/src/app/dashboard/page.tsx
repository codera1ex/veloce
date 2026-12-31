import type { Metadata } from 'next';
import { AdminDashboard } from './admin-dashboard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'ExGYM — Super Admin Dashboard',
  description: 'Manage gyms, SaaS subscriptions, plans, and audit logs.',
  robots: { index: false, follow: false }
};

export default function AdminDashboardPage() {
  return <AdminDashboard />;
}

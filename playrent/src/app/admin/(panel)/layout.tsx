import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/session';
import { AdminNav } from '@/components/admin/AdminNav';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdmin();
  if (!admin) redirect('/admin/login');
  return (
    <div className="min-h-dvh bg-snow">
      <AdminNav email={admin.email} />
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 md:px-6">{children}</div>
    </div>
  );
}

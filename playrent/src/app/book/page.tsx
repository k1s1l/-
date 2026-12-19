import type { Metadata } from 'next';
import { DemoStrip, SiteHeader } from '@/components/SiteShell';
import { BookingWizard } from '@/components/wizard/BookingWizard';

export const metadata: Metadata = { title: 'Забронювати спорядження' };

export default function BookPage() {
  return (
    <>
      <DemoStrip />
      <SiteHeader />
      <main className="contours min-h-[80dvh]">
        <BookingWizard />
      </main>
    </>
  );
}

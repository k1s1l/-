import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import './globals.css';
import { Intro } from '@/components/Intro';

export const metadata: Metadata = {
  title: { default: 'PLAY — бронювання прокату на курорті «Плай»', template: '%s · PLAY' },
  description:
    'Забронюйте лижі, сноуборд і екіпірування заздалегідь — без черг у прокаті. Підбір за зростом, вагою та рівнем катання.',
};

export const viewport: Viewport = {
  themeColor: '#0B1F3A',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <body className="min-h-dvh">
        <Intro />
        {children}
      </body>
    </html>
  );
}

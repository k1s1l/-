import QRCode from 'qrcode';

export function appOrigin(reqUrl?: string): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  return reqUrl ? new URL(reqUrl).origin : 'http://localhost:3000';
}

/** QR як data URL (SVG), містить посилання на сторінку статусу бронювання. */
export async function bookingQr(code: string, origin: string): Promise<string> {
  const svg = await QRCode.toString(`${origin}/booking/${code}`, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0B1F3A', light: '#FFFFFF' },
  });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

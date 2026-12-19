'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function LookupForm({ dark = false }: { dark?: boolean }) {
  const router = useRouter();
  const [v, setV] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const code = v.trim().toUpperCase();
        if (code) router.push(`/booking/${encodeURIComponent(code)}`);
      }}
      className="flex w-full max-w-sm gap-2"
    >
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="Номер броні, напр. PR-7K3M9Q"
        aria-label="Номер бронювання"
        className={`input !min-h-[46px] flex-1 !py-2.5 !text-[15px] uppercase placeholder:normal-case ${dark ? '!border-white/25 !bg-white/10 !text-white placeholder:!text-white/60 focus:!ring-white/20' : ''}`}
      />
      <button className={`btn btn-sm ${dark ? 'bg-white/90 text-ink hover:bg-white' : 'btn-ice'}`}>Знайти</button>
    </form>
  );
}

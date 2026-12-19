'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { Field, Spinner, TextInput } from '@/components/ui/Field';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-8 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError('');
        const r = await api('/api/admin/login', { body: { email, password } });
        if (r.ok) { router.replace('/admin'); router.refresh(); }
        else { setError(r.error.message); setBusy(false); }
      }}
    >
      <Field label="Email">
        <TextInput name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@playrent.demo" required />
      </Field>
      <Field label="Пароль">
        <TextInput name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      {error && <p role="alert" className="err">{error}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy && <Spinner />}Увійти</button>
    </form>
  );
}

'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PublicLink } from '@/components/main/page-fade';

/**
 * Asks for a beta spot. UI ONLY for now: nothing is sent or saved, and the
 * confirmation says so. Don't put this in front of the public until signups are
 * stored, then drop that line.
 */
export function BetaForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<{ field: 'name' | 'email'; message: string } | null>(null);
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fail = (field: 'name' | 'email', message: string) => {
      setError({ field, message });
      document.getElementById(`beta-${field}`)?.focus();
    };
    if (!name.trim()) return fail('name', 'Add your name so we know who to write to.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return fail('email', 'Check your email address, like name@example.com.');
    }
    setError(null);
    setSent(true);
  };

  const field = (id: 'name' | 'email') => ({
    id: `beta-${id}`,
    name: id,
    autoComplete: id,
    className: 'h-11 text-base sm:h-12',
    'aria-invalid': error?.field === id || undefined,
    'aria-describedby': error?.field === id ? 'beta-error' : undefined,
  });

  return (
    <div className="rounded-xl bg-paper-raised p-4 text-base text-ink sm:p-8">
      {sent ? (
        <div role="status" className="flex flex-col items-start gap-3.5">
          <h3 className="font-display text-2xl font-extrabold text-kalo">You’re on the list, {name.trim().split(' ')[0]}.</h3>
          <p>We’ll email {email.trim()} when your account is ready. Until then, see how a bill becomes law.</p>
          <PublicLink href="/learn" className="font-bold text-ulu underline underline-offset-4">
            Go to Learn
          </PublicLink>
          <p className="font-semibold text-alaea-800">Preview only: nothing was sent or saved.</p>
          <Button variant="outline" onClick={() => setSent(false)}>
            Show the form again
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3 sm:gap-5">
          <h3 className="font-display text-2xl font-extrabold max-sm:sr-only">Join the beta</h3>
          <div className="flex flex-col gap-1 sm:gap-1.5">
            <label htmlFor="beta-name" className="text-[15px] font-bold">
              Your name
            </label>
            <Input {...field('name')} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1 sm:gap-1.5">
            <label htmlFor="beta-email" className="text-[15px] font-bold">
              Email
            </label>
            <Input {...field('email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <fieldset className="flex flex-wrap gap-x-6">
            <legend className="text-[15px] font-bold">How do you follow bills?</legend>
            {['I’m new to this', 'On my own', 'With an organization'].map((label) => (
              <label key={label} className="flex min-h-11 cursor-pointer max-sm:min-h-10 items-center gap-2.5">
                <input type="radio" name="follows" value={label} className="h-5 w-5 accent-ulu" />
                {label}
              </label>
            ))}
          </fieldset>
          {error && (
            <p id="beta-error" role="alert" className="font-semibold text-lehua">
              {error.message}
            </p>
          )}
          <Button type="submit" variant="act" className="h-12 text-[17px] sm:h-[52px]">
            Request beta access
          </Button>
          <p className="text-sm text-ink-muted">We’ll only email you about the beta.{' '}
            <PublicLink href="/privacy" className="font-semibold underline underline-offset-4">Privacy</PublicLink>
          </p>
        </form>
      )}
    </div>
  );
}

import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/auth/register-form';
import { isSignUpOpen } from '@/lib/auth/sign-up';

/** Registering needs an invite during the beta. Without one, go ask for a spot. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) {
  const { invite } = await searchParams;
  if (!invite && !isSignUpOpen()) redirect('/#beta');

  // useSearchParams() requires a Suspense boundary (Next 15), and the form reads ?invite=.
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-gray-50" />}>
      <RegisterForm />
    </Suspense>
  );
}

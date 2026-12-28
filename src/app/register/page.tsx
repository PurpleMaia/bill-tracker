"use client";

import { useState, useEffect, useMemo, useSyncExternalStore, Suspense } from "react";
import { useAuth } from "@/hooks/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { NameFields } from "@/components/auth/name-fields";
import { LOGIN_REASON } from "@/components/auth/login-reason";
import { parseLoginIntent, readLoginIntent } from "@/lib/auth/login-intent";
import { safeReturnPath, loginHref } from "@/lib/auth/return-path";
import { spacedNumber } from "@/lib/bills/bill-status-line";

const noSubscribe = () => () => {};

function RegisterForm() {
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [createOrg, setCreateOrg] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { register } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Set when the visitor came via a login prompt; they return there afterwards.
  const next = safeReturnPath(searchParams.get("next"));

  // Invite token state
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteOrgName, setInviteOrgName] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Check for invite token in URL on mount
  useEffect(() => {
    const token = searchParams.get('invite');
    if (!token) return;

    setInviteToken(token);

    fetch(`/api/invites/validate?token=${encodeURIComponent(token)}`)
      .then(res => res.json())
      .then(data => {
        // Already has an account: accept by signing in instead of registering again.
        if (data.accountExists) {
          router.replace(`/invite/${encodeURIComponent(token)}`);
          return;
        }
        if (data.valid) {
          setInviteOrgName(data.orgName);
          if (data.email) setEmail(data.email);
        } else {
          setInviteError(data.reason || 'This invite is no longer valid.');
        }
      })
      .catch(() => {
        setInviteError('Failed to validate invite. Please try again.');
      });
  }, [searchParams, router]);

  const isInviteFlow = !!inviteToken;
  // What they were doing when they were asked to log in.
  const stored = useSyncExternalStore(noSubscribe, readLoginIntent, () => null);
  const intent = useMemo(() => parseLoginIntent(stored, Date.now()), [stored]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const result = await register(
        email,
        username,
        password,
        { firstName: firstName.trim(), lastName: lastName.trim() },
        isInviteFlow ? undefined : (createOrg ? orgName.trim() : undefined),
        inviteToken || undefined
      );
      if (result.success && result.inviteError) {
        // The account exists and they're signed in; only the invite failed.
        toast({
          title: "Account created",
          description: `Your account was created, but the invite could not be applied: ${result.inviteError}`,
          variant: "destructive",
        });
        router.push(next);
      } else if (result.success) {
        toast({
          title: "Welcome!",
          description: inviteOrgName
            ? `Account created. You've joined ${inviteOrgName}.`
            : createOrg
              ? `Your account and organization "${orgName.trim()}" have been created.`
              : "Your account has been created.",
        });
        router.push(next);
      } else {
        toast({
          title: "Registration failed",
          description: result.error || "Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An unexpected error occurred.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4">
      <div className="w-full max-w-md rounded-xl border bg-card p-6 sm:p-8">
        <h1 className="mb-2 text-2xl font-bold text-center">Create an Account</h1>
        <p className="mb-6 text-sm text-muted-foreground text-center">
          {intent
            ? LOGIN_REASON[intent.kind].after(spacedNumber(intent.bill.bill_number))
            : <>Register to start tracking Hawai&apos;i State Legislature bills.</>}
        </p>

        {/* Invite context banner */}
        {isInviteFlow && inviteOrgName && (
          <div className="rounded-md bg-blue-50 border border-blue-200 p-3 mb-4">
            <p className="text-sm text-blue-800">
              You&apos;ve been invited to join <strong>{inviteOrgName}</strong>
            </p>
          </div>
        )}

        {/* Invite error banner */}
        {isInviteFlow && inviteError && (
          <div className="rounded-md bg-red-50 border border-red-200 p-3 mb-4">
            <p className="text-sm text-red-800">{inviteError}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="register-email">Email</Label>
            <Input
              id="register-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <NameFields
            idPrefix="register"
            firstName={firstName}
            lastName={lastName}
            onFirstNameChange={setFirstName}
            onLastNameChange={setLastName}
          />

          <div className="space-y-2">
            <Label htmlFor="register-username">Username</Label>
            <Input
              id="register-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-password">Password</Label>
            <Input
              id="register-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {/* Hide create-org section when registering via invite */}
          {!isInviteFlow && (
            <div className="border-t pt-4 mt-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                If you&apos;d like to work with a team, you can also create an organization.
              </p>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="create-org" className="text-sm font-medium cursor-pointer">
                    Create an organization
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Start a new org and become its admin
                  </p>
                </div>
                <Switch
                  id="create-org"
                  checked={createOrg}
                  onCheckedChange={setCreateOrg}
                />
              </div>

              {createOrg && (
                <div className="space-y-2">
                  <Label htmlFor="org-name">Organization Name</Label>
                  <Input
                    id="org-name"
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. Food Policy Council"
                    required={createOrg}
                    maxLength={100}
                  />
                </div>
              )}
            </div>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={isLoading || (isInviteFlow && !!inviteError)}
          >
            {isLoading
              ? "Creating account..."
              : isInviteFlow
                ? `Register & Join ${inviteOrgName || 'Organization'}`
                : createOrg
                  ? "Register & Create Org"
                  : "Register"}
          </Button>
        </form>

        {/* Google sign-up carries the same context the form would: the invite
            token when joining an org, or the org name when creating one. Hidden
            when the invite is broken — there is nothing valid to sign up into. */}
        {!(isInviteFlow && inviteError) && (
          <>
            <div className="relative my-4">
              <div aria-hidden className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-card px-2 text-sm text-muted-foreground">
                  or
                </span>
              </div>
            </div>

            <GoogleSignInButton
              inviteToken={inviteToken}
              orgName={!isInviteFlow && createOrg ? orgName.trim() : undefined}
              returnTo={next}
            />
          </>
        )}

      </div>

      {/* Below the card, mirroring the login page's "New to Bill Tracker?" line. */}
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        {/* From an invite: log in and come back to accept it, not to the home page. */}
        <Link
          href={inviteToken ? loginHref(`/invite/${encodeURIComponent(inviteToken)}`) : loginHref(next)}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}

// useSearchParams() requires a Suspense boundary during prerender (Next 15),
// so the form (which reads the ?invite= param) is wrapped here at the page level.
export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background" />
      }
    >
      <RegisterForm />
    </Suspense>
  );
}

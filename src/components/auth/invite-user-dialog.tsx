'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { UserPlus } from 'lucide-react';

interface InviteUserPanelProps {
  /** Called once an invite is created (the Organization dialog closes itself). */
  onInvited: () => void;
}

/** Invite-by-email form — the Organization dialog's Invite tab. */
export function InviteUserPanel({ onInvited }: InviteUserPanelProps) {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { activeTenant } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;

    setIsLoading(true);
    try {
      const response = await fetch(`/api/tenants/${activeTenant.tenantId}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json();
      if (response.ok) queryClient.invalidateQueries({ queryKey: ['admin', 'invites'] });

      if (response.ok && data.emailSent === false) {
        toast({
          title: 'Invite created, but the email failed to send',
          description: `${data.emailError} Copy the invite link for ${email.trim()} under Admin, People, and share it yourself.`,
          variant: 'destructive',
        });
        setEmail('');
        onInvited();
      } else if (response.ok) {
        toast({
          title: 'Invite sent',
          description: `${email.trim()} has two days to accept. Their link is under Admin, People.`,
        });
        setEmail('');
        onInvited();
      } else {
        toast({
          title: 'Failed to send invite',
          description: data.error || 'Please try again.',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Send an invite to join {activeTenant?.name}. They&apos;ll get an email with a link that works for two days, and join as a worker.
      </p>
      <div className="space-y-2">
        <Label htmlFor="invite-email">Email address</Label>
        <Input
          id="invite-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="colleague@example.com"
          required
        />
      </div>

      <Button type="submit" className="w-full" disabled={isLoading}>
        <UserPlus className="mr-2 h-4 w-4" />
        {isLoading ? 'Sending invite…' : 'Send invite'}
      </Button>
    </form>
  );
}

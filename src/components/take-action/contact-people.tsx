'use client';

import { useState, type ReactNode } from 'react';
import { ExternalLink, Mail, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toast } from '@/hooks/use-toast';
import { contactSentence, type ContactMethod, type ContactRound } from '@/lib/legislators/contact-stage';
import type { LegislatorContact } from '@/types/contacts';

/** Someone to contact, whatever their part in the bill. */
export interface ContactPerson {
  name: string;
  /** "Chair", "Conference vice-chair", "Introducer". */
  role: string;
  email: string | null;
  phone: string | null;
  /** The committee this ask goes to; saved with the contact. */
  round: ContactRound | null;
}

export interface PersonContacts {
  /** Contacts already logged for this person that answer the bill's current ask, newest first. */
  records: LegislatorContact[];
  log: (method: ContactMethod) => Promise<unknown>;
  undo: (contactId: string) => Promise<unknown>;
  /** Opens "Mark as contacted" for this person, to pick another method or add a note. */
  openLog: () => void;
}

const ASK: Partial<Record<ContactMethod, { question: string; yes: string }>> = {
  email: { question: 'Did you send it?', yes: 'Yes, I sent it' },
  call: { question: 'Did you call?', yes: 'Yes, I called' },
  form: { question: 'Did you submit it?', yes: 'Yes, I submitted it' },
};

/**
 * One person to contact. Pressing Email or Call can't tell us whether it went
 * out, so the row asks right there and records a yes.
 */
export function ContactRow({ name, role, contacts, children }: {
  name: string;
  role: string;
  contacts: PersonContacts;
  /** The ways to reach them. Call `started` when one is opened. */
  children: (started: (method: ContactMethod) => void) => ReactNode;
}) {
  const [asking, setAsking] = useState<ContactMethod | null>(null);
  const [busy, setBusy] = useState(false);
  const { records, log, undo, openLog } = contacts;
  const sentence = contactSentence(records);
  const mine = records.find((r) => r.mine);
  const ask = asking && ASK[asking];

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      setAsking(null);
    } catch {
      toast({ title: 'That wasn’t saved', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="px-4 py-4">
      <p className="text-base font-bold leading-snug">{name}</p>
      <p className="text-sm text-muted-foreground">{role}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">{children(setAsking)}</div>
      {/* One line whose words change, so nothing below moves. */}
      <div className="mt-2.5 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-live="polite">
        {ask && asking ? (
          <>
            <span className="font-semibold">{ask.question}</span>
            <Button size="xs" className="text-[13px]" disabled={busy} onClick={() => run(() => log(asking))}>
              {busy ? 'Saving…' : ask.yes}
            </Button>
            <Button size="xs" variant="ghost" className="text-[13px]" disabled={busy} onClick={() => setAsking(null)}>
              Not yet
            </Button>
          </>
        ) : sentence ? (
          <>
            <span className="font-semibold text-kalo">{sentence}</span>
            {/* A note would be lost, so those are removed from the contacts list instead. */}
            {mine && !mine.note && (
              <Button variant="link" className="h-auto p-0" disabled={busy} onClick={() => run(() => undo(mine.id))}>
                Undo
              </Button>
            )}
          </>
        ) : (
          <Button variant="link" className="h-auto p-0" onClick={openLog}>
            Mark as contacted
          </Button>
        )}
      </div>
    </li>
  );
}

/** Email, Gmail and Call for a legislator, the message addressed to them. */
export function LegislatorRow({ person, contacts, subject, message, blocked, quiet = false }: {
  person: ContactPerson;
  contacts: PersonContacts;
  subject: string;
  /** The message, already greeting this person. */
  message: string;
  /** Stops a message that isn't ready to send; true when it did. */
  blocked: () => boolean;
  /** For people it isn't time to ask yet: no filled button. */
  quiet?: boolean;
}) {
  const { email, phone } = person;
  return (
    <ContactRow name={person.name} role={person.role} contacts={contacts}>
      {(started) => {
        const open = (e: React.MouseEvent) => {
          if (blocked()) e.preventDefault();
          else started('email');
        };
        return (
          <>
            {email && (
              <>
                <Button asChild variant={quiet || contacts.records.length > 0 ? 'outline' : 'default'} size="sm">
                  <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`} onClick={open} title={email}>
                    <Mail />
                    Email
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={gmailComposeUrl(email, subject, message)} target="_blank" rel="noopener noreferrer" onClick={open} title={email}>
                    <ExternalLink />
                    Gmail
                    <NewTabHint />
                  </a>
                </Button>
              </>
            )}
            {phone && <CallButton phone={phone} onClick={() => started('call')} />}
            {!email && !phone && <p className="text-sm">We don’t have contact details for them. Look them up in the {MEMBER_DIRECTORY}.</p>}
          </>
        );
      }}
    </ContactRow>
  );
}

export function CallButton({ phone, onClick }: { phone: string; onClick: () => void }) {
  return (
    <Button asChild variant="outline" size="sm">
      <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} onClick={onClick}>
        <Phone />
        {/* Phones dial it; a laptop has to show the number. */}
        <span className="sm:sr-only">Call</span> <span className="sr-only sm:not-sr-only">{phone}</span>
      </a>
    </Button>
  );
}

export const MEMBER_DIRECTORY = (
  <a
    href="https://www.capitol.hawaii.gov/members/legislators.aspx"
    target="_blank"
    rel="noopener noreferrer"
    className="font-semibold text-primary underline underline-offset-[3px]"
  >
    Capitol member directory
    <NewTabHint />
  </a>
);

/** A named list of people: a committee, or one chamber's conferees. */
export function PeopleGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold">{title}</h3>
      <ul className="divide-y rounded-xl border bg-card">{children}</ul>
    </section>
  );
}

/** Gmail's web compose page, filled in (sent from the person's own account). */
function gmailComposeUrl(to: string, subject: string, body: string): string {
  const params = new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

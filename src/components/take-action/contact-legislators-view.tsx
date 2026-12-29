'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { PageIntro } from '@/components/main/page-intro';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { useContactOpportunities, useContacts } from '@/hooks/use-contacts';
import { useFirstArrival } from '@/hooks/use-first-arrival';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { usePositions } from '@/hooks/use-positions';
import { toast } from '@/hooks/use-toast';
import { committeeName, currentChamber } from '@/lib/bills/bill-status-line';
import { BILL_PARAM } from '@/lib/bills/bill-dialog-url';
import { billNextStep } from '@/lib/bills/next-step';
import { trackedByTeammates } from '@/lib/bills/team-activity';
import { APPEAR, RISE_IN, riseDelay } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { contactAsk, contactSide } from '@/lib/legislators/contact-ask';
import { contactButtonLabel, contactLine, type ContactOpportunity, type ContactStage } from '@/lib/legislators/contact-stage';
import { GOVERNOR_OFFICE_RECIPIENT } from '@/lib/legislators/governor-contact';
import { FROM_CONTACT } from '@/lib/take-action/routes';
import { POSITION_SENTENCE } from '@/lib/testimony/positions';
import type { LegislatorContact } from '@/types/contacts';
import type { Bill } from '@/types/legislation';
import { ActionRow, EmptyNote, RowBones, RowGroup, TakeActionLogin } from './action-list';
import { HelpSteps, HowItWorks } from './how-it-works';
import { ListBar } from './list-bar';
import { LogContactDialog } from './log-contact-dialog';

type Opportunity = ContactOpportunity<Bill, LegislatorContact>;
type ContactFilter = 'toContact' | 'contacted';

/** In the order they matter: a veto is decided in days, a hearing over weeks. */
const GROUPS: { title: string; stages: ContactStage[] }[] = [
  { title: 'With the Governor', stages: ['override', 'intentToVeto', 'governor'] },
  { title: 'In conference', stages: ['conference'] },
  { title: 'Waiting for a hearing', stages: ['hearing'] },
];
const GOVERNOR_SUGGESTION = [GOVERNOR_OFFICE_RECIPIENT];
/** Contacts a row lists before "Show all". */
const HISTORY_PREVIEW = 3;

const HELP = [
  { title: 'Pick a bill', body: 'Bills you track show up when asking can move them: to get a hearing, or when the Governor has them.' },
  { title: 'Send the message', body: 'We find the right people and write a first draft. You send it from your own email or phone.' },
  { title: 'Say you did it', body: 'The bill moves to Contacted. If you’re in an organization, your team sees it too.' },
];

/** Bills the viewer tracks where asking someone helps right now, and who has already been asked. */
export function ContactLegislatorsView() {
  const { user, loading: authLoading } = useAuth();
  const { toContact, contacted, earlier, contacts, ready } = useContactOpportunities();
  // Opens on what is left to do, or on Contacted when nothing is.
  const [chosen, setChosen] = useState<ContactFilter | null>(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const pending = useHeldLoading(authLoading || (!!user && !ready && !contacts.error));

  const done = contacted.length + earlier.length;
  const filter = chosen ?? (ready && toContact.length === 0 && done > 0 ? 'contacted' : 'toContact');
  // The list rises in with the page once; after that, filters only fade it.
  const listKey = filter;
  const arriving = useFirstArrival(pending ? null : listKey);

  if (!authLoading && !user) {
    return (
      <TakeActionLogin title="Log in to contact legislators">
        You’ll see which of your bills a call or email can help, and who has already been asked.
      </TakeActionLogin>
    );
  }

  const count = (n: number) => (pending || contacts.error ? undefined : n);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 md:py-8">
      <PageIntro
        tone="blue"
        icon="/icons/pages/take-action.svg"
        title="Contact legislators"
        description={
          <>
            A call or email at the right time can move a bill.{' '}
            <HowItWorks title="How contacting legislators works" description="The message goes out from you, not from this site.">
              <HelpSteps steps={HELP} />
            </HowItWorks>
          </>
        }
      />
      <ListBar>
        <div data-page-tour="contact-pills" className="w-full sm:w-auto">
        <Choice
          label="Show"
          value={filter}
          onChange={setChosen}
          className="w-full sm:w-auto"
          options={[
            { value: 'toContact', label: 'To contact', tone: 'due', count: count(toContact.length) },
            { value: 'contacted', label: 'Contacted', tone: 'good', count: count(done) },
          ]}
        />
        </div>
      </ListBar>

      {pending ? (
        <RowBones />
      ) : contacts.error ? (
        <EmptyNote title="This list didn’t load" action={<Button variant="outline" onClick={contacts.refetch}>Try again</Button>}>
          Check your connection and try again.
        </EmptyNote>
      ) : (
        <div key={listKey} className={cn('space-y-8', arriving ? RISE_IN : APPEAR)} style={arriving ? riseDelay(2) : undefined}>
          {filter === 'toContact' && (
            toContact.length === 0 ? (
              <EmptyNote title="No one to contact right now" action={<Button asChild variant="outline"><Link href="/find-bills">Find bills to track</Link></Button>}>
                Bills you track show up here when a call or email can help.
              </EmptyNote>
            ) : (
              GROUPS.map(({ title, stages }) => {
                const items = toContact.filter((o) => o.stage && stages.includes(o.stage));
                return items.length > 0 && (
                  <RowGroup key={title} title={title} count={items.length}>
                    {items.map((item) => <OpportunityItem key={item.bill.id} item={item} />)}
                  </RowGroup>
                );
              })
            )
          )}
          {filter === 'contacted' && (
            <>
              {done === 0 && (
                <EmptyNote title="No one contacted yet">
                  Once you or your team contact someone about a bill, it shows up here.
                </EmptyNote>
              )}
              {contacted.length > 0 && (
                <ul className="space-y-2.5">
                  {contacted.map((item) => <OpportunityItem key={item.bill.id} item={item} />)}
                </ul>
              )}
              {earlier.length > 0 && (
                <div>
                  <Button variant="ghost" size="sm" className="-ml-3" aria-expanded={showEarlier || contacted.length === 0} onClick={() => setShowEarlier((v) => !v)}>
                    Nothing to ask now ({earlier.length})
                    <ChevronDown className={cn((showEarlier || contacted.length === 0) && 'rotate-180')} />
                  </Button>
                  {(showEarlier || contacted.length === 0) && (
                    <ul className={cn('mt-2 space-y-2.5', APPEAR)}>
                      {earlier.map((item) => <OpportunityItem key={item.bill.id} item={item} />)}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      <ScrollToTopButton label="Scroll back to top" />
    </div>
  );
}

function OpportunityItem({ item }: { item: Opportunity }) {
  const { bill, stage, contacts, covered, round } = item;
  const { user } = useAuth();
  const names = useCommitteeNames();
  const [logOpen, setLogOpen] = useState(false);
  // Same deadline and "due soon" rule as the bill's card on the board.
  const next = useMemo(() => billNextStep(bill, { act: true, contacts, now: new Date() }), [bill, contacts]);
  const trackedBy = trackedByTeammates(bill.tracked_by, user?.id);
  const positions = usePositions();
  const position = positions.positions[bill.id] ?? null;
  const side = stage && contactSide(position, stage);
  const toGovernor = stage === 'governor' || stage === 'intentToVeto';

  return (
    <ActionRow
      bill={{
        number: bill.bill_number,
        drafts: bill.drafts,
        title: bill.bill_title,
        nickname: bill.nickname ?? null,
        status: bill.current_bill_status,
        dead: bill.dead,
        latestStatusText: bill.latest_update?.statustext ?? null,
      }}
      action={
        stage
          ? {
              href: `/bills/${bill.id}/contact?from=${FROM_CONTACT}`,
              label: covered ? 'Contact again' : contactButtonLabel(stage),
              variant: covered ? 'outline' : next.needsHearingBy && (next.deadlineDaysAway ?? 99) <= 2 ? 'act' : 'act-outline',
            }
          : { href: `/tracker?${BILL_PARAM}=${bill.id}`, label: 'See the bill', variant: 'outline' }
      }
      tools={
        stage && !covered && (
          <>
            <Button variant="ghost" size="sm" className="max-md:h-10" onClick={() => setLogOpen(true)}>
              Mark as contacted
            </Button>
            <LogContactDialog
              open={logOpen}
              onOpenChange={setLogOpen}
              billId={bill.id}
              billNumber={bill.bill_number}
              stage={stage}
              round={round}
              suggestedRecipients={toGovernor ? GOVERNOR_SUGGESTION : undefined}
              defaultMethod={toGovernor ? 'form' : 'email'}
            />
          </>
        )
      }
    >
      {contacts.length === 0 && bill.description && (
        <p className="line-clamp-2 text-muted-foreground md:line-clamp-1">{bill.description}</p>
      )}
      {stage && !covered && (
        <p>
          <b>
            {contactAsk(stage, side, {
              committee: round ? committeeName(round.committee, names, currentChamber(bill.bill_number, bill.current_bill_status)) : undefined,
            })}
          </b>
          {next.needsHearingBy && next.nextDeadline && (
            <>. It needs a hearing by {new Date(`${next.nextDeadline.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</>
          )}
        </p>
      )}
      {stage && !covered && !positions.loading && (
        <p className={side === 'oppose' ? 'text-lehua' : side ? 'text-kalo' : 'text-muted-foreground'}>
          {position ? POSITION_SENTENCE[position] : 'You haven’t said where you stand'}
        </p>
      )}
      {trackedBy && <p className="text-muted-foreground">Tracked by {trackedBy}</p>}
      {contacts.length > 0 && <History contacts={contacts} billNumber={bill.bill_number} />}
    </ActionRow>
  );
}

/** Who has been asked about a bill, newest first. */
function History({ contacts, billNumber }: { contacts: LegislatorContact[]; billNumber: string }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? contacts : contacts.slice(0, HISTORY_PREVIEW);
  return (
    // Above the row's link, so its buttons can be pressed.
    <div className="relative z-10">
      <ul className="space-y-1">
        {shown.map((contact) => (
          <li key={contact.id}>
            {contactLine(contact)}
            {contact.mine && <RemoveContact contact={contact} billNumber={billNumber} />}
            {contact.note && <p className="text-muted-foreground">“{contact.note}”</p>}
          </li>
        ))}
      </ul>
      {contacts.length > HISTORY_PREVIEW && (
        <Button variant="link" className="mt-1 h-auto p-0" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${contacts.length}`}
        </Button>
      )}
    </div>
  );
}

function RemoveContact({ contact, billNumber }: { contact: LegislatorContact; billNumber: string }) {
  const { remove } = useContacts();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="link" className="ml-2 h-auto p-0 font-medium text-muted-foreground" aria-label={`Remove your contact with ${contact.recipient}`}>
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove your contact with {contact.recipient}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the record about {billNumber}{contact.note ? ', with its note' : ''}. It doesn’t unsend anything.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: 'destructive' })}
            onClick={() =>
              remove(contact.id).catch(() =>
                toast({ title: 'That wasn’t removed', description: 'Please try again.', variant: 'destructive' }),
              )
            }
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

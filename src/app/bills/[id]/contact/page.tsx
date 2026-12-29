'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ChevronDown, ExternalLink } from 'lucide-react';
import type { BillStatus } from '@/db/types';
import type { CommitteeChair } from '@/db/queries/committee-chairs';
import type { Conferee } from '@/db/queries/conferees';
import type { BillDetails } from '@/types/legislation';
import type { TestimonyPosition } from '@/types/testimony';
import { BillLoginWall } from '@/components/auth/bill-login-wall';
import { BillInfoButton } from '@/components/bills/bill-info-button';
import { PositionPicker } from '@/components/bills/position-picker';
import { BillReferencePanel } from '@/components/bills/bill-reference-panel';
import { ContactMessage, copyText } from '@/components/take-action/contact-message';
import {
  CallButton,
  ContactRow,
  LegislatorRow,
  MEMBER_DIRECTORY,
  PeopleGroup,
  type ContactPerson,
  type PersonContacts,
} from '@/components/take-action/contact-people';
import { LeadLine } from '@/components/take-action/lead-line';
import { LogContactDialog } from '@/components/take-action/log-contact-dialog';
import { WriterSkeleton } from '@/components/testimony/writer-skeleton';
import { FlowWalkthrough } from '@/components/tour/flow-walkthrough';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ClampText } from '@/components/ui/clamp-text';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useContacts } from '@/hooks/use-contacts';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePositions } from '@/hooks/use-positions';
import { toast } from '@/hooks/use-toast';
import { realName } from '@/lib/auth/profile';
import { RETURN_TO_PARAM } from '@/lib/bills/bill-dialog-url';
import { getNextDeadline, isEnacted } from '@/lib/bills/dead-bill';
import { isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { spacedNumber } from '@/lib/bills/bill-status-line';
import { APPEAR } from '@/lib/core/motion';
import { safeReturnPath } from '@/lib/core/safe-return-path';
import { cn, todayHawaii } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import { buildContactMessage, contactAsk, contactSide, contactSideChoices, type ContactSide } from '@/lib/legislators/contact-ask';
import {
  NAME_PLACEHOLDER,
  personalizeScript,
} from '@/lib/legislators/contact-script';
import { isSessionOver, sessionOverTitle } from '@/lib/bills/session-years';
import { contactButtonLabel, contactRoundFor, coversCurrentStage, type ContactRound } from '@/lib/legislators/contact-stage';
import {
  GOVERNOR_COMMENTS_URL,
  GOVERNOR_OFFICE_RECIPIENT,
  GOVERNOR_PHONE,
  getGovernorStage,
  parseIntroducers,
} from '@/lib/legislators/governor-contact';
import { takeActionBackHref } from '@/lib/take-action/routes';
import { resolveContactCommitteeStep } from '@/lib/testimony/committees';
import { isConferenceStatus, parseConferees, sortConfereesByRole } from '@/lib/testimony/conferees';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { isTestimonyUrgent } from '@/lib/testimony/testimony-eligibility';
import {
  CONTACT_WALKTHROUGH_KEY,
  REQUESTS_MATTER,
  contactWalkthrough,
  type ContactStage,
} from '@/lib/tour/flow-walkthroughs';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A deadline this close turns the first line Salmon, like testimony that is due. */
const DUE_SOON_DAYS = 2;

interface CommitteeGroup {
  code: string;
  name: string;
  chairs: CommitteeChair[];
}

function groupByCommittee(chairs: CommitteeChair[]): CommitteeGroup[] {
  const groups = new Map<string, CommitteeGroup>();
  for (const chair of chairs) {
    const group = groups.get(chair.committeeCode);
    if (group) group.chairs.push(chair);
    else groups.set(chair.committeeCode, { code: chair.committeeCode, name: chair.committeeName, chairs: [chair] });
  }
  return [...groups.values()];
}

/** What contacting someone about this bill asks for, by where the bill is. */
function stageOf(bill: BillDetails): ContactStage {
  const governor = getGovernorStage(bill.current_bill_status, bill.updates);
  if (governor === 'vetoed') return 'override';
  if (governor) return governor === 'intentToVeto' ? 'intentToVeto' : 'governor';
  return isConferenceStatus(bill.current_bill_status) ? 'conference' : 'hearing';
}

export default function ContactLegislatorPage() {
  const { id: billId } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isMobile = useIsMobile();
  const { user, loading: authLoading } = useAuth();
  const { items: contacts, log, remove } = useContacts();
  const userName = realName(user) ?? undefined;

  // Back returns to where the user came from: the bill dialog's host page
  // (`returnTo`, validated), else the Take Action tab it came from, else home.
  const backHref = safeReturnPath(searchParams.get(RETURN_TO_PARAM))
    ?? takeActionBackHref(searchParams.get('from'));
  const goBack = () => router.push(backHref);

  const [bill, setBill] = useState<BillDetails | null>(null);
  const [chairs, setChairs] = useState<CommitteeChair[]>([]);
  // At conference its conferees; after a final veto its introducers, who can lead an override.
  const [members, setMembers] = useState<Conferee[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLater, setShowLater] = useState(false);
  // "Mark as contacted": closed, open for one person, or for someone not listed here (null).
  const [logFor, setLogFor] = useState<{ person: ContactPerson | null } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const { positions, loading: loadingPositions, setPosition } = usePositions();

  // One message for everyone on the page, the user's to edit once the bill loads.
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [callScript, setCallScript] = useState('');

  useEffect(() => {
    if (!billId) return;
    let cancelled = false;
    (async () => {
      try {
        const details = await data.bills.getBillDetails({ billId });
        if (cancelled) return;
        details.updates = [...(details.updates ?? [])].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
        setBill(details);
        if (details.dead) return;
        const stage = stageOf(details);
        if (stage === 'override' || stage === 'conference') {
          const parsed = stage === 'override'
            ? parseIntroducers(details.introducer, details.bill_number ?? '')
            : parseConferees(details.updates);
          const list = parsed.length > 0 ? await data.legislators.getConferees(billId, parsed) : [];
          if (!cancelled) setMembers(list);
        } else if (stage === 'hearing') {
          const list = await data.legislators.getChairs(billId, details.committee_assignment ?? null);
          if (!cancelled) setChairs(list);
        }
      } catch {
        if (!cancelled) toast({ title: 'Couldn’t load who to contact', description: 'Please refresh the page.', variant: 'destructive' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [billId]);

  const stage = bill ? stageOf(bill) : null;

  // The committee step the bill is in. A joint referral (HHS/WAE) is heard by both
  // together, so both come first. If it can't be worked out, the first committee does.
  const { current, later } = useMemo(() => {
    const groups = groupByCommittee(chairs);
    const step = new Set(bill ? resolveContactCommitteeStep(bill) ?? [] : []);
    const matched = groups.filter((g) => step.has(g.code));
    const first = matched.length > 0 ? matched : groups.slice(0, 1);
    return { current: first, later: groups.filter((g) => !first.includes(g)) };
  }, [bill, chairs]);
  // The committee furthest along names the ask; the cards show the same name.
  const committeeName = current.at(-1)?.name;

  // Where they stand decides what the message asks for. Nothing is written until they say.
  const position = bill ? positions[bill.id] ?? null : null;
  const side = stage ? contactSide(position, stage) : null;
  // The message as we wrote it, to tell whether it has been changed since.
  const written = useRef({ body: '', call: '' });
  // A name typed on the page, for someone whose account has none.
  const typedName = useRef<string>();
  // The last "do this first" message, cleared once they have done it.
  const blockedToast = useRef<ReturnType<typeof toast>>();
  const [askSide, setAskSide] = useState<TestimonyPosition | null>(null);

  useEffect(() => {
    if (!bill || loading || !side) return;
    const message = buildContactMessage({
      stage: stageOf(bill),
      side,
      billNumber: bill.bill_number,
      billTitle: bill.bill_title ?? null,
      userName: userName ?? typedName.current,
      committeeName,
      hearingSet: isTestimonyUrgent(bill.current_bill_status as BillStatus),
    });
    written.current = { body: message.body, call: message.call };
    setSubject(message.subject);
    setBody(message.body);
    setCallScript(message.call);
  }, [bill, loading, committeeName, userName, side]);

  /** Fills in a name without counting it as a change to the message. */
  const sign = (name: string) => {
    typedName.current = name;
    blockedToast.current?.dismiss();
    const fill = (text: string) => text.replaceAll(NAME_PLACEHOLDER, name);
    written.current = { body: fill(written.current.body), call: fill(written.current.call) };
    setBody(fill);
    setCallScript(fill);
  };

  const chooseSide = (next: TestimonyPosition) => {
    if (!bill) return;
    blockedToast.current?.dismiss();
    // Their own words would be lost, so ask first.
    if (side && (body !== written.current.body || callScript !== written.current.call)) setAskSide(next);
    else void setPosition(bill.id, next);
  };

  /** Stops a message going out before they say where they stand, or unsigned. True when it did. */
  const blocked = useCallback(() => {
    const stop = (title: string, description: string, field: HTMLElement | null | undefined) => {
      blockedToast.current = toast({ title, description, variant: 'destructive' });
      field?.scrollIntoView({ block: 'center' });
      field?.focus({ preventScroll: true });
      return true;
    };
    if (!side) return stop('Say where you stand first', 'We’ll start the message for you.', sideRef.current?.querySelector('button'));
    if (body.includes(NAME_PLACEHOLDER)) return stop('Add your name first', 'It goes at the end of your message.', nameRef.current);
    return false;
  }, [body, side]);

  const showBones = useHeldLoading(authLoading || (!!user && (loading || loadingPositions)));
  if (showBones) return <WriterSkeleton title="Contact" onBack={goBack} />;

  if (!user) {
    return (
      <BillLoginWall billId={billId} kind="contact" onBack={goBack}>
        You’ll get a message ready to send, and a record of who you’ve contacted.
      </BillLoginWall>
    );
  }
  if (!bill || !stage) {
    return <Closed title="This page didn’t load" onBack={goBack}>Please refresh and try again.</Closed>;
  }
  if (isEnacted(bill.current_bill_status)) {
    return <Closed title={`${bill.bill_number} is law`} onBack={goBack}>There’s no one left to ask about it.</Closed>;
  }
  if (isSessionOver(bill)) {
    return <Closed title={sessionOverTitle(bill.year)} onBack={goBack}>There’s no one left to ask about {bill.bill_number}.</Closed>;
  }
  if (bill.dead) {
    return <Closed title={`${bill.bill_number} failed`} onBack={goBack}>There’s no one left to ask about it this session.</Closed>;
  }

  const round = stage === 'hearing' ? contactRoundFor(bill) : null;
  const latestUpdateDate = bill.updates[0]?.date;
  const contactsFor = (person: ContactPerson): PersonContacts => ({
    records: (contacts ?? []).filter(
      (c) => c.billId === bill.id && c.recipient === person.name && coversCurrentStage([c], stage, latestUpdateDate, person.round),
    ),
    log: (method) => log({ billId: bill.id, stage, round: person.round, recipients: [person.name], method }),
    undo: remove,
    openLog: () => setLogFor({ person }),
  });

  const chairPerson = (chair: CommitteeChair, askRound: ContactRound | null): ContactPerson => ({
    name: chair.legislatorName,
    role: chair.role === 'chair' ? 'Chair' : 'Vice-chair',
    email: chair.email,
    phone: chair.phone,
    round: askRound,
  });
  const memberPerson = (member: Conferee): ContactPerson => ({
    name: member.legislatorName,
    role: stage === 'override' ? 'Introducer' : member.role === 'Conferee' ? 'Conferee' : `Conference ${member.role.toLowerCase()}`,
    email: member.email,
    phone: member.phone,
    round: null,
  });
  const governor: ContactPerson = {
    name: GOVERNOR_OFFICE_RECIPIENT, role: 'Takes messages through a form, not by email', email: null, phone: GOVERNOR_PHONE, round: null,
  };

  const toGovernor = stage === 'governor' || stage === 'intentToVeto';
  const groups: { title: string; people: ContactPerson[] }[] = toGovernor
    ? []
    : stage === 'hearing'
      ? current.map((g) => ({ title: g.name, people: g.chairs.map((c) => chairPerson(c, round)) }))
      : (['House', 'Senate'] as const)
          .map((chamber) => ({
            title: stage === 'override' ? `${chamber} introducers` : `${chamber} conferees`,
            people: sortConfereesByRole(members.filter((m) => m.chamber === chamber)).map(memberPerson),
          }))
          .filter((g) => g.people.length > 0);
  // Asked for its own committee, so it never counts as asking the one holding the bill now.
  const laterGroups = later.map((g) => ({
    title: g.name,
    people: g.chairs.map((c) => chairPerson(c, { chamber: c.chamber === 'House' ? 'house' : 'senate', committee: g.code })),
  }));
  const listed = toGovernor ? [governor] : groups.flatMap((g) => g.people);
  // An override can be asked of anyone, so its page stays useful with no introducers on file.
  const hasContacts = listed.length > 0 || stage === 'override';

  const row = (person: ContactPerson, quiet = false) => (
    <LegislatorRow
      key={`${person.name}-${person.role}`}
      person={person}
      contacts={contactsFor(person)}
      subject={subject}
      message={personalizeScript(body, { legislatorName: person.name })}
      blocked={blocked}
      quiet={quiet}
    />
  );
  const referencePanel = <BillReferencePanel bill={bill} />;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="sm" className="-ml-2 px-2" onClick={goBack} aria-label="Back">
            <ArrowLeft />
            <span className="hidden sm:inline">Back</span>
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold">{contactButtonLabel(stage)} about {bill.bill_number}</h1>
            <ClampText lines={1} className="text-[13px] text-muted-foreground">{bill.bill_title}</ClampText>
          </div>
        </div>
        {/* Nothing to tour without anyone to contact, and it would use up the first visit's tour. */}
        {hasContacts && (
          <FlowWalkthrough
            walkthrough={contactWalkthrough({ stage, billNumber: bill.bill_number, committeeName })}
            storageKey={CONTACT_WALKTHROUGH_KEY}
            quiet
          />
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        {!isMobile && (
          <aside className="w-[300px] shrink-0 border-r bg-paper-sunk/50 lg:w-[340px]" data-flow-tour="reference">{referencePanel}</aside>
        )}

        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className={cn('mx-auto max-w-3xl space-y-5 px-4 py-4 sm:px-6 sm:py-6 xl:max-w-6xl', APPEAR)}>
            {hasContacts && (
              <section ref={sideRef} aria-labelledby="side-title">
                <h2 id="side-title" className="mb-2.5 font-display text-xl font-extrabold tracking-[-0.01em]">
                  Where do you stand on {spacedNumber(bill.bill_number)}?
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <PositionPicker value={side} onChange={chooseSide} choices={contactSideChoices(stage)} />
                  <p className="text-sm text-muted-foreground">
                    {side ? 'Only you can see this.' : 'Choose one and we’ll start the message for you.'}
                  </p>
                </div>
              </section>
            )}
            <div data-flow-tour="goal">
              <Ask bill={bill} stage={stage} side={side} committees={current.map((g) => g.name)} hasContacts={hasContacts} />
            </div>

            {hasContacts && (
              <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
                <div className="min-w-0 space-y-5" data-flow-tour="contacts">
                  <div className="space-y-5" data-flow-tour="committee">
                    {toGovernor && (
                      <PeopleGroup title="Who to contact">
                        <ContactRow name={governor.name} role={governor.role} contacts={contactsFor(governor)}>
                          {(started) => {
                            const openForm = (e: React.MouseEvent) => {
                              if (blocked()) return e.preventDefault();
                              void copyText(body);
                              started('form');
                            };
                            return (
                              <>
                                <Button asChild size="sm">
                                  <a href={GOVERNOR_COMMENTS_URL} target="_blank" rel="noopener noreferrer" onClick={openForm}>
                                    <ExternalLink />
                                    Copy message and open form
                                    <NewTabHint />
                                  </a>
                                </Button>
                                <CallButton phone={GOVERNOR_PHONE} onClick={() => started('call')} />
                              </>
                            );
                          }}
                        </ContactRow>
                      </PeopleGroup>
                    )}
                    {groups.map((g) => <PeopleGroup key={g.title} title={g.title}>{g.people.map((p) => row(p))}</PeopleGroup>)}
                  </div>

                  {stage === 'override' && (
                    <p className="text-sm">
                      Ask your own House and Senate members too. Find them in the {MEMBER_DIRECTORY}.
                    </p>
                  )}

                  {laterGroups.length > 0 && (
                    <div data-flow-tour="other-committees">
                      <Button variant="ghost" size="sm" className="-ml-3" aria-expanded={showLater} onClick={() => setShowLater((v) => !v)}>
                        Other committees on its path ({laterGroups.length})
                        <ChevronDown className={cn(showLater && 'rotate-180')} />
                      </Button>
                      {showLater && (
                        <div className={cn('mt-2 space-y-5', APPEAR)}>
                          <p className="text-sm">They don’t have the bill now, so asking them for a hearing won’t help yet.</p>
                          {laterGroups.map((g) => <PeopleGroup key={g.title} title={g.title}>{g.people.map((p) => row(p, true))}</PeopleGroup>)}
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-sm">
                    Contacted someone else?{' '}
                    <Button variant="link" className="h-auto p-0" onClick={() => setLogFor({ person: null })}>Add them</Button>
                  </p>
                </div>

                <div className="min-w-0 xl:sticky xl:top-6">
                  {side && <ContactMessage
                    writtenLabel={toGovernor ? 'Message' : 'Email'}
                    reminder={side === 'support_with_amendments' ? 'Say what you’d change, and why.' : 'Add a sentence about why this matters to you.'}
                    tip={toGovernor ? undefined : 'Each person is greeted by name.'}
                    subject={subject}
                    body={body}
                    onBodyChange={setBody}
                    callScript={callScript}
                    onCallScriptChange={setCallScript}
                    nameRef={nameRef}
                    onSign={sign}
                    blocked={blocked}
                  />}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Phones: a bar of its own, so nothing floats over the buttons. */}
      {isMobile && (
        <div className="flex shrink-0 border-t bg-background px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <BillInfoButton panel={referencePanel} className="flex-1" />
        </div>
      )}

      <AlertDialog open={askSide !== null} onOpenChange={(open) => !open && setAskSide(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start the message over?</AlertDialogTitle>
            <AlertDialogDescription>
              Changing where you stand writes a new message, and the changes you made to this one will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep this message</AlertDialogCancel>
            <AlertDialogAction onClick={() => void setPosition(bill.id, askSide)}>Start over</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LogContactDialog
        open={logFor !== null}
        onOpenChange={(open) => !open && setLogFor(null)}
        billId={bill.id}
        billNumber={bill.bill_number}
        stage={stage}
        round={logFor?.person ? logFor.person.round : round}
        suggestedRecipients={[...new Set([...(logFor?.person ? [logFor.person.name] : []), ...listed.map((p) => p.name)])]}
        roles={Object.fromEntries([...laterGroups.flatMap((g) => g.people), ...listed].filter((p) => p !== governor).map((p) => [p.name, p.role]))}
        preselected={logFor?.person?.name}
        defaultMethod={toGovernor ? 'form' : 'email'}
      />
    </div>
  );
}

/** What to ask for and why now: the first thing on the page. */
function Ask({ bill, stage, side, committees, hasContacts }: {
  bill: BillDetails;
  stage: ContactStage;
  /** Null until they say where they stand. */
  side: ContactSide | null;
  /** Names of the committees holding the bill (more than one for a joint hearing). */
  committees: string[];
  hasContacts: boolean;
}) {
  const number = bill.bill_number;
  const ask = side && contactAsk(stage, side, { committee: committees.join(' and '), bill: number });
  switch (stage) {
    case 'hearing': {
      if (!hasContacts) {
        return (
          <LeadLine label="What to ask" tone="quiet" title="No one to ask yet">
            {number} hasn’t been sent to a committee. Once it is, its chair shows up here.
          </LeadLine>
        );
      }
      // Asking for a hearing that is already set wastes the reader's time; testimony is what counts now.
      if (isTestimonyUrgent(bill.current_bill_status as BillStatus)) {
        return (
          <LeadLine label="What to ask" tone="set" title={`${number} already has a hearing`}>
            Testimony helps most now.{' '}
            <Link href={`/bills/${bill.id}/testimony`} className="font-semibold text-primary underline underline-offset-[3px]">
              Write testimony
            </Link>
          </LeadLine>
        );
      }
      const deadline = isAwaitingHearing(bill.current_bill_status) && bill.committee_assignment
        ? getNextDeadline(number, bill.current_bill_status as BillStatus, bill.committee_assignment, deadlinesForYear(bill.year), todayHawaii())
        : null;
      const daysAway = deadline ? Math.ceil((new Date(`${deadline.date}T00:00:00`).getTime() - Date.now()) / DAY_MS) : null;
      return (
        <LeadLine
          label="What to ask"
          tone={daysAway !== null && daysAway <= DUE_SOON_DAYS ? 'soon' : 'set'}
          title={ask ?? `${committees.join(' and ')} ${committees.length > 1 ? 'have' : 'has'} ${number}`}
        >
          {deadline && (
            <>
              It needs a hearing by{' '}
              <b>{new Date(`${deadline.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</b>, or it stops here.{' '}
            </>
          )}
          {!deadline && (side === 'oppose' ? 'Without a hearing, the bill stops here. ' : 'It needs a hearing to move forward. ')}
          {committees.length > 1 && 'Both committees hear it together, so contact both. '}
          {side && side !== 'oppose' && REQUESTS_MATTER}
        </LeadLine>
      );
    }
    case 'conference':
      return hasContacts ? (
        <LeadLine label="What to ask" tone="set" title={ask ?? `The conferees are settling ${number}`}>
          The House and Senate passed different versions. These members have to settle on one, or the bill stops here.
        </LeadLine>
      ) : (
        <LeadLine label="What to ask" tone="quiet" title="No one to ask yet">
          {number} is in conference, but its conferees haven’t been named. They show up here once they are.
        </LeadLine>
      );
    case 'governor':
      return (
        <LeadLine label="What to ask" tone="set" title={ask ?? `The Governor has ${number}`}>
          It passed the Legislature. The Governor decides what happens next.
        </LeadLine>
      );
    case 'intentToVeto':
      return (
        <LeadLine label="What to ask" tone="set" title={ask ?? `The Governor may veto ${number}`}>
          It’s on the list of bills the Governor may veto. That isn’t final yet.
        </LeadLine>
      );
    case 'override':
      return (
        <LeadLine label="What to ask" tone="set" title={ask ?? `The Governor vetoed ${number}`}>
          Overriding it takes a two-thirds vote in each chamber. The people who introduced the bill are the most likely to lead that.
        </LeadLine>
      );
  }
}

/** A page with nothing to do on it: signed out, or the bill is finished. */
function Closed({ title, children, action, onBack }: { title: string; children: ReactNode; action?: ReactNode; onBack: () => void }) {
  return (
    <div className="flex h-dvh items-center justify-center p-4">
      <div className={cn('max-w-sm rounded-xl border bg-card p-6 text-center', APPEAR)}>
        <h1 className="mb-1 font-display text-xl font-extrabold tracking-[-0.01em]">{title}</h1>
        <p className="mb-4 text-sm text-muted-foreground">{children}</p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={onBack}>Back</Button>
          {action}
        </div>
      </div>
    </div>
  );
}

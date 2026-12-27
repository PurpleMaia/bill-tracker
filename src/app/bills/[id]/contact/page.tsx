'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import type { BillDetails } from '@/types/legislation';
import { data } from '@/lib/data-client';
import { safeReturnPath } from '@/lib/core/safe-return-path';
import { RETURN_TO_PARAM } from '@/lib/bills/bill-dialog-url';
import { takeActionBackHref } from '@/lib/take-action/routes';
import type { CommitteeChair } from '@/db/queries/committee-chairs';
import type { Conferee } from '@/db/queries/conferees';
import {
  NAME_PLACEHOLDER,
  buildBaseScript,
  buildCallScript,
  buildConferenceBaseScript,
  buildConferenceCallScript,
  buildOverrideBaseScript,
  buildOverrideCallScript,
  personalizeScript,
} from '@/lib/legislators/contact-script';
import { parseConferees, isConferenceStatus, sortConfereesByRole } from '@/lib/testimony/conferees';
import {
  buildGovernorBaseScript,
  buildGovernorCallScript,
  GOVERNOR_COMMENTS_URL,
  GOVERNOR_CONTACT_URL,
  GOVERNOR_OFFICE_RECIPIENT,
  GOVERNOR_PHONE,
  getGovernorStage,
  parseIntroducers,
} from '@/lib/legislators/governor-contact';
import {
  committeeFullName,
  hasJointReferral,
  resolveContactCommitteeStep,
  JOINT_REFERRAL_NOTE,
} from '@/lib/testimony/committees';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { realName } from '@/lib/auth/profile';
import { LoginLink } from '@/components/auth/login-link';
import { LogContactDialog } from '@/components/take-action/log-contact-dialog';
import { AdvocacyHelpLinks } from '@/components/take-action/advocacy-help-links';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { ClampText } from '@/components/ui/clamp-text';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BillReferencePanel } from '@/components/bills/bill-reference-panel';
import { BillInfoButton } from '@/components/bills/bill-info-button';
import { FlowWalkthrough } from '@/components/tour/flow-walkthrough';
import { CONTACT_WALKTHROUGH_KEY, REQUESTS_MATTER, contactWalkthrough, type ContactStage } from '@/lib/tour/flow-walkthroughs';
import { contactRoundFor } from '@/lib/legislators/contact-stage';
import { isEnacted } from '@/lib/bills/dead-bill';
import { cn } from '@/lib/core/utils';
import { RISE_IN, riseDelay } from '@/lib/core/motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Gavel,
  Info,
  Landmark,
  Loader2,
  Lock,
  LogIn,
  MessageSquareText,
  Mail,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { NewTabHint } from '@/components/ui/new-tab-hint';

interface CommitteeGroup {
  code: string;
  name: string;
  chairs: CommitteeChair[];
}

function groupByCommittee(chairs: CommitteeChair[]): CommitteeGroup[] {
  const order: string[] = [];
  const map = new Map<string, CommitteeGroup>();
  for (const c of chairs) {
    let group = map.get(c.committeeCode);
    if (!group) {
      group = { code: c.committeeCode, name: c.committeeName, chairs: [] };
      map.set(c.committeeCode, group);
      order.push(c.committeeCode);
    }
    group.chairs.push(c);
  }
  return order.map((code) => map.get(code)!);
}

export default function ContactLegislatorPage() {
  const { id: billId } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isMobile = useIsMobile();
  const committeeNames = useCommitteeNames();
  const { user, loading: authLoading } = useAuth();
  const userName = realName(user) ?? undefined;
  const [logOpen, setLogOpen] = useState(false);

  // Back returns to where the user came from: the bill dialog's host page
  // (`returnTo`, validated), else the Take Action tab it came from, else home.
  const backHref = safeReturnPath(searchParams.get(RETURN_TO_PARAM))
    ?? takeActionBackHref(searchParams.get('from'));

  const [bill, setBill] = useState<BillDetails | null>(null);
  const [chairs, setChairs] = useState<CommitteeChair[]>([]);
  const [conferees, setConferees] = useState<Conferee[]>([]);
  // After a final veto: the bill's introducers, resolved like conferees (surname
  // match against the legislators table).
  const [introducers, setIntroducers] = useState<Conferee[]>([]);
  const [loading, setLoading] = useState(true);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  // The shared, user-editable scripts, seeded once the bill loads.
  const [scriptBody, setScriptBody] = useState<string>('');
  const [scriptSubject, setScriptSubject] = useState<string>('');
  const [callScript, setCallScript] = useState<string>('');

  useEffect(() => {
    if (!billId) return;
    let cancelled = false;
    (async () => {
      try {
        const details = await data.bills.getBillDetails({ billId });
        if (cancelled) return;
        setBill(details);
        const stage = getGovernorStage(details?.current_bill_status, details?.updates);
        if (stage) {
          // A failed bill has no one to contact (rendered as a closed state), and
          // before a final veto the page addresses the Governor's office (static
          // links + phone) — no lookup either way. After a final veto, look up
          // the introducers to lead an override.
          if (stage === 'vetoed' && !details?.dead) {
            const parsed = parseIntroducers(details?.introducer, details?.bill_number ?? '');
            const list = parsed.length > 0 ? await data.legislators.getConferees(billId, parsed) : [];
            if (!cancelled) setIntroducers(list);
          }
          return;
        }
        // At conference the actionable contacts are the appointed conferees
        // (parsed from status text), not the committee chairs.
        if (isConferenceStatus(details?.current_bill_status)) {
          const parsed = parseConferees(details?.updates ?? []);
          const list = parsed.length > 0 ? await data.legislators.getConferees(billId, parsed) : [];
          if (!cancelled) setConferees(list);
        } else {
          const list = await data.legislators.getChairs(billId, details?.committee_assignment ?? null);
          if (!cancelled) setChairs(list);
        }
      } catch {
        if (!cancelled) toast({ title: 'Error', description: 'Could not load contacts.', variant: 'destructive' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [billId]);

  const atConference = isConferenceStatus(bill?.current_bill_status);
  const governorStage = getGovernorStage(bill?.current_bill_status, bill?.updates);
  const groups = useMemo(() => groupByCommittee(chairs), [chairs]);
  const hasChairs = chairs.length > 0;

  // The committee step the bill is currently in: the stored value when present,
  // else computed live. For a JOINT referral (HHS/WAE) both committees hear it
  // together, so BOTH are foregrounded; null when out of committee.
  const step = useMemo(() => (bill ? resolveContactCommitteeStep(bill) : null), [bill]);

  // Primary code for the script wording: the furthest-along committee of a joint step.
  const currentCode = step ? step[step.length - 1] : null;
  const currentCodes = useMemo(() => new Set(step ?? []), [step]);
  const currentGroups = useMemo(() => {
    const matched = groups.filter((g) => currentCodes.has(g.code));
    // Fall back to the first group so a bill whose inference misses still shows
    // someone to contact rather than an empty foreground.
    return matched.length > 0 ? matched : groups.slice(0, 1);
  }, [groups, currentCodes]);
  const otherGroups = useMemo(
    () => groups.filter((g) => !currentGroups.includes(g)),
    [groups, currentGroups],
  );

  // Word the script for the primary current committee (the one furthest along).
  const currentGroup = useMemo(
    () => currentGroups.find((g) => g.code === currentCode) ?? currentGroups[0] ?? null,
    [currentGroups, currentCode],
  );

  // The committee's display name: prefer the current group's DB name (the same
  // string the contact cards show) so the script and the cards never disagree;
  // fall back to the code's mapped full name if no chair group matched.
  const currentCommitteeName = currentGroup?.name ?? (currentCode ? committeeFullName(currentCode, committeeNames) : undefined);

  // Seed the shared scripts once the bill and its current committee are known.
  useEffect(() => {
    if (!bill) return;
    const input = { billNumber: bill.bill_number, billTitle: bill.bill_title ?? null, userName };
    // Each stage has its own ask: override (after a final veto), sign/reconsider
    // (Governor), reach agreement (conference), or schedule a hearing (chairs).
    const stage = getGovernorStage(bill.current_bill_status, bill.updates);
    let base: { subject: string; body: string };
    let call: string;
    if (stage === 'vetoed') {
      base = buildOverrideBaseScript(input);
      call = buildOverrideCallScript(input);
    } else if (stage) {
      const intentToVeto = stage === 'intentToVeto';
      base = buildGovernorBaseScript({ ...input, intentToVeto });
      call = buildGovernorCallScript({ ...input, intentToVeto });
    } else if (isConferenceStatus(bill.current_bill_status)) {
      base = buildConferenceBaseScript(input);
      call = buildConferenceCallScript(input);
    } else {
      base = buildBaseScript({ ...input, committeeName: currentCommitteeName });
      call = buildCallScript({ ...input, committeeName: currentCommitteeName });
    }
    setScriptBody(base.body);
    setScriptSubject(base.subject);
    setCallScript(call);
  }, [bill, currentCommitteeName, userName]);

  const referencePanel = bill ? <BillReferencePanel bill={bill} /> : null;

  // Contacting is for signed-in users (the bill dialog already gates its
  // button); a pasted URL gets the same wall.
  if (!authLoading && !user) {
    return (
      <div className={cn('flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center', RISE_IN)}>
        <Lock className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Login to contact legislators</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            Get a ready-to-send email and call script for the people who can act on this bill, and
            keep track of who you have contacted.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push(backHref)}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back
          </Button>
          <Button asChild>
            <LoginLink>
              <LogIn className="mr-1.5 h-4 w-4" />
              Login
            </LoginLink>
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return <ContactSkeleton onBack={() => router.push(backHref)} />;
  }

  // A bill signed into law is done — legislators can no longer act on it. Guard
  // the route so a directly-pasted URL can't bypass the disabled Contact button.
  if (bill && isEnacted(bill.current_bill_status)) {
    return (
      <div className={cn('flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center', RISE_IN)}>
        <ShieldCheck className="h-10 w-10 text-green-700" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">This bill has become law</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            {bill.bill_number} has been signed into law. Legislators can no longer act on it, so
            there is no one to contact about it.
          </p>
        </div>
        <Button variant="outline" onClick={() => router.push(backHref)}>
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back
        </Button>
      </div>
    );
  }

  // A failed bill has no one left to ask at any stage — matches the briefing
  // (no contact step) and the dialog's disabled Contact.
  if (bill?.dead) {
    return (
      <div className={cn('flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center', RISE_IN)}>
        <Landmark className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">This bill is no longer moving</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            {bill.bill_number} has been marked failed, so there is no one left to contact about it.
          </p>
        </div>
        <Button variant="outline" onClick={() => router.push(backHref)}>
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back
        </Button>
      </div>
    );
  }

  const pageTitle =
    governorStage === 'vetoed'
      ? 'Urge a Veto Override'
      : governorStage
        ? 'Contact the Governor'
        : atConference
          ? 'Contact Conferees'
          : 'Request a Hearing';
  const contactStage: ContactStage =
    governorStage === 'vetoed'
      ? 'override'
      : governorStage === 'intentToVeto'
        ? 'intentToVeto'
        : governorStage
          ? 'governor'
          : atConference
            ? 'conference'
            : 'hearing';
  // Mirrors the render below: everything but the two empty states has contacts.
  const hasContacts = governorStage !== null || (atConference ? conferees.length > 0 : hasChairs);
  // Who "Mark as contacted" offers, matching the cards on screen.
  const suggestedRecipients =
    contactStage === 'override'
      ? introducers.map((c) => c.legislatorName)
      : governorStage
        ? [GOVERNOR_OFFICE_RECIPIENT]
        : atConference
          ? conferees.map((c) => c.legislatorName)
          : [...currentGroups, ...otherGroups].flatMap((g) => g.chairs.map((c) => c.legislatorName));
  const uniqueRecipients = [...new Set(suggestedRecipients.filter(Boolean))];

  return (
    <div className="flex h-dvh flex-col">
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => router.push(backHref)} aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
            <span className="ml-1 hidden sm:inline">Back</span>
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold">
              {pageTitle}{bill ? ` — ${bill.bill_number}` : ''}
            </h1>
            {bill?.bill_title && <ClampText lines={1} className="text-xs text-muted-foreground">{bill.bill_title}</ClampText>}
          </div>
        </div>
        {/* Only where there's someone to contact: the empty states have no scripts or
            recipients to tour, and running it there would use up the first-visit tour. */}
        {bill && hasContacts && (
          <div className="flex shrink-0 items-center gap-2">
            {!isMobile && (
              <Button size="sm" variant="outline" className="h-8" onClick={() => setLogOpen(true)}>
                <CheckCircle2 className="h-4 w-4" />
                Mark as contacted
              </Button>
            )}
            <FlowWalkthrough
              walkthrough={contactWalkthrough({
                stage: contactStage,
                billNumber: bill.bill_number,
                committeeName: currentCommitteeName,
              })}
              storageKey={CONTACT_WALKTHROUGH_KEY}
            />
            <LogContactDialog
              open={logOpen}
              onOpenChange={setLogOpen}
              billId={bill.id}
              billNumber={bill.bill_number}
              stage={contactStage}
              round={contactStage === 'hearing' ? contactRoundFor(bill) : null}
              suggestedRecipients={uniqueRecipients}
              defaultMethod={governorStage && governorStage !== 'vetoed' ? 'form' : 'email'}
            />
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Reference panel — collapsible sidebar on desktop, sheet on mobile */}
        {!isMobile && referencePanel && (
          panelCollapsed ? (
            <aside className={cn('flex w-10 shrink-0 flex-col items-center border-r bg-muted/20 py-2', RISE_IN)} style={riseDelay(1)} data-flow-tour="reference">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setPanelCollapsed(false)}
                aria-label="Show bill information"
                title="Show bill information"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </aside>
          ) : (
            <aside className={cn('flex w-[340px] shrink-0 flex-col border-r bg-muted/20', RISE_IN)} style={riseDelay(1)} data-flow-tour="reference">
              <div className="flex items-center justify-between border-b px-3 py-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Bill info</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPanelCollapsed(true)}
                  aria-label="Hide bill information"
                  title="Hide bill information"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1">{referencePanel}</div>
            </aside>
          )
        )}

        <main className="min-w-0 flex-1 overflow-y-auto">
          <div
            className={[
              'mx-auto space-y-4 px-4 pt-3 sm:px-6 sm:pt-4',
              panelCollapsed ? 'max-w-6xl' : 'max-w-5xl',
              'pb-4 sm:pb-6',
            ].join(' ')}
          >
            <div className={RISE_IN}>
              {governorStage === 'vetoed' ? (
                <ComposeConference
                  variant="override"
                  conferees={introducers}
                  subject={scriptSubject}
                  body={scriptBody}
                  onChange={setScriptBody}
                  callScript={callScript}
                  onCallChange={setCallScript}
                  panelCollapsed={panelCollapsed}
                />
              ) : governorStage ? (
                <ComposeGovernor
                  intentToVeto={governorStage === 'intentToVeto'}
                  subject={scriptSubject}
                  body={scriptBody}
                  onChange={setScriptBody}
                  callScript={callScript}
                  onCallChange={setCallScript}
                  panelCollapsed={panelCollapsed}
                />
              ) : atConference ? (
                conferees.length === 0 ? (
                  <ConfereesAwaitingState />
                ) : (
                  <ComposeConference
                    variant="conference"
                    conferees={conferees}
                    subject={scriptSubject}
                    body={scriptBody}
                    onChange={setScriptBody}
                    callScript={callScript}
                    onCallChange={setCallScript}
                    panelCollapsed={panelCollapsed}
                  />
                )
              ) : !hasChairs ? (
                <EmptyState />
              ) : (
                <Compose
                  currentGroups={currentGroups}
                  otherGroups={otherGroups}
                  isJointReferral={hasJointReferral(bill?.committee_assignment)}
                  subject={scriptSubject}
                  body={scriptBody}
                  onChange={setScriptBody}
                  callScript={callScript}
                  onCallChange={setCallScript}
                  panelCollapsed={panelCollapsed}
                />
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Phones: a bar of its own, so nothing floats over the Email buttons. */}
      {isMobile && referencePanel && (
        <div className="flex shrink-0 gap-2 border-t bg-background px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <BillInfoButton panel={referencePanel} className="flex-1" />
          {hasContacts && (
            <Button variant="outline" className="flex-1" onClick={() => setLogOpen(true)}>
              Mark as contacted
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/* ----------------------------- Script tabs ----------------------------- */

/** Underline tabs across the top of the scripts card; the active one is marked in teal. */
const SCRIPT_TAB =
  '-mb-px flex-1 gap-1.5 rounded-none rounded-t-lg border-b-2 border-transparent px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground sm:flex-none data-[state=active]:border-primary data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none';

/** Both script boxes share one height, so switching tabs doesn't make the card jump. */
const SCRIPT_BOX = 'h-48 min-h-[8rem] resize-y font-mono text-sm leading-relaxed lg:h-[24rem]';

/** Space left under the scripts card when its box is stretched to the window. */
const FILL_BUFFER = 24;
/** Never shrink the box below its phone height (h-48). */
const FILL_MIN = 192;

/**
 * On desktop, stretch the active tab's text box so the card ends just above the
 * bottom of the window. The space above it varies (the intro wraps, joint
 * referrals add a note), so it's measured rather than set in CSS. Measured as if
 * the page were unscrolled; phones keep the fixed CSS height.
 */
function useFillRemainingHeight(rootRef: React.RefObject<HTMLDivElement | null>, tab: string) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const scroller = root.closest('main');

    const fit = () => {
      // Looked up each time: Radix mounts a newly selected panel a render later.
      const box = root.querySelector<HTMLTextAreaElement>('[role="tabpanel"][data-state="active"] textarea');
      if (!box) return;
      if (!window.matchMedia('(min-width: 1024px)').matches) {
        box.style.height = '';
        return;
      }
      const boxRect = box.getBoundingClientRect();
      // Card padding (and the tip line) below the box stays below it.
      const below = root.getBoundingClientRect().bottom - boxRect.bottom;
      const top = boxRect.top + (scroller?.scrollTop ?? 0);
      const height = Math.max(FILL_MIN, Math.round(window.innerHeight - top - below - FILL_BUFFER));
      if (box.style.height !== `${height}px`) box.style.height = `${height}px`;
    };

    fit();
    const frame = requestAnimationFrame(fit);
    window.addEventListener('resize', fit);
    // An entrance animation shifts the box while it measures; a transform
    // doesn't resize anything, so re-fit once the animation settles.
    scroller?.addEventListener('animationend', fit);
    // Re-fit when the content above reflows (e.g. the bill panel is collapsed).
    const observer = new ResizeObserver(fit);
    const content = scroller?.firstElementChild;
    if (content) observer.observe(content);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', fit);
      scroller?.removeEventListener('animationend', fit);
      observer.disconnect();
    };
  }, [rootRef, tab]);
}

/** The written + call scripts as tabs, so only one editor takes up the column. */
function ScriptTabs({
  writtenLabel,
  written,
  callScript,
  onCallChange,
}: {
  writtenLabel: string;
  written: React.ReactNode;
  callScript: string;
  onCallChange: (v: string) => void;
}) {
  const [tab, setTab] = useState('written');
  const rootRef = useRef<HTMLDivElement>(null);
  useFillRemainingHeight(rootRef, tab);

  return (
    <Tabs
      ref={rootRef}
      value={tab}
      onValueChange={setTab}
      className="flex flex-col rounded-lg border bg-card"
      data-flow-tour="email"
    >
      <TabsList className="h-auto w-full justify-start rounded-none rounded-t-lg border-b bg-muted/40 p-0">
        <TabsTrigger value="written" className={SCRIPT_TAB}>
          <Mail className="h-4 w-4" />
          {writtenLabel}
        </TabsTrigger>
        <TabsTrigger value="call" className={SCRIPT_TAB} data-flow-tour="call">
          <Phone className="h-4 w-4" />
          Call script
        </TabsTrigger>
      </TabsList>
      <TabsContent value="written" className={cn('mt-0 p-4', RISE_IN)}>
        {written}
      </TabsContent>
      <TabsContent value="call" className={cn('mt-0 p-4', RISE_IN)}>
        <Textarea
          value={callScript}
          onChange={(e) => onCallChange(e.target.value)}
          className={SCRIPT_BOX}
          aria-label="Phone call script"
        />
      </TabsContent>
    </Tabs>
  );
}

/** What to add before sending: a name if we don't have one, and a personal line. */
function ScriptTip({ body }: { body: string }) {
  return (
    <p className="mt-2 text-[13px] text-muted-foreground">
      {body.includes(NAME_PLACEHOLDER) && (
        <>Replace <span className="font-medium text-foreground">{NAME_PLACEHOLDER}</span> with your name. </>
      )}
      Add a sentence about why this bill matters to you.
    </p>
  );
}

/** Stops a message leaving with the name placeholder still in it. True when it was stopped. */
function stopUnsigned(text: string, event?: React.MouseEvent): boolean {
  if (!text.includes(NAME_PLACEHOLDER)) return false;
  event?.preventDefault();
  toast({
    title: 'Add your name first',
    description: `Replace ${NAME_PLACEHOLDER} in the message with your name. Add your name in Settings to have it filled in next time.`,
    variant: 'destructive',
  });
  return true;
}

/* ------------------------------- Compose ------------------------------- */

/** Stable key identifying a chair within the flat list. */
function chairKey(chair: CommitteeChair): string {
  return `${chair.committeeCode}-${chair.role}`;
}

function Compose({
  currentGroups,
  otherGroups,
  isJointReferral,
  subject,
  body,
  onChange,
  callScript,
  onCallChange,
  panelCollapsed,
}: {
  currentGroups: CommitteeGroup[];
  otherGroups: CommitteeGroup[];
  isJointReferral: boolean;
  subject: string;
  body: string;
  onChange: (v: string) => void;
  callScript: string;
  onCallChange: (v: string) => void;
  panelCollapsed: boolean;
}) {
  // A joint hearing surfaces more than one current committee — all foregrounded.
  const isJoint = currentGroups.length > 1;
  const [showOthers, setShowOthers] = useState(false);

  // Scripts get the larger share. When the bill panel is collapsed there's more
  // width overall, so push the scripts even wider (5/8 → 2/3 of the row).
  const scriptSpan = panelCollapsed ? 'lg:col-span-5' : 'lg:col-span-4';
  const contactSpan = panelCollapsed ? 'lg:col-span-3' : 'lg:col-span-4';

  return (
    <div className="space-y-4">
      {/* Phones show only the blurb (no heading, description, or card frame) to keep the send buttons in view. */}
      <div className="lg:rounded-lg lg:border lg:bg-card lg:p-4" data-flow-tour="goal">
        <div className="mb-1 hidden items-center gap-1.5 lg:flex">
          <Gavel className="h-4 w-4 text-primary" />
          <h2 className="text-lg font-semibold">Ask for a hearing</h2>
        </div>
        <p className="hidden text-base lg:block">
          The goal is to get legislators to act. This bill is waiting on a committee to schedule a hearing, so ask
          that committee&apos;s chair and vice-chair to put it on the agenda.
        </p>
        <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 lg:mt-3">
          <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-base font-semibold">{REQUESTS_MATTER}</p>
        </div>
        {isJointReferral && (
          <div className="mt-2 flex items-start gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-2">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-sm leading-relaxed">
              {JOINT_REFERRAL_NOTE} Contact the chair and vice-chair of both committees.
            </p>
          </div>
        )}
      </div>

      <AdvocacyHelpLinks />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-8">
        {/* Left — the editable scripts, one tab at a time so the send buttons stay on screen */}
        <div className={['lg:sticky lg:top-0 lg:self-start', scriptSpan].join(' ')}>
          <ScriptTabs
            writtenLabel="Email script"
            callScript={callScript}
            onCallChange={onCallChange}
            written={
              <>
                <div className="mb-2 rounded-md bg-muted/50 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">Subject: </span>
                  <span className="font-medium">{subject}</span>
                </div>
                <Textarea
                  value={body}
                  onChange={(e) => onChange(e.target.value)}
                  className={SCRIPT_BOX}
                  aria-label="Email message to legislators"
                />
                <ScriptTip body={body} />
              </>
            }
          />
        </div>

        {/* Right — the contact list, current committee(s) foregrounded */}
        <div data-flow-tour="contacts" className={['space-y-4 lg:self-start', contactSpan].join(' ')}>
          <div className="space-y-4" data-flow-tour="committee">
            {isJoint && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
                <Gavel className="h-3.5 w-3.5" />
                Joint hearing — contact both committees below.
              </p>
            )}
            {currentGroups.map((group) => (
              <div key={group.code}>
                <div className="mb-2 flex items-center gap-2 border-b pb-1.5">
                  <span className="inline-flex items-center rounded bg-primary/10 px-1.5 py-0.5 text-xs font-bold text-primary">
                    {group.code}
                  </span>
                  <ClampText as="h3" className="text-sm font-semibold">{group.name}</ClampText>
                  <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    Awaiting hearing
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {group.chairs.map((chair) => (
                    <ChairCard key={chairKey(chair)} chair={chair} subject={subject} body={body} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {otherGroups.length > 0 && (
            <div className="rounded-lg border bg-muted/20" data-flow-tour="other-committees">
              <button
                type="button"
                onClick={() => setShowOthers((v) => !v)}
                className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
                aria-expanded={showOthers}
              >
                {showOthers ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                {showOthers ? 'Hide' : 'Show'} other committees ({otherGroups.length})
              </button>
              {showOthers && (
                <div className="space-y-4 px-3 pb-3 opacity-80">
                  <p className="text-xs text-muted-foreground">
                    These committees are also on this bill&apos;s referral path but aren&apos;t the one currently
                    holding it. Contact them only if the bill has already moved on.
                  </p>
                  {otherGroups.map((group) => (
                    <div key={group.code}>
                      <div className="mb-2 flex items-center gap-2 border-b pb-1.5">
                        <span className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-xs font-bold text-muted-foreground">
                          {group.code}
                        </span>
                        <ClampText as="h3" className="text-sm font-semibold">{group.name}</ClampText>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {group.chairs.map((chair) => (
                          <ChairCard key={chairKey(chair)} chair={chair} subject={subject} body={body} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Gmail web-compose URL — opens a prefilled draft in the user's Gmail (their own account as sender). */
function gmailComposeUrl(to: string, subject: string, body: string): string {
  const params = new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

function ChairCard({
  chair,
  subject,
  body,
}: {
  chair: CommitteeChair;
  subject: string;
  body: string;
}) {
  const [copied, setCopied] = useState(false);
  const RoleIcon = chair.role === 'chair' ? Gavel : ShieldCheck;
  const roleLabel = chair.role === 'chair' ? 'Chair' : 'Vice-Chair';

  // Personalize the shared script for this specific recipient at send time.
  const personalized = useMemo(() => personalizeScript(body, chair), [body, chair]);
  const mailto = chair.email
    ? `mailto:${chair.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(personalized)}`
    : null;
  const gmail = chair.email ? gmailComposeUrl(chair.email, subject, personalized) : null;

  const copyScript = async () => {
    if (stopUnsigned(personalized)) return;
    try {
      await navigator.clipboard.writeText(personalized);
      setCopied(true);
      toast({ title: 'Copied', description: `Message for ${chair.legislatorName} copied.` });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Open the preview and copy manually.', variant: 'destructive' });
    }
  };

  return (
    <div className="flex flex-col rounded-md border bg-card p-2.5">
      <div className="flex items-center gap-1.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted">
          <RoleIcon className="h-3 w-3" />
        </span>
        <div className="min-w-0">
          <ClampText className="text-xs font-semibold">{chair.legislatorName}</ClampText>
          <ClampText className="text-xs text-muted-foreground">{roleLabel}</ClampText>
        </div>
      </div>

      <div className="mt-1.5 space-y-0.5 text-xs">
        {chair.email && (
          <a
            href={`mailto:${chair.email}`}
            className="flex items-center gap-1 break-all text-muted-foreground hover:text-foreground hover:underline"
          >
            <Mail className="h-3 w-3 shrink-0" /> {chair.email}
          </a>
        )}
        {chair.phone && (
          <a
            href={`tel:${chair.phone.replace(/[^\d+]/g, '')}`}
            className="flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
          >
            <Phone className="h-3 w-3 shrink-0" /> {chair.phone}
          </a>
        )}
      </div>

      <div className="mt-auto flex items-center gap-1 pt-2">
        {mailto && (
          <Button asChild size="xs" className="flex-1 px-2">
            <a href={mailto} onClick={(e) => stopUnsigned(personalized, e)}>
              <Mail className="mr-1 h-3 w-3" /> Email
            </a>
          </Button>
        )}
        {gmail && (
          <Button asChild size="xs" variant="outline" className="flex-1 px-2">
            <a href={gmail} target="_blank" rel="noopener noreferrer" onClick={(e) => stopUnsigned(personalized, e)}>
              <ExternalLink className="mr-1 h-3 w-3" /> Gmail
              <NewTabHint />
            </a>
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          className="shrink-0"
          onClick={copyScript}
          aria-label="Copy message"
          title="Copy message"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>
      </div>
    </div>
  );
}

/* ----------------------------- Conference ------------------------------ */

interface ConfereeChamberGroup {
  chamber: 'House' | 'Senate';
  members: Conferee[];
}

/**
 * Split conferees into House / Senate groups, dropping empties. Within a chamber,
 * Chair → Co-Chair → Vice-Chair → Conferee (appointment order within a role).
 */
function groupByChamber(conferees: Conferee[]): ConfereeChamberGroup[] {
  const groups: ConfereeChamberGroup[] = [];
  for (const chamber of ['House', 'Senate'] as const) {
    const members = sortConfereesByRole(conferees.filter((c) => c.chamber === chamber));
    if (members.length > 0) groups.push({ chamber, members });
  }
  return groups;
}

/** Copy for the two uses of the per-legislator compose layout. */
const LEGISLATOR_COMPOSE_COPY = {
  conference: {
    title: 'Urge the conferees to agree',
    intro:
      'This bill passed both chambers but in different forms, so a conference committee of appointed conferees must agree on one final version. Contact them — the more they hear that people are watching, the more likely the bill survives conference.',
    recipients: 'conferee',
    groupLabel: (chamber: string) => `${chamber} conferees`,
  },
  override: {
    title: 'Urge a veto override',
    intro:
      "The Governor vetoed this bill. The Legislature can still override the veto with a two-thirds vote in each chamber. The bill's introducers are the members most likely to lead an override — urge them to act, and ask your own legislators to vote yes.",
    recipients: 'legislator',
    groupLabel: (chamber: string) => `Introducers (${chamber})`,
  },
} as const;

function ComposeConference({
  variant,
  conferees,
  subject,
  body,
  onChange,
  callScript,
  onCallChange,
  panelCollapsed,
}: {
  variant: keyof typeof LEGISLATOR_COMPOSE_COPY;
  conferees: Conferee[];
  subject: string;
  body: string;
  onChange: (v: string) => void;
  callScript: string;
  onCallChange: (v: string) => void;
  panelCollapsed: boolean;
}) {
  const chamberGroups = useMemo(() => groupByChamber(conferees), [conferees]);
  const unresolved = conferees.filter((c) => !c.matched).length;
  const copy = LEGISLATOR_COMPOSE_COPY[variant];

  const scriptSpan = panelCollapsed ? 'lg:col-span-5' : 'lg:col-span-4';
  const contactSpan = panelCollapsed ? 'lg:col-span-3' : 'lg:col-span-4';

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-4" data-flow-tour="goal">
        <div className="mb-1 flex items-center gap-1.5">
          <Gavel className="h-4 w-4 text-primary" />
          <h2 className="text-lg font-semibold">{copy.title}</h2>
        </div>
        <p className="text-base">{copy.intro}</p>
        {variant === 'override' && (
          <p className="mt-2 text-sm text-muted-foreground">
            Find your own legislators in the{' '}
            <a
              href="https://www.capitol.hawaii.gov/members/legislators.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Capitol member directory
              <NewTabHint />
            </a>
            .
          </p>
        )}
      </div>

      <AdvocacyHelpLinks />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-8">
        {/* Left — the editable scripts, one tab at a time so the send buttons stay on screen */}
        <div className={['lg:sticky lg:top-0 lg:self-start', scriptSpan].join(' ')}>
          <ScriptTabs
            writtenLabel="Email script"
            callScript={callScript}
            onCallChange={onCallChange}
            written={
              <>
                <div className="mb-2 rounded-md bg-muted/50 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">Subject: </span>
                  <span className="font-medium">{subject}</span>
                </div>
                <Textarea
                  value={body}
                  onChange={(e) => onChange(e.target.value)}
                  className={SCRIPT_BOX}
                  aria-label={`Email message to ${copy.recipients}s`}
                />
                <ScriptTip body={body} />
              </>
            }
          />
        </div>

        {/* Right — the conferee list, grouped by chamber */}
        <div data-flow-tour="contacts" className={['space-y-4 lg:self-start', contactSpan].join(' ')}>
          {chamberGroups.map((group) => (
            <div key={group.chamber}>
              <div className="mb-2 flex items-center gap-2 border-b pb-1.5">
                <h3 className="truncate text-sm font-semibold">{copy.groupLabel(group.chamber)}</h3>
                <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  {group.members.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {group.members.map((c) => (
                  <ConfereeCard
                    key={`${c.chamber}-${c.surname}`}
                    conferee={c}
                    roleLabel={variant === 'override' ? 'Introducer' : undefined}
                    subject={subject}
                    body={body}
                  />
                ))}
              </div>
            </div>
          ))}

          {conferees.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No legislators on file for this bill. Look up members on the{' '}
              <a
                href="https://www.capitol.hawaii.gov/members/legislators.aspx"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                Capitol member directory
                <NewTabHint />
              </a>
              .
            </p>
          )}

          {unresolved > 0 && (
            <p className="text-xs text-muted-foreground">
              {unresolved} {copy.recipients}{unresolved !== 1 ? 's' : ''} couldn&apos;t be matched to a legislator record, so no
              email or phone is shown. Look them up on the{' '}
              <a
                href="https://www.capitol.hawaii.gov/members/legislators.aspx"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                Capitol member directory
                <NewTabHint />
              </a>
              .
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ConfereeCard({
  conferee,
  roleLabel: roleLabelOverride,
  subject,
  body,
}: {
  conferee: Conferee;
  /** Replaces the conference role label (e.g. "Introducer" for a veto override). */
  roleLabel?: string;
  subject: string;
  body: string;
}) {
  const [copied, setCopied] = useState(false);
  const roleLabel = roleLabelOverride ?? (conferee.role === 'Conferee' ? 'Conferee' : `Conference ${conferee.role}`);

  const personalized = useMemo(
    () => personalizeScript(body, { legislatorName: conferee.legislatorName }),
    [body, conferee.legislatorName],
  );
  const mailto = conferee.email
    ? `mailto:${conferee.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(personalized)}`
    : null;
  const gmail = conferee.email ? gmailComposeUrl(conferee.email, subject, personalized) : null;

  const copyScript = async () => {
    if (stopUnsigned(personalized)) return;
    try {
      await navigator.clipboard.writeText(personalized);
      setCopied(true);
      toast({ title: 'Copied', description: `Message for ${conferee.legislatorName} copied.` });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Open the preview and copy manually.', variant: 'destructive' });
    }
  };

  return (
    <div className="flex flex-col rounded-md border bg-card p-2.5">
      <div className="flex items-center gap-1.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted">
          <Gavel className="h-3 w-3" />
        </span>
        <div className="min-w-0">
          <ClampText className="text-xs font-semibold">{conferee.legislatorName}</ClampText>
          <ClampText className="text-xs text-muted-foreground">{roleLabel}</ClampText>
        </div>
      </div>

      {conferee.matched ? (
        <>
          <div className="mt-1.5 space-y-0.5 text-xs">
            {conferee.email && (
              <a
                href={`mailto:${conferee.email}`}
                className="flex items-center gap-1 break-all text-muted-foreground hover:text-foreground hover:underline"
              >
                <Mail className="h-3 w-3 shrink-0" /> {conferee.email}
              </a>
            )}
            {conferee.phone && (
              <a
                href={`tel:${conferee.phone.replace(/[^\d+]/g, '')}`}
                className="flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                <Phone className="h-3 w-3 shrink-0" /> {conferee.phone}
              </a>
            )}
          </div>

          <div className="mt-auto flex items-center gap-1 pt-2">
            {mailto && (
              <Button asChild size="xs" className="flex-1 px-2">
                <a href={mailto} onClick={(e) => stopUnsigned(personalized, e)}>
                  <Mail className="mr-1 h-3 w-3" /> Email
                </a>
              </Button>
            )}
            {gmail && (
              <Button asChild size="xs" variant="outline" className="flex-1 px-2">
                <a href={gmail} target="_blank" rel="noopener noreferrer" onClick={(e) => stopUnsigned(personalized, e)}>
                  <ExternalLink className="mr-1 h-3 w-3" /> Gmail
                  <NewTabHint />
                </a>
              </Button>
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              className="shrink-0"
              onClick={copyScript}
              aria-label="Copy message"
              title="Copy message"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-1.5 text-xs text-muted-foreground">
          No contact record on file — look up this legislator in the Capitol directory.
        </p>
      )}
    </div>
  );
}

function ConfereesAwaitingState() {
  return (
    <div className="rounded-lg border border-dashed bg-card p-8 text-center">
      <Gavel className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
      <p className="text-sm font-medium">Conferees not yet appointed</p>
      <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
        This bill is in conference, but neither chamber has appointed its conferees yet. Once they&apos;re named in the
        status history, return here to contact them directly.
      </p>
    </div>
  );
}

/* ------------------------------ Governor ------------------------------- */

/**
 * Copy-to-clipboard with a short-lived "copied" flag. The reset timer is
 * cleared on unmount and on a repeat copy.
 */
function useCopy(): { copied: boolean; copy: (text: string, toastDescription: string) => Promise<void> } {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string, toastDescription: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast({ title: 'Copied', description: toastDescription });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Select the text and copy manually.', variant: 'destructive' });
    }
  }, []);
  return { copied, copy };
}

function ComposeGovernor({
  intentToVeto,
  subject,
  body,
  onChange,
  callScript,
  onCallChange,
  panelCollapsed,
}: {
  intentToVeto: boolean;
  subject: string;
  body: string;
  onChange: (v: string) => void;
  callScript: string;
  onCallChange: (v: string) => void;
  panelCollapsed: boolean;
}) {
  // The Governor has no public email — both routes are web forms, so the
  // subject and message are copied and pasted into whichever form the user picks.
  const messageCopy = useCopy();
  const subjectCopy = useCopy();

  const scriptSpan = panelCollapsed ? 'lg:col-span-5' : 'lg:col-span-4';
  const contactSpan = panelCollapsed ? 'lg:col-span-3' : 'lg:col-span-4';

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-4" data-flow-tour="goal">
        <div className="mb-1 flex items-center gap-1.5">
          <Landmark className="h-4 w-4 text-primary" />
          <h2 className="text-lg font-semibold">{intentToVeto ? 'Ask the Governor to reconsider' : 'Ask the Governor to sign'}</h2>
        </div>
        <p className="text-base">
          {intentToVeto
            ? 'The Governor has placed this bill on the intent-to-veto list. Legislators have finished their work on it, so the Governor is the one to contact now.'
            : 'This bill passed the Legislature and is with the Governor, who decides whether to sign or veto it. Legislators have finished their work on it, so the Governor is the one to contact now.'}
        </p>
      </div>

      <AdvocacyHelpLinks />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-8">
        {/* Left — the editable scripts, one tab at a time so the send buttons stay on screen */}
        <div className={['lg:sticky lg:top-0 lg:self-start', scriptSpan].join(' ')}>
          <ScriptTabs
            writtenLabel="Message script"
            callScript={callScript}
            onCallChange={onCallChange}
            written={
              <>
                <div className="mb-2 flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs">
                  <span className="min-w-0 flex-1">
                    <span className="text-muted-foreground">Subject: </span>
                    <span className="font-medium">{subject}</span>
                  </span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="shrink-0"
                    onClick={() => subjectCopy.copy(subject, 'Paste the subject into the Governor’s form.')}
                    aria-label="Copy subject"
                    title="Copy subject"
                  >
                    {subjectCopy.copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
                <Textarea
                  value={body}
                  onChange={(e) => onChange(e.target.value)}
                  className={SCRIPT_BOX}
                  aria-label="Message to the Governor"
                />
                <ScriptTip body={body} />
              </>
            }
          />
        </div>

        {/* Right — the two contact routes + phone */}
        <div data-flow-tour="contacts" className={['space-y-2 lg:self-start', contactSpan].join(' ')}>
          <div className="mb-2 flex items-center gap-2 border-b pb-1.5">
            <h3 className="truncate text-sm font-semibold">Office of the Governor</h3>
          </div>

          <GovernorOption
            icon={MessageSquareText}
            title="Comment on this legislation"
            description="Share your position on this bill through the Governor's comments-on-legislation form."
            href={GOVERNOR_COMMENTS_URL}
            cta="Open comment form"
          />
          <GovernorOption
            icon={Mail}
            title="Contact the Governor directly"
            description="Send a personal message to the Governor through the official contact form."
            href={GOVERNOR_CONTACT_URL}
            cta="Open contact form"
          />

          <div className="flex flex-col rounded-md border bg-card p-2.5">
            <div className="flex items-center gap-1.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted">
                <Phone className="h-3 w-3" />
              </span>
              <p className="text-xs font-semibold">Call the Governor&apos;s office</p>
            </div>
            <a
              href={`tel:${GOVERNOR_PHONE.replace(/[^\d+]/g, '')}`}
              className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              <Phone className="h-3 w-3 shrink-0" /> {GOVERNOR_PHONE}
            </a>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-8 w-full text-xs"
            onClick={() => !stopUnsigned(body) && messageCopy.copy(body, 'Paste the message into the Governor’s form.')}
          >
            {messageCopy.copied ? <Check className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
            Copy message
          </Button>
        </div>
      </div>
    </div>
  );
}

function GovernorOption({
  icon: Icon,
  title,
  description,
  href,
  cta,
}: {
  icon: typeof Mail;
  title: string;
  description: string;
  href: string;
  cta: string;
}) {
  return (
    <div className="flex flex-col rounded-md border bg-card p-2.5">
      <div className="flex items-center gap-1.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon className="h-3 w-3" />
        </span>
        <p className="text-xs font-semibold">{title}</p>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{description}</p>
      <div className="mt-auto pt-2">
        <Button asChild size="xs" className="w-full px-2">
          <a href={href} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1 h-3 w-3" /> {cta}
            <NewTabHint />
          </a>
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------- Shared -------------------------------- */

function EmptyState() {
  return (
    <div className="rounded-lg border border-dashed bg-card p-8 text-center">
      <Gavel className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
      <p className="text-sm font-medium">No committees assigned yet</p>
      <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
        Committee chairs appear once this bill is referred to a committee. Check back after the referral, then return
        here to request a hearing.
      </p>
    </div>
  );
}

function ContactSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="sm" className="h-8 px-2" onClick={onBack} aria-label="Back">
          <ArrowLeft className="h-4 w-4" />
          <span className="ml-1 hidden sm:inline">Back</span>
        </Button>
        {/* The stage (hearing / conference / Governor / override) isn't known
            until the bill loads, so the loading title stays neutral. */}
        <h1 className="truncate text-sm font-semibold">Loading contacts…</h1>
      </header>
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    </div>
  );
}

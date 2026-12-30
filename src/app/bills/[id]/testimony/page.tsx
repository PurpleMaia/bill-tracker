'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { BillDetails } from '@/types/legislation';
import type { TestimonyDraft, TestimonyPosition } from '@/types/testimony';
import { data } from '@/lib/data-client';
import { safeReturnPath } from '@/lib/core/safe-return-path';
import { realName } from '@/lib/auth/profile';
import { tiptapHasText, tiptapPlainText } from '@/lib/testimony/tiptap-text';
import { RETURN_TO_PARAM } from '@/lib/bills/bill-dialog-url';
import { TESTIMONY_HREF, takeActionBackHref } from '@/lib/take-action/routes';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { canDraftTestimonyNow, coversRound, currentTestimonyRound, opensNewRound, roundLabel, sameRound, testimonyDraftBlockedReason } from '@/lib/testimony/testimony-round';
import { audienceLabel } from '@/lib/testimony/testimony-access';
import { letterheadCommittee, testimonyCommittee, writerHearing } from '@/lib/testimony/writer-hearing';
import type { TestimonyMeta } from '@/lib/testimony-export/blocks';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { useAuth } from '@/hooks/contexts/auth-context';
import { invalidateTestimonies } from '@/hooks/use-testimonies';
import { POSITIONS_KEY } from '@/hooks/use-positions';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { NoteCard } from '@/components/ui/note-card';
import { ClampText } from '@/components/ui/clamp-text';
import { TestimonyStepper, type TestimonyStep } from '@/components/testimony/testimony-stepper';
import { BillReferencePanel } from '@/components/bills/bill-reference-panel';
import { BillInfoButton } from '@/components/bills/bill-info-button';
import { TestimonyHearing } from '@/components/testimony/testimony-hearing';
import { WriterSkeleton } from '@/components/testimony/writer-skeleton';
import { BillLoginWall } from '@/components/auth/bill-login-wall';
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
import { TestimonyHeaderForm, type TestimonyHeaderValue } from '@/components/testimony/testimony-header-form';
import { TestimonyEditor } from '@/components/testimony/testimony-editor';
import { TestimonyExportStep } from '@/components/testimony/testimony-export-step';
import { TestimonySubmitGuide } from '@/components/testimony/testimony-submit-guide';
import { TestimonyRoundSwitcher } from '@/components/testimony/testimony-round-switcher';
import { FlowWalkthrough } from '@/components/tour/flow-walkthrough';
import { AdvocacyHelpLinks } from '@/components/take-action/advocacy-help-links';
import { STARTER_NAME_PLACEHOLDER, STARTER_POSITION_PLACEHOLDER, fillPosition, isUntouchedStarter, starterDoc, type StarterInput } from '@/lib/testimony/starter-text';
import { TESTIMONY_WALKTHROUGH_KEY, testimonyWalkthrough } from '@/lib/tour/flow-walkthroughs';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { APPEAR } from '@/lib/core/motion';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] };

/** The draft's body, or an empty doc when it has none yet. */
function draftContent(draft: TestimonyDraft): unknown {
  const hasContent =
    draft.contentJson && typeof draft.contentJson === 'object' &&
    Array.isArray((draft.contentJson as { content?: unknown[] }).content);
  return hasContent ? draft.contentJson : EMPTY_DOC;
}

/** Starter-text inputs from the header fields and the bill. */
function starterInputFor(form: TestimonyHeaderValue, bill: BillDetails): StarterInput {
  return {
    authorName: form.authorName,
    position: form.position,
    billNumber: bill.bill_number,
    billTitle: bill.bill_title,
  };
}

export default function TestimonyPage() {
  const { id: billId } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Which of the user's testimonies for this bill (one per hearing round) to open.
  const requestedId = searchParams.get('t');
  const { user, activeTenant, memberships, loading: authLoading } = useAuth();
  // On first load the active org is picked in an effect after the user is known;
  // wait for it so a teammate's testimony link (?t=) resolves in that org.
  const tenantPending = !!user && memberships.length > 0 && !activeTenant;
  const isMobile = useIsMobile();

  // Where the user came from — back navigation returns there, not always the board.
  // Back returns to where the user came from: the bill dialog's host page
  // (`returnTo`, validated), else the Take Action tab it came from, else home.
  const backHref = safeReturnPath(searchParams.get(RETURN_TO_PARAM))
    ?? takeActionBackHref(searchParams.get('from'));

  const [bill, setBill] = useState<BillDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<TestimonyStep>(1);
  const [form, setForm] = useState<TestimonyHeaderValue>({
    authorName: '',
    organization: '',
    position: null, // theirs to choose, never assumed
  });
  const [contentJson, setContentJson] = useState<unknown>(EMPTY_DOC);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  // The user's testimonies for this bill, and which one is open (null until the first save creates it).
  const [testimonies, setTestimonies] = useState<TestimonyDraft[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  // Bumped when a different testimony is loaded, to remount the editor (not when a first save assigns an id).
  const [editorKey, setEditorKey] = useState(0);
  // Bumped only when another testimony loads: resetting the name fields mid-typing would lose focus.
  const [formKey, setFormKey] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  // Hearing countdown, kept live while the page sits open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const committeeNames = useCommitteeNames();
  const [reopenAsk, setReopenAsk] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [shareAsk, setShareAsk] = useState(false);
  const [sharing, setSharing] = useState(false);
  // Set when the open testimony is a teammate's (shared with the org), not the user's own.
  const [teammate, setTeammate] = useState<TestimonyDraft | null>(null);
  const teammateRef = useRef<TestimonyDraft | null>(null);
  teammateRef.current = teammate;
  // Workers can read a teammate's testimony; only its author and org admins can edit it.
  const mayEdit = !teammate || teammate.canEdit;
  // Submitted testimony is the record of what was sent: nobody edits it until it goes back to drafts.
  const readOnly = !mayEdit || submittedAt !== null;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  const hydrated = useRef(false); // true once bill + draft are loaded (enables autosave)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formRef = useRef(form);
  const contentRef = useRef(contentJson);
  const dirtyRef = useRef(false); // edits not yet persisted
  const inFlightRef = useRef(false); // a save request is running
  const savePromiseRef = useRef<Promise<void> | null>(null); // the running save, for flushSave
  const activeIdRef = useRef<string | null>(null); // the testimony saves go to
  const testimoniesRef = useRef<TestimonyDraft[]>([]);
  testimoniesRef.current = testimonies;
  const requestedIdRef = useRef(requestedId); // read once on load; switching updates the URL itself
  const startCurrentRoundRef = useRef(searchParams.get('round') === 'current');
  const authorDefaultRef = useRef('');
  // Where they already said they stand on this bill, for a testimony that doesn't say yet.
  const standRef = useRef<TestimonyPosition | null>(null);
  // The loaded bill, for building a new testimony's starter text inside hydrate.
  const billRef = useRef<BillDetails | null>(null);
  authorDefaultRef.current = realName(user) ?? ''; // never a username: this goes to legislators

  /** URL of this page with `t` pointing at the given testimony (other params kept). */
  const hrefFor = useCallback(
    (testimonyId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('t', testimonyId);
      return `${pathname}?${params.toString()}`;
    },
    [pathname, searchParams],
  );
  const hrefForRef = useRef(hrefFor);
  hrefForRef.current = hrefFor;

  /** Loads one testimony (or a fresh blank one when null) into the editor state. */
  const hydrate = useCallback((draft: TestimonyDraft | null) => {
    const stand = standRef.current;
    const fills = !!draft && draft.mine && !draft.submittedAt && !draft.position && !!stand;
    const nextForm: TestimonyHeaderValue = draft
      ? { authorName: draft.authorName, organization: draft.organization, position: fills ? stand : draft.position }
      : { authorName: authorDefaultRef.current, organization: '', position: stand };
    // A new testimony opens on starter text ("My name is … I am in support of …").
    const nextContent = draft
      ? fills ? fillPosition(draftContent(draft), stand) : draftContent(draft)
      : billRef.current
        ? starterDoc(starterInputFor(nextForm, billRef.current))
        : EMPTY_DOC;
    setForm(nextForm);
    setContentJson(nextContent);
    setSubmittedAt(draft?.submittedAt ?? null);
    setFormKey((k) => k + 1);
    setActiveId(draft?.id ?? null);
    setStep(1);
    setEditorKey((k) => k + 1);
    formRef.current = nextForm;
    contentRef.current = nextContent;
    activeIdRef.current = draft?.id ?? null;
    dirtyRef.current = fills;
    if (fills) saveTimer.current = setTimeout(() => void performSaveRef.current(), 1500);
  }, []);

  /** Replaces (or adds) a testimony in the local list after a save/create/submit. */
  const upsertLocal = useCallback((draft: TestimonyDraft) => {
    setTestimonies((prev) => {
      const rest = prev.filter((t) => t.id !== draft.id);
      return [draft, ...rest].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    });
  }, []);

  // Load the bill and the user's testimonies for it together, then open the
  // requested one (?t=), else the one for the bill's current hearing round,
  // else the newest. No testimony yet → a blank one, created on first save.
  useEffect(() => {
    if (!billId || authLoading || !user || tenantPending) return;
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    (async () => {
      try {
        const [details, fetched, positions] = await Promise.all([
          data.bills.getBillDetails({ billId }),
          data.testimony.listForBill(billId),
          // Only a head start: without it they choose here, as before.
          data.positions.list().catch(() => null),
        ]);
        if (cancelled) return;
        standRef.current = positions?.[billId] ?? null;
        details.updates = [...(details.updates ?? [])].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
        setBill(details);
        billRef.current = details;
        let list = fetched;
        setTestimonies(list);
        // ?t= names a testimony that isn't the user's: a teammate's, shared with the active org.
        const requested = requestedIdRef.current;
        if (requested && !list.some((t) => t.id === requested) && activeTenant?.tenantId) {
          const shared = await data.testimony.getById(requested, activeTenant.tenantId);
          if (cancelled) return;
          if (shared && !shared.mine && shared.billId === billId) {
            setTeammate(shared);
            hydrate(shared);
            hydrated.current = true;
            return;
          }
        }
        const round = currentTestimonyRound({
          billNumber: details.bill_number,
          billStatus: details.current_bill_status,
          currentCommittee: details.current_committee ?? null,
          committeeAssignment: details.committee_assignment,
          updates: details.updates,
          dead: details.dead,
        });
        let picked =
          list.find((t) => t.id === requestedIdRef.current) ??
          list.find((t) => sameRound(t, round)) ??
          null;
        // From "To write" or the New testimony picker (?round=current) on a bill
        // testified on in an earlier round: start this round's testimony now, copied
        // from the newest one. (Pre-round testimonies alone count as covering it.)
        if (
          !picked &&
          startCurrentRoundRef.current &&
          list.length > 0 &&
          !coversRound(list, round) &&
          opensNewRound(round) &&
          canDraftTestimonyNow({
            dead: details.dead,
            billStatus: details.current_bill_status,
            committeeAssignment: details.committee_assignment,
            latestStatusText: details.updates[0]?.statustext ?? null,
            deadlines: deadlinesForYear(details.year),
            year: details.year,
            now: new Date(),
          })
        ) {
          const created = await data.testimony.create({
            billId,
            tenantId: activeTenant?.tenantId ?? null,
            copyFromId: list[0].id,
          });
          if (cancelled) return;
          list = [created, ...list];
          setTestimonies(list);
          invalidateTestimonies();
          picked = created;
        }
        picked ??= list[0] ?? null;
        hydrate(picked);
        if (picked && picked.id !== requestedIdRef.current) router.replace(hrefForRef.current(picked.id));
        hydrated.current = true;
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // activeTenant is read once at load (like the rest of the load); later tenant
    // switches don't reload the writer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billId, authLoading, user, tenantPending, router, hydrate, attempt]);

  // Serialized save: only one saveDraft request runs at a time, so slow responses
  // can never complete out of order and overwrite newer content. Edits that arrive
  // while a request is in flight set dirtyRef and trigger a follow-up save.
  // Reads formRef/contentRef inside the callback so it always sees the latest values,
  // avoiding stale-closure data loss when both halves change within the debounce window.
  // The target testimony id is read once at the start, so a save can never land
  // in a different round than the one the edits were made in.
  const performSave = useCallback(async () => {
    if (!billId || readOnlyRef.current || inFlightRef.current || !dirtyRef.current) return;
    inFlightRef.current = true;
    dirtyRef.current = false;
    const f = formRef.current;
    const c = contentRef.current;
    const tenantId = activeTenant?.tenantId ?? null;
    const run = (async () => {
      try {
        let targetId = activeIdRef.current;
        if (!targetId) {
          // First save for this bill: start the testimony for its current hearing round.
          const created = await data.testimony.create({ billId, tenantId, authorName: f.authorName });
          targetId = created.id;
          activeIdRef.current = created.id;
          setActiveId(created.id);
          router.replace(hrefForRef.current(created.id));
        }
        const saved = await data.testimony.update(targetId, {
          tenantId,
          authorName: f.authorName,
          organization: f.organization,
          position: f.position,
          contentJson: c,
        });
        if (teammateRef.current) setTeammate(saved);
        else {
          // A side chosen here is where they stand on the bill everywhere.
          if (testimoniesRef.current.find((t) => t.id === targetId)?.position !== saved.position) {
            void queryClient.invalidateQueries({ queryKey: POSITIONS_KEY });
          }
          upsertLocal(saved);
        }
        inFlightRef.current = false;
        invalidateTestimonies();
        if (dirtyRef.current) {
          void performSaveRef.current();
        } else {
          setSaveState('saved');
        }
      } catch {
        inFlightRef.current = false;
        dirtyRef.current = true;
        setSaveState('error');
        toast({ title: 'Your draft wasn’t saved', description: 'We’ll try again when you make another change.', variant: 'destructive' });
      }
    })();
    savePromiseRef.current = run;
    await run;
  }, [billId, activeTenant?.tenantId, upsertLocal, router, queryClient]);

  const performSaveRef = useRef(performSave);
  performSaveRef.current = performSave;

  // Debounced autosave (1.5s after the last change).
  const scheduleSave = useCallback(() => {
    if (!hydrated.current || !billId || readOnlyRef.current) return;
    dirtyRef.current = true;
    setSaveState('saving');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void performSaveRef.current();
    }, 1500);
  }, [billId]);

  /**
   * Persists pending edits now and waits for every running save (including the
   * follow-up a save chains for edits made meanwhile). A failed save leaves
   * dirtyRef set, which callers check before moving on.
   */
  const flushSave = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    while (inFlightRef.current) await savePromiseRef.current;
    if (!dirtyRef.current) return;
    await performSaveRef.current();
    while (inFlightRef.current) await savePromiseRef.current;
  }, []);

  /** Leaving Write saves right away, so Review/Submit always act on a stored testimony. */
  const goToStep = useCallback(
    (next: TestimonyStep) => {
      setStep(next);
      void flushSave();
    },
    [flushSave],
  );

  const handleSelectTestimony = useCallback(
    async (testimonyId: string) => {
      setSwitching(true);
      try {
        await flushSave();
        if (dirtyRef.current) return; // save failed — stay put rather than drop edits
        const next = testimoniesRef.current.find((t) => t.id === testimonyId);
        if (!next) return;
        hydrate(next);
        router.replace(hrefFor(testimonyId));
      } finally {
        setSwitching(false);
      }
    },
    [flushSave, hydrate, hrefFor, router],
  );

  // Starts a testimony for the bill's current hearing round, copied from the newest one.
  const handleCreateTestimony = useCallback(async () => {
    if (!billId) return;
    setSwitching(true);
    try {
      await flushSave();
      if (dirtyRef.current) return;
      const created = await data.testimony.create({
        billId,
        tenantId: activeTenant?.tenantId ?? null,
        copyFromId: testimoniesRef.current[0]?.id ?? null,
      });
      upsertLocal(created);
      // Edits typed while the create was in flight belong to the old testimony — save them first.
      await flushSave();
      if (dirtyRef.current) return;
      hydrate(created);
      router.replace(hrefFor(created.id));
      invalidateTestimonies();
    } catch {
      toast({ title: 'Error', description: 'Could not start a new testimony.', variant: 'destructive' });
    } finally {
      setSwitching(false);
    }
  }, [billId, activeTenant?.tenantId, flushSave, upsertLocal, hydrate, hrefFor, router]);

  /** Records that it was sent on the Capitol site; from then on it is view only. */
  const handleMarkSubmitted = useCallback(async () => {
    await flushSave();
    const id = activeIdRef.current;
    if (dirtyRef.current || !id) return; // the save failed and said so
    try {
      const saved = await data.testimony.markSubmittedById(id, activeTenant?.tenantId ?? null);
      invalidateTestimonies();
      setSubmittedAt(saved.submittedAt);
      if (teammateRef.current) setTeammate(saved);
      else upsertLocal(saved);
    } catch {
      toast({ title: 'Couldn’t mark it as submitted', description: 'Please try again.', variant: 'destructive' });
    }
  }, [activeTenant?.tenantId, flushSave, upsertLocal]);

  /** Undoes "Mark as submitted", so it can be edited again. */
  const handleReopen = async () => {
    const id = activeIdRef.current;
    if (!id) return;
    setReopening(true);
    try {
      const saved = await data.testimony.markSubmittedById(id, activeTenant?.tenantId ?? null, false);
      invalidateTestimonies();
      if (teammateRef.current) setTeammate(saved);
      else upsertLocal(saved);
      hydrate(saved);
      setSaveState('idle');
      setReopenAsk(false);
    } catch {
      toast({ title: 'Couldn’t move it back to drafts', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setReopening(false);
    }
  };

  /** Lets the open org see the user's own private testimony. */
  const handleShare = async () => {
    const id = activeIdRef.current;
    if (!id || !activeTenant) return;
    setSharing(true);
    try {
      await flushSave(); // teammates should see what's on screen, and no save may land after this one
      if (dirtyRef.current) return; // the save failed and said so
      upsertLocal(await data.testimony.share(id, activeTenant.tenantId));
      invalidateTestimonies();
      setShareAsk(false);
    } catch {
      toast({ title: 'Couldn’t share it', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setSharing(false);
    }
  };

  // On unmount (e.g. the Back button), flush any pending edits immediately instead
  // of dropping the debounce — the request keeps running after navigation.
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void performSaveRef.current();
    },
    [],
  );

  // Warn on hard unload (tab close / refresh) while edits are unsaved or a save is
  // still in flight — the browser can't be forced to wait, but it can ask.
  useEffect(() => {
    const warnUnsaved = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || inFlightRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warnUnsaved);
    return () => window.removeEventListener('beforeunload', warnUnsaved);
  }, []);

  const handleFormChange = (next: TestimonyHeaderValue) => {
    // Starter text the writer hasn't touched follows the name and position fields.
    const b = billRef.current;
    if (b && !readOnlyRef.current && isUntouchedStarter(contentRef.current, starterInputFor(formRef.current, b))) {
      const nextContent = starterDoc(starterInputFor(next, b));
      setContentJson(nextContent);
      contentRef.current = nextContent;
      setEditorKey((k) => k + 1);
    } else if (next.position && next.position !== formRef.current.position && tiptapPlainText(contentRef.current).includes(STARTER_POSITION_PLACEHOLDER)) {
      // Theirs now, but it still has a gap only this answer can fill.
      const nextContent = fillPosition(contentRef.current, next.position);
      setContentJson(nextContent);
      contentRef.current = nextContent;
      setEditorKey((k) => k + 1);
    }
    setForm(next);
    formRef.current = next;
    scheduleSave();
  };

  const handleContentChange = (json: unknown) => {
    setContentJson(json);
    contentRef.current = json;
    scheduleSave();
  };

  // An empty testimony can't move on to Review (or be skipped past via the stepper).
  // Untouched starter text doesn't count: the writer still has to say why it matters.
  const hasText = useMemo(
    () => tiptapHasText(contentJson) && !(bill && isUntouchedStarter(contentJson, starterInputFor(form, bill))),
    [contentJson, form, bill],
  );

  // The tour walks the Write step, so replaying it from Review/Submit returns there first.
  const startTour = useCallback(() => setStep(1), []);
  const walkthrough = useMemo(
    () => testimonyWalkthrough({ billNumber: bill?.bill_number ?? '' }),
    [bill?.bill_number],
  );

  const showBones = useHeldLoading(authLoading || (!!user && loading));
  if (showBones) return <WriterSkeleton onBack={() => router.push(backHref)} />;

  if (!user) {
    return (
      <BillLoginWall billId={billId} kind="testimony" onBack={() => router.push(backHref)}>
        Drafts are saved to your account so you can come back to them.
      </BillLoginWall>
    );
  }

  if (loadFailed || !bill) {
    return (
      <div className="flex h-dvh flex-col">
        <header className="flex min-h-14 shrink-0 items-center gap-2 border-b px-4">
          <Button variant="ghost" size="sm" className="-ml-2 px-2" onClick={() => router.push(backHref)} aria-label="Back">
            <ArrowLeft />
            <span className="hidden sm:inline">Back</span>
          </Button>
          <h1 className="text-base font-bold">Testimony</h1>
        </header>
        <main className={cn('flex justify-center px-4 py-16 sm:py-24', APPEAR)}>
          <NoteCard
            title="We couldn’t open your testimony"
            actions={
              <>
                <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
                <Button variant="outline" onClick={() => router.push(backHref)}>
                  {backHref === TESTIMONY_HREF ? 'Back to Write testimony' : 'Go back'}
                </Button>
              </>
            }
          >
            Nothing was changed. Check your connection, then try again.
          </NoteCard>
        </main>
      </div>
    );
  }

  const saveLabel =
    readOnly ? '' : saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : saveState === 'error' ? 'Not saved' : '';

  const currentRound = currentTestimonyRound({
    billNumber: bill.bill_number,
    billStatus: bill.current_bill_status,
    currentCommittee: bill.current_committee ?? null,
    committeeAssignment: bill.committee_assignment,
    updates: bill.updates,
    dead: bill.dead,
  });
  const latestStatusText = bill.updates[0]?.statustext ?? null;
  const testimonyRound = teammate ?? testimonies.find((t) => t.id === activeId) ?? null;
  const hearingInput = {
    billStatus: bill.current_bill_status,
    latestStatusText,
    currentRound,
    testimonyRound,
    closedReason: testimonyDraftBlockedReason({
      dead: bill.dead,
      year: bill.year,
      billStatus: bill.current_bill_status,
      committeeAssignment: bill.committee_assignment,
      latestStatusText,
      deadlines: deadlinesForYear(bill.year),
      now,
    }),
    now,
  };
  const hearing = writerHearing(hearingInput);
  const dueSoon = hearing.kind === 'scheduled' && (hearing.urgent || hearing.late);
  // Offer a new testimony only once one exists, none covers the bill's current
  // committee round, and drafting is allowed (same rule as the bill dialog: open now,
  // or waiting on the next committee's hearing).
  const newRoundLabel =
    activeId &&
    opensNewRound(currentRound) &&
    !testimonies.some((t) => sameRound(t, currentRound)) &&
    canDraftTestimonyNow({
      dead: bill.dead,
      billStatus: bill.current_bill_status,
      committeeAssignment: bill.committee_assignment,
      latestStatusText: bill.updates[0]?.statustext ?? null,
      deadlines: deadlinesForYear(bill.year),
      year: bill.year,
      now: new Date(),
    })
      ? roundLabel(currentRound)
      : null;
  const roundSwitcher = activeId && !teammate ? (
    <TestimonyRoundSwitcher
      testimonies={testimonies}
      activeId={activeId}
      newRoundLabel={newRoundLabel}
      onSelect={(id) => void handleSelectTestimony(id)}
      onCreate={() => void handleCreateTestimony()}
      disabled={switching}
    />
  ) : null;

  const referencePanel = <BillReferencePanel bill={bill} />;
  // What's missing before Review, or null.
  const gap = [STARTER_NAME_PLACEHOLDER, STARTER_POSITION_PLACEHOLDER].find((text) => tiptapPlainText(contentJson).includes(text));
  const todo = !form.position
    ? 'Choose where you stand to continue.'
    : !form.authorName.trim()
      ? 'Add your name, then review it.'
      : !hasText
        ? 'Say why this bill matters to you, then review it.'
        : gap
          ? `Replace ${gap} in your testimony, then review it.`
          : null;
  const stepper = readOnly ? null : (
    <div data-flow-tour="stepper" className="max-md:border-b max-md:px-4">
      <TestimonyStepper step={step} onStepChange={goToStep} maxStep={todo ? 1 : 3} />
    </div>
  );
  const owner = teammate ? `${teammate.writtenBy}’s testimony` : null;
  const meta: TestimonyMeta = {
    billNumber: bill.bill_number,
    billTitle: bill.bill_title,
    committee: letterheadCommittee(testimonyCommittee(hearingInput), committeeNames),
    position: form.position,
    authorName: form.authorName || 'Anonymous',
    organization: form.organization,
    // Once sent, the letterhead keeps that date.
    dateStr: (submittedAt ? new Date(submittedAt) : now).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric', timeZone: HAWAII_TIME_ZONE,
    }),
  };
  const doneLabel = !readOnly ? 'Finish later' : takeActionBackHref(searchParams.get('from'), '') ? 'Back to Take Action' : 'Done';

  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b max-md:border-b-0">
        <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 md:py-0">
          <div className="flex min-w-0 items-center gap-2 md:py-2">
            <Button variant="ghost" size="sm" className="-ml-2 px-2" onClick={() => router.push(backHref)} aria-label="Back">
              <ArrowLeft />
              <span className="hidden sm:inline">Back</span>
            </Button>
            <div className="min-w-0" data-flow-tour="versions">
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-base font-bold">{bill.bill_number} testimony</h1>
                {!isMobile && roundSwitcher}
              </div>
              <ClampText lines={1} className="text-[13px] text-muted-foreground">{bill.bill_title}</ClampText>
              {isMobile && roundSwitcher && <div className="mt-1">{roundSwitcher}</div>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-stretch">
            <span className={cn('text-[13px]', saveState === 'error' ? 'font-semibold text-lehua' : 'text-muted-foreground')} aria-live="polite">
              {saveLabel}
            </span>
            {!readOnly && <FlowWalkthrough walkthrough={walkthrough} storageKey={TESTIMONY_WALKTHROUGH_KEY} onStart={startTour} quiet />}
            {!isMobile && <div className="self-end">{stepper}</div>}
          </div>
        </div>
        {isMobile && stepper}
      </header>

      <div className="flex min-h-0 flex-1">
        {!isMobile && (
          <aside className="w-[300px] shrink-0 border-r bg-paper-sunk/50 lg:w-[340px]" data-flow-tour="reference">{referencePanel}</aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="min-h-0 flex-1 overflow-y-auto">
            {/* Keyed so each step opens fresh, at its top. */}
            <div key={readOnly ? 'view' : step} className={cn('mx-auto max-w-3xl space-y-4 px-4 py-4 sm:px-6 sm:py-6', APPEAR)}>
              {readOnly ? (
                <TestimonyExportStep
                  meta={meta}
                  contentJson={contentJson}
                  intro={
                    <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-4 py-3', submittedAt ? 'bg-kalo-100' : 'bg-paper-sunk')}>
                      <div>
                        <h2 className="text-base font-bold">
                          {submittedAt ? `${owner ?? 'Marked as'}${owner ? ', ' : ' '}submitted ${formatDay(submittedAt)}` : `${owner}, still a draft`}
                        </h2>
                        {!submittedAt && (
                          <p className="text-sm">Only the person who wrote it and your team’s admins can edit it.</p>
                        )}
                      </div>
                      {submittedAt && mayEdit && (
                        <Button variant="link" className="px-0" onClick={() => setReopenAsk(true)}>Move back to drafts</Button>
                      )}
                    </div>
                  }
                />
              ) : (
                <>
                  {teammate && (
                    <p className="text-sm">
                      You’re editing <b>{owner}</b> as an org admin. Your changes save to their draft.
                    </p>
                  )}
                  {step === 1 && (
                    <>
                      <TestimonyHearing hearing={hearing} billNumber={bill.bill_number} now={now} />
                      <div data-flow-tour="details">
                        <TestimonyHeaderForm
                          key={`form-${formKey}`}
                          value={form}
                          onChange={handleFormChange}
                          billNumber={bill.bill_number}
                          // Not saved yet: it will be shared with the org that is open now.
                          audience={teammate ? undefined : audienceLabel(testimonyRound ? testimonyRound.sharedWith : activeTenant?.name)}
                          share={
                            !teammate && testimonyRound && !testimonyRound.sharedWith && activeTenant
                              ? { orgName: activeTenant.name, onShare: () => setShareAsk(true) }
                              : undefined
                          }
                        />
                      </div>
                      <div data-flow-tour="editor">
                        {/* Remounts when switching rounds so the editor shows that round's body. */}
                        <TestimonyEditor key={editorKey} initialContent={contentJson} onChange={handleContentChange} />
                      </div>
                      <AdvocacyHelpLinks plain />
                    </>
                  )}
                  {step === 2 && (
                    <TestimonyExportStep
                      meta={meta}
                      contentJson={contentJson}
                      intro={
                        <p className="text-base">
                          Read it over once more. This is what the committee will see.
                        </p>
                      }
                    />
                  )}
                  {step === 3 && (
                    <TestimonySubmitGuide
                      bill={bill}
                      hearing={hearing}
                      position={form.position}
                      meta={meta}
                      contentJson={contentJson}
                      shared={!!(testimonyRound ? testimonyRound.sharedWith : activeTenant)}
                      ownerLabel={owner}
                      canMark={activeId !== null}
                      onMarkSubmitted={handleMarkSubmitted}
                    />
                  )}
                </>
              )}
            </div>
          </main>

          {/* What to do next, always in the same place. Part of the layout, not floating:
              on a phone the keyboard simply covers it. */}
          <div className="shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
              {isMobile && (readOnly || step === 1) ? (
                <BillInfoButton panel={referencePanel} />
              ) : !readOnly && step > 1 ? (
                <Button variant="outline" onClick={() => setStep(step === 3 ? 2 : 1)}>
                  {step === 3 ? 'Back to review' : 'Keep writing'}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {!readOnly && todo}
                </p>
              )}
              {readOnly || step === 3 ? (
                <Button variant="outline" onClick={() => router.push(backHref)}>{doneLabel}</Button>
              ) : (
                <Button
                  variant={dueSoon ? 'act' : 'default'}
                  onClick={() => goToStep(step === 1 ? 2 : 3)}
                  disabled={!!todo}
                  data-flow-tour="next"
                >
                  {step === 1 ? 'Next: Review' : 'Next: Send'}
                  <ArrowRight />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <AlertDialog open={shareAsk} onOpenChange={(open) => !sharing && setShareAsk(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Share this testimony with {activeTenant?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Everyone in {activeTenant?.name} will be able to read it, and its admins can edit it. You can’t make it private again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sharing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={sharing}
              onClick={(e) => {
                e.preventDefault();
                void handleShare();
              }}
            >
              {sharing ? 'Sharing…' : 'Share it'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={reopenAsk} onOpenChange={(open) => !reopening && setReopenAsk(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move this testimony back to drafts?</AlertDialogTitle>
            <AlertDialogDescription>
              {owner ?? 'It'} will no longer show as submitted here, and can be edited. This doesn’t withdraw anything sent on the Capitol site.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reopening}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={reopening}
              onClick={(e) => {
                e.preventDefault();
                void handleReopen();
              }}
            >
              {reopening ? 'Moving…' : 'Move to drafts'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE });
}

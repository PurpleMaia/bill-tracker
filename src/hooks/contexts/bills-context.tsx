'use client';

import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  Dispatch,
  SetStateAction,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import { usePathname } from 'next/navigation';
import type { Bill } from '@/types/legislation';
import type { SeenUpdates } from '@/lib/bills/bill-views';
import type { TeamTestimonyStatus } from '@/types/testimony';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { CONTACT_HREF, TESTIMONY_FILTER_HREFS } from '@/lib/take-action/routes';
import { takeJoinedOrgNote } from '@/lib/tenants/join-org';
import { toast } from '@/hooks/use-toast';
import { useBillCrud } from '@/hooks/bills/use-bill-crud';
import { useLlmSuggestions } from '@/hooks/bills/use-llm-suggestions';
import { useBillViews } from '@/hooks/bills/use-bill-views';

export interface BillsContextType {
  // State
  loadingBills: boolean;
  setLoadingBills: Dispatch<SetStateAction<boolean>>;
  bills: Bill[];
  setBills: Dispatch<SetStateAction<Bill[]>>;

  // LLM Suggestion Controls
  acceptLLMChange: (billId: string) => Promise<void>;
  rejectLLMChange: (billId: string) => Promise<void>;
  rejectAllLLMChanges: () => Promise<void>;
  acceptAllLLMChanges: () => Promise<void>;

  // View Mode
  viewMode: 'my-bills' | 'all-bills';
  setViewMode: (mode: 'my-bills' | 'all-bills') => void;
  toggleViewMode: () => void;

  // Archived Toggle
  showArchived: boolean;
  setShowArchived: (show: boolean) => void;
  toggleShowArchived: () => void;

  // Bill CRUD Operations
  addBill: (bill: Bill) => void;
  updateBill: (billId: string, updates: Partial<Bill>) => void;
  removeBill: (billId: string) => void;

  // Data Operations
  resetBills: () => Promise<void>;
  refreshBills: () => Promise<void>;

  // Testimony progress (current user): billId -> 'draft' | 'submitted'
  testimonyStatuses: Record<string, 'draft' | 'submitted'>;
  // Teammates' testimony in the active org: billId -> who submitted / is drafting
  teamTestimony: Record<string, TeamTestimonyStatus>;
  refreshTestimonyStatuses: () => Promise<void>;

  // How many updates the user has seen of each bill (the "New" mark); null when unknown
  seenUpdates: SeenUpdates | null;
  markBillSeen: (billId: string, updates: number) => void;
}

/** Pages that say who has testified. */
const BOARD_PATHS = new Set(['/find-bills', '/tracker', ...Object.values(TESTIMONY_FILTER_HREFS), CONTACT_HREF]);

type ViewMode = 'my-bills' | 'all-bills';
/** "Tracked by": remembered on this device, for the board and Take Action alike. */
const SCOPE_KEY = 'trackedByScope';

function savedScope(): ViewMode {
  try {
    return localStorage.getItem(SCOPE_KEY) === 'all-bills' ? 'all-bills' : 'my-bills';
  } catch {
    return 'my-bills';
  }
}

export const BillsContext = createContext<BillsContextType | undefined>(undefined);

export function BillsProvider({ children }: { children: ReactNode }) {

  const [bills, setBills] = useState<Bill[]>([]);
  const [, setError] = useState<string | null>(null);
  const [loadingBills, setLoadingBills] = useState(false);
  const { user, loading: userLoading, activeTenant } = useAuth();
  // Without an org there is only your own list, whatever was chosen in one before.
  // (That also keeps the first render the same on the server, which can't know.)
  const [scope, setScope] = useState<ViewMode>(savedScope);
  const viewMode: ViewMode = activeTenant ? scope : 'my-bills';
  const setViewMode = useCallback((mode: ViewMode) => {
    setScope(mode);
    try {
      localStorage.setItem(SCOPE_KEY, mode);
    } catch {
      // Storage blocked: it lasts until the page is reloaded.
    }
  }, []);

  // Just joined an org (openJoinedOrg reloaded into the board): open on its
  // bills, not the new member's empty My Bills, and say hello once.
  useEffect(() => {
    const joined = takeJoinedOrgNote();
    if (!joined) return;
    setViewMode('all-bills');
    toast({
      title: joined.orgName ? `Welcome to ${joined.orgName}` : 'Welcome to your organization',
      description: "You've joined the organization. These are the bills it's tracking.",
    });
  }, [setViewMode]);
  const [showArchived, setShowArchived] = useState(false);
  const pathname = usePathname();

  /**
   * Fetches bills and their tags based on view mode
   * @param viewModeOverride Optional view mode to use instead of current state
   * @param showArchivedOverride Optional archived flag to use instead of current state
   */
  const fetchBillsWithTags = useCallback(async (viewModeOverride?: 'my-bills' | 'all-bills', showArchivedOverride?: boolean) => {
    const mode = viewModeOverride ?? viewMode;
    const archived = showArchivedOverride ?? showArchived;

    const results = await data.bills.getBills({
      tenantId: activeTenant?.tenantId,
      viewMode: mode,
      showArchived: archived,
    });

    return results;
  }, [activeTenant, viewMode, showArchived]);
  // The board's current view. A refresh begun before it changed must not land after.
  const latestFetch = useRef(fetchBillsWithTags);
  useEffect(() => {
    latestFetch.current = fetchBillsWithTags;
  }, [fetchBillsWithTags]);

  // ---------------------------------------------------------------------------
  // OPERATION GROUPS (extracted to hooks/bills/*)
  // ---------------------------------------------------------------------------
  // The bill operations live in focused hooks that receive the shared
  // state + setters.

  const { addBill, updateBill, removeBill } = useBillCrud({ setBills });

  const { seenUpdates, markBillSeen } = useBillViews({ userId: user?.id, bills, setBills });

  const {
    acceptLLMChange,
    rejectLLMChange,
    rejectAllLLMChanges,
    acceptAllLLMChanges,
  } = useLlmSuggestions({ bills, setBills, activeTenant });

  // ---------------------------------------------------------------------------
  // DATA OPERATIONS
  // ---------------------------------------------------------------------------

  /**
   * Resets all bill states: reverts any pending LLM suggestions
   */
  const resetBills = useCallback(async () => {
    setBills((prevBills) =>
      prevBills.map((bill) => ({
        ...bill,
        llm_processing: false,
        llm_suggested: false,
        current_bill_status: bill.previous_status || bill.current_bill_status,
        previous_status: undefined,
      }))
    );
  }, []);

  /**
   * Refreshes the bills list from the server
   * Uses batch API for efficient tag fetching
   * Does NOT clear bills during refresh to preserve Kanban board state
   */
  const refreshBills = useCallback(async () => {
    console.log('Refreshing bills...');
    setLoadingBills(true);
    setError(null);

    try {
      const billsWithTags = await fetchBillsWithTags();
      if (latestFetch.current !== fetchBillsWithTags) return;
      setBills(billsWithTags);
      console.log('Bills refreshed successfully:', billsWithTags.length);
    } catch (err) {
      console.error('Error refreshing bills:', err);
      setError('Failed to refresh bills.');
    } finally {
      if (latestFetch.current === fetchBillsWithTags) setLoadingBills(false);
    }
  }, [fetchBillsWithTags]);

  /** Switches between your own bills and your org's; the load effect below fetches them. */
  const toggleViewMode = useCallback(
    () => setViewMode(viewMode === 'my-bills' ? 'all-bills' : 'my-bills'),
    [viewMode, setViewMode],
  );

  /**
   * Toggles between showing and hiding archived bills
   * Automatically fetches the appropriate bills for the new state
   */
  const toggleShowArchived = useCallback(() => {
    setLoadingBills(true);
    const newShowArchived = !showArchived;
    setShowArchived(newShowArchived);

    (async () => {
      try {
        const billsWithTags = await fetchBillsWithTags(undefined, newShowArchived);
        setBills(billsWithTags);
      } catch (err) {
        console.error('Error refreshing bills on archived toggle:', err);
        setError('Failed to refresh bills.');
      } finally {
        setLoadingBills(false);
      }
    })();
  }, [showArchived, fetchBillsWithTags]);

  // ---------------------------------------------------------------------------
  // SECTION 5: INITIAL DATA LOAD
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (userLoading) return;

    let cancelled = false;

    (async () => {
      setBills([]);
      setLoadingBills(true);
      setError(null);

      try {
        const billsWithTags = await fetchBillsWithTags();

        if (!cancelled) {
          setBills(billsWithTags);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Error loading initial bills:', err);
          setError('Failed to load bills.');
        }
      } finally {
        if (!cancelled) setLoadingBills(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, userLoading, viewMode, activeTenant, fetchBillsWithTags]);

  // ---------------------------------------------------------------------------
  // TESTIMONY PROGRESS (per current user)
  // ---------------------------------------------------------------------------

  const [testimonyStatuses, setTestimonyStatuses] = useState<
    Record<string, 'draft' | 'submitted'>
  >({});

  const [teamTestimony, setTeamTestimony] = useState<Record<string, TeamTestimonyStatus>>({});
  const teamTenantId = activeTenant?.tenantId ?? null;

  const refreshTestimonyStatuses = useCallback(async () => {
    if (!user) {
      setTestimonyStatuses({});
      setTeamTestimony({});
      return;
    }
    const [mine, team] = await Promise.allSettled([
      data.testimony.getStatuses(),
      teamTenantId ? data.testimony.teamStatuses(teamTenantId) : Promise.resolve([]),
    ]);
    if (mine.status === 'fulfilled') {
      setTestimonyStatuses(
        Object.fromEntries(mine.value.map((s) => [s.billId, s.submitted ? 'submitted' : 'draft'])),
      );
    } else {
      console.error('Failed to load testimony statuses:', mine.reason);
    }
    if (team.status === 'fulfilled') {
      setTeamTestimony(Object.fromEntries(team.value.map((s) => [s.billId, s])));
    } else {
      console.error('Failed to load team testimony statuses:', team.reason);
    }
  }, [user, teamTenantId]);

  // Refetch on login/logout, org switch, and whenever the user lands back on a
  // page with bill cards, so a draft written on the testimony page shows up
  // without a full reload.
  useEffect(() => {
    if (userLoading) return;
    if (!BOARD_PATHS.has(pathname)) return;
    refreshTestimonyStatuses();
  }, [userLoading, pathname, refreshTestimonyStatuses]);

  // ---------------------------------------------------------------------------
  // CONTEXT VALUE
  // ---------------------------------------------------------------------------

  const value = useMemo(
    () => ({
      // State
      loadingBills,
      setLoadingBills,
      bills,
      setBills,

      // LLM Operations
      acceptLLMChange,
      rejectLLMChange,
      rejectAllLLMChanges,
      acceptAllLLMChanges,

      // View Mode
      viewMode,
      setViewMode,
      toggleViewMode,

      // Archived Toggle
      showArchived,
      setShowArchived,
      toggleShowArchived,

      // Bill CRUD
      addBill,
      updateBill,
      removeBill,

      // Data Operations
      resetBills,
      refreshBills,

      // Testimony progress
      testimonyStatuses,
      teamTestimony,
      refreshTestimonyStatuses,

      // "New" marks
      seenUpdates,
      markBillSeen,
    }),
    [
      bills,
      loadingBills,
      acceptLLMChange,
      acceptAllLLMChanges,
      rejectLLMChange,
      rejectAllLLMChanges,
      viewMode,
      setViewMode,
      toggleViewMode,
      showArchived,
      setShowArchived,
      toggleShowArchived,
      addBill,
      updateBill,
      removeBill,
      resetBills,
      refreshBills,
      testimonyStatuses,
      teamTestimony,
      refreshTestimonyStatuses,
      seenUpdates,
      markBillSeen,
    ]
  );

  return (
    <BillsContext.Provider value={value}>{children}</BillsContext.Provider>
  );
}

// ============================================================================
// HOOK
// ============================================================================

/**
 * Hook to access the Bills context
 * Must be used within a BillsProvider
 */
export function useBills() {
  const context = useContext(BillsContext);
  if (context === undefined) {
    throw new Error('useBills must be used within a BillsProvider');
  }
  return context;
}

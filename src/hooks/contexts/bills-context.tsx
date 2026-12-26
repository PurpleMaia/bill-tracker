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
} from 'react';
import { usePathname } from 'next/navigation';
import type { Bill, BillStatus, TempBill } from '@/types/legislation';
import type { SeenUpdates } from '@/lib/bills/bill-views';
import type { TeamTestimonyStatus } from '@/types/testimony';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { takeJoinedOrgNote } from '@/lib/tenants/join-org';
import { toast } from '@/hooks/use-toast';
import { useBillCrud } from '@/hooks/bills/use-bill-crud';
import { useLlmSuggestions } from '@/hooks/bills/use-llm-suggestions';
import { useBillViews } from '@/hooks/bills/use-bill-views';
import { useHumanProposals } from '@/hooks/bills/use-human-proposals';

export interface BillsContextType {
  // State
  loadingBills: boolean;
  setLoadingBills: Dispatch<SetStateAction<boolean>>;
  bills: Bill[];
  setBills: Dispatch<SetStateAction<Bill[]>>;
  tempBills: TempBill[];
  setTempBills: Dispatch<SetStateAction<TempBill[]>>;

  // LLM Suggestion Controls
  acceptLLMChange: (billId: string) => Promise<void>;
  rejectLLMChange: (billId: string) => Promise<void>;
  rejectAllLLMChanges: () => Promise<void>;
  acceptAllLLMChanges: () => Promise<void>;

  // Human Proposal Controls
  proposeStatusChange: (
    bill: Bill,
    suggested_status: BillStatus,
    meta: { userId: string; role: 'intern' | 'supervisor' | 'admin' | 'worker'; note?: string }
  ) => Promise<void>;
  acceptTempChange: (billId: string) => Promise<void>;
  rejectTempChange: (billId: string) => Promise<void>;
  acceptAllTempChanges: () => Promise<void>;
  rejectAllTempChanges: () => Promise<void>;
  undoProposal: (billId: string) => Promise<void>;
  // updateBillNickname: (billId: string, nickname: string) => Promise<void>;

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
  /** Status changes waiting for an admin, read again. Null when that failed. */
  refreshProposals: () => Promise<TempBill[] | null>;

  // Testimony progress (current user): billId -> 'draft' | 'submitted'
  testimonyStatuses: Record<string, 'draft' | 'submitted'>;
  // Teammates' testimony in the active org: billId -> who submitted / is drafting
  teamTestimony: Record<string, TeamTestimonyStatus>;
  refreshTestimonyStatuses: () => Promise<void>;

  // How many updates the user has seen of each bill (the "New" mark); null when unknown
  seenUpdates: SeenUpdates | null;
  markBillSeen: (billId: string, updates: number) => void;
}

/** Pages that render bill cards with testimony chips. */
const BOARD_PATHS = new Set(['/', '/find-bills', '/tracker']);

export const BillsContext = createContext<BillsContextType | undefined>(undefined);

export function BillsProvider({ children }: { children: ReactNode }) {

  const [bills, setBills] = useState<Bill[]>([]);
  const [tempBills, setTempBills] = useState<TempBill[]>([]);
  const [, setError] = useState<string | null>(null);
  const [loadingBills, setLoadingBills] = useState(false);
  const [viewMode, setViewMode] = useState<'my-bills' | 'all-bills'>('my-bills');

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
  }, []);
  const [showArchived, setShowArchived] = useState(false);
  const { user, loading: userLoading, activeTenant } = useAuth();
  const pathname = usePathname();

  /**
   * Reloads proposals from the server and updates local state
   * @returns Array of proposals or null if failed
   */
  const reloadProposalsFromServer = useCallback(async () => {
    try {
      const proposals = await data.proposals.list({ tenantId: activeTenant?.tenantId });
      setTempBills(proposals);
      return proposals;
    } catch (error) {
      console.error('❌ [SYNC] Error reloading proposals:', error);
      return null;
    }
  }, [activeTenant]);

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

  // ---------------------------------------------------------------------------
  // OPERATION GROUPS (extracted to hooks/bills/*)
  // ---------------------------------------------------------------------------
  // The bill/proposal operations live in focused hooks that receive the shared
  // state + setters. Order matters: CRUD and LLM have no cross-deps; human
  // proposals depend on both plus reloadProposalsFromServer.

  const { addBill, updateBill, removeBill } = useBillCrud({ setBills });

  const { seenUpdates, markBillSeen } = useBillViews({ userId: user?.id, bills, setBills });

  const {
    acceptLLMChange,
    rejectLLMChange,
    rejectAllLLMChanges,
    acceptAllLLMChanges,
  } = useLlmSuggestions({ bills, setBills, setTempBills, activeTenant });

  const {
    proposeStatusChange,
    acceptTempChange,
    rejectTempChange,
    acceptAllTempChanges,
    rejectAllTempChanges,
    undoProposal,
  } = useHumanProposals({
    bills,
    tempBills,
    setBills,
    setTempBills,
    user,
    activeTenant,
    acceptLLMChange,
    rejectLLMChange,
    updateBill,
    reloadProposalsFromServer,
  });

  // ---------------------------------------------------------------------------
  // DATA OPERATIONS
  // ---------------------------------------------------------------------------

  /**
   * Resets all bill states and clears proposals
   * Reverts any pending LLM suggestions
   */
  const resetBills = useCallback(async () => {
    setTempBills([]);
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
      setBills(billsWithTags);
      console.log('Bills refreshed successfully:', billsWithTags.length);
    } catch (err) {
      console.error('Error refreshing bills:', err);
      setError('Failed to refresh bills.');
    } finally {
      setLoadingBills(false);
    }
  }, [fetchBillsWithTags]);

  /**
   * Toggles between 'my-bills' and 'all-bills' view modes
   * Automatically fetches the appropriate bills for the new mode
   */
  const toggleViewMode = useCallback(() => {
    if (!user) return;

    const newMode = viewMode === 'my-bills' ? 'all-bills' : 'my-bills';
    setViewMode(newMode);

    (async () => {
      setLoadingBills(true);
      try {
        const billsWithTags = await fetchBillsWithTags(newMode);
        setBills(billsWithTags);
      } catch (err) {
        console.error('Error refreshing bills on toggle:', err);
        setError('Failed to refresh bills.');
      } finally {
        setLoadingBills(false);
      }
    })();
  }, [user, viewMode, fetchBillsWithTags]);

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
      setTempBills([]);
      setLoadingBills(true);
      setError(null);

      try {
        const billsWithTags = await fetchBillsWithTags();

        if (!cancelled) {
          setBills(billsWithTags);

          // Load proposals only for logged-in users
          if (user) {
            try {
              const proposals = await data.proposals.list({ tenantId: activeTenant?.tenantId });
              if (!cancelled) setTempBills(proposals);
            } catch (err) {
              console.error('❌ [INITIAL LOAD] Failed to load proposals:', err);
            }
          }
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
      tempBills,
      setTempBills,

      // LLM Operations
      acceptLLMChange,
      rejectLLMChange,
      rejectAllLLMChanges,
      acceptAllLLMChanges,

      // Human Proposal Operations
      proposeStatusChange,
      acceptTempChange,
      rejectTempChange,
      acceptAllTempChanges,
      rejectAllTempChanges,
      undoProposal,
      // updateBillNickname,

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
      refreshProposals: reloadProposalsFromServer,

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
      tempBills,
      acceptLLMChange,
      acceptAllLLMChanges,
      rejectLLMChange,
      rejectAllLLMChanges,
      proposeStatusChange,
      acceptTempChange,
      rejectTempChange,
      acceptAllTempChanges,
      rejectAllTempChanges,
      undoProposal,
      // updateBillNickname,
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
      reloadProposalsFromServer,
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

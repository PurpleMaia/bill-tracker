'use client';

// Another organization's board is read-only (boardMode="active-boards"), so most
// members below are no-ops that never fire. The value is typed BillsContextType
// (no `as any`), so the compiler keeps this mirror in step with the real one.
import React from 'react';
import { BillsContext, useBills, type BillsContextType } from '@/hooks/contexts/bills-context';
import type { Bill } from '@/types/legislation';

/**
 * Serves an organization's bills to KanbanBoard/Card through BillsContext, on its
 * /community/<slug> page and in the embed.
 */
export function BoardBillsBridge({
  bills,
  loadingBills,
  children,
}: {
  bills: Bill[];
  loadingBills: boolean;
  children: React.ReactNode;
}) {
  // Tracking a bill here adds it to the viewer's own board, so that one refreshes.
  const own = useBills();
  const asyncNoop = async () => {};

  const value: BillsContextType = {
    // State
    loadingBills,
    setLoadingBills: () => {},
    bills,
    setBills: () => {},

    // LLM Suggestion Controls
    acceptLLMChange: asyncNoop,
    rejectLLMChange: asyncNoop,
    rejectAllLLMChanges: asyncNoop,
    acceptAllLLMChanges: asyncNoop,

    // View Mode
    viewMode: 'all-bills',
    setViewMode: () => {},
    toggleViewMode: () => {},

    // Archived Toggle
    showArchived: false,
    setShowArchived: () => {},
    toggleShowArchived: () => {},

    // Bill CRUD
    addBill: () => {},
    updateBill: () => {},
    removeBill: () => {},

    // Data Operations
    resetBills: asyncNoop,
    refreshBills: own.refreshBills,

    // Testimony progress (current user)
    testimonyStatuses: {},
    teamTestimony: {},
    refreshTestimonyStatuses: asyncNoop,
    seenUpdates: null,
    markBillSeen: () => {},
  };

  return <BillsContext.Provider value={value}>{children}</BillsContext.Provider>;
}

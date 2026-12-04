'use client';

import React, { createContext, useCallback, useContext, useState, useEffect, useRef, ReactNode, Dispatch, SetStateAction } from 'react';
import { loadBoardFilters, saveBoardFilters } from '@/lib/bills/board-filter-storage';

/** The four legislative phases the jump pills scroll the board to. */
export type BoardPhase = 'introduced' | 'crossover' | 'conference' | 'governor';

interface KanbanBoardContextType {
  view: 'kanban' | 'spreadsheet' | 'calendar' | 'admin' | 'supervisor';
  setView: Dispatch<SetStateAction<'kanban' | 'spreadsheet' | 'calendar' | 'admin' | 'supervisor'>>;
  columnView: 'detailed' | 'simplified';
  setColumnView: Dispatch<SetStateAction<'detailed' | 'simplified'>>;
  searchQuery: string;
  setSearchQuery: Dispatch<SetStateAction<string>>;
  selectedTagIds: string[];
  setSelectedTagIds: Dispatch<SetStateAction<string[]>>;
  selectedYears: number[];
  setSelectedYears: Dispatch<SetStateAction<number[]>>;
  deadFilter: 'all' | 'dead' | 'alive';
  setDeadFilter: Dispatch<SetStateAction<'all' | 'dead' | 'alive'>>;
  /**
   * The phase pills live in the header but the columns (and their refs) live in
   * KanbanBoard, so the board registers its scroller here (null on unmount)
   * and the header calls scrollToPhase. A no-op while no board is mounted.
   */
  registerPhaseScroll: (fn: ((phase: BoardPhase) => void) | null) => void;
  scrollToPhase: (phase: BoardPhase) => void;
  /** True while a board is registered — the header hides the pills otherwise. */
  phaseScrollAvailable: boolean;
  /**
   * Called by each board with a key naming whose board it is
   * (`own:<tenantId|personal>`, `org:<tenantId>`). The filters live in this one
   * app-wide provider, but tag ids belong to a single org, so a tag filter
   * carried onto another org's board would match nothing. Switching to a
   * different key resets every filter.
   */
  setBoardScope: (scope: string) => void;
}

const KanbanBoardContext = createContext<KanbanBoardContextType | undefined>(undefined);

export function KanbanBoardProvider({ children }: { children: ReactNode }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [view, setView] = useState<'kanban' | 'spreadsheet' | 'calendar' | 'admin' | 'supervisor'>('kanban');
  const [columnView, setColumnView] = useState<'detailed' | 'simplified'>('simplified');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<number[]>([]);
  const [deadFilter, setDeadFilter] = useState<'all' | 'dead' | 'alive'>('all');
  // The scroller itself is a ref (re-registering on column changes shouldn't
  // re-render consumers); only whether one exists is state.
  const phaseScrollRef = useRef<((phase: BoardPhase) => void) | null>(null);
  const [phaseScrollAvailable, setPhaseScrollAvailable] = useState(false);
  const registerPhaseScroll = useCallback((fn: ((phase: BoardPhase) => void) | null) => {
    phaseScrollRef.current = fn;
    setPhaseScrollAvailable(fn !== null);
  }, []);
  const scrollToPhase = useCallback((phase: BoardPhase) => phaseScrollRef.current?.(phase), []);

  // Hydrate the filter fields from localStorage AFTER mount. It must run in an
  // effect, not a lazy useState initializer: this is a client component but
  // Next SSRs it with no `window`, and React does not re-run lazy initializers
  // during hydration — so a lazy read would lock in defaults on the client.
  // `hydrated` gates the persist effect below so it can't clobber stored filters
  // with the initial defaults before this restore runs. View state (view,
  // columnView) is not persisted here — it's driven by preferences/routing.
  const hydrated = useRef(false);
  // The board the current filters belong to. A ref: changing it must not
  // re-render consumers, only (maybe) reset the filters.
  const scopeRef = useRef<string | null>(null);
  // Bumped when the first scope arrives after hydration, so the persist effect
  // re-saves the current filters stamped with it (a pre-scoping blob would
  // otherwise stay unscoped and be trusted again on the next reload).
  const [scopeStamp, setScopeStamp] = useState(0);
  useEffect(() => {
    const stored = loadBoardFilters();
    // A board's effect runs before this (children's effects fire first), so the
    // scope may already be known: restore only filters saved on that same board.
    // Blobs from before scoping (no scope) are trusted once.
    const sameBoard =
      !stored?.scope || scopeRef.current === null || stored.scope === scopeRef.current;
    if (stored && sameBoard) {
      setSearchQuery(stored.searchQuery);
      setSelectedTagIds(stored.selectedTagIds);
      setSelectedYears(stored.selectedYears);
      setDeadFilter(stored.deadFilter);
      if (scopeRef.current === null) scopeRef.current = stored.scope ?? null;
    }
    hydrated.current = true;
  }, []);

  const setBoardScope = useCallback((scope: string) => {
    const prev = scopeRef.current;
    scopeRef.current = scope;
    // Before hydration the restore effect does the comparison.
    if (!hydrated.current || prev === scope) return;
    // First scope after hydration: nothing to reset, but persist it.
    if (prev === null) {
      setScopeStamp((n) => n + 1);
      return;
    }
    setSearchQuery('');
    setSelectedTagIds([]);
    setSelectedYears([]);
    setDeadFilter('all');
    // Also write now: if the filters were already empty, no state changes, so
    // the persist effect wouldn't record the new scope.
    saveBoardFilters({ searchQuery: '', selectedTagIds: [], selectedYears: [], deadFilter: 'all', scope });
  }, []);

  // Persist filter changes so they outlive a reload. Skip writes until the
  // restore effect above has run, so the initial defaults never overwrite
  // what's already stored.
  useEffect(() => {
    if (!hydrated.current) return;
    saveBoardFilters({
      searchQuery, selectedTagIds, selectedYears, deadFilter,
      ...(scopeRef.current ? { scope: scopeRef.current } : {}),
    });
  }, [searchQuery, selectedTagIds, selectedYears, deadFilter, scopeStamp]);

  return (
    <KanbanBoardContext.Provider value={{ searchQuery, setSearchQuery, view, setView, columnView, setColumnView, selectedTagIds, setSelectedTagIds, selectedYears, setSelectedYears, deadFilter, setDeadFilter, registerPhaseScroll, scrollToPhase, phaseScrollAvailable, setBoardScope }}>
      {children}
    </KanbanBoardContext.Provider>
  );
}

/**
 * Declares which board is on screen, so the shared filters reset when the user
 * moves to a different org's board. `scope` null = not known yet (no-op).
 */
export function useBoardFilterScope(scope: string | null) {
  const { setBoardScope } = useKanbanBoard();
  useEffect(() => {
    if (scope) setBoardScope(scope);
  }, [scope, setBoardScope]);
}

export function useKanbanBoard() {
  const context = useContext(KanbanBoardContext);
  if (context === undefined) {
    throw new Error('useKanbanBoard must be used within a KanbanBoardProvider');
  }
  return context;
}

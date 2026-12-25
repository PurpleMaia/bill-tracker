
import React from 'react';
import type { TempBill } from '@/types/legislation';
import { cn } from '@/lib/core/utils';
import { Button } from '../ui/button';
import { formatBillHeadline } from '@/lib/core/utils';
import { plainNumber } from '@/lib/bills/companions';
import { PHASE_LABELS, getColumnStepName, getLegislativePhase } from '@/lib/bills/kanban-columns';
import { useBills } from '@/hooks/contexts/bills-context';
import { useAuth } from '@/hooks/contexts/auth-context';

/** "First chamber, 1st hearing set": a status as its column names it. */
function stageName(status: string): string {
  return `${PHASE_LABELS[getLegislativePhase(status)]}, ${getColumnStepName(status, status)}`;
}

interface TempBillCardProps {
    tempBill: TempBill;
    onTempCardClick?: (tempBill: TempBill) => void;
    className?: string;
    canModerate?: boolean;
    onApproveTemp?: (billId: string) => void;
    onRejectTemp?: (billId: string) => void;
    onUndoProposal?: (billId: string) => void;
  }

export const TempBillCard: React.FC<TempBillCardProps> = ({
    tempBill,
    onTempCardClick,
    className,
    canModerate = false,
    onApproveTemp,
    onRejectTemp,
    onUndoProposal
  }) => {
    const { bills } = useBills();
    const { user } = useAuth();
    
    // Get the actual bill data for display (for description and other fields)
    const actualBill = bills.find(b => b.id === tempBill.id);
    
    // Use TempBill's own fields first, fallback to actualBill if available
    const billNumber = tempBill.bill_number || actualBill?.bill_number || tempBill.id || 'Unknown Bill';
    const headline = formatBillHeadline({ bill_title: tempBill.bill_title || actualBill?.bill_title || '', nickname: actualBill?.nickname });

    const proposerName =
      tempBill.proposed_by?.username ??
      tempBill.proposed_by?.email ??
      tempBill.proposed_by?.user_id ??
      'AI';

    const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
        e.stopPropagation();
        onTempCardClick?.(tempBill);
    }
  
    return (
        <div
            className={cn('w-full cursor-pointer rounded-xl border border-dashed border-rule-strong bg-paper-raised/80 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
            onClick={handleCardClick}
            onKeyDown={(e) => {
                if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                onTempCardClick?.(tempBill);
            }}
            role="button"
            tabIndex={0}
        >
            <p className="docket text-[15px] text-ulu">{plainNumber(billNumber)}</p>
            {headline && (
                <p className="mt-1 line-clamp-2 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]">{headline}</p>
            )}
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
                {proposerName} asked to move this from <span className="font-semibold text-foreground">{stageName(tempBill.current_status)}</span> to{' '}
                <span className="font-semibold text-foreground">{stageName(tempBill.proposed_status)}</span>.
            </p>

            {!canModerate && user && tempBill.proposed_by?.user_id === user.id && (
                <Button
                    size="xs"
                    variant="outline"
                    className="mt-3 h-9 w-full text-sm"
                    onClick={(e) => {
                        e.stopPropagation();
                        onUndoProposal?.(tempBill.id);
                    }}
                >
                    Take it back
                </Button>
            )}
            {canModerate && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button
                        size="xs"
                        className="h-9 text-sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onApproveTemp?.(tempBill.id);
                        }}
                    >
                        Approve
                    </Button>
                    <Button
                        size="xs"
                        variant="outline"
                        className="h-9 text-sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onRejectTemp?.(tempBill.id);
                        }}
                    >
                        Reject
                    </Button>
                </div>
            )}
        </div>
    );
  };
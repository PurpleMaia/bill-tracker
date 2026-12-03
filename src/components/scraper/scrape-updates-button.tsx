'use client'
import { useState } from "react"
import { Button } from "../ui/button"
import { Archive, ListRestart, RefreshCw } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import { Bill, StatusUpdate } from "@/types/legislation";
import { scrapeForUpdatesAction } from "@/app/actions/scraper";

interface Props {
    bill: Bill
    onRefresh: (
        description: string, 
        committee_assignment: string, 
        introducers: string, 
        updates: StatusUpdate[]) => void
}

/** Why archived bills can't be refreshed (the scraper also refuses them, with a 409). */
export const ARCHIVED_REFRESH_HINT =
    "We cannot refresh status updates for bills that are archived."

// NOTE: This component does not save to the database. It only updates the UI optimistically.
export default function RefreshStatusesButton({ bill, onRefresh } : Props) {
    const [loading, setLoading] = useState<boolean>(false)

    const handleScrapeStatuses = async () => {
        toast({
            title: `Checking ${bill.bill_number}`,
            description: `Scraping this bill for status updates...`,
            variant: 'default',
          });

        try {
            const result = await scrapeForUpdatesAction(bill.id) // result is the full json
            if (!result) throw new Error('Empty scrape result')

            // Update the Details Dialog with updates
            onRefresh(
                result.individualBill.description,
                result.individualBill.committee_assignment,
                result.individualBill.introducers,
                result.individualBill.updates
            );

            toast({
                title: `Done: ${bill.bill_number}`,
                description: `Successfully updated this bill.`,
                variant: 'default',
              });
        } catch (error) {
            console.warn('Could not scrape individual bill', bill.id, error)
            toast({
                title: `Error: ${bill.bill_number}`,
                description: `Could not scrape individual bill for status updates`,
                variant: 'destructive',
            });
        } finally {
            setLoading(false)
        }
    }

    if (bill.archived) {
        // A disabled button fires no pointer events, so the tooltip hangs off a focusable wrapper.
        return (
            <Tooltip>
                <TooltipTrigger asChild>
                    <span tabIndex={0} aria-label={`Refresh unavailable. ${ARCHIVED_REFRESH_HINT}`}>
                        <Button size="sm" className="px-6 h-9 pointer-events-none" disabled aria-hidden>
                            <span className="flex items-center gap-2"><Archive />Archived</span>
                        </Button>
                    </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">{ARCHIVED_REFRESH_HINT}</TooltipContent>
            </Tooltip>
        )
    }

    return (
        <>
            <Button
            size="sm" className="px-6 h-9"
                onClick={async () => {
                    setLoading(true);
                    await handleScrapeStatuses();
                }}
                disabled={loading}
              >
                { loading ? (
                    <span className="flex items-center gap-2"><RefreshCw className='animate-spin'/>Loading</span>
                ) : (
                    <span className="flex items-center gap-2"><ListRestart />Refresh</span>
                )}
            </Button>
        </>
    )
}

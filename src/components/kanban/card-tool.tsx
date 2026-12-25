'use client';

import React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/core/utils';

/**
 * A small icon button at the top right of a bill card. Hovering (or tabbing to
 * it) names what it does. Passes its props and ref on to the button, so it can
 * be the `asChild` trigger of a popover or dialog.
 */
export const CardTool = React.forwardRef<HTMLButtonElement, ButtonProps & { tip: string }>(
  ({ tip, className, ...props }, ref) => (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger
          asChild
          // Focus handed back by a closing menu shouldn't pop the tip open.
          onFocus={(e) => {
            if (!e.currentTarget.matches(':focus-visible')) e.preventDefault();
          }}
        >
          <Button
            ref={ref}
            size="sm"
            variant="ghost"
            className={cn('h-7 w-7 cursor-pointer p-0 text-ink/75 hover:bg-paper-sunk hover:text-primary', className)}
            {...props}
          />
        </TooltipTrigger>
        <TooltipContent side="top" className="text-[13px] font-medium">
          {tip}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ),
);
CardTool.displayName = 'CardTool';

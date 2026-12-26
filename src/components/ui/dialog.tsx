"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { useSwipeToClose } from "@/hooks/use-swipe-to-close"
import { cn } from "@/lib/core/utils"
import { OVERLAY, SheetHandle } from "./swipe-sheet"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      OVERLAY,
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

/** Lets a dialog's own header start the swipe that closes it. */
const SwipeContext = React.createContext<ReturnType<typeof useSwipeToClose>["swipe"] | null>(null)

/** Shared with alert dialogs: a bottom sheet on phones, centered on laptops, never taller than the screen. */
export const DIALOG_FRAME = cn(
  "fixed inset-x-0 bottom-0 z-overlay flex max-h-[calc(100dvh-40px)] flex-col overflow-hidden rounded-t-[16px] bg-paper-raised text-ink shadow-lift focus:outline-none",
  "md:inset-0 md:m-auto md:h-fit md:max-h-[85dvh] md:w-[calc(100vw-48px)] md:max-w-lg md:rounded-xl",
  "data-[state=open]:animate-appear data-[state=closed]:animate-vanish motion-reduce:!animate-none"
)

export const DIALOG_BODY =
  "grid min-h-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-6"

/**
 * A bottom sheet on phones (swipe down, tap the handle or tap outside to close)
 * and a centered dialog on laptops. Its content scrolls when it doesn't fit.
 * `className` sizes the frame (use `md:max-w-*`); `bodyClassName` lays out what
 * is inside.
 */
const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { bodyClassName?: string }
>(({ className, bodyClassName, children, onOpenAutoFocus, ...props }, ref) => {
  const handle = React.useRef<HTMLButtonElement>(null)
  const { sheet, overlay, swipe } = useSwipeToClose(() => handle.current?.click())
  React.useImperativeHandle(ref, () => sheet.current as HTMLDivElement)

  return (
    <DialogPortal>
      <DialogOverlay ref={overlay} />
      <DialogPrimitive.Content
        ref={sheet}
        className={cn(DIALOG_FRAME, className)}
        onOpenAutoFocus={
          onOpenAutoFocus ??
          ((e) => {
            // On a phone, focusing the first field would open the keyboard.
            if (window.matchMedia("(min-width: 768px)").matches) return
            e.preventDefault()
            sheet.current?.focus()
          })
        }
        {...props}
      >
        <SwipeContext.Provider value={swipe}>
          <div className={cn(DIALOG_BODY, bodyClassName)}>{children}</div>
        </SwipeContext.Provider>
        {/* After the content, so focus starts on the first control and not on closing. */}
        <div className="relative order-first h-7 shrink-0 touch-none md:hidden" {...swipe}>
          <SheetHandle ref={handle} />
        </div>
        <DialogPrimitive.Close className="absolute right-3 top-3 hidden h-9 w-9 items-center justify-center rounded-md hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none md:flex">
          <X className="h-5 w-5" aria-hidden="true" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  const swipe = React.useContext(SwipeContext)
  return (
    <div
      className={cn(
        "flex flex-col space-y-1.5 text-left max-md:touch-none md:pr-8",
        className
      )}
      {...swipe}
      {...props}
    />
  )
}
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse gap-2 max-sm:[&>button]:h-11 sm:flex-row sm:justify-end",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "font-display text-xl font-bold leading-tight tracking-[-0.01em]",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}

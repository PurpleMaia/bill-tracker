"use client"

import { useEffect, useState } from "react"
import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

const PHONE_QUERY = "(max-width: 639px)"

export function Toaster() {
  const { toasts } = useToast()

  // Along the bottom on phones, where a flick down dismisses it; bottom right
  // on larger screens, swiping off to the right.
  const [isPhone, setIsPhone] = useState(false)
  useEffect(() => {
    const mql = window.matchMedia(PHONE_QUERY)
    const update = () => setIsPhone(mql.matches)
    update()
    mql.addEventListener("change", update)
    return () => mql.removeEventListener("change", update)
  }, [])

  return (
    <ToastProvider swipeDirection={isPhone ? "down" : "right"}>
      {toasts.map(function ({ id, title, description, action, actions, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid min-w-0 gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
              {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}

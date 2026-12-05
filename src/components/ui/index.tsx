/* مكونات واجهة بأسلوب shadcn/ui مبنية على Radix وTailwind ومكيفة للهوية */
import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import * as ProgressPrimitive from '@radix-ui/react-progress'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ---------- Button ---------- */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-muted/50 focus-visible:ring-offset-2 focus-visible:ring-offset-ivory-50 disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98] [&_svg]:size-[1.1em] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-burgundy text-ivory-50 shadow-soft hover:bg-burgundy-600',
        secondary: 'bg-white text-burgundy border hairline hover:border-rose-muted/60 hover:bg-rose-50',
        soft: 'bg-rose-50 text-burgundy hover:bg-rose-100',
        ghost: 'text-ink-soft hover:bg-rose-50 hover:text-burgundy',
        champagne: 'bg-champagne text-white hover:bg-[#a88a68]',
      },
      size: { sm: 'h-9 px-4 text-sm', md: 'h-11 px-5 text-[15px]', lg: 'h-14 px-7 text-base', icon: 'h-10 w-10' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button'
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})
Button.displayName = 'Button'

/* ---------- Card ---------- */
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-3xl border hairline bg-white shadow-soft', className)} {...p} />
}
export function CardHeader({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-3 sm:p-6 sm:pb-3', className)} {...p} />
}
export function CardTitle({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-[17px] font-semibold', className)} {...p} />
}
export function CardContent({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 pt-0 sm:p-6 sm:pt-0', className)} {...p} />
}

/* ---------- Badge ---------- */
const badgeVariants = cva('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium [&_svg]:size-3', {
  variants: {
    tone: {
      neutral: 'bg-ivory-200 text-ink-soft',
      rose: 'bg-rose-100 text-burgundy',
      champagne: 'bg-champagne-50 text-[#8a6d4d]',
      ok: 'bg-ok-bg text-ok',
      warn: 'bg-warn-bg text-warn',
      sep: 'bg-sep-bg text-sep',
      unk: 'bg-unk-bg text-unk',
      outline: 'border hairline text-ink-soft',
    },
  },
  defaultVariants: { tone: 'neutral' },
})
export function Badge({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...p} />
}

/* ---------- Input / Textarea ---------- */
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input
    ref={ref}
    className={cn(
      'h-12 w-full rounded-2xl border hairline bg-white px-4 text-[16px] text-ink placeholder:text-ink-muted/70 transition focus:border-rose-muted focus:outline-none focus:ring-4 focus:ring-rose-dusty/40',
      className,
    )}
    {...p}
  />
))
Input.displayName = 'Input'

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'min-h-[112px] w-full resize-none rounded-2xl border hairline bg-white px-4 py-3 text-[16px] leading-7 text-ink placeholder:text-ink-muted/70 focus:border-rose-muted focus:outline-none focus:ring-4 focus:ring-rose-dusty/40',
      className,
    )}
    {...p}
  />
))
Textarea.displayName = 'Textarea'

/* ---------- Tabs ---------- */
export const Tabs = TabsPrimitive.Root
export const TabsList = React.forwardRef<React.ElementRef<typeof TabsPrimitive.List>, React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>>(
  ({ className, ...p }, ref) => (
    <TabsPrimitive.List ref={ref} className={cn('inline-flex items-center gap-1 rounded-full bg-ivory-200/70 p-1', className)} {...p} />
  ),
)
TabsList.displayName = 'TabsList'
export const TabsTrigger = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Trigger>, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>>(
  ({ className, ...p }, ref) => (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        'inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium text-ink-soft transition data-[state=active]:bg-white data-[state=active]:text-burgundy data-[state=active]:shadow-soft [&_svg]:size-4',
        className,
      )}
      {...p}
    />
  ),
)
TabsTrigger.displayName = 'TabsTrigger'
export const TabsContent = TabsPrimitive.Content

/* ---------- Sheet (Dialog) ---------- */
export const Sheet = DialogPrimitive.Root
export const SheetTrigger = DialogPrimitive.Trigger
export const SheetClose = DialogPrimitive.Close
export function SheetContent({ className, children, title, ...p }: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { title: string }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-burgundy-700/25 backdrop-blur-[2px] data-[state=open]:animate-in" />
      <DialogPrimitive.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[2rem] bg-ivory-50 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-lift sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[560px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl',
          className,
        )}
        {...p}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-rose-dusty sm:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <DialogPrimitive.Title className="text-lg font-semibold text-burgundy-700">{title}</DialogPrimitive.Title>
          <DialogPrimitive.Close className="grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-rose-50" aria-label="إغلاق">
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </div>
        <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

/* ---------- Progress ---------- */
export function Progress({ value, className, indicatorClassName }: { value: number; className?: string; indicatorClassName?: string }) {
  return (
    <ProgressPrimitive.Root className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-rose-50', className)} value={value}>
      <ProgressPrimitive.Indicator
        className={cn('h-full rounded-full bg-gradient-to-l from-burgundy to-rose-muted transition-all duration-500', indicatorClassName)}
        style={{ transform: `translateX(${100 - Math.max(0, Math.min(100, value))}%)` }}
      />
    </ProgressPrimitive.Root>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function Separator({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-[#EFE3DE]', className)} />
}

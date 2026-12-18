import { InfoTooltip } from '@/components/InfoTooltip'
import { cn } from '@heroui/react'

export function Card({
  title,
  info,
  subtitle,
  action,
  children,
  className,
}: {
  title: string
  info?: string
  subtitle?: string
  // Optional control shown beside the title (e.g. a season switcher)
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5',
        className
      )}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              {title}
            </h2>
            {info && <InfoTooltip content={info} />}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

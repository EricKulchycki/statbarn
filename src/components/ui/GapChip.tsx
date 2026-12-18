// Elo rank vs league standing. Every team gets a chip, including "=" when
// both agree, so a missing chip is never mistaken for meaning something
export function GapChip({ gap }: { gap: number }) {
  const { symbol, className, label } =
    gap > 0
      ? {
          symbol: `▲${gap}`,
          className: 'bg-emerald-500/10 text-emerald-400/80',
          label: `Rated ${gap} spots above their standing`,
        }
      : gap < 0
        ? {
            symbol: `▼${-gap}`,
            className: 'bg-rose-500/10 text-rose-400/80',
            label: `Rated ${-gap} spots below their standing`,
          }
        : {
            symbol: '=',
            className: 'bg-slate-500/10 text-slate-400/80',
            label: 'Rated the same as their standing',
          }

  return (
    <span
      className={`shrink-0 min-w-9 rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums ${className}`}
      aria-label={label}
    >
      {symbol}
    </span>
  )
}

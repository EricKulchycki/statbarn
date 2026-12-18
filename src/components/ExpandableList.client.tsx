'use client'

import { ReactNode, useState } from 'react'

interface Props {
  preview: ReactNode
  rest: ReactNode
  expandLabel: string
}

// Rows are rendered on the server and passed in; only the toggle is client-side
export function ExpandableList({ preview, rest, expandLabel }: Props) {
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      <div className="space-y-1.5">
        {preview}
        {expanded && rest}
      </div>
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="mt-2 px-2 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
      >
        {expanded ? 'Show less' : expandLabel}
      </button>
    </>
  )
}

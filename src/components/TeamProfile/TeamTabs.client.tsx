'use client'

import { Tab, Tabs } from '@heroui/react'
import { CSSProperties, Key } from 'react'

interface Props<K extends string> {
  items: { key: K; label: string }[]
  selected: K
  onChange: (key: K) => void
  // Team accent for the active underline
  color: string
  ariaLabel: string
}

export function TeamTabs<K extends string>({
  items,
  selected,
  onChange,
  color,
  ariaLabel,
}: Props<K>) {
  return (
    <div style={{ '--team-color': color } as CSSProperties}>
      <Tabs
        aria-label={ariaLabel}
        variant="underlined"
        size="sm"
        selectedKey={selected}
        onSelectionChange={(key: Key) => onChange(String(key) as K)}
        classNames={{
          tabList: 'gap-3 p-0',
          tab: 'h-7 px-0',
          tabContent:
            'text-xs text-slate-500 group-data-[selected=true]:text-slate-100',
          cursor: 'bg-[var(--team-color)]',
        }}
      >
        {items.map((item) => (
          <Tab key={item.key} title={item.label} />
        ))}
      </Tabs>
    </div>
  )
}

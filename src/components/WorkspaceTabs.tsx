import type { KeyboardEvent } from 'react'
import { SlidersHorizontal, WalletCards, type LucideIcon } from 'lucide-react'

export type WorkspaceTab = 'wallet' | 'manual'

interface WorkspaceTabsProps {
  activeTab: WorkspaceTab
  onChange: (tab: WorkspaceTab) => void
  idPrefix: string
}

const TABS: Array<{ id: WorkspaceTab; label: string; icon: LucideIcon }> = [
  { id: 'wallet', label: 'Check Wallet', icon: WalletCards },
  { id: 'manual', label: 'Manual Simulator', icon: SlidersHorizontal },
]

export function WorkspaceTabs({ activeTab, onChange, idPrefix }: WorkspaceTabsProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const direction = event.key === 'ArrowRight' ? 1 : -1
    const next = TABS[(index + direction + TABS.length) % TABS.length]
    onChange(next.id)
    document.getElementById(`${idPrefix}-tab-${next.id}`)?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label="Position input mode"
      className="grid grid-cols-2 border-b border-border bg-surface-2"
    >
      {TABS.map((tab, index) => {
        const selected = activeTab === tab.id
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`flex h-[38px] items-center justify-center gap-2 border-b-2 px-3 text-[11px] font-semibold transition-colors focus-visible:outline-offset-[-2px] ${
              selected
                ? 'border-bright bg-surface text-bright'
                : 'border-transparent text-dim hover:bg-surface-3 hover:text-text'
            }`}
          >
            <Icon size={13} aria-hidden="true" />
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

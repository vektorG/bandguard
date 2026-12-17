import { LockKeyhole } from 'lucide-react'
import { getSessionStatus } from '../lib/sessionTime'
import { GitHubIcon } from './GitHubIcon'

interface HeaderProps {
  nowMs: number
}

const GITHUB_URL = 'https://github.com/vektorG/bandguard'

export function Header({ nowMs }: HeaderProps) {
  const session = getSessionStatus('US_EQUITY', nowMs)
  const live = session.status === 'EXTERNAL_LIVE'

  return (
    <header className="border-b border-border bg-bg">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a
          href="#top"
          className="inline-flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-warn"
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="20" height="20" rx="5" stroke="#F5B82E" strokeWidth="2" />
            <path
              d="M7 17V7h3.3a2.5 2.5 0 0 1 0 5H7h4a2.5 2.5 0 0 1 0 5H7"
              stroke="#F2F4F8"
              strokeWidth="2"
              strokeLinecap="square"
            />
            <circle cx="16.6" cy="15.4" r="1.6" fill="#EF5350" />
          </svg>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate font-display text-[18px] font-bold leading-none tracking-[-0.025em] text-text">
              BandGuard
            </span>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-faint sm:inline">
              HIP-3 Cockpit
            </span>
          </span>
        </a>

        <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3">
          <span
            className={`pill ${
              live
                ? 'border-safe/30 bg-safe/10 text-safe'
                : 'border-warn/35 bg-warn/10 text-warn'
            }`}
            title={
              live
                ? 'The external xyz oracle is live. The off-hours band is a projection.'
                : 'The external oracle is closed. Liquidation risk is measured against the off-hours envelope.'
            }
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-safe' : 'bg-warn'}`}
            />
            <span className="hidden sm:inline">US Equity</span>
            <span className="hidden text-faint sm:inline">·</span>
            {live ? (
              <span className="font-mono text-[11.5px] font-medium tabular-nums">
                <span className="hidden sm:inline">Closes in </span>
                {session.countdown}
              </span>
            ) : (
              <span className="font-mono text-[11.5px] font-medium tabular-nums">
                <span className="hidden sm:inline">Snap in </span>
                {session.countdown}
              </span>
            )}
          </span>

          <span className="pill hidden text-muted md:inline-flex">
            <LockKeyhole size={12} className="text-safe" aria-hidden="true" />
            Read-Only
          </span>

          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="BandGuard on GitHub"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-muted transition-colors duration-[120ms] ease-out hover:border-border-strong hover:text-text"
          >
            <GitHubIcon size={17} />
          </a>
        </nav>
      </div>
    </header>
  )
}

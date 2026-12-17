import { ExternalLink } from 'lucide-react'
import { GitHubIcon } from './GitHubIcon'

const GITHUB_URL = 'https://github.com/vektorG/bandguard'

export function Footer() {
  return (
    <footer className="border-t border-border bg-bg">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-[680px]">
          <div className="eyebrow">How the off-hours envelope works</div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-dim">
            At reopen, the xyz oracle catches up to the external price gap in steps of up to{' '}
            <span className="text-muted">±50 bps every ~3 seconds</span>. Each reset
            re-anchors the band by ±b, so the full envelope is{' '}
            <span className="font-mono text-[11.5px] text-muted">
              A0 × (1 ± b)^(k+1)
            </span>
            , where b = 1 / maxLeverage.
          </p>
        </div>

        <div className="flex flex-col gap-1.5 text-[12px] leading-relaxed text-dim lg:items-end lg:text-right">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-muted transition-colors hover:text-warn"
          >
            <GitHubIcon size={13} />
            github.com/vektorG/bandguard
            <ExternalLink size={11} aria-hidden="true" />
          </a>
          <p>Informational only. No wallet connection required.</p>
          <p className="text-faint">
            Estimates exclude fees and maintenance margin. Not financial advice.
          </p>
        </div>
      </div>
    </footer>
  )
}

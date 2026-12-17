import { TriangleAlert } from 'lucide-react'
import { FALLBACK_NOTE, SESSION_META, type MarketProfile } from '../lib/config'

interface ProfileBadgeProps {
  profile: MarketProfile
}

/** Session profile tag plus an explicit warning when the fallback profile is in use. */
export function ProfileBadge({ profile }: ProfileBadgeProps) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="badge text-muted">{SESSION_META[profile.session].label}</span>
      {profile.isEstimated ? (
        <span
          className="badge border-warn/35 bg-warn/10 text-warn"
          title={FALLBACK_NOTE}
        >
          <TriangleAlert size={11} aria-hidden="true" />
          Est. {profile.maxResets} reset{profile.maxResets === 1 ? '' : 's'}
        </span>
      ) : null}
    </span>
  )
}

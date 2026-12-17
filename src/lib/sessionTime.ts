import type { MarketProfile, SessionProfile } from './config'

export const ET_TIME_ZONE = 'America/New_York'

export type SessionStatusKind = 'EXTERNAL_LIVE' | 'OFF_HOURS_BAND'

export type SessionProfileInput = SessionProfile | Pick<MarketProfile, 'session'>

export interface SessionStatus {
  profile: SessionProfile
  status: SessionStatusKind
  /** Set while the external oracle is live: timestamp of the next close. */
  nextCloseMs: number | null
  /** Set while off-hours: timestamp of the next reopen. */
  nextReopenMs: number | null
  /** Timestamp of the most recent external close (anchor A0 when off-hours). */
  lastExternalCloseMs: number
  /** Timestamp the visible countdown is counting to. */
  targetMs: number
  countdownLabel: 'Closes in' | 'Reopens in'
  /** HH:MM:SS; hours are not wrapped at 24. */
  countdown: string
}

interface EtParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  millisecond: number
  /** 0 = Sunday ... 6 = Saturday */
  weekday: number
}

interface CivilDate {
  year: number
  month: number
  day: number
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

const etPartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ET_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
})

const etLabelFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ET_TIME_ZONE,
  weekday: 'short',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const etClockFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ET_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const etShortFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ET_TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function getEtParts(timestampMs: number): EtParts {
  const values: Record<string, string> = {}
  for (const part of etPartsFormatter.formatToParts(new Date(timestampMs))) {
    if (part.type !== 'literal') values[part.type] = part.value
  }

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
    millisecond: ((Math.floor(timestampMs) % 1000) + 1000) % 1000,
    weekday: WEEKDAY_INDEX[values.weekday] ?? 0,
  }
}

function addDays(date: CivilDate, delta: number): CivilDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + delta))
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

/**
 * Convert a wall-clock time in America/New_York into a UTC timestamp.
 * The two-pass offset correction handles both EST and EDT, including DST
 * changes between "now" and the target date.
 */
function etWallTimeToUtc(date: CivilDate, hour: number, minute: number): number {
  const targetAsUtc = Date.UTC(date.year, date.month - 1, date.day, hour, minute, 0, 0)
  let guess = targetAsUtc

  for (let pass = 0; pass < 3; pass += 1) {
    const parts = getEtParts(guess)
    const guessWallAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    )
    const correction = targetAsUtc - guessWallAsUtc
    if (correction === 0) break
    guess += correction
  }

  return guess
}

function atEtTime(date: CivilDate, hour: number, minute: number): number {
  return etWallTimeToUtc(date, hour, minute)
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const totalSeconds = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

/** "Thu, Dec 17, 09:07 ET" in New York time. */
export function formatEtDateTime(timestampMs: number): string {
  return `${etLabelFormatter.format(new Date(timestampMs))} ET`
}

/** "Thu 09:07:29 ET" in New York time. */
export function formatEtClock(timestampMs: number): string {
  return `${etClockFormatter.format(new Date(timestampMs))} ET`
}

/** "Thu 09:07 ET" in New York time. */
export function formatEtShort(timestampMs: number): string {
  return `${etShortFormatter.format(new Date(timestampMs))} ET`
}

function makeStatus(
  profile: SessionProfile,
  status: SessionStatusKind,
  targetMs: number,
  lastExternalCloseMs: number,
  nowMs: number,
): SessionStatus {
  const isLive = status === 'EXTERNAL_LIVE'
  return {
    profile,
    status,
    nextCloseMs: isLive ? targetMs : null,
    nextReopenMs: isLive ? null : targetMs,
    lastExternalCloseMs,
    targetMs,
    countdownLabel: isLive ? 'Closes in' : 'Reopens in',
    countdown: formatCountdown(targetMs, nowMs),
  }
}

// ---------------------------------------------------------------------------
// US_EQUITY: Sun 20:05 ET -> Fri 20:00 ET, continuous through the week.
// ---------------------------------------------------------------------------

function getEquitySessionStatus(nowMs: number, parts: EtParts): SessionStatus {
  const today: CivilDate = { year: parts.year, month: parts.month, day: parts.day }
  const { weekday } = parts
  const secondsOfDay = parts.hour * 3600 + parts.minute * 60 + parts.second + parts.millisecond / 1000
  const openSeconds = 20 * 3600 + 5 * 60 // 20:05
  const closeSeconds = 20 * 3600 // 20:00

  // Sunday: closed until 20:05, then live through the week.
  if (weekday === 0) {
    const previousFridayClose = atEtTime(addDays(today, -2), 20, 0)
    if (secondsOfDay < openSeconds) {
      return makeStatus('US_EQUITY', 'OFF_HOURS_BAND', atEtTime(today, 20, 5), previousFridayClose, nowMs)
    }
    return makeStatus('US_EQUITY', 'EXTERNAL_LIVE', atEtTime(addDays(today, 5), 20, 0), previousFridayClose, nowMs)
  }

  // Monday-Thursday: live; close is the upcoming Friday 20:00 ET.
  if (weekday >= 1 && weekday <= 4) {
    const lastFridayClose = atEtTime(addDays(today, -(weekday + 2)), 20, 0)
    const upcomingFridayClose = atEtTime(addDays(today, 5 - weekday), 20, 0)
    return makeStatus('US_EQUITY', 'EXTERNAL_LIVE', upcomingFridayClose, lastFridayClose, nowMs)
  }

  // Friday: live before 20:00, then off-hours over the weekend.
  if (weekday === 5) {
    const todayClose = atEtTime(today, 20, 0)
    if (secondsOfDay < closeSeconds) {
      return makeStatus('US_EQUITY', 'EXTERNAL_LIVE', todayClose, atEtTime(addDays(today, -7), 20, 0), nowMs)
    }
    return makeStatus('US_EQUITY', 'OFF_HOURS_BAND', atEtTime(addDays(today, 2), 20, 5), todayClose, nowMs)
  }

  // Saturday: closed; last close was Friday 20:00, reopen Sunday 20:05.
  return makeStatus(
    'US_EQUITY',
    'OFF_HOURS_BAND',
    atEtTime(addDays(today, 1), 20, 5),
    atEtTime(addDays(today, -1), 20, 0),
    nowMs,
  )
}

// ---------------------------------------------------------------------------
// US_INDEX: Sun 18:00 ET -> Fri 17:00 ET, with a daily 17:00-18:00 ET window.
// ---------------------------------------------------------------------------

function getIndexSessionStatus(nowMs: number, parts: EtParts): SessionStatus {
  const today: CivilDate = { year: parts.year, month: parts.month, day: parts.day }
  const { weekday } = parts
  const secondsOfDay = parts.hour * 3600 + parts.minute * 60 + parts.second + parts.millisecond / 1000
  const openSeconds = 18 * 3600 // 18:00
  const closeSeconds = 17 * 3600 // 17:00

  // Sunday: closed until 18:00, then live into Monday.
  if (weekday === 0) {
    const fridayClose = atEtTime(addDays(today, -2), 17, 0)
    if (secondsOfDay < openSeconds) {
      return makeStatus('US_INDEX', 'OFF_HOURS_BAND', atEtTime(today, 18, 0), fridayClose, nowMs)
    }
    return makeStatus('US_INDEX', 'EXTERNAL_LIVE', atEtTime(addDays(today, 1), 17, 0), fridayClose, nowMs)
  }

  // Monday-Thursday.
  if (weekday >= 1 && weekday <= 4) {
    const todayClose = atEtTime(today, 17, 0)
    const todayReopen = atEtTime(today, 18, 0)
    const lastClose =
      weekday === 1
        ? atEtTime(addDays(today, -3), 17, 0) // Friday
        : atEtTime(addDays(today, -1), 17, 0)

    if (secondsOfDay < closeSeconds) {
      return makeStatus('US_INDEX', 'EXTERNAL_LIVE', todayClose, lastClose, nowMs)
    }
    if (secondsOfDay < openSeconds) {
      return makeStatus('US_INDEX', 'OFF_HOURS_BAND', todayReopen, todayClose, nowMs)
    }
    return makeStatus(
      'US_INDEX',
      'EXTERNAL_LIVE',
      atEtTime(addDays(today, 1), 17, 0),
      todayClose,
      nowMs,
    )
  }

  // Friday: live before 17:00, then closed until Sunday 18:00.
  if (weekday === 5) {
    const todayClose = atEtTime(today, 17, 0)
    if (secondsOfDay < closeSeconds) {
      return makeStatus(
        'US_INDEX',
        'EXTERNAL_LIVE',
        todayClose,
        atEtTime(addDays(today, -1), 17, 0),
        nowMs,
      )
    }
    return makeStatus('US_INDEX', 'OFF_HOURS_BAND', atEtTime(addDays(today, 2), 18, 0), todayClose, nowMs)
  }

  // Saturday: closed; last close was Friday 17:00, reopen Sunday 18:00.
  return makeStatus(
    'US_INDEX',
    'OFF_HOURS_BAND',
    atEtTime(addDays(today, 1), 18, 0),
    atEtTime(addDays(today, -1), 17, 0),
    nowMs,
  )
}

/**
 * Exact US session status for the xyz oracle, evaluated in America/New_York
 * (DST-aware through Intl). Pass `nowMs` for deterministic calculations.
 */
export function getSessionStatus(profile: SessionProfileInput, nowMs: number = Date.now()): SessionStatus {
  const sessionProfile: SessionProfile = typeof profile === 'string' ? profile : profile.session
  const parts = getEtParts(nowMs)
  return sessionProfile === 'US_INDEX'
    ? getIndexSessionStatus(nowMs, parts)
    : getEquitySessionStatus(nowMs, parts)
}

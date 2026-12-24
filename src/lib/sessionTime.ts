import {
  US_MARKET_EARLY_CLOSE_ET,
  US_MARKET_HOLIDAYS_ET,
  type MarketProfile,
  type SessionProfile,
} from './config'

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
  /** True when the current ET date is a full-day US market holiday. */
  isHoliday: boolean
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

const US_MARKET_HOLIDAY_SET = new Set(US_MARKET_HOLIDAYS_ET)

function padTwo(value: number): string {
  return String(value).padStart(2, '0')
}

function dateKey(date: CivilDate): string {
  return `${date.year}-${padTwo(date.month)}-${padTwo(date.day)}`
}

function isHolidayDate(date: CivilDate): boolean {
  return US_MARKET_HOLIDAY_SET.has(dateKey(date))
}

function weekdayOf(date: CivilDate): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()
}

function getEarlyCloseSeconds(date: CivilDate): number | null {
  const raw = US_MARKET_EARLY_CLOSE_ET[dateKey(date)]
  if (raw === undefined) return null
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return hour * 3600 + minute * 60
}

function atEtSeconds(date: CivilDate, secondsOfDay: number): number {
  const dayOffset = Math.floor(secondsOfDay / 86400)
  const remainder = secondsOfDay - dayOffset * 86400
  const shifted = addDays(date, dayOffset)
  return atEtTime(shifted, Math.floor(remainder / 3600), Math.floor((remainder % 3600) / 60))
}

interface DayInterval {
  startSeconds: number
  endSeconds: number
}

// ---------------------------------------------------------------------------
// US_EQUITY: Sun 20:05 ET -> Fri 20:00 ET, continuous through the week.
// Full-day holidays are removed; early closes end that date at the cutoff.
// ---------------------------------------------------------------------------

function hasEquityEveningSession(date: CivilDate): boolean {
  const weekday = weekdayOf(date)
  if (weekday === 6 || weekday === 5) return false
  if (isHolidayDate(date) || isHolidayDate(addDays(date, 1))) return false
  return getEarlyCloseSeconds(date) === null
}

function getEquityDayIntervals(date: CivilDate): DayInterval[] {
  const weekday = weekdayOf(date)
  if (weekday === 6 || isHolidayDate(date)) return []

  const earlyClose = getEarlyCloseSeconds(date)
  const intervals: DayInterval[] = []

  // Sunday opens the weekly session at 20:05; Mon-Thu reopen at 20:05 after a gap.
  if (weekday <= 4 && hasEquityEveningSession(date)) {
    intervals.push({ startSeconds: 20 * 3600 + 5 * 60, endSeconds: 24 * 3600 })
  }

  if (weekday >= 1) {
    // Daytime continues from the prior evening session. Friday (or the eve of a
    // holiday) closes at 20:00 unless an earlier cutoff is configured.
    const previousDate = addDays(date, -1)
    if (hasEquityEveningSession(previousDate)) {
      const nextDayIsHoliday = isHolidayDate(addDays(date, 1))
      const defaultClose = weekday === 5 || nextDayIsHoliday ? 20 * 3600 : 24 * 3600
      const endSeconds = earlyClose ?? defaultClose
      if (endSeconds > 0) intervals.push({ startSeconds: 0, endSeconds })
    }
  }

  return intervals
}

// ---------------------------------------------------------------------------
// US_INDEX: Sun 18:00 ET -> Fri 17:00 ET, with a daily 17:00-18:00 ET window.
// ---------------------------------------------------------------------------

function hasIndexEveningSession(date: CivilDate): boolean {
  const weekday = weekdayOf(date)
  if (weekday === 5 || weekday === 6) return false
  if (isHolidayDate(date) || isHolidayDate(addDays(date, 1))) return false
  return getEarlyCloseSeconds(date) === null
}

function getIndexDayIntervals(date: CivilDate): DayInterval[] {
  const weekday = weekdayOf(date)
  if (weekday === 6 || isHolidayDate(date)) return []

  const earlyClose = getEarlyCloseSeconds(date)
  const closeSeconds = earlyClose ?? 17 * 3600
  const intervals: DayInterval[] = []

  // Sunday opens the weekly session at 18:00; Mon-Thu reopen at 18:00 after a gap.
  if (weekday <= 4 && hasIndexEveningSession(date)) {
    intervals.push({ startSeconds: 18 * 3600, endSeconds: 24 * 3600 })
  }

  // Daytime continues from the prior evening session into the 17:00 close.
  if (weekday >= 1 && hasIndexEveningSession(addDays(date, -1))) {
    intervals.push({ startSeconds: 0, endSeconds: closeSeconds })
  }

  return intervals
}

interface ActiveRun {
  startMs: number
  endMs: number
}

function buildActiveRuns(profile: SessionProfile, nowMs: number): ActiveRun[] {
  const parts = getEtParts(nowMs)
  const today: CivilDate = { year: parts.year, month: parts.month, day: parts.day }
  const rawIntervals: ActiveRun[] = []

  for (let offset = -14; offset <= 30; offset += 1) {
    const date = addDays(today, offset)
    const dayIntervals =
      profile === 'US_INDEX' ? getIndexDayIntervals(date) : getEquityDayIntervals(date)
    for (const interval of dayIntervals) {
      rawIntervals.push({
        startMs: atEtSeconds(date, interval.startSeconds),
        endMs: atEtSeconds(date, interval.endSeconds),
      })
    }
  }

  rawIntervals.sort((a, b) => a.startMs - b.startMs)
  const runs: ActiveRun[] = []
  for (const interval of rawIntervals) {
    const previous = runs[runs.length - 1]
    if (previous && interval.startMs <= previous.endMs) {
      previous.endMs = Math.max(previous.endMs, interval.endMs)
    } else {
      runs.push({ ...interval })
    }
  }
  return runs
}

function makeStatus(
  profile: SessionProfile,
  status: SessionStatusKind,
  targetMs: number,
  lastExternalCloseMs: number,
  nowMs: number,
  isHoliday: boolean,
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
    isHoliday,
  }
}

function getProfileSessionStatus(
  profile: SessionProfile,
  nowMs: number,
  parts: EtParts,
): SessionStatus {
  const today: CivilDate = { year: parts.year, month: parts.month, day: parts.day }
  const isHoliday = isHolidayDate(today)
  const runs = buildActiveRuns(profile, nowMs)
  const activeIndex = runs.findIndex((run) => nowMs >= run.startMs && nowMs < run.endMs)

  if (activeIndex >= 0) {
    const active = runs[activeIndex]
    const previous = activeIndex > 0 ? runs[activeIndex - 1] : undefined
    return makeStatus(
      profile,
      'EXTERNAL_LIVE',
      active.endMs,
      previous ? previous.endMs : active.startMs,
      nowMs,
      isHoliday,
    )
  }

  const nextRun = runs.find((run) => run.startMs > nowMs)
  const previousRun = [...runs].reverse().find((run) => run.endMs <= nowMs)
  const targetMs = nextRun ? nextRun.startMs : nowMs
  const lastCloseMs = previousRun ? previousRun.endMs : targetMs
  return makeStatus(profile, 'OFF_HOURS_BAND', targetMs, lastCloseMs, nowMs, isHoliday)
}

/**
 * Exact US session status for the xyz oracle, evaluated in America/New_York
 * (DST-aware through Intl). Pass `nowMs` for deterministic calculations.
 */
export function getSessionStatus(profile: SessionProfileInput, nowMs: number = Date.now()): SessionStatus {
  const sessionProfile: SessionProfile = typeof profile === 'string' ? profile : profile.session
  const parts = getEtParts(nowMs)
  return getProfileSessionStatus(sessionProfile, nowMs, parts)
}

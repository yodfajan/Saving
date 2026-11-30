import { describe, expect, it } from 'vitest'
import { backupDue } from './backup'

const DAY = 86_400_000
const now = Date.UTC(2026, 10, 30)

describe('backupDue', () => {
  it('waits for a few records before the first reminder', () => {
    expect(backupDue({ recordsNow: 3, now })).toBeNull()
    expect(backupDue({ recordsNow: 10, now })).toBe('never')
  })

  it('reminds after 50 new records or 30 days with new records', () => {
    expect(backupDue({ lastAt: now - DAY, recordsNow: 80, recordsAtBackup: 30, now })).toBe('many')
    expect(backupDue({ lastAt: now - 31 * DAY, recordsNow: 31, recordsAtBackup: 30, now })).toBe('old')
    expect(backupDue({ lastAt: now - 31 * DAY, recordsNow: 30, recordsAtBackup: 30, now })).toBeNull()
    expect(backupDue({ lastAt: now - 5 * DAY, recordsNow: 40, recordsAtBackup: 30, now })).toBeNull()
  })

  it('stays quiet while snoozed', () => {
    expect(backupDue({ recordsNow: 100, snoozeUntil: now + DAY, now })).toBeNull()
    expect(backupDue({ recordsNow: 100, snoozeUntil: now - DAY, now })).toBe('never')
  })
})

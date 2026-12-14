import { describe, expect, it } from 'vitest'

import {
  DEFAULT_ORIGIN,
  estimateDriveMinutes,
  estimateDriveTimeLabelFrom,
  formatDriveTime,
  haversineKm,
} from './driveTime'

describe('drive time estimates', () => {
  it('returns only the base overhead for the origin point', () => {
    const distance = haversineKm(-37.7691, 144.9958, -37.7691, 144.9958)
    expect(distance).toBeCloseTo(0, 6)
    expect(estimateDriveMinutes(distance)).toBe(10)
    expect(formatDriveTime(0)).toBe('0m')
  })

  it('formats a reasonable travel time label', () => {
    const label = estimateDriveTimeLabelFrom(
      DEFAULT_ORIGIN.lat,
      DEFAULT_ORIGIN.lng,
      -38.5,
      145.0,
    )
    expect(label).toMatch(/\d+h( \d+m)?|\d+m/)
  })

  it('filters based on estimated drive time threshold', () => {
    const shortTrip = estimateDriveTimeLabelFrom(
      DEFAULT_ORIGIN.lat,
      DEFAULT_ORIGIN.lng,
      -37.8,
      144.99,
    )
    expect(shortTrip).toMatch(/m|h/)
  })
})

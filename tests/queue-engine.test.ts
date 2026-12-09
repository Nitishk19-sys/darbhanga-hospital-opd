import { describe, expect, it } from 'vitest';
import {
  calculatePatientEtaMinutes,
  calculateRollingAvgMinutes,
  parseQrOrReference,
} from '@/lib/queue-engine';

describe('Dynamic Rolling Average & Queue ETA Engine', () => {
  it('computes rolling average of last 3-5 valid completed consultations', () => {
    // [360s=6m, 480s=8m, 600s=10m, 420s=7m, 540s=9m] => mean = 8.0m
    const avg = calculateRollingAvgMinutes([360, 480, 600, 420, 540], 10);
    expect(avg).toBe(8.0);
  });

  it('ignores outlier durations below 60s or above 3600s and falls back cleanly', () => {
    expect(calculateRollingAvgMinutes([10, 5000], 9.5)).toBe(9.5);
    expect(calculateRollingAvgMinutes([], 7.5)).toBe(7.5);
  });

  it('computes ETA using (Patient Token - Current Serving Token) * Rolling Avg', () => {
    const eta = calculatePatientEtaMinutes({
      patientToken: 8,
      currentServingToken: 4,
      rollingAvgMinutes: 7.5,
    });
    expect(eta).toBe(30);
  });

  it('adds remaining pause minutes when queue is paused', () => {
    const futurePause = new Date(Date.now() + 10 * 60_000).toISOString();
    const eta = calculatePatientEtaMinutes({
      patientToken: 6,
      currentServingToken: 4,
      rollingAvgMinutes: 8,
      isPaused: true,
      pauseMinutes: 10,
      pauseUntilIso: futurePause,
    });
    expect(eta).toBeGreaterThanOrEqual(25);
    expect(eta).toBeLessThanOrEqual(27);
  });

  it('parses QR JSON payloads, reference strings, and UUIDs accurately', () => {
    expect(
      parseQrOrReference('{"reference_no":"DBH-2026-0106","appointment_id":"55555555-5555-4555-8555-555555555506"}')
    ).toEqual({
      referenceNo: 'DBH-2026-0106',
      appointmentId: '55555555-5555-4555-8555-555555555506',
    });
    expect(parseQrOrReference('dbh-2026-0105')).toEqual({ referenceNo: 'DBH-2026-0105' });
  });
});

import { describe, expect, it } from 'vitest';
import {
  CAPSULE_MAX_OFFSET_MS,
  CAPSULE_MIN_OFFSET_MS,
  formatCapsuleOpenAtLabel,
  isActiveTimeCapsule,
  parseLocalDateTimeToIso,
  toLocalDateTimeInputValue,
} from './time-capsule';

describe('time capsule validation and formatting', () => {
  const fixedNow = new Date(2026, 11, 15, 12, 0, 0, 0).getTime();

  it('requires a future local date/time between 1 minute and 365 days', () => {
    expect(parseLocalDateTimeToIso('', fixedNow)).toMatchObject({
      ok: false,
      reason: 'empty',
    });

    const tooSoon = toLocalDateTimeInputValue(fixedNow + 30 * 1000);
    expect(parseLocalDateTimeToIso(tooSoon, fixedNow)).toMatchObject({
      ok: false,
      reason: 'too-soon',
    });

    const validOneMin = toLocalDateTimeInputValue(
      fixedNow + CAPSULE_MIN_OFFSET_MS
    );
    const parsedMin = parseLocalDateTimeToIso(validOneMin, fixedNow);
    expect(parsedMin.ok).toBe(true);
    if (parsedMin.ok) {
      expect(parsedMin.iso).toBe(
        new Date(fixedNow + CAPSULE_MIN_OFFSET_MS).toISOString()
      );
    }

    const valid365Days = toLocalDateTimeInputValue(
      fixedNow + CAPSULE_MAX_OFFSET_MS
    );
    expect(parseLocalDateTimeToIso(valid365Days, fixedNow).ok).toBe(true);

    const tooFar = toLocalDateTimeInputValue(
      fixedNow + CAPSULE_MAX_OFFSET_MS + 60 * 1000
    );
    expect(parseLocalDateTimeToIso(tooFar, fixedNow)).toMatchObject({
      ok: false,
      reason: 'too-far',
    });

    expect(parseLocalDateTimeToIso('not-a-date', fixedNow)).toMatchObject({
      ok: false,
      reason: 'invalid',
    });
  });

  it('activates time-capsule badge only when hidden=true and capsuleOpenAt is valid', () => {
    expect(
      isActiveTimeCapsule({
        private: true,
        capsuleOpenAt: '2027-01-01T08:00:00.000Z',
      })
    ).toBe(true);

    expect(
      isActiveTimeCapsule({
        private: false,
        capsuleOpenAt: '2027-01-01T08:00:00.000Z',
      })
    ).toBe(false);

    expect(isActiveTimeCapsule({ private: true })).toBe(false);
    expect(
      isActiveTimeCapsule({ private: true, capsuleOpenAt: 'invalid' })
    ).toBe(false);
    expect(formatCapsuleOpenAtLabel('2027-01-01T08:00:00.000Z')).toContain(
      '2027年'
    );
  });
});

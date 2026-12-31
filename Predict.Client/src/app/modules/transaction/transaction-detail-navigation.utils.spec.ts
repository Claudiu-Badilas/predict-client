import { describe, expect, it } from 'vitest';
import {
  dateFromQuery,
  dateToQuery,
  groupDetailRange,
} from './transaction-detail-navigation.utils';

describe('transaction detail navigation', () => {
  it('uses inclusive group boundaries within the overview range', () => {
    const today = new Date(2026, 5, 15);
    expect(
      groupDetailRange(
        2025,
        2,
        new Date(2025, 2, 10),
        new Date(2025, 2, 20),
        today,
      ),
    ).toEqual({ from: '2025-03-10', to: '2025-03-20' });
    expect(groupDetailRange(2025, undefined, null, null, today)).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    });
    expect(groupDetailRange(2026, 5, null, null, today)).toEqual({
      from: '2026-06-01',
      to: '2026-06-15',
    });
    expect(
      groupDetailRange(2025, 2, new Date(2025, 3, 1), null, today),
    ).toBeNull();
  });
  it('round trips local dates and rejects invalid dates', () => {
    const date = new Date(2025, 2, 10);
    expect(dateFromQuery(dateToQuery(date))).toEqual(date);
    expect(dateFromQuery('2025-02-31')).toBeNull();
    expect(dateFromQuery('invalid')).toBeNull();
  });
});

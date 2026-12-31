import { dateToQuery } from '../../shared/financial-analytics/dashboard-date-query.utils';
export {
  dateFromQuery,
  dateToQuery,
} from '../../shared/financial-analytics/dashboard-date-query.utils';

export function groupDetailRange(
  year: number,
  monthIndex: number | undefined,
  rangeStart: Date | null,
  rangeEnd: Date | null,
  today: Date,
): { from: string; to: string } | null {
  const start = new Date(year, monthIndex ?? 0, 1);
  const end =
    monthIndex === undefined
      ? new Date(year, 11, 31)
      : new Date(year, monthIndex + 1, 0);
  const day = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const from = rangeStart
    ? new Date(Math.max(start.getTime(), day(rangeStart).getTime()))
    : start;
  const to = new Date(
    Math.min(
      end.getTime(),
      day(rangeEnd ?? today).getTime(),
      day(today).getTime(),
    ),
  );
  return from <= to ? { from: dateToQuery(from), to: dateToQuery(to) } : null;
}

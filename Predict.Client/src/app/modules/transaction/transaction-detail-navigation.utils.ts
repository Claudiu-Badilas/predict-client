export function dateToQuery(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dateFromQuery(value: string | null): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day);
  return year >= 1900 &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : null;
}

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

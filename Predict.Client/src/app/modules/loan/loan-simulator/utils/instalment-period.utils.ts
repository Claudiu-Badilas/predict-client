export function formatInstalmentPeriod(monthCount: number): string {
  const years = Math.floor(monthCount / 12);
  const months = monthCount % 12;
  return years > 0 ? `${years}y ${months}m` : `${months}m`;
}

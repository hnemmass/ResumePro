/** How dates read on a resume. The preview and the PDF both use this. */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

type DateRange = { start?: string; end?: string; current?: boolean };

/** Takes `2021` or `2021-03`, as the profile schema allows. */
export function formatDate(value: string): string {
  const [year, month] = value.split("-");
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

/** "Present" appears only when marked current, never because an end is unknown. */
export function formatDateRange({ start, end, current }: DateRange): string {
  const from = start ? formatDate(start) : "";
  const until = end ? formatDate(end) : "";

  return [from, current ? "Present" : until].filter(Boolean).join(" – ");
}

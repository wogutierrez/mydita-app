export function getCurrentMonthKey(isoOrDate = new Date()) {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "1970-01";
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${month}`;
}

export function getTodayDateKey(isoOrDate = new Date()) {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

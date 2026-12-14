// YYYY-MM-DD for the local calendar day. Unlike toISOString(), this doesn't
// convert to UTC, which in Melbourne shifts the date back a day.
export const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

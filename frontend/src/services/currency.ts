const tndFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

/** Formats stored amounts as Tunisian dinars without changing their value. */
export function formatTnd(amount: number): string {
  return Number.isFinite(amount) ? `${tndFormatter.format(amount)} TND` : '—';
}

const styles: Record<string, string> = {
  PENDING: "bg-turmeric/30 text-ink",
  CONFIRMED: "bg-green-100 text-green-800",
  CHECKED_IN: "bg-saffron/20 text-saffron-dark",
  CHECKED_OUT: "bg-stone-200 text-stone-700",
  CANCELLED: "bg-dusk/10 text-dusk",
  UNPAID: "bg-turmeric/30 text-ink",
  PAY_AT_PROPERTY: "bg-cream text-ink",
  PAID: "bg-green-100 text-green-800",
  REFUNDED: "bg-stone-200 text-stone-700",
};

export function StatusChip({ value }: { value: string }) {
  return <span className={`chip ${styles[value] ?? "bg-cream"}`}>{value.replace(/_/g, " ").toLowerCase()}</span>;
}

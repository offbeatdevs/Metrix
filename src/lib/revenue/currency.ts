/** The currency a brand's deals are shown in when the upload doesn't say: INR for India, else USD. */
export function defaultCurrency(country: string | null | undefined): string {
  return (country ?? "").toUpperCase() === "IN" ? "INR" : "USD";
}

/**
 * Who sells ResumePro, as Paddle's website review asks the Terms to say: the
 * sole proprietor's legal name. Billing Watchdog's pages name the same seller.
 * The pages, the footer and the tests all read from here.
 */
export const SELLER = {
  name: "Hamza Nemmassi",
  place: "El Hajeb, Morocco",
} as const;

export const CONTACT_EMAIL = "resumepro_services@outlook.com";

/** Shown on the Terms and Refunds pages. Change it with any edit to either. */
export const LEGAL_UPDATED = "25 December 2026";

/** The full refund window, in days, from any payment. */
export const REFUND_DAYS = 14;

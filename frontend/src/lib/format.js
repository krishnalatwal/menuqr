/** Format an integer paise amount as rupees, e.g. 24900 -> ₹249. */
export function formatPaise(paise) {
  const rupees = (paise || 0) / 100;
  const text = Number.isInteger(rupees)
    ? rupees.toLocaleString("en-IN")
    : rupees.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return `₹${text}`;
}

/** Parse a rupees string/number from a form field into integer paise. */
export function rupeesToPaise(value) {
  const n = parseFloat(String(value).replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export const VEG_LABELS = {
  veg: "Veg",
  "non-veg": "Non-veg",
  egg: "Egg",
};

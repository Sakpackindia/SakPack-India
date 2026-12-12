// What a phone box keeps while the shopper types or pastes: at most 10 digits,
// with a pasted "+91" or leading 0 dropped.
export function tenDigits(value) {
  return String(value)
    .replace(/^\s*\+91/, "")
    .replace(/\D/g, "")
    .replace(/^0(?=\d{10})/, "")
    .slice(0, 10);
}

export const isIndianMobile = (value) => /^[6-9]\d{9}$/.test(value);

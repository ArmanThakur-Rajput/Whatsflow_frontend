/** Last 10 digits of a phone number (drops +91 / 0 / spaces / dashes). */
export const last10 = (v?: string | null): string =>
  String(v ?? '').replace(/\D/g, '').slice(-10);

/** "98765 43210" style display for a 10-digit number, otherwise the raw value. */
export const prettyPhone = (v?: string | null): string => {
  const raw = String(v ?? '').trim();
  const d = last10(raw);
  if (d.length === 10 && raw.replace(/\D/g, '').length <= 12) {
    const prefix = raw.startsWith('+') ? '+91 ' : '';
    return `${prefix}${d.slice(0, 5)} ${d.slice(5)}`;
  }
  return raw;
};

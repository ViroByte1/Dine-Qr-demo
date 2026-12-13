export function validatePhoneNumber(
  raw: string,
  required = false
): string | null {
  const value = raw.trim();
  if (!value) {
    return required ? "Phone number is required." : null;
  }

  if (!/^[+\d\s()-]+$/.test(value)) {
    return "Use only digits, spaces, +, -, or parentheses.";
  }

  const digits = value.replace(/\D/g, "");

  if (digits.length < 10 || digits.length > 15) {
    return "Enter a valid phone number with country code, e.g. +1 212 555 0147 (10–15 digits).";
  }

  return null;
}

export function validateEmailAddress(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Email address is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return "Enter a valid email address (e.g. name@restaurant.com).";
  }
  return null;
}

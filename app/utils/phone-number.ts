const PHONE_NUMBER_PATTERN = /^(?:\d{10}|\+[1-9]\d{6,14})$/;

export function isValidPhoneNumber(value: string): boolean {
  const normalized = value.trim().replace(/[\s()-]/g, "");
  return PHONE_NUMBER_PATTERN.test(normalized);
}

export const PHONE_NUMBER_VALIDATION_MESSAGE
  = "Enter a 10-digit local number or an international number with + and its country code.";

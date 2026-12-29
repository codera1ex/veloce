export function codePointLength(value: string): number {
  return Array.from(value).length;
}

/** Browser maxlength counts UTF-16 code units, not characters. Keep the server limit authoritative. */
export function setCodePointLimit(input: HTMLInputElement, max: number, min = 0): void {
  const length = codePointLength(input.value);
  input.setCustomValidity(length > max
    ? `Use no more than ${max} characters.`
    : length > 0 && length < min ? `Use at least ${min} characters.` : '');
}

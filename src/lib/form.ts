export function field(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export function numberField(formData: FormData, key: string, fallback = 0): number {
  const parsed = Number(field(formData, key));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function isPhone(value: string): boolean {
  return /^\d{10}$/.test(value);
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

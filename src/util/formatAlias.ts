export function formatAlias(alias: string | null | undefined): string {
  const value = alias?.trim();
  return value ? `@${value}` : "";
}

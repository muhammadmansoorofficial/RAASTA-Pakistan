export function safeExternalUrl(url: string | null | undefined): string {
  if (!url) return '#';
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed external URLs
  }
  return '#';
}

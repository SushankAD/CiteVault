const lifetimeMs = 60 * 60 * 1000;

export function secondsLeft(createdAt: string, now: number): number {
  const expiresAt = Date.parse(createdAt) + lifetimeMs;
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

export function formatRemaining(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${remainder}`;
}

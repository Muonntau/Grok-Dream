const memory = new Map<string, number>();

export function rememberBest(id: string, score: number): number {
  let prev = memory.get(id) ?? 0;
  try {
    const stored = Number(localStorage.getItem('grok-dream:' + id) || 0);
    if (Number.isFinite(stored)) prev = Math.max(prev, stored);
    if (score > prev) localStorage.setItem('grok-dream:' + id, String(Math.floor(score)));
  } catch {
    /* storage unavailable */
  }
  const best = Math.max(prev, score);
  memory.set(id, best);
  return best;
}

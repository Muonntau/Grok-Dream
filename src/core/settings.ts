export type Tier = 'high' | 'gentle' | 'still';

export const dream = {
  tier: 'gentle' as Tier,
  software: false,
  reduced: false,
};

export function motionScale(): number {
  if (dream.tier === 'still' || dream.reduced) return 0;
  if (dream.tier === 'gentle') return 0.55;
  return 1;
}

export function loadTier(software: boolean): Tier {
  dream.software = software;
  dream.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (dream.reduced) {
    dream.tier = 'still';
    return dream.tier;
  }
  try {
    const saved = localStorage.getItem('grok-dream:tier');
    if (saved === 'high' || saved === 'gentle' || saved === 'still') {
      dream.tier = saved;
      return dream.tier;
    }
  } catch {
    /* private mode */
  }
  dream.tier = software ? 'gentle' : 'high';
  return dream.tier;
}

export function setTier(tier: Tier) {
  dream.tier = tier;
  try {
    localStorage.setItem('grok-dream:tier', tier);
  } catch {
    /* private mode */
  }
}

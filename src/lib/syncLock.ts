const activeSyncMap = new Map<string, Promise<unknown>>();
const cooldownUntilMap = new Map<string, number>();

export function isOrderSyncInFlight(orderId: string): boolean {
  const key = orderId.trim();
  if (!key) return false;
  return activeSyncMap.has(key);
}

export function runExclusiveOrderSync<T>(
  orderId: string,
  fn: () => Promise<T>,
  minGapMs = 3000
): Promise<T | null> {
  const key = orderId.trim();
  if (!key) return Promise.resolve(null);

  if (activeSyncMap.has(key)) {
    return Promise.resolve(null);
  }

  const now = Date.now();
  const cooldownUntil = cooldownUntilMap.get(key) || 0;
  if (minGapMs > 0 && now < cooldownUntil) {
    return Promise.resolve(null);
  }

  const task = fn().finally(() => {
    activeSyncMap.delete(key);
    cooldownUntilMap.set(key, Date.now() + Math.max(500, minGapMs));
  });

  activeSyncMap.set(key, task);
  return task;
}

// UI-only contract. Entitlements and authoritative balances must come from Step 4.2.
export function itemState({ access = 'development', owned = false, equipped = false, price = null, locked = false } = {}) {
  if (locked) return 'locked';
  if (equipped && (owned || access === 'development' || price === 0)) return 'equipped';
  if (owned) return 'owned';
  if (access === 'development' || price === 0) return 'free';
  if (Number.isSafeInteger(price) && price > 0) return 'buy';
  return 'locked';
}
export function purchaseReadiness({ price, balance, connected = false, fixture = false }) {
  if (!Number.isSafeInteger(price) || price < 0) return 'unavailable';
  if (!connected || fixture || !Number.isSafeInteger(balance) || balance < 0) return 'unavailable';
  return balance < price ? 'insufficient' : 'confirm';
}

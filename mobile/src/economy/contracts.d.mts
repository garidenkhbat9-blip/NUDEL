export type OwnershipState = 'free' | 'owned' | 'equipped' | 'buy' | 'locked';
export type EconomyOffer = { itemId: string; kind: 'character' | 'outfit'; access: 'development' | 'catalog'; owned: boolean; price: number | null; locked?: boolean };
export type Wallet = { balance: number | null; connected: boolean; fixture: boolean };
export function itemState(value?: Partial<Pick<EconomyOffer, 'access' | 'owned' | 'price' | 'locked'>> & { equipped?: boolean }): OwnershipState;
export function purchaseReadiness(value: Wallet & { price: number | null }): 'unavailable' | 'insufficient' | 'confirm';

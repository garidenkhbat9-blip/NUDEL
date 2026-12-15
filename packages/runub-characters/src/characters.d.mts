export declare const options: {
    readonly costume: readonly ["runner", "hoodie", "armor", "jacket", "suit", "ninja", "skirt", "captain"];
    readonly headwear: readonly ["none", "cap", "beanie", "helmet", "bunny", "cat", "fox", "robot", "crown", "headband", "sun"];
    readonly hair: readonly ["none", "short", "spiky", "bob", "swept", "puff", "buns", "ponytail"];
    readonly face: readonly ["smile", "cool", "sleepy", "happy", "wink", "wow"];
    readonly accessory: readonly ["none", "headphones", "glasses", "visor", "scarf", "cape", "tail", "wings"];
};
export type Costume = typeof options.costume[number];
export type Headwear = typeof options.headwear[number];
export type Hair = typeof options.hair[number];
export type Face = typeof options.face[number];
export type Accessory = typeof options.accessory[number];
export type Motion = 'idle' | 'walk' | 'run' | 'celebrate';
export interface AvatarConfig {
    id: string;
    name: string;
    emoji: string;
    tagline: string;
    shirt: string;
    pants: string;
    shoes: string;
    skin: string;
    hairColor: string;
    accent: string;
    costume: Costume;
    headwear: Headwear;
    hair: Hair;
    face: Face;
    accessory: Accessory;
    backpack: boolean;
    headScale: number;
    bodyScale: number;
    legScale: number;
}
export declare const presets: AvatarConfig[];
export declare const namedSwatches: string[];
export declare const skinSwatches: string[];
export declare const palettes: {
    name: string;
    colors: string[];
}[];
export declare function cloneAvatar(a: AvatarConfig): AvatarConfig;
export declare function safeAvatar(candidate: unknown): AvatarConfig | null;

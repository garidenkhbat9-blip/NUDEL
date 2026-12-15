export const options = {
    costume: ['runner', 'hoodie', 'armor', 'jacket', 'suit', 'ninja', 'skirt', 'captain'],
    headwear: ['none', 'cap', 'beanie', 'helmet', 'bunny', 'cat', 'fox', 'robot', 'crown', 'headband', 'sun'],
    hair: ['none', 'short', 'spiky', 'bob', 'swept', 'puff', 'buns', 'ponytail'],
    face: ['smile', 'cool', 'sleepy', 'happy', 'wink', 'wow'],
    accessory: ['none', 'headphones', 'glasses', 'visor', 'scarf', 'cape', 'tail', 'wings'],
};
const base = {
    id: 'city', name: 'City Runner', emoji: '⚡', tagline: 'Big kicks. Bigger city energy.',
    shirt: '#397bfa', pants: '#253658', shoes: '#ff755e', skin: '#c98960', hairColor: '#302844', accent: '#c5fa65',
    costume: 'runner', headwear: 'headband', hair: 'ponytail', face: 'wink', accessory: 'none',
    backpack: false, headScale: 1.14, bodyScale: 1, legScale: .9,
};
export const presets = [
    { ...base },
    { ...base, id: 'starlight', name: 'Star Scout', emoji: '✦', tagline: 'A little royal. A lot of sparkle.', shirt: '#9770eb', pants: '#513c85', shoes: '#ffcf63', skin: '#f0bd98', hairColor: '#49335f', accent: '#ffe49b', costume: 'skirt', headwear: 'crown', hair: 'buns', face: 'wow', accessory: 'cape' },
    { ...base, id: 'mint', name: 'Mint Explorer', emoji: '🌿', tagline: 'Pocket snacks. Endless side quests.', shirt: '#39b797', pants: '#304d57', shoes: '#ffba70', skin: '#a76a48', hairColor: '#342f38', accent: '#d2f58a', costume: 'jacket', headwear: 'cap', hair: 'swept', face: 'smile', backpack: true },
    { ...base, id: 'ninja', name: 'Neo Ninja', emoji: '🥷', tagline: 'Quiet steps. Electric moves.', shirt: '#30314f', pants: '#22283c', shoes: '#7463cf', skin: '#e2a578', hairColor: '#29263f', accent: '#64f2dc', costume: 'ninja', headwear: 'headband', hair: 'spiky', face: 'wink', accessory: 'scarf' },
    { ...base, id: 'sunny', name: 'Sunny Dash', emoji: '☀', tagline: 'Your daily dose of let’s go!', shirt: '#ffba3b', pants: '#e16c47', shoes: '#fff2ce', skin: '#b87850', hairColor: '#683c30', accent: '#fff0a4', headwear: 'sun', hair: 'puff', face: 'happy', accessory: 'none' },
    { ...base, id: 'bunny', name: 'Bunny Beats', emoji: '🐰', tagline: 'Soft ears. Loud playlist.', shirt: '#f17bb3', pants: '#7b59b0', shoes: '#fff0f6', skin: '#f1c5a1', hairColor: '#78457b', accent: '#9ceee9', costume: 'hoodie', headwear: 'bunny', hair: 'bob', face: 'happy', accessory: 'headphones', headScale: 1.18 },
    { ...base, id: 'fox', name: 'Fox Sprint', emoji: '🦊', tagline: 'Fast feet. A mischievous streak.', shirt: '#f58c43', pants: '#45416c', shoes: '#ffe4ba', skin: '#ecc19c', hairColor: '#754339', accent: '#fff2d3', costume: 'hoodie', headwear: 'fox', hair: 'swept', face: 'wink', accessory: 'tail' },
    { ...base, id: 'robo', name: 'Byte Bot', emoji: '🤖', tagline: '100% charged. 200% adorable.', shirt: '#54cbd1', pants: '#305b80', shoes: '#294461', skin: '#aed8e1', hairColor: '#304661', accent: '#d8ff8c', costume: 'armor', headwear: 'robot', hair: 'none', face: 'happy', accessory: 'none', bodyScale: 1.08, legScale: .82 },
    { ...base, id: 'cosmo', name: 'Cosmo Kid', emoji: '🚀', tagline: 'Small astronaut. Cosmic ambition.', shirt: '#e4eafd', pants: '#7b88cc', shoes: '#ff9775', skin: '#bd855d', hairColor: '#443650', accent: '#a9f5e4', costume: 'suit', headwear: 'helmet', hair: 'short', face: 'wow', backpack: true, accessory: 'none' },
    { ...base, id: 'pixel', name: 'Pixel Pop', emoji: '🎮', tagline: 'Main character. Maximum volume.', shirt: '#a77af5', pants: '#39365d', shoes: '#baf672', skin: '#e2a477', hairColor: '#ec69b2', accent: '#c0fa70', costume: 'jacket', headwear: 'beanie', hair: 'bob', face: 'cool', accessory: 'headphones' },
    { ...base, id: 'cloud', name: 'Cloud Walker', emoji: '☁', tagline: 'Head in the clouds. Feet on a mission.', shirt: '#e8f2ff', pants: '#829ed5', shoes: '#b8d8fc', skin: '#986044', hairColor: '#f4edff', accent: '#bcb0f1', costume: 'hoodie', headwear: 'none', hair: 'puff', face: 'sleepy', accessory: 'wings', headScale: 1.2, bodyScale: 1.06 },
    { ...base, id: 'captain', name: 'Run Captain', emoji: '★', tagline: 'Tiny captain. Legendary entrance.', shirt: '#e95e72', pants: '#323959', shoes: '#ffcb61', skin: '#87553f', hairColor: '#332a3c', accent: '#ffe194', costume: 'captain', headwear: 'cap', hair: 'short', face: 'smile', accessory: 'cape' },
];
export const namedSwatches = ['#397bfa', '#9770eb', '#39b797', '#ffba3b', '#f17bb3', '#f58c43', '#54cbd1', '#e95e72', '#e4eafd', '#c5fa65', '#253658', '#fff2d3', '#ec69b2', '#64f2dc', '#78457b', '#bcb0f1'];
export const skinSwatches = ['#f7d7b9', '#f0bd98', '#e2a578', '#c98960', '#b87850', '#986044', '#87553f', '#634333'];
export const palettes = [
    { name: 'Arcade', colors: ['#9770eb', '#39365d', '#c5fa65', '#ec69b2'] },
    { name: 'Sorbet', colors: ['#f17bb3', '#7b59b0', '#fff2d3', '#9ceee9'] },
    { name: 'Lagoon', colors: ['#39b797', '#253658', '#ffba70', '#d2f58a'] },
    { name: 'Sunset', colors: ['#f58c43', '#45416c', '#fff2d3', '#ffba3b'] },
];
export function cloneAvatar(a) { return { ...a }; }
export function safeAvatar(candidate) {
    if (!candidate || typeof candidate !== 'object')
        return null;
    const o = candidate;
    if (typeof o.name !== 'string')
        return null;
    const copy = { ...base };
    for (const key of ['shirt', 'pants', 'shoes', 'skin', 'hairColor', 'accent']) {
        if (typeof o[key] !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(o[key]))
            return null;
        copy[key] = o[key];
    }
    for (const key of ['id', 'name', 'emoji', 'tagline'])
        if (typeof o[key] === 'string')
            copy[key] = o[key].slice(0, key === 'tagline' ? 100 : 32);
    for (const key of Object.keys(options)) {
        const value = o[key];
        if (typeof value === 'string' && options[key].includes(value))
            Object.assign(copy, { [key]: value });
    }
    if (!o.accessory)
        copy.accessory = 'none';
    for (const [key, max] of [['headScale', 1.3], ['bodyScale', 1.4], ['legScale', 1.3]]) {
        const n = Number(o[key]);
        copy[key] = Number.isFinite(n) ? Math.max(.8, Math.min(max, n)) : base[key];
    }
    copy.backpack = o.backpack === true;
    return copy;
}

// Avatares de los peloteros dibujados con código (sin fotos de terceros): un retrato ilustrado semirrealista con la
// gorra del equipo y su logo, la camiseta en sus colores y rasgos propios de cada pelotero. Los rasgos guardados en la
// base (tabla player_avatars, /api/v2/avatars) mandan; si no hay, salen fijos de su id (siempre el mismo dibujo).

export type Beard = 'none' | 'stubble' | 'goatee' | 'full' | 'mustache';

export interface AvatarTraits {
    /** Tono de piel (0 claro … 5 oscuro) */
    skin: number;
    /** Color del pelo y la barba (0 negro … 3 claro) */
    hair: number;
    beard: Beard;
    /** Ancho de la cara (0 angosta … 2 ancha) */
    face: number;
    eyes: number;
    brows: number;
    nose: number;
    mouth: number;
    glasses?: boolean;
}

const SKIN = ['#f1cfae', '#deae86', '#c48c62', '#a26d47', '#7c4f33', '#573522'];
const HAIR = ['#17110e', '#332116', '#523621', '#9a7243'];
const IRIS = ['#3b2414', '#4a2d18', '#2a1a10'];
const BEARDS: Beard[] = ['none', 'stubble', 'goatee', 'full', 'mustache'];

/** Generador fijo por id (mulberry32): el mismo pelotero siempre sale igual */
const seeded = (seed: number) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

const pickWeighted = <T,>(random: () => number, options: [T, number][]) => {
    const total = options.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = random() * total;
    for (const [value, weight] of options) {
        roll -= weight;
        if (roll <= 0) return value;
    }
    return options[options.length - 1][0];
};

/** Rasgos de un pelotero: los guardados o, si no hay, unos fijos sacados de su id */
export const traitsFor = (personId: number | null | undefined, stored?: Partial<AvatarTraits> | null): AvatarTraits => {
    const random = seeded((personId ?? 0) * 2654435761);
    const base: AvatarTraits = {
        skin: pickWeighted(random, [[1, 1], [2, 3], [3, 4], [4, 3], [5, 2]]),
        hair: pickWeighted(random, [[0, 7], [1, 3], [2, 1]]),
        beard: pickWeighted<Beard>(random, [['none', 4], ['stubble', 2], ['goatee', 1.5], ['full', 1.5], ['mustache', 1]]),
        face: Math.floor(random() * 3),
        eyes: Math.floor(random() * 3),
        brows: Math.floor(random() * 3),
        nose: Math.floor(random() * 3),
        mouth: Math.floor(random() * 3)
    };
    return { ...base, ...(stored ?? {}) };
};

const HEX = /^#[0-9a-f]{6}$/i;
const safeColor = (value: string | null | undefined, fallback: string) => (value && HEX.test(value) ? value : fallback);

/** Un color más oscuro (amount < 0) o más claro (amount > 0) */
export const shade = (hex: string, amount: number) => {
    const value = parseInt(hex.slice(1), 16);
    const channel = (shift: number) => {
        const c = (value >> shift) & 255;
        const next = amount < 0 ? c * (1 + amount) : c + (255 - c) * amount;
        return Math.max(0, Math.min(255, Math.round(next)));
    };
    return `#${[channel(16), channel(8), channel(0)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

const luminance = (hex: string) => {
    const value = parseInt(hex.slice(1), 16);
    return (0.299 * ((value >> 16) & 255) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255;
};

export interface AvatarDraw {
    traits: AvatarTraits;
    /** Color principal del equipo (gorra y camiseta) */
    color?: string | null;
    /** Segundo color (ribete del cuello, botón de la gorra, número) */
    color2?: string | null;
    /** Logo del equipo para la gorra (solo direcciones https; en canvas se omite) */
    logo?: string | null;
    /** Número de la camiseta */
    number?: string | null;
}

/** El avatar como SVG (100×100) para pintarlo en la página o en un canvas */
export const avatarSvg = ({ traits, color, color2, logo, number }: AvatarDraw) => {
    const team = safeColor(color, '#64748b');
    const trim = safeColor(color2, luminance(team) > 0.75 ? '#14151a' : '#ffffff');
    const skinIndex = Math.max(0, Math.min(5, traits.skin));
    const skin = SKIN[skinIndex];
    const light = shade(skin, 0.16);
    const dark = shade(skin, -0.2);
    const deep = shade(skin, -0.38);
    const hairIndex = Math.max(0, Math.min(3, traits.hair));
    const hair = HAIR[hairIndex];
    const lip = shade(skin, -0.3);
    const iris = IRIS[traits.eyes] ?? IRIS[0];
    // Los gradientes van con nombre propio por combinación (varios avatares en la misma página no se pisan)
    const id = `av${skinIndex}${hairIndex}${team.slice(1)}${trim.slice(1)}`;
    const w = [17.2, 18.2, 19.2][traits.face] ?? 18.2;
    const L = 50 - w;
    const R = 50 + w;
    const p: string[] = [];

    p.push(`<defs>
<radialGradient id="${id}f" cx="42%" cy="40%" r="62%"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${skin}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
<linearGradient id="${id}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset="0.45" stop-color="${dark}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
<linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(team, 0.22)}"/><stop offset="0.6" stop-color="${team}"/><stop offset="1" stop-color="${shade(team, -0.18)}"/></linearGradient>
<linearGradient id="${id}j" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shade(team, -0.22)}"/><stop offset="0.35" stop-color="${team}"/><stop offset="0.6" stop-color="${shade(team, 0.1)}"/><stop offset="1" stop-color="${shade(team, -0.25)}"/></linearGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hair}" stop-opacity="0.55"/><stop offset="1" stop-color="${hair}"/></linearGradient>
<clipPath id="${id}k"><path d="M${L - 1.6} 44 C${L - 1.6} 18 ${R + 1.6} 18 ${R + 1.6} 44 Z"/></clipPath>
<pattern id="${id}s" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><circle cx="0.5" cy="0.6" r="0.32" fill="${hair}"/><circle cx="1.25" cy="1.35" r="0.28" fill="${hair}"/></pattern>
</defs>`);

    // Camiseta con hombros, costuras, botones y número
    p.push(`<path d="M2 100 C3 86 15 79.5 34 77.5 L66 77.5 C85 79.5 97 86 98 100 Z" fill="url(#${id}j)"/>`);
    p.push(`<path d="M22 81 C25 88 26 94 25 100 M78 81 C75 88 74 94 75 100" fill="none" stroke="#000" stroke-opacity="0.12" stroke-width="0.6"/>`);
    p.push(`<path d="M39 77.6 L50 92 L61 77.6" fill="none" stroke="${trim}" stroke-width="2.6" stroke-linejoin="round"/>`);
    p.push(`<path d="M50 92 L50 100" stroke="${trim}" stroke-width="0.8"/><circle cx="52" cy="95.5" r="0.75" fill="${trim}"/>`);
    if (number && /^\d{1,2}$/.test(number)) {
        p.push(`<text x="66" y="94" font-family="Outfit, Arial, sans-serif" font-weight="800" font-size="9.5" text-anchor="middle" fill="${trim}">${number}</text>`);
    }
    // Cuello con sombra bajo la quijada
    p.push(`<path d="M41 64 L41.5 79 L50 91 L58.5 79 L59 64 Z" fill="url(#${id}n)"/>`);
    p.push(`<path d="M41.5 77 Q50 81.5 58.5 77" fill="none" stroke="${deep}" stroke-opacity="0.35" stroke-width="0.7"/>`);

    // Orejas
    for (const side of [-1, 1]) {
        const x = 50 + side * (w + 0.4);
        p.push(`<path d="M${x} 49 C${x + side * 4.4} 48 ${x + side * 4.8} 55 ${x + side * 3.4} 58.5 C${x + side * 2.4} 61 ${x + side * 0.6} 60.6 ${x - side * 0.6} 59 Z" fill="${skin}"/>`);
        p.push(`<path d="M${x + side * 1.2} 51 C${x + side * 3.2} 51 ${x + side * 3.2} 55.5 ${x + side * 1.8} 57.4" fill="none" stroke="${deep}" stroke-opacity="0.55" stroke-width="0.8" stroke-linecap="round"/>`);
    }

    // Cara (frente, pómulos, quijada y barbilla)
    p.push(`<path d="M${L} 40 C${L - 0.4} 52 ${L + 2.2} 64 ${L + 7.5} 71.5 C${L + 11} 76 46 79.2 50 79.2 C54 79.2 ${R - 11} 76 ${R - 7.5} 71.5 C${R - 2.2} 64 ${R + 0.4} 52 ${R} 40 Z" fill="url(#${id}f)"/>`);
    // Sombras: bajo los pómulos, a los lados y luz en la barbilla
    p.push(`<path d="M${L + 2} 58 C${L + 4} 64 ${L + 7} 69 ${L + 10} 71 C${L + 6} 66 ${L + 4.5} 61 ${L + 2} 58 Z M${R - 2} 58 C${R - 4} 64 ${R - 7} 69 ${R - 10} 71 C${R - 6} 66 ${R - 4.5} 61 ${R - 2} 58 Z" fill="${deep}" opacity="0.18"/>`);
    p.push(`<ellipse cx="50" cy="75.4" rx="4" ry="1.8" fill="${light}" opacity="0.45"/>`);

    // Barba (con textura)
    const jaw = `M${L + 0.6} 55 C${L + 1.4} 66 ${L + 7.5} 73 ${L + 11} 76.2 C46 79.6 54 79.6 ${R - 11} 76.2 C${R - 7.5} 73 ${R - 1.4} 66 ${R - 0.6} 55 C${R - 2.4} 62.5 ${R - 7} 66.4 56.5 67.6 Q50 69.2 43.5 67.6 C${L + 7} 66.4 ${L + 2.4} 62.5 ${L + 0.6} 55 Z`;
    const mustache = `<path d="M43.2 64.4 C45 62.2 48 62.4 50 63.3 C52 62.4 55 62.2 56.8 64.4 C54.5 64 52.5 64.6 50 64.8 C47.5 64.6 45.5 64 43.2 64.4 Z" fill="${hair}"/>`;
    if (traits.beard === 'full') p.push(`<path d="${jaw}" fill="url(#${id}b)"/>`, `<path d="${jaw}" fill="url(#${id}s)" opacity="0.6"/>`, mustache);
    if (traits.beard === 'stubble') p.push(`<path d="${jaw}" fill="url(#${id}s)" opacity="0.55"/>`, `<path d="M43.2 64.4 C46 62.8 54 62.8 56.8 64.4 C54 64.6 46 64.6 43.2 64.4 Z" fill="url(#${id}s)" opacity="0.55"/>`);
    if (traits.beard === 'goatee') p.push(`<path d="M45 68.6 C45.5 74 48 77.6 50 77.6 C52 77.6 54.5 74 55 68.6 Q50 70.2 45 68.6 Z" fill="url(#${id}b)"/>`, mustache);
    if (traits.beard === 'mustache') p.push(mustache);

    // Pliegues de la boca y surco nasolabial
    p.push(`<path d="M44.2 59.6 Q42.4 63 43.4 66.2 M55.8 59.6 Q57.6 63 56.6 66.2" fill="none" stroke="${deep}" stroke-opacity="0.28" stroke-width="0.7" stroke-linecap="round"/>`);

    // Ojos: ojera, blanco, iris, pupila, brillo y párpado
    for (const side of [-1, 1]) {
        const x = 50 + side * 7.2;
        const open = traits.eyes === 2 ? 1.55 : 1.95;
        p.push(`<path d="M${x - 3.6} 55.6 Q${x} 58 ${x + 3.6} 55.6" fill="none" stroke="${deep}" stroke-opacity="0.25" stroke-width="0.8"/>`);
        p.push(`<path d="M${x - 3.4} 54 Q${x} ${54 - open * 1.5} ${x + 3.4} 54 Q${x} ${54 + open} ${x - 3.4} 54 Z" fill="#f4f1ec"/>`);
        p.push(`<circle cx="${x + side * -0.2}" cy="53.9" r="1.75" fill="${iris}"/><circle cx="${x + side * -0.2}" cy="53.9" r="0.85" fill="#0c0806"/><circle cx="${x + 0.45}" cy="53.3" r="0.45" fill="#fff"/>`);
        p.push(`<path d="M${x - 3.6} 54.1 Q${x} ${53.7 - open * 1.6} ${x + 3.6} 54.1" fill="none" stroke="#1a110c" stroke-width="0.95" stroke-linecap="round"/>`);
        p.push(`<path d="M${x - 3} ${52.4 - open * 0.6} Q${x} ${51.2 - open * 0.6} ${x + 3} ${52.4 - open * 0.6}" fill="none" stroke="${deep}" stroke-opacity="0.35" stroke-width="0.6"/>`);
    }
    // Cejas (con forma, no una línea)
    const lift = [-0.7, 0, 0.8][traits.brows] ?? 0;
    const thick = [1.2, 1.6, 2.1][traits.brows] ?? 1.6;
    for (const side of [-1, 1]) {
        const inner = 50 + side * 3.2;
        const outer = 50 + side * 11.2;
        p.push(`<path d="M${inner} ${49.6 + lift * 0.3} Q${50 + side * 7} ${47.2 - lift} ${outer} ${49 + lift} Q${50 + side * 7} ${47.2 - lift + thick} ${inner} ${49.6 + lift * 0.3 + thick * 0.8} Z" fill="${hair}"/>`);
    }
    if (traits.glasses) p.push(`<g fill="none" stroke="#1d140f" stroke-width="0.85"><rect x="39.4" y="50.6" width="8.4" height="6.4" rx="2.4"/><rect x="52.2" y="50.6" width="8.4" height="6.4" rx="2.4"/><path d="M47.8 53.2 Q50 52.2 52.2 53.2"/></g>`);

    // Nariz: puente, punta con luz y fosas
    const tip = [0, 0.7, -0.5][traits.nose] ?? 0;
    const wide = [3.4, 4.2, 3.8][traits.nose] ?? 3.6;
    p.push(`<path d="M48.6 51 C48.4 54 47.6 57 ${50 - wide} ${59.6 + tip}" fill="none" stroke="${deep}" stroke-opacity="0.35" stroke-width="0.8" stroke-linecap="round"/>`);
    p.push(`<path d="M${50 - wide} ${59.6 + tip} C${50 - wide - 0.8} ${61.4 + tip} ${50 - wide + 1.4} ${62.4 + tip} 50 ${61.8 + tip} C${50 + wide - 1.4} ${62.4 + tip} ${50 + wide + 0.8} ${61.4 + tip} ${50 + wide} ${59.6 + tip}" fill="none" stroke="${deep}" stroke-opacity="0.6" stroke-width="0.85" stroke-linecap="round"/>`);
    p.push(`<ellipse cx="${50 - wide * 0.45}" cy="${61 + tip}" rx="0.9" ry="0.5" fill="#1a0e09" opacity="0.55"/><ellipse cx="${50 + wide * 0.45}" cy="${61 + tip}" rx="0.9" ry="0.5" fill="#1a0e09" opacity="0.55"/>`);
    p.push(`<ellipse cx="50" cy="${59.2 + tip}" rx="1.4" ry="1" fill="${light}" opacity="0.55"/>`);

    // Boca: labio de arriba, de abajo con luz, y la línea
    const smile = [0.9, 1.8, 0.2][traits.mouth] ?? 0.9;
    if (traits.beard !== 'full' && traits.beard !== 'goatee' && traits.beard !== 'mustache') p.push(`<path d="M44.4 65.2 Q47 63.8 50 64.6 Q53 63.8 55.6 65.2 Q50 65.8 44.4 65.2 Z" fill="${lip}"/>`);
    p.push(`<path d="M44.6 65.3 Q50 ${66.4 + smile} 55.4 65.3 Q50 ${69.6 + smile * 0.5} 44.6 65.3 Z" fill="${shade(lip, 0.08)}"/>`);
    p.push(`<path d="M44.2 65.2 Q50 ${66.6 + smile} 55.8 65.2" fill="none" stroke="#3a1a12" stroke-width="0.8" stroke-linecap="round"/>`);
    p.push(`<ellipse cx="50" cy="${67.4 + smile * 0.4}" rx="2.4" ry="0.6" fill="#fff" opacity="0.18"/>`);

    // Sombra de la visera sobre la frente
    p.push(`<path d="M${L} 41 C${L + 8} 47.5 ${R - 8} 47.5 ${R} 41 L${R} 44 C${R - 8} 50 ${L + 8} 50 ${L} 44 Z" fill="#000" opacity="0.16"/>`);
    // Patillas bajo la gorra
    p.push(`<path d="M${L - 0.2} 42 L${L + 3.4} 42 L${L + 3} 50.5 Q${L + 1.4} 51.6 ${L} 50.6 Z M${R + 0.2} 42 L${R - 3.4} 42 L${R - 3} 50.5 Q${R - 1.4} 51.6 ${R} 50.6 Z" fill="${hair}"/>`);

    // Gorra: copa con costuras, botón, visera curva con borde y logo
    p.push(`<path d="M${L - 1.6} 44 C${L - 1.6} 18 ${R + 1.6} 18 ${R + 1.6} 44 Z" fill="url(#${id}c)"/>`);
    p.push(`<g clip-path="url(#${id}k)"><path d="M50 20 L50 44 M${L + 6} 22 Q${L + 2.6} 33 ${L + 2.4} 44 M${R - 6} 22 Q${R - 2.6} 33 ${R - 2.4} 44" fill="none" stroke="#000" stroke-opacity="0.18" stroke-width="0.5"/><path d="M${L + 4} 31 Q50 22 ${R - 4} 31" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="3"/></g>`);
    p.push(`<ellipse cx="50" cy="24.8" rx="2.2" ry="1.1" fill="${shade(team, -0.15)}"/>`);
    p.push(`<path d="M${L - 3.2} 43.4 C${L + 6} 39.6 ${R - 6} 39.6 ${R + 3.2} 43.4 C${R + 4.4} 46 ${R + 1.6} 48.4 ${R - 3} 48 C${R - 9} 46.4 ${L + 9} 46.4 ${L + 3} 48 C${L - 1.6} 48.4 ${L - 4.4} 46 ${L - 3.2} 43.4 Z" fill="${shade(team, -0.3)}"/>`);
    p.push(`<path d="M${L - 2.6} 43.6 C${L + 6} 40.4 ${R - 6} 40.4 ${R + 2.6} 43.6" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="0.7"/>`);
    if (logo && /^https:\/\/[\w.-]+\/[\w./-]+$/.test(logo)) {
        p.push(`<image href="${logo}" x="40.5" y="24.5" width="19" height="15" preserveAspectRatio="xMidYMid meet"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">${p.join('')}</svg>`;
};

export const AVATAR_BEARDS = BEARDS;

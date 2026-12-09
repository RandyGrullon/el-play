// Texto chico (10-12 px) en los tonos PRO con contraste de 4.5:1 en claro y en oscuro: el tono mezclado al 70 % con
// la tinta del tema (más oscuro en claro, más claro en oscuro). Medido sobre `raised` y sobre el tinte del 15 %:
// claro 5.4-7.6:1, oscuro 5.6-10:1 (los tonos solos daban 3.5-4.3:1 en claro).
const mixed = (token: string) => `color-mix(in srgb, rgb(var(${token})) 70%, rgb(var(--ink)))`;

export const TONE_TEXT = {
    up: mixed('--pro-up'),
    down: mixed('--pro-down'),
    warn: mixed('--pro-warn')
} as const;

import { describe, expect, it } from 'vitest';
import { isPlayball } from './playball';
import { boltPath } from '../components/game/StormOverlay';
import type { GameDetail } from '../types';

const reading = (over: Partial<GameDetail>) =>
    ({ gamePk: 1, state: 'live', detailedState: 'In Progress', inning: { n: 1, ordinal: '1st', isTop: true, state: 'Top' }, ...over }) as GameDetail;

describe('isPlayball', () => {
    it('de la previa al primer pitcheo: sí', () => {
        expect(isPlayball(reading({ state: 'preview', detailedState: 'Pre-Game', inning: null }), reading({}))).toBe(true);
    });

    it('del calentamiento (MLB ya lo da en vivo) al primer pitcheo: sí; el calentamiento solo, no', () => {
        const warmup = reading({ detailedState: 'Warmup', inning: null });
        expect(isPlayball(reading({ state: 'preview', detailedState: 'Pre-Game', inning: null }), warmup)).toBe(false);
        expect(isPlayball(warmup, reading({}))).toBe(true);
    });

    it('después de un inicio demorado por lluvia: sí', () => {
        expect(isPlayball(reading({ detailedState: 'Delayed Start: Rain', inning: null }), reading({}))).toBe(true);
    });

    it('un juego que ya iba, otro juego o la primera lectura: no', () => {
        expect(isPlayball(reading({}), reading({}))).toBe(false);
        expect(isPlayball(reading({ state: 'preview', detailedState: 'Pre-Game' }), reading({ inning: { n: 3, ordinal: '3rd', isTop: true, state: 'Top' } }))).toBe(false);
        expect(isPlayball(reading({ gamePk: 2, state: 'preview', detailedState: 'Pre-Game' }), reading({}))).toBe(false);
        expect(isPlayball(null, reading({}))).toBe(false);
    });
});

describe('boltPath', () => {
    it('un rayo que baja desde arriba, distinto cada vez', () => {
        const path = boltPath(400, 800);
        expect(path.startsWith('M')).toBe(true);
        const ys = [...path.matchAll(/L-?\d+ (\d+)/g)].map((match) => Number(match[1]));
        expect(Math.max(...ys)).toBeGreaterThan(800 * 0.4);
        expect(boltPath(400, 800)).not.toBe(path);
    });
});

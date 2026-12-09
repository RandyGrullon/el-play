import { describe, expect, it } from 'vitest';
import { MAP_BASES, MAP_HOME, ballFrames, ballTrack, battedOf, fielderFor, mapField, outPlan, toMap } from './sprayMap';
import { parkFor } from './flight';
import type { AtBat, Pitch } from '../types';

// El batazo en el cuadro de Gameday (home ≈ 125.42, 198.27; 2.5 pies por unidad)
const hit = (x: number, y: number, traj: string, la: number | null = null, dist: number | null = null): Pick<AtBat, 'pitches'> => ({
    pitches: [{ r: 'inplay', hit: { ev: 95, la, dist, x, y, traj } } as unknown as Pitch]
});

describe('sprayMap', () => {
    it('home abajo al centro, 2da recto arriba, 1ra a la derecha y 3ra a la izquierda', () => {
        expect(toMap({ x: 0, y: 0 })).toEqual(MAP_HOME);
        const [, first, second, third] = MAP_BASES;
        expect(second[0]).toBeCloseTo(50);
        expect(second[1]).toBeCloseTo(54);
        expect(first[0]).toBeGreaterThan(60);
        expect(third[0]).toBeLessThan(40);
        expect(first[1]).toBeCloseTo(third[1]);
    });

    it('la cerca entra en el cuadro de línea a línea', () => {
        const field = mapField(parkFor('Estadio Quisqueya'));
        const points = field.fair.split(' ').map((pair) => pair.split(',').map(Number));
        for (const [x, y] of points) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(100);
            expect(y).toBeGreaterThanOrEqual(0);
        }
    });

    it('un elevado al right cae a la derecha y en lo profundo, no encima de 2da', () => {
        // 300 pies a 25° hacia el right
        const x = 125.42 + (300 * Math.sin((25 * Math.PI) / 180)) / 2.5;
        const y = 198.27 - (300 * Math.cos((25 * Math.PI) / 180)) / 2.5;
        const batted = battedOf(hit(x, y, 'fly_ball', 30))!;
        expect(batted.ground).toBe(false);
        expect(batted.dist).toBeCloseTo(300, 0);
        expect(batted.deg).toBeCloseTo(25, 0);
        expect(batted.at[0]).toBeGreaterThan(MAP_BASES[2][0] + 15);
        expect(batted.at[1]).toBeLessThan(MAP_BASES[2][1] - 15);
        // El fildeador que va es el right
        expect(fielderFor(batted.land)[0]).toBeGreaterThan(60);
    });

    it('el rodado va por el piso y llega más rápido; el elevado sube y vuelve a bajar', () => {
        const ground = battedOf(hit(110, 160, 'ground_ball', -5))!;
        expect(ground.ground).toBe(true);
        expect(ground.apex).toBe(0);
        const fly = battedOf(hit(125, 60, 'fly_ball', 32))!;
        expect(ground.ms).toBeLessThan(fly.ms);
        const frames = ballFrames(fly);
        expect(frames[0].lift).toBe(0);
        expect(frames[frames.length - 1].lift).toBeCloseTo(0);
        expect(Math.max(...frames.map((frame) => frame.lift))).toBeGreaterThan(3);
        const last = frames[frames.length - 1];
        expect(last.x).toBeCloseTo(fly.at[0]);
        expect(last.y).toBeCloseTo(fly.at[1]);
    });

    it('la pista de la bola: llega al punto y después a cada base del tiro, con los momentos en orden', () => {
        const ground = battedOf(hit(110, 160, 'ground_ball', -5))!;
        const { total, keys } = ballTrack(ground, [MAP_BASES[2], MAP_BASES[1]], 340);
        expect(total).toBe(ground.ms + 680);
        expect(keys[0].at).toBe(0);
        expect(keys[keys.length - 1].at).toBeCloseTo(1);
        for (let index = 1; index < keys.length; index++) expect(keys[index].at).toBeGreaterThan(keys[index - 1].at);
        expect([keys[keys.length - 1].x, keys[keys.length - 1].y]).toEqual(MAP_BASES[1]);
    });

    it('sin punto marcado no hay mapa', () => {
        expect(battedOf({ pitches: [{ r: 'inplay', hit: { ev: 90, la: 20, dist: 200 } } as unknown as Pitch] })).toBeNull();
        expect(battedOf(null)).toBeNull();
    });

    it('el out se marca donde se hizo: el elevado en el punto; el rodado y el doble play con sus tiros', () => {
        const at: [number, number] = [70, 30];
        expect(outPlan('fly', at)).toEqual({ throws: [], outsAt: [at] });
        expect(outPlan('ground', at).outsAt).toEqual([MAP_BASES[1]]);
        expect(outPlan('dp', at).throws).toEqual([MAP_BASES[2], MAP_BASES[1]]);
        expect(outPlan('sac', at).runner).toEqual([MAP_BASES[3], MAP_BASES[0]]);
    });
});

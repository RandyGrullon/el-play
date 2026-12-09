import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

// Modo PRO, parte «Más»: el glosario con el líder y el promedio de la liga de cada métrica (lógica pura).
const require = createRequire(import.meta.url);
const { glossaryFrom, niceCeil } = require('../services/pro/masGlosario');

const hitter = (id, teamId, line) => ({ id, name: `Bateador ${id}`, teamId, role: 'B', hitting: { g: 40, pa: 150, ab: 130, h: 35, d: 6, t: 0, hr: 4, bb: 15, k: 30, sf: 2, avg: '.269', obp: '.347', slg: '.408', ops: '.755', ...line }, pitching: null });
const pitcher = (id, teamId, line) => ({ id, name: `Lanzador ${id}`, teamId, role: 'P', hitting: null, pitching: { g: 10, outs: 90, k: 30, bb: 10, hbp: 1, hr: 2, h: 25, er: 10, era: '3.00', whip: '1.17', ...line } });

const teams = { 669: { id: 669, abbrev: 'EST', name: 'Estrellas Orientales', color: '#00be66', logo: 'est.svg' }, 672: { id: 672, abbrev: 'LIC', name: 'Tigres del Licey', color: '#0069e0', logo: 'lic.svg' } };
const averages = { ops: '.696', iso: '.117', babip: '.302', kPct: 20.4, bbPct: 10.2, era: '4.09', whip: '1.37', k9: 7.98 };
const totals = { pitching: { k: 2000, bb: 995 } };

describe('glosario PRO de Más', () => {
    it('niceCeil: tope redondo de la escala (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10ⁿ)', () => {
        expect(niceCeil(1.143)).toBe(1.2);
        expect(niceCeil(0.383)).toBe(0.4);
        expect(niceCeil(0.475)).toBe(0.5);
        expect(niceCeil(20.07)).toBe(25);
        expect(niceCeil(13.75)).toBe(15);
        expect(niceCeil(7.48)).toBe(8);
        expect(niceCeil(28.6)).toBe(30);
        expect(niceCeil(5.73)).toBe(6);
        expect(niceCeil(0)).toBe(1);
    });

    it('líder entre los calificados (2 AP o 0,4 IP por juego del equipo) y promedio de la liga', () => {
        const players = [
            hitter(1, 669, { ops: '1.039', avg: '.320', slg: '.668', k: 7, pa: 147 }),
            // Más OPS pero sin las apariciones mínimas: no entra
            hitter(2, 672, { ops: '1.500', pa: 60 }),
            hitter(3, 672, { ops: '.800', bb: 27, pa: 148 }),
            pitcher(10, 672, { era: '1.01', outs: 80 }),
            pitcher(11, 669, { era: '1.19', k: 34, bb: 5, hr: 0, hbp: 0, outs: 120, whip: '0.66' }),
            // EFE de 0.00 con 3 entradas: no califica
            pitcher(12, 669, { era: '0.00', outs: 9 })
        ];
        const result = glossaryFrom({ players, teams, averages, totals, fip: 3.413, teamGames: 50 });
        expect(result.minPa).toBe(100);
        expect(result.minOuts).toBe(60);
        const metric = (id) => result.metrics.find((item) => item.id === id);
        expect(metric('ops')).toMatchObject({ value: 1.039, league: 0.696, max: 1.2, lowerIsBetter: false, leader: { id: 1, abbrev: 'EST', color: '#00be66' } });
        expect(metric('iso').value).toBe(0.348);
        expect(metric('kPct')).toMatchObject({ value: 4.8, league: 20.4, max: 30, lowerIsBetter: true, leader: { id: 1 } });
        expect(metric('bbPct').leader.id).toBe(3);
        expect(metric('era')).toMatchObject({ value: 1.01, league: 4.09, max: 6, leader: { id: 10, abbrev: 'LIC' } });
        // FIP = (13·HR + 3·(BB + GP) − 2·K) / IP + constante
        expect(metric('fip')).toMatchObject({ value: Number(((13 * 0 + 3 * 5 - 2 * 34) / 40 + 3.413).toFixed(2)), leader: { id: 11 } });
        expect(metric('whip').leader.id).toBe(11);
        expect(metric('kBb')).toMatchObject({ value: 6.8, league: 2.01, leader: { id: 11 } });
        expect(metric('k9').league).toBe(7.98);
    });

    it('sin calificados: la métrica sale sin líder (no se inventa)', () => {
        const result = glossaryFrom({ players: [hitter(1, 669, { pa: 3 })], teams, averages, totals, fip: null, teamGames: 3 });
        const ops = result.metrics.find((item) => item.id === 'ops');
        expect(ops.leader).toBeNull();
        expect(ops.value).toBeNull();
        expect(result.metrics.find((item) => item.id === 'fip').leader).toBeNull();
    });
});

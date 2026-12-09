import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';

// Modo PRO, parte «Estadísticas»: la defensa de todos por fase (MLB group=fielding). Filas reales de LIDOM 2025
// (Erik González SS, Ronaldo Hernández C) recortadas; sin red.
const require = createRequire(import.meta.url);
const http = require('../services/http');
const season = require('../services/season');
const { clearCache } = require('../utils/cache');
const { fetchFielding, fieldingRow, outsOf } = require('../services/pro/estadisticas');

const realGet = http.mlbGet;
const realSeason = season.getSeasonInfo;
afterEach(() => {
    http.mlbGet = realGet;
    season.getSeasonInfo = realSeason;
    clearCache();
});

const shortstop = {
    season: '2025',
    stat: { gamesPlayed: 44, gamesStarted: 44, assists: 105, putOuts: 70, errors: 5, chances: 180, fielding: '.972', rangeFactorPer9Inn: '4.18', innings: '377.2', games: 44, doublePlays: 27 },
    team: { id: 671, name: 'Leones del Escogido' },
    player: { id: 570481, fullName: 'Erik González' },
    position: { code: '6', abbreviation: 'SS' }
};
const catcher = {
    season: '2025',
    stat: { gamesPlayed: 30, gamesStarted: 27, caughtStealing: 7, stolenBases: 36, caughtStealingPercentage: '.163', assists: 8, putOuts: 220, errors: 2, chances: 230, fielding: '.991', rangeFactorPer9Inn: '8.73', innings: '235.0', games: 30, passedBall: 4, doublePlays: 1 },
    team: { id: 668, name: 'Toros del Este' },
    player: { id: 660613, fullName: 'Ronaldo Hernández' },
    position: { code: '2', abbreviation: 'C' }
};
const dh = { stat: { games: 20, putOuts: 0, chances: 0 }, team: { id: 669 }, player: { id: 593934, fullName: 'Miguel Sanó' }, position: { abbreviation: 'DH' } };

describe('PRO estadísticas: defensa', () => {
    it('pasa una fila de MLB a la de la app (receptores con robos, atrapados y passed balls)', () => {
        expect(fieldingRow(shortstop)).toMatchObject({ id: 570481, pos: 'SS', g: 44, gs: 44, inn: '377.2', outs: 1133, po: 70, a: 105, e: 5, ch: 180, dp: 27, fpct: 0.972, rf9: 4.18, sb: null, cs: null, csPct: null, pb: null });
        expect(fieldingRow(catcher)).toMatchObject({ pos: 'C', sb: 36, cs: 7, csPct: 0.163, pb: 4 });
    });

    it('el bateador designado y las filas sin defensa (el simulador manda bateo) no salen', () => {
        expect(fieldingRow(dh)).toBeNull();
        expect(fieldingRow({ stat: { gamesPlayed: 3, hits: 2 }, player: { id: 1 }, position: { abbreviation: 'SS' } })).toBeNull();
    });

    it('entradas a outs', () => {
        expect(outsOf('377.2')).toBe(1133);
        expect(outsOf('9.0')).toBe(27);
        expect(outsOf(undefined)).toBe(0);
    });

    it('sin juegos en la temporada vigente se ve la anterior; ordenado por entradas', async () => {
        season.getSeasonInfo = async () => ({ season: 2026 });
        const calls = [];
        http.mlbGet = async (url, params) => {
            calls.push(params);
            return { stats: [{ splits: params.season === 2026 ? [] : [catcher, dh, shortstop] }] };
        };
        const data = await fetchFielding('lidom', undefined, undefined);
        expect(data).toMatchObject({ league: 'lidom', season: 2025, currentSeason: 2026, isPreviousSeason: true, phase: 'regular', gameType: 'R' });
        expect(data.rows.map((row) => row.id)).toEqual([570481, 660613]);
        expect(Object.keys(data.teams).sort()).toEqual(['668', '671']);
        expect(calls.filter((params) => params?.group === 'fielding').map((params) => params.season)).toEqual([2026, 2025]);
        expect(calls[0]).toMatchObject({ stats: 'season', group: 'fielding', gameType: 'R', leagueId: 131, season: 2026, playerPool: 'ALL' });
    });

    it('otra fase pide su gameType (Round Robin = L)', async () => {
        season.getSeasonInfo = async () => ({ season: 2026 });
        let asked = null;
        http.mlbGet = async (url, params) => {
            asked = params;
            return { stats: [{ splits: [shortstop] }] };
        };
        const data = await fetchFielding('lidom', 2025, 'roundRobin');
        expect(asked.gameType).toBe('L');
        expect(data).toMatchObject({ season: 2025, isPreviousSeason: false, phase: 'roundRobin' });
    });
});

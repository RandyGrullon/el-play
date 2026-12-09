import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';

// Repertorio de la temporada para la hoja de zona PRO (/api/v2/pro/arsenal/:personId). Los datos son la respuesta
// real de MLB pitchArsenal de Adonis Medina en LIDOM 2025-26 (329 pitcheos con rastreo; los 2 parques sin
// rastreo de 2025 no cuentan) y la de Iván Armstrong en 2026-27 (solo su juego del 16 oct).
const require = createRequire(import.meta.url);
const http = require('../services/http');
const { clearCache } = require('../utils/cache');
const { arsenalOf, fetchArsenal } = require('../services/pro/vivoArsenal');

const row = (code, description, percentage, count, totalPitches, averageSpeed) => ({ stat: { percentage, count, totalPitches, averageSpeed, type: { code, description } } });

const MEDINA_2025 = {
    stats: [
        {
            type: { displayName: 'pitchArsenal' },
            splits: [
                row('FF', 'Four-seam FB', 0.018237082, 6, 329, 91.15050766666667),
                row('CU', 'Curveball', 0.0030395137, 1, 329, 79.118685),
                row('CH', 'Changeup', 0.12158055, 40, 329, 86.17261747500002),
                row('SI', 'Sinker', 0.25531915, 84, 329, 92.25560641666665),
                row('SL', 'Slider', 0.337386, 111, 329, 82.97947194594592),
                row('FC', 'Cutter', 0.26443768, 87, 329, 90.16410042528737)
            ]
        }
    ]
};

const realGet = http.mlbGet;
afterEach(() => {
    http.mlbGet = realGet;
    clearCache();
    vi.restoreAllMocks();
});

describe('arsenalOf', () => {
    it('pasa los tipos de más a menos usados con su % y su velocidad media redondeados', () => {
        const arsenal = arsenalOf(MEDINA_2025);
        expect(arsenal.total).toBe(329);
        expect(arsenal.types.map((type) => type.type)).toEqual(['SL', 'FC', 'SI', 'CH', 'FF', 'CU']);
        expect(arsenal.types[0]).toEqual({ type: 'SL', name: 'Slider', count: 111, pct: 33.7, mph: 83 });
        expect(arsenal.types[2]).toEqual({ type: 'SI', name: 'Sinker', count: 84, pct: 25.5, mph: 92.3 });
    });

    it('sin filas (lanzador sin rastreo) devuelve null', () => {
        expect(arsenalOf({ stats: [] })).toBeNull();
        expect(arsenalOf(null)).toBeNull();
        expect(arsenalOf({ stats: [{ splits: [row('SL', 'Slider', 0, 0, 0, null)] }] })).toBeNull();
    });
});

describe('fetchArsenal', () => {
    it('pide pitchArsenal de LIDOM (sportId 17, leagueId 131) y la temporada indicada', async () => {
        const calls = [];
        http.mlbGet = vi.fn(async (url, params) => {
            calls.push({ url, params });
            return MEDINA_2025;
        });
        const data = await fetchArsenal(658431, 'lidom', 2025);
        expect(calls).toHaveLength(1);
        expect(calls[0].url).toMatch(/\/people\/658431\/stats$/);
        expect(calls[0].params).toMatchObject({ stats: 'pitchArsenal', group: 'pitching', season: 2025, sportId: 17, leagueId: 131 });
        expect(data).toMatchObject({ id: 658431, league: 'lidom', season: 2025, total: 329 });
        expect(data.types).toHaveLength(6);
        // Segunda vez: de la caché, sin volver a MLB
        await fetchArsenal(658431, 'lidom', 2025);
        expect(calls).toHaveLength(1);
    });

    it('sin datos en la temporada pedida responde vacío (no inventa)', async () => {
        http.mlbGet = vi.fn(async () => ({ stats: [] }));
        const data = await fetchArsenal(1, 'lidom', 2026);
        expect(data).toEqual({ id: 1, league: 'lidom', season: null, total: null, types: [] });
    });
});

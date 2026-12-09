import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';

// Extras de la previa PRO (server/services/pro/previa-final.js): estadio con ciudad y medidas, parques de la liga y
// alineaciones. Las respuestas imitan las reales de MLB del 17 oct 2026 (851464 GIG-LIC por empezar y 851491 terminado).
const require = createRequire(import.meta.url);
const http = require('../services/http');
const { clearCache } = require('../utils/cache');
const { fetchPreviewExtras, transformLeagueVenues, transformLineups, ttlForPrevia, fixAccents } = require('../services/pro/previa-final');

const realGet = http.mlbGet;
afterEach(() => {
    http.mlbGet = realGet;
    clearCache();
});

const QUISQUEYA = {
    id: 3049,
    name: 'Estadio Quisqueya Juan Marichal',
    location: { address1: '3456 Ave Tiradentes, Ens. La Fe', city: 'Santo Domingo', country: 'Dominican Republic' },
    fieldInfo: { capacity: 25000, turfType: 'Grass', roofType: 'Open', leftLine: 335, center: 411, rightLine: 335 }
};
const JULIAN_JAVIER = { id: 3057, name: 'Estadio Julian Javier', location: { city: 'San Francisco de Macoris', country: 'Dominican Republic' }, fieldInfo: { capacity: 12000, turfType: 'Grass', roofType: 'Open' } };
const TEAMS = {
    teams: [
        { id: 672, abbreviation: 'LIC', venue: QUISQUEYA },
        { id: 670, abbreviation: 'GIG', venue: JULIAN_JAVIER },
        { id: 671, abbreviation: 'ESC', venue: QUISQUEYA }
    ]
};
const scheduleFor = (state, lineups) => ({
    dates: [
        {
            games: [
                {
                    gamePk: 851464,
                    status: { abstractGameState: state, detailedState: state === 'Preview' ? 'Scheduled' : 'Final' },
                    venue: { id: 3049, name: 'Estadio Quisqueya Juan Marichal', location: QUISQUEYA.location, fieldInfo: QUISQUEYA.fieldInfo },
                    ...(lineups ? { lineups } : {})
                }
            ]
        }
    ]
});

describe('extras de la previa', () => {
    it('parques de la liga: uno por estadio, con ciudad, medidas y de quién son casa (Quisqueya: LIC y ESC)', () => {
        const venues = transformLeagueVenues(TEAMS);
        expect(venues).toHaveLength(2);
        expect(venues[0]).toMatchObject({ id: 3049, city: 'Santo Domingo', homeOf: [672, 671], field: { leftLine: 335, center: 411, rightLine: 335, capacity: 25000 } });
        // MLB no lleva tildes: solo se corrigen las tildes; Julián Javier no tiene medidas en MLB (solo capacidad)
        expect(venues[1]).toMatchObject({ name: 'Estadio Julián Javier', city: 'San Francisco de Macorís', field: { capacity: 12000, leftLine: null, center: null } });
        expect(fixAccents('San Pedro de Macoris')).toBe('San Pedro de Macorís');
        expect(fixAccents(null)).toBeNull();
    });

    it('alineaciones: null hasta que MLB las publica; luego los 9 en orden', () => {
        expect(transformLineups({})).toBeNull();
        expect(transformLineups({ lineups: { homePlayers: [], awayPlayers: [] } })).toBeNull();
        const lineups = transformLineups({
            lineups: { awayPlayers: [{ id: 516631, fullName: 'Gustavo Nunez', primaryPosition: { abbreviation: '2B' } }, { id: 815908, fullName: 'Jesús Made', primaryPosition: { abbreviation: 'SS' } }] }
        });
        expect(lineups).toEqual({ away: [{ id: 516631, name: 'Gustavo Nunez', pos: '2B', order: 1 }, { id: 815908, name: 'Jesús Made', pos: 'SS', order: 2 }], home: null });
    });

    it('junta el estadio del juego con su ciudad, «casa de» y los parques; una sola llamada por parte', async () => {
        const calls = [];
        http.mlbGet = async (url, params) => {
            calls.push([url.replace(/^.*\/api\/v1/, ''), params]);
            if (url.endsWith('/teams')) return TEAMS;
            return scheduleFor('Preview');
        };
        const data = await fetchPreviewExtras('851464', 'lidom');
        expect(data).toMatchObject({ gamePk: 851464, state: 'preview', lineups: null, venue: { id: 3049, city: 'Santo Domingo', homeOf: [672, 671] } });
        expect(data.venues).toHaveLength(2);
        expect(calls.find(([url]) => url === '/schedule')[1]).toEqual({ gamePk: '851464', hydrate: 'lineups,venue(location,fieldInfo)' });
        expect(calls.find(([url]) => url === '/teams')[1]).toMatchObject({ sportId: 17, leagueIds: 131 });
        // La previa se relee cada minuto (las alineaciones pueden llegar); un final se guarda más
        expect(ttlForPrevia(data)).toEqual([60, 60, 120]);
        expect(ttlForPrevia({ state: 'final' })[0]).toBe(3600);
    });

    it('si los parques fallan, el estadio del juego sale igual (y los parques en null)', async () => {
        http.mlbGet = async (url) => {
            if (url.endsWith('/teams')) throw new Error('timeout');
            return scheduleFor('Final', { awayPlayers: [{ id: 1, fullName: 'Uno', primaryPosition: { abbreviation: 'C' } }] });
        };
        const data = await fetchPreviewExtras('851491', 'lidom');
        expect(data.venues).toBeNull();
        expect(data.state).toBe('final');
        expect(data.venue).toMatchObject({ name: 'Estadio Quisqueya Juan Marichal', city: 'Santo Domingo', homeOf: [] });
        expect(data.lineups.away).toHaveLength(1);
    });

    it('un juego que no está en el calendario da 404', async () => {
        http.mlbGet = async (url) => (url.endsWith('/teams') ? TEAMS : { dates: [] });
        await expect(fetchPreviewExtras('123456', 'lidom')).rejects.toMatchObject({ response: { status: 404 } });
    });
});

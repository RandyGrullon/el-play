import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import path from 'path';

// Rutas del modo PRO de liga (posiciones con `pro` y fechas de la temporada) con datos reales de LIDOM 2025, y lo demás de
// la liga en el PRO: líderes por fase, equipos con los promedios de la liga, movimientos, ficha PRO y peloteros con sus
// últimos 5 (respuestas reales de MLB de LIDOM 2025 y 2026 guardadas en fixtures, sin red).
// La API es CommonJS: se carga con require para sustituir http.mlbGet.
const require = createRequire(import.meta.url);
const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => JSON.parse(gunzipSync(readFileSync(path.join(dir, 'fixtures', `${name}.json.gz`))).toString('utf8'));

const http = require('../services/http');
const { clearCache } = require('../utils/cache');
const app = require('../app');
const standings = require('../services/pro/standings');
const mlb = require('../services/mlbService');
const liga = require('../services/pro/liga');
const { fetchPlayerPro, sprayChartOf } = require('../services/pro/ligaJugador');
const { fetchPlayers } = require('../services/players');

const realGet = http.mlbGet;
const realFetch = globalThis.fetch;
afterEach(() => {
    http.mlbGet = realGet;
    clearCache();
});

/** Levanta la app en un puerto libre y corre `run(base)` */
const withServer = async (run) => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    try {
        await run(`http://127.0.0.1:${server.address().port}/api`);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
};

const sMaxAge = (response) => Number((response.headers.get('cache-control') || '').match(/s-maxage=(\d+)/)?.[1]);

const LEAGUE_2025 = {
    leagues: [
        {
            season: '2025',
            numGames: 50,
            seasonState: 'postseason',
            seasonDateInfo: {
                seasonStartDate: '2025-10-01',
                regularSeasonStartDate: '2025-10-15',
                regularSeasonEndDate: '2025-12-21',
                postSeasonStartDate: '2025-12-27',
                postSeasonEndDate: '2026-01-31',
                seasonEndDate: '2026-01-31',
                offSeasonEndDate: '2026-09-30',
                qualifierPlateAppearances: 2.7,
                qualifierOutsPitched: 2.4
            }
        }
    ]
};

describe('posiciones PRO y temporada', () => {
    const setup = () => {
        clearCache();
        http.mlbGet = async (url, params = {}) => {
            if (url.endsWith('/league/131')) return LEAGUE_2025;
            if (url.endsWith('/standings')) return params.standingsTypes === 'regularSeason' ? fixture('standings-lidom-2025-regular') : fixture('standings-lidom-2025-postseason');
            if (url.endsWith('/schedule')) return params.gameTypes === 'W' ? fixture('schedule-lidom-2025-final') : { dates: [] };
            throw new Error(`sin ruta ${url}`);
        };
    };

    it('cada fila con `pro`: situaciones, esperado, carreras, clasificado/eliminado y juegos respecto al 4.º', async () => {
        setup();
        const data = await standings.proStandings('lidom');
        expect(data.type).toBe('lidom');
        const [first] = data.regular;
        expect(first.team.id).toBe(667);
        expect(first.pro).toMatchObject({ clinched: true, eliminated: false, eliminationNumber: null, cutGamesBack: -9.5 });
        expect(first.pro.splits.home).toEqual({ wins: expect.any(Number), losses: expect.any(Number) });
        expect(first.pro.expected).toEqual({ wins: expect.any(Number), losses: expect.any(Number) });
        expect(typeof first.pro.runDiff).toBe('number');
        const fourth = data.regular[3];
        expect(fourth.pro.cutGamesBack).toBe(0);
        const fifth = data.regular[4];
        expect(fifth.pro).toMatchObject({ eliminated: true, eliminationNumber: 'E', cutGamesBack: 1 });
        expect(data.pro).toMatchObject({
            live: false,
            regularSeasonGames: 50,
            advance: { regular: 4, roundRobin: 2 },
            phases: { regular: { played: 149, perTeam: 50 }, roundRobin: { perTeam: 18, startDate: '2025-12-27', endDate: '2026-01-20' }, final: { total: 7 } }
        });
        expect(data.pro.dates).toMatchObject({ regularStart: '2025-10-15', postStart: '2025-12-27' });
        expect(data.pro.lastUpdated).toMatch(/^2026-01/);
        // El Round Robin también trae su línea (2 pasan)
        expect(data.roundRobin[1].pro.cutGamesBack).toBe(0);
    });

    it('etapa de la temporada: pretemporada, día N de la regular, receso, postemporada y fuera de temporada', () => {
        const dates = { regularStart: '2025-10-15', regularEnd: '2025-12-21', postStart: '2025-12-27', postEnd: '2026-01-31', seasonEnd: '2026-01-31' };
        expect(standings.stageOf(dates, '2025-10-01')).toEqual({ stage: 'preseason', day: null, daysToStart: 14 });
        expect(standings.stageOf(dates, '2025-10-17')).toEqual({ stage: 'regular', day: 3, daysToStart: null });
        expect(standings.stageOf(dates, '2025-12-24').stage).toBe('break');
        expect(standings.stageOf(dates, '2025-12-28')).toEqual({ stage: 'postseason', day: 2, daysToStart: null });
        expect(standings.stageOf(dates, '2026-03-01').stage).toBe('offseason');
        expect(standings.stageOf(null, '2026-03-01')).toEqual({ stage: null, day: null, daysToStart: null });
    });

    it('rutas: posiciones (5 min sin juegos en vivo), temporada y las tres ligas (30 min)', async () => {
        setup();
        await withServer(async (base) => {
            const table = await realFetch(`${base}/v2/pro/standings?league=lidom`);
            expect(table.status).toBe(200);
            expect(sMaxAge(table)).toBe(300);
            const body = await table.json();
            expect(Object.keys(body.regular[0].pro).sort()).toEqual(['clinched', 'cutGamesBack', 'eliminated', 'eliminationNumber', 'expected', 'runDiff', 'splits']);

            const season = await realFetch(`${base}/v2/pro/season?league=lidom`);
            expect(season.status).toBe(200);
            expect(sMaxAge(season)).toBe(1800);
            expect(await season.json()).toMatchObject({
                league: 'lidom',
                season: 2025,
                seasonState: 'postseason',
                timeZone: 'America/Santo_Domingo',
                regularSeasonGames: 50,
                qualifier: { plateAppearances: 2.7, outsPitched: 2.4 },
                dates: { seasonStart: '2025-10-01', offseasonEnd: '2026-09-30' }
            });

            const all = await realFetch(`${base}/v2/pro/seasons`);
            expect(all.status).toBe(200);
            expect(sMaxAge(all)).toBe(1800);
            expect((await all.json()).leagues.map((item) => item.league)).toContain('lidom');
            expect((await realFetch(`${base}/v2/pro/season?league=nba`)).status).toBe(400);
        });
    });
});

// ---------------------------------------------------------------- lo demás de la liga en el PRO

/** MLB de mentira con las respuestas reales de LIDOM 2025 */
const routes2025 = (extra = {}) => async (url, params = {}) => {
    if (url.endsWith('/league/131')) return LEAGUE_2025;
    if (url.endsWith('/standings')) return params.standingsTypes === 'regularSeason' ? fixture('standings-lidom-2025-regular') : fixture('standings-lidom-2025-postseason');
    if (url.endsWith('/schedule') && params.gameTypes === 'W') return fixture('schedule-lidom-2025-final');
    if (url.endsWith('/schedule') && params.season) return fixture('schedule-lidom-2025-temporada');
    if (url.endsWith('/schedule')) return { dates: [] };
    for (const [suffix, handler] of Object.entries(extra)) if (url.endsWith(suffix)) return handler(params, url);
    throw new Error(`sin ruta ${url}`);
};

describe('calendario de siempre con lo del PRO', () => {
    it('el calendario de rango pide serie, banderas y gameInfo en la misma llamada', async () => {
        let hydrate = null;
        http.mlbGet = async (url, params) => {
            if (url.endsWith('/schedule')) hydrate = params.hydrate;
            return { dates: [] };
        };
        await mlb.fetchSchedule('lidom');
        expect(hydrate.split(',')).toEqual(expect.arrayContaining(['linescore', 'decisions', 'team', 'seriesStatus', 'flags', 'gameInfo']));
    });
});

describe('líderes PRO por fase', () => {
    const stats2026 = (params) => (params.sortStat === 'stolenBases' ? fixture('stats-lidom-2026-robos') : { stats: [{ splits: [] }] });

    it('Round Robin (gameType L): top 10, empates marcados y el gameType de la fase', async () => {
        const asked = [];
        http.mlbGet = routes2025({
            '/stats': (params) => {
                asked.push(params);
                return params.sortStat === 'homeRuns' ? fixture('stats-lidom-2025-rr-jonrones') : { stats: [{ splits: [] }] };
            }
        });
        const data = await liga.proLeaders('lidom', 'roundRobin');
        expect(data).toMatchObject({ season: 2025, phase: 'roundRobin', gameType: 'L' });
        // Con la regla de calificado de siempre: de más (al menos uno más que el top 10 para saber si el 10.º empata)
        // (/teams/stats también termina en /stats: es la de los juegos del equipo para la regla de calificado)
        const categories = asked.filter((params) => params.sortStat);
        expect(categories.length).toBeGreaterThan(0);
        expect(categories.every((params) => params.gameType === 'L' && params.playerPool === 'ALL' && params.limit > 10)).toBe(true);
        expect(asked.every((params) => params.gameType === 'L')).toBe(true);
        const hr = data.categories.find((category) => category.id === 'homeRuns');
        expect(hr.leaders).toHaveLength(10);
        expect(hr.leaders[0]).toMatchObject({ rank: 1, name: 'Jose Siri', value: 3, tied: true, teamAbbrev: 'GIG' });
        expect(hr.leaders[2]).toMatchObject({ rank: 3, tied: true, value: 2 });
        expect(hr.leaders[0].extra).toHaveProperty('ops');
        // Las tres fases de LIDOM, todas jugadas en 2025
        expect(data.phases).toEqual([
            { id: 'regular', gameType: 'R', played: true },
            { id: 'roundRobin', gameType: 'L', played: true },
            { id: 'final', gameType: 'W', played: true }
        ]);
    });

    it('en las de conteo un 0 no es líder (inicio de 2026: robos en 0)', async () => {
        http.mlbGet = async (url, params = {}) => {
            if (url.endsWith('/league/131')) return { leagues: [{ season: '2026', numGames: 50 }] };
            if (url.endsWith('/standings')) return params.standingsTypes === 'regularSeason' ? fixture('standings-lidom-2025-regular') : { records: [] };
            if (url.endsWith('/schedule')) return { dates: [] };
            if (url.endsWith('/stats')) return stats2026(params);
            throw new Error(url);
        };
        const data = await liga.proLeaders('lidom');
        const raw = fixture('stats-lidom-2026-robos').stats[0].splits;
        const sb = data.categories.find((category) => category.id === 'stolenBases');
        expect(sb.leaders.length).toBe(raw.filter((split) => split.stat.stolenBases > 0).slice(0, 10).length);
        expect(sb.leaders.every((leader) => leader.value > 0)).toBe(true);
    });

    it('lo de siempre (/v2/leaders) sigue con temporada regular, top 5 y sin lo del PRO', async () => {
        const asked = [];
        http.mlbGet = routes2025({
            '/stats': (params) => (asked.push(params), params.sortStat === 'homeRuns' ? fixture('stats-lidom-2025-rr-jonrones') : { stats: [{ splits: [] }] })
        });
        const data = await mlb.fetchLeaders('lidom');
        expect(asked.filter((params) => params.sortStat).length).toBeGreaterThan(0);
        expect(asked.every((params) => params.gameType === 'R')).toBe(true);
        const hr = data.categories.find((category) => category.id === 'homeRuns');
        expect(hr.leaders).toHaveLength(5);
        expect(hr.leaders.map((leader) => leader.rank)).toEqual([1, 2, 3, 4, 5]);
        expect(Object.keys(hr.leaders[0])).not.toContain('tied');
        expect(Object.keys(hr)).toEqual(['id', 'group', 'leaders']);
    });
});

describe('equipos: promedios de la liga y constante FIP (LIDOM 2025)', () => {
    it('suma los 6 equipos y calcula la constante FIP de la liga (3.41)', async () => {
        http.mlbGet = routes2025({ '/teams/stats': (params) => fixture(params.group === 'hitting' ? 'teams-stats-lidom-2025-bateo' : 'teams-stats-lidom-2025-pitcheo') });
        const data = await liga.teamStats('lidom', 'regular', 2025);
        expect(data.teams).toHaveLength(6);
        expect(data.constants.fip).toBeCloseTo(3.413, 3);
        expect(data.averages).toMatchObject({ avg: '.247', era: '4.09' });
        expect(data.games).toBe(149);
        const agu = data.teams.find((team) => team.team.id === 667);
        expect(agu.hitting).toMatchObject({ avg: '.265', ops: '.755', hr: 33 });
        expect(agu.pitching).toMatchObject({ era: '3.79', sv: 20 });
    });
});

describe('movimientos de los 6 equipos (oct 2026 real)', () => {
    it('una llamada por equipo, sin repetidos y del más nuevo al más viejo', async () => {
        const all = fixture('transactions-lidom-2026-10').transactions;
        const asked = [];
        http.mlbGet = async (url, params) => {
            asked.push(params.teamId);
            return { transactions: all.filter((item) => item.toTeam?.id === params.teamId || item.fromTeam?.id === params.teamId) };
        };
        const data = await liga.leagueTransactions('lidom', 30, new Date('2026-10-17T15:00:00Z'));
        expect(asked.sort()).toEqual([667, 668, 669, 670, 671, 672]);
        expect(data).toMatchObject({ startDate: '2026-09-18', endDate: '2026-10-17', supported: true });
        expect(data.transactions).toHaveLength(159);
        expect(data.transactions[0].date >= data.transactions.at(-1).date).toBe(true);
        expect(data.transactions.find((item) => item.type === 'SC')).toMatchObject({ typeDesc: 'Status Change', person: { name: 'Ismael Alcantara' }, toTeam: { abbrev: 'TOR' } });
        expect((await liga.leagueTransactions('sdc', 30)).supported).toBe(false);
    });
});

describe('ficha PRO (Bryan De La Cruz, MVP de LIDOM 2025)', () => {
    const routes = async (url, params = {}) => {
        if (url.endsWith('/league/131')) return { leagues: [{ season: '2026', numGames: 50 }] };
        if (url.endsWith('/people/650559') && /type=\[yearByYear,career\]/.test(params.hydrate)) return fixture('person-650559-bio');
        if (url.endsWith('/people/650559')) return fixture('person-650559-2025-temporada');
        if (url.endsWith('/people/650559/stats') && params.stats === 'sprayChart') return fixture('person-650559-2024-abanico');
        if (url.endsWith('/people/650559/stats')) return fixture('person-650559-2025-detalle');
        throw new Error(`sin ruta ${url}`);
    };

    it('fases, juego a juego completo (regular, Round Robin y final), splits, abanico, zonas, carrera, premios y movimientos', async () => {
        http.mlbGet = routes;
        const player = await fetchPlayerPro('lidom', 650559, 2025);
        expect(player).toMatchObject({ name: 'Bryan De La Cruz', role: 'B', number: '14', team: { abbrev: 'TOR' }, season: 2025, currentSeason: 2026 });
        expect(player.phases.map((phase) => [phase.phase, phase.g])).toEqual([['regular', 44], ['roundRobin', 18], ['final', 5]]);
        expect(player.log).toHaveLength(67);
        const byPhase = (phase) => player.log.filter((game) => game.phase === phase).length;
        expect([byPhase('regular'), byPhase('roundRobin'), byPhase('final')]).toEqual([44, 18, 5]);
        expect(player.log[0].phase).toBe('final');
        expect(player.log.every((game) => typeof game.summary === 'string')).toBe(true);
        expect(player.splits.vl.ops).toBe('1.011');
        expect(Object.keys(player.splits).sort()).toEqual(['a', 'd', 'h', 'n', 'risp', 'vl', 'vr']);
        expect(player.sprayChart).toEqual({ lf: 30, lcf: 37, cf: 22, rcf: 7, rf: 4 });
        expect(player.hotColdZones.map((map) => map.metric)).toContain('exitVelocity');
        expect(player.hotColdZones[0].zones).toHaveLength(13);
        expect(player.arsenal).toBeNull();
        expect(player.advanced).toHaveProperty('babip');
        expect(player.careerTotals.map((row) => row.phase).sort()).toEqual(['final', 'regular', 'roundRobin']);
        expect(player.career.filter((row) => row.season === 2025).map((row) => row.phase).sort()).toEqual(['final', 'regular', 'roundRobin']);
        expect(player.awards).toEqual([{ id: 'DWLMVP', name: 'DWL Most Valuable Player', season: 2025, team: expect.objectContaining({ abbrev: 'TOR' }) }]);
        expect(player.transactions).toHaveLength(7);
        expect(player.bio.mlbDebut).toBe('2021-04-11');
        // En victorias y derrotas (suman los 44 juegos de la regular) y mes a mes en orden de la temporada
        expect(player.byResult.win.g + player.byResult.loss.g).toBe(44);
        expect(player.byMonth.map((row) => `${row.year}-${row.month}`)).toEqual(['2025-10', '2025-11', '2025-12']);
    });

    it('abanico: fuera si viene en cero o si MLB repite el de la temporada anterior (Lester 2026)', () => {
        const lester = { leftField: 4, leftCenterField: 12, centerField: 15, rightCenterField: 27, rightField: 42 };
        expect(sprayChartOf(lester, { ...lester })).toBeNull();
        expect(sprayChartOf({ leftField: 0, leftCenterField: 0, centerField: 0, rightCenterField: 0, rightField: 0 }, null)).toBeNull();
        expect(sprayChartOf(lester, null)).toEqual({ lf: 4, lcf: 12, cf: 15, rcf: 27, rf: 42 });
    });
});

describe('peloteros PRO: fase y últimos 5', () => {
    const line = (id, name, stat) => ({ player: { id, fullName: name }, team: { id: 672, name: 'Tigres del Licey' }, stat });

    it('pide lastXGames con gamesBack=5 y deja last5 con sus puntos; sin `pro` la respuesta es la de siempre', async () => {
        const asked = [];
        http.mlbGet = async (url, params) => {
            if (url.endsWith('/league/131')) return { leagues: [{ season: '2026', numGames: 50 }] };
            if (url.endsWith('/teams')) return { teams: [] };
            if (url.endsWith('/stats')) {
                asked.push(params);
                if (params.stats === 'lastXGames') return { stats: [{ splits: params.group === 'hitting' ? [line(1, 'Uno', { gamesPlayed: 5, hits: 6, homeRuns: 1, rbi: 2 })] : [] }] };
                return { stats: [{ splits: params.group === 'hitting' ? [line(1, 'Uno', { gamesPlayed: 9, hits: 10, homeRuns: 2 }), line(2, 'Dos', { gamesPlayed: 3, hits: 1 })] : [] }] };
            }
            throw new Error(url);
        };
        const pro = await fetchPlayers('lidom', undefined, { gameType: 'R', primaryType: 'R', last5: true });
        const last = asked.find((params) => params.stats === 'lastXGames');
        expect(last).toMatchObject({ gamesBack: 5, gameType: 'R', playerPool: 'ALL' });
        const uno = pro.players.find((player) => player.id === 1);
        expect(uno.last5).toMatchObject({ g: 5, pts: 5 * 3 + 10 + 4 - 0 + 0, hitting: { h: 6, hr: 1 }, pitching: null });
        expect(pro.players.find((player) => player.id === 2).last5).toBeNull();
        expect(pro.gameType).toBe('R');

        clearCache();
        const base = await fetchPlayers('lidom');
        expect(Object.keys(base)).toEqual(['league', 'season', 'currentSeason', 'seasons', 'isPreviousSeason', 'teams', 'players']);
        expect(base.players.every((player) => !('last5' in player))).toBe(true);
    });

    it('otra fase: solo quien jugó en ella (Round Robin = gameType L), sin volver a la temporada anterior', async () => {
        const asked = [];
        http.mlbGet = async (url, params) => {
            if (url.endsWith('/league/131')) return { leagues: [{ season: '2026', numGames: 50 }] };
            if (url.endsWith('/teams')) return { teams: [] };
            if (url.endsWith('/stats')) {
                asked.push(`${params.stats}:${params.gameType}:${params.season}`);
                if (params.gameType === 'R' && params.stats === 'season') return { stats: [{ splits: [line(1, 'Uno', { gamesPlayed: 3, hits: 2 })] }] };
                return { stats: [{ splits: [] }] };
            }
            throw new Error(url);
        };
        const data = await fetchPlayers('lidom', undefined, { gameType: 'L', primaryType: 'R' });
        expect(data).toMatchObject({ season: 2026, isPreviousSeason: false, players: [], gameType: 'L' });
        expect(asked).toContain('season:L:2026');
        expect(asked.some((item) => item.endsWith(':2025'))).toBe(false);
    });
});


describe('rutas PRO de liga', () => {
    it('fase inválida 400, días inválidos 400, /v2/standings sin `pro` y /v2/pro/standings con él', async () => {
        http.mlbGet = routes2025({ '/stats': () => ({ stats: [{ splits: [] }] }), '/transactions': () => ({ transactions: [] }) });
        await withServer(async (base) => {
            expect((await realFetch(`${base}/v2/pro/leaders?phase=semifinal`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/pro/team-stats?phase=nada`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/pro/players?phase=nada`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/pro/transactions?days=0`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/pro/player/abc`)).status).toBe(400);
            const standingsLite = await (await realFetch(`${base}/v2/standings`)).json();
            expect(standingsLite.pro).toBeUndefined();
            expect(standingsLite.regular[0].pro).toBeUndefined();
            const pro = await realFetch(`${base}/v2/pro/standings`);
            expect(pro.headers.get('cache-control')).toContain('s-maxage=');
            expect((await pro.json()).regular[0].pro.splits.left).toBeTruthy();
            const leaders = await (await realFetch(`${base}/v2/pro/leaders?phase=final`)).json();
            expect(leaders).toMatchObject({ phase: 'final', gameType: 'W' });
        });
    });
});

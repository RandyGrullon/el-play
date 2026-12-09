import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import path from 'path';

// GET /v2/game/:pk/pro con los feeds de juegos de LIDOM de las demás pruebas (826279 con rastreo, 826244 sin rastreo).
// Además lo demás del juego PRO con respuestas reales de MLB para LIDOM: 851491 (LIC 12-2 ESC, 16 oct 2026) y su
// winProbability, la fuente ligera /v2/live, calendarios con hydrate=seriesStatus,flags,gameInfo, el duelo (splits,
// historial y zonas) y el simulador (dev:mock).
// La API es CommonJS: se carga con require para sustituir http.mlbGet.
const require = createRequire(import.meta.url);
const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => JSON.parse(gunzipSync(readFileSync(path.join(dir, 'fixtures', `${name}.json.gz`))).toString('utf8'));

const http = require('../services/http');
const fantasy = require('../services/fantasy');
const { clearCache } = require('../utils/cache');
const { getLiveFeed, resetLiveFeeds } = require('../services/liveFeed');
const { transformGame, transformScheduleGame } = require('../utils/transformers');
const app = require('../app');
const { buildGamePro, windOf, isoOfStamp } = require('../services/pro/juego');
const { transformWinProb, fetchWinProb } = require('../services/pro/juegoWinProb');
const { fetchLive, liveGame, eventFromLabel } = require('../services/pro/juegoVivo');
const { fetchMatchup, sumVs } = require('../services/pro/juegoDuelo');

const realGet = http.mlbGet;
const realFetch = globalThis.fetch;
afterEach(() => {
    http.mlbGet = realGet;
    resetLiveFeeds();
    clearCache();
    vi.useRealTimers();
});

const sMaxAge = (response) => Number((response.headers.get('cache-control') || '').match(/s-maxage=(\d+)/)?.[1]);

// La misma cuenta que la «Repetición de ayer» de la app (src/components/pro/fantasy/logic.ts, replaySteps)
const replayPoints = (detail, pro) => {
    const s = fantasy.SCORING;
    const HIT = { single: 'single', double: 'double', triple: 'triple', home_run: 'homeRun' };
    const totals = {};
    const add = (id, pts) => {
        if (id && pts) totals[id] = Math.round(((totals[id] || 0) + pts) * 10) / 10;
    };
    const byIndex = new Map(pro.plays.map((play) => [play.i, play]));
    for (const atBat of detail.atBats) {
        const event = atBat.complete ? atBat.event : null;
        if (event) {
            if (HIT[event]) {
                add(atBat.batter.id, s.batter[HIT[event]]);
                add(atBat.pitcher.id, s.pitcher.hit);
            }
            if (['walk', 'intent_walk'].includes(event)) {
                add(atBat.batter.id, s.batter.walk);
                add(atBat.pitcher.id, s.pitcher.walk);
            }
            if (event === 'hit_by_pitch') add(atBat.batter.id, s.batter.hitByPitch);
            if (/^strikeout/.test(event)) {
                add(atBat.batter.id, s.batter.strikeOut);
                add(atBat.pitcher.id, s.pitcher.strikeOut);
            }
            for (let n = 0; n < (atBat.rbi || 0); n++) add(atBat.batter.id, s.batter.rbi);
        }
        for (const runner of byIndex.get(atBat.i)?.runners ?? []) {
            if (runner.scored) {
                add(runner.id, s.batter.run);
                if (runner.earned) add(runner.pitcher ?? atBat.pitcher.id, s.pitcher.earnedRun);
            }
            if (/^stolen_base/.test(runner.event ?? '')) add(runner.id, s.batter.stolenBase);
            if (runner.out) add(atBat.pitcher.id, s.pitcher.out);
        }
    }
    add(detail.decisions?.winner?.id, s.pitcher.win);
    add(detail.decisions?.save?.id, s.pitcher.save);
    return totals;
};

describe('juego PRO (GET /v2/game/:pk/pro)', () => {
    it('jugadas con corredores, pitcheos y acciones: la repetición termina igual que los puntos del box score', () => {
        for (const name of ['feed-826279', 'feed-826244-sin-rastreo']) {
            const feed = fixture(name);
            const pro = buildGamePro(feed);
            expect(pro.plays).toHaveLength(pro.total);
            const totals = replayPoints(transformGame(feed), pro);
            const played = fantasy.playersFromFeed(feed, pro.gamePk, true).filter((player) => player.played);
            expect(played.length).toBeGreaterThan(20);
            for (const player of played) expect([player.name, totals[player.id] ?? 0]).toEqual([player.name, player.points]);
        }
    });

    it('826279: rastreo, clima, umpires, box score completo, récords y peloteros', () => {
        const pro = buildGamePro(fixture('feed-826279'));
        expect(pro).toMatchObject({ gamePk: 826279, state: 'final', tracking: { type: 'E', pitches: 284, speed: 284, breaks: 284 }, since: null, updatedAt: '2025-11-30T23:08:32.000Z' });
        expect(pro.game.weather).toEqual({ condition: 'Cloudy', tempF: 78, tempC: 26, wind: { mph: 3, text: 'In From CF', dir: 'in', field: 'CF', deg: 180 } });
        expect(pro.game.venue).toMatchObject({ id: 3049, field: { capacity: 25000, leftLine: 335, center: 411, rightLine: 335, turf: 'Grass', roof: 'Open' } });
        expect(pro.game.officials[0]).toEqual({ type: 'Home Plate', id: expect.any(Number), name: 'Domingo Paulino' });
        expect(pro.review).toEqual({ away: { used: 2, left: 1 }, home: { used: 0, left: 2 } });
        expect(pro.moundVisits).toEqual({ away: { used: 1, left: 4 }, home: { used: 3, left: 2 } });
        expect(pro.linescore[0]).toEqual({ n: 1, away: { r: 0, h: 0, e: 2, lob: 0 }, home: { r: 4, h: 3, e: 0, lob: 2 } });
        expect(pro.totals).toEqual({ away: { r: 6, h: 9, e: 2, lob: 5 }, home: { r: 5, h: 5, e: 1, lob: 7 } });
        // Box score: orden al bate (100, 200…), emergentes con su nota y la línea de cada lanzador
        const away = pro.box.away;
        expect(away.batters.map((batter) => batter.order)).toEqual([...away.batters.map((batter) => batter.order)].sort((a, b) => a - b));
        expect(away.batters.find((batter) => batter.order === 301)).toMatchObject({ note: 'a' });
        expect(away.pitchers[0]).toMatchObject({ starter: true, throws: expect.any(String), inn: expect.any(Array) });
        expect(away.totals.risp).toEqual({ h: expect.any(Number), ab: expect.any(Number) });
        expect(pro.records.longest).toMatchObject({ dist: 396, event: 'home_run' });
        expect(pro.pace.length).toBeGreaterThan(0);
        expect(pro.players[429664]).toMatchObject({ name: 'Robinson Canó', teamId: 669, pos: '2B', bats: 'L' });
        // Un pitcheo con rastreo trae su vuelo; uno sin rastreo solo número y hora
        expect(pro.plays[3].pitches[0]).toMatchObject({ n: 1, end: 76.8, ivb: 4.2, x0: expect.any(Number), vy0: expect.any(Number), t: expect.any(Number) });
        const noTracking = buildGamePro(fixture('feed-826244-sin-rastreo'));
        expect(Object.keys(noTracking.plays[3].pitches[0]).sort()).toEqual(['n', 't']);
        // Cambio de lanzador: a quién reemplaza
        const change = pro.plays.flatMap((play) => play.actions).find((action) => action.type === 'pitching_substitution');
        expect(change).toMatchObject({ player: expect.any(Number), replaced: expect.any(Number) });
    });

    it('?since=N: solo las jugadas desde la N y sin los peloteros', () => {
        const full = buildGamePro(fixture('feed-826279'));
        const part = buildGamePro(fixture('feed-826279'), full.total - 3);
        expect(part.plays.map((play) => play.i)).toEqual(full.plays.slice(-3).map((play) => play.i));
        expect(part.since).toBe(full.total - 3);
        expect(part.players).toBeUndefined();
    });

    it('viento y hora de MLB', () => {
        expect(windOf('8 mph, Out To CF')).toEqual({ mph: 8, text: 'Out To CF', dir: 'out', field: 'CF', deg: 0 });
        expect(windOf('5 mph, Out To RF')).toMatchObject({ dir: 'out', field: 'RF', deg: 45 });
        expect(windOf('4 mph, In From LF')).toMatchObject({ dir: 'in', field: 'LF', deg: 135 });
        expect(windOf('6 mph, R To L')).toEqual({ mph: 6, text: 'R To L', dir: 'cross', field: null, deg: -90 });
        expect(windOf('0 mph, None')).toMatchObject({ dir: 'calm', deg: null });
        expect(windOf('7 mph, Varies')).toMatchObject({ dir: 'varies' });
        expect(windOf('')).toBeNull();
        expect(isoOfStamp('20251130_230832')).toBe('2025-11-30T23:08:32.000Z');
    });

    it('ruta: forma, caché de un juego terminado (10 min), since inválido 400 y juego que no existe 404', async () => {
        http.mlbGet = async (url) => {
            if (/\/game\/826279\/feed\/live$/.test(url)) return fixture('feed-826279');
            if (/\/game\/12345678\/feed\/live$/.test(url)) throw Object.assign(new Error('not found'), { response: { status: 404 } });
            if (url.endsWith('/schedule')) return { dates: [{ games: [{ gamePk: 826279, gameType: 'R', seriesDescription: 'Regular Season', seriesGameNumber: 2, gamesInSeries: 3, ifNecessary: 'N' }] }] };
            if (url.endsWith('/gamePace')) return { leagues: [{ totalGames: 150, timePerGame: '03:12:00', timePerPitch: '00:00:17', pitchesPerGame: 281.4, runsPerGame: 8.71, pitchersPerGame: 9.2 }] };
            throw new Error(`sin ruta ${url}`);
        };
        const server = app.listen(0);
        await new Promise((resolve) => server.once('listening', resolve));
        const base = `http://127.0.0.1:${server.address().port}/api/v2/game`;
        try {
            const ok = await realFetch(`${base}/826279/pro`);
            expect(ok.status).toBe(200);
            expect(sMaxAge(ok)).toBe(600);
            const body = await ok.json();
            expect(Object.keys(body).sort()).toEqual(
                ['abs', 'box', 'current', 'date', 'defense', 'detailedState', 'flags', 'game', 'gamePk', 'leaguePace', 'linescore', 'moundVisits', 'notes', 'offense', 'pace', 'players', 'plays', 'reason', 'records', 'review', 'schedule', 'since', 'state', 't0', 'topPerformers', 'total', 'totals', 'tracking', 'updatedAt', 'zoneSize'].sort()
            );
            expect(body.schedule).toEqual({ gameType: 'R', description: 'Regular Season', seriesGameNumber: 2, gamesInSeries: 3, ifNecessary: false, series: null });
            expect(body.leaguePace).toEqual({ season: 2025, games: 150, minutesPerGame: 192, secondsPerPitch: 17, pitchesPerGame: 281.4, runsPerGame: 8.71, pitchersPerGame: 9.2 });
            expect(Object.keys(body.box.home).sort()).toEqual(['batters', 'bench', 'bullpen', 'info', 'notes', 'pitchers', 'totals']);

            const since = await (await realFetch(`${base}/826279/pro?since=70`)).json();
            expect(since.plays[0].i).toBe(70);
            expect(since.players).toBeUndefined();
            expect((await realFetch(`${base}/826279/pro?since=-1`)).status).toBe(400);
            expect((await realFetch(`${base}/abc/pro`)).status).toBe(400);
            const missing = await realFetch(`${base}/12345678/pro`);
            expect(missing.status).toBe(404);
            expect((await missing.json()).error).toBe('game_not_found');
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }
    });
});

// ---------------------------------------------------------------- 851491: probabilidad, feed, calendario, fuente ligera y duelo

const FINAL = fixture('feed-851491-final');
const LIVE = fixture('feed-851491-vivo-sin-rastreo');

describe('probabilidad de ganar (winProbability de 851491)', () => {
    it('WPA y presión por jugada; la jugada clave es el sencillo del turno 12 (−12,4)', () => {
        const prob = transformWinProb(fixture('winprob-851491'));
        expect(prob.plays).toHaveLength(87);
        expect(prob.plays.find((play) => play.i === 12)).toEqual({ i: 12, inning: 2, top: true, complete: true, home: 33.4, wpa: -12.4, li: 2.04, ci: 60 });
        expect(prob.key).toEqual([12, 20, 1]);
        expect(prob.last).toEqual({ home: 0, away: 100, li: 0 });
        expect(prob.plays[0].li).toBeNull();
    });

    it('antes del juego MLB da 404: lista vacía y caché corto; terminado se guarda un día', async () => {
        const calls = [];
        http.mlbGet = async (url, params) => {
            calls.push(url);
            if (url.includes('/feed/live')) return { gameData: { status: { abstractGameState: url.includes('851464') ? 'Preview' : 'Final' } } };
            if (url.includes('851464')) throw Object.assign(new Error('404'), { response: { status: 404 } });
            expect(params.fields).toContain('homeTeamWinProbabilityAdded');
            return fixture('winprob-851491');
        };
        const preview = await fetchWinProb(851464);
        expect(preview).toMatchObject({ state: 'preview', plays: [], last: null, key: [] });
        const final = await fetchWinProb(851491);
        expect(final.state).toBe('final');
        await fetchWinProb(851491);
        expect(calls.filter((url) => url.includes('851491/winProbability'))).toHaveLength(1);
    });
});

describe('getLiveFeed: un juego terminado ya no se baja en cada llamada', () => {
    it('reusa el documento final 10 min y luego lo vuelve a bajar; maxAgeMs evita llamadas seguidas', async () => {
        const realNow = Date.now;
        let now = realNow();
        Date.now = () => now;
        try {
            let calls = 0;
            http.mlbGet = async () => {
                calls += 1;
                return FINAL;
            };
            expect((await getLiveFeed(851491)).mode).toBe('full');
            expect((await getLiveFeed(851491)).mode).toBe('unchanged');
            now += 5 * 60 * 1000;
            expect((await getLiveFeed(851491)).mode).toBe('unchanged');
            expect(calls).toBe(1);
            now += 6 * 60 * 1000;
            expect((await getLiveFeed(851491)).mode).toBe('full');
            expect(calls).toBe(2);

            // En vivo: con maxAgeMs no se llama a MLB si se acaba de revisar
            http.mlbGet = async (url) => {
                calls += 1;
                return url.endsWith('diffPatch') ? [] : LIVE;
            };
            await getLiveFeed(851492);
            const before = calls;
            expect((await getLiveFeed(851492, { maxAgeMs: 3000 })).mode).toBe('unchanged');
            expect(calls).toBe(before);
            now += 4000;
            await getLiveFeed(851492, { maxAgeMs: 3000 });
            expect(calls).toBe(before + 1);
        } finally {
            Date.now = realNow;
        }
    });
});

describe('calendario con los campos nuevos (hydrate=seriesStatus,flags,gameInfo)', () => {
    it('pizarra por entradas, ficha del juego, serie y banderas (16 oct 2026)', () => {
        const games = fixture('schedule-lidom-2026-10-16-pro').dates[0].games.map((game) => transformScheduleGame(game, 'lidom'));
        const game = games.find((item) => item.gamePk === 851509);
        expect(game.innings).toHaveLength(9);
        expect(game.innings[4]).toEqual({ n: 5, away: { r: 0, h: 1, e: 0, lob: 1 }, home: { r: 2, h: 2, e: 1, lob: 3 } });
        expect(game.gameInfo).toEqual({ firstPitch: '2026-10-17T00:13:00.000Z', durationMin: 176, delayMin: 73 });
        expect(game.series).toMatchObject({ total: 1, leaderId: 670, over: true });
        expect(game.flags).toEqual({ noHitter: false, perfectGame: false });
        expect(game).toMatchObject({ doubleHeader: null, gameNumber: 1, seriesGameNumber: 1, gamesInSeries: 1, ifNecessary: false });
    });

    it('doble juego y pospuesto por lluvia (21 nov 2025)', () => {
        const games = fixture('schedule-lidom-2025-11-21-doble-y-pospuesto').dates.flatMap((date) => date.games).map((game) => transformScheduleGame(game, 'lidom'));
        expect(games.find((game) => game.gamePk === 826364)).toMatchObject({ doubleHeader: 'Y', gameNumber: 2 });
        const rain = games.find((game) => game.gamePk === 826317);
        expect(rain).toMatchObject({ detailedState: 'Postponed', reason: 'Rain', innings: [], totals: null });
    });

    it('serie final: juego 5 de 7, Escogido campeón 4-1', () => {
        const game = transformScheduleGame(fixture('schedule-837760-serie').dates[0].games[0], 'lidom');
        expect(game.series).toEqual({ name: 'LIDOM Championship', game: 5, total: 7, over: true, tied: false, leaderId: 671, wins: 4, losses: 1, championship: true });
        expect(game).toMatchObject({ seriesGameNumber: 5, gamesInSeries: 7 });
    });

    it('si MLB no manda los campos nuevos, no truena (calendario de 2025 sin hidratar)', () => {
        const cards = fixture('schedule-lidom-2025-11-28').dates.flatMap((date) => date.games).map((game) => transformScheduleGame(game, 'lidom'));
        expect(cards[0]).toMatchObject({ series: null, flags: null, gameInfo: null });
        expect(cards[0].innings.length).toBeGreaterThan(0);
    });
});

describe('fuente ligera /api/v2/live', () => {
    it('solo los juegos de hoy, livianos', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-10-17T15:00:00Z'));
        http.mlbGet = async (url, params) => {
            expect(params.fields).toContain('previousPlay');
            return fixture('live-lidom-2026-10-17');
        };
        const slate = await fetchLive('lidom');
        expect(slate.day).toBe('2026-10-17');
        expect(slate.games.map((game) => game.gamePk)).toEqual([851464, 851558, 851536]);
        expect(slate.games[0]).toEqual({
            gamePk: 851464, state: 'preview', detailedState: 'Scheduled', reason: null, date: '2026-10-17T21:00:00Z',
            away: { id: 670, abbrev: 'GIG', score: null }, home: { id: 672, abbrev: 'LIC', score: null }, noHitter: false, perfectGame: false
        });
        expect(JSON.stringify(slate).length).toBeLessThan(2048);
    });

    it('un juego en vivo trae conteo, corredores, bateador, lanzador y la última jugada (estructura real del calendario)', () => {
        const game = fixture('live-lidom-2026-10-17').dates[0].games.find((item) => item.gamePk === 851509);
        const live = liveGame({ ...game, status: { abstractGameState: 'Live', detailedState: 'In Progress' }, linescore: { ...game.linescore, outs: 2, balls: 1, strikes: 2, offense: { ...game.linescore.offense, first: { id: 1 } } } }, 'lidom');
        expect(live).toMatchObject({
            state: 'live',
            inning: 9,
            isTop: true,
            balls: 1,
            strikes: 2,
            outs: 2,
            runners: { first: true, second: false, third: false },
            batter: { id: 683546, name: 'Albert Fabian' },
            pitcher: { id: 666768, name: 'Anderson Pilar' },
            last: { event: 'force_out', label: 'Forceout', away: 1, home: 4 }
        });
    });

    it('la etiqueta de la última jugada se pasa al código de MLB', () => {
        expect(eventFromLabel('Home Run')).toBe('home_run');
        expect(eventFromLabel('Groundout')).toBe('field_out');
        expect(eventFromLabel('Grounded Into DP')).toBe('grounded_into_double_play');
        expect(eventFromLabel('Strikeout')).toBe('strikeout');
        expect(eventFromLabel(null)).toBeNull();
    });
});

describe('duelo: splits, historial y zonas (Lester contra Medina, 2025)', () => {
    const data = fixture('duelo-lester-medina-2025');
    const stub = () => {
        http.mlbGet = async (url, params) => {
            const lester = url.includes('/623507/');
            if (params.stats === 'statSplits') return lester ? data.splitsLester : data.splitsMedina;
            if (params.stats === 'hotColdZones') return lester ? data.zonesLester : data.zonesMedina;
            if (params.stats === 'vsPlayer') return data.vsLesterMedina;
            throw new Error(`sin ruta ${url}`);
        };
    };

    it('contra zurdos y derechos de LIDOM, historial y zonas', async () => {
        stub();
        const matchup = await fetchMatchup({ batter: 623507, pitcher: 658431, league: 'lidom', season: 2025 });
        expect(matchup.batter.splits.season).toBe(2025);
        expect(matchup.batter.splits.vl).toMatchObject({ pa: 66, avg: '.283', ops: '.896' });
        expect(matchup.batter.splits.vr).toMatchObject({ pa: 152, ops: '.716' });
        expect(matchup.pitcher.splits.vl).toMatchObject({ avg: '.130', ops: '.429', pa: 55 });
        expect(matchup.vs).toEqual({ scope: 'lidom', seasons: ['2025'], line: expect.objectContaining({ pa: 3, ab: 2, h: 0, bb: 1, avg: '.000', obp: '.333', ops: '.333' }) });
        expect(Object.keys(matchup.batter.zones.metrics)).toContain('exitVelocity');
        expect(matchup.batter.zones.metrics.battingAverage).toHaveLength(13);
        expect(Object.keys(matchup.pitcher.zones.metrics)).toContain('earnedRunAverage');
    });

    it('si una parte falla, el resto del duelo sale igual', async () => {
        stub();
        const base = http.mlbGet;
        http.mlbGet = async (url, params) => (params.stats === 'vsPlayer' ? Promise.reject(new Error('caída')) : base(url, params));
        const matchup = await fetchMatchup({ batter: 623507, pitcher: 658431, league: 'lidom', season: 2025 });
        expect(matchup.vs).toBeNull();
        expect(matchup.batter.splits).not.toBeNull();
    });

    it('el historial solo suma juegos entre equipos de LIDOM', () => {
        const line = sumVs([{ stat: { plateAppearances: 4, atBats: 4, hits: 2, homeRuns: 1 } }, { stat: { plateAppearances: 2, atBats: 1, hits: 0, baseOnBalls: 1 } }]);
        expect(line).toMatchObject({ pa: 6, ab: 5, h: 2, hr: 1, bb: 1, avg: '.400', obp: '.500', slg: '1.000', ops: '1.500' });
    });
});

describe('rutas PRO del juego: probabilidad, duelo y zonas', () => {
    it('/v2/game/:pk/winprob, /v2/matchup y /v2/zones validan y cachean', async () => {
        const data = fixture('duelo-lester-medina-2025');
        http.mlbGet = async (url, params) => {
            if (url.endsWith('/winProbability')) return fixture('winprob-851491');
            if (url.includes('/feed/live')) return { gameData: { status: { abstractGameState: 'Final' } } };
            if (params?.stats === 'hotColdZones') return data.zonesMedina;
            if (params?.stats === 'statSplits') return data.splitsMedina;
            throw new Error(`sin ruta ${url}`);
        };
        const server = app.listen(0);
        await new Promise((resolve) => server.once('listening', resolve));
        const base = `http://127.0.0.1:${server.address().port}/api`;
        try {
            const prob = await realFetch(`${base}/v2/game/851491/winprob`);
            expect(sMaxAge(prob)).toBe(86400);
            expect((await prob.json()).key[0]).toBe(12);

            const zones = await realFetch(`${base}/v2/zones/658431?group=pitching&season=2025`);
            expect(sMaxAge(zones)).toBe(21600);
            expect(await zones.json()).toMatchObject({ id: 658431, group: 'pitching', season: 2025 });

            const matchup = await (await realFetch(`${base}/v2/matchup?pitcher=658431&season=2025`)).json();
            expect(matchup.batter).toBeNull();
            expect(matchup.pitcher.splits.vl.avg).toBe('.130');

            expect((await realFetch(`${base}/v2/game/12/winprob`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/matchup`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/matchup?batter=abc`)).status).toBe(400);
            expect((await realFetch(`${base}/v2/zones/658431?group=fielding`)).status).toBe(400);
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }
    });
});

describe('datos simulados (dev:mock) para las rutas PRO', () => {
    const mock = require('../mock');
    const today = new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
    const liveGameMock = mock.gamesForDay(today).find((game) => game.mode === 'live');

    it('el juego simulado en vivo trae rastreo (donde hay Trackman), corredores, defensa, retos ABS y banca coherentes', () => {
        const feed = mock.buildFeed(liveGameMock);
        const pro = buildGamePro(feed);
        const lite = transformGame(feed);
        expect(pro.state).toBe('live');
        expect(pro.tracking.speed).toBe(pro.tracking.pitches);
        // El Julián Javier no tiene Trackman (como los batazos): ahí los pitcheos no traen quiebres ni vuelo
        expect(pro.tracking.breaks).toBe(feed.gameData.game.gamedayType === 'E' ? pro.tracking.pitches : 0);
        expect(pro.plays.map((play) => play.pitches.length)).toEqual(lite.atBats.map((atBat) => atBat.pitches.length));
        // Entre entradas la ofensiva ya es la del equipo que viene a batear (como MLB); en juego, el duelo del Lite
        if (['Top', 'Bottom'].includes(feed.liveData.linescore.inningState)) {
            expect(pro.offense.batter.id).toBe(lite.matchup.batter.id);
            expect(pro.defense.pitcher.id).toBe(lite.matchup.pitcher.id);
        }
        expect(pro.totals.away.r).toBe(lite.away.runs);
        expect(pro.totals.home.h).toBe(lite.home.hits);
        const complete = pro.plays.slice(0, -1);
        expect(complete.every((play) => play.runners.length > 0)).toBe(true);
        expect(pro.box.home.bench).toHaveLength(3);
        expect(pro.box.home.bench[0].season).toMatchObject({ avg: expect.stringMatching(/^\.\d{3}$/), ops: expect.stringMatching(/^\.?\d?\.?\d{3}$/) });
        expect(pro.game.weather.wind.deg).not.toBeUndefined();
        expect(pro.game.officials).toHaveLength(4);
        expect(pro.abs.away.ok + pro.abs.away.fail).toBeLessThanOrEqual(4);
        expect(Object.keys(pro.players).length).toBeGreaterThan(20);
    });

    it('un juego simulado terminado: la repetición termina igual que los puntos del box score', () => {
        const yesterday = new Date(Date.now() - 28 * 3600000).toISOString().slice(0, 10);
        for (const game of mock.gamesForDay(yesterday)) {
            const feed = mock.buildFeed(game);
            const pro = buildGamePro(feed);
            const totals = replayPoints(transformGame(feed), pro);
            const played = fantasy.playersFromFeed(feed, pro.gamePk, true).filter((player) => player.played);
            expect(played.length).toBeGreaterThan(15);
            for (const player of played) expect([player.name, totals[player.id] ?? 0]).toEqual([player.name, player.points]);
            // Los cambios de lanzador dicen a quién reemplazan
            for (const change of pro.plays.flatMap((play) => play.actions).filter((action) => action.type === 'pitching_substitution')) {
                expect(change).toMatchObject({ player: expect.any(Number), replaced: expect.any(Number) });
            }
        }
    });

    it('winProbability, splits, zonas, historial y calendario por juego también se simulan', async () => {
        const prob = transformWinProb(await mock.get(`https://statsapi.mlb.com/api/v1/game/${liveGameMock.gamePk}/winProbability`));
        expect(prob.plays.length).toBeGreaterThan(5);
        expect(prob.plays.every((play) => play.home >= 0 && play.home <= 100)).toBe(true);
        const batter = liveGameMock.awayId * 1000 + 1;
        const pitcher = liveGameMock.homeId * 1000 + 50;
        http.mlbGet = (url, params) => mock.get(url, params);
        const matchup = await fetchMatchup({ batter, pitcher, league: 'lidom', season: 2026 });
        expect(matchup.batter.splits.vl.avg).toMatch(/^\.\d{3}$|^1\.000$/);
        expect(matchup.pitcher.splits.vr.avg).toMatch(/^\.\d{3}$|^1\.000$/);
        expect(matchup.pitcher.zones.metrics.battingAverage).toHaveLength(13);
        expect(matchup.vs.line.pa).toBeGreaterThan(0);
        const schedule = await mock.get('https://statsapi.mlb.com/api/v1/schedule', { gamePk: liveGameMock.gamePk, hydrate: 'seriesStatus' });
        expect(schedule.dates[0].games[0].seriesStatus).toBeDefined();
    });
});

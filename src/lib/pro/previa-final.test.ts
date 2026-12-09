import { describe, expect, it } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import path from 'path';
import type { AtBat, GameDetail } from '../../types';
import type { CalendarGame, ProPlayerRow } from '../../types/pro-liga';
import type { GamePro, WinProb } from './juego';
import {
    bestHitter,
    bestPitcher,
    bestStrikeout,
    betterSide,
    bigInning,
    biggestLead,
    clock,
    clubNames,
    countBeforeLast,
    cumulativeRuns,
    dayText,
    decisiveInning,
    figureMinimums,
    floorAfter,
    fmtPct3,
    halfInning,
    headToHeadRows,
    inningStarts,
    ipToOuts,
    keySwings,
    leadStory,
    leadChange,
    leagueRunsPerGame,
    maxLeverage,
    outsToIp,
    parseStreak,
    peakFor,
    pitchSpot,
    pitcherSpans,
    pythagorean,
    reliefStrikeouts,
    scoreBefore,
    scorersOf,
    seasonSeries,
    situationBefore,
    skyKey,
    strikePct,
    toKmh,
    venueByName,
    windKind,
    winPct
} from './previa-final';

// Juego real 851491 (LIC 12-2 ESC, 16 oct 2026) transformado con el mismo código del servidor
const require = createRequire(import.meta.url);
const fixtures = path.resolve(process.cwd(), 'server/tests/fixtures');
const fixture = (name: string) => JSON.parse(gunzipSync(readFileSync(path.join(fixtures, `${name}.json.gz`))).toString('utf8'));
const { transformGame } = require('../../../server/utils/transformers');
const { transformGamePro } = require('../../../server/services/pro/juegoPro');
const { transformWinProb } = require('../../../server/services/pro/juegoWinProb');

const FEED = fixture('feed-851491-final');
const game: GameDetail = transformGame(FEED);
const pro: GamePro = transformGamePro(FEED);
const winProb: WinProb = { gamePk: 851491, state: 'final', ...transformWinProb(fixture('winprob-851491')) };

describe('cifras de la previa', () => {
    it('récord pitagórico con exponente 1.83 (el del diseño: GIG .927, LIC .964)', () => {
        expect(fmtPct3(pythagorean(4, 1))).toBe('.927');
        expect(fmtPct3(pythagorean(12, 2))).toBe('.964');
        expect(pythagorean(0, 0)).toBeNull();
        expect(pythagorean(null, 3)).toBeNull();
        expect(fmtPct3(1)).toBe('1.000');
    });

    it('porcentaje, mejor lado y racha', () => {
        expect(winPct({ wins: 1, losses: 0 })).toBe(1);
        expect(winPct({ wins: 0, losses: 0 })).toBeNull();
        expect(betterSide(3, 10)).toBe('right');
        expect(betterSide(1, 2, true)).toBe('left');
        expect(betterSide(2, 2)).toBeNull();
        expect(betterSide(null, 2)).toBeNull();
        expect(parseStreak('W1')).toEqual({ type: 'W', count: 1 });
        expect(parseStreak('L12')).toEqual({ type: 'L', count: 12 });
        expect(parseStreak('-')).toBeNull();
    });

    it('promedio de carreras de la liga con las sumas, no promedio de promedios', () => {
        expect(leagueRunsPerGame([{ runsScored: 12, wins: 1, losses: 0 }, { runsScored: 2, wins: 0, losses: 1 }, { runsScored: 1, wins: 0, losses: 1 }])).toBe(5);
        expect(leagueRunsPerGame([])).toBeNull();
    });

    it('formatos: reloj, km/h y entradas', () => {
        expect(clock(213)).toBe('3:33');
        expect(clock(null)).toBeNull();
        expect(toKmh(4)).toBe(6);
        expect(outsToIp(7)).toBe('2.1');
        expect(ipToOuts('1.2')).toBe(5);
        expect(ipToOuts('x')).toBeNull();
        expect(strikePct(74, 52)).toBe(70);
        expect(strikePct(0, 0)).toBeNull();
    });

    it('viento y cielo de MLB', () => {
        expect(windKind('In From LF')).toEqual({ kind: 'in', field: 'LF' });
        expect(windKind('Out To CF')).toEqual({ kind: 'out', field: 'CF' });
        expect(windKind('R To L').kind).toBe('cross-rl');
        expect(windKind('Calm').kind).toBe('calm');
        expect(windKind(null).kind).toBeNull();
        expect(skyKey('Cloudy')).toBe('cloudy');
        expect(skyKey('Partly Cloudy')).toBe('partlyCloudy');
        expect(skyKey('Sunny')).toBe('sunny');
        expect(skyKey('')).toBeNull();
    });
});

const calendarGame = (gamePk: number, date: string, away: number, home: number, state: CalendarGame['state'], score: [number, number] | null = null): CalendarGame => ({
    gamePk,
    date,
    day: date.slice(0, 10),
    gameType: 'R',
    phase: 'regular',
    state,
    detailedState: state,
    reason: null,
    startTimeTBD: false,
    away: { id: away, score: score?.[0] ?? null, isWinner: score ? score[0] > score[1] : null },
    home: { id: home, score: score?.[1] ?? null, isWinner: score ? score[1] > score[0] : null },
    venue: home === 670 ? 'Estadio Julian Javier' : 'Estadio Quisqueya Juan Marichal',
    description: null,
    doubleHeader: null,
    gameNumber: 1,
    seriesGameNumber: 1,
    gamesInSeries: 1,
    ifNecessary: false,
    dayNight: 'night'
});

describe('cabecera PRO y textos por idioma', () => {
    it('nombre corto del club y lo de abajo sin repetir: Licey / Tigres, Gigantes / Cibao', () => {
        expect(clubNames({ abbrev: 'LIC', name: 'Tigres del Licey', teamName: 'Tigres' })).toEqual({ title: 'Licey', sub: 'Tigres' });
        expect(clubNames({ abbrev: 'ESC', name: 'Leones del Escogido', teamName: 'Leones' })).toEqual({ title: 'Escogido', sub: 'Leones' });
        expect(clubNames({ abbrev: 'GIG', name: 'Gigantes del Cibao', teamName: 'Gigantes' })).toEqual({ title: 'Gigantes', sub: 'Cibao' });
        expect(clubNames({ abbrev: 'AGU', name: 'Águilas Cibaeñas', teamName: 'Águilas' })).toEqual({ title: 'Águilas', sub: 'Cibaeñas' });
        expect(clubNames({ abbrev: 'TOR', name: 'Toros del Este', teamName: 'Toros' })).toEqual({ title: 'Toros', sub: 'Este' });
        // Selección: el nombre ya es todo, no hay segunda línea
        expect(clubNames({ abbrev: 'DOM', name: 'Dominican Republic', teamName: 'Dominican Republic' })).toEqual({ title: 'Dominican Republic', sub: null });
        expect(clubNames({ abbrev: 'LIC', name: 'Tigres del Licey', teamName: 'Tigres' }).title).toBe(clubNames({ abbrev: 'LIC', name: 'Tigres del Licey' }).title);
        expect(game.away.abbrev).toBe('LIC');
        expect(clubNames(game.away)).toEqual({ title: 'Licey', sub: 'Tigres' });
    });

    it('cara a cara: las filas sin dato de MLB no salen', () => {
        const none = { home: null, away: null, diff: null, scored: null, allowed: null };
        expect(headToHeadRows(none, none)).toEqual({ homeAway: false, diff: false, scored: false, allowed: false });
        const real = { home: { wins: 0, losses: 0 }, away: { wins: 1, losses: 0 }, diff: 3, scored: 4, allowed: 1 };
        expect(headToHeadRows(real, none)).toEqual({ homeAway: true, diff: true, scored: true, allowed: true });
        expect(headToHeadRows({ ...none, diff: 0 }, none).diff).toBe(true);
    });

    it('el día del próximo choque va en el orden de cada idioma', () => {
        const date = '2026-10-20T23:00:00Z';
        expect(dayText(date, 'es', 'America/Santo_Domingo')).toBe('martes 20');
        expect(dayText(date, 'en', 'America/Santo_Domingo')).toBe('Tuesday, October 20');
    });
});

describe('serie particular', () => {
    const list = [
        calendarGame(3, '2026-10-30T23:00:00Z', 672, 670, 'preview'),
        calendarGame(1, '2026-10-12T23:00:00Z', 670, 672, 'final', [4, 2]),
        calendarGame(9, '2026-10-14T23:00:00Z', 670, 672, 'postponed'),
        calendarGame(2, '2026-10-17T21:00:00Z', 670, 672, 'preview'),
        calendarGame(4, '2026-11-07T21:00:00Z', 670, 672, 'preview')
    ];

    it('cuenta los ganados, ubica el juego de hoy y el siguiente (sin pospuestos)', () => {
        const series = seasonSeries(list, 670, 672, 2);
        expect(series.games.map((game) => game.gamePk)).toEqual([1, 2, 3, 4]);
        expect(series.wins).toEqual({ 670: 1, 672: 0 });
        expect(series.leaderId).toBe(670);
        expect(series.index).toBe(2);
        expect(series.next?.gamePk).toBe(3);
        expect(series.later.map((game) => game.gamePk)).toEqual([4]);
    });

    it('sin juegos jugados no hay líder', () => {
        const series = seasonSeries(list.filter((game) => game.state === 'preview'), 670, 672, 2);
        expect(series.leaderId).toBeNull();
        expect(series.index).toBe(1);
    });

    it('el parque del calendario se encuentra aunque MLB no lleve tildes', () => {
        const venues = [{ id: 3057, name: 'Estadio Julián Javier', city: 'San Francisco de Macorís', country: null, field: null, homeOf: [670] }];
        expect(venueByName(venues, 'Estadio Julian Javier')?.city).toBe('San Francisco de Macorís');
        expect(venueByName(venues, 'Otro')).toBeNull();
        expect(venueByName(null, 'Estadio Julian Javier')).toBeNull();
    });
});

const row = (id: number, teamId: number, hitting: Partial<NonNullable<ProPlayerRow['hitting']>> | null, pitching: Partial<NonNullable<ProPlayerRow['pitching']>> | null) =>
    ({ id, name: `P${id}`, teamId, pos: hitting ? '1B' : 'P', number: null, role: hitting ? 'B' : 'P', hitting, pitching, g: 1, pts: 0, ppg: 0, last5: null }) as unknown as ProPlayerRow;

describe('figuras de cada equipo', () => {
    it('mínimos: 100 AP y 20 IP con la temporada completa; 3 AP y 3 IP tras un juego', () => {
        expect(figureMinimums(50)).toEqual({ pa: 100, outs: 60 });
        expect(figureMinimums(1)).toEqual({ pa: 3, outs: 9 });
        expect(figureMinimums(10)).toEqual({ pa: 20, outs: 12 });
    });

    it('mejor OPS y mejor EFE del equipo con el mínimo', () => {
        const players = [
            row(1, 670, { pa: 150, ops: '.840' }, null),
            row(2, 670, { pa: 20, ops: '1.500' }, null),
            row(3, 672, { pa: 150, ops: '.900' }, null),
            row(4, 670, null, { outs: 66, era: '1.64' }),
            row(5, 670, null, { outs: 30, era: '0.00' }),
            row(6, 670, null, { outs: 90, era: '1.64' })
        ];
        expect(bestHitter(players, 670, { pa: 100, outs: 60 })?.id).toBe(1);
        expect(bestPitcher(players, 670, { pa: 100, outs: 60 })?.id).toBe(6);
        expect(bestHitter(players, 671, { pa: 100, outs: 60 })).toBeNull();
    });
});

const turn = (i: number, inning: number, top: boolean, away: number, home: number) => ({ i, inning, top, away, home }) as unknown as AtBat;

describe('cómo se ganó el juego', () => {
    it('de principio a fin, retomando la ventaja, remontando o dejándolo en el terreno', () => {
        expect(leadStory([turn(0, 1, true, 2, 0), turn(1, 1, false, 2, 0), turn(2, 2, true, 3, 0)], 'away')?.kind).toBe('wire');
        expect(leadStory([turn(0, 1, true, 0, 0), turn(1, 1, false, 0, 1), turn(2, 2, true, 0, 1), turn(3, 3, true, 2, 1)], 'away')).toEqual({ kind: 'comeback', inning: 3, top: true });
        expect(leadStory([turn(0, 1, true, 1, 0), turn(1, 1, false, 1, 1), turn(2, 4, false, 1, 2), turn(3, 5, true, 1, 2)], 'home')).toEqual({ kind: 'comeback', inning: 4, top: false });
        expect(leadStory([turn(0, 1, true, 0, 1), turn(1, 2, true, 1, 1), turn(2, 3, false, 1, 2), turn(3, 4, true, 1, 2)], 'home')).toEqual({ kind: 'retook', inning: 3, top: false });
        expect(leadStory([turn(0, 1, true, 0, 0), turn(1, 9, true, 1, 0), turn(2, 9, false, 1, 2)], 'home')?.kind).toBe('walkoff');
        expect(leadStory([turn(0, 1, true, 0, 0)], 'away')).toBeNull();
    });
});

describe('juego final real 851491 (LIC 12-2 ESC)', () => {
    it('marcador acumulado y mayor ventaja: +11 de LIC en la 9.ª', () => {
        expect(cumulativeRuns(game.linescore, 'away')).toEqual([1, 3, 6, 6, 7, 10, 11, 11, 12]);
        expect(biggestLead(game.linescore)).toEqual({ side: 'away', lead: 11, inning: 9, top: true });
    });

    it('la jugada que lo cambió todo es el sencillo de Mejía (turno 12): +12.4, de 54.2 % a 66.6 %', () => {
        const [first, second] = keySwings(winProb, game.atBats);
        expect(first.atBat.batter.name).toBe('Francisco Mejía');
        expect(first.side).toBe('away');
        expect(first.gain).toBeCloseTo(12.4, 5);
        expect(first.before).toBe(54.2);
        expect(first.after).toBe(66.6);
        expect(second.atBat.i).toBe(20);
        expect(maxLeverage(winProb)).toBe(2.04);
    });

    it('antes del sencillo de Mejía: 1 out y corredores en 1.ª y 2.ª; anota Alcántara y LIC pasa al frente 2-1', () => {
        expect(situationBefore(game.atBats, pro.plays, 12)).toEqual({ outs: 1, bases: { first: true, second: true, third: false } });
        const play = pro.plays.find((item) => item.i === 12);
        expect(scorersOf(play)).toEqual([682634]);
        const atBat = game.atBats.find((item) => item.i === 12) as AtBat;
        expect(scoreBefore(game.atBats, 12)).toEqual({ away: 1, home: 1 });
        expect(leadChange(scoreBefore(game.atBats, 12), atBat, 'away')).toBe('ahead');
        expect(leadChange({ away: 2, home: 1 }, { away: 5, home: 1 }, 'away')).toBe('extend');
        expect(leadChange({ away: 0, home: 1 }, { away: 1, home: 1 }, 'away')).toBe('tie');
        expect(leadChange({ away: 0, home: 3 }, { away: 1, home: 3 }, 'away')).toBe('cut');
        expect(leadChange({ away: 1, home: 1 }, { away: 1, home: 1 }, 'away')).toBeNull();
    });

    it('LIC retomó la ventaja en la 2.ª y no la soltó; el pico de ESC y el piso de LIC desde ahí', () => {
        expect(decisiveInning(game.atBats, 'away')).toEqual({ inning: 2, top: true, walkOff: false });
        // LIC iba 1-0, ESC empató en la 1.ª y LIC volvió al frente en la 2.ª para siempre: «retomó»
        expect(leadStory(game.atBats, 'away')).toEqual({ kind: 'retook', inning: 2, top: true });
        const peak = peakFor(winProb, 'home');
        expect(peak?.play.inning).toBe(2);
        expect(peak?.value).toBeGreaterThan(50);
        const floor = floorAfter(winProb, 'away', 12);
        expect(floor).not.toBeNull();
        expect(floor!).toBeGreaterThanOrEqual(60);
        expect(inningStarts(winProb.plays)[0]).toEqual({ index: 0, inning: 1 });
        expect(inningStarts(winProb.plays)).toHaveLength(9);
    });

    it('mejor ponche: lo da la probabilidad, del lado del lanzador', () => {
        const best = bestStrikeout(winProb, game.atBats);
        expect(best).not.toBeNull();
        expect(best!.atBat.event?.startsWith('strikeout')).toBe(true);
        expect(best!.gain).toBeGreaterThan(0);
        expect(countBeforeLast(best!.atBat)).toMatch(/^\d-\d$/);
    });

    it('la entrada grande: 3 carreras y 5 hits de LIC en la 6.ª (a igualdad de carreras, la de más hits)', () => {
        const big = bigInning(pro.linescore, game.linescore);
        expect(big).toEqual({ inning: 6, side: 'away', runs: 3, hits: 5 });
        const turns = halfInning(game.atBats, 6, 'away');
        expect(turns.length).toBeGreaterThan(3);
        expect(turns.every((atBat) => atBat.top)).toBe(true);
    });

    it('barras del bullpen: Medina abre y lanza 5 entradas; Rivera entra con outs en la 4.ª', () => {
        const away = pitcherSpans('away', pro.box.away.pitchers, game.atBats);
        expect(away[0]).toMatchObject({ starter: true, start: 0, length: 5, openedInning: true });
        expect(away.slice(1).every((span) => span.openedInning)).toBe(true);
        const home = pitcherSpans('home', pro.box.home.pitchers, game.atBats);
        const rivera = home.find((span) => span.id === 602993)!;
        expect(rivera.ir).toBe(3);
        expect(rivera.start).toBeGreaterThan(3);
        expect(rivera.start).toBeLessThan(4);
        expect(rivera.openedInning).toBe(false);
    });

    it('relevista con más ponches', () => {
        const best = reliefStrikeouts(game);
        expect(best?.k).toBe(3);
        expect(best?.side).toBe('home');
    });

    it('dónde fue un pitcheo para el bateador', () => {
        expect(pitchSpot({ x: -0.8, z: 3.5, top: 3.3, bot: 1.5, zone: 11 }, 'R')).toEqual({ height: 'high', side: 'inside', inZone: false });
        expect(pitchSpot({ x: -0.8, z: 1.6, top: 3.3, bot: 1.5, zone: 7 }, 'L')).toEqual({ height: 'low', side: 'outside', inZone: true });
        expect(pitchSpot({ x: null, z: null, top: null, bot: null, zone: null }, 'R')).toBeNull();
    });
});

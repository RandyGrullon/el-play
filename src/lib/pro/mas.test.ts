import { describe, it, expect } from 'vitest';
import type { AtBat, GameDetail, GameTeam, Pitch, ScheduleGame } from '../../types';
import type { ProPlay } from './juego';
import type { CalendarGame, ProStandingRow, SeasonCalendar, Transaction } from '../../types/pro-liga';
import { enqueuePlays, forMode, missedSummary, newPlayEvents, pitchingChangeNames, stealRunner, type PlayEvent } from '../playEvents';
import { alertGamesOf, formatMetric, metricBar, moveKind, movePosition, movesOf, parseStreak, plain, teamCardOf } from './mas';
import { BASES_FT, battedFlight, fieldOf, flightAt, flightMs, gamedayToFeet, runnerPath, wallAt, wallCrossing, GENERIC_FIELD } from '../../components/pro/animaciones/field';
import { fieldScript, hasProScene, mergeRunners, runnerAt, sceneTotal } from '../../components/pro/animaciones/scenes';
import { showcaseScenes, snapshotUpTo, battedWithSpot } from '../../components/pro/animaciones/showcase';
import { titlesByTeam } from '../../components/pro/mas/LeagueHistory';
import type { LeagueHistory } from '../../types/pro-liga';

// Modo PRO, parte «Más y animaciones»: eventos nuevos de jugada, cola, «Te lo perdiste», geometría del mini campo,
// guion de cada escena, escenas de la vitrina y ayudas de Más. Las pruebas de siempre de playEvents siguen en lib.test.ts.

const team = (id: number, abbrev: string, runs = 0, hits = 0): GameTeam => ({ id, abbrev, name: abbrev, logo: '', color: '#0069e0', record: null, teamName: abbrev, runs, hits, errors: 0, lob: 0, isWinner: false });

const pitch = (overrides: Partial<Pitch> = {}): Pitch => ({
    n: 1, x: 0, z: 2.5, top: 3.4, bot: 1.6, r: 'inplay', code: 'X', call: 'In play', type: 'SL', typeDesc: 'Slider', mph: 85.1, spin: 2400, zone: 5, b: 0, s: 1, ...overrides
});

let nextIndex = 0;
const ab = (overrides: Partial<AtBat> = {}): AtBat => {
    const i = overrides.i ?? nextIndex++;
    return {
        i, inning: 1, top: true, complete: true, scoring: false,
        batter: { id: 100 + i, name: `Bateador ${i}`, side: 'R' }, pitcher: { id: 900, name: 'Lanzador Uno', hand: 'R' },
        event: 'field_out', eventLabel: 'Flyout', desc: '', rbi: 0, away: 0, home: 0, outs: 1, pitches: [pitch({ hit: { ev: 92, la: 28, dist: 334, x: 180, y: 90, traj: 'fly_ball' } })], actions: [],
        ...overrides
    };
};

const game = (atBats: AtBat[], extra: Partial<GameDetail> = {}): GameDetail =>
    ({
        gamePk: 851491, league: 'lidom', state: 'live', detailedState: 'In Progress', reason: null, date: '2026-10-16T23:30:00Z', venue: 'Estadio Quisqueya', weather: null,
        description: null, scheduledInnings: 9, away: team(672, 'LIC'), home: team(671, 'ESC'), inning: { n: 1, ordinal: '1st', isTop: true, state: 'Top' },
        count: { balls: 0, strikes: 0, outs: 0 }, runners: { first: null, second: null, third: null }, matchup: null, probables: { away: null, home: null },
        linescore: [], atBats, currentAtBat: null, box: { away: { batters: [], pitchers: [], totals: {} }, home: { batters: [], pitchers: [{ id: 901, name: 'Michael Arias' }, { id: 900, name: 'Lanzador Uno' }], totals: {} } },
        decisions: { winner: null, loser: null, save: null }, topPerformers: [], updatedAt: null, ...extra
    }) as unknown as GameDetail;

describe('PRO: eventos nuevos entre dos lecturas del juego', () => {
    it('base por bolas y error salen igual en el Lite y en el PRO', () => {
        const prev = game([ab({ i: 0 })]);
        const next = game([ab({ i: 0 }), ab({ i: 1, event: 'walk', eventLabel: 'Walk', pitches: [] }), ab({ i: 2, event: 'field_error', eventLabel: 'Field Error' })]);
        expect(newPlayEvents(prev, next).map((event) => [event.kind, event.walk ?? null])).toEqual([
            ['walk', 'bb'],
            ['error', null]
        ]);
        expect(newPlayEvents(prev, next, { pro: true }).map((event) => [event.kind, event.walk ?? null])).toEqual([
            ['walk', 'bb'],
            ['error', null]
        ]);
    });

    it('robo, WP y cambio de lanzador salen de las acciones nuevas, en el orden del juego', () => {
        const actions = [
            { event: 'stolen_base_3b', desc: 'Erik González steals (1) 3rd base.' },
            { event: 'pitching_substitution', desc: 'Pitching Change: Michael Arias replaces Lanzador Uno.' },
            { event: 'wild_pitch', desc: 'Wild pitch by pitcher Michael Arias. Cristhian Adames to 2nd.' }
        ];
        const prev = game([ab({ i: 0 }), ab({ i: 1, complete: false, event: null, actions: [] })]);
        const next = game([ab({ i: 0 }), ab({ i: 1, complete: false, event: null, actions })]);
        const events = newPlayEvents(prev, next, { pro: true });
        expect(events.map((event) => event.kind)).toEqual(['steal', 'pitchingChange', 'wildPitch']);
        expect(events[0].steal).toEqual({ base: 3, caught: false, runner: { id: null, name: 'Erik González' } });
        expect(events[0].team.abbrev).toBe('LIC');
        expect(events[1].change).toMatchObject({ in: { id: 901, name: 'Michael Arias' }, out: { id: 900, name: 'Lanzador Uno' } });
        expect(events[1].team.abbrev).toBe('ESC');
        expect(events[2].wild).toBe('wp');
    });

    it('cada jugada lleva las carreras que entraron; la que entró con WP no se cuenta otra vez al cerrar el turno', () => {
        const prev = game([ab({ i: 0, away: 0, home: 0 }), ab({ i: 1, complete: false, event: null })], { away: team(672, 'LIC', 1) });
        const next = game([ab({ i: 0, away: 0, home: 0 }), ab({ i: 1, event: 'double', eventLabel: 'Double', away: 3, home: 0, rbi: 2 })], { away: team(672, 'LIC', 3) });
        const [double] = newPlayEvents(prev, next, { pro: true });
        expect(double.kind).toBe('double');
        expect(double.proRuns).toEqual({ count: 2, away: 3, home: 0 });
    });

    it('una carrera sin turno cerrado (WP, balk) sale como «run» con el marcador nuevo', () => {
        const prev = game([ab({ i: 0 }), ab({ i: 1, complete: false, event: null })]);
        const next = game([ab({ i: 0 }), ab({ i: 1, complete: false, event: null })], { away: team(672, 'LIC', 1) });
        const events = newPlayEvents(prev, next, { pro: true });
        expect(events.map((event) => [event.kind, event.proRuns])).toEqual([['run', { count: 1, away: 1, home: 0 }]]);
        expect(events[0].key).toBe('run-away-1');
    });

    it('aviso de sin hit al terminar una media entrada desde la 5.ª, si el equipo que batea no tiene hits', () => {
        const prev = game([ab({ i: 0, inning: 6 }), ab({ i: 1, inning: 6, complete: false, event: null })], { inning: { n: 6, ordinal: '6th', isTop: true, state: 'Top' } });
        const next = game([ab({ i: 0, inning: 6 }), ab({ i: 1, inning: 6, outs: 3 })], { inning: { n: 6, ordinal: '6th', isTop: true, state: 'Middle' } });
        const events = newPlayEvents(prev, next, { pro: true });
        expect(events.map((event) => event.kind)).toEqual(['out', 'inning', 'noHitter']);
        expect(events[2].noHit).toEqual({ innings: 6 });
        expect(events[2].team.abbrev).toBe('ESC');
        const withHit = { ...next, away: team(672, 'LIC', 0, 1) };
        expect(newPlayEvents(prev, withHit, { pro: true }).some((event) => event.kind === 'noHitter')).toBe(false);
    });

    it('«cine» deja pasar todo como «all»; «off» nada; el aviso de sin hit es de los grandes', () => {
        const events = [{ kind: 'walk' }, { kind: 'noHitter' }, { kind: 'hr' }] as PlayEvent[];
        expect(forMode(events, 'cine', null, [1, 2])).toHaveLength(3);
        expect(forMode(events, 'off', null, [1, 2])).toHaveLength(0);
        expect(forMode(events, 'smart', null, [1, 2]).map((event) => event.kind)).toEqual(['noHitter', 'hr']);
    });

    it('lee quién roba y quién entra/sale de la narración de MLB', () => {
        expect(stealRunner('Kevin Alcántara steals (1) 2nd base.')).toBe('Kevin Alcántara');
        expect(stealRunner('Erik González caught stealing 2nd base, catcher X to Y.')).toBe('Erik González');
        expect(pitchingChangeNames('Pitching Change: Jose Espada replaces Jeremy Rhoades.')).toEqual({ in: 'Jose Espada', out: 'Jeremy Rhoades' });
        expect(pitchingChangeNames('Mound Visit.')).toBeNull();
    });
});

describe('PRO: cola de animaciones', () => {
    const play = (key: string) => ({ key }) as PlayEvent;
    it('la que se está viendo nunca se corta; de las que esperan quedan las últimas', () => {
        const queue = [play('a'), play('b')];
        const fresh = [play('c'), play('d'), play('e'), play('f')];
        expect(enqueuePlays(queue, fresh).map((item) => item.key)).toEqual(['a', 'd', 'e', 'f']);
        expect(enqueuePlays([], fresh).map((item) => item.key)).toEqual(['c', 'd', 'e', 'f']);
        expect(enqueuePlays(queue, [])).toBe(queue);
    });
});

describe('PRO: «Te lo perdiste»', () => {
    it('resume carreras, jonrones con distancia, cambios de lanzador y el final', () => {
        const before = game([ab({ i: 0 }), ab({ i: 1, complete: false, event: null })]);
        const hr = ab({ i: 1, event: 'home_run', eventLabel: 'Home Run', batter: { id: 5, name: 'Jesús Made', side: 'L' }, away: 1, home: 0, pitches: [pitch({ hit: { ev: 106.8, la: 31, dist: 408, x: 200, y: 50 } })] });
        const change = ab({ i: 2, top: false, actions: [{ event: 'pitching_substitution', desc: 'Pitching Change: A replaces B.' }], away: 1, home: 0 });
        const after = game([ab({ i: 0 }), hr, change], { state: 'final', away: team(672, 'LIC', 1), home: team(671, 'ESC', 0) });
        const summary = missedSummary(before, after)!;
        expect(summary.runs).toEqual({ away: 1, home: 0 });
        expect(summary.homers).toEqual([{ batter: 'Jesús Made', teamId: 672, dist: 408 }]);
        expect(summary.pitchingChanges).toBe(1);
        expect(summary.plays.map((play) => play.i)).toEqual([1, 2]);
        expect(summary.final).toBe(true);
    });

    it('si no pasó nada, o es otro juego, no hay tarjeta', () => {
        const same = game([ab({ i: 0 })]);
        expect(missedSummary(same, same)).toBeNull();
        expect(missedSummary(same, { ...same, gamePk: 1 })).toBeNull();
        expect(missedSummary(null, same)).toBeNull();
    });
});

describe('PRO: el mini campo a escala', () => {
    it('convierte el cuadro de Gameday a pies (home en 0,0) y la cerca según las medidas', () => {
        expect(gamedayToFeet(125.42, 198.27)).toEqual({ x: 0, y: 0 });
        const center = gamedayToFeet(125.42, 38.27);
        expect(Math.round(center.y)).toBe(400);
        expect(wallAt(GENERIC_FIELD, 0)).toBe(400);
        expect(wallAt(GENERIC_FIELD, -45)).toBe(325);
        expect(wallAt(GENERIC_FIELD, 11.25)).toBeCloseTo(387.5, 5);
    });

    it('usa las medidas de MLB; si faltan los callejones, las aproxima y lo dice', () => {
        expect(fieldOf(null)).toEqual({ size: GENERIC_FIELD, real: 'generic' });
        const quisqueya = fieldOf({ leftLine: 335, leftCenter: null, center: 411, rightCenter: null, rightLine: 335 });
        expect(quisqueya.real).toBe('partial');
        expect(quisqueya.size.leftLine).toBe(335);
        expect(quisqueya.size.center).toBe(411);
        expect(quisqueya.size.leftCenter).toBeGreaterThan(375);
        expect(fieldOf({ leftLine: 330, leftCenter: 370, center: 405, rightCenter: 370, rightLine: 330 }).real).toBe('real');
    });

    it('el batazo vuela la distancia medida en la dirección marcada, con la altura del ángulo', () => {
        const flight = battedFlight([pitch({ hit: { ev: 106.8, la: 31, dist: 408, x: 200, y: 50, traj: 'fly_ball' } })])!;
        expect(flight.dist).toBe(408);
        expect(flight.deg).toBeGreaterThan(20);
        expect(Math.round(Math.hypot(flight.land.x, flight.land.y))).toBe(408);
        expect(flight.apex).toBeGreaterThan(50);
        expect(flightAt(flight, 0)).toMatchObject({ x: 0, y: 0, height: 0 });
        expect(flightAt(flight, 1).height).toBeCloseTo(0, 5);
        expect(flightAt(flight, 0.5).height).toBeCloseTo(flight.apex, 5);
        expect(battedFlight([pitch({ hit: undefined })])).toBeNull();
    });

    it('1.2 s a 250 pies y 2.0 s a 408; el rodado va pegado al piso', () => {
        expect(flightMs({ dist: 250, ground: false })).toBe(1200);
        expect(flightMs({ dist: 408, ground: false })).toBe(2000);
        const grounder = battedFlight([pitch({ hit: { ev: 91, la: -5, dist: 40, x: 110, y: 160, traj: 'ground_ball' } })])!;
        expect(grounder.ground).toBe(true);
        expect(grounder.apex).toBe(0);
        expect(flightMs(grounder)).toBeLessThan(700);
    });

    it('el jonrón cruza la cerca cuando lleva su distancia; un elevado corto no', () => {
        expect(wallCrossing({ dist: 408, deg: 0 }, GENERIC_FIELD)).toBeCloseTo(400 / 408, 5);
        expect(wallCrossing({ dist: 334, deg: 30 }, GENERIC_FIELD)).toBeNull();
    });

    it('los corredores van base a base, de donde salen a donde llegan', () => {
        expect(runnerPath('1B', 'score')).toEqual([BASES_FT['1B'], BASES_FT['2B'], BASES_FT['3B'], BASES_FT.home]);
        expect(runnerPath(null, '2B')).toEqual([BASES_FT.home, BASES_FT['1B'], BASES_FT['2B']]);
    });
});

describe('PRO: guion de cada escena', () => {
    const double = (): PlayEvent => {
        const atBat = ab({ i: 12, event: 'double', eventLabel: 'Double', rbi: 1, pitches: [pitch({ hit: { ev: 93.6, la: 29, dist: 357, x: 60, y: 70, traj: 'line_drive' } })] });
        return { key: 'ab-12', kind: 'double', team: team(672, 'LIC'), rival: team(671, 'ESC'), away: team(672, 'LIC'), home: team(671, 'ESC'), atBat, inning: null, proRuns: { count: 1, away: 7, home: 2 } };
    };
    const play: ProPlay = {
        i: 12,
        loc: 7,
        pitches: [],
        actions: [],
        runners: [
            { id: 1, to: '2B', event: 'double', credits: [{ id: 50, pos: 7, c: 'f_fielded_ball' }] },
            { id: 2, from: '1B', to: '3B', event: 'double' },
            { id: 2, from: '3B', to: 'score', event: 'double', scored: true },
            { id: 3, from: '2B', to: '3B', event: 'stolen_base_3b' }
        ]
    };

    it('une los tramos de cada corredor y deja fuera los de otra acción (el robo)', () => {
        expect(mergeRunners(play.runners.slice(0, 3))).toMatchObject([
            { id: 1, from: null, to: '2B', scored: false },
            { id: 2, from: '1B', to: 'score', scored: true }
        ]);
        const script = fieldScript(double(), play);
        expect(script.runners.map((track) => [track.batter, track.scored, track.path.length])).toEqual([
            [true, false, 3],
            [false, true, 4]
        ]);
    });

    it('el fildeador iluminado sale del crédito; el marcador cambia cuando el corredor llega a home', () => {
        const script = fieldScript(double(), play);
        expect(script.fielder).toEqual({ pos: 7, error: false });
        expect(script.flightMs).toBe(flightMs(script.flight!));
        const scorer = script.runners[1];
        expect(script.scoreAt).toBe(scorer.start + 3 * scorer.legMs);
        expect(script.total).toBeLessThanOrEqual(3500);
        expect(runnerAt(scorer, scorer.start + scorer.legMs * 1.5)).toEqual({ x: (BASES_FT['2B'].x + BASES_FT['3B'].x) / 2, y: (BASES_FT['2B'].y + BASES_FT['3B'].y) / 2 });
    });

    it('sin datos PRO todavía, el bateador va a su base; «cine» alarga la escena un 30 %', () => {
        const script = fieldScript(double(), undefined);
        expect(script.runners).toHaveLength(1);
        expect(script.runners[0].path).toEqual(runnerPath(null, '2B'));
        expect(script.fielder).toBeNull();
        expect(sceneTotal(double(), undefined, 1.3)).toBeGreaterThan(sceneTotal(double(), undefined, 1));
    });

    it('error: el guante en rojo es el del que falló', () => {
        const atBat = ab({ i: 28, event: 'field_error', eventLabel: 'Field Error', pitches: [pitch({ hit: { ev: 91.1, la: -3, dist: 120, x: 105, y: 150, traj: 'ground_ball' } })] });
        const event: PlayEvent = { key: 'ab-28', kind: 'error', team: team(671, 'ESC'), rival: team(672, 'LIC'), away: team(672, 'LIC'), home: team(671, 'ESC'), atBat, inning: null };
        const script = fieldScript(event, { i: 28, loc: 6, pitches: [], actions: [], runners: [{ id: 9, to: '1B', event: 'field_error', credits: [{ id: 7, pos: 6, c: 'f_throwing_error' }] }] });
        expect(script.fielder).toEqual({ pos: 6, error: true });
    });

    it('las escenas PRO propias; las demás quedan con la del Lite', () => {
        expect(hasProScene({ kind: 'hr' })).toBe(true);
        expect(hasProScene({ kind: 'walk' })).toBe(true);
        expect(hasProScene({ kind: 'inning' })).toBe(false);
        expect(hasProScene({ kind: 'out' })).toBe(false);
        expect(hasProScene({ kind: 'out', out: { variant: 'fly', outs: 1 } })).toBe(true);
    });
});

describe('PRO: vitrina de animaciones con un juego terminado', () => {
    const hr = ab({ i: 0, event: 'home_run', eventLabel: 'Home Run', away: 1, home: 0, rbi: 1, pitches: [pitch({ hit: { ev: 106.8, la: 31, dist: 408, x: 200, y: 50 } })] });
    const k = ab({ i: 1, event: 'strikeout', eventLabel: 'Strikeout', away: 1, home: 0, outs: 1, pitches: [pitch({ r: 'strike', code: 'C' })] });
    const out = ab({ i: 2, away: 1, home: 0, outs: 2, actions: [{ event: 'stolen_base_2b', desc: 'X steals (1) 2nd base.' }] });
    const last = ab({ i: 3, away: 1, home: 0, outs: 3 });
    const bottom = ab({ i: 4, top: false, away: 1, home: 0, outs: 1 });
    const final = game([hr, k, out, last, bottom], { state: 'final', away: { ...team(672, 'LIC', 1, 1), isWinner: true }, home: team(671, 'ESC', 0, 0) });

    it('rehace las lecturas en vivo hasta un turno (marcador y hits de ese momento)', () => {
        const snap = snapshotUpTo(final, 1);
        expect(snap.state).toBe('live');
        expect(snap.away.runs).toBe(1);
        expect(snap.away.hits).toBe(1);
        expect(snapshotUpTo(final, 2, { actions: 0 }).atBats[2]).toMatchObject({ complete: false, actions: [] });
    });

    it('cada escena con su jugada real; lo que no pasó queda sin jugada', () => {
        const scenes = Object.fromEntries(showcaseScenes(final).map((scene) => [scene.id, scene]));
        expect(scenes.hr.event?.kind).toBe('hr');
        expect(scenes.hr.event?.proRuns).toEqual({ count: 1, away: 1, home: 0 });
        expect(scenes.k.event?.kind).toBe('k');
        expect(scenes.steal.event?.steal?.base).toBe(2);
        expect(scenes.inning.event?.kind).toBe('inning');
        expect(scenes.final.event?.kind).toBe('win');
        expect(scenes.error.event).toBeNull();
        expect(scenes.walk.event).toBeNull();
        expect(scenes.missed.missed?.plays.length).toBeGreaterThan(0);
    });

    it('cuenta los batazos con su punto real', () => {
        expect(battedWithSpot(final)).toEqual({ total: 4, withSpot: 4 });
    });
});

describe('Más PRO: ayudas', () => {
    const row = (id: number, abbrev: string, rank: number, extra: Partial<ProStandingRow> = {}): ProStandingRow =>
        ({
            rank, team: { id, name: abbrev, shortName: abbrev, abbrev, logo: '', color: '#FDB927', flag: null }, wins: 0, losses: 1, gamesPlayed: 1, pct: '.000', gamesBack: '1.0', streak: 'L1',
            lastTen: null, runsScored: 1, runsAllowed: 4, home: { wins: 0, losses: 0 }, away: { wins: 0, losses: 1 },
            pro: { runDiff: -3, expected: { wins: 0, losses: 1 }, splits: { home: { wins: 0, losses: 0 }, away: { wins: 0, losses: 1 } }, clinched: false, eliminated: false, eliminationNumber: null, cutGamesBack: 0 },
            ...extra
        }) as ProStandingRow;
    const calendarGame = (gamePk: number, date: string, away: number, home: number, state: CalendarGame['state'] = 'preview') =>
        ({ gamePk, date, day: date.slice(0, 10), gameType: 'R', phase: 'regular', state, detailedState: '', reason: null, startTimeTBD: false, away: { id: away, score: null, isWinner: null }, home: { id: home, score: null, isWinner: null }, venue: 'Estadio Cibao', description: null, doubleHeader: null, gameNumber: 1, seriesGameNumber: 1, gamesInSeries: 1, ifNecessary: false, dayNight: 'night' }) as CalendarGame;

    it('la tarjeta de mi equipo: récord, racha, casa/visita, esperado, forma y próximo juego', () => {
        const calendar = {
            games: [calendarGame(1, '2026-10-17T22:00:00Z', 668, 667), calendarGame(2, '2026-10-18T21:00:00Z', 670, 667)],
            form: { '667': [{ gamePk: 9, day: '2026-10-16', phase: 'regular', opponentId: 670, isHome: false, isWin: false, runs: 1, runsAllowed: 4 }] }
        } as unknown as SeasonCalendar;
        const card = teamCardOf([row(667, 'AGU', 4), row(669, 'EST', 1)], calendar, 667, Date.parse('2026-10-17T12:00:00Z'))!;
        expect(card).toMatchObject({ rank: 4, wins: 0, losses: 1, runDiff: -3, streak: { won: false, n: 1 }, expected: { wins: 0, losses: 1 } });
        expect(card.next?.gamePk).toBe(1);
        expect(card.form).toHaveLength(1);
        expect(teamCardOf([row(667, 'AGU', 4)], undefined, 999)).toBeNull();
        expect(parseStreak('W12')).toEqual({ won: true, n: 12 });
        expect(parseStreak('-')).toBeNull();
    });

    it('avisos: con aviso todos los que faltan; sin aviso, los de los próximos 3 días', () => {
        const now = Date.parse('2026-10-17T12:00:00Z');
        const schedule = (gamePk: number, date: string, state: ScheduleGame['state'] = 'preview') => ({ gamePk, date, state }) as ScheduleGame;
        const games = [schedule(1, '2026-10-17T21:00:00Z'), schedule(2, '2026-10-17T22:00:00Z'), schedule(3, '2026-10-16T22:00:00Z', 'final'), schedule(4, '2026-10-24T22:00:00Z'), schedule(5, '2026-10-18T21:00:00Z')];
        const { on, off } = alertGamesOf(games, [2, 4], now);
        expect(on.map((game) => game.gamePk)).toEqual([2, 4]);
        expect(off.map((game) => game.gamePk)).toEqual([1, 5]);
    });

    it('glosario: cifras como en la app y barra donde lo más largo es lo mejor', () => {
        expect(formatMetric(1.039, 'avg')).toBe('1.039');
        expect(formatMetric(0.348, 'avg')).toBe('.348');
        expect(formatMetric(4.8, 'pct')).toBe('4.8 %');
        expect(formatMetric(4.8, 'pct', 'en')).toBe('4.8%');
        expect(formatMetric(12.5, 'dec1')).toBe('12.5');
        expect(formatMetric(null, 'dec2')).toBe('—');
        expect(metricBar(1.039, 1.2, false)).toBeCloseTo(0.8658, 3);
        expect(metricBar(4.8, 30, true)).toBeCloseTo(0.84, 5);
        expect(metricBar(null, 30, true)).toBe(0);
        expect(plain('Efectividad BÁSICA')).toBe('efectividad basica');
    });

    it('movimientos: equipo, posición y tipo de la narración de MLB', () => {
        const move = (description: string, type = 'ASG', teamId = 668): Transaction =>
            ({ id: 1, date: '2026-10-16', type, typeDesc: type === 'ASG' ? 'Assigned' : 'Status Change', description, person: { id: 666668, name: 'Hector Yan' }, toTeam: { id: teamId, abbrev: 'TOR', name: 'Toros del Este', color: '#FA4616', logo: '' }, fromTeam: null }) as Transaction;
        expect(movePosition(move('LHP Hector Yan assigned to Toros del Este.'))).toBe('LHP');
        expect(movePosition(move('Toros del Este activated CF Hector Yan.', 'SC'))).toBe('CF');
        expect(movePosition(move('Hector Yan assigned to Toros del Este.'))).toBeNull();
        expect(moveKind(move('x', 'SC'))).toBe('status');
        expect(moveKind(move('Toros del Este activated CF Hector Yan.', 'SC'))).toBe('activated');
        expect(moveKind(move('x', 'ZZZ'))).toBeNull();
        const moves = [move('a', 'ASG', 668), move('b', 'ASG', 667)];
        expect(movesOf(moves, 667)).toHaveLength(1);
        expect(movesOf(moves, null)).toHaveLength(2);
    });

    it('historia: campeonatos por equipo, de más a menos (empate: el más reciente primero)', () => {
        const club = (id: number, abbrev: string) => ({ id, abbrev, name: abbrev, color: '#000000', logo: '' });
        const history = {
            league: 'lidom',
            supported: true,
            champions: [
                { season: 2025, team: club(671, 'ESC'), opponent: club(668, 'TOR'), wins: 4, losses: 1 },
                { season: 2024, team: club(671, 'ESC'), opponent: club(672, 'LIC'), wins: 4, losses: 3 },
                { season: 2023, team: club(672, 'LIC'), opponent: club(669, 'EST'), wins: 4, losses: 3 },
                { season: 2022, team: club(667, 'AGU'), opponent: null, wins: null, losses: null }
            ],
            awards: {}
        } as LeagueHistory;
        expect(titlesByTeam(history).map((entry) => [entry.team.abbrev, entry.titles])).toEqual([
            ['ESC', 2],
            ['LIC', 1],
            ['AGU', 1]
        ]);
    });
});

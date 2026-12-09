import { describe, expect, it } from 'vitest';
import type { AtBat, GameDetail, Pitch } from '../../types';
import type { GamePro, ProPitch, ProPlay, WinProb } from './juego';
import {
    PLATE_FRONT,
    basesBefore,
    boardRows,
    contactByBatter,
    countBefore,
    countryShort,
    fastballTrend,
    fenceDistances,
    fieldingNotation,
    flightPath,
    gameErrors,
    hbView,
    highPressure,
    inBarrel,
    isSwing,
    isWhiff,
    keyPlays,
    paCode,
    pitchItems,
    pitchedInnings,
    probBefore,
    seasonContext,
    spinClock,
    teamShortName,
    tunnelSplit,
    typeMix,
    usageByCount,
    winProbPoints,
    zoneFromLocation,
    zonePlace
} from './vivo';

// Lógica pura del juego en vivo y la zona PRO (parte «vivo»). Los números de los casos salen del juego real
// 851491 (LIC 12-2 ESC, 16 oct 2026) cuando se puede.

const pitch = (over: Partial<Pitch> = {}): Pitch => ({
    n: 1, x: 0, z: 2.5, top: 3.4, bot: 1.6, r: 'ball', code: 'B', call: 'Ball', type: 'SI', typeDesc: 'Sinker', mph: 94, spin: 2300, zone: 5, b: 1, s: 0, ...over
});

const atBat = (over: Partial<AtBat> = {}): AtBat => ({
    i: 0, inning: 1, top: true, complete: true, scoring: false,
    batter: { id: 1, name: 'Estevan Florial', side: 'L' }, pitcher: { id: 9, name: 'Ivan Armstrong', hand: 'R' },
    event: 'single', eventLabel: 'Single', desc: '', rbi: 0, away: 0, home: 0, outs: 0, pitches: [pitch()], actions: [], ...over
});

const play = (over: Partial<ProPlay> = {}): ProPlay => ({ i: 0, runners: [], pitches: [], actions: [], ...over });

const proOf = (plays: ProPlay[], over: Partial<GamePro> = {}) => ({ plays, linescore: [], players: {}, ...over }) as unknown as GamePro;

describe('swings y abanicados (una sola regla)', () => {
    it('abanicado = S, W, M, Q; el foul y el foul tip son contacto', () => {
        expect(['S', 'W', 'M', 'Q'].every((code) => isWhiff({ code }))).toBe(true);
        expect(isWhiff({ code: 'T' })).toBe(false);
        expect(isWhiff({ code: 'F' })).toBe(false);
        expect(isSwing({ code: 'F' })).toBe(true);
        expect(isSwing({ code: 'X' })).toBe(true);
        expect(isSwing({ code: 'C' })).toBe(false);
        expect(isSwing({ code: 'B' })).toBe(false);
        expect(isSwing({ code: null })).toBe(false);
    });

    it('el conteo antes de cada pitcheo es el que dejó el anterior', () => {
        const list = [pitch({ b: 1, s: 0 }), pitch({ b: 1, s: 1 }), pitch({ b: 1, s: 2 })];
        expect(countBefore(list, 0)).toEqual({ balls: 0, strikes: 0 });
        expect(countBefore(list, 2)).toEqual({ balls: 1, strikes: 1 });
    });
});

describe('mezcla por tipo', () => {
    it('cuenta uso, velocidades, strikes y abanicados por tipo, de más a menos usado', () => {
        const items = [
            { pitch: pitch({ type: 'SI', mph: 94, r: 'strike', code: 'S' }), pro: { ivb: 10, hb: 15 } },
            { pitch: pitch({ type: 'SI', mph: 96, r: 'strike', code: 'F' }), pro: { ivb: 12, hb: 13 } },
            { pitch: pitch({ type: 'SL', mph: 83, r: 'ball', code: 'B' }), pro: null }
        ];
        const [si, sl] = typeMix(items);
        expect(si).toMatchObject({ type: 'SI', count: 2, avgMph: 95, maxMph: 96, strikes: 2, swings: 2, whiffs: 1, ivb: 11 });
        expect(si.share).toBeCloseTo(2 / 3);
        // HB visto desde el receptor: MLB manda +15 (hacia tercera) y aquí es −14
        expect(si.hb).toBe(-14);
        expect(sl).toMatchObject({ type: 'SL', count: 1, ivb: null, hb: null, swings: 0 });
    });

    it('hbView invierte el signo de MLB (la sinker de un derecho corre hacia tercera)', () => {
        expect(hbView({ hb: 15.3 })).toBe(-15.3);
        expect(hbView({})).toBeNull();
        expect(hbView(null)).toBeNull();
    });

    it('uso por conteo: primer pitcheo de cada turno y pitcheos con 2 strikes', () => {
        const turns = [
            atBat({ pitches: [pitch({ type: 'SI', b: 0, s: 1 }), pitch({ type: 'SL', b: 0, s: 2 }), pitch({ type: 'SL', b: 0, s: 2 }), pitch({ type: 'FF', b: 0, s: 2 })] }),
            atBat({ i: 1, pitches: [pitch({ type: 'SI', b: 1, s: 0 })] })
        ];
        const usage = usageByCount(turns);
        expect(usage.first).toEqual({ total: 2, types: [{ type: 'SI', count: 2 }] });
        expect(usage.twoStrikes.total).toBe(2);
        expect(usage.twoStrikes.types).toEqual([
            { type: 'FF', count: 1 },
            { type: 'SL', count: 1 }
        ]);
    });

    it('velocidad de la recta principal y el cambio de la primera a la última entrada', () => {
        const items = [
            { pitch: pitch({ type: 'SI', mph: 95 }), atBat: atBat({ inning: 6 }) },
            { pitch: pitch({ type: 'SL', mph: 83 }), atBat: atBat({ inning: 6 }) },
            { pitch: pitch({ type: 'SI', mph: 94 }), atBat: atBat({ inning: 7 }) },
            { pitch: pitch({ type: 'SI', mph: 93.4 }), atBat: atBat({ inning: 7 }) }
        ];
        const trend = fastballTrend(items)!;
        expect(trend.type).toBe('SI');
        expect(trend.points).toEqual([
            { n: 1, mph: 95 },
            { n: 3, mph: 94 },
            { n: 4, mph: 93.4 }
        ]);
        expect(trend.delta).toBe(-1.3);
        expect(fastballTrend([{ pitch: pitch({ type: 'SL' }), atBat: atBat() }])).toBeNull();
    });

    it('promedio de la recta en su primera entrada (la raya de referencia)', () => {
        const items = [
            { pitch: pitch({ type: 'FF', mph: 96 }), atBat: atBat({ inning: 4 }) },
            { pitch: pitch({ type: 'FF', mph: 94 }), atBat: atBat({ inning: 4 }) },
            { pitch: pitch({ type: 'FF', mph: 93 }), atBat: atBat({ inning: 5 }) }
        ];
        const trend = fastballTrend(items)!;
        expect(trend.firstAvg).toBe(95);
        expect(trend.firstInning).toBe(4);
        expect(trend.delta).toBe(-2);
    });

    it('entradas en que lanzó: «Relevo · 4.ª a 6.ª»', () => {
        const relief = { id: 12345678, name: 'Relevista De Prueba', hand: 'L' };
        const turns = [atBat({ inning: 4, pitcher: relief }), atBat({ inning: 3 }), atBat({ inning: 6, pitcher: relief }), atBat({ inning: 5, pitcher: relief })];
        expect(pitchedInnings(turns, 12345678)).toEqual([4, 6]);
        expect(pitchedInnings(turns, 9)).toEqual([3, 3]);
        expect(pitchedInnings(turns, 87654321)).toBeNull();
    });
});

describe('zona en palabras', () => {
    it('la izquierda del receptor es adentro para un derecho y afuera para un zurdo', () => {
        expect(zonePlace(7, 'R')).toEqual({ row: 'low', col: 'in', inZone: true, heart: false });
        expect(zonePlace(7, 'L')).toEqual({ row: 'low', col: 'out', inZone: true, heart: false });
        expect(zonePlace(5, 'L')).toMatchObject({ heart: true, col: 'mid' });
        expect(zonePlace(12, 'R')).toEqual({ row: 'high', col: 'out', inZone: false, heart: false });
        expect(zonePlace(3, null)).toMatchObject({ col: 'right' });
        expect(zonePlace(null, 'R')).toBeNull();
        expect(zonePlace(10, 'R')).toBeNull();
    });

    it('zona desde la ubicación cuando MLB no la manda', () => {
        expect(zoneFromLocation(0, 2.5, 3.4, 1.6)).toBe(5);
        expect(zoneFromLocation(-0.6, 3.3, 3.4, 1.6)).toBe(1);
        expect(zoneFromLocation(0.6, 1.7, 3.4, 1.6)).toBe(9);
        expect(zoneFromLocation(-1.2, 3.8, 3.4, 1.6)).toBe(11);
        expect(zoneFromLocation(1.2, 1.0, 3.4, 1.6)).toBe(14);
        expect(zoneFromLocation(null, 2, 3.4, 1.6)).toBeNull();
    });

    it('eje del giro en reloj, al cuarto de hora', () => {
        expect(spinClock(180)).toBe('6:00');
        expect(spinClock(218)).toBe('7:15');
        expect(spinClock(255)).toBe('8:30');
        expect(spinClock(0)).toBe('12:00');
        expect(spinClock(359)).toBe('12:00');
        expect(spinClock(undefined)).toBeNull();
    });
});

describe('resultado de cada turno', () => {
    const inPlay = (traj: string) => [pitch({ r: 'inplay', code: 'X', hit: { ev: 90, la: 10, dist: 200, traj } })];
    const credits = (...list: [number, string][]) => play({ runners: [{ id: 1, event: 'field_out', credits: list.map(([pos, c]) => ({ id: pos * 100, pos, c })) }] });

    it('notación del anotador con las posiciones', () => {
        expect(fieldingNotation(atBat({ pitches: inPlay('ground_ball') }), credits([6, 'f_fielded_ball'], [6, 'f_assist'], [3, 'f_putout']))).toBe('6-3');
        expect(fieldingNotation(atBat({ pitches: inPlay('fly_ball') }), credits([8, 'f_putout']))).toBe('F8');
        expect(fieldingNotation(atBat({ pitches: inPlay('line_drive') }), credits([4, 'f_putout']))).toBe('L4');
        expect(fieldingNotation(atBat({ pitches: inPlay('ground_ball') }), credits([3, 'f_putout']))).toBe('3U');
        expect(fieldingNotation(atBat({ pitches: inPlay('ground_ball') }), undefined)).toBeNull();
    });

    it('códigos cortos: K, BB, golpeado en el idioma, hits, errores y outs', () => {
        expect(paCode(atBat({ event: 'strikeout' }), undefined)).toBe('K');
        expect(paCode(atBat({ event: 'walk' }), undefined)).toBe('BB');
        expect(paCode(atBat({ event: 'hit_by_pitch' }), undefined, 'HBP')).toBe('HBP');
        expect(paCode(atBat({ event: 'double' }), undefined)).toBe('2B');
        expect(paCode(atBat({ event: 'field_error' }), play({ runners: [{ id: 1, event: 'field_error', credits: [{ id: 2, pos: 6, c: 'f_throwing_error' }] }] }))).toBe('E6');
        expect(paCode(atBat({ event: 'sac_fly', pitches: inPlay('fly_ball') }), credits([9, 'f_putout']))).toBe('SF9');
        expect(paCode(atBat({ event: 'field_out', pitches: inPlay('fly_ball') }), credits([7, 'f_putout']))).toBe('F7');
        expect(paCode(atBat({ complete: false, event: null }), undefined)).toBeNull();
    });
});

describe('pizarra', () => {
    const game = { scheduledInnings: 9, linescore: [{ n: 1, away: 1, home: 0 }, { n: 2, away: 2, home: null }] } as unknown as GameDetail;

    it('con el PRO trae H, E y LOB por entrada; sin él, solo carreras', () => {
        const pro = proOf([], { linescore: [{ n: 1, away: { r: 1, h: 1, e: 0, lob: 0 }, home: { r: 0, h: 2, e: 1, lob: 1 } }] });
        const detailed = boardRows(game, pro);
        expect(detailed.innings).toBe(9);
        expect(detailed.detailed).toBe(true);
        expect(detailed.home[0]).toEqual({ n: 1, r: 0, h: 2, e: 1, lob: 1 });
        // La 2.ª todavía no está en el PRO: sale la carrera del Lite
        expect(detailed.away[1]).toEqual({ n: 2, r: 2, h: null, e: null, lob: null });
        const lite = boardRows(game, undefined);
        expect(lite.detailed).toBe(false);
        expect(lite.away[8]).toEqual({ n: 9, r: null, h: null, e: null, lob: null });
    });

    it('extras: la pizarra crece con las entradas jugadas', () => {
        const extras = { scheduledInnings: 9, linescore: Array.from({ length: 11 }, (_, index) => ({ n: index + 1, away: 0, home: 0 })) } as unknown as GameDetail;
        expect(boardRows(extras, undefined).innings).toBe(11);
    });

    it('errores con quién, de qué tipo y en qué entrada (sin repetir el mismo crédito)', () => {
        const credit = { id: 815908, pos: 6, c: 'f_throwing_error' };
        const pro = proOf([play({ i: 28, runners: [{ id: 1, event: 'field_error', credits: [credit] }, { id: 2, event: 'field_error', credits: [credit] }] })]);
        expect(gameErrors([atBat({ i: 28, inning: 3, top: true })], pro)).toEqual([{ inning: 3, top: true, player: 815908, pos: 6, kind: 'throw' }]);
    });
});

describe('probabilidad de ganar', () => {
    // Las tres jugadas clave reales de 851491: el sencillo de Mejía (i 12) movió −12,4 con presión 2,04
    const wp: WinProb = {
        gamePk: 851491,
        state: 'final',
        plays: [
            { i: 0, inning: 1, top: true, complete: true, home: 52.2, wpa: 2.2, li: null, ci: 0 },
            { i: 1, inning: 1, top: true, complete: true, home: 42.4, wpa: -9.8, li: 0.63, ci: 38 },
            { i: 11, inning: 2, top: true, complete: true, home: 46.2, wpa: 0.5, li: 1.5, ci: 0 },
            { i: 12, inning: 2, top: true, complete: true, home: 33.8, wpa: -12.4, li: 2.04, ci: 60 },
            { i: 13, inning: 2, top: false, complete: true, home: 35, wpa: 1.2, li: 0.9, ci: 0 }
        ],
        last: { home: 35, away: 65, li: 0.9 },
        key: [12, 1]
    };

    it('las jugadas se reparten dentro de su media entrada (eje en entradas)', () => {
        const { points, xOf } = winProbPoints(wp);
        expect(points).toHaveLength(5);
        expect(points[0].top).toBeCloseTo(47.8);
        expect(xOf.get(0)!).toBeGreaterThan(0);
        expect(xOf.get(1)!).toBeLessThan(0.5);
        expect(xOf.get(11)!).toBeGreaterThanOrEqual(1);
        expect(xOf.get(12)!).toBeLessThan(1.5);
        expect(xOf.get(13)!).toBeGreaterThan(1.5);
        expect(winProbPoints(undefined).points).toEqual([]);
    });

    it('jugadas clave: cuánto ganó el equipo favorecido y con qué presión', () => {
        const key = keyPlays(wp, [atBat({ i: 12, inning: 2 })]);
        expect(key[0]).toMatchObject({ i: 12, rank: 1, gain: 12.4, side: 'away', li: 2.04 });
        expect(key[0].top).toBeCloseTo(66.2);
        expect(key[0].atBat?.i).toBe(12);
        expect(key[1]).toMatchObject({ i: 1, rank: 2, side: 'away', atBat: null });
        expect(highPressure(2.04)).toBe(true);
        expect(highPressure(1.99)).toBe(false);
        expect(highPressure(null)).toBe(false);
    });

    it('probabilidad de antes de la jugada para cada equipo', () => {
        expect(probBefore(wp, 12, 'away')).toBeCloseTo(53.8);
        expect(probBefore(wp, 12, 'home')).toBeCloseTo(46.2);
        expect(probBefore(wp, 0, 'home')).toBeNull();
    });

    it('bases ocupadas al empezar la jugada', () => {
        const mejia = play({ runners: [{ id: 5, from: '2B', to: 'score' }, { id: 6, from: '1B', to: '3B' }, { id: 7, to: '1B' }, { id: 6, from: '3B', to: '3B' }] });
        expect(basesBefore(mejia)).toEqual(['first', 'second']);
        expect(basesBefore(undefined)).toEqual([]);
    });
});

describe('vuelo del pitcheo', () => {
    // Sinker real de Adonis Medina (851491, turno 4): MLB marca el cruce en pX 0.695, pZ 2.652
    const sinker: ProPitch = { ext: 5.59, pt: 0.419, x0: -1.605, z0: 5.432, vx0: 9.83, vy0: -132.57, vz0: -2.38, ax: -19.95, ay: 28.37, az: -25.66 };

    it('la física de MLB llega al plato donde MLB dice', () => {
        const path = flightPath(sinker)!;
        const end = path[path.length - 1];
        expect(end.y).toBeCloseTo(PLATE_FRONT, 5);
        expect(end.x).toBeCloseTo(0.695, 2);
        expect(end.z).toBeCloseTo(2.652, 2);
        // Sale de la mano a 60.5 − extensión
        expect(path[0].y).toBeCloseTo(60.5 - 5.59, 5);
        expect(end.t).toBeGreaterThan(0.4);
        expect(end.t).toBeLessThan(0.47);
        expect(flightPath({ x0: 1 })).toBeNull();
    });

    it('túnel: dónde se separan dos pitcheos (más de 4 pulgadas)', () => {
        const a = flightPath(sinker)!;
        expect(tunnelSplit(a, a)).toBeNull();
        // El mismo pitcheo con otra aceleración vertical: salen juntos y se abren en el camino
        const b = flightPath({ ...sinker, az: -32 })!;
        const split = tunnelSplit(a, b)!;
        expect(split).toBeGreaterThan(PLATE_FRONT);
        expect(split).toBeLessThan(55);
        // Si salen ya separados de la mano no hay túnel que medir
        expect(tunnelSplit(a, flightPath({ ...sinker, x0: sinker.x0! + 1 })!)).toBeNull();
    });
});

describe('peloteros, parque y temporada', () => {
    it('país corto en el idioma y nombre corto del equipo', () => {
        expect(countryShort('Dominican Republic', 'es')).toBe('RD');
        expect(countryShort('Dominican Republic', 'en')).toBe('DR');
        expect(countryShort('Haiti', 'es')).toBe('HAI');
        expect(countryShort('Narnia', 'es')).toBe('Narnia');
        expect(countryShort(null, 'es')).toBeNull();
        expect(teamShortName({ abbrev: 'LIC', name: 'Tigres del Licey' })).toBe('Licey');
        expect(teamShortName({ abbrev: 'DOM', name: 'Dominican Republic', teamName: 'Dominican Republic' })).toBe('Dominican Republic');
    });

    it('medidas del parque: sin líneas o central no hay escala; los entre-jardines que falten van a medio camino', () => {
        expect(fenceDistances({ leftLine: 335, leftCenter: null, center: 411, rightCenter: 385, rightLine: 335 })).toEqual([335, 373, 411, 385, 335]);
        expect(fenceDistances({ leftLine: null, leftCenter: null, center: null, rightCenter: null, rightLine: null })).toBeNull();
        expect(fenceDistances(null)).toBeNull();
    });

    it('franja barrel: desde 98 mph entre 26° y 30°, y se abre con la velocidad', () => {
        expect(inBarrel(98, 28)).toBe(true);
        expect(inBarrel(98, 25)).toBe(false);
        expect(inBarrel(97.9, 28)).toBe(false);
        expect(inBarrel(105, 20)).toBe(true);
        expect(inBarrel(116, 8)).toBe(true);
        expect(inBarrel(116, 50)).toBe(true);
        expect(inBarrel(120, 51)).toBe(false);
        expect(inBarrel(null, 28)).toBe(false);
        expect(inBarrel(100, undefined)).toBe(false);
    });

    it('contacto por bateador: promedio y máxima de los batazos con velocidad, de más a menos duro', () => {
        const ball = (id: number, name: string, ev: number | null, side: 'away' | 'home' = 'away') => ({
            atBat: atBat({ batter: { id, name, side: 'R' } }),
            pitch: pitch({ r: 'inplay', code: 'X', hit: { ev, la: 10, dist: null } }),
            side
        });
        const rows = contactByBatter([ball(11111111, 'Bateador Uno', 90), ball(11111111, 'Bateador Uno', 100), ball(22222222, 'Bateador Dos', 101, 'home'), ball(33333333, 'Bateador Tres', null)]);
        expect(rows.map((row) => row.id)).toEqual([22222222, 11111111]);
        expect(rows[1]).toMatchObject({ name: 'Bateador Uno', side: 'away', evs: [90, 100], avg: 95, max: 100 });
        expect(rows[0].side).toBe('home');
        expect(contactByBatter([ball(11111111, 'Bateador Uno', 90), ball(22222222, 'Bateador Dos', 95)], 1)).toHaveLength(1);
    });

    it('juegos antes de hoy y la temporada anterior', () => {
        const player = {
            season: 2026,
            log: [{ gamePk: 851491 }],
            career: [{ season: 2026 }, { season: 2025, pitching: { era: '2.92', whip: '1.70' } }]
        } as never;
        expect(seasonContext(player, 851491)).toMatchObject({ season: 2026, gamesBefore: 0, previous: { season: 2025 } });
        expect(seasonContext(player, 999)?.gamesBefore).toBe(1);
        expect(seasonContext(undefined, 1)).toBeNull();
    });

    it('pitcheos de los turnos con su ficha PRO por índice', () => {
        const turns = [atBat({ i: 3, pitches: [pitch(), pitch({ n: 2 })] }), atBat({ i: 4, pitcher: { id: 2, name: 'Otro', hand: 'L' } })];
        const pro = proOf([play({ i: 3, pitches: [{ end: 86 }, { end: 87 }] })]);
        const items = pitchItems(turns, pro, (item) => item.pitcher.id === 9);
        expect(items.map((item) => [item.k, item.pro?.end])).toEqual([
            [0, 86],
            [1, 87]
        ]);
        expect(pitchItems(turns, undefined)).toHaveLength(3);
        expect(pitchItems(turns, undefined)[2].pro).toBeNull();
    });
});

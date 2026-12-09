import { describe, expect, it } from 'vitest';
import { SORTS, STAT_COLUMNS, qualifies, teamGamesOf, type HittingLine, type PitchingLine, type PlayerRow } from '../stats';
import { eraPlusOf, opsPlusOf, pitchingAdvanced } from '../advanced';
import {
    chronological,
    columnOf,
    columnStandings,
    contextOf,
    doubleHeaderTags,
    duelOf,
    inPool,
    minOutsPro,
    minRelieverGames,
    minusHitting,
    movingAverage,
    pairVerdict,
    percentileAgainst,
    percentileTint,
    poolAverage,
    rollingValues,
    seasonAge,
    shortNames,
    slashOf,
    sortPool,
    standingsOf,
    tooEarly,
    valueOfGames,
    vsTeamsOf,
    windowGames,
    countRank,
    pullSide,
    eraOf,
    ipOf
} from './estadisticas';
import type { TeamStats } from '../../types/pro-liga';

// Estadísticas y ficha del modo PRO: percentiles, grupos de la tabla, OPS+/EFE+/FIP con la liga y las cuentas de la
// ficha. Los números de ejemplo son los reales de LIDOM 2025-26 (Gilberto Celestino, Adonis Medina, la liga).

const hit = (over: Partial<HittingLine> = {}): HittingLine => ({ g: 1, pa: 4, ab: 4, r: 0, h: 1, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, k: 1, sb: 0, cs: 0, hbp: 0, sf: 0, tb: 1, avg: '.250', obp: '.250', slg: '.250', ops: '.500', ...over });
const pitch = (over: Partial<PitchingLine> = {}): PitchingLine => ({ g: 1, gs: 0, ip: '1.0', outs: 3, w: 0, l: 0, sv: 0, hld: 0, k: 1, bb: 0, h: 1, er: 0, hr: 0, hbp: 0, bf: 4, np: 15, era: '0.00', whip: '1.00', ...over });
const batter = (id: number, line: Partial<HittingLine>, extra: Partial<PlayerRow> = {}): PlayerRow => ({ id, name: `Pelotero ${id}`, teamId: 668, pos: 'CF', number: null, role: 'B', hitting: hit(line), pitching: null, g: line.g ?? 1, pts: 0, ppg: 0, ...extra });
const pitcher = (id: number, line: Partial<PitchingLine>): PlayerRow => ({ id, name: `Lanzador ${id}`, teamId: 672, pos: 'P', number: null, role: 'P', hitting: null, pitching: pitch(line), g: line.g ?? 1, pts: 0, ppg: 0 });

// Celestino 2025-26 (regular): 46 J, 209 AP, .316/.418/.402
const celestino = hit({ g: 46, pa: 209, ab: 174, r: 37, h: 55, d: 10, t: 1, hr: 1, rbi: 17, bb: 32, k: 36, sb: 22, cs: 2, hbp: 0, sf: 2, tb: 70, avg: '.316', obp: '.418', slg: '.402', ops: '.820' });
const league = { obp: 0.332, slg: 0.364, era: 4.09, fipConstant: 3.413 };

describe('estadísticas PRO: percentiles contra el grupo', () => {
    it('el 5.º de 37 es el percentil 89 (como en el diseño)', () => {
        const items = Array.from({ length: 37 }, (_, i) => ({ id: i + 1, value: 0.4 - i * 0.005, label: (0.4 - i * 0.005).toFixed(3) }));
        const standing = standingsOf(items).get(5)!;
        expect(standing).toEqual({ pct: 89, rank: 5, tied: false, n: 37 });
        expect(standingsOf(items).get(1)!.pct).toBe(100);
        expect(standingsOf(items).get(37)!.pct).toBe(0);
    });

    it('los empates se cuentan con la cifra que se ve y toman el puesto medio', () => {
        const items = [
            { id: 1, value: 0.3161, label: '.316' },
            { id: 2, value: 0.3159, label: '.316' },
            { id: 3, value: 0.25, label: '.250' }
        ];
        const result = standingsOf(items);
        expect(result.get(1)).toEqual({ pct: 75, rank: 1, tied: true, n: 3 });
        expect(result.get(2)).toEqual({ pct: 75, rank: 1, tied: true, n: 3 });
        expect(result.get(3)!.pct).toBe(0);
    });

    it('en «menos es mejor» el percentil se invierte (EFE baja = percentil alto)', () => {
        const items = [
            { id: 1, value: 1.95, label: '1.95' },
            { id: 2, value: 4.5, label: '4.50' },
            { id: 3, value: 3.0, label: '3.00' }
        ];
        const result = standingsOf(items, true);
        expect(result.get(1)!.rank).toBe(1);
        expect(result.get(1)!.pct).toBe(100);
        expect(result.get(2)!.pct).toBe(0);
    });

    it('un pelotero que no califica se compara con el grupo, sin puesto', () => {
        expect(percentileAgainst(0.3, [0.2, 0.25, 0.35, 0.4])).toBe(50);
        expect(percentileAgainst(1.5, [2, 3, 4], true)).toBe(100);
        expect(percentileAgainst(1, [])).toBeNull();
    });

    it('el color de la celda: gris cerca del 50, azul arriba y rojo abajo', () => {
        expect(percentileTint(52).side).toBe('mid');
        expect(percentileTint(95).side).toBe('good');
        expect(percentileTint(5).side).toBe('bad');
        expect(percentileTint(100).alpha).toBeCloseTo(0.78);
    });
});

describe('estadísticas PRO: OPS+, EFE+ y FIP con la liga', () => {
    it('OPS+ de Celestino con la liga 2025-26 es 136', () => {
        expect(Math.round(opsPlusOf(0.418, 0.402, league)!)).toBe(136);
        expect(STAT_COLUMNS.B.opsPlus.show(batter(1, celestino), league)).toBe('136');
        expect(STAT_COLUMNS.B.opsPlus.show(batter(1, celestino), null)).toBe('—');
    });

    it('EFE+: 100 × EFE liga / EFE; sin carreras limpias no hay cifra', () => {
        expect(Math.round(eraPlusOf(1.95, 4.09)!)).toBe(210);
        expect(eraPlusOf(0, 4.09)).toBeNull();
    });

    it('FIP con la constante de la liga en vez de la fija', () => {
        const line = pitch({ ip: '18.0', outs: 54, k: 20, bb: 5, hbp: 1, hr: 1 });
        expect(pitchingAdvanced(line, 3.413).fip!.toFixed(2)).toBe(((13 + 3 * 6 - 40) / 18 + 3.413).toFixed(2));
        expect(pitchingAdvanced(line).fip!.toFixed(2)).toBe(((13 + 3 * 6 - 40) / 18 + 3.1).toFixed(2));
        expect(STAT_COLUMNS.P.fip.show(pitcher(1, line), league)).toBe(((13 + 3 * 6 - 40) / 18 + 3.413).toFixed(2));
        expect(STAT_COLUMNS.P.fip.value(pitcher(1, line), null)).toBeNull();
    });

    it('el contexto sale de /v2/pro/team-stats; sin promedios es null', () => {
        const stats = { averages: { obp: '.332', slg: '.364', era: '4.09' }, constants: { fip: 3.413 } } as unknown as TeamStats;
        expect(contextOf(stats)).toEqual({ obp: 0.332, slg: 0.364, era: 4.09, fipConstant: 3.413 });
        expect(contextOf(undefined)).toBeNull();
        expect(contextOf({ averages: { obp: null, slg: null, era: null }, constants: { fip: null } } as unknown as TeamStats)).toBeNull();
    });
});

describe('estadísticas PRO: un solo catálogo de columnas y una regla de calificado', () => {
    it('las píldoras del Lite salen del catálogo y se escriben igual que antes', () => {
        expect(SORTS.B.map((option) => option.key)).toEqual(['pts', 'ppg', 'avg', 'hr', 'rbi', 'h', 'sb', 'ops']);
        expect(SORTS.P.map((option) => option.key)).toEqual(['pts', 'ppg', 'era', 'k', 'w', 'sv', 'whip', 'ip']);
        const empty: PlayerRow = { ...batter(1, {}), hitting: null };
        expect(SORTS.B.find((option) => option.key === 'hr')!.show(empty)).toBe('0');
        expect(SORTS.B.find((option) => option.key === 'hr')!.value(empty)).toBeNull();
        expect(SORTS.B.find((option) => option.key === 'avg')!.show(empty)).toBe('—');
        const noPitch: PlayerRow = { ...pitcher(2, {}), pitching: null };
        expect(SORTS.P.find((option) => option.key === 'ip')!.show(noPitch)).toBe('0.0');
        expect(SORTS.P.find((option) => option.key === 'era')).toMatchObject({ asc: true, rate: true });
        expect(SORTS.P.find((option) => option.key === 'k')!.asc).toBeUndefined();
    });

    it('calificado: 2 AP por juego del equipo (100 AP en 50 juegos), igual en el Lite y en el PRO', () => {
        const rows = [batter(1, { g: 50, pa: 100 }), batter(2, { g: 46, pa: 99 })];
        expect(teamGamesOf(rows)).toBe(50);
        expect(qualifies(rows[0], 50)).toBe(true);
        expect(qualifies(rows[1], 50)).toBe(false);
        expect(inPool(rows[0], 'batters', 50)).toBe(true);
        expect(inPool(rows[1], 'batters', 50)).toBe(false);
    });

    it('lanzadores del PRO con 0.4 IP por juego (20 IP en 50) y relevistas sin aperturas', () => {
        expect(minOutsPro(50)).toBe(60);
        expect(minRelieverGames(50)).toBe(12);
        expect(inPool(pitcher(1, { outs: 60, gs: 5, g: 10 }), 'pitchers', 50)).toBe(true);
        expect(inPool(pitcher(2, { outs: 59 }), 'pitchers', 50)).toBe(false);
        expect(inPool(pitcher(3, { gs: 0, g: 12, outs: 30 }), 'relievers', 50)).toBe(true);
        expect(inPool(pitcher(4, { gs: 1, g: 20, outs: 30 }), 'relievers', 50)).toBe(false);
        expect(tooEarly(1)).toBe(true);
        expect(tooEarly(5)).toBe(false);
    });

    it('los últimos 5 del PRO son una columna más (null si MLB todavía no los da)', () => {
        const row = { ...batter(1, {}), last5: { g: 5, pts: 32, hitting: null, pitching: null } };
        expect(columnOf('B', 'last5').show(row)).toBe('32');
        expect(columnOf('B', 'last5').value({ ...row, last5: null } as never)).toBeNull();
    });
});

describe('estadísticas PRO: orden, nombres y promedios del grupo', () => {
    it('ordena con los vacíos al final y desempata con la columna principal', () => {
        const rows = [batter(1, { hr: 0, ab: 50 }), batter(2, { hr: 2, ab: 40 }), batter(3, { hr: 2, ab: 80 }), batter(4, { hr: 5, ab: 60 })];
        const abHr = STAT_COLUMNS.B.abHr;
        expect(sortPool(rows, abHr, true).map((row) => row.id)).toEqual([4, 2, 3, 1]);
        const ab = STAT_COLUMNS.B.ab;
        expect(sortPool(rows, STAT_COLUMNS.B.hr, false, null, ab).map((row) => row.id)).toEqual([4, 3, 2, 1]);
    });

    it('nombres cortos sin choques: «Alb. Rodriguez» y «Ade. Rodríguez»', () => {
        const names = shortNames([
            { id: 1, name: 'Alberto Rodriguez' },
            { id: 2, name: 'Aderlin Rodríguez' },
            { id: 3, name: 'Gilberto Celestino' },
            { id: 4, name: 'Mel Rojas Jr.' }
        ]);
        expect(names.get(1)).toBe('Alb. Rodriguez');
        expect(names.get(2)).toBe('Ade. Rodríguez');
        expect(names.get(3)).toBe('G. Celestino');
        expect(names.get(4)).toBe('M. Rojas Jr.');
    });

    it('promedio del grupo y puesto en una cifra de conteo', () => {
        const rows = [batter(1, { sb: 22 }), batter(2, { sb: 10 }), batter(3, { sb: 4 })];
        expect(poolAverage(rows, STAT_COLUMNS.B.sb)).toBe(12);
        expect(countRank(rows, 1, STAT_COLUMNS.B.sb)).toBe(1);
        expect(countRank(rows, 3, STAT_COLUMNS.B.sb)).toBe(3);
        expect(countRank([batter(5, { sb: 0 })], 5, STAT_COLUMNS.B.sb)).toBeNull();
    });

    it('percentiles de una columna en el grupo con el contexto de la liga (OPS+)', () => {
        const rows = [batter(1, celestino), batter(2, { obp: '.300', slg: '.300' }), batter(3, { obp: '.500', slg: '.600' })];
        const result = columnStandings(rows, STAT_COLUMNS.B.opsPlus, league);
        expect(result.get(3)!.rank).toBe(1);
        expect(result.get(1)!.pct).toBe(50);
        expect(columnStandings(rows, STAT_COLUMNS.B.opsPlus, null).size).toBe(0);
    });

    it('cara a cara: gana quien tiene más percentil; cuenta victorias y empates', () => {
        const a = new Map([['avg', { pct: 89, rank: 5, tied: false, n: 37 }], ['hr', { pct: 17, rank: 30, tied: true, n: 37 }], ['sb', null]]);
        const b = new Map([['avg', { pct: 51, rank: 18, tied: false, n: 37 }], ['hr', { pct: 17, rank: 30, tied: true, n: 37 }], ['sb', { pct: 86, rank: 6, tied: false, n: 37 }]]);
        const duel = duelOf(['avg', 'hr', 'sb'], a, b);
        expect(duel.rows.map((row) => row.winner)).toEqual(['a', null, null]);
        expect([duel.winsA, duel.winsB, duel.ties]).toEqual([1, 0, 1]);
    });
});

describe('ficha PRO: forma reciente, situaciones y carrera', () => {
    // Juego a juego como lo da MLB: avg/obp/slg de cada fila son los acumulados (aquí basura a propósito)
    const log = [
        { gamePk: 5, date: '2025-12-23', hitting: hit({ pa: 2, ab: 1, h: 1, d: 1, sf: 1, tb: 2, avg: '.999', obp: '.999', slg: '.999', ops: '1.999' }), pitching: null, pts: 9, opponent: { id: 667 } },
        { gamePk: 4, date: '2025-12-16', hitting: hit({ pa: 4, ab: 4, h: 2, tb: 2 }), pitching: null, pts: 9, opponent: { id: 670 } },
        { gamePk: 3, date: '2025-12-16', hitting: hit({ pa: 3, ab: 3, h: 0, tb: 0 }), pitching: null, pts: 1, opponent: { id: 670 } },
        { gamePk: 2, date: '2025-12-01', hitting: hit({ pa: 5, ab: 4, h: 2, bb: 1, hr: 1, tb: 5 }), pitching: null, pts: 21, opponent: { id: 672 } },
        { gamePk: 1, date: '2025-11-20', hitting: hit({ pa: 4, ab: 4, h: 0, tb: 0 }), pitching: null, pts: -2, opponent: { id: 667 } }
    ];

    it('OPS de un tramo con las cuentas sumadas, no con los acumulados de MLB', () => {
        const games = windowGames(log, 15, '2025-12-23');
        expect(games.map((game) => game.gamePk)).toEqual([3, 4, 5]);
        const ops = valueOfGames(games, 'B')!;
        // H 3, VB 8, BB 0, ES 1, BT 4: OBP 3/9, SLG 4/8
        expect(ops.toFixed(3)).toBe((3 / 9 + 4 / 8).toFixed(3));
    });

    it('promedio móvil de 5 juegos con los anteriores del juego a juego', () => {
        const history = chronological(log);
        expect(history.map((game) => game.gamePk)).toEqual([1, 2, 3, 4, 5]);
        const values = rollingValues(history, history.slice(-2), 'B', 2);
        expect(values[0]!.toFixed(3)).toBe(slashOf({ ab: 7, h: 2, bb: 0, hbp: 0, sf: 0, tb: 2 }).ops!.toFixed(3));
        expect(movingAverage([10, 20, 30], 2)).toEqual([10, 15, 25]);
    });

    it('dobles juegos: J1 y J2 por el orden del día', () => {
        const tags = doubleHeaderTags(log);
        expect(tags.get(3)).toBe(1);
        expect(tags.get(4)).toBe(2);
        expect(tags.has(5)).toBe(false);
    });

    it('sin corredores en posición = la temporada menos esos turnos', () => {
        const risp = hit({ g: 34, pa: 53, ab: 35, h: 14, d: 2, bb: 15, hbp: 0, sf: 3, tb: 16 });
        const rest = minusHitting(celestino, risp);
        expect(rest.pa).toBe(156);
        expect(rest.ab).toBe(139);
        const slash = slashOf(rest);
        expect(slash.obp!.toFixed(3)).toBe(((55 - 14 + 32 - 15) / (139 + 17 + 0 + 0)).toFixed(3));
    });

    it('la frase de un par sale con .100 de diferencia y 20+ de muestra por lado', () => {
        expect(pairVerdict(0.895, 0.751, 102, 107, 'B')).toEqual({ side: 'left', diff: expect.closeTo(0.144, 5) });
        expect(pairVerdict(0.8, 0.825, 43, 166, 'B')).toBeNull();
        expect(pairVerdict(0.95, 0.7, 10, 166, 'B')).toBeNull();
        // Lanzador: OPS en contra, menos es mejor
        expect(pairVerdict(0.429, 0.787, 55, 56, 'P')!.side).toBe('left');
    });

    it('contra cada equipo con el juego a juego', () => {
        const rows = vsTeamsOf(log, 'B');
        const agu = rows.find((row) => row.opponentId === 667)!;
        expect(agu.g).toBe(2);
        expect(agu.hitting!.ab).toBe(5);
        expect(agu.pts).toBe(7);
    });

    it('edad en la temporada vista, hacia dónde jala y entradas', () => {
        expect(seasonAge('1999-02-13', 2025, 'lidom')).toBe(26);
        expect(seasonAge('1999-12-01', 2025, 'lidom')).toBe(25);
        expect(seasonAge(null, 2025, 'lidom')).toBeNull();
        expect(pullSide('R')).toBe('lf');
        expect(pullSide('L')).toBe('rf');
        expect(pullSide('S')).toBeNull();
        expect(ipOf(83)).toBe('27.2');
        expect(eraOf({ er: 6, outs: 83 })!.toFixed(2)).toBe('1.95');
    });
});

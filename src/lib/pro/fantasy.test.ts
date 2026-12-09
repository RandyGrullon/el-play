import { describe, expect, it } from 'vitest';
import {
    alignSeries,
    betterSide,
    binIndex,
    compareLineups,
    dayRanking,
    formCompare,
    histogram,
    idealTeam,
    isGap,
    lockGroups,
    movementOf,
    partsTotal,
    pointParts,
    projectionOf,
    rankIn,
    ranked,
    replayParts,
    replaySteps,
    standingRows,
    startersOf,
    streakOf,
    surname,
    tableWindow,
    teamFormOf,
    teamGamesOf,
    topPercent,
    type ReplayAtBat
} from './fantasy';
import { RULES, playerScore, type DayEntry, type FantasyDay, type FantasyPlayer } from '../fantasy';

// Fantasy PRO (parte «Fantasy y fanáticos»): la lógica pura de las pantallas, con líneas reales de LIDOM del 16-10-2026.
const SCORING: FantasyDay['scoring'] = {
    batter: { single: 3, double: 5, triple: 8, homeRun: 10, run: 2, rbi: 2, walk: 2, hitByPitch: 2, stolenBase: 5, strikeOut: -1 },
    pitcher: { out: 1, strikeOut: 2, win: 5, save: 5, earnedRun: -2, hit: -0.5, walk: -0.5 }
};

const player = (id: number, teamId: number, gamePk: number, points: number, role: 'B' | 'P' = 'B', extra: Partial<FantasyPlayer> = {}): FantasyPlayer => ({
    id,
    name: `Pelotero ${id}`,
    teamId,
    gamePk,
    role,
    pos: role === 'P' ? 'P' : 'OF',
    starter: true,
    played: true,
    line: null,
    points,
    ...extra
});

const game = (gamePk: number, away: number, home: number, state: 'preview' | 'live' | 'final', date: string) =>
    ({
        gamePk,
        league: 'lidom',
        date,
        state,
        detailedState: state === 'final' ? 'Final' : 'Scheduled',
        gameType: 'R',
        description: null,
        venue: 'Estadio',
        scheduledInnings: 9,
        inningsPlayed: null,
        away: { id: away, name: 'A', abbrev: `A${away}`, logo: '', color: '#000000', record: null, score: null, isWinner: false, probable: null },
        home: { id: home, name: 'H', abbrev: `H${home}`, logo: '', color: '#ffffff', record: null, score: null, isWinner: false, probable: null },
        live: null,
        decisions: null
    }) as FantasyDay['games'][number];

describe('desglose de puntos', () => {
    it('suma lo mismo que el servidor con líneas reales (Lester 26, Medina 34.5, Celestino −1, Luciano 25)', () => {
        const lester = { role: 'B' as const, line: { ab: 6, h: 2, d: 1, t: 0, hr: 1, r: 2, rbi: 4, bb: 0, hbp: 0, sb: 0, k: 1 } };
        const medina = { role: 'P' as const, line: { ip: '5.0', outs: 15, k: 9, er: 1, h: 3, bb: 0, w: 1, sv: 0 } };
        const celestino = { role: 'B' as const, line: { ab: 4, h: 0, d: 0, t: 0, hr: 0, r: 0, rbi: 0, bb: 0, hbp: 0, sb: 0, k: 1 } };
        const luciano = { role: 'B' as const, line: { ab: 5, h: 3, d: 1, t: 0, hr: 1, r: 2, rbi: 1, bb: 1, hbp: 0, sb: 0, k: 1 } };
        expect(partsTotal(pointParts(lester, SCORING))).toBe(26);
        expect(partsTotal(pointParts(medina, SCORING))).toBe(34.5);
        expect(partsTotal(pointParts(celestino, SCORING))).toBe(-1);
        expect(partsTotal(pointParts(luciano, SCORING))).toBe(25);
        // Lester: 2B 5 · HR 10 · C ×2 = 4 · CI ×4 = 8 · K −1 (el sencillo no sale: tiene 0)
        expect(pointParts(lester, SCORING).map((part) => [part.key, part.count, part.pts])).toEqual([
            ['double', 1, 5],
            ['homeRun', 1, 10],
            ['run', 2, 4],
            ['rbi', 4, 8],
            ['strikeOut', 1, -1]
        ]);
        expect(pointParts({ role: 'B', line: null }, SCORING)).toEqual([]);
    });

    it('robos, golpeados, bases por bolas del lanzador y salvados', () => {
        expect(partsTotal(pointParts({ role: 'B', line: { ab: 4, h: 1, d: 0, t: 0, hr: 0, r: 2, rbi: 0, bb: 0, hbp: 1, sb: 0, k: 2 } }, SCORING))).toBe(7);
        expect(partsTotal(pointParts({ role: 'B', line: { ab: 3, h: 1, d: 1, t: 0, hr: 0, r: 1, rbi: 0, bb: 0, hbp: 0, sb: 1, k: 0 } }, SCORING))).toBe(12);
        expect(partsTotal(pointParts({ role: 'P', line: { ip: '1.0', outs: 3, k: 1, er: 1, h: 1, bb: 1, w: 0, sv: 0 } }, SCORING))).toBe(2);
        expect(partsTotal(pointParts({ role: 'P', line: { ip: '1.0', outs: 3, k: 1, er: 0, h: 0, bb: 0, w: 0, sv: 1 } }, SCORING))).toBe(10);
    });
});

describe('proyección y equipo ideal', () => {
    it('la proyección es el promedio por juego, ×1.5 el capitán, y sin promedio no se inventa', () => {
        const day = { players: [player(1, 10, 1, 0), player(2, 11, 1, 0), player(3, 12, 1, 0, 'P')] };
        const ppg: Record<number, number | null> = { 1: 9.6, 2: 8.8, 3: null };
        const projection = projectionOf(day, { lineup: [1, 2, 3, 99], captain: 1 }, (id) => ppg[id]);
        expect(projection.byId).toEqual({ 1: 14.4, 2: 8.8, 3: null });
        expect(projection).toMatchObject({ total: 23.2, known: 2, count: 3 });
    });

    it('el ideal respeta 5 + 1 y máximo 2 por equipo, y escoge bien al capitán', () => {
        const day = {
            players: [
                player(1, 10, 1, 30),
                player(2, 10, 1, 29),
                player(3, 10, 1, 28),
                player(4, 11, 1, 10),
                player(5, 12, 2, 9),
                player(6, 13, 2, 8),
                player(7, 14, 2, 1),
                player(8, 10, 1, 40, 'P'),
                player(9, 11, 1, 20, 'P'),
                player(10, 15, 3, 50, 'B', { played: false })
            ]
        };
        const ideal = idealTeam(day)!;
        const perTeam = new Map<number, number>();
        for (const item of ideal.players) perTeam.set(item.teamId, (perTeam.get(item.teamId) ?? 0) + 1);
        expect([...perTeam.values()].every((count) => count <= RULES.perTeam)).toBe(true);
        expect(ideal.players.filter((item) => item.role === 'B')).toHaveLength(5);
        expect(ideal.players.filter((item) => item.role === 'P')).toHaveLength(1);
        expect(ideal.players.some((item) => item.id === 10)).toBe(false); // no jugó
        // Con el lanzador de 40 del equipo 10 solo cabe un bateador de ese equipo: 40×1.5 + 30 + 10 + 9 + 8 + 1 = 118;
        // con el de 20 (equipo 11) caben dos del 10: 30×1.5 + 29 + 20 + 10 + 9 + 8 = 121 (mejor)
        expect(ideal.total).toBe(121);
        expect(ideal.captain?.id).toBe(1);
        expect(ideal.pool).toBe(9);
    });

    it('es el mejor posible (comparado con todas las combinaciones en un día pequeño)', () => {
        let seed = 7;
        const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
        for (let round = 0; round < 15; round++) {
            const players = Array.from({ length: 11 }, (_, i) => player(i + 1, 20 + Math.floor(rand() * 4), 1, Math.round((rand() * 40 - 5) * 2) / 2, i < 3 ? 'P' : 'B'));
            const ideal = idealTeam({ players })!;
            const batters = players.filter((item) => item.role === 'B');
            const pitchers = players.filter((item) => item.role === 'P');
            let best = -Infinity;
            const pick = (start: number, chosen: FantasyPlayer[]) => {
                if (chosen.length === 5) {
                    for (const pitcher of pitchers) {
                        const team = [...chosen, pitcher];
                        const counts = new Map<number, number>();
                        team.forEach((item) => counts.set(item.teamId, (counts.get(item.teamId) ?? 0) + 1));
                        if ([...counts.values()].some((count) => count > 2)) continue;
                        for (const captain of [null, ...team]) {
                            const entry = { lineup: team.map((item) => item.id), captain: captain?.id ?? null } as DayEntry;
                            best = Math.max(best, Math.round(team.reduce((sum, item) => sum + playerScore(entry, item), 0) * 10) / 10);
                        }
                    }
                    return;
                }
                for (let i = start; i < batters.length; i++) pick(i + 1, [...chosen, batters[i]]);
            };
            pick(0, []);
            if (best > -Infinity) expect(ideal.total).toBe(best);
        }
    });
});

describe('tablas: puesto, top %, histograma, movimiento y ventana', () => {
    it('puesto con empates y top % redondeado hacia arriba', () => {
        expect(rankIn([148.5, 139, 131.5, 96, 96, 94], 96)).toBe(4);
        expect(rankIn([10, 5], 20)).toBe(1);
        expect(topPercent(14, 120)).toBe(12);
        expect(topPercent(1, 120)).toBe(1);
        expect(topPercent(null, 120)).toBeNull();
        expect(ranked([{ points: 10 }, { points: 10 }, { points: 4 }]).map((row) => row.rank)).toEqual([1, 1, 3]);
    });

    it('histograma en tramos de 20 con tu barra', () => {
        const bins = histogram([148.5, 139, 96, 81, 80, 12, -3]);
        expect(bins[0]).toEqual({ from: -20, to: 0, count: 1 });
        expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(7);
        expect(bins[binIndex(bins, 96)]).toMatchObject({ from: 80, to: 100, count: 3 });
        expect(histogram([])).toEqual([]);
    });

    it('movimiento desde la lectura anterior', () => {
        expect(movementOf(3, 5)).toBe(2);
        expect(movementOf(5, 3)).toBe(-2);
        expect(movementOf(4, null)).toBeNull();
    });

    it('la ventana deja los 3 primeros y los de alrededor tuyo, con el hueco contado', () => {
        const rows = Array.from({ length: 20 }, (_, i) => ({ id: i }));
        const shown = tableWindow(rows, 13);
        expect(shown.filter((row) => !isGap(row)).map((row) => (row as { id: number }).id)).toEqual([0, 1, 2, 12, 13, 14]);
        expect(shown.find(isGap)).toEqual({ gap: 9 });
        expect(tableWindow(rows, 2)).toHaveLength(4);
        expect(tableWindow(rows, -1)).toHaveLength(3);
    });
});

describe('día: cierres, titulares y forma de los equipos', () => {
    it('agrupa a tus peloteros por la hora de su juego (solo los que no han empezado)', () => {
        const NOW = Date.parse('2026-10-17T20:00:00Z');
        const day = {
            league: 'lidom',
            date: '2026-10-17',
            games: [game(1, 10, 11, 'preview', '2026-10-17T21:00:00Z'), game(2, 12, 13, 'preview', '2026-10-17T23:30:00Z'), game(3, 14, 15, 'live', '2026-10-17T19:00:00Z')],
            teams: {},
            players: [player(1, 10, 1, 0), player(2, 12, 2, 0), player(3, 13, 2, 0), player(4, 14, 3, 0)],
            scoring: SCORING
        } as unknown as FantasyDay;
        const groups = lockGroups(day, { lineup: [3, 1, 2, 4] }, NOW);
        expect(groups.map((group) => [group.gamePk, group.players.map((item) => item.id)])).toEqual([
            [1, [1]],
            [2, [3, 2]]
        ]);
    });

    it('titulares solo de alineaciones publicadas', () => {
        expect([...startersOf({ league: 'lidom', date: 'x', games: [{ gamePk: 1, state: 'preview', away: [5, 6], home: null }], posted: 1, updatedAt: '' })]).toEqual([5, 6]);
        expect(startersOf(undefined).size).toBe(0);
    });

    it('récord, últimos 10, racha y diferencia de carreras con el mejor de cada uno', () => {
        expect(streakOf('W3')).toEqual({ won: true, n: 3 });
        expect(streakOf('L1')).toEqual({ won: false, n: 1 });
        expect(streakOf('-')).toBeNull();
        const row = (id: number, wins: number, losses: number, streak: string, runDiff: number) =>
            ({ team: { id }, wins, losses, lastTen: { wins, losses }, streak, runsScored: 0, runsAllowed: 0, pro: { runDiff } }) as never;
        const forms = teamFormOf(standingRows({ type: 'lidom', activePhase: 'regular', regular: [row(670, 1, 0, 'W1', 3), row(672, 1, 0, 'W1', 10)], roundRobin: [], final: [] } as never));
        expect(forms.get(672)).toEqual({ wins: 1, losses: 0, last10: { wins: 1, losses: 0 }, streak: { won: true, n: 1 }, runDiff: 10 });
        expect(formCompare(forms.get(670), forms.get(672))).toEqual({ record: null, last10: null, streak: null, runDiff: 'home' });
        expect(betterSide(-11, -3)).toBe('home');
        expect(betterSide(null, 2)).toBeNull();
    });
});

describe('líneas, comparaciones y tabla del día', () => {
    it('alinea las líneas por fecha, por día o acumuladas', () => {
        const aligned = alignSeries({ fan: [{ date: '2026-10-16', total: 148.5 }, { date: '2026-10-18', total: 20 }], me: [{ date: '2026-10-16', total: 96 }] }, 'daily');
        expect(aligned.dates).toEqual(['2026-10-16', '2026-10-18']);
        expect(aligned.values).toEqual({ fan: [148.5, 20], me: [96, null] });
        expect(alignSeries({ fan: [{ date: 'a', total: 10 }, { date: 'b', total: 5 }], me: [{ date: 'b', total: 3 }] }, 'cumulative').values).toEqual({ fan: [10, 15], me: [null, 3] });
    });

    it('comparar: los que tienen los dos (la corona marca la diferencia) y los distintos emparejados por puntos', () => {
        const item = (id: number, points: number, captain = false) => ({ id, name: `P ${id}`, teamId: 1, points, score: captain ? points * 1.5 : points, captain });
        const { common, pairs } = compareLineups([item(1, 26, true), item(2, 34.5), item(3, 25), item(4, 23)], [item(1, 26), item(2, 34.5), item(5, 6), item(6, 13)]);
        expect(common.map((row) => [row.left?.id, row.diff])).toEqual([
            [1, 13],
            [2, 0]
        ]);
        expect(pairs.map((row) => [row.left?.id, row.right?.id, row.diff])).toEqual([
            [3, 6, 12],
            [4, 5, 17]
        ]);
    });

    it('la tabla del día puntúa con el equipo que contaba al empezar cada juego (antitrampa)', () => {
        const start = Date.parse('2026-10-16T23:00:00Z');
        const finished = { ...game(1, 10, 11, 'final', '2026-10-16T23:00:00Z'), away: { ...game(1, 10, 11, 'final', '').away, isWinner: true } };
        const day = { league: 'lidom', date: '2026-10-16', games: [finished], teams: {}, players: [player(1, 10, 1, 20), player(2, 11, 1, 8)], scoring: SCORING } as unknown as FantasyDay;
        const rows = dayRanking(day, [
            { userId: 'a', name: 'A', entry: { lineup: [1], captain: 1, picks: { 1: 10 }, savedAt: 0 } },
            // Metió al 2 cuando el juego ya había empezado: no cuenta
            { userId: 'b', name: 'B', entry: { lineup: [2], captain: null, picks: {}, savedAt: 0, history: { v: 1, players: { 2: [[start + 60000, null]] }, captain: [], picks: {} } } }
        ]);
        expect(rows.map((row) => [row.userId, row.points, row.rank])).toEqual([
            ['a', 40, 1],
            ['b', 0, 2]
        ]);
    });
});

describe('repetición jugada a jugada', () => {
    const atBat = (i: number, batter: number, pitcher: number, event: string | null, extra: Partial<ReplayAtBat> = {}): ReplayAtBat => ({
        i,
        inning: 1,
        top: true,
        complete: true,
        event,
        rbi: 0,
        outs: 0,
        away: 0,
        home: 0,
        desc: '',
        batter: { id: batter, name: `B${batter}` },
        pitcher: { id: pitcher, name: `P${pitcher}` },
        ...extra
    });

    it('cuenta como el box: jonrón con impulsadas y carrera, robo, ponches, outs, carrera limpia y victoria', () => {
        const atBats = [atBat(0, 1, 9, 'single'), atBat(1, 2, 9, 'home_run', { rbi: 2 }), atBat(2, 3, 9, 'strikeout'), atBat(3, 4, 9, 'field_out')];
        const plays = [
            { i: 0, runners: [] },
            {
                i: 1,
                runners: [
                    { id: 1, scored: true as const, earned: true, pitcher: 9 },
                    { id: 2, scored: true as const, earned: true, pitcher: 9 }
                ]
            },
            { i: 2, runners: [{ id: 3, out: true as const }, { id: 5, event: 'stolen_base_2b' }] },
            { i: 3, runners: [{ id: 4, out: true as const }] }
        ];
        const steps = replaySteps(atBats, plays, { winner: { id: 9 }, save: null }, SCORING, [1, 2, 9]);
        // Jugadas donde intervienen los míos (1, 2 y el lanzador 9: todas) y la de la victoria al final
        expect(steps).toHaveLength(5);
        const last = steps[steps.length - 1];
        expect(last.final).toBe(true);
        // 1: sencillo 3 + carrera 2 = 5; 2: jonrón 10 + 2 CI 4 + carrera 2 = 16
        // 9: 2 hits −1, 2 CL −4, ponche 2, 2 outs 2, victoria 5 = 4
        expect(last.totals).toEqual({ 1: 5, 2: 16, 9: 4 });
        expect(steps[1].changes.find((change) => change.id === 2)).toEqual({ id: 2, pts: 16, keys: ['homeRun', 'rbi', 'run'] });
        expect(replayParts(last.parts[9], 'P', SCORING).map((part) => [part.key, part.count, part.pts])).toEqual([
            ['out', 2, 2],
            ['strikeOut', 1, 2],
            ['win', 1, 5],
            ['earnedRun', 2, -4],
            ['hit', 2, -1]
        ]);
    });

    it('sin los míos en el juego no hay jugadas', () => {
        expect(replaySteps([atBat(0, 1, 2, 'single')], [], null, SCORING, [99])).toEqual([]);
    });
});

describe('ayudas', () => {
    it('apellidos para frases cortas y juegos por equipo', () => {
        expect(surname('Josh Lester')).toBe('Lester');
        expect(surname('Deyvison De Los Santos')).toBe('De Los Santos');
        expect(surname('Mel Rojas Jr.')).toBe('Rojas');
        expect(teamGamesOf([{ g: 1 }, { g: 3 }, { g: 0 }])).toBe(3);
    });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    alignSeries,
    badgeOf,
    betterSide,
    binIndex,
    compareLineups,
    dayRanking,
    formCompare,
    histogram,
    idealTeam,
    isFiltered,
    isGap,
    lineupStatuses,
    lockGroups,
    movementOf,
    partsTotal,
    pointParts,
    projectionOf,
    rankIn,
    ranked,
    replayParts,
    replaySteps,
    scoutOptions,
    scoutingDay,
    standingRows,
    startersOf,
    streakOf,
    surname,
    tableWindow,
    teamFormOf,
    teamGamesOf,
    topPercent,
    withoutPlayer,
    type ReplayAtBat
} from './fantasy';
import { RULES, addPlayer, getStore, playerScore, replacePlayer, resetUndo, rulesOf, setCaptain, setStoreOwner, undoLast, undoState, type DayEntry, type FantasyDay, type FantasyPlayer } from '../fantasy';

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

    it('con las claves de las reglas v2 (hbp, strikeout) da lo mismo', () => {
        const v2 = rulesOf({ scoring: SCORING }).scoring;
        expect(v2.batter.hbp).toBe(2);
        const line = { role: 'B' as const, line: { ab: 4, h: 1, d: 0, t: 0, hr: 0, r: 2, rbi: 0, bb: 0, hbp: 1, sb: 0, k: 2 } };
        expect(partsTotal(pointParts(line, v2))).toBe(partsTotal(pointParts(line, SCORING)));
        expect(pointParts(line, v2).map((part) => part.key)).toEqual(['single', 'run', 'hitByPitch', 'strikeOut']);
        const pitcher = { role: 'P' as const, line: { ip: '2.0', outs: 6, k: 3, er: 0, h: 1, bb: 0, w: 0, sv: 0 } };
        expect(partsTotal(pointParts(pitcher, v2))).toBe(11.5);
    });

    it('robos, golpeados, bases por bolas del lanzador y salvados', () => {
        expect(partsTotal(pointParts({ role: 'B', line: { ab: 4, h: 1, d: 0, t: 0, hr: 0, r: 2, rbi: 0, bb: 0, hbp: 1, sb: 0, k: 2 } }, SCORING))).toBe(7);
        expect(partsTotal(pointParts({ role: 'B', line: { ab: 3, h: 1, d: 1, t: 0, hr: 0, r: 1, rbi: 0, bb: 0, hbp: 0, sb: 1, k: 0 } }, SCORING))).toBe(12);
        expect(partsTotal(pointParts({ role: 'P', line: { ip: '1.0', outs: 3, k: 1, er: 1, h: 1, bb: 1, w: 0, sv: 0 } }, SCORING))).toBe(2);
        expect(partsTotal(pointParts({ role: 'P', line: { ip: '1.0', outs: 3, k: 1, er: 0, h: 0, bb: 0, w: 0, sv: 1 } }, SCORING))).toBe(10);
    });
});

/** Un día con sus juegos (por defecto, uno terminado por cada gamePk de los peloteros) */
const dayWith = (players: FantasyPlayer[], extra: Partial<FantasyDay> = {}): FantasyDay => ({
    league: 'lidom',
    date: '2026-10-16',
    games: [...new Set(players.map((item) => item.gamePk))].map((gamePk) => game(gamePk, 900 + gamePk, 950 + gamePk, 'final', '2026-10-16T23:00:00Z')),
    teams: {},
    players,
    scoring: SCORING,
    ...extra
});

describe('proyección y equipo ideal', () => {
    it('la proyección es la del servidor, ×1.5 el capitán, sin proyección no se inventa y un pospuesto no suma', () => {
        const players = [player(1, 10, 1, 0, 'B', { proj: 9.6 }), player(2, 11, 1, 0, 'B', { proj: 8.8 }), player(3, 12, 1, 0, 'P'), player(4, 13, 2, 0, 'B', { proj: 7 })];
        const day = dayWith(players);
        day.games[1] = { ...day.games[1], state: 'preview', status: 'postponed' };
        const projection = projectionOf(day, { lineup: [1, 2, 3, 4, 99], captain: 1 });
        expect(projection.byId).toEqual({ 1: 14.4, 2: 8.8, 3: null, 4: 7 });
        // 9.6 × 1.5 + 8.8 (el 4 está pospuesto: no suma), igual que projectedPoints del Lite
        expect(projection).toMatchObject({ total: 23.2, known: 3, count: 4 });
    });

    it('la corona de la proyección es la del día (reglas v2)', () => {
        const day = dayWith([player(1, 10, 1, 0, 'B', { proj: 10 })], { rules: { captain: 2 } });
        expect(projectionOf(day, { lineup: [1], captain: 1 })).toMatchObject({ byId: { 1: 20 }, total: 20 });
    });

    it('el ideal respeta 5 + 1 y máximo 2 por equipo, y escoge bien al capitán', () => {
        const day = dayWith(
            [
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
            ],
            // Tres juegos: el máximo por equipo del día es 2
            { games: [game(1, 10, 11, 'final', '2026-10-16T23:00:00Z'), game(2, 12, 13, 'final', '2026-10-16T23:00:00Z'), game(3, 14, 15, 'final', '2026-10-16T23:00:00Z')] }
        );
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

    it('con créditos, el ideal no se pasa del presupuesto del día', () => {
        const priced = (id: number, teamId: number, points: number, price: number, role: 'B' | 'P' = 'B') => player(id, teamId, teamId, points, role, { price });
        const players = [
            priced(1, 1, 40, 12),
            priced(2, 2, 38, 12),
            priced(3, 3, 36, 12),
            priced(4, 4, 30, 6),
            priced(5, 5, 20, 5),
            priced(6, 6, 18, 5),
            priced(7, 7, 16, 4),
            priced(8, 8, 25, 12, 'P'),
            priced(9, 9, 15, 4, 'P')
        ];
        const ideal = idealTeam(dayWith(players, { rules: { budget: 40 } }))!;
        expect(ideal.cost).toBeLessThanOrEqual(40);
        expect(ideal.players.reduce((sum, item) => sum + (item.price ?? 0), 0)).toBe(ideal.cost);
        // Sin tope saldrían los tres de 12: con 40 créditos no caben
        expect(ideal.players.filter((item) => (item.price ?? 0) === 12).length).toBeLessThan(3);
        const free = idealTeam(dayWith(players, { rules: { budget: null } }))!;
        expect(free.total).toBeGreaterThan(ideal.total);
    });

    it('es el mejor posible (comparado con todas las combinaciones en un día pequeño)', () => {
        let seed = 7;
        const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
        for (let round = 0; round < 15; round++) {
            // Puntos positivos: el optimizador no escoge a quien resta (igual que el Lite)
            const players = Array.from({ length: 11 }, (_, i) => player(i + 1, 20 + Math.floor(rand() * 4), 1, Math.round((rand() * 40 + 0.5) * 2) / 2, i < 3 ? 'P' : 'B'));
            const ideal = idealTeam(dayWith(players, { games: [game(1, 20, 21, 'final', '2026-10-16T23:00:00Z'), game(2, 22, 23, 'final', '2026-10-16T23:00:00Z')] }))!;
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
        // La esperada (la del último juego) no es titular confirmado
        const lineups = { league: 'lidom' as const, date: 'x', games: [{ gamePk: 1, state: 'preview', away: [5], home: [7], source: { away: 'official' as const, home: 'expected' as const } }], posted: 1, updatedAt: '' };
        expect([...startersOf(lineups)]).toEqual([5]);
    });

    it('cómo llega cada bateador según las alineaciones: confirmado, esperado o banca', () => {
        const day = {
            games: [game(1, 10, 11, 'preview', '2026-10-17T23:00:00Z'), game(2, 12, 13, 'preview', '2026-10-17T23:00:00Z')],
            players: [player(5, 10, 1, 0), player(6, 10, 1, 0), player(7, 11, 1, 0), player(8, 11, 1, 0, 'P'), player(9, 12, 2, 0)]
        };
        const lineups = { league: 'lidom' as const, date: 'x', games: [{ gamePk: 1, state: 'preview', away: [5], home: [7], source: { away: 'official' as const, home: 'expected' as const } }], posted: 1, updatedAt: '' };
        const statuses = lineupStatuses(day, lineups);
        expect(Object.fromEntries(statuses)).toEqual({ 5: 'confirmed', 6: 'bench', 7: 'expected' });
        // El lanzador y los de un juego sin lista no salen
        expect(statuses.has(8)).toBe(false);
        expect(statuses.has(9)).toBe(false);
        expect(lineupStatuses(day, undefined).size).toBe(0);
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

describe('«Escoge peloteros» del PRO', () => {
    it('ofrece «Me alcanza» solo con créditos y el % elegido solo cuando ya se sabe', () => {
        const withProj = dayWith([player(1, 10, 1, 0, 'B', { proj: 8, price: 6 })], { rules: { budget: 50 } });
        expect(scoutOptions(withProj, false)).toEqual({ affordable: true, sorts: ['proj', 'value', 'price', 'ppg', 'last5'], defaultSort: 'proj' });
        const noProj = dayWith([player(1, 10, 1, 0)], { rules: { budget: null } });
        expect(scoutOptions(noProj, true)).toEqual({ affordable: false, sorts: ['proj', 'value', 'price', 'ppg', 'last5', 'owned'], defaultSort: 'ppg' });
    });

    it('filtros puestos, el equipo sin el que sale y la insignia de cada fila', () => {
        const base = { search: '', available: true, affordable: false, starters: false, gamePk: null, teamId: null };
        expect(isFiltered(base)).toBe(false);
        expect(isFiltered({ ...base, available: false })).toBe(true);
        expect(isFiltered({ ...base, teamId: 10 })).toBe(true);
        expect(withoutPlayer({ lineup: [1, 2, 3], captain: 2 }, { id: 2 })).toEqual({ lineup: [1, 3], captain: null });
        expect(withoutPlayer({ lineup: [1, 2, 3], captain: 1 }, { id: 2 })).toEqual({ lineup: [1, 3], captain: 1 });
        const same = { lineup: [1], captain: null };
        expect(withoutPlayer(same, null)).toBe(same);
        expect(badgeOf({ status: 'confirmed', locked: false })).toBe('confirmed');
        expect(badgeOf({ status: 'confirmed', locked: true })).toBe('started');
        expect(badgeOf({ status: 'postponed', locked: false })).toBe('postponed');
        expect(badgeOf({ status: 'dnp', locked: true })).toBe('dnp');
    });

    it('el día del selector toma los últimos 5 de la forma PRO y el estado de las alineaciones si el día no los trae', () => {
        const day = dayWith([player(1, 10, 1, 0), player(2, 10, 1, 0, 'B', { last5: [1, 2], status: 'bench' }), player(3, 11, 1, 0)]);
        const form = { 1: [3, 9, -1].map((pts, index) => ({ date: `2026-10-1${5 - index}`, gamePk: 100 + index, pts })), 2: [{ date: '2026-10-15', gamePk: 100, pts: 50 }] };
        const scouting = scoutingDay(day, form, new Map([[1, 'confirmed' as const], [2, 'confirmed' as const]]));
        // Del más viejo al más nuevo (como `last5` del servidor)
        expect(scouting.players[0]).toMatchObject({ last5: [-1, 9, 3], status: 'confirmed' });
        // Lo que trae el día manda
        expect(scouting.players[1]).toMatchObject({ last5: [1, 2], status: 'bench' });
        expect(scouting.players[2]).toBe(day.players[2]);
        expect(scoutingDay(day, undefined, new Map())).toBe(day);
    });
});

describe('«Cambiar» a uno por otro', () => {
    const KEY = 'lidom:2099-10-17';
    beforeEach(() => {
        setStoreOwner('test-pro-cambiar');
        resetUndo();
    });
    afterEach(() => {
        localStorage.removeItem('el-play-fantasy-v1:test-pro-cambiar');
        setStoreOwner(null);
    });

    it('sale uno, entra otro con su corona y «Deshacer» lo vuelve atrás de una vez', () => {
        const NOW = Date.parse('2099-10-17T20:00:00Z');
        const players = [player(1, 10, 1, 0, 'B', { price: 8 }), player(2, 11, 1, 0, 'B', { price: 6 }), player(3, 12, 2, 0, 'B', { price: 7 })];
        const day = dayWith(players, { date: '2099-10-17', games: [game(1, 10, 11, 'preview', '2099-10-17T23:00:00Z'), game(2, 12, 13, 'preview', '2099-10-17T23:30:00Z')], rules: { budget: 14 } });
        addPlayer(day, { lineup: [], captain: null, picks: {}, savedAt: 0 }, players[0]);
        addPlayer(day, getStore()[KEY], players[1]);
        setCaptain(day, getStore()[KEY], players[0]);
        const before = getStore()[KEY];
        expect(before).toMatchObject({ lineup: [1, 2], captain: 1 });
        // Con 8 + 6 = 14 de 14, el 3 (7) solo cabe si sale el 1 (8)
        expect(replacePlayer(day, before, players[1], players[2], NOW)).toBe(false);
        expect(replacePlayer(day, before, players[0], players[2], NOW)).toBe(true);
        expect(getStore()[KEY]).toMatchObject({ lineup: [2, 3], captain: 3 });
        expect(undoState(day, getStore()[KEY], NOW)).toEqual({ kind: 'add', playerId: 3 });
        expect(undoLast(day, NOW)).toBe(true);
        expect(getStore()[KEY]).toMatchObject({ lineup: [1, 2], captain: 1 });
    });

    it('no cambia a uno cuyo juego ya empezó', () => {
        const LATER = Date.parse('2099-10-17T23:10:00Z');
        const players = [player(1, 10, 1, 0), player(3, 12, 2, 0)];
        const day = dayWith(players, { date: '2099-10-17', games: [game(1, 10, 11, 'preview', '2099-10-17T23:00:00Z'), game(2, 12, 13, 'preview', '2099-10-17T23:30:00Z')] });
        addPlayer(day, { lineup: [], captain: null, picks: {}, savedAt: 0 }, players[0]);
        expect(replacePlayer(day, getStore()[KEY], players[0], players[1], LATER)).toBe(false);
        expect(getStore()[KEY].lineup).toEqual([1]);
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

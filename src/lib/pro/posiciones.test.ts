import { describe, expect, it } from 'vitest';
import type { CalendarGame, ProPlayerRow, ProStandingRow, SeasonCalendar } from '../../types/pro-liga';
import {
    LEADER_CATEGORIES,
    activeSituations,
    cutStatus,
    fipOf,
    formResults,
    headToHeadMatrix,
    histogram,
    ipFromOuts,
    isoOf,
    joinList,
    lastDayNumbers,
    leaderBar,
    leadersSeason,
    luckOf,
    marginKind,
    marginOverSecond,
    pairsPending,
    phaseProgress,
    qualifierMinimums,
    raceDateTicks,
    raceModel,
    raceTicks,
    rankCategory,
    shortLabels,
    shortVenue,
    spreadLabels,
    standingBadge,
    streakParts,
    surname,
    teamGamesOf,
    tripleCrown,
    upcomingDay,
    winShare
} from './posiciones';

// ---------------------------------------------------------------- fábricas con la forma real de la API

const team = (id: number, abbrev: string) => ({ id, name: abbrev, shortName: abbrev, abbrev, logo: '', color: '#000000', flag: null });

const standing = (id: number, abbrev: string, rank: number, wins: number, losses: number, pro: Partial<ProStandingRow['pro']> = {}): ProStandingRow => ({
    rank,
    team: team(id, abbrev),
    wins,
    losses,
    gamesPlayed: wins + losses,
    pct: '.500',
    gamesBack: '-',
    streak: '-',
    lastTen: null,
    pro: { runDiff: null, expected: null, splits: {}, clinched: false, eliminated: false, eliminationNumber: null, cutGamesBack: null, ...pro }
});

const game = (gamePk: number, day: string, away: [number, number | null], home: [number, number | null], state: CalendarGame['state'] = 'final', phase: CalendarGame['phase'] = 'regular'): CalendarGame => ({
    gamePk,
    date: `${day}T23:00:00Z`,
    day,
    gameType: 'R',
    phase,
    state,
    detailedState: state,
    reason: null,
    startTimeTBD: false,
    away: { id: away[0], score: away[1], isWinner: state === 'final' && away[1] !== null && home[1] !== null ? away[1] > home[1] : null },
    home: { id: home[0], score: home[1], isWinner: state === 'final' && away[1] !== null && home[1] !== null ? home[1] > away[1] : null },
    venue: 'Estadio Quisqueya Juan Marichal',
    description: null,
    doubleHeader: null,
    gameNumber: 1,
    seriesGameNumber: 1,
    gamesInSeries: 1,
    ifNecessary: false,
    dayNight: 'night'
});

const calendar = (games: CalendarGame[], extra: Partial<SeasonCalendar> = {}): SeasonCalendar => ({
    league: 'lidom',
    season: 2026,
    isPreviousSeason: false,
    timeZone: 'America/Santo_Domingo',
    teams: {},
    games,
    race: {},
    headToHead: {},
    form: {},
    live: false,
    updatedAt: '2026-10-17T12:00:00Z',
    ...extra
});

const hitter = (id: number, name: string, line: Partial<NonNullable<ProPlayerRow['hitting']>>, extra: Partial<ProPlayerRow> = {}): ProPlayerRow => ({
    id,
    name,
    teamId: 669,
    pos: 'OF',
    number: null,
    role: 'B',
    g: line.g ?? 50,
    pts: 0,
    ppg: 0,
    last5: null,
    pitching: null,
    hitting: { g: 50, pa: 200, ab: 180, r: 0, h: 50, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, k: 0, sb: 0, cs: 0, hbp: 0, avg: '.278', obp: '.300', slg: '.400', ops: '.700', ibb: 0, sh: 0, go: 0, ao: 0, np: 0, lob: 0, ...line },
    ...extra
});

const pitcher = (id: number, name: string, line: Partial<NonNullable<ProPlayerRow['pitching']>>, extra: Partial<ProPlayerRow> = {}): ProPlayerRow => ({
    id,
    name,
    teamId: 672,
    pos: 'P',
    number: null,
    role: 'P',
    g: line.g ?? 10,
    pts: 0,
    ppg: 0,
    last5: null,
    hitting: null,
    pitching: { g: 10, gs: 10, ip: '50.0', outs: 150, w: 0, l: 0, sv: 0, hld: 0, k: 0, bb: 0, h: 0, er: 0, hr: 0, hbp: 0, era: '3.00', whip: '1.20', r: 0, ibb: 0, cg: 0, sho: 0, gf: 0, svo: 0, bs: 0, ir: 0, irs: 0, wp: 0, bk: 0, go: 0, ao: 0, strikes: 0, ...line },
    ...extra
});

const context = { teamGames: 50, fip: 3.413 };

// ---------------------------------------------------------------- posiciones

describe('posiciones PRO', () => {
    it('avance de la fase con el equipo que más ha jugado', () => {
        expect(phaseProgress([{ wins: 1, losses: 0 }, { wins: 0, losses: 1 }], 50)).toEqual({ played: 1, perTeam: 50, share: 0.02 });
        expect(phaseProgress([], null)).toEqual({ played: 0, perTeam: null, share: null });
    });

    it('racha, suerte e insignias', () => {
        expect(streakParts('W3')).toEqual({ won: true, count: 3 });
        expect(streakParts('L1')).toEqual({ won: false, count: 1 });
        expect(streakParts('-')).toBeNull();
        expect(luckOf(standing(1, 'AGU', 1, 32, 17, { expected: { wins: 28, losses: 21 } }))).toBe(4);
        expect(luckOf(standing(1, 'AGU', 1, 1, 0))).toBeNull();
        expect(standingBadge(standing(1, 'AGU', 1, 32, 17, { clinched: true }), 4)).toEqual({ kind: 'clinched' });
        expect(standingBadge(standing(2, 'LIC', 6, 21, 29, { eliminationNumber: 'E' }), 4)).toEqual({ kind: 'eliminated' });
        expect(standingBadge(standing(3, 'ESC', 5, 0, 1, { eliminationNumber: 50 }), 4)).toEqual({ kind: 'elimination', number: 50 });
        // Arriba del corte no lleva número de eliminación
        expect(standingBadge(standing(4, 'EST', 1, 1, 0, { eliminationNumber: 50 }), 4)).toBeNull();
    });

    it('lugar respecto a la línea de corte', () => {
        expect(cutStatus(standing(1, 'EST', 1, 1, 0, { cutGamesBack: -1 }), 4)).toEqual({ kind: 'in' });
        expect(cutStatus(standing(2, 'AGU', 4, 0, 1, { cutGamesBack: 0 }), 4)).toEqual({ kind: 'line' });
        expect(cutStatus(standing(3, 'ESC', 5, 0, 1, { cutGamesBack: 0 }), 4)).toEqual({ kind: 'tied' });
        expect(cutStatus(standing(4, 'LIC', 6, 21, 29, { cutGamesBack: 2 }), 4)).toEqual({ kind: 'behind', games: 2 });
        expect(cutStatus(standing(4, 'LIC', 6, 21, 29, { cutGamesBack: 2 }), null)).toBeNull();
    });

    it('carrera: inicio en 0, juegos sobre .500 y línea de corte entre el 4.º y el 5.º', () => {
        const race = {
            dates: ['2026-10-16', '2026-10-17'],
            teams: {
                669: { w: [1, 2], l: [0, 0] },
                670: { w: [1, 1], l: [0, 1] },
                672: { w: [1, 1], l: [0, 1] },
                667: { w: [0, 1], l: [1, 1] },
                671: { w: [0, 0], l: [1, 2] },
                668: { w: [0, 0], l: [1, 2] }
            }
        };
        const model = raceModel(race, [669, 670, 672, 667, 671, 668], 4)!;
        expect(model.lines[0]).toEqual({ teamId: 669, values: [0, 1, 2] });
        expect(model.lines[4].values).toEqual([0, -1, -2]);
        // 4.º y 5.º: fecha 1 (−1, −1) → −1; fecha 2 (0, −2) → −1
        expect(model.cut).toEqual([0, -1, -1]);
        expect(model.domain).toEqual([-3, 3]);
        expect(raceModel({ dates: [], teams: {} }, [669], 4)).toBeNull();
        expect(raceModel(race, [669, 670], 4)?.cut).toBeNull();
    });

    it('marcas de la carrera y rótulos que no se pisan', () => {
        expect(raceTicks([-2, 2])).toEqual([-2, -1, 0, 1, 2]);
        expect(raceTicks([-16, 16])).toEqual([-15, -10, -5, 0, 5, 10, 15]);
        expect(raceDateTicks(1)).toEqual([0, 1]);
        expect(raceDateTicks(50)).toEqual([0, 17, 33, 50]);
        const ys = spreadLabels([50, 50, 50, 120], 18, 0, 200);
        expect(ys[1] - ys[0]).toBeGreaterThanOrEqual(18);
        expect(ys[2] - ys[1]).toBeGreaterThanOrEqual(18);
        expect(ys[3]).toBe(120);
        // Empujados hacia arriba si no caben abajo
        const bottom = spreadLabels([195, 195], 18, 0, 200);
        expect(bottom[1]).toBe(200);
        expect(bottom[0]).toBe(182);
    });

    it('calendario: próxima fecha, cara a cara y la fecha en cifras', () => {
        const cal = calendar(
            [
                game(1, '2026-10-16', [667, 1], [670, 4]),
                game(2, '2026-10-16', [672, 12], [671, 2]),
                game(3, '2026-10-16', [669, 11], [668, 0]),
                game(4, '2026-10-17', [670, null], [672, null], 'preview'),
                game(5, '2026-10-18', [667, null], [670, null], 'preview'),
                game(6, '2026-10-17', [668, null], [667, null], 'postponed')
            ],
            {
                race: { regular: { dates: ['2026-10-16'], teams: {} } },
                headToHead: { regular: { 667: { 670: { wins: 0, losses: 1, runsFor: 1, runsAgainst: 4 } }, 670: { 667: { wins: 1, losses: 0, runsFor: 4, runsAgainst: 1 } } } },
                form: { 670: [{ gamePk: 1, day: '2026-10-16', phase: 'regular', opponentId: 667, isHome: true, isWin: true, runs: 4, runsAllowed: 1 }] }
            }
        );
        const today = upcomingDay(cal, 'regular', '2026-10-17')!;
        expect(today.day).toBe('2026-10-17');
        expect(today.games.map((g) => g.gamePk)).toEqual([4]);
        expect(upcomingDay(cal, 'roundRobin', '2026-10-17')).toBeNull();

        const day = lastDayNumbers(cal, 'regular')!;
        expect(day).toMatchObject({ day: '2026-10-16', number: 1, games: 3 });
        expect(day.runsPerGame).toBe(10);
        expect(day.blowout?.game.gamePk).toBe(3);
        expect(day.blowout?.margin).toBe(11);
        // Paliza desde 5 carreras; con menos es solo el mayor margen
        expect(marginKind(11)).toBe('blowout');
        expect(marginKind(5)).toBe('blowout');
        expect(marginKind(1)).toBe('margin');
        expect(marginKind(0)).toBeNull();
        expect(shortVenue('Estadio Quisqueya Juan Marichal')).toBe('Quisqueya');
        expect(shortVenue('Estadio Tetelo Vargas')).toBe('Tetelo Vargas');
        expect(shortVenue('Estadio Panamericano de los Charros')).toBe('Panamericano');
        expect(shortVenue('Hiram Bithorn Stadium')).toBe('Hiram Bithorn');
        expect(shortVenue('loanDepot park')).toBe('loanDepot park');

        const matrix = headToHeadMatrix(cal, 'regular', [667, 670, 672], '2026-10-17');
        expect(matrix[0][0]).toBeNull();
        expect(matrix[0][1]).toEqual({ wins: 0, losses: 1, played: 1, next: '2026-10-18' });
        expect(matrix[1][0]).toEqual({ wins: 1, losses: 0, played: 1, next: '2026-10-18' });
        expect(matrix[1][2]).toEqual({ wins: 0, losses: 0, played: 0, next: '2026-10-17' });
        // 667-672 no tiene juego anunciado: no se puede decir cuándo se cruzan todas
        expect(pairsPending(matrix)).toEqual({ pairs: 3, pending: 2, by: null });
        expect(pairsPending(headToHeadMatrix(cal, 'regular', [667, 670], '2026-10-17'))).toEqual({ pairs: 1, pending: 0, by: null });
        expect(pairsPending(headToHeadMatrix(cal, 'regular', [670, 672], '2026-10-17'))).toEqual({ pairs: 1, pending: 1, by: '2026-10-17' });

        expect(formResults(cal, 670)).toEqual(['W']);
        expect(formResults(cal, 999)).toBeNull();
    });

    it('situaciones: solo las que tienen juegos', () => {
        const rows = [
            standing(1, 'EST', 1, 1, 0, { splits: { away: { wins: 1, losses: 0 }, home: { wins: 0, losses: 0 }, night: { wins: 1, losses: 0 } } }),
            standing(2, 'GIG', 2, 0, 1, { splits: { home: { wins: 0, losses: 1 }, night: { wins: 0, losses: 1 }, day: { wins: 0, losses: 0 } } })
        ];
        expect(activeSituations(rows)).toEqual(['home', 'away', 'night']);
        expect(winShare({ wins: 3, losses: 1 })).toBe(0.75);
        expect(winShare({ wins: 0, losses: 0 })).toBeNull();
    });
});

// ---------------------------------------------------------------- líderes

describe('líderes PRO', () => {
    const hitters = [
        hitter(1, 'Miguel Sanó', { hr: 9, rbi: 25, avg: '.315', slg: '.663', pa: 101, g: 23 }),
        hitter(2, 'Bryan De La Cruz', { hr: 8, rbi: 40, avg: '.300', slg: '.515', pa: 190 }),
        hitter(3, 'Josh Lester', { hr: 6, rbi: 20, avg: '.290', slg: '.480', pa: 150 }),
        hitter(4, 'Yairo Navarro', { hr: 6, rbi: 26, avg: '.310', slg: '.486', pa: 160 }),
        hitter(5, 'Robinson Castro', { hr: 6, rbi: 26, avg: '.260', slg: '.475', pa: 170 }),
        hitter(6, 'Sin Jonrones', { hr: 0, rbi: 1, avg: '.400', slg: '.400', pa: 20 }),
        hitter(7, 'Ismael Munguia', { hr: 1, rbi: 10, avg: '.368', slg: '.450', pa: 180 })
    ];

    it('conteo: sin ceros, empates T-n y los empatados que no caben', () => {
        const board = rankCategory(hitters, LEADER_CATEGORIES.hr, context, null, 4);
        expect(board.leaders.map((item) => `${item.rank}${item.tied ? 'T' : ''} ${item.row.name}`)).toEqual(['1 Miguel Sanó', '2 Bryan De La Cruz', '3T Josh Lester', '3T Robinson Castro']);
        expect(board.tiedOut.map((item) => item.row.name)).toEqual(['Yairo Navarro']);
        expect(board.eligible).toBe(6);
        expect(rankCategory(hitters, LEADER_CATEGORIES.hr, context).leaders.some((item) => item.value === 0)).toBe(false);
    });

    it('tasas: solo calificados (2 AP por juego del equipo) y empates por el valor escrito', () => {
        const board = rankCategory(hitters, LEADER_CATEGORIES.avg, context, { avg: '.247' } as never);
        // «Sin Jonrones» (20 AP) no llega a 100 AP en 50 juegos; Sanó (101 AP) sí
        expect(board.leaders.map((item) => item.row.name)).toEqual(['Ismael Munguia', 'Miguel Sanó', 'Yairo Navarro', 'Bryan De La Cruz', 'Josh Lester', 'Robinson Castro']);
        expect(board.leaders[0].display).toBe('.368');
        expect(board.average).toBeCloseTo(0.247);
        expect(qualifierMinimums(50)).toEqual({ pa: 100, outs: 60 });
        expect(qualifierMinimums(1)).toEqual({ pa: 5, outs: 3 });
        expect(teamGamesOf(hitters)).toBe(50);
    });

    it('menos es mejor (EFE) y FIP con la constante de la liga', () => {
        const arms = [
            pitcher(10, 'Patrick Weigel', { era: '1.80', outs: 150, hr: 1, bb: 10, hbp: 1, k: 50 }),
            pitcher(11, 'Joe Corbett', { era: '2.10', outs: 140, hr: 2, bb: 12, hbp: 0, k: 40 }),
            pitcher(12, 'Corto', { era: '0.00', outs: 30 })
        ];
        const era = rankCategory(arms, LEADER_CATEGORIES.era, context, { era: '4.09' } as never);
        expect(era.leaders.map((item) => item.row.name)).toEqual(['Patrick Weigel', 'Joe Corbett']);
        expect(fipOf(arms[0].pitching, 3.413)).toBeCloseTo((13 * 1 + 3 * 11 - 2 * 50) / 50 + 3.413, 6);
        expect(fipOf(arms[0].pitching, null)).toBeNull();
        expect(rankCategory(arms, LEADER_CATEGORIES.fip, context).leaders[0].row.name).toBe('Patrick Weigel');
        expect(ipFromOuts(151)).toBe('50.1');
        expect(LEADER_CATEGORIES.ip.format(150)).toBe('50.0');
    });

    it('barra: conteos desde 0 y tasas desde el promedio de la liga', () => {
        expect(leaderBar(4, 8, LEADER_CATEGORIES.hr, null)).toBe(0.5);
        expect(leaderBar(0.305, 0.368, LEADER_CATEGORIES.avg, 0.247)).toBeCloseTo((0.305 - 0.247) / (0.368 - 0.247), 6);
        expect(leaderBar(0.2, 0.368, LEADER_CATEGORIES.avg, 0.247)).toBe(0);
        expect(leaderBar(3.0, 1.8, LEADER_CATEGORIES.era, 4.09)).toBeCloseTo((4.09 - 3) / (4.09 - 1.8), 6);
        expect(leaderBar(3.6, 1.8, LEADER_CATEGORIES.era, null)).toBe(0.5);
    });

    it('ventaja sobre el 2.º, histograma y triple corona', () => {
        const hr = rankCategory(hitters, LEADER_CATEGORIES.hr, context);
        expect(marginOverSecond(hr)).toBe(1);
        expect(marginOverSecond({ leaders: hr.leaders.slice(2, 5) })).toBe(0);
        expect(marginOverSecond({ leaders: [] })).toBeNull();

        const hist = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8], 4);
        expect(hist.counts).toEqual([2, 2, 2, 3]);
        expect(hist.binOf(8)).toBe(3);
        expect(histogram([], 4).counts).toEqual([0, 0, 0, 0]);

        const rbi = rankCategory(hitters, LEADER_CATEGORIES.rbi, context, null, 3);
        const avg = rankCategory(hitters, LEADER_CATEGORIES.avg, context, null, 3);
        const crown = tripleCrown([avg, hr, rbi]);
        expect(crown.leadsAll).toEqual([]);
        expect(crown.firsts.map((list) => list.map((item) => item.row.name))).toEqual([['Ismael Munguia'], ['Miguel Sanó'], ['Bryan De La Cruz']]);
        // En el top 3 de las tres (contando a los empatados que no caben): solo Navarro
        expect(crown.inAll.map((row) => row.name)).toEqual(['Yairo Navarro']);
    });

    it('apellidos para los rótulos cortos', () => {
        expect(surname('Bryan De La Cruz')).toBe('De La Cruz');
        expect(surname('Joe Corbett')).toBe('Corbett');
        expect(surname('Mel Rojas Jr.')).toBe('Rojas Jr.');
        expect(surname('Ichiro')).toBe('Ichiro');
        // Dos nombres de pila o una inicial en medio: solo el apellido
        expect(surname('José Manuel Fernández')).toBe('Fernández');
        expect(surname('Julio E. Rodriguez')).toBe('Rodriguez');
        expect(surname('Deyvison De Los Santos')).toBe('De Los Santos');
        expect(surname('Michael De León')).toBe('De León');
    });

    it('rótulos sin confusiones: inicial solo si se repite el apellido (sin mirar tildes)', () => {
        const labels = shortLabels([
            { id: 1, name: 'Miguel Sanó' },
            { id: 2, name: 'Bryan De La Cruz' },
            { id: 3, name: 'Oscar De La Cruz' },
            { id: 4, name: 'Aderlin Rodríguez' },
            { id: 5, name: 'Alberto Rodriguez' },
            { id: 6, name: 'Héctor Rodríguez' },
            { id: 7, name: 'Deyvison De Los Santos' },
            { id: 1, name: 'Miguel Sanó' }
        ]);
        expect(Object.fromEntries(labels)).toEqual({
            1: 'Sanó',
            2: 'B. De La Cruz',
            3: 'O. De La Cruz',
            4: 'Ad. Rodríguez',
            5: 'Al. Rodriguez',
            6: 'H. Rodríguez',
            7: 'De Los Santos'
        });
    });

    it('listas con «y» al final', () => {
        expect(joinList(['Sanó', 'De Los Santos', 'B. De La Cruz'], ' y ')).toBe('Sanó, De Los Santos y B. De La Cruz');
        expect(joinList(['Corbett', 'Guduan'], ' and ')).toBe('Corbett and Guduan');
        expect(joinList(['Sanó'], ' y ')).toBe('Sanó');
        expect(joinList([], ' y ')).toBe('');
    });

    it('poder aislado exacto con los conteos, no restando cifras redondeadas', () => {
        // Líneas reales de la regular 2025-26: SLG − AVG redondeados daban .233, .203 y un empate falso .171
        const iso = [
            hitter(11, 'Rodolfo Castro', { ab: 99, d: 5, t: 0, hr: 6, avg: '.242', slg: '.475', pa: 111 }),
            hitter(12, 'Héctor Rodríguez', { ab: 113, d: 5, t: 3, hr: 4, avg: '.301', slg: '.504', pa: 128 }),
            hitter(13, 'Yamaico Navarro', { ab: 142, d: 9, t: 1, hr: 6, avg: '.282', slg: '.486', pa: 170 }),
            hitter(14, 'Aderlin Rodríguez', { ab: 163, d: 7, t: 0, hr: 7, avg: '.258', slg: '.429', pa: 181 }),
            hitter(15, 'Josh Lester', { ab: 182, d: 11, t: 1, hr: 6, avg: '.236', slg: '.407', pa: 218 })
        ];
        expect(isoOf(iso[0].hitting)).toBeCloseTo(23 / 99, 9);
        expect(isoOf({ d: 1, t: 0, hr: 0, ab: 0 })).toBeNull();
        const board = rankCategory(iso, LEADER_CATEGORIES.iso, context);
        expect(board.leaders.map((item) => `${item.tied ? 'T-' : ''}${item.rank} ${item.row.name} ${item.display}`)).toEqual([
            '1 Rodolfo Castro .232',
            'T-2 Yamaico Navarro .204',
            'T-2 Héctor Rodríguez .204',
            '4 Aderlin Rodríguez .172',
            '5 Josh Lester .170'
        ]);
    });

    it('temporada de los líderes: la anterior si la nueva lleva pocos juegos', () => {
        const thin = { season: 2026, isPreviousSeason: false, type: 'lidom', regular: [{ wins: 1, losses: 0 }] };
        expect(leadersSeason(thin)).toMatchObject({ season: 2025, current: 2026, games: 1, fallback: true });
        expect(leadersSeason(thin, true)).toMatchObject({ season: 2026, fallback: false, thin: true });
        expect(leadersSeason({ ...thin, regular: [{ wins: 6, losses: 6 }] })).toMatchObject({ season: 2026, fallback: false });
        expect(leadersSeason({ season: 2026, isPreviousSeason: false, type: 'wbc' })).toMatchObject({ season: 2026, fallback: false });
        expect(leadersSeason(undefined)).toBeNull();
    });
});

import { describe, it, expect } from 'vitest';
import { ApiError } from '../api';
import type { ScheduleGame, ScheduleTeam } from '../../types';
import type { CalendarGame, SeasonCalendar, SeasonOverview } from '../../types/pro-liga';
import type { LiveSlate } from './juego';
import {
    bestOfDay,
    compareProgress,
    dayIn,
    dayInfo,
    daySummary,
    daysBetween,
    featuredFinal,
    formFromSchedule,
    gameInfoParts,
    gameList,
    headToHead,
    holdLive,
    hoursMinutes,
    inningPoints,
    inningSpans,
    inningsShown,
    isPermanent,
    joinNames,
    keyPlayEffect,
    lastGames,
    leagueStatus,
    lineParts,
    liveProgress,
    mergeLive,
    parseStreak,
    patchLinescore,
    playPoints,
    proDays,
    runDiffOf,
    seasonProgress,
    seriesBadges,
    shiftDay,
    splitDay,
    TEAM_TEXT_MIX,
    teamFill,
    toCalendarGame,
    upcomingFromSchedule,
    upcomingGames,
    winFraction,
    zonedMidnight,
    type PortadaGame,
    type PortadaWinProb
} from './portada';
import { contrastRatio, mix } from '../../components/pro/kit/color';

// Lógica pura de la portada PRO con datos reales de LIDOM del 16-17 oct 2026 (o con su misma forma)

const team = (id: number, abbrev: string, color: string, score: number | null = null, isWinner = false): ScheduleTeam => ({
    id,
    abbrev,
    name: abbrev,
    logo: '',
    color,
    record: null,
    score,
    isWinner,
    probable: null
});

const game = (gamePk: number, date: string, state: ScheduleGame['state'], away: ScheduleTeam, home: ScheduleTeam, extra: Partial<ScheduleGame> = {}): ScheduleGame => ({
    gamePk,
    league: 'lidom',
    date,
    state,
    detailedState: state === 'final' ? 'Final' : state === 'live' ? 'In Progress' : 'Scheduled',
    gameType: 'R',
    description: 'Regular Season',
    venue: 'Estadio',
    scheduledInnings: 9,
    inningsPlayed: state === 'final' ? 9 : null,
    away,
    home,
    live: null,
    decisions: null,
    ...extra
});

const AGU = 667;
const TOR = 668;
const EST = 669;
const GIG = 670;
const ESC = 671;
const LIC = 672;

// Ayer (16 oct): AGU 1-4 GIG, LIC 12-2 ESC, EST 11-0 TOR. Hoy: GIG-LIC 5:00, TOR-AGU 6:00, ESC-EST 7:30
const yesterday = [
    game(851509, '2026-10-16T23:00:00Z', 'final', team(AGU, 'AGU', '#FDB927', 1), team(GIG, 'GIG', '#aa1141', 4, true)),
    game(851491, '2026-10-16T23:15:00Z', 'final', team(LIC, 'LIC', '#0069e0', 12, true), team(ESC, 'ESC', '#E31837', 2)),
    game(851435, '2026-10-16T23:30:00Z', 'final', team(EST, 'EST', '#00be66', 11, true), team(TOR, 'TOR', '#FA4616', 0))
];
const today = [
    game(851464, '2026-10-17T21:00:00Z', 'preview', team(GIG, 'GIG', '#aa1141'), team(LIC, 'LIC', '#0069e0')),
    game(851558, '2026-10-17T22:00:00Z', 'preview', team(TOR, 'TOR', '#FA4616'), team(AGU, 'AGU', '#FDB927')),
    game(851536, '2026-10-17T23:30:00Z', 'preview', team(ESC, 'ESC', '#E31837'), team(EST, 'EST', '#00be66'))
];
const byDay = { '2026-10-16': yesterday, '2026-10-17': today };
const MORNING = Date.parse('2026-10-17T13:12:47Z'); // 9:12 a. m. en RD

describe('pizarra de la jornada', () => {
    it('juegos de hoy, en vivo, carreras de hoy y de ayer, y el próximo inicio', () => {
        const summary = daySummary(byDay, '2026-10-17', MORNING);
        expect(summary).toMatchObject({ games: 3, live: 0, runs: 0, runsYesterday: 30 });
        expect(summary.next?.gamePk).toBe(851464);
    });

    it('un pospuesto no cuenta ni es el próximo; ayer sin juegos da null', () => {
        const postponed = { ...today[0], detailedState: 'Postponed' };
        const summary = daySummary({ '2026-10-17': [postponed, today[1]] }, '2026-10-17', MORNING);
        expect(summary.games).toBe(1);
        expect(summary.next?.gamePk).toBe(851558);
        expect(summary.runsYesterday).toBeNull();
    });

    it('las carreras de hoy son las de los juegos que ya empezaron', () => {
        const live = game(1, '2026-10-17T21:00:00Z', 'live', team(GIG, 'GIG', '#aa1141', 3), team(LIC, 'LIC', '#0069e0', 2));
        expect(daySummary({ '2026-10-17': [live, today[1]] }, '2026-10-17', MORNING)).toMatchObject({ live: 1, runs: 5 });
    });
});

const season = (stage: SeasonOverview['stage'], extra: Partial<SeasonOverview> = {}): SeasonOverview => ({
    league: 'lidom',
    season: 2026,
    seasonState: 'inseason',
    today: '2026-10-17',
    timeZone: 'America/Santo_Domingo',
    regularSeasonGames: 50,
    dates: { seasonStart: '2026-10-15', regularStart: '2026-10-15', regularEnd: '2026-12-16', postStart: '2026-12-18', postEnd: '2027-01-29', seasonEnd: '2027-01-29', offseasonEnd: '2027-10-01' },
    qualifier: null,
    stage,
    day: 3,
    daysToStart: null,
    ...extra
});

describe('avance de la temporada', () => {
    it('regular: día 3 de 63 y el Round Robin desde el 18 dic', () => {
        const progress = seasonProgress(season('regular'), '2026-10-17');
        expect(progress).toMatchObject({ stage: 'regular', day: 3, total: 63, nextKind: 'post', nextDate: '2026-12-18' });
        expect(progress!.fraction).toBeCloseTo(3 / 63, 5);
    });

    it('postemporada, pausa y pretemporada; fuera de temporada o sin fechas no hay barra', () => {
        expect(seasonProgress(season('postseason'), '2026-12-20')).toMatchObject({ day: 3, total: 43, nextKind: 'end', nextDate: '2027-01-29' });
        expect(seasonProgress(season('break'), '2026-12-17')).toMatchObject({ fraction: 1, nextKind: 'post' });
        expect(seasonProgress(season('preseason', { dates: { ...season('regular').dates!, seasonStart: '2027-02-01' } }), '2026-10-17')).toMatchObject({ fraction: 0, nextKind: 'start', nextDate: '2027-02-01' });
        expect(seasonProgress(season('offseason'), '2026-10-17')).toBeNull();
        expect(seasonProgress(season('regular', { dates: null }), '2026-10-17')).toBeNull();
        expect(seasonProgress(undefined, '2026-10-17')).toBeNull();
    });

    it('fechas: días entre dos fechas y mover un día', () => {
        expect(daysBetween('2026-10-15', '2026-12-16')).toBe(62);
        expect(shiftDay('2026-10-17', -1)).toBe('2026-10-16');
        expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    });

    it('medianoche en Santo Domingo (UTC−4) para la cuenta regresiva', () => {
        expect(new Date(zonedMidnight('2027-02-01', 'America/Santo_Domingo')).toISOString()).toBe('2027-02-01T04:00:00.000Z');
        expect(new Date(zonedMidnight('2026-03-17', 'America/New_York')).toISOString()).toBe('2026-03-17T04:00:00.000Z');
    });
});

describe('termómetro de la liga', () => {
    it('racha, fracción ganada y diferencia de carreras', () => {
        expect(parseStreak('W3')).toEqual({ win: true, count: 3 });
        expect(parseStreak('L12')).toEqual({ win: false, count: 12 });
        expect(parseStreak('')).toBeNull();
        expect(winFraction(1, 0)).toBe(1);
        expect(winFraction(0, 0)).toBeNull();
        expect(runDiffOf({ runsScored: 11, runsAllowed: 0, pro: { runDiff: 11 } })).toBe(11);
        expect(runDiffOf({ runsScored: 1, runsAllowed: 4 })).toBe(-3);
        expect(runDiffOf({ runsScored: null, runsAllowed: null })).toBeNull();
    });

    const side = (id: number, score: number | null, isWinner: boolean | null) => ({ id, score, isWinner });
    const cal = (gamePk: number, date: string, state: CalendarGame['state'], away: ReturnType<typeof side>, home: ReturnType<typeof side>): CalendarGame => ({
        gamePk,
        date,
        day: date.slice(0, 10),
        gameType: 'R',
        phase: 'regular',
        state,
        detailedState: '',
        reason: null,
        startTimeTBD: false,
        away,
        home,
        venue: '',
        description: null,
        doubleHeader: null,
        gameNumber: 1,
        seriesGameNumber: 1,
        gamesInSeries: 1,
        ifNecessary: false,
        dayNight: 'night'
    });
    const calendar = {
        league: 'lidom',
        season: 2026,
        isPreviousSeason: false,
        timeZone: 'America/Santo_Domingo',
        teams: {},
        games: [
            cal(851491, '2026-10-16T23:15:00Z', 'final', side(LIC, 12, true), side(ESC, 2, false)),
            cal(851464, '2026-10-17T21:00:00Z', 'preview', side(GIG, null, null), side(LIC, null, null)),
            cal(900001, '2026-10-18T21:00:00Z', 'preview', side(ESC, null, null), side(LIC, null, null)),
            cal(900002, '2026-10-20T23:00:00Z', 'preview', side(LIC, null, null), side(GIG, null, null)),
            cal(900003, '2026-10-21T23:00:00Z', 'preview', side(LIC, null, null), side(TOR, null, null)),
            cal(900004, '2026-11-02T23:00:00Z', 'final', side(ESC, 5, true), side(LIC, 1, false))
        ],
        race: {},
        headToHead: {},
        form: { [LIC]: [{ gamePk: 851491, day: '2026-10-16', phase: 'regular', opponentId: ESC, isHome: false, isWin: true, runs: 12, runsAllowed: 2 }] },
        live: false,
        updatedAt: ''
    } as unknown as SeasonCalendar;

    it('últimos y próximos 3 de un equipo, y la serie particular', () => {
        expect(lastGames(calendar, LIC, 5).map((item) => item.gamePk)).toEqual([851491]);
        expect(lastGames(undefined, LIC)).toEqual([]);
        expect(upcomingGames(calendar, LIC, MORNING, 3).map((item) => item.gamePk)).toEqual([851464, 900001, 900002]);
        expect(headToHead(calendar, LIC, ESC)).toEqual({ aWins: 1, bWins: 1, played: 2 });
        expect(headToHead(calendar, GIG, LIC)).toEqual({ aWins: 0, bWins: 0, played: 0 });
    });
});

describe('días y feed', () => {
    it('chips de días: juegos, en vivo y si juega el equipo filtrado', () => {
        const info = dayInfo(['2026-10-15', '2026-10-16', '2026-10-17'], byDay, LIC);
        expect(info.map((item) => [item.total, item.withTeam])).toEqual([
            [0, false],
            [3, true],
            [3, true]
        ]);
        expect(dayInfo(['2026-10-15'], byDay, null)[0].withTeam).toBe(true);
    });

    it('en PRO los chips empiezan en la víspera del primer juego («Jue 15 · Sin juegos»), si cae en el calendario', () => {
        const days = ['2026-10-16', '2026-10-17', '2026-10-18'];
        expect(proDays(days, byDay, '2026-10-14')).toEqual(['2026-10-15', ...days]);
        expect(proDays(days, byDay, '2026-10-16')).toEqual(days);
        expect(proDays(['2026-10-15', ...days], byDay, '2026-10-14')).toEqual(['2026-10-15', ...days]);
        expect(proDays([], {}, '2026-10-14')).toEqual([]);
    });

    it('reparte el día: el favorito primero entre los por empezar y el filtro de equipo', () => {
        const split = splitDay(today, null, EST);
        expect(split.previews.map((item) => item.gamePk)).toEqual([851536, 851464, 851558]);
        expect(splitDay(today, AGU, null).previews.map((item) => item.gamePk)).toEqual([851558]);
        const withPostponed = [...yesterday, { ...today[0], detailedState: 'Postponed' }];
        expect(splitDay(withPostponed, null, null).finals).toHaveLength(4);
    });

    it('la final destacada: la del favorito; si no, la más cerrada', () => {
        expect(featuredFinal(yesterday, null)?.gamePk).toBe(851509);
        expect(featuredFinal(yesterday, LIC)?.gamePk).toBe(851491);
        expect(featuredFinal([], null)).toBeNull();
    });

    it('chapas: la «serie» de 1 juego de la regular no sale; una final, la doble y «si es necesario» sí', () => {
        const regular = { series: { name: 'Regular Season', game: 1, total: 1, over: true, tied: false, leaderId: GIG, wins: 1, losses: 0, championship: false }, gamesInSeries: 1, doubleHeader: null, gameNumber: 1, ifNecessary: false };
        expect(seriesBadges(regular)).toEqual([]);
        const final = { ...regular, series: { ...regular.series, name: 'LIDOM Championship', game: 5, total: 7, wins: 4, losses: 1, leaderId: ESC }, gamesInSeries: 7, ifNecessary: true };
        expect(seriesBadges(final)).toEqual([{ kind: 'series', wins: 4, losses: 1, leaderId: ESC, tied: false, game: 5, total: 7, over: true }, { kind: 'ifNecessary' }]);
        expect(seriesBadges({ ...regular, doubleHeader: 'Y', gameNumber: 2 })).toEqual([{ kind: 'double', game: 2 }]);
    });

    it('la lista de juegos para la llave es estable y respeta el tope del servidor', () => {
        expect(gameList([3, 1, 3, 2])).toEqual([1, 2, 3]);
        expect(gameList(Array.from({ length: 20 }, (_, i) => i))).toHaveLength(12);
    });
});

describe('tarjeta en vivo al día con la fuente ligera', () => {
    const base = game(1007430, '2026-10-17T21:00:00Z', 'live', team(LIC, 'LIC', '#0069e0', 0), team(EST, 'EST', '#00be66', 4), {
        live: { inning: 5, ordinal: '5th', isTop: false, inningState: 'Bottom', balls: 0, strikes: 1, outs: 0, runners: { first: false, second: false, third: false }, batter: { id: 1, name: 'A' }, pitcher: { id: 2, name: 'B' } }
    });
    const slate = {
        gamePk: 1007430,
        state: 'live' as const,
        detailedState: 'In Progress',
        reason: null,
        date: base.date,
        away: { id: LIC, abbrev: 'LIC', score: 1 },
        home: { id: EST, abbrev: 'EST', score: 4 },
        noHitter: false,
        perfectGame: false,
        inning: 6,
        isTop: true,
        inningState: 'Top',
        balls: 2,
        strikes: 2,
        outs: 1,
        runners: { first: true, second: false, third: false },
        batter: { id: 3, name: 'C' },
        onDeck: { id: 4, name: 'D' },
        pitcher: { id: 2, name: 'B' }
    };

    it('toma marcador, entrada, conteo, bases y bateador de la fuente', () => {
        const merged = mergeLive(base, slate);
        expect(merged.away.score).toBe(1);
        expect(merged.live).toMatchObject({ inning: 6, isTop: true, balls: 2, strikes: 2, outs: 1, runners: { first: true }, batter: { id: 3 }, onDeck: { id: 4 } });
        expect(merged.flags).toEqual({ noHitter: false, perfectGame: false });
        // El original no cambia
        expect(base.away.score).toBe(0);
    });

    it('si la fuente no es del mismo juego o no está en vivo, manda el calendario', () => {
        expect(mergeLive(base, { ...slate, gamePk: 1 })).toBe(base);
        expect(mergeLive(base, { ...slate, state: 'preview' })).toBe(base);
        expect(mergeLive(base, undefined)).toBe(base);
    });

    it('si la fuente ya lo da por terminado, pone el marcador final (nunca uno menor) y lo demás espera al calendario', () => {
        const ended = mergeLive(base, { ...slate, state: 'final' });
        expect([ended.away.score, ended.home.score]).toEqual([1, 4]);
        expect(ended.live).toBe(base.live);
        expect(mergeLive(base, { ...slate, state: 'final', away: { ...slate.away, score: 0 }, home: { ...slate.home, score: 3 } })).toBe(base);
    });
});

// Lo que encontró la revisión: el calendario (cada 10 s, con caché) y la fuente ligera (cada 5 s) leen MLB en momentos
// distintos; si la última en llegar traía el marcador viejo, la tarjeta iba 6 → 5 → 6 y repetía el «+1».
describe('en vivo: se queda con la lectura más nueva por lo que dice, no por la hora en que llegó', () => {
    const halfLine = (r: number | null) => ({ r, h: null, e: null, lob: null });
    const innings = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ n, away: halfLine(n === 2 ? 2 : 0), home: halfLine(n === 7 ? 2 : n === 3 ? 3 : 0) }));
    const runners = { first: true, second: false, third: false };
    const live = { inning: 7, ordinal: '7th', isTop: false, inningState: 'Bottom', balls: 1, strikes: 1, outs: 1, runners, batter: null, pitcher: null };
    const schedule = (home: number) =>
        game(1007430, '2026-10-17T21:00:00Z', 'live', team(LIC, 'LIC', '#0069e0', 2), team(EST, 'EST', '#00be66', home), {
            live,
            innings: innings.map((inning) => (inning.n === 7 ? { ...inning, home: halfLine(home - 3) } : inning)),
            totals: { away: halfLine(2), home: halfLine(home) }
        });
    const light = (home: number) => ({
        gamePk: 1007430,
        state: 'live' as const,
        detailedState: 'In Progress',
        reason: null,
        date: '2026-10-17T21:00:00Z',
        away: { id: LIC, abbrev: 'LIC', score: 2 },
        home: { id: EST, abbrev: 'EST', score: home },
        noHitter: false,
        perfectGame: false,
        inning: 7,
        isTop: false,
        inningState: 'Bottom',
        balls: 1,
        strikes: 1,
        outs: 1,
        runners
    });

    it('el avance del juego ordena las lecturas: entrada, mitad, outs, carreras, corredores y conteo', () => {
        const at = (extra: Partial<Parameters<typeof liveProgress>[0]>) =>
            liveProgress({ inning: 6, isTop: true, inningState: 'Top', outs: 2, runs: 4, balls: 0, strikes: 0, runners: { first: false, second: false, third: false }, ...extra });
        expect(compareProgress(at({ inningState: 'Middle' }), at({}))).toBe(1);
        expect(compareProgress(at({ inningState: 'Bottom', isTop: false, outs: 0 }), at({ inningState: 'Middle' }))).toBe(1);
        expect(compareProgress(at({ inning: 7, outs: 0 }), at({ inningState: 'End' }))).toBe(1);
        expect(compareProgress(at({ runs: 5 }), at({ runners: { first: true, second: true, third: false } }))).toBe(1);
        expect(compareProgress(at({ runners: { first: true, second: false, third: false } }), at({ balls: 3, strikes: 2 }))).toBe(1);
        expect(compareProgress(at({ balls: 1 }), at({}))).toBe(1);
        expect(compareProgress(at({}), at({}))).toBe(0);
        // Sin estado de la mitad, sale de isTop
        expect(compareProgress(liveProgress({ inning: 3, isTop: false, runs: 0 }), liveProgress({ inning: 3, isTop: true, runs: 0 }))).toBe(1);
    });

    it('la carrera nueva gana venga de donde venga, y el dato viejo no la borra', () => {
        // Llega primero la fuente ligera con la carrera y después el calendario viejo (o al revés): siempre 6
        for (const liveIsLater of [true, false]) {
            expect(mergeLive(schedule(5), light(6), liveIsLater).home.score).toBe(6);
            expect(mergeLive(schedule(6), light(5), liveIsLater).home.score).toBe(6);
        }
        // La secuencia de la revisión: calendario en 5 y la fuente ya en 6, llegando alternadas
        const shown = [true, false, true, false].map((liveIsLater) => mergeLive(schedule(5), light(6), liveIsLater).home.score);
        expect(shown).toEqual([6, 6, 6, 6]);
    });

    it('si dicen lo mismo, manda la que llegó después', () => {
        const before = schedule(5);
        expect(mergeLive(before, light(5), false)).toBe(before);
        expect(mergeLive(before, { ...light(5), batter: { id: 9, name: 'X' } }, true).live?.batter).toEqual({ id: 9, name: 'X' });
    });

    it('la mini pizarra queda de acuerdo con el marcador: columna C y la entrada en que fue la carrera', () => {
        const before = schedule(5);
        const merged = mergeLive(before, light(6));
        expect(merged.totals?.home.r).toBe(6);
        expect(merged.innings?.find((inning) => inning.n === 7)?.home.r).toBe(3);
        const sum = (merged.innings ?? []).reduce((total, inning) => total + (inning.home.r ?? 0), 0);
        expect(sum).toBe(merged.home.score);
        // El original no cambia
        expect(before.innings?.find((inning) => inning.n === 7)?.home.r).toBe(2);
        expect(before.totals?.home.r).toBe(5);
    });

    it('una mitad nueva se agrega con sus carreras; si no se sabe en qué entrada fueron, solo cambia la C', () => {
        const ended = { ...schedule(5), live: { ...live, inningState: 'End' } };
        const top8 = patchLinescore(ended, 3, 5, { inning: 8, isTop: true, inningState: 'Top' });
        expect(top8.innings?.find((inning) => inning.n === 8)).toEqual({ n: 8, away: halfLine(1), home: halfLine(null) });
        expect(top8.totals?.away.r).toBe(3);
        // De la alta de la 6.ª a la alta de la 7.ª el visitante batea dos veces: con 2 carreras más no se adivina dónde
        const top6 = { ...schedule(5), live: { ...live, inning: 6, isTop: true, inningState: 'Top' } };
        const unsure = patchLinescore(top6, 4, 5, { inning: 7, isTop: true, inningState: 'Top' });
        expect(unsure.totals?.away.r).toBe(4);
        expect(unsure.innings?.map((inning) => inning.away.r)).toEqual(top6.innings?.map((inning) => inning.away.r));
    });

    it('si la fuente da el juego por terminado (un dejar en el terreno), la carrera va a la mitad que se jugaba', () => {
        const walkOff = mergeLive(schedule(5), { ...light(6), state: 'final' });
        expect(walkOff.home.score).toBe(6);
        expect(walkOff.innings?.find((inning) => inning.n === 7)?.home.r).toBe(3);
        expect(walkOff.totals?.home.r).toBe(6);
    });

    it('si las dos fuentes llegan con el dato viejo, la tarjeta se queda con lo ya mostrado (y acepta una corrección que dura)', () => {
        const six = mergeLive(schedule(5), light(6));
        let held = holdLive(undefined, six, 0);
        expect(held.game.home.score).toBe(6);
        // A los 10 s las dos vuelven con 5: se queda el 6
        held = holdLive(held, schedule(5), 10000);
        expect([held.game.home.score, held.behindSince]).toEqual([6, 10000]);
        // Llega el 6 otra vez: sigue el 6, sin marca de atraso
        held = holdLive(held, schedule(6), 15000);
        expect([held.game.home.score, held.behindSince]).toEqual([6, null]);
        // Una carrera anulada que sigue igual pasados 30 s es de verdad
        held = holdLive(held, schedule(5), 20000);
        expect(held.game.home.score).toBe(6);
        held = holdLive(held, schedule(5), 50000);
        expect([held.game.home.score, held.behindSince]).toEqual([5, null]);
        // El juego sigue (más outs) aunque tenga una carrera menos: se muestra de una vez
        const later = { ...schedule(5), live: { ...live, outs: 2 } };
        expect(holdLive({ game: six, behindSince: null }, later, 0).game).toBe(later);
        // Otro juego o uno que ya no está en vivo no se retiene
        const final = { ...schedule(5), state: 'final' as const };
        expect(holdLive({ game: six, behindSince: null }, final, 0).game).toBe(final);
    });
});

describe('ficha del juego terminado (gameInfo)', () => {
    it('primer lanzamiento, duración y demora como los manda MLB (851509: 73 min de demora, 176 de juego)', () => {
        expect(gameInfoParts({ firstPitch: '2026-10-17T00:13:00.000Z', durationMin: 176, delayMin: 73 })).toEqual({
            firstPitch: '2026-10-17T00:13:00.000Z',
            duration: { hours: 2, minutes: 56 },
            delay: { hours: 1, minutes: 13 }
        });
        expect(gameInfoParts({ firstPitch: '2026-10-16T23:34:00.000Z', durationMin: 213, delayMin: null })?.delay).toBeNull();
        expect(gameInfoParts({ firstPitch: null, durationMin: null, delayMin: 0 })).toBeNull();
        expect(gameInfoParts({ firstPitch: 'mañana', durationMin: 45, delayMin: null })).toEqual({ firstPitch: null, duration: { hours: 0, minutes: 45 }, delay: null });
        expect(gameInfoParts(null)).toBeNull();
        expect(hoursMinutes(60)).toEqual({ hours: 1, minutes: 0 });
    });
});

describe('probabilidad de ganar', () => {
    // 851491: los 12 primeros turnos (1.ª completa y la alta de la 2.ª a medias)
    const wp: PortadaWinProb = {
        home: [52.2, 42.4, 43.8, 44.8, 42.4, 46.7, 43.5, 52.2, 50, 52.3, 48, 45.8],
        inning: [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2],
        top: [1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1],
        last: { home: 45.8, away: 54.2, li: 1.2 },
        maxLi: 1.6
    };

    it('en vivo: x por entrada (la alta en la primera mitad, la baja en la segunda) y arriba el visitante', () => {
        const points = inningPoints(wp);
        expect(points).toHaveLength(12);
        expect(points[0]).toEqual({ x: 0.125, top: 100 - 52.2 });
        expect(points[3].x).toBe(0.5);
        expect(points[8].x).toBe(1);
        expect(points[11].x).toBe(1.5);
        expect(inningsShown(wp)).toBe(9);
        expect(inningsShown({ ...wp, inning: [...wp.inning, 11] })).toBe(11);
        expect(inningPoints(null)).toEqual([]);
    });

    it('terminado: un punto por turno y dónde empieza cada entrada', () => {
        expect(playPoints(wp)[1]).toEqual({ x: 1, top: 100 - 42.4 });
        expect(inningSpans(wp)).toEqual([
            { inning: 1, from: 0, to: 8 },
            { inning: 2, from: 9, to: 11 }
        ]);
    });
});

describe('jugada del juego en palabras', () => {
    it('empata, pone al frente, amplía, acerca o no cambia el marcador', () => {
        // Emil Morales, doble que empata 1-1 en la baja de la 5.ª (+14.6 para GIG, el local)
        expect(keyPlayEffect({ top: false, before: { away: 1, home: 0 }, after: { away: 1, home: 1 }, wpa: 14.6 })).toEqual({ effect: 'ties', batting: 'home', score: '1-1', helped: 'home' });
        // Mejía: sencillo que pone al frente al Licey (visitante) 2-1
        expect(keyPlayEffect({ top: true, before: { away: 1, home: 1 }, after: { away: 2, home: 1 }, wpa: -12.4 })).toMatchObject({ effect: 'leads', score: '2-1', helped: 'away' });
        expect(keyPlayEffect({ top: true, before: { away: 2, home: 0 }, after: { away: 5, home: 0 }, wpa: -17.6 })).toMatchObject({ effect: 'extends', score: '5-0' });
        expect(keyPlayEffect({ top: false, before: { away: 5, home: 0 }, after: { away: 5, home: 3 }, wpa: 9 })).toMatchObject({ effect: 'cuts', score: '5-3' });
        expect(keyPlayEffect({ top: false, before: { away: 1, home: 1 }, after: { away: 1, home: 1 }, wpa: -8 })).toMatchObject({ effect: 'none', helped: 'away' });
    });

    it('quiénes anotaron, unidos como se dice', () => {
        expect(joinNames(['Harold Ramírez', 'Raimel Tapia'], 'es')).toBe('Harold Ramírez y Raimel Tapia');
        expect(joinNames(['A', 'B', 'C'], 'en')).toBe('A, B and C');
        expect(joinNames(['Kevin Alcántara'], 'es')).toBe('Kevin Alcántara');
    });
});

describe('figuras de la jornada', () => {
    it('línea del bateador y del lanzador en partes', () => {
        expect(lineParts({ hitting: { ab: 4, h: 3, d: 1, t: 0, hr: 0, rbi: 3, bb: 1, so: 1, sb: 0, r: 2 }, pitching: null })).toEqual([
            { key: 'hits', count: 3, value: '3-4' },
            { key: 'd', count: 1 },
            { key: 'rbi', count: 3 },
            { key: 'bb', count: 1 }
        ]);
        expect(lineParts({ hitting: null, pitching: { ip: '5.0', outs: 15, h: 3, r: 1, er: 1, bb: 0, k: 9, hr: 0, np: 74 } }).map((part) => part.key)).toEqual(['ip', 'h', 'er', 'k']);
        expect(lineParts({ hitting: null, pitching: null })).toEqual([]);
    });

    it('todas las de los juegos terminados, de mayor a menor Game Score, sin las que MLB no puntúa', () => {
        const games: (PortadaGame | null)[] = [
            { gamePk: 1, state: 'final', weather: null, top: [{ id: 1, name: 'Medina', teamId: LIC, type: 'starter', gameScore: 70, hitting: null, pitching: null, decision: 'W' }] },
            { gamePk: 2, state: 'final', weather: null, top: [{ id: 2, name: 'Luciano', teamId: EST, type: 'hitter', gameScore: 67, hitting: null, pitching: null, decision: null }, { id: 3, name: 'X', teamId: EST, type: 'hitter', gameScore: null, hitting: null, pitching: null, decision: null }] },
            null
        ];
        expect(bestOfDay(games).map((item) => [item.performer.name, item.gamePk])).toEqual([
            ['Medina', 1],
            ['Luciano', 2]
        ]);
    });
});

describe('hoja de ligas', () => {
    it('en vivo, juegos de hoy, el primero que falta y el momento de la temporada', () => {
        const slate: LiveSlate = {
            league: 'lidom',
            day: '2026-10-17',
            updatedAt: '',
            games: [
                { gamePk: 1, state: 'live', detailedState: 'In Progress', reason: null, date: '2026-10-17T21:00:00Z', away: { id: GIG, abbrev: 'GIG', score: 1 }, home: { id: LIC, abbrev: 'LIC', score: 0 }, noHitter: false, perfectGame: false },
                { gamePk: 2, state: 'preview', detailedState: 'Scheduled', reason: null, date: '2026-10-17T23:30:00Z', away: { id: ESC, abbrev: 'ESC', score: null }, home: { id: EST, abbrev: 'EST', score: null }, noHitter: false, perfectGame: false },
                { gamePk: 3, state: 'final', detailedState: 'Postponed', reason: 'Rain', date: '2026-10-17T22:00:00Z', away: { id: TOR, abbrev: 'TOR', score: null }, home: { id: AGU, abbrev: 'AGU', score: null }, noHitter: false, perfectGame: false }
            ]
        };
        expect(leagueStatus(season('regular'), slate, Date.parse('2026-10-17T21:30:00Z'))).toEqual({ live: 1, today: 2, firstAt: '2026-10-17T23:30:00Z', stage: 'regular', date: '2026-12-16', daysToStart: null });
        expect(leagueStatus(season('preseason', { league: 'sdc', daysToStart: 107, dates: { ...season('regular').dates!, seasonStart: '2027-02-01' } }), undefined, MORNING)).toMatchObject({ live: 0, today: 0, stage: 'preseason', date: '2027-02-01', daysToStart: 107 });
        expect(leagueStatus(season('offseason', { dates: { ...season('regular').dates!, seasonEnd: '2026-03-17' } }), undefined, MORNING)).toMatchObject({ stage: 'offseason', date: '2026-03-17' });
    });
});

describe('color de equipo como texto', () => {
    // teamText mezcla el color con la tinta del tema (color-mix al 50 %): legible en claro y en oscuro
    const LIGHT = { ink: '#14151a', surface: '#ffffff' };
    const DARK = { ink: '#f1f2f6', surface: '#16181f' };
    const COLORS = { AGU: '#FDB927', TOR: '#FA4616', EST: '#00be66', GIG: '#aa1141', ESC: '#E31837', LIC: '#0069e0' };

    it.each(Object.entries(COLORS))('%s de fondo con su texto pasa 4.5:1 y apenas cambia el color', (_, color) => {
        const { bg, ink } = teamFill(color);
        expect(contrastRatio(bg, ink)).toBeGreaterThanOrEqual(4.5);
        if (contrastRatio(color, ink) >= 4.5) expect(bg).toBe(color);
    });

    it.each(Object.entries(COLORS))('%s pasa 4.5:1 en los dos temas', (_, color) => {
        for (const theme of [LIGHT, DARK]) {
            const text = mix(color, theme.ink, 1 - TEAM_TEXT_MIX);
            expect(contrastRatio(text, theme.surface)).toBeGreaterThanOrEqual(4.5);
        }
    });
});

describe('respaldo con el calendario del Lite (datos parciales)', () => {
    // Equipos y juegos ficticios
    const AAA = 90001;
    const BBB = 90002;
    const CCC = 90003;
    const ZONE = 'America/Santo_Domingo';
    const NOW = Date.parse('2030-01-10T15:00:00Z');
    const week = [
        game(990001, '2030-01-08T23:00:00Z', 'final', team(AAA, 'AAA', '#123456', 3, true), team(BBB, 'BBB', '#654321', 1)),
        game(990002, '2030-01-09T23:00:00Z', 'final', team(CCC, 'CCC', '#abcdef', 7, true), team(AAA, 'AAA', '#123456', 2)),
        game(990003, '2030-01-07T23:00:00Z', 'final', team(AAA, 'AAA', '#123456', 4), team(CCC, 'CCC', '#abcdef', 4), { detailedState: 'Postponed' }),
        game(990004, '2030-01-11T23:00:00Z', 'preview', team(BBB, 'BBB', '#654321'), team(AAA, 'AAA', '#123456'), { reason: 'Rain', doubleHeader: 'S', gameNumber: 2, dayNight: 'night' }),
        game(990005, '2030-01-10T23:00:00Z', 'preview', team(AAA, 'AAA', '#123456'), team(CCC, 'CCC', '#abcdef'), { startTimeTBD: true }),
        game(990006, '2030-01-12T23:00:00Z', 'preview', team(CCC, 'CCC', '#abcdef'), team(AAA, 'AAA', '#123456'), { detailedState: 'Cancelled' }),
        game(990007, '2030-01-13T23:00:00Z', 'preview', team(AAA, 'AAA', '#123456'), team(BBB, 'BBB', '#654321')),
        game(990008, '2030-01-14T23:00:00Z', 'preview', team(BBB, 'BBB', '#654321'), team(AAA, 'AAA', '#123456'))
    ];

    it('día de la liga de una hora ISO', () => {
        // 11:00 p. m. UTC del 8 son las 7:00 p. m. del 8 en RD; las 2:00 a. m. UTC del 9 todavía son el 8
        expect(dayIn('2030-01-08T23:00:00Z', ZONE)).toBe('2030-01-08');
        expect(dayIn('2030-01-09T02:00:00Z', ZONE)).toBe('2030-01-08');
    });

    it('forma de la semana: terminados del más reciente al más viejo, sin pospuestos', () => {
        expect(formFromSchedule(week, AAA, ZONE)).toEqual([
            { gamePk: 990002, day: '2030-01-09', phase: null, opponentId: CCC, isHome: true, isWin: false, runs: 2, runsAllowed: 7 },
            { gamePk: 990001, day: '2030-01-08', phase: null, opponentId: BBB, isHome: false, isWin: true, runs: 3, runsAllowed: 1 }
        ]);
        expect(formFromSchedule(week, 99999, ZONE)).toEqual([]);
    });

    it('próximos de la semana: por hora, sin cancelados, con la forma del calendario PRO', () => {
        const next = upcomingFromSchedule(week, AAA, NOW, ZONE);
        expect(next.map((item) => item.gamePk)).toEqual([990005, 990004, 990007]);
        expect(next[0]).toMatchObject({ day: '2030-01-10', state: 'preview', startTimeTBD: true, phase: null, away: { id: AAA, score: null, isWinner: null } });
        expect(next[1]).toMatchObject({ reason: 'Rain', doubleHeader: 'S', gameNumber: 2, dayNight: 'night', seriesGameNumber: null, ifNecessary: false });
        expect(upcomingFromSchedule(week, AAA, NOW, ZONE, 1).map((item) => item.gamePk)).toEqual([990005]);
    });

    it('un juego del Lite como fila del calendario: ganador solo en terminados y estado de los que no se juegan', () => {
        expect(toCalendarGame(week[0], ZONE)).toMatchObject({ state: 'final', away: { id: AAA, score: 3, isWinner: true }, home: { id: BBB, score: 1, isWinner: false } });
        expect(toCalendarGame(week[2], ZONE).state).toBe('postponed');
        expect(toCalendarGame(week[5], ZONE).state).toBe('cancelled');
        expect(toCalendarGame(week[6], ZONE)).toMatchObject({ reason: null, doubleHeader: null, gameNumber: null, gamesInSeries: null, dayNight: null, home: { isWinner: null } });
    });

    it('errores que no se arreglan releyendo', () => {
        expect(isPermanent(new ApiError('HTTP 404', 'not_found', 404))).toBe(true);
        expect(isPermanent(new ApiError('HTTP 400', 'bad_request', 400))).toBe(true);
        expect(isPermanent(new ApiError('HTTP 503', 'accounts_disabled', 503))).toBe(true);
        expect(isPermanent(new ApiError('HTTP 503', 'unavailable', 503))).toBe(false);
        expect(isPermanent(new ApiError('timeout', 'timeout'))).toBe(false);
        expect(isPermanent(new Error('x'))).toBe(false);
        expect(isPermanent(null)).toBe(false);
    });
});

// Datos de «Más» en el modo PRO: el glosario con sus líderes (server/routes/pro/mas.js), la versión publicada y
// ayudas puras para la tarjeta de mi equipo, los avisos y los movimientos (probadas en mas.test.ts).
// Lo que MLB no manda no se inventa: llega null y el bloque no sale o sale el texto honesto.
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../api';
import type { LeagueId, ScheduleGame } from '../../types';
import type { CalendarGame, FormGame, ProStandingRow, SeasonCalendar, Transaction, WinLoss } from '../../types/pro-liga';
import type { StatsTeam } from '../stats';

const MINUTE = 60 * 1000;

// ---------------------------------------------------------------- glosario (GET /api/v2/pro/glossary)

export type MetricFormat = 'avg' | 'pct' | 'dec2' | 'dec1';
export type GlossaryMetricId = 'ops' | 'iso' | 'babip' | 'kPct' | 'bbPct' | 'era' | 'fip' | 'whip' | 'k9' | 'kBb';

export interface GlossaryMetric {
    id: GlossaryMetricId;
    group: 'hitting' | 'pitching';
    format: MetricFormat;
    lowerIsBetter: boolean;
    /** Valor del líder y promedio de la liga (null si no hay quien califique) */
    value: number | null;
    league: number | null;
    /** Tope de la escala de la barra */
    max: number | null;
    qualified: number;
    leader: { id: number; name: string; teamId: number | null; abbrev: string | null; color: string | null; logo: string | null } | null;
}

export interface Glossary {
    league: LeagueId;
    /** Temporada de los líderes: la en curso o, al empezar, la anterior completa */
    season: number;
    currentSeason: number;
    isPreviousSeason: boolean;
    teamGames: number;
    /** Juegos por equipo de la temporada en curso (para decir por qué se usa la anterior) */
    currentTeamGames: number;
    /** Constante FIP de la liga en esa temporada */
    fip: number | null;
    /** Calificados: apariciones y outs mínimos */
    minPa: number;
    minOuts: number;
    metrics: GlossaryMetric[];
}

const retry = (failureCount: number, error: Error) => !(error instanceof ApiError && [400, 404, 503].includes(error.status)) && failureCount < 2;

const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> => {
    let response: Response;
    try {
        response = await fetch(path, { signal, headers: { Accept: 'application/json' } });
    } catch (error) {
        if ((error as Error).name === 'AbortError') throw error;
        throw new ApiError((error as Error).message, typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'network');
    }
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new ApiError(`HTTP ${response.status}`, typeof body.error === 'string' ? body.error : 'internal_error', response.status);
    }
    return (await response.json()) as T;
};

export const masKeys = {
    glossary: (league: LeagueId) => ['pro', 'mas', 'glossary', league] as const,
    build: ['pro', 'mas', 'build'] as const
};

/** Glosario PRO de la liga (30 min) */
export const useProGlossary = (league: LeagueId, enabled = true) =>
    useQuery({
        queryKey: masKeys.glossary(league),
        queryFn: ({ signal }) => getJson<Glossary>(`/api/v2/pro/glossary?league=${league}`, signal),
        enabled,
        staleTime: 30 * MINUTE,
        retry
    });

/** Cifra de una métrica: .348 / 1.039, 4.8 %, 1.01, 12.5 */
export const formatMetric = (value: number | null | undefined, format: MetricFormat, lang = 'es') => {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    if (format === 'avg') return value.toFixed(3).replace(/^(-?)0(?=\.)/, '$1');
    if (format === 'pct') return lang.startsWith('en') ? `${value.toFixed(1)}%` : `${value.toFixed(1)} %`;
    return value.toFixed(format === 'dec1' ? 1 : 2);
};

/** Largo de la barra (0-1): siempre la más larga es la mejor; en «menos es mejor» la escala va al revés */
export const metricBar = (value: number | null, max: number | null, lowerIsBetter: boolean) => {
    if (value === null || !max) return 0;
    const share = Math.max(0, Math.min(1, value / max));
    return lowerIsBetter ? 1 - share : share;
};

/** Sin tildes ni mayúsculas, para el buscador del glosario */
export const plain = (text: string) =>
    text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();

// ---------------------------------------------------------------- versión publicada (/version.json)

export interface BuildInfo {
    version: string | null;
    /** Hora en que se publicó esa versión (ms) */
    timestamp: number | null;
}

/** La versión publicada en el servidor y cuándo se publicó (se pregunta al abrir Más y con «Buscar actualización») */
export const useBuildInfo = (enabled = true) =>
    useQuery({
        queryKey: masKeys.build,
        queryFn: ({ signal }) => getJson<{ version?: string; timestamp?: number }>(`/version.json?app=2&t=${Date.now()}`, signal).then((data) => ({ version: data.version ?? null, timestamp: data.timestamp ?? null }) as BuildInfo),
        enabled,
        staleTime: 10 * MINUTE,
        retry: false
    });

// ---------------------------------------------------------------- mi equipo

export interface TeamCard {
    team: ProStandingRow['team'];
    rank: number;
    wins: number;
    losses: number;
    pct: string;
    gamesBack: string;
    runsScored: number | null;
    runsAllowed: number | null;
    runDiff: number | null;
    /** Racha: ganando (true) o perdiendo y cuántos */
    streak: { won: boolean; n: number } | null;
    home: WinLoss | null;
    away: WinLoss | null;
    expected: WinLoss | null;
    /** Últimos 10 terminados, del más reciente al más viejo */
    form: FormGame[];
    next: CalendarGame | null;
}

/** «W3» → ganando 3; «L1» → perdiendo 1; null si MLB no la manda */
export const parseStreak = (streak: string | null | undefined) => {
    const match = /^([WL])(\d+)$/.exec(streak ?? '');
    return match ? { won: match[1] === 'W', n: Number(match[2]) } : null;
};

/** Todo lo de la tarjeta de mi equipo: posiciones PRO + calendario (forma y próximo juego) */
export const teamCardOf = (rows: ProStandingRow[], calendar: SeasonCalendar | undefined, teamId: number, now = Date.now()): TeamCard | null => {
    const row = rows.find((item) => item.team.id === teamId);
    if (!row) return null;
    const next =
        calendar?.games
            .filter((game) => (game.state === 'preview' || game.state === 'live') && (game.away.id === teamId || game.home.id === teamId) && Date.parse(game.date) > now - 4 * 60 * MINUTE)
            .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
    return {
        team: row.team,
        rank: row.rank,
        wins: row.wins,
        losses: row.losses,
        pct: row.pct,
        gamesBack: row.gamesBack,
        runsScored: row.runsScored ?? null,
        runsAllowed: row.runsAllowed ?? null,
        runDiff: row.pro?.runDiff ?? (row.runsScored !== null && row.runsScored !== undefined && row.runsAllowed !== null && row.runsAllowed !== undefined ? row.runsScored - row.runsAllowed : null),
        streak: parseStreak(row.streak),
        home: row.pro?.splits?.home ?? row.home ?? null,
        away: row.pro?.splits?.away ?? row.away ?? null,
        expected: row.pro?.expected ?? null,
        form: calendar?.form?.[String(teamId)] ?? [],
        next
    };
};

// ---------------------------------------------------------------- avisos

export interface AlertGames {
    /** Juegos por empezar con aviso, por hora */
    on: ScheduleGame[];
    /** Por empezar sin aviso, de hoy y los dos días siguientes (hasta `limit`) */
    off: ScheduleGame[];
}

const DAY = 24 * 60 * MINUTE;

export const alertGamesOf = (games: ScheduleGame[], subscribed: number[], now = Date.now(), limit = 6): AlertGames => {
    const upcoming = games.filter((game) => game.state === 'preview' && Date.parse(game.date) > now).sort((a, b) => a.date.localeCompare(b.date));
    return {
        on: upcoming.filter((game) => subscribed.includes(game.gamePk)),
        off: upcoming.filter((game) => !subscribed.includes(game.gamePk) && Date.parse(game.date) - now < 3 * DAY).slice(0, limit)
    };
};

// ---------------------------------------------------------------- movimientos

/** El equipo de la liga del movimiento (al que llega o, si se va, del que sale) */
export const moveTeam = (move: Transaction): StatsTeam | null => move.toTeam ?? move.fromTeam ?? null;

const POSITIONS = ['LHP', 'RHP', 'P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'OF', 'IF', 'DH', 'UT'];

/** Posición que MLB pone en la narración («LHP Hector Yan assigned to…», «…activated CF Ismael Alcantara.») */
export const movePosition = (move: Pick<Transaction, 'description' | 'person'>) => {
    const text = move.description ?? '';
    const name = move.person?.name;
    const before = name ? text.slice(0, Math.max(0, text.indexOf(name))).trim().split(/\s+/).pop() : text.trim().split(/\s+/)[0];
    return before && POSITIONS.includes(before) ? before : null;
};

/** Clave del tipo de movimiento para los textos (asignado, activado, firmado…); null = usar el de MLB tal cual */
export const moveKind = (move: Pick<Transaction, 'type' | 'description'>) => {
    switch (move.type) {
        case 'ASG':
            return 'assigned';
        case 'SC':
            return /activated/i.test(move.description ?? '') ? 'activated' : 'status';
        case 'SGN':
        case 'SFA':
            return 'signed';
        case 'REL':
            return 'released';
        case 'TR':
            return 'trade';
        case 'DES':
            return 'designated';
        case 'OPT':
            return 'optioned';
        case 'CU':
            return 'recalled';
        default:
            return null;
    }
};

/** Movimientos de un equipo (o todos con null) */
export const movesOf = (moves: Transaction[], teamId: number | null) => (teamId === null ? moves : moves.filter((move) => moveTeam(move)?.id === teamId));

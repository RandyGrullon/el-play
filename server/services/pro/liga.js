// Datos de liga del modo PRO: fases, líderes por fase, calendario de toda la temporada (carrera por la clasificación,
// cara a cara y forma), estadísticas de equipo con los promedios y la constante FIP de la liga, movimientos y fechas.
// Todo sale de statsapi.mlb.com (verificado con LIDOM 2025 y 2026); lo que MLB no da no se inventa.
const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
const { getSeasonInfo, getSeasonDates } = require('../season');
const { cachedStandings, loadLeaders } = require('../mlbService');
const { hittingPro, pitchingPro } = require('../players');
const { teamAbbrev, teamColor, teamLogo, findTeam } = require('../../utils/teams');

const leagueOf = (leagueKey) => LEAGUES[leagueKey] || LEAGUES.lidom;
const round = (value, digits) => (Number.isFinite(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null);

// ---------------------------------------------------------------- fases

// gameType de MLB de cada fase. En la Serie del Caribe todo el torneo (grupos, semifinal y final) es «R».
const PHASES = {
    lidom: [
        { id: 'regular', gameType: 'R' },
        { id: 'roundRobin', gameType: 'L' },
        { id: 'final', gameType: 'W' }
    ],
    wbc: [
        { id: 'pool', gameType: 'F' },
        { id: 'quarterfinal', gameType: 'D' },
        { id: 'semifinal', gameType: 'L' },
        { id: 'final', gameType: 'W' }
    ],
    sdc: [{ id: 'tournament', gameType: 'R' }]
};

const phasesOf = (leagueKey) => PHASES[leagueOf(leagueKey).id];
const phaseOf = (leagueKey, id) => phasesOf(leagueKey).find((phase) => phase.id === id) || null;
const phaseOfType = (leagueKey, gameType) => phasesOf(leagueKey).find((phase) => phase.gameType === gameType) || null;
const isPhase = (leagueKey, id) => !!phaseOf(leagueKey, id);

/** Temporada que muestran las posiciones (la vigente, o la anterior si la nueva no ha empezado) y su fase activa */
const currentView = async (leagueKey) => {
    const league = leagueOf(leagueKey);
    const standings = await cachedStandings(league.id).catch(() => null);
    if (standings?.season) {
        const active = league.id === 'lidom' ? standings.activePhase : phasesOf(league.id)[0].id;
        return { season: standings.season, isPreviousSeason: !!standings.isPreviousSeason, activePhase: active || phasesOf(league.id)[0].id };
    }
    const { season } = await getSeasonInfo(league.id);
    return { season, isPreviousSeason: false, activePhase: phasesOf(league.id)[0].id };
};

// ---------------------------------------------------------------- fechas de la temporada

const isoDay = (date, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);

/**
 * Dónde va la temporada hoy: pretemporada (con días para empezar), regular (día N), postemporada o receso.
 * Solo con las fechas de MLB; si no las da, la fase queda null.
 */
const seasonStatus = (dates, today) => {
    if (!dates) return { stage: null, day: null, daysToStart: null };
    const { regularStart, regularEnd, postStart, postEnd, seasonStart, seasonEnd } = dates;
    const start = seasonStart || regularStart;
    const end = seasonEnd || postEnd || regularEnd;
    if (start && today < start) return { stage: 'preseason', day: null, daysToStart: daysBetween(today, start) };
    if (regularStart && regularEnd && today >= regularStart && today <= regularEnd) return { stage: 'regular', day: daysBetween(regularStart, today) + 1, daysToStart: null };
    if (postStart && postEnd && today >= postStart && today <= postEnd) return { stage: 'postseason', day: daysBetween(postStart, today) + 1, daysToStart: null };
    if (end && today > end) return { stage: 'offseason', day: null, daysToStart: null };
    // Entre la regular y la postemporada (juegos de reposición o descanso)
    return { stage: 'break', day: null, daysToStart: null };
};

// Un 404 de MLB (o del simulador, que no tiene estas rutas) es «sin datos», no un error
const emptyOn404 = (error) => {
    if (error?.response?.status === 404) return [];
    throw error;
};

/** Fechas de la temporada vigente de una liga para la barra de avance y la hoja de ligas */
const seasonOverview = async (leagueKey, now = new Date()) => {
    const league = leagueOf(leagueKey);
    const info = await getSeasonInfo(league.id);
    const today = isoDay(now, league.timeZone);
    return {
        league: league.id,
        season: info.season,
        seasonState: info.seasonState || null,
        today,
        timeZone: league.timeZone,
        regularSeasonGames: info.regularSeasonGames || null,
        dates: info.dates || null,
        qualifier: info.qualifier || null,
        ...seasonStatus(info.dates, today)
    };
};

// ---------------------------------------------------------------- calendario de toda la temporada

const teamCard = (teamId, leagueKey, apiTeam = {}) => ({
    id: teamId,
    abbrev: teamAbbrev(teamId, leagueKey, apiTeam.abbreviation, apiTeam.name || ''),
    name: findTeam(teamId, leagueKey)?.name || apiTeam.name || '',
    color: teamColor(teamId, leagueKey),
    logo: teamLogo(teamId)
});

/** Estado del juego en el calendario: pospuestos y cancelados aparte (MLB los manda como «Final», 33 en 2025) */
const calendarState = (status = {}) => {
    if (status.detailedState === 'Postponed') return 'postponed';
    if (status.detailedState === 'Cancelled') return 'cancelled';
    if (status.abstractGameState === 'Live') return 'live';
    if (status.abstractGameState === 'Final') return 'final';
    return 'preview';
};

/**
 * Un juego aparece varias veces cuando se pospone (en la fecha original y en la de reposición) o se suspende
 * (al suspenderse y al reanudarse). Queda una sola fila por gamePk: la jugada (o por jugar), nunca la pospuesta.
 */
const dedupeGames = (games) => {
    const byPk = new Map();
    const rank = (game) => {
        const state = calendarState(game.status);
        return state === 'final' ? 3 : state === 'live' ? 3 : state === 'preview' ? 2 : 1;
    };
    for (const game of games) {
        const previous = byPk.get(game.gamePk);
        if (!previous || rank(game) > rank(previous) || (rank(game) === rank(previous) && String(game.gameDate) > String(previous.gameDate))) byPk.set(game.gamePk, game);
    }
    return [...byPk.values()];
};

const toCalendarGame = (game, leagueKey) => {
    const state = calendarState(game.status);
    const side = (key) => {
        const source = game.teams?.[key] || {};
        return {
            id: source.team?.id ?? null,
            score: state === 'final' || state === 'live' ? source.score ?? 0 : null,
            isWinner: state === 'final' && typeof source.isWinner === 'boolean' ? source.isWinner : null
        };
    };
    return {
        gamePk: game.gamePk,
        date: game.gameDate,
        day: game.officialDate || String(game.gameDate || '').slice(0, 10),
        gameType: game.gameType || null,
        phase: phaseOfType(leagueKey, game.gameType)?.id || null,
        state,
        detailedState: game.status?.detailedState || '',
        reason: game.status?.reason || null,
        startTimeTBD: !!game.status?.startTimeTBD,
        away: side('away'),
        home: side('home'),
        venue: game.venue?.name || '',
        description: game.description || game.seriesDescription || null,
        doubleHeader: game.doubleHeader && game.doubleHeader !== 'N' ? game.doubleHeader : null,
        gameNumber: game.gameNumber ?? null,
        seriesGameNumber: game.seriesGameNumber ?? null,
        gamesInSeries: game.gamesInSeries ?? null,
        ifNecessary: game.ifNecessary === 'Y',
        dayNight: game.dayNight || null
    };
};

const counted = (game) => game.state === 'final' && typeof game.away.isWinner === 'boolean' && typeof game.home.isWinner === 'boolean';

/**
 * Carrera por la clasificación de una fase: récord de cada equipo al cierre de cada fecha con juegos terminados
 * (juegos sobre .500 = w − l). Las listas van alineadas con `dates`.
 */
const raceOf = (games) => {
    const played = games.filter(counted).sort((a, b) => a.day.localeCompare(b.day) || String(a.date).localeCompare(String(b.date)));
    const dates = [...new Set(played.map((game) => game.day))];
    const teams = new Set(games.flatMap((game) => [game.away.id, game.home.id]).filter(Boolean));
    const record = new Map([...teams].map((id) => [id, { w: 0, l: 0 }]));
    const lines = Object.fromEntries([...teams].map((id) => [id, { w: [], l: [] }]));
    let index = 0;
    for (const day of dates) {
        for (; index < played.length && played[index].day === day; index++) {
            const game = played[index];
            for (const side of [game.away, game.home]) {
                const current = record.get(side.id);
                if (side.isWinner) current.w += 1;
                else current.l += 1;
            }
        }
        for (const id of teams) {
            lines[id].w.push(record.get(id).w);
            lines[id].l.push(record.get(id).l);
        }
    }
    return { dates, teams: lines };
};

/** Cara a cara de una fase: récord y carreras de cada equipo contra cada rival ({ [equipo]: { [rival]: … } }) */
const headToHeadOf = (games) => {
    const matrix = {};
    const cell = (a, b) => ((matrix[a] ||= {})[b] ||= { wins: 0, losses: 0, runsFor: 0, runsAgainst: 0 });
    for (const game of games.filter(counted)) {
        for (const [side, other] of [[game.away, game.home], [game.home, game.away]]) {
            const entry = cell(side.id, other.id);
            if (side.isWinner) entry.wins += 1;
            else entry.losses += 1;
            entry.runsFor += side.score ?? 0;
            entry.runsAgainst += other.score ?? 0;
        }
    }
    return matrix;
};

const FORM_GAMES = 10;

/** Forma reciente: los últimos 10 juegos terminados de cada equipo (de cualquier fase), del más reciente al más viejo */
const formOf = (games) => {
    const form = {};
    const played = games.filter(counted).sort((a, b) => b.day.localeCompare(a.day) || String(b.date).localeCompare(String(a.date)));
    for (const game of played) {
        for (const [side, other, isHome] of [[game.away, game.home, false], [game.home, game.away, true]]) {
            const list = (form[side.id] ||= []);
            if (list.length >= FORM_GAMES) continue;
            list.push({ gamePk: game.gamePk, day: game.day, phase: game.phase, opponentId: other.id, isHome, isWin: !!side.isWinner, runs: side.score ?? 0, runsAllowed: other.score ?? 0 });
        }
    }
    return form;
};

// Fases donde una carrera por fechas tiene sentido (las de series cortas no)
const RACE_PHASES = new Set(['regular', 'roundRobin', 'pool', 'tournament']);

const loadCalendar = async (leagueKey, season) => {
    const league = leagueOf(leagueKey);
    const gameTypes = phasesOf(league.id).map((phase) => phase.gameType).join(',');
    const params = { sportId: league.sportId, leagueId: league.leagueId, season, gameTypes };
    // El simulador (dev:mock) solo arma calendarios por rango de fechas
    if (process.env.MLB_MOCK === '1') {
        const { dates } = await getSeasonDates(league.id, season);
        Object.assign(params, { startDate: dates?.seasonStart || `${season}-10-15`, endDate: dates?.seasonEnd || `${season + 1}-01-31` });
    }
    const data = await http.mlbGet(`${MLB_API_BASE}/schedule`, params);
    const raw = dedupeGames((data?.dates || []).flatMap((date) => date.games || []));
    const teams = {};
    for (const game of raw) {
        for (const key of ['away', 'home']) {
            const team = game.teams?.[key]?.team;
            if (team?.id && !teams[team.id]) teams[team.id] = teamCard(team.id, league.id, team);
        }
    }
    const games = raw.map((game) => toCalendarGame(game, league.id)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.gamePk - b.gamePk);
    const race = {};
    const headToHead = {};
    for (const phase of phasesOf(league.id)) {
        const inPhase = games.filter((game) => game.phase === phase.id);
        if (!inPhase.length) continue;
        headToHead[phase.id] = headToHeadOf(inPhase);
        if (RACE_PHASES.has(phase.id)) race[phase.id] = raceOf(inPhase);
    }
    return {
        league: league.id,
        season,
        timeZone: league.timeZone,
        teams,
        games,
        race,
        headToHead,
        form: formOf(games),
        live: games.some((game) => game.state === 'live'),
        updatedAt: new Date().toISOString()
    };
};

/**
 * Calendario completo de una temporada (por defecto la que muestran las posiciones). Caché: 1 min con juegos en vivo,
 * 5 min en la temporada vigente y 6 h en una pasada.
 */
const seasonCalendar = async (leagueKey, requested) => {
    const league = leagueOf(leagueKey);
    const view = await currentView(league.id);
    const { season: current } = await getSeasonInfo(league.id);
    const season = requested && requested <= current && requested >= current - 20 ? requested : view.season;
    const data = await cached(
        `pro_calendar_${league.id}_${season}`,
        (value) => (value.live ? 60 : season === current ? 300 : 6 * 3600),
        () => loadCalendar(league.id, season),
        { staleSec: 3600 }
    );
    return { ...data, isPreviousSeason: season < current };
};

/** Fases con juegos ya terminados en la temporada (para atenuar las píldoras vacías) */
const playedPhases = (calendar) => new Set(calendar.games.filter(counted).map((game) => game.phase).filter(Boolean));

// ---------------------------------------------------------------- líderes por fase

/**
 * Líderes del modo PRO: top 10 de la fase pedida (o la activa), sin ceros en las de conteo y con empates marcados.
 * /stats/leaders de MLB ignora gameType, por eso se usa /stats con gameType y sortStat.
 */
const proLeaders = async (leagueKey, requestedPhase) => {
    const league = leagueOf(leagueKey);
    const view = await currentView(league.id);
    const phase = phaseOf(league.id, requestedPhase) || phaseOf(league.id, view.activePhase) || phasesOf(league.id)[0];
    const calendar = await seasonCalendar(league.id, view.season).catch(() => null);
    const played = calendar ? playedPhases(calendar) : null;
    const data = await cached(
        `pro_leaders_${league.id}_${view.season}_${phase.gameType}`,
        1800,
        () => loadLeaders(league, view.season, { gameType: phase.gameType, pro: true }),
        { staleSec: 3600 }
    );
    return {
        league: league.id,
        season: view.season,
        isPreviousSeason: view.isPreviousSeason,
        phase: phase.id,
        gameType: phase.gameType,
        phases: phasesOf(league.id).map((item) => ({ id: item.id, gameType: item.gameType, played: played ? played.has(item.id) : null })),
        categories: data.categories
    };
};

// ---------------------------------------------------------------- estadísticas de equipo y constantes de la liga

const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
const rate3 = (value) => (Number.isFinite(value) ? value.toFixed(3).replace(/^0(?=\.)/, '') : null);

/** Totales de la liga con las tasas recalculadas desde las sumas (no promedio de promedios) */
const leagueTotals = (hitting, pitching) => {
    const h = {
        g: sum(hitting, 'gamesPlayed'),
        pa: sum(hitting, 'plateAppearances'),
        ab: sum(hitting, 'atBats'),
        r: sum(hitting, 'runs'),
        h: sum(hitting, 'hits'),
        d: sum(hitting, 'doubles'),
        t: sum(hitting, 'triples'),
        hr: sum(hitting, 'homeRuns'),
        bb: sum(hitting, 'baseOnBalls'),
        k: sum(hitting, 'strikeOuts'),
        hbp: sum(hitting, 'hitByPitch'),
        sf: sum(hitting, 'sacFlies'),
        sb: sum(hitting, 'stolenBases'),
        cs: sum(hitting, 'caughtStealing'),
        tb: sum(hitting, 'totalBases')
    };
    const outs = sum(pitching, 'outs');
    const p = {
        ip: outs / 3,
        outs,
        er: sum(pitching, 'earnedRuns'),
        r: sum(pitching, 'runs'),
        h: sum(pitching, 'hits'),
        hr: sum(pitching, 'homeRuns'),
        bb: sum(pitching, 'baseOnBalls'),
        hbp: sum(pitching, 'hitBatsmen'),
        k: sum(pitching, 'strikeOuts'),
        bf: sum(pitching, 'battersFaced')
    };
    const avg = h.ab ? h.h / h.ab : null;
    const obpDen = h.ab + h.bb + h.hbp + h.sf;
    const obp = obpDen ? (h.h + h.bb + h.hbp) / obpDen : null;
    const slg = h.ab ? h.tb / h.ab : null;
    const babipDen = h.ab - h.k - h.hr + h.sf;
    const era = p.ip ? (p.er * 9) / p.ip : null;
    // FIP = (13·HR + 3·(BB+HBP) − 2·K) / IP + constante; la constante iguala el FIP de la liga a su EFE (LIDOM 2025: 3.41)
    const fip = p.ip && era !== null ? era - (13 * p.hr + 3 * (p.bb + p.hbp) - 2 * p.k) / p.ip : null;
    // Juegos de la liga: cada juego lo juegan dos equipos
    const games = h.g / 2;
    return {
        games,
        averages: {
            avg: rate3(avg),
            obp: rate3(obp),
            slg: rate3(slg),
            ops: obp !== null && slg !== null ? rate3(obp + slg) : null,
            iso: slg !== null && avg !== null ? rate3(slg - avg) : null,
            babip: babipDen > 0 ? rate3((h.h - h.hr) / babipDen) : null,
            kPct: h.pa ? round((h.k / h.pa) * 100, 1) : null,
            bbPct: h.pa ? round((h.bb / h.pa) * 100, 1) : null,
            hrPerGame: games ? round(h.hr / games, 2) : null,
            runsPerGame: games ? round(h.r / games, 2) : null,
            era: era !== null ? era.toFixed(2) : null,
            whip: p.ip ? ((p.bb + p.h) / p.ip).toFixed(2) : null,
            k9: p.ip ? round((p.k * 9) / p.ip, 2) : null,
            bb9: p.ip ? round((p.bb * 9) / p.ip, 2) : null,
            hr9: p.ip ? round((p.hr * 9) / p.ip, 2) : null,
            pitchingKPct: p.bf ? round((p.k / p.bf) * 100, 1) : null,
            pitchingBbPct: p.bf ? round((p.bb / p.bf) * 100, 1) : null
        },
        constants: { fip: fip !== null ? round(fip, 3) : null },
        totals: { hitting: h, pitching: { ...p, ip: `${Math.floor(outs / 3)}.${outs % 3}` } }
    };
};

const teamStatsSplits = async (league, season, group, gameType) => {
    const data = await http.mlbGet(`${MLB_API_BASE}/teams/stats`, { group, stats: 'season', season, sportIds: league.sportId, leagueIds: league.leagueId, gameType }).catch(emptyOn404);
    return data?.stats?.[0]?.splits || [];
};

const loadTeamStats = async (league, season, gameType) => {
    const [hitting, pitching] = await Promise.all([teamStatsSplits(league, season, 'hitting', gameType), teamStatsSplits(league, season, 'pitching', gameType)]);
    const teams = new Map();
    const entry = (team) => {
        if (!teams.has(team.id)) teams.set(team.id, { team: teamCard(team.id, league.id, team), hitting: null, pitching: null });
        return teams.get(team.id);
    };
    for (const split of hitting) if (split.team?.id) entry(split.team).hitting = { ...hittingPro(split.stat), babip: split.stat?.babip ?? null };
    for (const split of pitching) if (split.team?.id) entry(split.team).pitching = { ...pitchingPro(split.stat), k9: split.stat?.strikeoutsPer9Inn ?? null, bb9: split.stat?.walksPer9Inn ?? null, hr9: split.stat?.homeRunsPer9 ?? null };
    return {
        teams: [...teams.values()],
        ...leagueTotals(hitting.map((split) => split.stat || {}), pitching.map((split) => split.stat || {}))
    };
};

/**
 * Bateo y pitcheo de cada equipo en una fase, más los promedios de la liga y la constante FIP calculados con las sumas
 * de los equipos (/teams/stats: 2 llamadas, 10 min de caché en la temporada vigente).
 */
const teamStats = async (leagueKey, requestedPhase, requestedSeason) => {
    const league = leagueOf(leagueKey);
    const view = await currentView(league.id);
    const { season: current } = await getSeasonInfo(league.id);
    const season = requestedSeason && requestedSeason <= current && requestedSeason >= current - 20 ? requestedSeason : view.season;
    const phase = phaseOf(league.id, requestedPhase) || phasesOf(league.id)[0];
    const data = await cached(`pro_team_stats_${league.id}_${season}_${phase.gameType}`, season === current ? 600 : 6 * 3600, () => loadTeamStats(league, season, phase.gameType), { staleSec: 3600 });
    return { league: league.id, season, isPreviousSeason: season < current, phase: phase.id, gameType: phase.gameType, ...data };
};

// ---------------------------------------------------------------- movimientos

const LIDOM_TEAM_IDS = [667, 668, 669, 670, 671, 672];

const shiftDay = (day, days) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/**
 * Movimientos de los 6 equipos de LIDOM (asignaciones, activaciones…) de los últimos `days` días, del más nuevo al
 * más viejo. MLB no filtra por varios equipos a la vez (teamIds se ignora): una llamada por equipo.
 */
const leagueTransactions = async (leagueKey, days = 30, now = new Date()) => {
    const league = leagueOf(leagueKey);
    const endDate = isoDay(now, league.timeZone);
    const startDate = shiftDay(endDate, -(days - 1));
    if (league.id !== 'lidom') return { league: league.id, startDate, endDate, supported: false, transactions: [] };
    return cached(
        `pro_transactions_${league.id}_${startDate}_${endDate}`,
        1800,
        async () => {
            const lists = await Promise.all(
                LIDOM_TEAM_IDS.map((teamId) =>
                    http
                        .mlbGet(`${MLB_API_BASE}/transactions`, { teamId, startDate, endDate })
                        .then((data) => data?.transactions || [])
                        .catch(emptyOn404)
                )
            );
            const seen = new Set();
            const transactions = [];
            for (const item of lists.flat()) {
                if (!item?.id || seen.has(item.id)) continue;
                seen.add(item.id);
                const team = (value) => (value?.id ? teamCard(value.id, league.id, value) : null);
                transactions.push({
                    id: item.id,
                    date: item.date || item.effectiveDate || null,
                    type: item.typeCode || null,
                    typeDesc: item.typeDesc || null,
                    description: item.description || null,
                    person: item.person?.id ? { id: item.person.id, name: item.person.fullName || '' } : null,
                    toTeam: team(item.toTeam),
                    fromTeam: team(item.fromTeam)
                });
            }
            transactions.sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id);
            return { league: league.id, startDate, endDate, supported: true, transactions };
        },
        { staleSec: 6 * 3600 }
    );
};

// ---------------------------------------------------------------- historia (premios y campeones)

// Premios de LIDOM en MLB (desde 2007; el MVP de la Final desde 2021)
const LIDOM_AWARDS = { mvp: 'DWLMVP', pitcher: 'DWLPOY', rookie: 'DWLROY', manager: 'DWLMOY', finalMvp: 'DWLFMVP' };
// MLB tiene las finales de LIDOM desde 2006 (falta 2007)
const FIRST_FINAL = 2006;

/** Campeón de una temporada: la serie final (gameType W) terminada según MLB; null si no hay datos */
const championOf = (league, season, current) =>
    cached(
        `pro_champion_${league.id}_${season}`,
        season < current ? 30 * 86400 : 3600,
        async () => {
            const data = await http.mlbGet(`${MLB_API_BASE}/schedule`, { sportId: league.sportId, leagueId: league.leagueId, season, gameTypes: 'W', hydrate: 'team,seriesStatus' }).catch(emptyOn404);
            const status = (data?.dates || []).flatMap((date) => date.games || []).map((game) => game.seriesStatus).find((item) => item?.isOver && item.winningTeam?.id);
            if (!status) return null;
            return {
                season,
                team: teamCard(status.winningTeam.id, league.id, status.winningTeam),
                opponent: status.losingTeam?.id ? teamCard(status.losingTeam.id, league.id, status.losingTeam) : null,
                wins: status.wins ?? null,
                losses: status.losses ?? null
            };
        },
        { staleSec: 7 * 86400 }
    ).catch(() => null);

/**
 * Historia de la liga con datos de MLB: campeones desde 2006 y premios desde 2007 (MVP, Lanzador, Novato, Mánager y
 * MVP de la Final). Lo anterior no está en MLB. Solo LIDOM.
 */
const leagueHistory = async (leagueKey) => {
    const league = leagueOf(leagueKey);
    if (league.id !== 'lidom') return { league: league.id, supported: false, champions: [], awards: {} };
    const { season: current } = await getSeasonInfo(league.id);
    return cached(
        `pro_history_${league.id}_${current}`,
        12 * 3600,
        async () => {
            const awardLists = await Promise.all(
                Object.entries(LIDOM_AWARDS).map(async ([key, id]) => {
                    const data = await http.mlbGet(`${MLB_API_BASE}/awards/${id}/recipients`).catch(emptyOn404);
                    const list = (data?.awards || [])
                        .filter((award) => award.player?.id)
                        .map((award) => ({
                            season: Number(award.season) || null,
                            date: award.date || null,
                            person: { id: award.player.id, name: award.player.nameFirstLast || award.player.fullName || '' },
                            team: award.team?.id ? teamCard(award.team.id, league.id, award.team) : null
                        }))
                        .sort((a, b) => (b.season || 0) - (a.season || 0));
                    return [key, list];
                })
            );
            const seasons = Array.from({ length: Math.max(0, current - FIRST_FINAL + 1) }, (_, index) => current - index);
            const champions = (await Promise.all(seasons.map((season) => championOf(league, season, current)))).filter(Boolean);
            return { league: league.id, supported: true, firstSeason: FIRST_FINAL, champions, awards: Object.fromEntries(awardLists) };
        },
        { staleSec: 7 * 86400 }
    );
};

module.exports = {
    PHASES,
    phasesOf,
    phaseOf,
    isPhase,
    currentView,
    seasonStatus,
    seasonOverview,
    dedupeGames,
    calendarState,
    toCalendarGame,
    raceOf,
    headToHeadOf,
    formOf,
    loadCalendar,
    seasonCalendar,
    proLeaders,
    leagueTotals,
    teamStats,
    leagueTransactions,
    leagueHistory,
    LIDOM_TEAM_IDS
};

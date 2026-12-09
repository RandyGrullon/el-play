// Fantasy del modo PRO, calculado en el servidor con las filas de Supabase y el equipo que cuenta (effectiveEntry):
// % de fanáticos por pelotero, capitán y pronóstico, la distribución de puntos del día, la forma (últimos 5 juegos de
// cada pelotero en puntos de fantasy), los agregados de la temporada de un fanático y la tabla con movimiento.
// Nunca se expone el equipo de otro antes de que empiece cada juego: lo de un juego sin cerrar no sale (ni en %).
const fans = require('../fantasyFans');
const { LEAGUES } = require('../../config/constants');
const { cached } = require('../../utils/cache');
const { toEntry, lockTime, effectiveEntry, hasPlay, dayResult, dayStarted, round1 } = require('../fantasyScore');

const pct = (count, total) => (total ? Math.round((count / total) * 1000) / 10 : 0);

/** Un juego quedó cerrado (empezó o ya pasó su hora): solo entonces se cuenta lo que eligieron los demás */
const isLocked = (game, now) => game.state !== 'preview' || lockTime(game) <= now;

const median = (sorted) => {
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : round1((sorted[middle - 1] + sorted[middle]) / 2);
};

// ---------------------------------------------------------------- el día: % de fanáticos y distribución

/**
 * Agregados del día con los equipos de todos (sin nombres): solo de los juegos cerrados.
 * @param {object} day lo que devuelve fantasyDay
 * @param {object[]} rows filas de fantasy_entries de ese día
 */
const dayStatsOf = (day, rows, now = Date.now()) => {
    const locked = new Set(day.games.filter((game) => isLocked(game, now)).map((game) => game.gamePk));
    const playerGame = new Map(day.players.map((player) => [player.id, player.gamePk]));
    const entries = fans.rowsOf(rows).map((item) => effectiveEntry(day, item.entry)).filter(hasPlay);
    const total = entries.length;

    const players = new Map();
    const picks = new Map();
    const bump = (map, key, field) => {
        const item = map.get(key) || { count: 0, captain: 0 };
        item[field] += 1;
        map.set(key, item);
    };
    for (const entry of entries) {
        for (const id of entry.lineup) if (locked.has(playerGame.get(id))) bump(players, id, 'count');
        if (entry.captain && locked.has(playerGame.get(entry.captain))) bump(players, entry.captain, 'captain');
        for (const [gamePk, teamId] of Object.entries(entry.picks || {})) {
            if (!teamId || !locked.has(Number(gamePk))) continue;
            const game = picks.get(Number(gamePk)) || {};
            game[teamId] = (game[teamId] || 0) + 1;
            picks.set(Number(gamePk), game);
        }
    }

    // Puntos del día de cada uno (sin nombres): sirven para el histograma y el puesto
    const scores = dayStarted(day) ? entries.map((entry) => dayResult(day, entry).total).sort((a, b) => b - a) : [];
    const captains = [...players.entries()].filter(([, item]) => item.captain > 0).sort((a, b) => b[1].captain - a[1].captain || a[0] - b[0]);
    const nextLock = day.games.filter((game) => !locked.has(game.gamePk)).map(lockTime).filter(Number.isFinite).sort((a, b) => a - b)[0] ?? null;

    return {
        league: day.league,
        date: day.date,
        fans: total,
        games: day.games.map((game) => {
            const counts = picks.get(game.gamePk) || {};
            const made = Object.values(counts).reduce((sum, value) => sum + value, 0);
            return {
                gamePk: game.gamePk,
                locked: locked.has(game.gamePk),
                picks: locked.has(game.gamePk)
                    ? Object.fromEntries([game.away.id, game.home.id].map((teamId) => [teamId, { count: counts[teamId] || 0, pct: pct(counts[teamId] || 0, made) }]))
                    : null,
                picksMade: locked.has(game.gamePk) ? made : null
            };
        }),
        players: Object.fromEntries(
            [...players.entries()].map(([id, item]) => [id, { count: item.count, pct: pct(item.count, total), captain: item.captain, captainPct: pct(item.captain, total) }])
        ),
        topCaptain: captains[0] ? { id: captains[0][0], count: captains[0][1].captain, pct: pct(captains[0][1].captain, total) } : null,
        scores,
        average: scores.length ? round1(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null,
        median: median(scores),
        max: scores.length ? scores[0] : null,
        nextLockAt: nextLock,
        updatedAt: new Date(now).toISOString()
    };
};

const MAX_DAY_ROWS = 5000;

/**
 * GET /v2/pro/fantasy/stats: un solo cálculo por instancia para todos (1 min mientras haya juegos por cerrar o en vivo,
 * 1 h con el día terminado) y nunca más allá del próximo cierre de un juego.
 */
const fantasyDayStats = (league, date) =>
    cached(
        `pro_fantasy_stats_${league}_${date}`,
        (value) => {
            const base = value.final ? 3600 : 60;
            const untilLock = value.nextLockAt ? Math.ceil((value.nextLockAt - Date.now()) / 1000) : Infinity;
            return Math.max(15, Math.min(base, untilLock));
        },
        async () => {
            const [day, { rows, cut }] = await Promise.all([
                fans.cachedDay(league, date),
                fans.allRows(`fantasy_entries?league=eq.${league}&day=eq.${date}&select=*&order=user_id.asc`, MAX_DAY_ROWS)
            ]);
            const stats = dayStatsOf(day, rows);
            return { ...stats, final: day.games.length > 0 && day.games.every((game) => game.state === 'final'), partial: cut };
        },
        { staleSec: 600 }
    );

// ---------------------------------------------------------------- forma: últimos 5 juegos de cada pelotero

const FORM_GAMES = 5;
const FORM_DAYS_BACK = 14;
const FORM_BUDGET_MS = 15000;

/** Puntos de los últimos 5 juegos de cada pelotero del día, con los días anteriores ya calculados del fantasy */
const formOf = (day, previousDays) => {
    const wanted = new Set(day.players.map((player) => player.id));
    const form = {};
    for (const past of previousDays) {
        for (const player of past.players) {
            if (!wanted.has(player.id) || !player.played) continue;
            const list = (form[player.id] ||= []);
            if (list.length < FORM_GAMES && !list.some((item) => item.gamePk === player.gamePk)) list.push({ date: past.date, gamePk: player.gamePk, pts: player.points });
        }
    }
    return form;
};

/**
 * GET /v2/pro/fantasy/form: los días anteriores salen del mismo caché del fantasy (una semana si ya terminaron).
 * Si no alcanza el tiempo, devuelve lo que haya con partial.
 */
const fantasyForm = (league, date) =>
    cached(
        `pro_fantasy_form_${league}_${date}`,
        (value) => (value.partial ? 30 : 1800),
        async () => {
            const day = await fans.cachedDay(league, date);
            const dates = Array.from({ length: FORM_DAYS_BACK }, (_, index) => fans.shiftDay(date, -(index + 1)));
            const { days, partial } = await fans.computeDays(league, dates, { deadline: Date.now() + FORM_BUDGET_MS });
            // Del más reciente al más viejo
            const previous = dates.filter((item) => days.has(item)).map((item) => ({ ...days.get(item), date: item }));
            return { league, date, players: formOf(day, previous), partial };
        },
        { staleSec: 3600 }
    );

// ---------------------------------------------------------------- perfil PRO de un fanático

const TOP_PLAYERS = 5;

/**
 * Agregados de la temporada de un fanático con el equipo que cuenta y solo con juegos cerrados: pronósticos acertados,
 * capitán acertado (fue su mejor pelotero del día), peloteros más usados, capitán más elegido y su línea día a día.
 */
const fanSeasonOf = ({ days, inSeason, createdAt }, now = Date.now()) => {
    let picksMade = 0;
    let picksWon = 0;
    let captainDays = 0;
    let captainBest = 0;
    const used = new Map();
    const captains = new Map();
    const series = [];
    const names = new Map();
    for (const { date, entry: saved } of inSeason) {
        const day = days.get(date);
        if (!day || !dayStarted(day)) continue;
        const entry = effectiveEntry(day, saved);
        const result = dayResult(day, saved);
        series.push({ date, total: result.total });
        const games = new Map(day.games.map((game) => [game.gamePk, game]));
        const byId = new Map(day.players.map((player) => [player.id, player]));
        const closed = (player) => {
            const game = games.get(player?.gamePk);
            return !!game && isLocked(game, now);
        };
        for (const [gamePk, teamId] of Object.entries(entry.picks || {})) {
            const game = games.get(Number(gamePk));
            if (!teamId || !game || game.state !== 'final') continue;
            const winner = game.away?.isWinner ? game.away.id : game.home?.isWinner ? game.home.id : null;
            if (!winner) continue;
            picksMade += 1;
            if (winner === teamId) picksWon += 1;
        }
        const lineup = entry.lineup.map((id) => byId.get(id)).filter((player) => player && closed(player));
        for (const player of lineup) {
            names.set(player.id, player.name);
            const item = used.get(player.id) || { days: 0, points: 0 };
            used.set(player.id, { days: item.days + 1, points: round1(item.points + player.points) });
        }
        const captain = byId.get(entry.captain);
        if (captain && closed(captain)) {
            names.set(captain.id, captain.name);
            captains.set(captain.id, (captains.get(captain.id) || 0) + 1);
            // Solo con el día terminado se sabe si fue el mejor
            if (day.games.every((game) => game.state === 'final')) {
                captainDays += 1;
                if (lineup.every((player) => player.points <= captain.points)) captainBest += 1;
            }
        }
    }
    series.sort((a, b) => a.date.localeCompare(b.date));
    const top = [...used.entries()].sort((a, b) => b[1].days - a[1].days || b[1].points - a[1].points).slice(0, TOP_PLAYERS);
    const topCaptain = [...captains.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
        createdAt: createdAt || null,
        picks: { made: picksMade, won: picksWon, pct: picksMade ? pct(picksWon, picksMade) : null },
        captain: { days: captainDays, best: captainBest, pct: captainDays ? pct(captainBest, captainDays) : null },
        average: series.length ? round1(series.reduce((sum, day) => sum + day.total, 0) / series.length) : null,
        topPlayers: top.map(([id, item]) => ({ id, name: names.get(id) || '', days: item.days, points: item.points })),
        topCaptain: topCaptain ? { id: topCaptain[0], name: names.get(topCaptain[0]) || '', days: topCaptain[1] } : null,
        series
    };
};

/** GET /v2/pro/fantasy/fan/:userId: el perfil de siempre más `pro` con los agregados de la temporada */
const fanPro = async (league, userId, options = {}) => {
    const { data, live, partial, context } = await fans.fanSummary(league, userId, { ...options, withContext: true });
    return { data: { ...data, pro: fanSeasonOf(context) }, live, partial };
};

// ---------------------------------------------------------------- tabla de la temporada con movimiento

/**
 * GET /v2/pro/fantasy/season: la tabla de siempre (mismo caché) con el puesto de antes del último día con juegos
 * (para las flechas) y el promedio de la liga en cada día (para la línea de la temporada).
 */
const seasonPro = async (league, { today, users = null } = {}) => {
    const result = await fans.seasonComputed(league, { today });
    const all = result.all || [];
    // Puesto antes del último día con juegos (los empates comparten puesto, como en la tabla); quien jugó por primera
    // vez ese día no tenía puesto (null)
    const before = all
        .filter((user) => user.days - (user.lastDay === null || user.lastDay === undefined ? 0 : 1) > 0)
        .map((user) => ({ userId: user.userId, points: round1(user.points - (user.lastDay ?? 0)) }))
        .sort((a, b) => b.points - a.points || a.userId.localeCompare(b.userId));
    const prevRank = new Map();
    before.forEach((user, index) => prevRank.set(user.userId, index > 0 && user.points === before[index - 1].points ? prevRank.get(before[index - 1].userId) : index + 1));
    const byUser = new Map(all.map((user) => [user.userId, user]));
    const ranking = users ? await fans.seasonRanking(league, { today, users }) : result.data;
    const rows = (ranking.ranking || []).map((row) => {
        const user = byUser.get(row.userId);
        return { ...row, rank: row.rank ?? user?.rank ?? null, prevRank: prevRank.get(row.userId) ?? null, lastDay: user?.lastDay ?? null };
    });
    const daily = [...(result.daily || new Map()).entries()]
        .map(([date, item]) => ({ date, average: item.fans ? round1(item.sum / item.fans) : 0, fans: item.fans }))
        .sort((a, b) => a.date.localeCompare(b.date));
    return { ...ranking, ranking: rows, total: all.length, lastDate: result.lastDate || null, daily };
};

const leagueOk = (league) => !!LEAGUES[league];

module.exports = { dayStatsOf, fantasyDayStats, formOf, fantasyForm, fanSeasonOf, fanPro, seasonPro, isLocked, leagueOk };

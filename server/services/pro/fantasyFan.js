// Fantasy PRO, parte «Fantasy y fanáticos»: el detalle de la temporada de un fanático para su perfil PRO.
// Sale del mismo cálculo del perfil (fanSummary con contexto) y del equipo que cuenta (effectiveEntry del antitrampa).
// Nunca sale nada de un juego sin cerrar: ni sus peloteros, ni su capitán, ni sus pronósticos (solo cuántos faltan).
const fans = require('../fantasyFans');
const { cached } = require('../../utils/cache');
const { effectiveEntry, dayResult, dayStarted, playerScore, round1 } = require('../fantasyScore');
const { isLocked } = require('./ligaFantasy');

const MAX_DAYS = 40;

const winnerOf = (game) => (game.state !== 'final' ? null : game.away?.isWinner ? game.away.id : game.home?.isWinner ? game.home.id : null);

/** Lo que se puede mostrar de un juego: equipos, marcador, hora y estado */
const gameView = (game) => ({
    gamePk: game.gamePk,
    date: game.date,
    state: game.state,
    venue: game.venue || null,
    away: { id: game.away?.id, score: game.away?.score ?? null, isWinner: !!game.away?.isWinner },
    home: { id: game.home?.id, score: game.home?.score ?? null, isWinner: !!game.home?.isWinner }
});

/**
 * Un día de un fanático: sus peloteros de juegos cerrados (con línea y puntos), su capitán si ya se cerró y sus
 * pronósticos de juegos cerrados. Lo demás solo se cuenta (`hidden`, `picksHidden`).
 */
const dayDetailOf = (day, saved, now = Date.now()) => {
    const entry = effectiveEntry(day, saved);
    const result = dayResult(day, saved);
    const games = new Map(day.games.map((game) => [game.gamePk, game]));
    const closed = (gamePk) => {
        const game = games.get(gamePk);
        return !!game && isLocked(game, now);
    };
    const byId = new Map(day.players.map((player) => [player.id, player]));
    const lineup = [];
    let hidden = 0;
    for (const id of entry.lineup) {
        const player = byId.get(id);
        if (!player) continue;
        if (!closed(player.gamePk)) {
            hidden += 1;
            continue;
        }
        lineup.push({
            id: player.id,
            name: player.name,
            teamId: player.teamId,
            role: player.role,
            pos: player.pos,
            gamePk: player.gamePk,
            played: !!player.played,
            line: player.line || null,
            points: player.points,
            score: playerScore(entry, player),
            captain: entry.captain === player.id
        });
    }
    const captain = byId.get(entry.captain);
    const picks = [];
    let picksHidden = 0;
    for (const game of day.games) {
        const pick = entry.picks?.[game.gamePk];
        if (!pick) continue;
        if (!closed(game.gamePk)) {
            picksHidden += 1;
            continue;
        }
        const winner = winnerOf(game);
        picks.push({ gamePk: game.gamePk, teamId: pick, result: winner ? (winner === pick ? 'win' : 'loss') : 'pending' });
    }
    return {
        date: day.date,
        started: dayStarted(day),
        final: result.final,
        live: result.live,
        team: result.team,
        picks: result.picks,
        total: result.total,
        lineup,
        hidden,
        captainHidden: !!captain && !closed(captain.gamePk),
        pickList: picks,
        picksHidden,
        games: day.games.map(gameView)
    };
};

/**
 * La temporada de un fanático en detalle: cada pelotero que usó (con lo que sumó con la corona), los puntos por
 * equipo y por pronósticos, sus capitanes y sus días (del más reciente al más viejo).
 * @param {{ days: Map<string, object>, inSeason: { date: string, entry: object }[] }} context lo de fanSummary
 */
const fanDetailOf = ({ days, inSeason }, now = Date.now()) => {
    const players = new Map();
    const captains = new Map();
    const byTeam = new Map();
    const teams = {};
    let pickPoints = 0;
    let picksMade = 0;
    let picksWon = 0;
    const list = [];
    const ordered = [...inSeason].sort((a, b) => b.date.localeCompare(a.date));
    for (const { date, entry: saved } of ordered) {
        const day = days.get(date);
        if (!day) continue;
        for (const [id, team] of Object.entries(day.teams || {})) teams[id] = team;
        const detail = dayDetailOf(day, saved, now);
        if (list.length < MAX_DAYS) list.push(detail);
        if (!detail.started) continue;
        for (const player of detail.lineup) {
            const item = players.get(player.id) || { id: player.id, name: player.name, teamId: player.teamId, role: player.role, pos: player.pos, days: 0, points: 0, base: 0, captainDays: 0 };
            item.days += 1;
            item.points = round1(item.points + player.score);
            item.base = round1(item.base + player.points);
            if (player.captain) item.captainDays += 1;
            players.set(player.id, item);
            byTeam.set(player.teamId, round1((byTeam.get(player.teamId) || 0) + player.score));
            if (player.captain) {
                const captain = captains.get(player.id) || { id: player.id, name: player.name, teamId: player.teamId, pos: player.pos, days: 0, bonus: 0 };
                captain.days += 1;
                captain.bonus = round1(captain.bonus + player.score - player.points);
                captains.set(player.id, captain);
            }
        }
        for (const pick of detail.pickList) {
            if (pick.result === 'pending') continue;
            picksMade += 1;
            if (pick.result === 'win') picksWon += 1;
        }
        pickPoints = round1(pickPoints + detail.picks);
    }
    return {
        players: [...players.values()].sort((a, b) => b.days - a.days || b.points - a.points || a.id - b.id),
        captains: [...captains.values()].sort((a, b) => b.days - a.days || b.bonus - a.bonus || a.id - b.id),
        byTeam: [...byTeam.entries()].map(([teamId, points]) => ({ teamId: Number(teamId), points })).sort((a, b) => b.points - a.points),
        picks: { points: pickPoints, made: picksMade, won: picksWon },
        teams,
        days: list
    };
};

/** GET /v2/pro/fantasy/fan/:userId/detail: 15 s si quedó a medias, 1 min con juegos en vivo, 5 min el resto */
const fanDetail = (league, userId) =>
    cached(
        `pro_fan_detail_${league}_${userId}`,
        (value) => (value.partial ? 15 : value.live ? 60 : 300),
        async () => {
            const { data, live, partial, context } = await fans.fanSummary(league, userId, { withContext: true });
            return { userId, league, name: data.name, ...fanDetailOf(context), live, partial, updatedAt: new Date().toISOString() };
        },
        { staleSec: 300 }
    );

module.exports = { dayDetailOf, fanDetailOf, fanDetail };

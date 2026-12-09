// Fantasy PRO, parte «Fantasy y fanáticos»: las alineaciones de los juegos del día (chip «Titular» del selector).
// Salen de MLB (schedule con hydrate=lineups) cuando cada equipo las publica; antes llegan en null y no se inventan.
// Los abridores probables no existen en LIDOM (0 de 374 juegos), por eso aquí no hay nada de ellos.
const http = require('../http');
const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const { cached } = require('../../utils/cache');
const { gameState } = require('../../utils/transformers');

const idsOf = (players) => (Array.isArray(players) && players.length ? players.map((player) => player?.id).filter((id) => Number.isInteger(id)) : null);

/** Juegos del día con la alineación de cada lado (null si todavía no salió) */
const lineupsOf = (schedule) =>
    (schedule?.dates || [])
        .flatMap((entry) => entry.games || [])
        .map((game) => ({
            gamePk: game.gamePk,
            state: gameState(game.status),
            away: idsOf(game.lineups?.awayPlayers),
            home: idsOf(game.lineups?.homePlayers)
        }));

/** Con juegos por empezar sin alineación se vuelve a mirar a los 2 min; si ya están todas, cada 30 min */
const lineupsTtl = (value) => (value.games.some((game) => game.state === 'preview' && (!game.away || !game.home)) ? 120 : 1800);

/** GET /v2/pro/fantasy/lineups */
const fantasyLineups = (league, date) =>
    cached(
        `pro_fantasy_lineups_${league}_${date}`,
        lineupsTtl,
        async () => {
            const config = LEAGUES[league] || LEAGUES.lidom;
            const schedule = await http.mlbGet(`${MLB_API_BASE}/schedule`, { sportId: config.sportId, leagueId: config.leagueId, date, hydrate: 'lineups' });
            const games = lineupsOf(schedule);
            return { league, date, games, posted: games.filter((game) => game.away || game.home).length, updatedAt: new Date().toISOString() };
        },
        { staleSec: 1800 }
    );

module.exports = { lineupsOf, lineupsTtl, fantasyLineups };

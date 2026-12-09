const { cached } = require('../utils/cache');
const { fetchPlayers, fetchPlayer, fetchPlayerPitches, fetchTransactions } = require('../services/players');
const { fetchGame } = require('../services/mlbService');
const { fetchTeamStats } = require('../services/teamStats');
const { fetchTeamGames } = require('../services/teamGames');
const { isLeague } = require('../config/constants');
const { fetchPlayerPro } = require('../services/pro/ligaJugador');
const { leagueTransactions, phaseOf, phasesOf } = require('../services/pro/liga');

const leagueFrom = (req) => (isLeague(req.query.league) ? req.query.league : 'lidom');
const seasonFrom = (req) => (typeof req.query.season === 'string' && /^\d{4}$/.test(req.query.season) ? Number(req.query.season) : undefined);

// Temporada vigente: cambia con cada juego (5 min); una pasada ya no cambia
const ttlOf = (data) => (data.season === data.currentSeason ? 300 : 6 * 3600);
const setCache = (res, seconds) => res.set('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}`);
const badRequest = (res, error) => res.set('Cache-Control', 'no-store').status(400).json({ error });

const getPlayers = async (req, res, next) => {
    try {
        if (req.query.season && !seasonFrom(req)) return res.status(400).json({ error: 'invalid_season' });
        const league = leagueFrom(req);
        const season = seasonFrom(req);
        const data = await cached(`players_${league}_${season || 'actual'}`, ttlOf, () => fetchPlayers(league, season), { staleSec: 3600 });
        setCache(res, ttlOf(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const getPlayer = async (req, res, next) => {
    try {
        if (!/^\d{1,9}$/.test(req.params.id)) return res.status(400).json({ error: 'invalid_player' });
        if (req.query.season && !seasonFrom(req)) return res.status(400).json({ error: 'invalid_season' });
        const league = leagueFrom(req);
        const season = seasonFrom(req);
        const data = await cached(`player_${league}_${req.params.id}_${season || 'actual'}`, ttlOf, () => fetchPlayer(league, Number(req.params.id), season), { staleSec: 3600 });
        setCache(res, ttlOf(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Pitcheos de sus últimos juegos (batazos, zonas y repertorio): cambian con cada juego terminado
const getPlayerPitches = async (req, res, next) => {
    try {
        if (!/^\d{1,9}$/.test(req.params.id)) return res.status(400).json({ error: 'invalid_player' });
        if (req.query.season && !seasonFrom(req)) return res.status(400).json({ error: 'invalid_season' });
        const league = leagueFrom(req);
        const season = seasonFrom(req);
        const data = await cached(`player_pitches_${league}_${req.params.id}_${season || 'actual'}`, 1800, () => fetchPlayerPitches(league, Number(req.params.id), season, fetchGame), { staleSec: 3600 });
        setCache(res, 1800);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Movimientos de los equipos (30 días)
const getTransactions = async (req, res, next) => {
    try {
        const league = leagueFrom(req);
        const data = await cached(`transactions_${league}`, 1800, () => fetchTransactions(league), { staleSec: 3600 });
        setCache(res, 1800);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Modo PRO: todos los peloteros de una fase (?phase=) con los últimos 5 juegos de cada uno
const getPlayersPro = async (req, res, next) => {
    try {
        if (req.query.season && !seasonFrom(req)) return badRequest(res, 'invalid_season');
        const league = leagueFrom(req);
        // Sin ?phase= es la primera fase de la liga (regular; grupos en el Clásico; el torneo en la Serie del Caribe)
        const primary = phasesOf(league)[0];
        const phase = req.query.phase === undefined ? primary : phaseOf(league, req.query.phase);
        if (!phase) return badRequest(res, 'invalid_phase');
        const season = seasonFrom(req);
        const data = await cached(
            `pro_players_${league}_${season || 'actual'}_${phase.gameType}`,
            ttlOf,
            async () => ({ ...(await fetchPlayers(league, season, { gameType: phase.gameType, primaryType: primary.gameType, last5: true })), phase: phase.id }),
            { staleSec: 3600 }
        );
        setCache(res, ttlOf(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Estadísticas colectivas de bateo y pitcheo de cada equipo
const getTeamStats = async (req, res, next) => {
    try {
        if (req.query.season && !seasonFrom(req)) return res.status(400).json({ error: 'invalid_season' });
        const league = leagueFrom(req);
        const season = seasonFrom(req);
        const data = await cached(`team_stats_${league}_${season || 'actual'}`, ttlOf, () => fetchTeamStats(league, season), { staleSec: 3600 });
        setCache(res, ttlOf(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Modo PRO: ficha con splits, abanico, zonas, repertorio, fases, juego a juego completo, carrera, premios y movimientos
const getPlayerPro = async (req, res, next) => {
    try {
        if (!/^\d{1,9}$/.test(req.params.id)) return badRequest(res, 'invalid_player');
        if (req.query.season && !seasonFrom(req)) return badRequest(res, 'invalid_season');
        const data = await fetchPlayerPro(leagueFrom(req), Number(req.params.id), seasonFrom(req));
        setCache(res, ttlOf(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Los juegos de un equipo en la temporada: con un juego en vivo cambia a cada rato (30 s); si no, cada 5 minutos
const getTeamGames = async (req, res, next) => {
    try {
        if (!/^\d{1,9}$/.test(req.params.id)) return res.status(400).json({ error: 'invalid_team' });
        if (req.query.season && !seasonFrom(req)) return res.status(400).json({ error: 'invalid_season' });
        const league = leagueFrom(req);
        const season = seasonFrom(req);
        const ttl = (data) => (data.games.some((game) => game.state === 'live') ? 30 : ttlOf(data));
        const data = await cached(`team_games_${league}_${req.params.id}_${season || 'actual'}`, ttl, () => fetchTeamGames(league, Number(req.params.id), season), { staleSec: 3600 });
        setCache(res, ttl(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Modo PRO: movimientos de los equipos de la liga (?days=1-120, 30 por defecto)
const getTransactionsPro = async (req, res, next) => {
    try {
        const days = req.query.days === undefined ? 30 : Number(req.query.days);
        if (!Number.isInteger(days) || days < 1 || days > 120) return badRequest(res, 'invalid_days');
        const data = await leagueTransactions(leagueFrom(req), days);
        setCache(res, 1800);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = { getPlayers, getPlayer, getPlayerPitches, getTeamStats, getTransactions, getTeamGames, getPlayersPro, getPlayerPro, getTransactionsPro };

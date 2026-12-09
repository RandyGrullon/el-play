// Rutas del modo PRO (juego): se montan en /api desde server/routes/index.js.
// - /v2/game/:gamePk/pro      extras PRO del juego (rastreo, corredores, acciones, box score completo, ritmo y récords);
//                              ?since=N solo lo nuevo
// - /v2/game/:gamePk/winprob  probabilidad de ganar, WPA y presión por jugada
// - /v2/live?league=          fuente ligera de los juegos de hoy (1-2 KB)
// - /v2/matchup?batter=&pitcher=&league=&season=   duelo: splits, historial y zonas
// - /v2/zones/:personId?group=hitting|pitching&league=&season=   zonas calientes de la temporada
const { TTL } = require('../../config/constants');
const { setCdnCache } = require('../../middleware/cacheHeaders');
const { fetchGamePro } = require('../../services/pro/juego');
const { fetchWinProb, ttlForWinProb } = require('../../services/pro/juegoWinProb');
const { fetchLive, ttlForLive } = require('../../services/pro/juegoVivo');
const { fetchMatchup, fetchZones } = require('../../services/pro/juegoDuelo');
const { leagueFrom, noStore } = require('./helpers');

const GAME_PK = /^\d{3,9}$/;
const PERSON_ID = /^\d{1,9}$/;
const SIX_HOURS = [6 * 3600, 6 * 3600, 12 * 3600];

const seasonOf = (value) => (typeof value === 'string' && /^\d{4}$/.test(value) ? Number(value) : undefined);
const idFrom = (value) => (typeof value === 'string' && PERSON_ID.test(value) ? Number(value) : undefined);

// Mismos tiempos que el detalle del Lite: en vivo 3 s, por empezar 30 s y terminado 10 min
const ttlOf = (state) => (state === 'live' ? TTL.GAME_LIVE : state === 'final' ? TTL.GAME_FINAL : TTL.GAME_PREVIEW);

const getGamePro = async (req, res, next) => {
    try {
        if (!/^\d{1,10}$/.test(req.params.gamePk)) return noStore(res).status(400).json({ error: 'invalid_game' });
        let since = null;
        if (req.query.since !== undefined) {
            if (!/^\d{1,4}$/.test(String(req.query.since))) return noStore(res).status(400).json({ error: 'invalid_since' });
            since = Number(req.query.since);
        }
        const data = await fetchGamePro(req.params.gamePk, since);
        setCdnCache(res, ttlOf(data.state));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const getWinProb = async (req, res, next) => {
    const { gamePk } = req.params;
    if (!GAME_PK.test(gamePk)) return noStore(res).status(400).json({ error: 'invalid_game' });
    try {
        const data = await fetchWinProb(gamePk);
        setCdnCache(res, ttlForWinProb(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const getLive = async (req, res, next) => {
    try {
        const data = await fetchLive(leagueFrom(req));
        setCdnCache(res, ttlForLive(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const getMatchup = async (req, res, next) => {
    const batter = idFrom(req.query.batter);
    const pitcher = idFrom(req.query.pitcher);
    if ((req.query.batter && !batter) || (req.query.pitcher && !pitcher) || (!batter && !pitcher)) {
        return noStore(res).status(400).json({ error: 'invalid_player' });
    }
    if (req.query.season && !seasonOf(req.query.season)) return noStore(res).status(400).json({ error: 'invalid_season' });
    try {
        const data = await fetchMatchup({ batter, pitcher, league: leagueFrom(req), season: seasonOf(req.query.season) });
        setCdnCache(res, SIX_HOURS);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const getZones = async (req, res, next) => {
    const id = idFrom(req.params.personId);
    const group = req.query.group === 'pitching' ? 'pitching' : req.query.group === undefined || req.query.group === 'hitting' ? 'hitting' : null;
    if (!id) return noStore(res).status(400).json({ error: 'invalid_player' });
    if (!group) return noStore(res).status(400).json({ error: 'invalid_group' });
    if (req.query.season && !seasonOf(req.query.season)) return noStore(res).status(400).json({ error: 'invalid_season' });
    try {
        const zones = await fetchZones(id, group, leagueFrom(req), seasonOf(req.query.season));
        setCdnCache(res, SIX_HOURS);
        res.json({ id, group, league: leagueFrom(req), season: zones?.season ?? null, metrics: zones?.metrics ?? null });
    } catch (error) {
        next(error);
    }
};

module.exports = (router) => {
    router.get('/v2/game/:gamePk/pro', getGamePro);
    router.get('/v2/game/:gamePk/winprob', getWinProb);
    router.get('/v2/live', getLive);
    router.get('/v2/matchup', getMatchup);
    router.get('/v2/zones/:personId', getZones);
};

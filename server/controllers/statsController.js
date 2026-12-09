const { cached } = require('../utils/cache');
const { fetchLeaders, fetchRace, cachedStandings } = require('../services/mlbService');
const { proLeaders, teamStats, isPhase } = require('../services/pro/liga');
const { TTL, isLeague } = require('../config/constants');
const { setCdnCache } = require('../middleware/cacheHeaders');
const { toLegacyLeaders } = require('../utils/legacy');

const leagueFrom = (req) => (isLeague(req.query.league) ? req.query.league : 'lidom');
const seasonFrom = (req) => (typeof req.query.season === 'string' && /^\d{4}$/.test(req.query.season) ? Number(req.query.season) : undefined);
const cacheFor = (res, seconds) => res.set('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}`);

// Posiciones: la misma llave de caché que las posiciones PRO (/v2/pro/standings, services/pro/standings)
const standingsHandler = async (req, res, next) => {
    try {
        const data = await cachedStandings(leagueFrom(req));
        setCdnCache(res, TTL.STANDINGS);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const leadersHandler = (format) => async (req, res, next) => {
    try {
        const leagueKey = leagueFrom(req);
        const data = await cached(`leaders_${leagueKey}`, TTL.LEADERS[0], () => fetchLeaders(leagueKey), { staleSec: 3600 });
        setCdnCache(res, TTL.LEADERS);
        res.json(format(data));
    } catch (error) {
        next(error);
    }
};

// La carrera de la temporada: cambia una vez por día de juegos (30 minutos)
const raceHandler = async (req, res, next) => {
    try {
        const leagueKey = leagueFrom(req);
        const data = await cached(`race_${leagueKey}`, 1800, () => fetchRace(leagueKey), { staleSec: 3600 });
        res.set('Cache-Control', 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600');
        res.json(data);
    } catch (error) {
        next(error);
    }
};

/** Fase pedida (?phase=): debe existir en la liga; sin ella, la activa */
const phaseFrom = (req, res) => {
    const phase = req.query.phase;
    if (phase === undefined) return { ok: true, phase: undefined };
    if (typeof phase !== 'string' || !isPhase(leagueFrom(req), phase)) {
        res.set('Cache-Control', 'no-store').status(400).json({ error: 'invalid_phase' });
        return { ok: false };
    }
    return { ok: true, phase };
};

// Modo PRO: líderes de la fase (top 10, sin ceros, con empates)
const getLeadersPro = async (req, res, next) => {
    try {
        const { ok, phase } = phaseFrom(req, res);
        if (!ok) return;
        const data = await proLeaders(leagueFrom(req), phase);
        setCdnCache(res, TTL.LEADERS);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

// Modo PRO: bateo y pitcheo por equipo, promedios de la liga y constante FIP
const getTeamStatsPro = async (req, res, next) => {
    try {
        if (req.query.season && !seasonFrom(req)) return res.set('Cache-Control', 'no-store').status(400).json({ error: 'invalid_season' });
        const { ok, phase } = phaseFrom(req, res);
        if (!ok) return;
        const data = await teamStats(leagueFrom(req), phase, seasonFrom(req));
        cacheFor(res, data.isPreviousSeason ? 6 * 3600 : 600);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getRace: raceHandler,
    getStandings: standingsHandler,
    getLeadersV2: leadersHandler((data) => data),
    getLeaders: leadersHandler(toLegacyLeaders),
    getLeadersPro,
    getTeamStatsPro
};

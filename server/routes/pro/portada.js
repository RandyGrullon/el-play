// Rutas del modo PRO (portada): se montan en /api desde server/routes/index.js.
// - /v2/pro/portada?league=&games=pk,pk   lo que las tarjetas PRO del feed necesitan y el calendario no trae:
//   duelo y clima en vivo, probabilidad de ganar (vaivén), decisiones con récord, jugada del juego y figuras con gameScore
const { setCdnCache } = require('../../middleware/cacheHeaders');
const { fetchPortada, parseGames, ttlForPortada } = require('../../services/pro/portada');

const getPortada = async (req, res, next) => {
    const games = parseGames(req.query.games);
    if (!games) return res.status(400).json({ error: 'invalid_games' });
    try {
        const data = await fetchPortada(games);
        setCdnCache(res, ttlForPortada(data.games));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = (router) => {
    router.get('/v2/pro/portada', getPortada);
};

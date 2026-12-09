// Rutas del modo PRO (mas): se montan en /api desde server/routes/index.js.
// El glosario de «Más»: cada métrica con su líder y el promedio de la liga.
const { cached } = require('../../utils/cache');
const { LEAGUES } = require('../../config/constants');
const { leagueGlossary } = require('../../services/pro/masGlosario');

// Cambia con los juegos: media hora en el servidor y en el CDN
const TTL = 30 * 60;

const getGlossary = async (req, res, next) => {
    try {
        const league = LEAGUES[req.query.league] ? req.query.league : 'lidom';
        const data = await cached(`pro_glossary_${league}`, TTL, () => leagueGlossary(league), { staleSec: 6 * 3600 });
        res.set('Cache-Control', `public, max-age=0, s-maxage=${TTL}, stale-while-revalidate=${TTL * 2}`);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = (router) => {
    router.get('/v2/pro/glossary', getGlossary);
};

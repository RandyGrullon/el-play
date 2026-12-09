// Rutas del modo PRO (jugadas): se montan en /api desde server/routes/index.js.
// Recibe el router de Express; ej.: router.get('/v2/pro/...', handler)
// La jugada a jugada y el box PRO no necesitan rutas propias: todo lo que MLB da para LIDOM ya llega por
// /api/v2/game/:pk/pro (corredores, acciones, retos, box ampliado, notas, árbitros) y /api/v2/game/:pk/winprob.
module.exports = (router) => {}; // eslint-disable-line no-unused-vars

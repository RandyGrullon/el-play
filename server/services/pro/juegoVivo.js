const { MLB_API_BASE, LEAGUES, TTL } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
const { gameState } = require('../../utils/transformers');
const { teamAbbrev } = require('../../utils/teams');
const { fetchWinProb } = require('./juegoWinProb');

// Fuente ligera de los juegos de hoy (/api/v2/live?league=): lo esencial para refrescar tarjetas y avisos sin
// bajar el detalle (~100 KB). Sale del calendario de MLB con `fields` (unos 5 KB desde MLB, 1-2 KB hacia la app)
// más la probabilidad de ganar de los juegos en vivo.

const FIELDS = [
    'dates', 'date', 'games', 'gamePk', 'gameType', 'gameDate', 'officialDate',
    'status', 'abstractGameState', 'detailedState', 'reason', 'startTimeTBD',
    'teams', 'away', 'home', 'score', 'team', 'id',
    'linescore', 'currentInning', 'currentInningOrdinal', 'isTopInning', 'inningState', 'balls', 'strikes', 'outs',
    'offense', 'defense', 'batter', 'onDeck', 'inHole', 'pitcher', 'first', 'second', 'third', 'fullName',
    'flags', 'noHitter', 'perfectGame',
    'previousPlay', 'result', 'event', 'description', 'awayScore', 'homeScore'
].join(',');

const isoDay = (date, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const shiftDay = (day, days) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

const person = (p) => (p?.id ? { id: p.id, name: p.fullName || '' } : null);

// previousPlay solo trae la etiqueta en inglés («Home Run», «Groundout»): se pasa al código de MLB (eventType)
// para que la app la traduzca igual que en el detalle. Si no se reconoce, queda el texto.
const EVENT_BY_LABEL = {
    groundout: 'field_out',
    flyout: 'field_out',
    lineout: 'field_out',
    pop_out: 'field_out',
    bunt_groundout: 'field_out',
    bunt_pop_out: 'field_out',
    bunt_lineout: 'field_out',
    forceout: 'force_out',
    grounded_into_dp: 'grounded_into_double_play',
    fielders_choice_out: 'fielders_choice_out',
    catcher_interference: 'catcher_interf',
    intent_walk: 'intent_walk'
};
const eventFromLabel = (label) => {
    if (!label) return null;
    const slug = label.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
    return EVENT_BY_LABEL[slug] || slug;
};

/** Un juego del calendario (con fields) → tarjeta ligera */
const liveGame = (game, leagueKey) => {
    const state = gameState(game.status);
    const linescore = game.linescore || {};
    const offense = linescore.offense || {};
    const defense = linescore.defense || {};
    const side = (key) => {
        const source = game.teams?.[key] || {};
        const id = source.team?.id ?? null;
        return { id, abbrev: teamAbbrev(id, leagueKey), score: state === 'preview' ? null : source.score ?? 0 };
    };
    const card = {
        gamePk: game.gamePk,
        state,
        detailedState: game.status?.detailedState || '',
        reason: game.status?.reason || null,
        date: game.gameDate || null,
        away: side('away'),
        home: side('home'),
        noHitter: !!game.flags?.noHitter,
        perfectGame: !!game.flags?.perfectGame
    };
    if (state !== 'live') return card;
    const last = game.previousPlay?.result;
    return {
        ...card,
        inning: linescore.currentInning ?? null,
        isTop: !!linescore.isTopInning,
        inningState: linescore.inningState || null,
        balls: linescore.balls ?? 0,
        strikes: linescore.strikes ?? 0,
        outs: linescore.outs ?? 0,
        runners: { first: !!offense.first, second: !!offense.second, third: !!offense.third },
        batter: person(offense.batter),
        onDeck: person(offense.onDeck),
        pitcher: person(defense.pitcher),
        last: last?.description
            ? { event: eventFromLabel(last.event), label: last.event || null, desc: last.description, away: last.awayScore ?? null, home: last.homeScore ?? null }
            : null,
        wp: null
    };
};

// WBC: sin exhibiciones contra equipos de MLB (igual que el calendario)
const isOfficial = (game, leagueKey) => leagueKey !== 'wbc' || game.gameType !== 'E';

/** [memoria, s-maxage, stale-while-revalidate] según haya juegos en vivo o a punto de empezar */
const ttlForLive = (slate, now = Date.now()) => {
    if (slate.games.some((game) => game.state === 'live')) return TTL.GAME_LIVE;
    const soon = slate.games.some((game) => {
        if (game.state !== 'preview' || !game.date) return false;
        const startsIn = Date.parse(game.date) - now;
        return startsIn < 15 * 60 * 1000 && startsIn > -3 * 3600 * 1000;
    });
    return soon ? [10, 10, 20] : TTL.SCHEDULE_IDLE;
};

const loadLive = async (leagueKey) => {
    const league = LEAGUES[leagueKey] || LEAGUES.lidom;
    const today = isoDay(new Date(), league.timeZone);
    // Desde ayer: un juego de la noche puede seguir en vivo pasada la medianoche
    const data = await http.mlbGet(`${MLB_API_BASE}/schedule`, {
        sportId: league.sportId,
        leagueId: league.leagueId,
        startDate: shiftDay(today, -1),
        endDate: today,
        hydrate: 'linescore,flags,previousPlay',
        fields: FIELDS
    });
    const raw = (data?.dates || []).flatMap((date) => date.games || []).filter((game) => isOfficial(game, league.id));
    const games = raw
        .filter((game) => (game.officialDate || '').slice(0, 10) === today || gameState(game.status) === 'live')
        .map((game) => liveGame(game, league.id));

    // Probabilidad de ganar de los juegos en vivo (caché de 10 s por juego); si falla, el juego sale sin ella
    await Promise.all(
        games
            .filter((game) => game.state === 'live')
            .map(async (game) => {
                const prob = await fetchWinProb(game.gamePk, { state: 'live' }).catch(() => null);
                game.wp = prob?.last || null;
            })
    );
    return { league: league.id, day: today, updatedAt: new Date().toISOString(), games };
};

const fetchLive = (leagueKey = 'lidom') => {
    const key = LEAGUES[leagueKey] ? leagueKey : 'lidom';
    return cached(`pro_live_${key}`, (slate) => ttlForLive(slate)[0], () => loadLive(key), { staleSec: 120 });
};

module.exports = { fetchLive, ttlForLive, liveGame, eventFromLabel };

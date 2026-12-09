// Glosario PRO de «Más»: cada métrica avanzada con su fórmula (la pone la app), su líder y el promedio de la liga
// para la barra. Sale de /v2/pro/players y /v2/pro/team-stats de la misma temporada (mismo caché).
// Al empezar la temporada (menos de 10 juegos por equipo) se usa la anterior completa y se dice.
const { cached } = require('../../utils/cache');
const { fetchPlayers } = require('../players');
const { teamStats, phasesOf } = require('./liga');
const { LEAGUES } = require('../../config/constants');

/** Juegos por equipo desde los que la temporada en curso ya sirve para el glosario */
const MIN_TEAM_GAMES = 10;
/** Calificados: 2 apariciones o 0,4 entradas por juego del equipo (con 50 juegos: 100 AP o 20 IP) */
const PA_PER_GAME = 2;
const OUTS_PER_GAME = 1.2;

const num = (value) => {
    const parsed = typeof value === 'string' ? parseFloat(value) : value;
    return Number.isFinite(parsed) ? parsed : null;
};
const round = (value, digits) => (value === null ? null : Number(value.toFixed(digits)));

// Métricas en el orden en que salen. format: avg (.348, 1.039), pct (4.8 %), dec2 (1.01), dec1 (12.5)
const METRICS = [
    { id: 'ops', group: 'hitting', format: 'avg', value: (h) => num(h.ops), league: (a) => num(a.ops) },
    { id: 'iso', group: 'hitting', format: 'avg', value: (h) => (num(h.slg) !== null && num(h.avg) !== null ? num(h.slg) - num(h.avg) : null), league: (a) => num(a.iso) },
    {
        id: 'babip',
        group: 'hitting',
        format: 'avg',
        value: (h) => {
            const den = h.ab - h.k - h.hr + (h.sf || 0);
            return den > 0 ? (h.h - h.hr) / den : null;
        },
        league: (a) => num(a.babip)
    },
    { id: 'kPct', group: 'hitting', format: 'pct', lower: true, value: (h) => (h.pa ? (h.k / h.pa) * 100 : null), league: (a) => num(a.kPct) },
    { id: 'bbPct', group: 'hitting', format: 'pct', value: (h) => (h.pa ? (h.bb / h.pa) * 100 : null), league: (a) => num(a.bbPct) },
    { id: 'era', group: 'pitching', format: 'dec2', lower: true, value: (p) => num(p.era), league: (a) => num(a.era) },
    {
        id: 'fip',
        group: 'pitching',
        format: 'dec2',
        lower: true,
        value: (p, ctx) => (p.outs && ctx.fip !== null ? (13 * p.hr + 3 * (p.bb + (p.hbp || 0)) - 2 * p.k) / (p.outs / 3) + ctx.fip : null),
        // Con la constante de la liga, el FIP de toda la liga es igual a su EFE
        league: (a) => num(a.era)
    },
    { id: 'whip', group: 'pitching', format: 'dec2', lower: true, value: (p) => num(p.whip), league: (a) => num(a.whip) },
    { id: 'k9', group: 'pitching', format: 'dec1', value: (p) => (p.outs ? (p.k * 27) / p.outs : null), league: (a) => num(a.k9) },
    { id: 'kBb', group: 'pitching', format: 'dec2', value: (p) => (p.bb ? p.k / p.bb : null), league: (a, totals) => (totals?.pitching?.bb ? totals.pitching.k / totals.pitching.bb : null) }
];

const DIGITS = { avg: 3, pct: 1, dec2: 2, dec1: 1 };

/** Tope redondo de la escala de la barra: 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10ⁿ (el primero que lo cubre) */
const niceCeil = (value) => {
    if (!(value > 0)) return 1;
    const power = 10 ** Math.floor(Math.log10(value));
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const step = steps.find((candidate) => candidate * power >= value - 1e-9);
    return Number((step * power).toPrecision(6));
};

/**
 * Líder y promedio de cada métrica (lógica pura, probada en server/tests/pro-mas.test.js).
 * `players`: filas de /v2/pro/players; `averages`, `totals` y `fip`: de /v2/pro/team-stats; `teamGames`: juegos del
 * equipo que más ha jugado (para el mínimo de calificado).
 */
const glossaryFrom = ({ players, teams = {}, averages = {}, totals = null, fip = null, teamGames = 0 }) => {
    const minPa = Math.max(5, Math.floor(teamGames * PA_PER_GAME));
    const minOuts = Math.max(9, Math.floor(teamGames * OUTS_PER_GAME));
    const metrics = METRICS.map((metric) => {
        const line = (row) => (metric.group === 'hitting' ? row.hitting : row.pitching);
        const qualified = players.filter((row) => {
            const stats = line(row);
            if (!stats) return false;
            return metric.group === 'hitting' ? (stats.pa || 0) >= minPa : (stats.outs || 0) >= minOuts;
        });
        let best = null;
        for (const row of qualified) {
            const value = metric.value(line(row), { fip });
            if (value === null || !Number.isFinite(value)) continue;
            const volume = metric.group === 'hitting' ? line(row).pa : line(row).outs;
            const better = !best || (metric.lower ? value < best.value : value > best.value) || (value === best.value && volume > best.volume);
            if (better) best = { row, value, volume };
        }
        const league = metric.league(averages, totals);
        const digits = DIGITS[metric.format];
        const top = best ? (metric.lower ? niceCeil((league ?? best.value) * 1.4) : niceCeil(Math.max(best.value, league ?? 0) * 1.1)) : null;
        const team = best ? teams[String(best.row.teamId)] || null : null;
        return {
            id: metric.id,
            group: metric.group,
            format: metric.format,
            lowerIsBetter: !!metric.lower,
            value: best ? round(best.value, digits) : null,
            // El promedio con un decimal más en K/9 (7.98, no 8.0)
            league: league === null ? null : round(league, metric.format === 'dec1' ? 2 : digits),
            max: top,
            qualified: qualified.length,
            leader: best
                ? {
                      id: best.row.id,
                      name: best.row.name,
                      teamId: best.row.teamId ?? null,
                      abbrev: team?.abbrev ?? null,
                      color: team?.color ?? null,
                      logo: team?.logo ?? null
                  }
                : null
        };
    });
    return { minPa, minOuts, metrics };
};

/** Juegos del equipo que más ha jugado según /teams/stats */
const maxTeamGames = (stats) => stats.teams.reduce((most, entry) => Math.max(most, entry.hitting?.g || 0, entry.pitching?.g || 0), 0);

const loadSeason = async (league, season, phase, primary) => {
    const stats = await teamStats(league, phase.id, season);
    const players = await cached(
        `pro_players_${league}_${season}_${phase.gameType}`,
        (data) => (data.season === data.currentSeason ? 300 : 6 * 3600),
        async () => ({ ...(await fetchPlayers(league, season, { gameType: phase.gameType, primaryType: primary.gameType, last5: true })), phase: phase.id }),
        { staleSec: 3600 }
    );
    return { stats, players };
};

/** Glosario de la liga: la temporada en curso si ya lleva 10 juegos por equipo; si no, la anterior completa */
const leagueGlossary = async (leagueKey) => {
    const league = LEAGUES[leagueKey] ? leagueKey : 'lidom';
    const [primary] = phasesOf(league);
    const current = await teamStats(league, primary.id);
    const currentGames = maxTeamGames(current);
    const season = currentGames >= MIN_TEAM_GAMES ? current.season : current.season - 1;
    const { stats, players } = await loadSeason(league, season, primary, primary);
    const teamGames = maxTeamGames(stats);
    const result = glossaryFrom({ players: players.players || [], teams: players.teams || {}, averages: stats.averages, totals: stats.totals, fip: stats.constants?.fip ?? null, teamGames });
    return {
        league,
        season: stats.season,
        currentSeason: current.season,
        isPreviousSeason: stats.season < current.season,
        phase: primary.id,
        teamGames,
        currentTeamGames: currentGames,
        fip: stats.constants?.fip ?? null,
        ...result
    };
};

module.exports = { glossaryFrom, leagueGlossary, niceCeil, MIN_TEAM_GAMES };

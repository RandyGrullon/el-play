// Fantasy PRO, parte «Fantasy y fanáticos»: el promedio de la liga en cada día SOLO con los puntos del equipo (sin
// pronósticos), para la línea de «Tu temporada» (tu equipo contra el promedio). Es el mismo cálculo de la tabla
// (dayResult con el equipo que cuenta, effectiveEntry) sobre las filas de la temporada; solo salen promedios.
const fans = require('../fantasyFans');
const { cached } = require('../../utils/cache');
const { dayResult, dayStarted, round1 } = require('../fantasyScore');

const MAX_ROWS = 10000;
const BUDGET_MS = 15000;

/**
 * Promedio de los puntos del equipo por día entre quienes tenían equipo (los que solo pronosticaron no cuentan).
 * @param {{ date: string, entry: object }[]} entries filas de la temporada (rowsOf)
 * @param {Map<string, object>} days los días del fantasy ya calculados
 */
const teamDailyOf = (entries, days) => {
    const daily = new Map();
    for (const { date, entry } of entries) {
        const day = days.get(date);
        if (!day || !dayStarted(day)) continue;
        const result = dayResult(day, entry);
        if (!result.lineup.length) continue;
        const item = daily.get(date) || { sum: 0, fans: 0 };
        daily.set(date, { sum: item.sum + result.team, fans: item.fans + 1 });
    }
    return [...daily.entries()].map(([date, item]) => ({ date, average: round1(item.sum / item.fans), fans: item.fans })).sort((a, b) => a.date.localeCompare(b.date));
};

/** GET /v2/pro/fantasy/season-team: 15 s si quedó a medias, 1 min con juegos en vivo, 5 min el resto */
const seasonTeam = (league, today) =>
    cached(
        `pro_fantasy_season_team_${league}_${today}`,
        (value) => (value.partial ? 15 : value.live ? 60 : 300),
        async () => {
            const range = await fans.seasonRange(league, today);
            if (range.start > range.end) return { league, season: range.season, daily: [], live: false, partial: false, updatedAt: new Date().toISOString() };
            const { rows, cut } = await fans.allRows(`fantasy_entries?league=eq.${league}&day=gte.${range.start}&day=lte.${range.end}&select=*&order=day.desc,user_id.asc`, MAX_ROWS);
            const entries = fans.rowsOf(rows).filter((item) => item.userId && item.date >= range.start && item.date <= range.end);
            const dates = [...new Set(entries.map((item) => item.date))].sort((a, b) => b.localeCompare(a));
            const { days, partial, error } = await fans.computeDays(league, dates, { deadline: Date.now() + BUDGET_MS });
            if (error && !days.size) throw error;
            const live = [...days.values()].some((day) => day.games.some((game) => game.state === 'live'));
            return { league, season: range.season, daily: teamDailyOf(entries, days), live, partial: partial || cut, updatedAt: new Date().toISOString() };
        },
        { staleSec: 600 }
    );

module.exports = { teamDailyOf, seasonTeam };

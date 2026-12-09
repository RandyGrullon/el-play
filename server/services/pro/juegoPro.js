const { MLB_API_BASE, TTL, LEAGUES } = require('../../config/constants');
const http = require('../http');
const { getLiveFeed } = require('../liveFeed');
const { cached } = require('../../utils/cache');
const { gameState, lineHalf, scheduleSeries, num, int } = require('../../utils/transformers');

// Extras del modo PRO para un juego (/api/v2/game/:pk/pro): lo que el feed de MLB trae y el detalle del Lite
// (/api/v2/game/:pk) no pasa. Va aparte para que la respuesta que el Lite relee cada 5 s no crezca.
// Con ?since=<atBatIndex> solo van las jugadas desde ese turno (lo demás es chico) y sin la lista de peloteros.
// Regla: lo que MLB no manda queda en null o no sale; nunca se rellena.

const ref = (person) => (person?.id ? { id: person.id, name: person.fullName || '' } : null);

/** Quita las llaves sin dato (null/undefined): los pitcheos sin rastreo quedan casi vacíos */
const compact = (object) => {
    for (const key of Object.keys(object)) {
        if (object[key] === null || object[key] === undefined) delete object[key];
    }
    return object;
};

const seconds = (from, to) => {
    const a = Date.parse(from);
    const b = Date.parse(to);
    return Number.isFinite(a) && Number.isFinite(b) ? (b - a) / 1000 : null;
};

// ---------------------------------------------------------------- Clima, árbitros, estadio

// Dirección del viento hacia donde sopla, en grados: 0 = de home hacia el center, 90 = hacia el lado del right
const WIND_DIRECTIONS = [
    [/^out to lf/i, 'out', 'LF', -45],
    [/^out to cf/i, 'out', 'CF', 0],
    [/^out to rf/i, 'out', 'RF', 45],
    [/^in from lf/i, 'in', 'LF', 135],
    [/^in from cf/i, 'in', 'CF', 180],
    [/^in from rf/i, 'in', 'RF', -135],
    [/^l to r/i, 'cross', null, 90],
    [/^r to l/i, 'cross', null, -90],
    [/^calm|^none/i, 'calm', null, null],
    [/^varies/i, 'varies', null, null]
];

/** "4 mph, In From LF" → { mph: 4, text: 'In From LF', dir: 'in', field: 'LF', deg: 135 } */
const parseWind = (raw) => {
    if (!raw || typeof raw !== 'string') return null;
    const match = raw.match(/^\s*(\d+)\s*mph,?\s*(.*?)\.?\s*$/i);
    if (!match) return { mph: null, text: raw, dir: null, field: null, deg: null };
    const mph = Number(match[1]);
    const text = match[2] || '';
    const found = WIND_DIRECTIONS.find(([pattern]) => pattern.test(text));
    if (mph === 0) return { mph, text, dir: 'calm', field: null, deg: null };
    return { mph, text, dir: found ? found[1] : null, field: found ? found[2] : null, deg: found ? found[3] : null };
};

const weatherOf = (weather) => {
    if (!weather || (!weather.condition && !weather.temp && !weather.wind)) return null;
    const tempF = int(weather.temp);
    return {
        condition: weather.condition || null,
        tempF,
        tempC: tempF === null ? null : Math.round(((tempF - 32) * 5) / 9),
        wind: parseWind(weather.wind)
    };
};

const fieldOf = (venue) => {
    const info = venue?.fieldInfo;
    if (!info) return null;
    return {
        capacity: int(info.capacity),
        leftLine: int(info.leftLine),
        leftCenter: int(info.leftCenter),
        center: int(info.center),
        rightCenter: int(info.rightCenter),
        rightLine: int(info.rightLine),
        turf: info.turfType || null,
        roof: info.roofType || null
    };
};

const pairOf = (source, map) => (source && (source.away || source.home) ? { away: map(source.away || {}), home: map(source.home || {}) } : null);

// ---------------------------------------------------------------- Pitcheos y jugadas

const pitchPro = (event, t0) => {
    const data = event.pitchData || {};
    const c = data.coordinates || {};
    const breaks = data.breaks || {};
    const review = event.reviewDetails;
    const t = seconds(t0, event.startTime);
    return compact({
        n: event.pitchNumber ?? null,
        end: num(data.endSpeed, 1),
        ext: num(data.extension, 2),
        pt: num(data.plateTime, 3),
        ivb: num(breaks.breakVerticalInduced, 1),
        hb: num(breaks.breakHorizontal, 1),
        sd: int(breaks.spinDirection),
        pfxX: num(c.pfxX, 2),
        pfxZ: num(c.pfxZ, 2),
        x0: num(c.x0, 3),
        z0: num(c.z0, 3),
        vx0: num(c.vX0, 2),
        vy0: num(c.vY0, 2),
        vz0: num(c.vZ0, 2),
        ax: num(c.aX, 2),
        ay: num(c.aY, 2),
        az: num(c.aZ, 2),
        t: t === null ? null : Math.round(t * 10) / 10,
        // Reto ABS (reviewType MJ) u otra revisión sobre este pitcheo
        rev: review ? { type: review.reviewType || null, over: !!review.isOverturned, team: review.challengeTeamId ?? null, player: review.player?.id ?? null } : null
    });
};

const SKIP_EVENTS = new Set(['game_advisory']);

/**
 * Las jugadas en formato PRO. `pitchers` lleva el lanzador vigente de cada lado para saber a quién
 * reemplaza un cambio de lanzador (MLB solo manda quién entra).
 */
const playsPro = (allPlays, t0) => {
    const pitchers = { away: null, home: null };
    return allPlays.map((play, index) => {
        const about = play.about || {};
        const fielding = about.isTopInning ? 'home' : 'away';
        const events = play.playEvents || [];
        let before = 0;
        const actions = [];
        const pitches = [];
        let loc = null;
        for (const event of events) {
            if (event.isPitch) {
                pitches.push(pitchPro(event, t0));
                before += 1;
                if (event.hitData?.location) loc = int(event.hitData.location);
                continue;
            }
            const type = event.details?.eventType;
            if (!type || SKIP_EVENTS.has(type)) continue;
            const action = compact({
                k: before,
                type,
                desc: event.details.description || null,
                player: event.player?.id ?? null,
                pos: event.position?.abbreviation || null,
                out: event.details.isOut ? true : null,
                t: (() => {
                    const value = seconds(t0, event.startTime);
                    return value === null ? null : Math.round(value);
                })()
            });
            if (type === 'pitching_substitution') {
                action.replaced = pitchers[fielding];
                pitchers[fielding] = event.player?.id ?? pitchers[fielding];
            } else if (event.replacedPlayer?.id) {
                action.replaced = event.replacedPlayer.id;
            }
            actions.push(action);
        }
        if (play.matchup?.pitcher?.id) pitchers[fielding] = play.matchup.pitcher.id;

        const runners = (play.runners || []).map((runner) => {
            const movement = runner.movement || {};
            const details = runner.details || {};
            return compact({
                id: details.runner?.id ?? null,
                from: movement.start || null,
                to: movement.end || null,
                out: movement.isOut ? true : null,
                outBase: movement.outBase || null,
                outNum: movement.outNumber ?? null,
                event: details.eventType || null,
                reason: details.movementReason || null,
                scored: details.isScoringEvent ? true : null,
                earned: details.isScoringEvent ? !!details.earned : null,
                rbi: details.rbi ? true : null,
                pitcher: details.responsiblePitcher?.id ?? null,
                // Quién intervino en la jugada: posición (1-9) y crédito (f_putout, f_assist, f_fielded_ball…)
                credits: (runner.credits || []).length
                    ? runner.credits.map((credit) => ({ id: credit.player?.id ?? null, pos: int(credit.position?.code), c: credit.credit || null }))
                    : null
            });
        });

        const review = play.reviewDetails;
        return compact({
            i: about.atBatIndex ?? index,
            ci: about.captivatingIndex ?? null,
            start: about.startTime || null,
            end: about.endTime || null,
            loc,
            runners,
            pitches,
            actions,
            review: review ? { type: review.reviewType || null, over: !!review.isOverturned, team: review.challengeTeamId ?? null, player: review.player?.id ?? null } : null
        });
    });
};

// ---------------------------------------------------------------- Box PRO

// Game Score v2 (Tango): es el que publica MLB en boxscore.topPerformers (igual en 5 de 5 juegos de LIDOM revisados)
const gameScore = (s) =>
    typeof s.outs === 'number' ? 40 + 2 * s.outs + (s.strikeOuts ?? 0) - 2 * (s.baseOnBalls ?? 0) - 2 * (s.hits ?? 0) - 3 * (s.runs ?? 0) - 6 * (s.homeRuns ?? 0) : null;

/** «5-for-16.» → { h: 5, ab: 16 } */
const parseRisp = (value) => {
    const match = String(value || '').match(/(\d+)-for-(\d+)/);
    return match ? { h: Number(match[1]), ab: Number(match[2]) } : null;
};

const inningsByPitcher = (allPlays) => {
    const map = new Map();
    for (const play of allPlays) {
        const id = play.matchup?.pitcher?.id;
        const inning = play.about?.inning;
        if (!id || !inning) continue;
        const range = map.get(id);
        if (!range) map.set(id, [inning, inning]);
        else range[1] = Math.max(range[1], inning);
    }
    return map;
};

const boxTeamPro = (source = {}, people, innings) => {
    const players = source.players || {};
    const get = (id) => players[`ID${id}`];
    const hand = (id, key) => people[`ID${id}`]?.[key]?.code || null;

    const batters = (source.batters || [])
        .map(get)
        .filter((p) => p && p.battingOrder && p.stats?.batting && Object.keys(p.stats.batting).length > 0)
        .map((p) => {
            const s = p.stats.batting;
            const season = p.seasonStats?.batting || {};
            return {
                id: p.person.id,
                order: int(p.battingOrder),
                pos: (p.allPositions || []).map((position) => position.abbreviation).join('-') || p.position?.abbreviation || '',
                number: p.jerseyNumber || null,
                // Letra de la nota de emergente («a» de «a-»), ver `notes`
                note: s.note ? s.note.replace(/-$/, '') : null,
                pa: s.plateAppearances ?? null,
                d: s.doubles ?? 0,
                t: s.triples ?? 0,
                sb: s.stolenBases ?? 0,
                cs: s.caughtStealing ?? 0,
                hbp: s.hitByPitch ?? 0,
                sf: s.sacFlies ?? 0,
                sh: s.sacBunts ?? 0,
                ibb: s.intentionalWalks ?? 0,
                gidp: s.groundIntoDoublePlay ?? 0,
                tb: s.totalBases ?? null,
                lob: s.leftOnBase ?? 0,
                season: { avg: season.avg ?? null, obp: season.obp ?? null, slg: season.slg ?? null, ops: season.ops ?? null, hr: season.homeRuns ?? null, rbi: season.rbi ?? null, sb: season.stolenBases ?? null }
            };
        });

    const pitcherSeason = (season = {}) => ({
        w: season.wins ?? null,
        l: season.losses ?? null,
        sv: season.saves ?? null,
        hld: season.holds ?? null,
        era: season.era ?? null,
        whip: season.whip ?? null,
        ip: season.inningsPitched ?? null,
        g: season.gamesPitched ?? null,
        k9: season.strikeoutsPer9Inn ?? null,
        bb9: season.walksPer9Inn ?? null
    });

    const pitchers = (source.pitchers || [])
        .map(get)
        .filter((p) => p && p.stats?.pitching && Object.keys(p.stats.pitching).length > 0)
        .map((p, index) => {
            const s = p.stats.pitching;
            return {
                id: p.person.id,
                number: p.jerseyNumber || null,
                throws: hand(p.person.id, 'pitchHand'),
                starter: index === 0,
                inn: innings.get(p.person.id) || null,
                bf: s.battersFaced ?? null,
                outs: s.outs ?? null,
                go: s.groundOuts ?? null,
                ao: s.airOuts ?? null,
                np: s.numberOfPitches ?? s.pitchesThrown ?? null,
                st: s.strikes ?? null,
                b: s.balls ?? null,
                ir: s.inheritedRunners ?? 0,
                irs: s.inheritedRunnersScored ?? 0,
                hld: s.holds ?? 0,
                bs: s.blownSaves ?? 0,
                wp: s.wildPitches ?? 0,
                bk: s.balks ?? 0,
                pk: s.pickoffs ?? 0,
                hbp: s.hitBatsmen ?? 0,
                gs: gameScore(s),
                season: pitcherSeason(p.seasonStats?.pitching)
            };
        });

    // Bullpen: los lanzadores que aún no han lanzado (MLB los quita de la lista cuando entran)
    const bullpen = (source.bullpen || [])
        .map(get)
        .filter(Boolean)
        .map((p) => ({ id: p.person.id, number: p.jerseyNumber || null, throws: hand(p.person.id, 'pitchHand'), season: pitcherSeason(p.seasonStats?.pitching) }));

    const bench = (source.bench || [])
        .map(get)
        .filter(Boolean)
        .map((p) => {
            const season = p.seasonStats?.batting || {};
            return {
                id: p.person.id,
                number: p.jerseyNumber || null,
                pos: p.position?.abbreviation || null,
                bats: hand(p.person.id, 'batSide'),
                season: { avg: season.avg ?? null, obp: season.obp ?? null, slg: season.slg ?? null, ops: season.ops ?? null, hr: season.homeRuns ?? null, ab: season.atBats ?? null }
            };
        });

    const info = (source.info || []).map((block) => ({ title: block.title || '', fields: (block.fieldList || []).map((field) => ({ label: field.label || '', value: field.value ?? null })) }));
    const field = (label) => info.flatMap((block) => block.fields).find((item) => item.label === label)?.value ?? null;
    const batting = source.teamStats?.batting || {};

    return {
        batters,
        pitchers,
        bullpen,
        bench,
        // Notas de emergentes: [{ label: 'a', value: 'Struck out for Made in the 8th.' }]
        notes: (source.note || []).map((note) => ({ label: note.label || '', value: note.value || '' })),
        // Notas del equipo por bloque (BATTING, BASERUNNING, FIELDING), en inglés como las manda MLB
        info,
        totals: {
            d: batting.doubles ?? null,
            t: batting.triples ?? null,
            sb: batting.stolenBases ?? null,
            cs: batting.caughtStealing ?? null,
            hbp: batting.hitByPitch ?? null,
            sf: batting.sacFlies ?? null,
            tb: batting.totalBases ?? null,
            gidp: batting.groundIntoDoublePlay ?? null,
            obp: batting.obp ?? null,
            slg: batting.slg ?? null,
            ops: batting.ops ?? null,
            risp: parseRisp(field('Team RISP')),
            lob: int(String(field('Team LOB') || '').replace(/\D/g, '')) ?? batting.leftOnBase ?? null
        }
    };
};

// ---------------------------------------------------------------- Ritmo y récords del juego

/**
 * Segundos promedio entre pitcheos seguidos de cada lanzador dentro del mismo turno. Cualquier acción en medio
 * (visita, pickoff, tiempo pedido) corta la cuenta y no se toman huecos de más de 60 s.
 */
const paceOf = (allPlays) => {
    const totals = new Map();
    for (const play of allPlays) {
        const id = play.matchup?.pitcher?.id;
        if (!id) continue;
        let last = null;
        for (const event of play.playEvents || []) {
            if (!event.isPitch) {
                last = null;
                continue;
            }
            const gap = last ? seconds(last, event.startTime) : null;
            if (gap !== null && gap > 0 && gap <= 60) {
                const entry = totals.get(id) || { sum: 0, n: 0 };
                entry.sum += gap;
                entry.n += 1;
                totals.set(id, entry);
            }
            last = event.startTime;
        }
    }
    return [...totals].map(([id, { sum, n }]) => ({ id, sec: Math.round((sum / n) * 10) / 10, n }));
};

const recordsOf = (allPlays) => {
    let fastest = null;
    let hardest = null;
    let longest = null;
    let longestPA = null;
    allPlays.forEach((play, index) => {
        const i = play.about?.atBatIndex ?? index;
        const pitches = (play.playEvents || []).filter((event) => event.isPitch);
        if (play.about?.isComplete && (!longestPA || pitches.length > longestPA.pitches)) {
            longestPA = { pitches: pitches.length, batter: play.matchup?.batter?.id ?? null, pitcher: play.matchup?.pitcher?.id ?? null, i };
        }
        for (const event of pitches) {
            const mph = num(event.pitchData?.startSpeed, 1);
            if (mph !== null && (!fastest || mph > fastest.mph)) {
                fastest = { mph, pitcher: play.matchup?.pitcher?.id ?? null, type: event.details?.type?.code || null, i, n: event.pitchNumber ?? null };
            }
            const hit = event.hitData;
            if (!hit) continue;
            const ev = num(hit.launchSpeed, 1);
            const dist = int(hit.totalDistance);
            const base = { batter: play.matchup?.batter?.id ?? null, event: play.result?.eventType || null, i };
            if (ev !== null && (!hardest || ev > hardest.ev)) hardest = { ev, la: num(hit.launchAngle, 0), dist, ...base };
            if (dist !== null && (!longest || dist > longest.dist)) longest = { dist, ev, ...base };
        }
    });
    return { fastest, hardest, longest, longestPA };
};

// ---------------------------------------------------------------- Documento completo

const playersOf = (gameData, boxscore) => {
    const jersey = new Map();
    const team = new Map();
    for (const side of ['away', 'home']) {
        const source = boxscore.teams?.[side];
        for (const player of Object.values(source?.players || {})) {
            if (!player?.person?.id) continue;
            jersey.set(player.person.id, player.jerseyNumber || null);
            team.set(player.person.id, source.team?.id ?? null);
        }
    }
    const result = {};
    for (const person of Object.values(gameData.players || {})) {
        if (!person?.id) continue;
        result[person.id] = {
            id: person.id,
            name: person.fullName || '',
            short: person.boxscoreName || person.lastName || person.fullName || '',
            first: person.useName || person.firstName || null,
            last: person.useLastName || person.lastName || null,
            number: jersey.get(person.id) ?? person.primaryNumber ?? null,
            teamId: team.get(person.id) ?? null,
            pos: person.primaryPosition?.abbreviation || null,
            bats: person.batSide?.code || null,
            throws: person.pitchHand?.code || null,
            age: person.currentAge ?? null,
            country: person.birthCountry || null,
            city: person.birthCity || null,
            height: person.height || null,
            weight: person.weight ?? null,
            debut: person.mlbDebutDate || null
        };
    }
    return result;
};

/** Duelo actual: cuántas veces se han visto hoy y cuántas veces va el lanzador por el orden */
const currentOf = (allPlays, currentPlay, state) => {
    if (state !== 'live' || !currentPlay?.matchup?.batter?.id) return null;
    const i = currentPlay.about?.atBatIndex ?? null;
    const batterId = currentPlay.matchup.batter.id;
    const pitcherId = currentPlay.matchup.pitcher?.id ?? null;
    const before = allPlays.filter((play) => play.about?.isComplete && (i === null || (play.about?.atBatIndex ?? -1) < i));
    const faced = before.filter((play) => play.matchup?.batter?.id === batterId && play.matchup?.pitcher?.id === pitcherId).length;
    const battersFaced = before.filter((play) => play.matchup?.pitcher?.id === pitcherId).length;
    return {
        i,
        batter: batterId,
        pitcher: pitcherId,
        // Rótulos de MLB: batter «vs_RHP», pitcher «vs_LHB», menOnBase «RISP» | «Men_On» | «Empty»
        splits: currentPlay.matchup.splits && Object.keys(currentPlay.matchup.splits).length ? currentPlay.matchup.splits : null,
        faced,
        tto: Math.floor(battersFaced / 9) + 1
    };
};

/** Feed crudo de MLB → extras PRO completos (todas las jugadas y la lista de peloteros). */
const transformGamePro = (feed) => {
    if (!feed || !feed.gameData || !feed.liveData) throw new Error('Invalid Game Data received from MLB API');
    const { gameData, liveData } = feed;
    const linescore = liveData.linescore || {};
    const boxscore = liveData.boxscore || { teams: {} };
    const allPlays = liveData.plays?.allPlays || [];
    const state = gameState(gameData.status);
    const t0 = allPlays.find((play) => play.about?.startTime)?.about.startTime || null;
    const info = gameData.gameInfo || {};
    const flags = gameData.flags || {};
    const offense = linescore.offense || {};
    const defense = linescore.defense || {};

    const pitchEvents = allPlays.flatMap((play) => (play.playEvents || []).filter((event) => event.isPitch));
    const firstZone = pitchEvents.find((event) => event.pitchData?.strikeZoneWidth)?.pitchData;
    const innings = inningsByPitcher(allPlays);
    const people = gameData.players || {};

    return {
        gamePk: gameData.game?.pk ?? null,
        state,
        detailedState: gameData.status?.detailedState || '',
        reason: gameData.status?.reason || null,
        updatedAt: feed.metaData?.timeStamp || null,
        // Rastreo: «E» con rastreo, «Y» sin rastreo. Los conteos dicen cuánto ha llegado de verdad (en vivo llega tarde)
        tracking: {
            type: gameData.game?.gamedayType || null,
            pitches: pitchEvents.length,
            speed: pitchEvents.filter((event) => typeof event.pitchData?.startSpeed === 'number').length,
            breaks: pitchEvents.filter((event) => typeof event.pitchData?.breaks?.breakVerticalInduced === 'number').length
        },
        zoneSize: firstZone ? { width: num(firstZone.strikeZoneWidth, 1), depth: num(firstZone.strikeZoneDepth, 1) } : null,
        t0,
        game: {
            doubleHeader: gameData.game?.doubleHeader === 'Y' || gameData.game?.doubleHeader === 'S' ? gameData.game.doubleHeader : null,
            gameNumber: int(gameData.game?.gameNumber),
            dayNight: gameData.datetime?.dayNight || null,
            firstPitch: info.firstPitch || null,
            durationMin: int(info.gameDurationMinutes),
            delayMin: int(info.delayDurationMinutes),
            venue: { id: gameData.venue?.id ?? null, name: gameData.venue?.name || '', field: fieldOf(gameData.venue) },
            weather: weatherOf(gameData.weather),
            officials: (boxscore.officials || []).filter((item) => item.official?.id).map((item) => ({ type: item.officialType || '', id: item.official.id, name: item.official.fullName || '' }))
        },
        // No-hit o juego perfecto en curso. MLB también manda away/homeTeamNoHitter, pero no se pudo verificar a qué
        // equipo se refieren: quién lo lanza se sabe por los hits de `totals`
        flags: { noHitter: !!flags.noHitter, perfectGame: !!flags.perfectGame },
        // Retos ABS (desde 2026 en LIDOM): acertados, fallados y restantes por equipo
        abs: gameData.absChallenges ? pairOf(gameData.absChallenges, (side) => ({ ok: side.usedSuccessful ?? 0, fail: side.usedFailed ?? 0, left: side.remaining ?? null })) : null,
        // Retos de repetición del mánager y visitas al montículo
        review: pairOf(gameData.review, (side) => ({ used: side.used ?? 0, left: side.remaining ?? null })),
        moundVisits: pairOf(gameData.moundVisits, (side) => ({ used: side.used ?? 0, left: side.remaining ?? null })),
        linescore: (linescore.innings || []).map((inning) => ({ n: inning.num, away: lineHalf(inning.away), home: lineHalf(inning.home) })),
        totals: state !== 'preview' && linescore.teams ? { away: lineHalf(linescore.teams.away), home: lineHalf(linescore.teams.home) } : null,
        offense:
            state === 'live'
                ? { batter: ref(offense.batter), onDeck: ref(offense.onDeck), inHole: ref(offense.inHole), first: ref(offense.first), second: ref(offense.second), third: ref(offense.third), teamId: offense.team?.id ?? null }
                : null,
        defense:
            state === 'live' && defense.pitcher
                ? {
                    teamId: defense.team?.id ?? null,
                    pitcher: ref(defense.pitcher),
                    catcher: ref(defense.catcher),
                    first: ref(defense.first),
                    second: ref(defense.second),
                    third: ref(defense.third),
                    shortstop: ref(defense.shortstop),
                    left: ref(defense.left),
                    center: ref(defense.center),
                    right: ref(defense.right)
                }
                : null,
        current: currentOf(allPlays, liveData.plays?.currentPlay, state),
        box: { away: boxTeamPro(boxscore.teams?.away, people, innings), home: boxTeamPro(boxscore.teams?.home, people, innings) },
        // Notas generales del box (WP, HBP, reloj de pitcheo, ABS, árbitros, T…), en inglés como las manda MLB
        notes: (boxscore.info || []).filter((item) => item.label).map((item) => ({ label: item.label, value: item.value ?? null })),
        // Figuras de MLB con su gameScore (v2): type starter | reliever | hitter
        topPerformers: (boxscore.topPerformers || [])
            .filter((item) => item.player?.person?.id)
            .map((item) => {
                const id = item.player.person.id;
                const teamId = ['away', 'home'].map((side) => boxscore.teams?.[side]).find((team) => team?.players?.[`ID${id}`])?.team?.id ?? null;
                const stats = item.player.stats || {};
                return {
                    type: item.type || null,
                    id,
                    teamId,
                    name: item.player.person.fullName || '',
                    gameScore: item.gameScore ?? null,
                    summary: (item.type === 'hitter' ? stats.batting?.summary : stats.pitching?.summary) || null
                };
            }),
        pace: paceOf(allPlays),
        records: recordsOf(allPlays),
        total: allPlays.length,
        plays: playsPro(allPlays, t0),
        players: playersOf(gameData, boxscore)
    };
};

// ---------------------------------------------------------------- Calendario del juego (serie, número de juego)

// El feed no trae la serie ni «juego N de M»: se piden al calendario de ese juego (una llamada chica, en caché)
const fetchGameSchedule = (gamePk, final) =>
    cached(
        `pro_sched_${gamePk}`,
        final ? 6 * 3600 : 600,
        async () => {
            const data = await http.mlbGet(`${MLB_API_BASE}/schedule`, { gamePk, hydrate: 'seriesStatus' });
            const game = (data?.dates || []).flatMap((date) => date.games || []).find((item) => String(item.gamePk) === String(gamePk));
            if (!game) return null;
            return {
                gameType: game.gameType || null,
                description: game.seriesDescription || null,
                seriesGameNumber: int(game.seriesGameNumber),
                gamesInSeries: int(game.gamesInSeries),
                ifNecessary: game.ifNecessary === 'Y',
                series: scheduleSeries(game)
            };
        },
        { staleSec: 3600 }
    ).catch(() => null);

// ---------------------------------------------------------------- Ritmo de la liga (para comparar la duración)

/** «03:17:10» → segundos */
const clockSeconds = (value) => {
    const parts = String(value || '').split(':').map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null;
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
};

/** Promedios de la liga en la temporada (/gamePace): «Duró 3:33 (liga 3:17)». En caché 6 h. */
const fetchLeaguePace = (leagueKey, season) => {
    const league = LEAGUES[leagueKey] || LEAGUES.lidom;
    if (!season) return Promise.resolve(null);
    return cached(
        `pro_pace_${league.id}_${season}`,
        6 * 3600,
        async () => {
            const data = await http.mlbGet(`${MLB_API_BASE}/gamePace`, { season, sportId: league.sportId, leagueIds: league.leagueId });
            const row = (data?.leagues || []).find((item) => item.league?.id === league.leagueId);
            if (!row || !row.totalGames) return null;
            const perGame = clockSeconds(row.timePerGame);
            return {
                season: Number(season),
                games: row.totalGames,
                minutesPerGame: perGame === null ? null : Math.round(perGame / 60),
                secondsPerPitch: clockSeconds(row.timePerPitch),
                pitchesPerGame: num(row.pitchesPerGame, 1),
                runsPerGame: num(row.runsPerGame, 2),
                pitchersPerGame: num(row.pitchersPerGame, 1)
            };
        },
        { staleSec: 3600 }
    ).catch(() => null);
};

const leagueKeyOf = (gameData) => {
    const id = gameData?.teams?.home?.league?.id ?? gameData?.teams?.away?.league?.id;
    return Object.values(LEAGUES).find((league) => league.leagueId === id)?.id || 'lidom';
};

// La transformación se reutiliza mientras el documento no cambie
const transformed = new Map(); // gamePk -> { version, data }

/**
 * Extras PRO del juego. Reusa el feed que ya está en memoria si se revisó hace menos de 3 s
 * (el Lite lo relee cada 5 s), así no se duplican las llamadas a MLB.
 */
const fetchGamePro = async (gamePk) => {
    const key = String(gamePk);
    const { doc, version } = await getLiveFeed(key, { maxAgeMs: TTL.GAME_LIVE[0] * 1000 });
    const previous = transformed.get(key);
    let data = previous && previous.version === version ? previous.data : null;
    if (!data) {
        data = transformGamePro(doc);
        if (!data.gamePk) throw Object.assign(new Error(`game ${gamePk} not found`), { response: { status: 404 } });
        transformed.set(key, { version, data });
        if (transformed.size > 30) transformed.delete(transformed.keys().next().value);
    }
    const [schedule, leaguePace] = await Promise.all([
        fetchGameSchedule(key, data.state === 'final'),
        fetchLeaguePace(leagueKeyOf(doc.gameData), doc.gameData?.game?.season)
    ]);
    return { ...data, schedule, leaguePace, date: doc.gameData?.datetime?.dateTime || null };
};

/** Recorta la respuesta a las jugadas con índice >= since (sin la lista de peloteros, que no cambia). */
const sliceSince = (data, since) => {
    if (since === null || since === undefined) return { ...data, since: null };
    const { players, ...rest } = data; // eslint-disable-line no-unused-vars
    return { ...rest, since, plays: data.plays.filter((play) => play.i >= since) };
};

const resetGamePro = () => transformed.clear();

module.exports = { transformGamePro, fetchGamePro, sliceSince, parseWind, gameScore, resetGamePro };

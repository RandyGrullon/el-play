// Datos simulados con la misma forma que MLB StatsAPI (MLB_MOCK=1).
// Sirve para desarrollar sin red o donde statsapi.mlb.com está bloqueado: el juego "en vivo" avanza
// un pitcheo cada PITCH_MS, así se ve la zona de strike, el conteo y el marcador cambiar.
// Todos los nombres de jugadores son inventados.

const PITCH_MS = Number(process.env.MLB_MOCK_PITCH_MS || 6000);
const BOOT = Date.now();

// Juego detenido: con MLB_MOCK_DELAY el juego en vivo de hoy queda «Delayed: …» como lo manda MLB (abstractGameState
// sigue «Live») y congelado donde arrancó, sin pitcheos nuevos, para ver en la app el aviso y la lluvia. Valores: rain,
// wet, lightning, weather, fog, power, other, o el texto entero ("Delayed Start: Rain"). Ejemplo en PowerShell:
//   $env:MLB_MOCK_DELAY='rain'; npm run dev:mock        (bash: MLB_MOCK_DELAY=rain npm run dev:mock)
const DELAYS = { rain: 'Delayed: Rain', wet: 'Delayed: Wet Grounds', lightning: 'Delayed: Lightning', weather: 'Delayed: Weather', fog: 'Delayed: Fog', power: 'Delayed: Power', other: 'Delayed: Other' };
const delayState = () => {
    const value = String(process.env.MLB_MOCK_DELAY || '').trim();
    if (!value || value === '0') return null;
    if (/^delayed/i.test(value)) return value;
    return DELAYS[value.toLowerCase()] || `Delayed: ${value}`;
};
const DAY = 86400000;

const TEAMS = {
    667: { name: 'Águilas Cibaeñas', teamName: 'Águilas', abbreviation: 'AGU', venue: 'Estadio Cibao' },
    668: { name: 'Toros del Este', teamName: 'Toros', abbreviation: 'TOR', venue: 'Estadio Francisco A. Micheli' },
    669: { name: 'Estrellas Orientales', teamName: 'Estrellas', abbreviation: 'EST', venue: 'Estadio Tetelo Vargas' },
    670: { name: 'Gigantes del Cibao', teamName: 'Gigantes', abbreviation: 'GIG', venue: 'Estadio Julián Javier' },
    671: { name: 'Leones del Escogido', teamName: 'Leones', abbreviation: 'ESC', venue: 'Estadio Quisqueya' },
    672: { name: 'Tigres del Licey', teamName: 'Tigres', abbreviation: 'LIC', venue: 'Estadio Quisqueya' }
};
const TEAM_IDS = Object.keys(TEAMS).map(Number);

const FIRST = ['Yeuris', 'Wandel', 'Kelvin', 'Ronny', 'Emilio', 'Darío', 'Franmil', 'Jeison', 'Yunior', 'Héctor', 'Anyelo', 'Dionis', 'Robelis', 'Edwar', 'Joel', 'Maikel', 'Nelson', 'Starlyn', 'Ariel', 'Wilkin'];
const LAST = ['Peña', 'Rosario', 'Mejía', 'Castillo', 'Batista', 'Tavárez', 'Guzmán', 'Almonte', 'Santana', 'Mercedes', 'Valdez', 'Abreu', 'Frías', 'Paulino', 'Ventura', 'Rijo', 'Núñez', 'Féliz', 'Brito', 'Morillo', 'Lantigua', 'Durán', 'Tejeda', 'Ogando', 'Hiciano', 'Matos'];
const POSITIONS = ['CF', 'SS', '2B', '1B', 'DH', '3B', 'RF', 'LF', 'C'];
const PITCH_TYPES = {
    FF: ['Four-Seam Fastball', 93, 97], SI: ['Sinker', 91, 95], FC: ['Cutter', 87, 91], SL: ['Slider', 83, 88],
    ST: ['Sweeper', 80, 85], CH: ['Changeup', 84, 88], CU: ['Curveball', 77, 82], FS: ['Splitter', 85, 89]
};

// Movimiento típico por tipo (pulgadas): quiebre vertical inducido y horizontal hacia el lado del brazo
const MOVEMENT = {
    FF: [[14, 19], [5, 10]], SI: [[6, 11], [13, 17]], FC: [[7, 11], [-4, -1]], SL: [[0, 4], [-7, -3]],
    ST: [[-1, 3], [-16, -10]], CH: [[5, 10], [12, 16]], CU: [[-15, -10], [-10, -6]], FS: [[2, 6], [9, 13]]
};
// Medidas de los parques como las tiene MLB (Micheli y Julián Javier solo traen la capacidad)
const VENUES = {
    'Estadio Cibao': { id: 2735, fieldInfo: { capacity: 18077, turfType: 'Grass', roofType: 'Open', leftLine: 335, center: 385, rightLine: 335 } },
    'Estadio Francisco A. Micheli': { id: 2766, fieldInfo: { capacity: 10000, turfType: 'Grass', roofType: 'Open' } },
    'Estadio Tetelo Vargas': { id: 2760, fieldInfo: { capacity: 8000, turfType: 'Grass', roofType: 'Open', leftLine: 330, center: 385, rightLine: 330 } },
    'Estadio Julián Javier': { id: 2767, fieldInfo: { capacity: 12000, turfType: 'Grass', roofType: 'Open' } },
    'Estadio Quisqueya': { id: 3049, fieldInfo: { capacity: 25000, turfType: 'Grass', roofType: 'Open', leftLine: 335, center: 411, rightLine: 335 } }
};
const WINDS = ['Out To CF', 'In From LF', 'L To R', 'R To L', 'Out To RF', 'In From CF', 'Out To LF', 'In From RF'];
const UMPIRES = ['Ramón Figueroa', 'Julio Sosa', 'Andrés Liriano', 'Pedro Encarnación', 'Miguel Cuevas', 'Luis Polanco'];
const COUNTRIES = [
    ['Dominican Republic', 'San Pedro de Macorís'], ['Dominican Republic', 'Santo Domingo'], ['Dominican Republic', 'Santiago'],
    ['Dominican Republic', 'La Romana'], ['USA', 'Miami'], ['Venezuela', 'Maracay'], ['Cuba', 'La Habana']
];
const FIELD_POS = { 'left field': '7', 'center field': '8', 'right field': '9' };
const POS_CODE = { P: '1', C: '2', '1B': '3', '2B': '4', '3B': '5', SS: '6', LF: '7', CF: '8', RF: '9' };
const BASES = ['1B', '2B', '3B'];

/** Ficha inventada pero estable de cada pelotero simulado */
const bio = (player) => {
    const [country, city] = COUNTRIES[player.id % COUNTRIES.length];
    return {
        primaryNumber: String((player.id % 90) + 1),
        currentAge: 22 + (player.id % 14),
        birthCountry: country,
        birthCity: city,
        height: `6' ${player.id % 4}"`,
        weight: 180 + (player.id % 40),
        primaryPosition: { code: POS_CODE[player.pos] || '10', abbreviation: player.pos }
    };
};

const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};
const pick = (random, list) => list[Math.floor(random() * list.length)];
const between = (random, min, max) => min + random() * (max - min);
const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

// ------------------------------------------------------------------ Plantillas

const rosterCache = new Map();
const roster = (teamId) => {
    if (rosterCache.has(teamId)) return rosterCache.get(teamId);
    const random = rng(teamId * 7919);
    const person = (index, extra) => {
        const first = pick(random, FIRST);
        const last = pick(random, LAST);
        return { id: teamId * 1000 + index, fullName: `${first} ${last}`, lastName: last, boxscoreName: last, ...extra };
    };
    const hitters = POSITIONS.map((pos, index) =>
        person(index + 1, { pos, bats: random() < 0.35 ? 'L' : random() < 0.1 ? 'S' : 'R', avg: round(between(random, 0.21, 0.33), 3), power: random() })
    );
    const pitchers = [0, 1, 2, 3].map((index) => {
        const types = Object.keys(PITCH_TYPES).sort(() => random() - 0.5).slice(0, 3 + Math.floor(random() * 2));
        if (!types.includes('FF') && !types.includes('SI')) types[0] = 'FF';
        return person(50 + index, {
            pos: 'P',
            throws: random() < 0.3 ? 'L' : 'R',
            arsenal: types,
            era: round(between(random, 1.9, 5.4), 2),
            wins: Math.floor(between(random, 0, 6)),
            losses: Math.floor(between(random, 0, 5)),
            saves: index === 3 ? Math.floor(between(random, 2, 12)) : 0
        });
    });
    // Banca: tres de reserva (se sacan después de los lanzadores para no cambiar a los de siempre)
    const bench = ['C', 'IF', 'OF'].map((pos, index) => person(80 + index, { pos, bats: random() < 0.35 ? 'L' : 'R', avg: round(between(random, 0.19, 0.29), 3).toFixed(3).replace(/^0/, ''), hr: Math.floor(between(random, 0, 4)) }));
    // Dos abridores más y un relevista (también después, por lo mismo): rotación de cuatro (50, 51, 54, 55), relevistas
    // 52 y 56 y el cerrador 53
    const more = [0, 1, 2].map((index) => {
        const types = Object.keys(PITCH_TYPES).sort(() => random() - 0.5).slice(0, 3 + Math.floor(random() * 2));
        if (!types.includes('FF') && !types.includes('SI')) types[0] = 'FF';
        return person(54 + index, {
            pos: 'P',
            throws: random() < 0.3 ? 'L' : 'R',
            arsenal: types,
            era: round(between(random, 2.4, 5.8), 2),
            wins: Math.floor(between(random, 0, 5)),
            losses: Math.floor(between(random, 0, 5)),
            saves: 0,
            rotation: index < 2
        });
    });
    const value = { hitters, pitchers: [...pitchers, ...more], bench };
    rosterCache.set(teamId, value);
    return value;
};

// El abridor de cada juego rota entre cuatro (el que abrió descansa los días siguientes) y el segundo juego de una doble
// cartelera lo abre otro. Orden del juego: abridor, los dos relevistas y el cerrador (así los usa la simulación); los
// otros abridores no lanzan.
const staffOf = (teamId, slot) => {
    const p = roster(teamId).pitchers;
    const rotation = [p[0], p[1], p[4], p[5]];
    const starter = rotation[((slot % 4) + 4) % 4];
    return [starter, p[2], p[6], p[3], ...rotation.filter((pitcher) => pitcher !== starter)];
};
const rotationSlot = (teamId, dayNumber, second) => dayNumber + teamId + (second ? 2 : 0);

// Uno de cada tres días el receptor titular descansa y juega el de la banca
const catcherRests = (teamId, dayNumber) => (dayNumber + teamId) % 3 === 0;
const asHitter = (player) => ({ ...player, avg: Number(player.avg), power: player.power ?? 0.15 });
const asBench = (player) => ({ ...player, avg: typeof player.avg === 'number' ? player.avg.toFixed(3).replace(/^0/, '') : player.avg, hr: player.hr ?? 0 });

/** La alineación, la banca y los lanzadores de un equipo en un juego */
const teamForGame = (teamId, dayNumber, second) => {
    const base = roster(teamId);
    const pitchers = staffOf(teamId, rotationSlot(teamId, dayNumber, second));
    if (!catcherRests(teamId, dayNumber)) return { hitters: base.hitters, bench: base.bench, pitchers };
    return { hitters: [...base.hitters.slice(0, 8), asHitter(base.bench[0])], bench: [asBench(base.hitters[8]), ...base.bench.slice(1)], pitchers };
};


// Batazo coherente para el mapa (tipo, ángulo, velocidad, distancia y dónde cayó en el parque de casa). Va con su propio
// generador para no cambiar el resto del juego simulado. Julián Javier no mide la salida (sin ev/la/dist) y
// en los demás uno de cada ~14 batazos tampoco trae la medición.
const PARK_MEASURES = { 'Estadio Quisqueya': [335, 411], 'Estadio Cibao': [335, 385], 'Estadio Tetelo Vargas': [330, 385] };
const NO_TRACKING = /juli[aá]n javier/i;
const wallFeet = (venue, deg) => {
    const [line, center] = PARK_MEASURES[venue] || [325, 400];
    const alley = line + (center - line) * 0.62;
    const a = Math.min(45, Math.abs(deg));
    const [a1, d1, a2, d2] = a <= 22.5 ? [0, center, 22.5, alley] : [22.5, alley, 45, line];
    const p = (a - a1) / (a2 - a1);
    return d1 + (d2 - d1) * (1 - Math.cos(p * Math.PI)) / 2;
};
const battedData = (random, eventType, label, batter, venue) => {
    const pullSign = batter.bats === 'L' ? 1 : -1;
    // Más hacia el lado halado; los rodados de out y los globitos se quedan en el cuadro
    const angle = Math.max(-44, Math.min(44, between(random, -44, 44) * 0.85 + pullSign * between(random, 0, 14)));
    let traj;
    let la;
    let feet;
    let ev;
    if (eventType === 'home_run') {
        traj = 'fly_ball';
        la = Math.round(between(random, 22, 36));
        ev = between(random, 100, 113);
        feet = wallFeet(venue, angle) + between(random, 12, 48);
    } else if (eventType === 'field_error') {
        traj = random() < 0.7 ? 'ground_ball' : 'line_drive';
        la = traj === 'ground_ball' ? Math.round(between(random, -12, 6)) : Math.round(between(random, 10, 18));
        ev = between(random, 78, 100);
        feet = between(random, 85, 140);
    } else if (eventType === 'single') {
        const r = random();
        traj = r < 0.4 ? 'ground_ball' : r < 0.85 ? 'line_drive' : 'fly_ball';
        la = traj === 'ground_ball' ? Math.round(between(random, -8, 8)) : traj === 'line_drive' ? Math.round(between(random, 9, 22)) : Math.round(between(random, 26, 40));
        ev = between(random, 84, 106);
        feet = traj === 'ground_ball' ? between(random, 150, 215) : between(random, 175, 265);
    } else if (eventType === 'double' || eventType === 'triple') {
        traj = random() < 0.55 ? 'line_drive' : 'fly_ball';
        la = traj === 'line_drive' ? Math.round(between(random, 12, 24)) : Math.round(between(random, 24, 34));
        ev = between(random, 95, 110);
        feet = Math.min(wallFeet(venue, angle) - 6, between(random, 275, 390));
    } else if (label === 'Groundout') {
        traj = 'ground_ball';
        la = Math.round(between(random, -14, 8));
        ev = between(random, 70, 104);
        feet = between(random, 80, 145);
    } else if (label === 'Lineout') {
        traj = 'line_drive';
        la = Math.round(between(random, 8, 22));
        ev = between(random, 85, 108);
        feet = between(random, 110, 290);
    } else if (random() < 0.28) {
        traj = 'popup';
        la = Math.round(between(random, 52, 72));
        ev = between(random, 65, 85);
        feet = between(random, 70, 165);
    } else {
        traj = 'fly_ball';
        la = Math.round(between(random, 25, 45));
        ev = between(random, 82, 104);
        feet = Math.min(wallFeet(venue, angle) - 8, between(random, 230, 385));
    }
    const a = (angle * Math.PI) / 180;
    const d = feet / 2.5;
    const hardness = ev >= 95 ? 'hard' : ev >= 80 ? 'medium' : 'soft';
    const data = { coordinates: { coordX: round(125.42 + d * Math.sin(a), 2), coordY: round(198.27 - d * Math.cos(a), 2) }, trajectory: traj, hardness };
    if (NO_TRACKING.test(venue || '') || random() < 0.07) return data;
    return { launchSpeed: round(ev, 1), launchAngle: la, totalDistance: Math.round(feet), ...data };
};

// ------------------------------------------------------------------ Simulación de un juego

/** Zona de MLB: 1-9 dentro (1 = arriba a la izquierda vista del receptor), 11-14 las esquinas de afuera */
const zoneOf = (pX, pZ, top, bot) => {
    const half = 0.83;
    if (Math.abs(pX) <= half && pZ >= bot && pZ <= top) {
        const column = Math.min(2, Math.floor(((pX + half) / (2 * half)) * 3));
        const row = Math.min(2, Math.floor(((top - pZ) / (top - bot)) * 3));
        return row * 3 + column + 1;
    }
    const high = pZ > (top + bot) / 2;
    const left = pX < 0;
    return high ? (left ? 11 : 12) : left ? 13 : 14;
};

/**
 * Rastreo como el de Trackman (2026): velocidad final, extensión, tiempo al plato, quiebres, eje y la
 * trayectoria (salida a 50 pies) que termina en pX/pZ. Valores típicos, coherentes con el tipo y la mano.
 */
const trackPitch = (pitchData, extra, throws, type, startSpeed, pX, pZ) => {
    const [ivbRange, hbRange] = MOVEMENT[type] || MOVEMENT.FF;
    const arm = throws === 'L' ? -1 : 1;
    const ivb = round(between(extra, ivbRange[0], ivbRange[1]), 1);
    const hb = round(between(extra, hbRange[0], hbRange[1]) * arm, 1);
    const endSpeed = round(startSpeed - between(extra, 7, 9.5), 1);
    const extension = round(between(extra, 5.6, 6.8), 2);
    const plateTime = round((60.5 - extension) / (((startSpeed + endSpeed) / 2) * 1.4667), 3);
    const x0 = round(arm * -between(extra, 1.4, 2.6), 3);
    const z0 = round(between(extra, 5.3, 6.2), 3);
    const t = plateTime;
    const pfxX = round(-hb * 0.6, 2);
    const pfxZ = round(ivb * 0.55, 2);
    const aX = round((2 * (pfxX / 12)) / (t * t), 2);
    const aZ = round(-32.174 + (2 * (pfxZ / 12)) / (t * t), 2);
    const aY = round(between(extra, 26, 31), 2);
    const vY0 = round(-startSpeed * 1.4667, 2);
    pitchData.endSpeed = endSpeed;
    pitchData.extension = extension;
    pitchData.plateTime = plateTime;
    pitchData.strikeZoneWidth = 17;
    pitchData.strikeZoneDepth = 8.5;
    pitchData.breaks.breakVerticalInduced = ivb;
    pitchData.breaks.breakHorizontal = hb;
    pitchData.breaks.spinDirection = Math.round((Math.atan2(-hb, -ivb) * 180) / Math.PI + 360) % 360;
    Object.assign(pitchData.coordinates, {
        x0,
        y0: 50,
        z0,
        vX0: round((pX - x0 - 0.5 * aX * t * t) / t, 2),
        vY0,
        vZ0: round((pZ - z0 - 0.5 * aZ * t * t) / t, 2),
        aX,
        aY,
        aZ,
        pfxX,
        pfxZ
    });
};

const simCache = new Map();

const simulate = (gamePk, awayId, homeId) => {
    // Con los equipos en la llave: el mismo gamePk de «hoy» puede ser otro juego al pasar la medianoche
    const key = `${gamePk}:${awayId}:${homeId}`;
    if (simCache.has(key)) return simCache.get(key);
    const random = rng(gamePk);
    const hitRandom = rng(gamePk * 31 + 7);
    const venue = TEAMS[homeId]?.venue;
    const dayNumber = Math.floor((gamePk - 800000) / 10);
    const found = findGame(gamePk);
    const second = !!found && found.awayId === awayId && found.homeId === homeId && found.gameNumber === 2;
    const teams = { away: teamForGame(awayId, dayNumber, second), home: teamForGame(homeId, dayNumber, second) };
    // Lo del modo PRO (rastreo y retos ABS) sale de otra secuencia para no cambiar el juego
    const extra = rng(gamePk ^ 0x5bd1e995);
    const teamIds = { away: awayId, home: homeId };
    const lineupIndex = { away: 0, home: 0 };
    const pitcherState = { away: { index: 0, count: 0 }, home: { index: 0, count: 0 } };
    const score = { away: 0, home: 0 };
    const plays = [];
    const absFailed = { away: 0, home: 0 };
    let pitchCounter = 0;

    const playHalf = (inning, isTop) => {
        const batting = isTop ? 'away' : 'home';
        const fielding = isTop ? 'home' : 'away';
        let outs = 0;
        let bases = [null, null, null];
        while (outs < 3) {
            if (!isTop && inning >= 9 && score.home > score.away) return;
            const state = pitcherState[fielding];
            if (state.count > 85 + state.index * 10 && state.index < 3) {
                state.index += 1;
                state.count = 0;
            }
            // El bullpen por entradas: un relevista en la 7.ª, el otro en la 8.ª (un juego sí y otro no) y el cerrador en
            // la 9.ª con ventaja de 1 a 3 carreras. Cambiar de lanzador no cambia lo que pasa en el terreno.
            const lead = score[fielding] - score[batting];
            const byInning = inning >= 9 && lead >= 1 && lead <= 3 ? 3 : inning >= 8 && gamePk % 2 === 0 ? 2 : inning >= 7 ? 1 : 0;
            if (outs === 0 && state.index < byInning) {
                state.index = byInning;
                state.count = 0;
            }
            const pitcher = teams[fielding].pitchers[state.index];
            const batter = teams[batting].hitters[lineupIndex[batting] % 9];
            lineupIndex[batting] += 1;
            const side = batter.bats === 'S' ? (pitcher.throws === 'R' ? 'L' : 'R') : batter.bats;
            const top = round(between(random, 3.25, 3.6), 2);
            const bot = round(between(random, 1.5, 1.7), 2);

            const before = { outs, bases: [...bases], away: score.away, home: score.home };
            const events = [];
            let balls = 0;
            let strikes = 0;
            let outcome = null;
            while (!outcome) {
                const type = pick(random, pitcher.arsenal);
                const [typeDesc, min, max] = PITCH_TYPES[type];
                const attackZone = random() < 0.52;
                const pX = attackZone ? between(random, -0.75, 0.75) : (random() < 0.5 ? -1 : 1) * between(random, 0.85, 1.7);
                const pZ = attackZone ? between(random, bot + 0.1, top - 0.1) : random() < 0.5 ? between(random, 0.4, bot - 0.05) : between(random, top + 0.05, 4.6);
                const inZone = Math.abs(pX) <= 0.83 && pZ >= bot && pZ <= top;
                const swing = random() < (inZone ? 0.66 : 0.27);
                let code;
                if (swing) {
                    const contact = random() < (inZone ? 0.82 : 0.52);
                    if (!contact) code = 'S';
                    else if (random() < 0.47) code = 'F';
                    else code = 'X';
                } else {
                    code = inZone ? 'C' : random() < 0.08 ? '*B' : 'B';
                }
                if (code === 'B' || code === '*B') balls += 1;
                else if (code === 'C' || code === 'S') strikes += 1;
                else if (code === 'F' && strikes < 2) strikes += 1;

                pitchCounter += 1;
                state.count += 1;
                const descriptions = { B: 'Ball', '*B': 'Ball In Dirt', C: 'Called Strike', S: 'Swinging Strike', F: 'Foul', X: 'In play, out(s)' };
                const startSpeed = round(between(random, min, max), 1);
                const event = {
                    isPitch: true,
                    type: 'pitch',
                    pitchNumber: events.length + 1,
                    seq: pitchCounter,
                    details: {
                        call: { code, description: descriptions[code] },
                        description: descriptions[code],
                        code,
                        isInPlay: code === 'X',
                        isStrike: ['C', 'S', 'F', 'X'].includes(code),
                        isBall: code === 'B' || code === '*B',
                        type: { code: type, description: typeDesc },
                        hasReview: false
                    },
                    count: { balls: Math.min(balls, 4), strikes: Math.min(strikes, 3), outs },
                    pitchData: {
                        startSpeed,
                        strikeZoneTop: top,
                        strikeZoneBottom: bot,
                        coordinates: { pX: round(pX, 4), pZ: round(pZ, 4) },
                        breaks: { spinRate: Math.round(between(random, 1900, 2700)) },
                        zone: zoneOf(pX, pZ, top, bot)
                    }
                };
                if (!NO_TRACKING.test(venue || '')) trackPitch(event.pitchData, extra, pitcher.throws, type, startSpeed, pX, pZ);
                // Reto ABS: a veces se reta una decisión cantada cerca del borde (2 fallados por equipo como máximo)
                const edge = Math.abs(Math.abs(pX) - 0.83) < 0.15 || Math.abs(pZ - top) < 0.15 || Math.abs(pZ - bot) < 0.15;
                if ((code === 'C' || code === 'B') && edge && extra() < 0.3) {
                    const challenger = code === 'C' ? batting : fielding;
                    if (absFailed[challenger] < 2) {
                        const overturned = extra() < 0.45;
                        if (!overturned) absFailed[challenger] += 1;
                        event.details.hasReview = true;
                        event.reviewDetails = { isOverturned: overturned, inProgress: false, reviewType: 'MJ', challengeTeamId: teamIds[challenger], player: personRef(challenger === batting ? batter : pitcher) };
                    }
                }
                events.push(event);
                if (balls === 4) outcome = 'walk';
                else if (strikes === 3) outcome = 'strikeout';
                else if (code === 'X') outcome = 'inplay';
            }

            let eventType;
            let label;
            let description;
            let rbi = 0;
            let isOut = false;
            const scorers = [];
            const advance = (count, batterRef) => {
                const next = [null, null, null];
                for (let base = 2; base >= 0; base--) {
                    if (!bases[base]) continue;
                    const target = base + count;
                    if (target >= 3) scorers.push(bases[base]);
                    else next[target] = bases[base];
                }
                if (batterRef && count < 4) next[count - 1] = batterRef;
                if (batterRef && count === 4) scorers.push(batterRef);
                bases = next;
            };
            const ref = { id: batter.id, name: batter.fullName };
            if (outcome === 'walk') {
                eventType = 'walk';
                label = 'Walk';
                description = `${batter.fullName} walks.`;
                const next = [...bases];
                if (next[0]) {
                    if (next[1]) {
                        if (next[2]) scorers.push(next[2]);
                        next[2] = next[1];
                    }
                    next[1] = next[0];
                }
                next[0] = ref;
                bases = next;
                rbi = scorers.length;
            } else if (outcome === 'strikeout') {
                const looking = events[events.length - 1].details.code === 'C';
                eventType = 'strikeout';
                label = 'Strikeout';
                description = looking ? `${batter.fullName} called out on strikes.` : `${batter.fullName} strikes out swinging.`;
                outs += 1;
                isOut = true;
            } else {
                const roll = random();
                const hitBoost = (batter.avg - 0.25) * 0.6;
                // Dónde cae la bola (coordenadas de Gameday): ángulo desde el jardín central y distancia en unidades (~2,5 pies)
                const ANGLE = { 'left field': -28, 'center field': 0, 'right field': 28 };
                const spot = (angle, min, max, trajectory, hardness = 'medium') => {
                    const a = ((angle + between(random, -12, 12)) * Math.PI) / 180;
                    const d = between(random, min, max);
                    return { coordinates: { coordX: round(125.42 + d * Math.sin(a), 2), coordY: round(198.27 - d * Math.cos(a), 2) }, trajectory, hardness };
                };
                const fields = ['left field', 'center field', 'right field'];
                const field = pick(random, fields);
                const last = events[events.length - 1];
                if (roll < 0.035 + batter.power * 0.02) {
                    eventType = 'home_run';
                    label = 'Home Run';
                    description = `${batter.fullName} homers on a fly ball to ${field}.`;
                    advance(4, ref);
                    last.hitData = { launchSpeed: round(between(random, 101, 112), 1), launchAngle: Math.round(between(random, 24, 34)), totalDistance: Math.round(between(random, 375, 445)), ...spot(ANGLE[field], 160, 176, 'fly_ball', 'hard') };
                } else if (roll < 0.25 + hitBoost) {
                    const kind = random();
                    if (kind < 0.72) {
                        eventType = 'single';
                        label = 'Single';
                        description = `${batter.fullName} singles on a line drive to ${field}.`;
                        advance(1, ref);
                    } else if (kind < 0.95) {
                        eventType = 'double';
                        label = 'Double';
                        description = `${batter.fullName} doubles on a fly ball to ${field}.`;
                        advance(2, ref);
                    } else {
                        eventType = 'triple';
                        label = 'Triple';
                        description = `${batter.fullName} triples on a line drive to ${field}.`;
                        advance(3, ref);
                    }
                    last.details.call = { code: scorers.length ? 'E' : 'D', description: scorers.length ? 'In play, run(s)' : 'In play, no out' };
                    last.details.code = last.details.call.code;
                    last.details.description = last.details.call.description;
                    const far = eventType === 'single' ? [62, 108] : [118, 152];
                    last.hitData = { launchSpeed: round(between(random, 88, 106), 1), launchAngle: Math.round(between(random, 5, 22)), totalDistance: Math.round(between(random, 150, 330)), ...spot(ANGLE[field], far[0], far[1], eventType === 'double' ? 'fly_ball' : 'line_drive', 'hard') };
                } else {
                    const kind = random();
                    isOut = true;
                    if (kind < 0.45) {
                        eventType = 'field_out';
                        label = 'Groundout';
                        description = `${batter.fullName} grounds out, shortstop to first baseman.`;
                    } else if (kind < 0.8) {
                        if (bases[2] && outs < 2) {
                            eventType = 'sac_fly';
                            label = 'Sac Fly';
                            description = `${batter.fullName} out on a sacrifice fly to ${field}. ${bases[2].name} scores.`;
                            scorers.push(bases[2]);
                            bases = [bases[0], bases[1], null];
                        } else {
                            eventType = 'field_out';
                            label = 'Flyout';
                            description = `${batter.fullName} flies out to ${field.replace(' field', ' fielder')}.`;
                        }
                    } else {
                        eventType = 'field_out';
                        label = 'Lineout';
                        description = `${batter.fullName} lines out to second baseman.`;
                    }
                    outs += 1;
                    const where = label === 'Groundout' ? spot(-14, 34, 58, 'ground_ball') : label === 'Lineout' ? spot(14, 50, 62, 'line_drive') : spot(ANGLE[field], 95, 140, 'fly_ball');
                    last.hitData = { launchSpeed: round(between(random, 70, 102), 1), launchAngle: Math.round(between(random, -10, 45)), totalDistance: Math.round(between(random, 20, 340)), ...where };
                }
                if (eventType !== 'field_out') rbi = scorers.length;
                // Algún rodado se le escapa a la defensa: error (el bateador llega a primera)
                if (label === 'Groundout' && hitRandom() < 0.1) {
                    eventType = 'field_error';
                    label = 'Field Error';
                    description = `${batter.fullName} reaches on a fielding error by shortstop.`;
                    outs -= 1;
                    isOut = false;
                    advance(1, ref);
                    rbi = 0;
                }
                last.hitData = battedData(hitRandom, eventType, label, batter, venue);
                // Quién fildeó (posición 1-9): también llega en los parques sin rastreo
                last.hitData.location = label === 'Groundout' || label === 'Field Error' ? '6' : label === 'Lineout' ? '4' : FIELD_POS[field];
            }

            score[batting] += scorers.length;
            if (scorers.length && eventType !== 'sac_fly') {
                description += ` ${scorers.map((s) => s.name).join(', ')} ${scorers.length > 1 ? 'score' : 'scores'}.`;
            }
            plays.push({
                inning,
                isTop,
                batting,
                fielding,
                batter,
                pitcher,
                side,
                events,
                eventType,
                label,
                description,
                rbi,
                isOut,
                scorers,
                before,
                after: { outs, bases: [...bases], away: score.away, home: score.home }
            });
        }
    };

    for (let inning = 1; inning <= 12; inning++) {
        playHalf(inning, true);
        if (inning >= 9 && score.home > score.away) break;
        playHalf(inning, false);
        if (inning >= 9 && score.home !== score.away) break;
    }

    const sim = { gamePk, awayId, homeId, plays, totalPitches: pitchCounter, teams };
    simCache.set(key, sim);
    return sim;
};

// ------------------------------------------------------------------ Calendario simulado

const localDay = (time) => new Date(time - 4 * 3600000).toISOString().slice(0, 10); // RD = UTC-4

const gamesForDay = (dayString) => {
    const dayNumber = Math.floor(Date.parse(`${dayString}T00:00:00Z`) / DAY);
    const today = localDay(Date.now());
    const order = [...TEAM_IDS].sort((a, b) => ((a * 31 + dayNumber * 17) % 97) - ((b * 31 + dayNumber * 17) % 97));
    const isToday = dayString === today;
    // Hoy: doble cartelera (el primero terminado y el segundo en vivo), uno por empezar y uno pospuesto por lluvia
    const pairs = isToday ? [[0, 1], [0, 1], [4, 5], [2, 3]] : [[0, 1], [2, 3], [4, 5]];
    return pairs.map(([a, b], index) => {
        const gamePk = 800000 + dayNumber * 10 + index;
        const awayId = order[a];
        const homeId = order[b];
        const weekday = new Date(`${dayString}T12:00:00Z`).getUTCDay();
        let start = Date.parse(`${dayString}T${weekday === 0 ? '21' : '23'}:${index === 2 ? '30' : '00'}:00Z`);
        let mode = start + 4 * 3600000 < Date.now() ? 'final' : start > Date.now() ? 'preview' : 'live';
        let gameNumber = 1;
        let doubleHeader = 'N';
        // Alineaciones anunciadas: las de un juego empezado; antes del juego, solo las que el equipo ya publicó
        let lineups = mode === 'preview' ? { away: false, home: false } : { away: true, home: true };
        if (isToday) {
            // Hoy siempre hay uno en vivo, uno terminado y uno por empezar (y uno pospuesto)
            mode = ['live', 'final', 'preview', 'postponed'][index];
            if (mode === 'live') start = BOOT - 55 * 60000;
            // El primero de la doble cartelera empezó 3 h 30 min antes del segundo
            if (mode === 'final') start = BOOT - 55 * 60000 - 210 * 60000;
            if (mode === 'preview') start = Math.max(start, Date.now() + 2 * 3600000);
            if (index < 2) {
                doubleHeader = 'Y';
                gameNumber = index === 1 ? 1 : 2;
            }
            // El de casa ya publicó su alineación; el visitante, todavía no
            lineups = mode === 'preview' ? { away: false, home: true } : mode === 'postponed' ? { away: false, home: false } : { away: true, home: true };
        }
        return { gamePk, awayId, homeId, start, mode, dayString, gameNumber, doubleHeader, lineups };
    });
};

const findGame = (gamePk) => {
    const pk = Number(gamePk);
    const dayNumber = Math.floor((pk - 800000) / 10);
    const dayString = new Date(dayNumber * DAY).toISOString().slice(0, 10);
    return gamesForDay(dayString).find((game) => game.gamePk === pk) || null;
};

const revealedPitches = (game, sim) => {
    if (game.mode === 'final') return sim.totalPitches;
    if (game.mode === 'preview' || game.mode === 'postponed') return 0;
    // El juego en vivo arranca ya avanzado (~40 % de los pitcheos) y suma uno cada PITCH_MS (detenido no avanza)
    const start = Math.floor(sim.totalPitches * 0.4);
    if (delayState()) return start;
    return Math.min(sim.totalPitches, start + Math.floor((Date.now() - BOOT) / PITCH_MS));
};

// ------------------------------------------------------------------ Feed live

const ordinal = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const personRef = (p) => (p ? { id: p.id, fullName: p.fullName ?? p.name } : undefined);

const buildState = (game) => {
    const sim = simulate(game.gamePk, game.awayId, game.homeId);
    const revealed = revealedPitches(game, sim);
    const finished = game.mode === 'final' || revealed >= sim.totalPitches;

    const plays = [];
    for (const play of sim.plays) {
        const firstSeq = play.events[0].seq;
        const lastSeq = play.events[play.events.length - 1].seq;
        // Como MLB: tras el tercer out, el turno siguiente no existe hasta su primer pitcheo (pausa entre entradas)
        const previous = plays[plays.length - 1];
        const breakAfter = previous?.complete && previous.play.after.outs >= 3;
        if (lastSeq <= revealed) plays.push({ play, events: play.events, complete: true });
        else if (firstSeq <= revealed + (breakAfter ? 0 : 1)) plays.push({ play, events: play.events.filter((e) => e.seq <= revealed), complete: false });
        if (lastSeq > revealed) break;
    }
    return { sim, revealed, finished: finished && game.mode !== 'preview', plays };
};

const HITS = new Set(['single', 'double', 'triple', 'home_run']);
const TOTAL_BASES = { single: 1, double: 2, triple: 3, home_run: 4 };
const rate3 = (value) => value.toFixed(3).replace(/^0(?=\.)/, '');

const buildLinescore = (game, state) => {
    const { plays, finished } = state;
    const innings = [];
    const totals = { away: { runs: 0, hits: 0, errors: 0, leftOnBase: 0 }, home: { runs: 0, hits: 0, errors: 0, leftOnBase: 0 } };
    for (const { play, complete } of plays) {
        if (!innings[play.inning - 1]) innings[play.inning - 1] = { num: play.inning, ordinalNum: ordinal(play.inning), away: {}, home: {} };
        const half = innings[play.inning - 1][play.batting];
        half.runs = half.runs ?? 0;
        half.hits = half.hits ?? 0;
        half.errors = 0;
        half.leftOnBase = half.leftOnBase ?? 0;
        if (!complete) continue;
        half.runs += play.scorers.length;
        totals[play.batting].runs += play.scorers.length;
        if (HITS.has(play.eventType)) {
            half.hits += 1;
            totals[play.batting].hits += 1;
        }
        // Quedados en base: los que siguen en las bases al tercer out
        if (play.after.outs >= 3) {
            half.leftOnBase = play.after.bases.filter(Boolean).length;
            totals[play.batting].leftOnBase += half.leftOnBase;
        }
    }
    const current = plays[plays.length - 1];
    const linescore = { scheduledInnings: 9, innings: innings.filter(Boolean), teams: totals };
    if (current && !finished) {
        const { play, events, complete } = current;
        const last = events[events.length - 1];
        const at = complete ? play.after : play.before;
        linescore.currentInning = play.inning;
        linescore.currentInningOrdinal = ordinal(play.inning);
        linescore.isTopInning = play.isTop;
        linescore.inningState = play.isTop ? 'Top' : 'Bottom';
        linescore.inningHalf = play.isTop ? 'Top' : 'Bottom';
        linescore.balls = complete ? 0 : last?.count.balls ?? 0;
        linescore.strikes = complete ? 0 : last?.count.strikes ?? 0;
        linescore.outs = at.outs;
        const lineup = state.sim.teams[play.batting].hitters;
        const batterIndex = lineup.findIndex((h) => h.id === play.batter.id);
        const teamOf = (side) => ({ id: side === 'away' ? game.awayId : game.homeId });
        // Los nueve en el terreno como en MLB: el lanzador y cada pelotero de la alineación en su posición (el DH no fildea)
        const defenseOf = (side, pitcher) => {
            const at = (pos) => personRef(state.sim.teams[side].hitters.find((hitter) => hitter.pos === pos));
            return { pitcher: personRef(pitcher), catcher: at('C'), first: at('1B'), second: at('2B'), third: at('3B'), shortstop: at('SS'), left: at('LF'), center: at('CF'), right: at('RF'), team: teamOf(side) };
        };
        linescore.offense = {
            team: teamOf(play.batting),
            batter: personRef(play.batter),
            onDeck: personRef(lineup[(batterIndex + 1) % 9]),
            inHole: personRef(lineup[(batterIndex + 2) % 9]),
            first: personRef(at.bases[0]),
            second: personRef(at.bases[1]),
            third: personRef(at.bases[2])
        };
        linescore.defense = defenseOf(play.fielding, play.pitcher);
        // Pausa entre entradas: «Middle» tras la alta, «End» tras la baja; `offense` pasa al equipo que viene a batear
        const next = complete && play.after.outs >= 3 ? state.sim.plays[state.sim.plays.indexOf(play) + 1] : null;
        if (next) {
            linescore.inningState = play.isTop ? 'Middle' : 'End';
            const nextLineup = state.sim.teams[next.batting].hitters;
            const nextIndex = nextLineup.findIndex((h) => h.id === next.batter.id);
            linescore.offense = {
                team: teamOf(next.batting),
                batter: personRef(next.batter),
                onDeck: personRef(nextLineup[(nextIndex + 1) % 9]),
                inHole: personRef(nextLineup[(nextIndex + 2) % 9])
            };
            linescore.defense = defenseOf(next.fielding, next.pitcher);
        }
    } else if (current) {
        linescore.currentInning = current.play.inning;
        linescore.currentInningOrdinal = ordinal(current.play.inning);
        linescore.isTopInning = current.play.isTop;
        linescore.inningState = 'End';
    }
    return linescore;
};

// De día si empieza antes de las 6 de la tarde en RD (los domingos)
const dayNightOf = (game) => (new Date(game.start - 4 * 3600000).getUTCHours() < 18 ? 'day' : 'night');

const status = (mode, finished) => {
    // Pospuesto: MLB lo da «Final» con codedGameState D
    if (mode === 'postponed') return { abstractGameState: 'Final', codedGameState: 'D', detailedState: 'Postponed', statusCode: 'DR', reason: 'Rain' };
    if (mode === 'preview') return { abstractGameState: 'Preview', codedGameState: 'S', detailedState: 'Scheduled', statusCode: 'S' };
    if (finished || mode === 'final') return { abstractGameState: 'Final', codedGameState: 'F', detailedState: 'Final', statusCode: 'F' };
    const delayed = delayState();
    if (delayed) return { abstractGameState: 'Live', codedGameState: 'I', detailedState: delayed, statusCode: 'IR', reason: delayed.split(':')[1]?.trim() || 'Other' };
    return { abstractGameState: 'Live', codedGameState: 'I', detailedState: 'In Progress', statusCode: 'I' };
};

const decisionsFor = (state) => {
    if (!state.finished) return undefined;
    const last = state.plays[state.plays.length - 1].play.after;
    const winner = last.home > last.away ? 'home' : 'away';
    const loser = winner === 'home' ? 'away' : 'home';
    const winPitchers = state.sim.teams[winner].pitchers;
    const decisions = { winner: personRef(winPitchers[0]), loser: personRef(state.sim.teams[loser].pitchers[0]) };
    // Salvado: el cerrador, si lanzó y el juego terminó cerrado
    const closerPitched = state.plays.some(({ play }) => play.pitcher.id === winPitchers[3]?.id);
    if (Math.abs(last.home - last.away) <= 3 && closerPitched) decisions.save = personRef(winPitchers[3]);
    return decisions;
};

// Temporada simulada de cada uno (para OBP/SLG/OPS del box y la banca)
const seasonHitting = (hitter) => {
    const obp = hitter.avg + 0.05 + (hitter.id % 5) * 0.01;
    const slg = hitter.avg * (1.25 + hitter.power * 0.7);
    const atBats = 40 + (hitter.id % 30);
    return {
        avg: rate3(hitter.avg),
        obp: rate3(obp),
        slg: rate3(slg),
        ops: rate3(obp + slg),
        atBats,
        hits: Math.round(atBats * hitter.avg),
        homeRuns: Math.round(hitter.power * 6),
        rbi: 3 + Math.round(hitter.power * 15),
        stolenBases: hitter.id % 4
    };
};

const seasonPitching = (pitcher) => {
    const outs = 30 + (pitcher.id % 45);
    return {
        era: pitcher.era.toFixed(2),
        wins: pitcher.wins,
        losses: pitcher.losses,
        saves: pitcher.saves,
        holds: pitcher.saves ? 0 : pitcher.id % 3,
        gamesPitched: 4 + (pitcher.id % 8),
        inningsPitched: `${Math.floor(outs / 3)}.${outs % 3}`,
        whip: (0.9 + pitcher.era * 0.12).toFixed(2),
        strikeoutsPer9Inn: (6.5 + (pitcher.id % 6)).toFixed(2),
        walksPer9Inn: (2.2 + (pitcher.id % 4) * 0.5).toFixed(2)
    };
};

// Game Score v2 (el de MLB) para el lanzador; para los bateadores MLB no publica la fórmula: aquí una aproximación
const pitchingGameScore = (s) => 40 + 2 * s.outs + s.strikeOuts - 2 * s.baseOnBalls - 2 * s.hits - 3 * s.runs - 6 * s.homeRuns;
const hittingGameScore = (s) => Math.round(40 + 8 * s.hits + 10 * s.homeRuns + 4 * s.rbi + 4 * s.runs + 3 * s.baseOnBalls - 3 * s.strikeOuts);

const umpiresFor = (game) =>
    ['Home Plate', 'First Base', 'Second Base', 'Third Base'].map((officialType, index) => {
        const name = UMPIRES[(game.gamePk + index) % UMPIRES.length];
        return { official: { id: 900 + ((game.gamePk + index) % UMPIRES.length), fullName: name }, officialType };
    });

const listOf = (players, key, format = (p, n) => `${p.boxscoreName} (${n})`) =>
    players
        .filter((p) => p.line[key] > 0)
        .map((p) => format(p, p.line[key]))
        .join('; ');

const buildBoxscore = (game, state, linescore) => {
    const result = {};
    const ids = { away: game.awayId, home: game.homeId };
    for (const side of ['away', 'home']) {
        const team = state.sim.teams[side];
        const players = {};
        const batting = {};
        const pitching = {};
        const risp = { h: 0, ab: 0 };
        for (const hitter of team.hitters) {
            batting[hitter.id] = {
                atBats: 0, runs: 0, hits: 0, doubles: 0, triples: 0, homeRuns: 0, rbi: 0, baseOnBalls: 0, strikeOuts: 0, plateAppearances: 0, totalBases: 0,
                sacFlies: 0, sacBunts: 0, hitByPitch: 0, stolenBases: 0, caughtStealing: 0, leftOnBase: 0, groundIntoDoublePlay: 0, intentionalWalks: 0
            };
        }
        for (const { play, events, complete } of state.plays) {
            if (play.fielding === side) {
                const p = (pitching[play.pitcher.id] = pitching[play.pitcher.id] || {
                    outs: 0, hits: 0, runs: 0, earnedRuns: 0, baseOnBalls: 0, strikeOuts: 0, homeRuns: 0, numberOfPitches: 0, strikes: 0, balls: 0, battersFaced: 0,
                    groundOuts: 0, airOuts: 0, inheritedRunners: 0, inheritedRunnersScored: 0, holds: 0, blownSaves: 0, wildPitches: 0, balks: 0, pickoffs: 0, hitBatsmen: 0
                });
                p.numberOfPitches += events.length;
                p.strikes += events.filter((e) => e.details.isStrike).length;
                p.balls += events.filter((e) => e.details.isBall).length;
                // Entró con corredores en base: heredados
                if (pitcherEntered(state.sim, play)) p.inheritedRunners += play.before.bases.filter(Boolean).length;
                if (!complete) continue;
                // Apariciones y bateadores enfrentados: con esto el fantasy sabe quién jugó
                p.battersFaced += 1;
                if (play.isOut) p.outs += 1;
                if (play.label === 'Groundout') p.groundOuts += 1;
                if (['Flyout', 'Lineout', 'Sac Fly'].includes(play.label)) p.airOuts += 1;
                if (HITS.has(play.eventType)) p.hits += 1;
                if (play.eventType === 'home_run') p.homeRuns += 1;
                if (play.eventType === 'walk') p.baseOnBalls += 1;
                if (play.eventType === 'strikeout') p.strikeOuts += 1;
                p.runs += play.scorers.length;
                p.earnedRuns += play.scorers.length;
            }
            if (play.batting === side && complete) {
                const b = batting[play.batter.id];
                b.plateAppearances += 1;
                if (!['walk', 'sac_fly'].includes(play.eventType)) b.atBats += 1;
                if (HITS.has(play.eventType)) {
                    b.hits += 1;
                    b.totalBases += TOTAL_BASES[play.eventType];
                }
                if (play.eventType === 'double') b.doubles += 1;
                if (play.eventType === 'triple') b.triples += 1;
                if (play.eventType === 'home_run') b.homeRuns += 1;
                if (play.eventType === 'walk') b.baseOnBalls += 1;
                if (play.eventType === 'strikeout') b.strikeOuts += 1;
                if (play.eventType === 'sac_fly') b.sacFlies += 1;
                if (play.isOut) b.leftOnBase += play.after.bases.filter(Boolean).length;
                b.rbi += play.rbi;
                for (const scorer of play.scorers) if (batting[scorer.id]) batting[scorer.id].runs += 1;
                if ((play.before.bases[1] || play.before.bases[2]) && !['walk', 'sac_fly'].includes(play.eventType)) {
                    risp.ab += 1;
                    if (HITS.has(play.eventType)) risp.h += 1;
                }
            }
        }
        // Ganador, perdedor y salvado en la línea de cada uno (como el box score de MLB)
        const decisions = decisionsFor(state);
        for (const [key, field] of [['winner', 'wins'], ['loser', 'losses'], ['save', 'saves']]) {
            if (decisions?.[key] && pitching[decisions[key].id]) pitching[decisions[key].id][field] = 1;
        }
        const appeared = game.mode === 'preview' || game.mode === 'postponed' ? [] : team.hitters;
        // La alineación se anuncia antes del juego (en el simulado, solo la que el equipo ya publicó)
        const posted = game.lineups ? !!game.lineups[side] : true;
        team.hitters.forEach((hitter, index) => {
            const line = batting[hitter.id];
            players[`ID${hitter.id}`] = {
                person: { id: hitter.id, fullName: hitter.fullName, boxscoreName: hitter.boxscoreName },
                jerseyNumber: bio(hitter).primaryNumber,
                position: { code: POS_CODE[hitter.pos] || '10', abbreviation: hitter.pos },
                allPositions: appeared.length ? [{ code: POS_CODE[hitter.pos] || '10', abbreviation: hitter.pos }] : undefined,
                battingOrder: appeared.length || posted ? String((index + 1) * 100) : undefined,
                stats: { batting: appeared.length ? { ...line, summary: `${line.hits}-${line.atBats}` } : {}, pitching: {} },
                seasonStats: { batting: seasonHitting(hitter), pitching: {} },
                gameStatus: { isOnBench: false, isSubstitute: false }
            };
        });
        team.bench.forEach((hitter) => {
            players[`ID${hitter.id}`] = {
                person: { id: hitter.id, fullName: hitter.fullName, boxscoreName: hitter.boxscoreName },
                jerseyNumber: bio(hitter).primaryNumber,
                position: { code: '10', abbreviation: hitter.pos },
                stats: { batting: {}, pitching: {} },
                // Lo de siempre (promedio y jonrones) más OBP, SLG y OPS de la temporada simulada
                seasonStats: { batting: { ...seasonHitting(asHitter(hitter)), avg: hitter.avg, homeRuns: hitter.hr }, pitching: {} },
                gameStatus: { isOnBench: true, isSubstitute: false }
            };
        });
        team.pitchers.forEach((pitcher) => {
            const p = pitching[pitcher.id];
            players[`ID${pitcher.id}`] = {
                person: { id: pitcher.id, fullName: pitcher.fullName, boxscoreName: pitcher.boxscoreName },
                jerseyNumber: bio(pitcher).primaryNumber,
                position: { code: '1', abbreviation: 'P' },
                stats: {
                    batting: {},
                    pitching: p ? { ...p, inningsPitched: `${Math.floor(p.outs / 3)}.${p.outs % 3}`, pitchesThrown: p.numberOfPitches } : {}
                },
                seasonStats: { batting: {}, pitching: seasonPitching(pitcher) }
            };
        });
        const totals = Object.values(batting).reduce(
            (acc, b) => {
                for (const key of Object.keys(acc)) acc[key] += b[key];
                return acc;
            },
            { atBats: 0, runs: 0, hits: 0, doubles: 0, triples: 0, homeRuns: 0, rbi: 0, baseOnBalls: 0, strikeOuts: 0, totalBases: 0, sacFlies: 0, hitByPitch: 0, stolenBases: 0, caughtStealing: 0, groundIntoDoublePlay: 0 }
        );
        const lob = linescore.teams[side].leftOnBase;
        const lineups = team.hitters.map((hitter) => ({ boxscoreName: hitter.boxscoreName, line: batting[hitter.id] }));
        const fields = [
            ['2B', listOf(lineups, 'doubles')],
            ['3B', listOf(lineups, 'triples')],
            ['HR', listOf(lineups, 'homeRuns')],
            ['TB', listOf(lineups, 'totalBases', (p, n) => `${p.boxscoreName} ${n}`)],
            ['RBI', listOf(lineups, 'rbi')],
            ['Team RISP', appeared.length ? `${risp.h}-for-${risp.ab}.` : ''],
            ['Team LOB', appeared.length ? `${lob}.` : '']
        ]
            .filter(([, value]) => value)
            .map(([label, value]) => ({ label, value: /\.$/.test(value) ? value : `${value}.` }));
        const obpDen = totals.atBats + totals.baseOnBalls + totals.hitByPitch + totals.sacFlies;
        result[side] = {
            team: { id: ids[side], name: TEAMS[ids[side]].name },
            teamStats: {
                batting: {
                    ...totals,
                    avg: totals.atBats ? rate3(totals.hits / totals.atBats) : '.000',
                    obp: obpDen ? rate3((totals.hits + totals.baseOnBalls + totals.hitByPitch) / obpDen) : '.000',
                    slg: totals.atBats ? rate3(totals.totalBases / totals.atBats) : '.000',
                    leftOnBase: lob
                }
            },
            players,
            batters: appeared.map((h) => h.id),
            pitchers: team.pitchers.filter((p) => pitching[p.id]).map((p) => p.id),
            bench: team.bench.map((h) => h.id),
            battingOrder: posted ? team.hitters.map((h) => h.id) : [],
            // Como en MLB: el bullpen son los que aún no han lanzado
            bullpen: team.pitchers.filter((p) => !pitching[p.id]).map((p) => p.id),
            info: fields.length ? [{ title: 'BATTING', fieldList: fields }] : [],
            note: []
        };
    }
    return { teams: result };
};

/** Probabilidad de ganar del home (0-100) con un modelo simple: diferencia de carreras pesada por lo que falta */
const homeWinProbability = (state, finished, last) => {
    if (finished) return last.home > last.away ? 100 : 0;
    const progress = Math.min(1.2, (state.inning - 1 + (state.isTop ? 0 : 0.5) + state.outs / 6) / 9);
    const scale = 0.45 + 1.6 * progress * progress;
    const runners = state.bases.filter(Boolean).length * (state.isTop ? -0.12 : 0.12);
    const value = 100 / (1 + Math.exp(-((last.home - last.away) * scale + runners + 0.12)));
    return Math.round(Math.min(99.9, Math.max(0.1, value)) * 10) / 10;
};

/** /game/{pk}/winProbability simulado: una fila por jugada revelada, con WPA y presión */
const winProbability = (game) => {
    if (game.mode === 'preview') throw Object.assign(new Error('Game data couldn\'t be found'), { response: { status: 404 } });
    const state = buildState(game);
    let previous = 52; // ventaja de jugar en casa
    return state.plays.map(({ play, complete }, index) => {
        const lastPlay = index === state.plays.length - 1;
        const at = complete ? play.after : play.before;
        const home = homeWinProbability({ inning: play.inning, isTop: play.isTop, outs: Math.min(at.outs, 3), bases: at.bases }, state.finished && lastPlay, at);
        const added = Math.round((home - previous) * 10) / 10;
        previous = home;
        const progress = Math.min(1.2, play.inning / 9);
        const li = Math.round(Math.min(6, Math.max(0.1, ((4 * home * (100 - home)) / 10000) * (0.5 + progress) * (play.before.bases.some(Boolean) ? 1.4 : 1))) * 100) / 100;
        return {
            atBatIndex: index,
            about: { atBatIndex: index, inning: play.inning, isTopInning: play.isTop, isComplete: complete, captivatingIndex: Math.min(100, Math.round(Math.abs(added) * 6)) },
            homeTeamWinProbability: home,
            awayTeamWinProbability: Math.round((100 - home) * 10) / 10,
            homeTeamWinProbabilityAdded: added,
            leverageIndex: index === 0 ? undefined : li
        };
    });
};

/** El turno anterior del mismo equipo en el terreno (para saber si el lanzador acaba de entrar) */
const previousPlayOf = (sim, play) =>
    sim.plays
        .slice(0, sim.plays.indexOf(play))
        .reverse()
        .find((other) => other.fielding === play.fielding);

const pitcherEntered = (sim, play) => {
    const previous = previousPlayOf(sim, play);
    return !!previous && previous.pitcher.id !== play.pitcher.id;
};

/** Visita al montículo antes de un turno con corredores (de vez en cuando) */
const moundVisitAt = (play, index) => index % 13 === 7 && play.before.bases.some(Boolean);

/** Quién intervino en la jugada (como runners[].credits de MLB): posición 1-9 y crédito */
const creditsOf = (play, fieldingTeam) => {
    const fielder = (code) => (code === '1' ? play.pitcher : fieldingTeam.hitters.find((hitter) => POS_CODE[hitter.pos] === code));
    const credit = (code, kind) => ({ player: { id: fielder(code)?.id }, position: { code, abbreviation: Object.keys(POS_CODE).find((key) => POS_CODE[key] === code) }, credit: kind });
    const location = play.events[play.events.length - 1]?.hitData?.location;
    if (play.eventType === 'strikeout') return [credit('2', 'f_putout')];
    if (play.label === 'Groundout') return [credit('6', 'f_assist'), credit('3', 'f_putout')];
    if (play.eventType === 'field_error') return [credit('6', 'f_fielding_error')];
    if (play.isOut && location) return [credit(location, 'f_putout')];
    if (HITS.has(play.eventType) && play.eventType !== 'home_run' && location) return [credit(location, 'f_fielded_ball')];
    return [];
};

const buildFeed = (game) => {
    const state = buildState(game);
    const { sim, plays, finished } = state;
    const linescore = buildLinescore(game, state);
    const people = {};
    for (const side of ['away', 'home']) {
        for (const player of [...sim.teams[side].hitters, ...sim.teams[side].pitchers, ...sim.teams[side].bench]) {
            people[`ID${player.id}`] = {
                id: player.id,
                fullName: player.fullName,
                lastName: player.lastName,
                boxscoreName: player.boxscoreName,
                ...bio(player),
                batSide: { code: player.bats || 'R' },
                pitchHand: { code: player.throws || 'R' }
            };
        }
    }
    // Hora de cada pitcheo: el en vivo revela uno cada PITCH_MS desde que arrancó el simulador
    const initial = game.mode === 'live' ? Math.floor(sim.totalPitches * 0.4) : 0;
    const timeOfSeq = (seq) => new Date(game.mode === 'live' ? BOOT + (seq - initial) * PITCH_MS : game.start + seq * 20000).toISOString();
    const bit = (base) => (base ? personRef(base) : undefined);
    const actionsFor = (play, index) => {
        const list = [];
        const first = play.events[0];
        const previous = previousPlayOf(sim, play);
        if (previous && previous.pitcher.id !== play.pitcher.id) {
            list.push({
                type: 'action',
                isPitch: false,
                isSubstitution: true,
                startTime: timeOfSeq(first.seq),
                // Quién entra (el PRO saca de aquí a quién reemplaza)
                player: { id: play.pitcher.id },
                position: { code: '1', abbreviation: 'P' },
                details: { eventType: 'pitching_substitution', event: 'Pitching Substitution', description: `Pitching Change: ${play.pitcher.fullName} replaces ${previous.pitcher.fullName}.` }
            });
        }
        if (moundVisitAt(play, index)) {
            list.push({ type: 'action', isPitch: false, startTime: timeOfSeq(first.seq), details: { eventType: 'mound_visit', event: 'Mound Visit', description: 'Mound Visit.' } });
        }
        return list;
    };
    // Recorrido de los corredores y del bateador (como liveData.plays.allPlays[].runners): quién anotó, quién fue out
    // y quién intervino (credits, en el del bateador)
    const runnersOf = (play) => {
        const endOf = (person) => {
            if (play.scorers.some((s) => s.id === person.id)) return 'score';
            const at = play.after.bases.findIndex((b) => b && b.id === person.id);
            return at >= 0 ? BASES[at] : null;
        };
        const entry = (person, originBase, end, out) => ({
            movement: { originBase, start: originBase, end: out ? null : end, isOut: !!out, ...(out ? { outBase: '1B', outNumber: play.after.outs } : {}) },
            details: {
                event: play.label,
                runner: personRef(person),
                eventType: play.eventType,
                isScoringEvent: end === 'score' && !out,
                earned: end === 'score' && !out,
                rbi: end === 'score' && !out && play.rbi > 0,
                responsiblePitcher: end === 'score' && !out ? personRef(play.pitcher) : null
            },
            credits: []
        });
        const list = play.before.bases
            .map((person, index) => (person ? { person, origin: BASES[index], end: endOf(person) } : null))
            .filter((item) => item && item.end !== item.origin)
            .map((item) => entry(item.person, item.origin, item.end, false));
        list.unshift({ ...entry(play.batter, null, endOf(play.batter), play.isOut), credits: creditsOf(play, sim.teams[play.fielding]) });
        return list;
    };
    const allPlays = plays.map(({ play, events, complete }, index) => {
        const menOn = play.before.bases.some(Boolean);
        const risp = !!(play.before.bases[1] || play.before.bases[2]);
        const firstSeq = (events[0] || play.events[0]).seq;
        const lastSeq = events.length ? events[events.length - 1].seq : firstSeq;
        return {
            runners: complete ? runnersOf(play) : [],
            result: complete
                ? { type: 'atBat', event: play.label, eventType: play.eventType, description: play.description, rbi: play.rbi, awayScore: play.after.away, homeScore: play.after.home, isOut: play.isOut }
                : { type: 'atBat', awayScore: play.before.away, homeScore: play.before.home },
            about: {
                atBatIndex: index,
                halfInning: play.isTop ? 'top' : 'bottom',
                isTopInning: play.isTop,
                inning: play.inning,
                startTime: timeOfSeq(firstSeq),
                endTime: timeOfSeq(lastSeq),
                isComplete: complete,
                isScoringPlay: complete && play.scorers.length > 0,
                captivatingIndex: complete ? Math.min(100, play.scorers.length * 30 + (play.eventType === 'home_run' ? 30 : 0)) : 0
            },
            count: { balls: events[events.length - 1]?.count.balls ?? 0, strikes: events[events.length - 1]?.count.strikes ?? 0, outs: complete ? play.after.outs : play.before.outs },
            matchup: {
                batter: personRef(play.batter),
                batSide: { code: play.side },
                pitcher: personRef(play.pitcher),
                pitchHand: { code: play.pitcher.throws },
                splits: { batter: `vs_${play.pitcher.throws}HP`, pitcher: `vs_${play.side}HB`, menOnBase: risp ? 'RISP' : menOn ? 'Men_On' : 'Empty' },
                ...(complete ? { postOnFirst: bit(play.after.bases[0]), postOnSecond: bit(play.after.bases[1]), postOnThird: bit(play.after.bases[2]) } : {})
            },
            playEvents: [...actionsFor(play, index), ...events.map(({ seq, ...event }) => ({ ...event, startTime: timeOfSeq(seq), endTime: timeOfSeq(seq) }))]
        };
    });
    const record = (id) => {
        const random = rng(id * 13);
        const wins = 8 + Math.floor(random() * 10);
        const losses = 8 + Math.floor(random() * 10);
        return { wins, losses, leagueRecord: { wins, losses, pct: (wins / (wins + losses)).toFixed(3).replace(/^0/, '') } };
    };
    const team = (id) => ({ id, name: TEAMS[id].name, teamName: TEAMS[id].teamName, abbreviation: TEAMS[id].abbreviation, league: { id: 131 }, sport: { id: 17 }, record: record(id) });
    const timeStamp = `mock_${game.gamePk}_${state.revealed}_${finished ? 'F' : ''}`;
    // Un pospuesto (main) no empezó: sin notas del box ni no-hit
    const started = game.mode !== 'preview' && game.mode !== 'postponed';
    const venueName = TEAMS[game.homeId].venue;

    // Retos ABS y visitas al montículo de lo que ya se jugó
    const abs = { away: { usedSuccessful: 0, usedFailed: 0 }, home: { usedSuccessful: 0, usedFailed: 0 } };
    const visits = { away: 0, home: 0 };
    for (const [index, { play, events }] of plays.entries()) {
        for (const event of events) {
            const review = event.reviewDetails;
            if (!review) continue;
            const side = review.challengeTeamId === game.awayId ? 'away' : 'home';
            abs[side][review.isOverturned ? 'usedSuccessful' : 'usedFailed'] += 1;
        }
        if (moundVisitAt(play, index)) visits[play.fielding] += 1;
    }
    const hits = linescore.teams;
    const lastPlay = plays[plays.length - 1];
    const noHitter = started && !finished && !!lastPlay && lastPlay.play.inning >= 5 && (hits.away.hits === 0 || hits.home.hits === 0);
    const durationMinutes = finished && game.mode !== 'postponed' ? 150 + (game.gamePk % 5) * 9 : undefined;

    const boxscore = buildBoxscore(game, state, linescore);
    const officials = umpiresFor(game);
    const wind = `${4 + (game.gamePk % 9)} mph, ${WINDS[game.gamePk % WINDS.length]}`;
    boxscore.officials = officials;
    boxscore.info = started
        ? [
            { label: 'Umpires', value: `${officials.map((item) => `${{ 'Home Plate': 'HP', 'First Base': '1B', 'Second Base': '2B', 'Third Base': '3B' }[item.officialType]}: ${item.official.fullName}.`).join(' ')} ` },
            { label: 'Weather', value: '84 degrees, Partly Cloudy.' },
            { label: 'Wind', value: `${wind}.` },
            ...(durationMinutes ? [{ label: 'T', value: `${Math.floor(durationMinutes / 60)}:${String(durationMinutes % 60).padStart(2, '0')}.` }] : []),
            { label: 'Venue', value: `${venueName}.` }
        ]
        : [];
    if (finished) {
        const winner = lastPlay.play.after.home > lastPlay.play.after.away ? 'home' : 'away';
        const starter = sim.teams[winner].pitchers[0];
        const starterLine = boxscore.teams[winner].players[`ID${starter.id}`].stats.pitching;
        const hitters = ['away', 'home'].flatMap((side) => sim.teams[side].hitters.map((hitter) => ({ hitter, line: boxscore.teams[side].players[`ID${hitter.id}`].stats.batting })));
        hitters.sort((a, b) => hittingGameScore(b.line) - hittingGameScore(a.line));
        boxscore.topPerformers = [
            ...(starterLine.outs !== undefined
                ? [{ player: { person: { id: starter.id, fullName: starter.fullName }, stats: { pitching: { ...starterLine, summary: `${starterLine.inningsPitched} IP, ${starterLine.earnedRuns} ER, ${starterLine.strikeOuts} K, ${starterLine.baseOnBalls} BB` } } }, type: 'starter', gameScore: pitchingGameScore(starterLine), pitchingGameScore: pitchingGameScore(starterLine) }]
                : []),
            ...hitters.slice(0, 2).map(({ hitter, line }) => ({ player: { person: { id: hitter.id, fullName: hitter.fullName }, stats: { batting: line } }, type: 'hitter', gameScore: hittingGameScore(line), hittingGameScore: hittingGameScore(line) }))
        ];
    }

    return {
        metaData: { timeStamp },
        gameData: {
            game: { pk: game.gamePk, type: 'R', doubleHeader: game.doubleHeader || 'N', gameNumber: game.gameNumber || 1, gamedayType: NO_TRACKING.test(venueName) ? 'Y' : 'E' },
            datetime: { dateTime: new Date(game.start).toISOString(), officialDate: game.dayString, dayNight: dayNightOf(game) },
            status: status(game.mode, finished),
            teams: { away: team(game.awayId), home: team(game.homeId) },
            players: people,
            venue: { id: VENUES[venueName]?.id, name: venueName, fieldInfo: VENUES[venueName]?.fieldInfo },
            weather: { condition: 'Partly Cloudy', temp: '84', wind },
            gameInfo:
                game.mode === 'preview' || game.mode === 'postponed'
                    ? {}
                    : {
                        attendance: 8000 + (game.gamePk % 7) * 650,
                        firstPitch: new Date(game.start).toISOString(),
                        ...(durationMinutes ? { gameDurationMinutes: durationMinutes } : {}),
                        // Detenido: los minutos de demora corren desde que arrancó el simulador
                        ...(game.mode === 'live' && !finished && delayState() ? { delayDurationMinutes: 12 + Math.floor((Date.now() - BOOT) / 60000) } : {})
                    },
            review: { hasChallenges: false, away: { used: 0, remaining: 2 }, home: { used: 0, remaining: 2 } },
            absChallenges: {
                hasChallenges: true,
                away: { ...abs.away, remaining: Math.max(0, 2 - abs.away.usedFailed) },
                home: { ...abs.home, remaining: Math.max(0, 2 - abs.home.usedFailed) }
            },
            moundVisits: { away: { used: visits.away, remaining: 5 - visits.away }, home: { used: visits.home, remaining: 5 - visits.home } },
            flags: { noHitter, perfectGame: false, awayTeamNoHitter: false, awayTeamPerfectGame: false, homeTeamNoHitter: false, homeTeamPerfectGame: false },
            probablePitchers: { away: personRef(sim.teams.away.pitchers[0]), home: personRef(sim.teams.home.pitchers[0]) }
        },
        liveData: {
            plays: { allPlays, currentPlay: allPlays[allPlays.length - 1] },
            linescore,
            boxscore,
            decisions: decisionsFor(state)
        }
    };
};

// ------------------------------------------------------------------ Endpoints

const scheduleGame = (game, params = {}) => {
    const feed = buildFeed(game);
    const { linescore } = feed.liveData;
    // Un pospuesto viene «Final» pero sin marcador ni ganador
    const played = game.mode !== 'preview' && game.mode !== 'postponed';
    const final = played && feed.gameData.status.abstractGameState === 'Final';
    const live = feed.gameData.status.abstractGameState === 'Live';
    const side = (key) => {
        const id = key === 'away' ? game.awayId : game.homeId;
        const other = key === 'away' ? 'home' : 'away';
        return {
            team: { id, name: TEAMS[id].name },
            score: played ? linescore.teams[key].runs : undefined,
            isWinner: final ? linescore.teams[key].runs > linescore.teams[other].runs : undefined,
            leagueRecord: feed.gameData.teams[key].record.leagueRecord,
            probablePitcher: feed.gameData.probablePitchers[key]
        };
    };
    // hydrate=lineups: las alineaciones ya publicadas (como MLB, solo el lado que la tiene)
    const sim = String(params.hydrate || '').includes('lineups') ? simulate(game.gamePk, game.awayId, game.homeId) : null;
    const lineups = {};
    for (const key of ['away', 'home']) {
        if (sim && game.lineups?.[key]) lineups[`${key}Players`] = sim.teams[key].hitters.map((h) => ({ id: h.id, fullName: h.fullName, primaryPosition: { abbreviation: h.pos } }));
    }
    const winnerKey = final ? (linescore.teams.home.runs > linescore.teams.away.runs ? 'home' : 'away') : null;
    const lastComplete = [...feed.liveData.plays.allPlays].reverse().find((play) => play.about.isComplete);
    return {
        gamePk: game.gamePk,
        gameType: 'R',
        doubleHeader: game.doubleHeader || 'N',
        gameNumber: game.gameNumber || 1,
        ...(Object.keys(lineups).length ? { lineups } : {}),
        // El día del juego en RD (el Fantasy arma cada día con esto)
        officialDate: game.dayString,
        gameDate: new Date(game.start).toISOString(),
        status: feed.gameData.status,
        teams: { away: side('away'), home: side('home') },
        venue: { name: TEAMS[game.homeId].venue },
        seriesDescription: 'Regular Season',
        dayNight: dayNightOf(game),
        seriesGameNumber: 1,
        gamesInSeries: 1,
        ifNecessary: 'N',
        seriesStatus: {
            gameNumber: 1,
            totalGames: 1,
            isOver: final,
            isTied: false,
            wins: final ? 1 : 0,
            losses: 0,
            winningTeam: winnerKey ? { id: winnerKey === 'home' ? game.homeId : game.awayId } : undefined,
            description: 'Regular Season'
        },
        flags: { noHitter: feed.gameData.flags.noHitter, perfectGame: false },
        gameInfo: feed.gameData.gameInfo,
        previousPlay: live && lastComplete ? { result: { event: lastComplete.result.event, description: lastComplete.result.description, awayScore: lastComplete.result.awayScore, homeScore: lastComplete.result.homeScore } } : undefined,
        linescore,
        decisions: feed.liveData.decisions
    };
};

// Un pedido de más de un mes es de toda la temporada (calendario PRO, carrera, juegos de un equipo): solo salen los días
// de la regular simulada (del 16 de octubre al 20 de diciembre, lo que dice /league/131) y, para que cuadre con el
// calendario del Lite, los de alrededor de hoy (3 atrás y 7 adelante)
const SEASON_SPAN_DAYS = 31;
const inSimulatedSeason = (day) => {
    const opening = openingOf(day);
    return day >= opening && day <= `${opening.slice(0, 4)}-12-20`;
};

const schedule = (params = {}) => {
    if (params.gamePk) {
        const game = findGame(params.gamePk);
        return game ? { dates: [{ date: game.dayString, games: [scheduleGame(game)] }] } : { dates: [] };
    }
    if (Number(params.leagueId) !== 131) return { dates: [] };
    if (params.gameTypes === 'W') return { dates: [] };
    const start = Date.parse(`${params.startDate}T00:00:00Z`);
    const end = Date.parse(`${params.endDate}T00:00:00Z`);
    const wholeSeason = (end - start) / DAY > SEASON_SPAN_DAYS;
    const today = Date.parse(`${localDay(Date.now())}T00:00:00Z`);
    const dates = [];
    for (let time = start; time <= end; time += DAY) {
        const day = new Date(time).toISOString().slice(0, 10);
        if (wholeSeason && !inSimulatedSeason(day) && (time < today - 3 * DAY || time > today + 7 * DAY)) continue;
        dates.push({ date: day, games: gamesForDay(day).map((game) => scheduleGame(game, params)) });
    }
    return { dates };
};

/** Carreras, récords por situación y récord esperado de una fila simulada (lo que el PRO muestra en Posiciones) */
const standingExtras = (row) => {
    const random = rng(row.id * 211);
    const games = row.wins + row.losses;
    const split = (type, share) => {
        const w = Math.round(row.wins * share);
        const l = Math.round(row.losses * share);
        return { type, wins: w, losses: l, pct: w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : '.000' };
    };
    const home = 0.45 + random() * 0.1;
    const left = 0.25 + random() * 0.1;
    const day = 0.2 + random() * 0.1;
    const close = 0.25 + random() * 0.1;
    const extra = 0.05 + random() * 0.05;
    const winners = 0.4 + random() * 0.2;
    const runsScored = Math.round(games * (4 + random() * 1.5));
    const runsAllowed = Math.max(0, runsScored - Math.round((row.wins - row.losses) * (1.5 + random())));
    const expectedWins = Math.round((games * runsScored ** 1.83) / (runsScored ** 1.83 + runsAllowed ** 1.83 || 1));
    return {
        runsScored,
        runsAllowed,
        runDifferential: runsScored - runsAllowed,
        records: {
            splitRecords: [
                { type: 'lastTen', wins: row.lastWins, losses: 10 - row.lastWins },
                split('home', home),
                split('away', 1 - home),
                split('left', left),
                split('right', 1 - left),
                split('leftHome', left * home),
                split('leftAway', left * (1 - home)),
                split('rightHome', (1 - left) * home),
                split('rightAway', (1 - left) * (1 - home)),
                split('day', day),
                split('night', 1 - day),
                split('oneRun', close),
                split('extraInning', extra),
                split('winners', winners)
            ],
            expectedRecords: [{ type: 'xWinLoss', wins: expectedWins, losses: games - expectedWins }]
        }
    };
};

const standings = (params = {}) => {
    if (Number(params.leagueId) !== 131 || params.standingsTypes !== 'regularSeason') return { records: [] };
    const rows = TEAM_IDS.map((id) => {
        const random = rng(id * 101);
        const wins = 10 + Math.floor(random() * 14);
        const losses = 10 + Math.floor(random() * 14);
        return { id, wins, losses, streak: `${random() < 0.5 ? 'W' : 'L'}${1 + Math.floor(random() * 4)}`, lastWins: Math.floor(random() * 11) };
    }).sort((a, b) => b.wins - b.losses - (a.wins - a.losses));
    const leader = rows[0];
    return {
        records: [{
            standingsType: 'regularSeason',
            teamRecords: rows.map((row, index) => ({
                team: { id: row.id, name: TEAMS[row.id].name },
                rank: String(index + 1),
                wins: row.wins,
                losses: row.losses,
                gamesPlayed: row.wins + row.losses,
                winningPercentage: (row.wins / (row.wins + row.losses)).toFixed(3).replace(/^0/, ''),
                gamesBack: index === 0 ? '-' : String(((leader.wins - row.wins + (row.losses - leader.losses)) / 2).toFixed(1)).replace('.0', ''),
                streak: { streakCode: row.streak },
                ...standingExtras(row),
                eliminationNumber: '-',
                clinched: false
            }))
        }]
    };
};

const stats = (params = {}) => {
    if (Number(params.leagueId) !== 131) return { stats: [] };
    const random = rng([...String(params.sortStat)].reduce((acc, char) => acc + char.charCodeAt(0), 0));
    const generators = {
        homeRuns: () => ({ homeRuns: 3 + Math.floor(random() * 9) }),
        battingAverage: () => {
            const atBats = 120 + Math.floor(random() * 80);
            const hits = Math.round(atBats * (0.28 + random() * 0.08));
            return { avg: (hits / atBats).toFixed(3).replace(/^0/, ''), atBats, hits };
        },
        runsBattedIn: () => ({ rbi: 10 + Math.floor(random() * 20) }),
        onBasePlusSlugging: () => ({ ops: (0.78 + random() * 0.25).toFixed(3).replace(/^0/, '') }),
        hits: () => ({ hits: 20 + Math.floor(random() * 25) }),
        stolenBases: () => ({ stolenBases: 3 + Math.floor(random() * 12) }),
        earnedRunAverage: () => ({ era: (1.2 + random() * 2.2).toFixed(2), inningsPitched: `${30 + Math.floor(random() * 25)}.${Math.floor(random() * 3)}`, strikeOuts: 20 + Math.floor(random() * 35) }),
        strikeouts: () => ({ strikeOuts: 20 + Math.floor(random() * 30) }),
        wins: () => ({ wins: 2 + Math.floor(random() * 5) }),
        saves: () => ({ saves: 3 + Math.floor(random() * 10) }),
        walksAndHitsPerInningPitched: () => ({ whip: (0.85 + random() * 0.45).toFixed(2) })
    };
    const make = generators[params.sortStat];
    if (!make) return { stats: [] };
    const splits = Array.from({ length: Number(params.limit) || 5 }, (_, index) => {
        const teamId = pick(random, TEAM_IDS);
        const team = roster(teamId);
        const player = params.group === 'pitching' ? pick(random, team.pitchers) : pick(random, team.hitters);
        return { rank: index + 1, stat: make(), team: { id: teamId, name: TEAMS[teamId].name }, player: { id: player.id, fullName: player.fullName } };
    });
    const key = Object.keys(splits[0].stat)[0];
    splits.sort((a, b) => (params.order === 'asc' ? 1 : -1) * (parseFloat(a.stat[key]) - parseFloat(b.stat[key])));
    splits.forEach((split, index) => { split.rank = index + 1; });
    return { stats: [{ splits }] };
};

// ------------------------------------------------------------------ Estadísticas de jugadores (página Estadísticas)

const ipText = (outs) => `${Math.floor(outs / 3)}.${outs % 3}`;
const rate = (num, den, digits = 3) => (den ? (num / den).toFixed(digits).replace(/^0(?=\.)/, '') : digits === 3 ? '.000' : '-.--');

/** Línea de bateo inventada pero coherente (H ≤ VB, extra bases ≤ H) */
const hittingLine = (random, player, games) => {
    const ab = Math.round(games * between(random, 2.8, 4.2));
    const h = Math.min(ab, Math.round(ab * player.avg * between(random, 0.85, 1.15)));
    const hr = Math.min(h, Math.round(games * player.power * between(random, 0.05, 0.22)));
    const d = Math.min(h - hr, Math.round(h * between(random, 0.12, 0.25)));
    const t = Math.min(h - hr - d, random() < 0.3 ? 1 : 0);
    const bb = Math.round(ab * between(random, 0.06, 0.14));
    const hbp = random() < 0.4 ? 1 : 0;
    const sf = random() < 0.4 ? 1 : 0;
    const tb = h + d + 2 * t + 3 * hr;
    const obp = (h + bb + hbp) / Math.max(1, ab + bb + hbp + sf);
    const slg = tb / Math.max(1, ab);
    return {
        gamesPlayed: games, plateAppearances: ab + bb + hbp + sf, atBats: ab, runs: Math.round(h * between(random, 0.3, 0.6)), hits: h, doubles: d, triples: t, homeRuns: hr,
        rbi: Math.round(h * between(random, 0.3, 0.7) + hr), baseOnBalls: bb, strikeOuts: Math.round(ab * between(random, 0.14, 0.28)), stolenBases: Math.floor(between(random, 0, games / 4)),
        caughtStealing: random() < 0.3 ? 1 : 0, hitByPitch: hbp, sacFlies: sf, avg: rate(h, ab), obp: rate(obp * 1000, 1000), slg: rate(slg * 1000, 1000), ops: rate((obp + slg) * 1000, 1000)
    };
};

const pitchingLine = (random, player, games, starter) => {
    const outs = Math.round(games * (starter ? between(random, 13, 17) : between(random, 2, 4)));
    const er = Math.round((outs / 27) * player.era);
    const h = Math.round((outs / 3) * between(random, 0.7, 1.1));
    const bb = Math.round((outs / 3) * between(random, 0.25, 0.45));
    return {
        gamesPlayed: games, gamesPitched: games, gamesStarted: starter ? games : 0, inningsPitched: ipText(outs), outs, wins: Math.min(games, player.wins), losses: Math.min(games, player.losses),
        saves: player.saves, holds: starter ? 0 : Math.floor(between(random, 0, 3)), strikeOuts: Math.round((outs / 3) * between(random, 0.7, 1.2)), baseOnBalls: bb, hits: h, earnedRuns: er,
        homeRuns: Math.floor(between(random, 0, games / 3)), era: outs ? ((er * 27) / outs).toFixed(2) : '-.--', whip: outs ? (((h + bb) * 3) / outs).toFixed(2) : '-.--'
    };
};

/** Toda la liga en una temporada: lo que devuelve /stats con playerPool=ALL */
const seasonSplits = (group, season) => {
    const games = Number(season) >= new Date().getUTCFullYear() ? 12 : 50;
    const splits = [];
    for (const teamId of TEAM_IDS) {
        const team = roster(teamId);
        const random = rng(teamId * 131 + Number(season) + (group === 'pitching' ? 7 : 0));
        const people = group === 'pitching' ? team.pitchers : [...team.hitters, ...team.bench];
        people.forEach((player, index) => {
            const played = Math.max(1, Math.round(games * between(random, 0.6, 1)));
            const starter = index < 2 || !!player.rotation;
            const stat = group === 'pitching' ? pitchingLine(random, player, Math.ceil(played / (index === 0 || player.rotation ? 5 : 2)), starter) : hittingLine(random, player, played);
            splits.push({ season: String(season), stat, team: { id: teamId, name: TEAMS[teamId].name }, player: { id: player.id, fullName: player.fullName }, position: { abbreviation: player.pos } });
        });
    }
    return splits;
};

// La temporada simulada abre el 16 de octubre (la de LIDOM S va de octubre de S a enero de S + 1)
const openingOf = (date) => {
    const year = Number(date.slice(0, 4));
    return `${Number(date.slice(5, 7)) >= 9 ? year : year - 1}-10-16`;
};

/** Línea de bateo de un juego (inventada, con conteos enteros coherentes) */
const gameHitting = (random, player) => {
    const ab = 3 + (random() < 0.5 ? 1 : 0);
    let h = 0;
    for (let i = 0; i < ab; i++) if (random() < player.avg) h += 1;
    const hr = h && random() < 0.08 + player.power * 0.12 ? 1 : 0;
    const d = h - hr > 0 && random() < 0.25 ? 1 : 0;
    const t = h - hr - d > 0 && random() < 0.03 ? 1 : 0;
    const bb = random() < 0.35 ? 1 : 0;
    const hbp = random() < 0.04 ? 1 : 0;
    const sf = random() < 0.05 ? 1 : 0;
    return {
        gamesPlayed: 1, plateAppearances: ab + bb + hbp + sf, atBats: ab, runs: hr + (h + bb - hr > 0 && random() < 0.35 ? 1 : 0), hits: h, doubles: d, triples: t, homeRuns: hr,
        rbi: hr + (random() < h * 0.3 ? 1 : 0), baseOnBalls: bb, strikeOuts: Math.min(ab - h, Math.floor(random() * 2.2)), stolenBases: random() < 0.06 ? 1 : 0, caughtStealing: 0, hitByPitch: hbp, sacFlies: sf
    };
};

/** Línea de pitcheo de un juego: el abridor de 4 a 6 entradas, el relevista de 2 a 4 outs */
const gamePitching = (random, player, starter) => {
    const outs = starter ? 12 + Math.floor(random() * 7) : 2 + Math.floor(random() * 3);
    const won = random() < (starter ? 0.4 : 0.08);
    return {
        gamesPlayed: 1, gamesPitched: 1, gamesStarted: starter ? 1 : 0, outs, earnedRuns: Math.floor((outs / 27) * player.era + random()), hits: Math.round((outs / 3) * (0.6 + random() * 0.6)),
        baseOnBalls: Math.floor((outs / 3) * 0.35 + random()), strikeOuts: Math.round((outs / 3) * (0.6 + random() * 0.7)), homeRuns: random() < 0.15 ? 1 : 0,
        wins: won ? 1 : 0, losses: !won && random() < (starter ? 0.35 : 0.06) ? 1 : 0, saves: player.saves && random() < 0.5 ? 1 : 0, holds: 0
    };
};

/** Suma de líneas de un juego, con los promedios recalculados */
const sumLines = (group, lines) => {
    const sum = {};
    for (const line of lines) for (const [key, value] of Object.entries(line)) if (typeof value === 'number') sum[key] = (sum[key] || 0) + value;
    if (group === 'pitching') {
        const outs = sum.outs || 0;
        return { ...sum, inningsPitched: ipText(outs), era: outs ? ((sum.earnedRuns * 27) / outs).toFixed(2) : '-.--', whip: outs ? (((sum.hits + sum.baseOnBalls) * 3) / outs).toFixed(2) : '-.--' };
    }
    const tb = sum.hits + sum.doubles + 2 * sum.triples + 3 * sum.homeRuns;
    const obp = (sum.hits + sum.baseOnBalls + sum.hitByPitch) / Math.max(1, sum.atBats + sum.baseOnBalls + sum.hitByPitch + sum.sacFlies);
    const slg = tb / Math.max(1, sum.atBats);
    return { ...sum, avg: rate(sum.hits, sum.atBats), obp: rate(obp * 1000, 1000), slg: rate(slg * 1000, 1000), ops: rate((obp + slg) * 1000, 1000) };
};

/**
 * /stats?stats=byDateRange: la suma de cada juego del rango desde la apertura (los equipos simulados juegan todos los
 * días). El bateador de la alineación descansa alguno (el receptor de la banca juega cuando descansa el titular); el
 * abridor lanza cuando le toca en la rotación y cada relevista en algo menos de la mitad de los juegos.
 */
const rangeSplits = (group, startDate, endDate) => {
    const opening = openingOf(endDate);
    const from = startDate && startDate > opening ? startDate : opening;
    const first = Math.floor(Date.parse(`${from}T00:00:00Z`) / DAY);
    const last = Math.floor(Date.parse(`${endDate}T00:00:00Z`) / DAY);
    if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return [];
    return TEAM_IDS.flatMap((teamId) => {
        const team = roster(teamId);
        const people = group === 'pitching' ? team.pitchers : [...team.hitters, asHitter(team.bench[0])];
        return people
            .map((player) => {
                const lines = [];
                for (let day = first; day <= last; day++) {
                    const random = rng(player.id * 7 + day * 131 + (group === 'pitching' ? 3 : 0));
                    if (group === 'pitching') {
                        const staff = staffOf(teamId, rotationSlot(teamId, day, false));
                        const starter = staff[0].id === player.id;
                        if (!starter && !(staff.slice(1, 4).some((p) => p.id === player.id) && random() < 0.45)) continue;
                        lines.push(gamePitching(random, player, starter));
                    } else if (teamForGame(teamId, day, false).hitters.some((h) => h.id === player.id) && random() < 0.95) {
                        lines.push(gameHitting(random, player));
                    }
                }
                return lines.length ? { stat: sumLines(group, lines), team: { id: teamId, name: TEAMS[teamId].name }, player: { id: player.id, fullName: player.fullName } } : null;
            })
            .filter(Boolean);
    });
};

/** /teams/stats: la suma de los peloteros de cada equipo (los promedios se recalculan) */
const teamSplits = (group, season) => {
    const sums = new Map();
    for (const split of seasonSplits(group, season)) {
        const sum = sums.get(split.team.id) || { team: split.team, stat: {} };
        for (const [key, value] of Object.entries(split.stat)) if (typeof value === 'number') sum.stat[key] = (sum.stat[key] || 0) + value;
        sums.set(split.team.id, sum);
    }
    const games = Number(season) >= new Date().getUTCFullYear() ? 12 : 50;
    const rate = (n, d, digits = 3) => (d ? (n / d).toFixed(digits).replace(/^0/, '') : '.000');
    return [...sums.values()].map(({ team, stat }) => {
        if (group === 'pitching') {
            const outs = stat.outs || 0;
            const runs = Math.round((stat.earnedRuns || 0) * 1.12);
            const atBats = Math.round((outs || 0) + (stat.hits || 0));
            return {
                team,
                stat: {
                    ...stat, gamesPlayed: games, gamesPitched: games, gamesStarted: games, wins: 0, losses: 0, runs, inningsPitched: ipText(outs),
                    era: outs ? ((stat.earnedRuns * 27) / outs).toFixed(2) : '-.--', whip: outs ? (((stat.hits + stat.baseOnBalls) * 3) / outs).toFixed(2) : '-.--',
                    avg: rate(stat.hits, atBats), saveOpportunities: (stat.saves || 0) + 2, blownSaves: 2
                }
            };
        }
        const singles = stat.hits - (stat.doubles || 0) - (stat.triples || 0) - (stat.homeRuns || 0);
        const totalBases = singles + 2 * (stat.doubles || 0) + 3 * (stat.triples || 0) + 4 * (stat.homeRuns || 0);
        const obp = rate(stat.hits + (stat.baseOnBalls || 0), (stat.atBats || 0) + (stat.baseOnBalls || 0));
        const slg = rate(totalBases, stat.atBats);
        return { team, stat: { ...stat, gamesPlayed: games, avg: rate(stat.hits, stat.atBats), obp, slg, ops: (parseFloat(obp) + parseFloat(slg)).toFixed(3).replace(/^0/, ''), totalBases, leftOnBase: Math.round(games * 6.5) } };
    });
};

const findPerson = (personId) => {
    const teamId = Math.floor(Number(personId) / 1000);
    if (!TEAMS[teamId]) return null;
    const team = roster(teamId);
    const player = [...team.hitters, ...team.pitchers, ...team.bench].find((item) => item.id === Number(personId));
    return player ? { teamId, player } : null;
};

/** /people/{id} con stats(season, gameLog, yearByYear) hidratados */
const person = (personId, params = {}) => {
    const found = findPerson(personId);
    if (!found) throw Object.assign(new Error('not found'), { response: { status: 404 } });
    const { teamId, player } = found;
    const season = Number((String(params.hydrate || '').match(/season=(\d{4})/) || [])[1]) || new Date().getUTCFullYear();
    const group = player.pos === 'P' ? 'pitching' : 'hitting';
    const total = seasonSplits(group, season).find((split) => split.player.id === player.id);
    const random = rng(player.id + season);
    const opponents = TEAM_IDS.filter((id) => id !== teamId);
    const games = Math.min(10, total.stat.gamesPlayed);
    const log = Array.from({ length: games }, (_, index) => {
        const date = new Date(Date.now() - (index + 1) * DAY).toISOString().slice(0, 10);
        const played = gamesForDay(date).find((game) => game.awayId === teamId || game.homeId === teamId);
        const opponent = played ? (played.awayId === teamId ? played.homeId : played.awayId) : opponents[index % opponents.length];
        const stat = group === 'pitching' ? pitchingLine(random, player, 1, player.pos === 'P' && random() < 0.5) : hittingLine(random, player, 1);
        return { season: String(season), date, isHome: index % 2 === 0, isWin: random() < 0.5, opponent: { id: opponent, name: TEAMS[opponent].name }, team: { id: teamId, name: TEAMS[teamId].name }, game: { gamePk: played ? played.gamePk : 900000 + index * 10 + (teamId % 10) }, league: { id: 131 }, stat };
    });
    const years = [season, season - 1, season - 2, season - 3].map((year) => ({ ...seasonSplits(group, year).find((split) => split.player.id === player.id), season: String(year) }));
    const position = player.pos === 'P' ? { code: '1', abbreviation: 'P' } : { code: '9', abbreviation: player.pos };
    return {
        people: [
            {
                id: player.id, fullName: player.fullName, primaryNumber: String((player.id % 90) + 1), currentAge: 22 + (player.id % 14), birthDate: '1998-05-12', birthCity: 'San Pedro de Macorís',
                birthCountry: 'Dominican Republic', height: `6' ${player.id % 4}"`, weight: 180 + (player.id % 40), primaryPosition: position,
                batSide: { code: player.bats || 'R' }, pitchHand: { code: player.throws || 'R' }, currentTeam: { id: teamId, name: TEAMS[teamId].name },
                stats: [
                    { type: { displayName: 'season' }, group: { displayName: group }, splits: [total] },
                    { type: { displayName: 'gameLog' }, group: { displayName: group }, splits: log },
                    { type: { displayName: 'yearByYear' }, group: { displayName: group }, splits: years }
                ]
            }
        ]
    };
};

// ------------------------------------------------------------------ Por situación, duelo (zonas e historial) y movimientos

const ZONE_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '11', '12', '13', '14'];
const tempOf = (value, low, high) => (value >= high ? 'hot' : value >= (low + high) / 2 + (high - low) / 6 ? 'warm' : value <= low ? 'cold' : value <= (low + high) / 2 - (high - low) / 6 ? 'cool' : 'lukewarm');

/** Lo que le batearon a un lanzador (AVG/OBP/SLG en contra) con su línea simulada */
const againstOf = (line) => {
    const atBats = line.outs + line.hits;
    const pa = atBats + line.baseOnBalls;
    const obp = pa ? (line.hits + line.baseOnBalls) / pa : 0;
    const slg = atBats ? (line.hits + 3 * line.homeRuns) / atBats : 0;
    return { ...line, battersFaced: pa, plateAppearances: pa, atBats, avg: rate(line.hits, atBats), obp: rate3(obp), slg: rate3(slg), ops: rate3(obp + slg) };
};

/**
 * /people/{id}/stats: por situación (statSplits: la ficha pide vl,vr,risp,h,a y el duelo vl,vr), zonas calientes
 * (hotColdZones), historial contra un lanzador (vsPlayer) y la postemporada (season). Lo demás no se simula.
 */
const personStats = (personId, params = {}) => {
    const found = findPerson(personId);
    if (!found) throw Object.assign(new Error('not found'), { response: { status: 404 } });
    if (params.leagueId && Number(params.leagueId) !== 131) return { stats: [] };
    const { player } = found;
    const group = params.group === 'pitching' ? 'pitching' : 'hitting';
    const random = rng(player.id * 7 + String(params.sitCodes || params.gameType || '').length);
    const lineFor = (games) => (group === 'pitching' ? againstOf(pitchingLine(random, player, games, false)) : hittingLine(random, player, games));
    if (params.stats === 'statSplits') {
        const names = { vl: 'vs Left', vr: 'vs Right', risp: 'Scoring Position', h: 'Home', a: 'Away' };
        const season = String(params.season || new Date().getUTCFullYear());
        const codes = String(params.sitCodes || 'vl,vr').split(',').filter((code) => names[code]);
        return {
            stats: [{
                type: { displayName: 'statSplits' },
                group: { displayName: group },
                splits: codes.map((code) => ({ season, split: { code, description: names[code] }, league: { id: 131 }, gameType: 'R', stat: lineFor(code === 'risp' ? 4 : 7) }))
            }]
        };
    }
    const extra = rng(player.id * 17 + Number(params.season || 0));
    const pitcher = player.pos === 'P';
    if (params.stats === 'hotColdZones') {
        const metrics = pitcher ? ['numberOfPitches', 'battingAverage', 'onBasePlusSlugging'] : ['battingAverage', 'onBasePlusSlugging', 'exitVelocity'];
        return {
            stats: [{
                type: { displayName: 'hotColdZones' },
                splits: metrics.map((name) => ({
                    stat: {
                        name,
                        zones: ZONE_IDS.map((zone) => {
                            const inside = zone[0] === '0';
                            if (name === 'numberOfPitches') return { zone, value: `${Math.round(between(extra, 3, inside ? 30 : 45))}.00` };
                            if (name === 'exitVelocity') {
                                const value = between(extra, inside ? 84 : 76, inside ? 99 : 90);
                                return { zone, value: value.toFixed(2), temp: tempOf(value, 80, 96) };
                            }
                            const base = name === 'battingAverage' ? (pitcher ? 0.25 : player.avg) : (pitcher ? 0.7 : player.avg * 2.6);
                            const value = base * between(extra, inside ? 0.6 : 0.2, inside ? 1.6 : 0.9);
                            return { zone, value: rate3(value), temp: tempOf(value, base * 0.6, base * 1.35) };
                        })
                    }
                }))
            }]
        };
    }
    if (params.stats === 'vsPlayer') {
        const opponent = findPerson(params.opposingPlayerId);
        if (!opponent) return { stats: [] };
        const pa = 2 + Math.floor(extra() * 9);
        const ab = Math.max(1, pa - 1);
        const h = Math.round(ab * player.avg);
        return {
            stats: [{
                type: { displayName: 'vsPlayer' },
                group: { displayName: 'hitting' },
                splits: [{
                    season: String(new Date().getUTCFullYear() - 1),
                    stat: { plateAppearances: pa, atBats: ab, hits: h, doubles: 0, triples: 0, homeRuns: h > 1 ? 1 : 0, baseOnBalls: pa - ab, strikeOuts: Math.round(ab * 0.25), hitByPitch: 0, sacFlies: 0, rbi: h },
                    team: { id: found.teamId },
                    opponent: { id: opponent.teamId },
                    gameType: 'R'
                }]
            }]
        };
    }
    // Repertorio, abanico y los pedidos combinados de la ficha PRO no se simulan
    if (params.stats && params.stats !== 'season') return { stats: [] };
    return { stats: [{ splits: [{ stat: lineFor(4) }] }] };
};

/** /transactions: unas cuantas firmas y cambios recientes */
const transactions = (params = {}) => {
    const end = Date.parse(`${params.endDate}T12:00:00Z`) || Date.now();
    const kinds = [['SFA', 'signed free agent'], ['REL', 'released'], ['TR', 'traded'], ['ASG', 'assigned']];
    return {
        transactions: TEAM_IDS.flatMap((teamId, index) => {
            const team = roster(teamId);
            return [0, 1].map((k) => {
                const [typeCode, verb] = kinds[(index + k) % kinds.length];
                const person = team.hitters[(index * 2 + k) % 9];
                const other = TEAM_IDS[(index + 1) % TEAM_IDS.length];
                return {
                    id: teamId * 10 + k,
                    typeCode,
                    date: new Date(end - (index * 2 + k) * DAY).toISOString().slice(0, 10),
                    effectiveDate: new Date(end - (index * 2 + k) * DAY).toISOString().slice(0, 10),
                    person: { id: person.id, fullName: person.fullName },
                    toTeam: { id: teamId, name: TEAMS[teamId].name },
                    ...(typeCode === 'TR' ? { fromTeam: { id: other, name: TEAMS[other].name } } : {}),
                    description: `${TEAMS[teamId].name} ${verb} ${person.fullName}.`
                };
            });
        })
    };
};

const get = async (url, params = {}) => {
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1(\.1)?/, '');
    let match;
    if ((match = path.match(/^\/game\/(\d+)\/feed\/live\/diffPatch$/))) {
        const game = findGame(match[1]);
        if (!game) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        const feed = buildFeed(game);
        return params.startTimecode === feed.metaData.timeStamp ? [] : feed;
    }
    if ((match = path.match(/^\/game\/(\d+)\/feed\/live$/))) {
        const game = findGame(match[1]);
        if (!game) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        return buildFeed(game);
    }
    if ((match = path.match(/^\/game\/(\d+)\/winProbability$/))) {
        const game = findGame(match[1]);
        if (!game) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        return winProbability(game);
    }
    if ((match = path.match(/^\/people\/(\d+)\/stats$/))) return personStats(match[1], params);
    if ((match = path.match(/^\/game\/(\d+)\/boxscore$/))) {
        const game = findGame(match[1]);
        if (!game) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        return buildFeed(game).liveData.boxscore;
    }
    if (path === '/schedule') return schedule(params);
    if (path === '/standings') return standings(params);
    if (path === '/stats') {
        // Últimos días (los que vienen calientes): seis juegos de cada uno
        if (params.stats === 'byDateRange') return Number(params.leagueId) === 131 ? { stats: [{ splits: rangeSplits(params.group, params.startDate, params.endDate) }] } : { stats: [] };
        if (params.playerPool === 'ALL' && !params.sortStat) return Number(params.leagueId) === 131 ? { stats: [{ splits: seasonSplits(params.group, params.season) }] } : { stats: [] };
        return stats(params);
    }
    if (path === '/teams/stats') return Number(params.leagueIds) === 131 ? { stats: [{ splits: teamSplits(params.group, params.season) }] } : { stats: [] };
    if (path === '/teams') return { teams: TEAM_IDS.map((id) => ({ id, name: TEAMS[id].name, abbreviation: TEAMS[id].abbreviation })) };
    if ((match = path.match(/^\/teams\/(\d+)\/roster$/))) {
        const team = roster(Number(match[1]));
        return { roster: [...team.hitters, ...team.pitchers, ...team.bench].map((player) => ({ person: { id: player.id, fullName: player.fullName }, jerseyNumber: String((player.id % 90) + 1), position: { abbreviation: player.pos } })) };
    }
    if ((match = path.match(/^\/people\/(\d+)$/))) return person(match[1], params);
    // Varios a la vez (?personIds=…): la ficha de cada uno con su juego a juego (los últimos 5 del fantasy PRO)
    if (path === '/people') return { people: String(params.personIds || '').split(',').filter((id) => findPerson(id)).map((id) => person(id, params).people[0]) };
    if (path === '/transactions') return transactions(params);
    if ((match = path.match(/^\/league\/(\d+)$/))) {
        // La temporada pedida (?season=, la pasada del calendario PRO) o la del año en curso
        const year = /^\d{4}$/.test(String(params.season ?? '')) ? Number(params.season) : new Date().getUTCFullYear();
        // LIDOM simulada: la regular empezó el 16 de octubre (el simulador tiene juegos todos los días)
        const dates =
            Number(match[1]) === 131
                ? {
                      seasonDateInfo: {
                          seasonId: String(year),
                          seasonStartDate: `${year}-10-01`,
                          regularSeasonStartDate: `${year}-10-16`,
                          regularSeasonEndDate: `${year}-12-20`,
                          postSeasonStartDate: `${year}-12-23`,
                          postSeasonEndDate: `${year + 1}-01-31`,
                          seasonEndDate: `${year + 1}-01-31`,
                          offSeasonEndDate: `${year + 1}-09-30`,
                          qualifierPlateAppearances: 2.7,
                          qualifierOutsPitched: 2.4
                      },
                      seasonState: 'inseason'
                  }
                : {};
        return { leagues: [{ id: Number(match[1]), season: String(year), numGames: 50, ...dates }] };
    }
    throw Object.assign(new Error(`mock: ruta sin simular ${path}`), { response: { status: 404 } });
};

module.exports = { get, simulate, findGame, buildFeed, gamesForDay };

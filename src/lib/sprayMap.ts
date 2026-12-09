// El parque visto desde arriba para las tarjetas de hit y de out del Lite: la bola sale hacia el punto que marcó MLB
// (el del cuadro de Gameday: donde cayó o donde la fildearon), el fildeador más cercano corre hacia ella y los outs se
// marcan donde se hicieron. Lógica pura: se prueba en sprayMap.test.ts.
import type { AtBat } from '../types';
import { gamedayToFeet, polar, wallAt, type Feet, type Park } from './flight';
import type { OutVariant } from './playEvents';

export type MapPoint = [number, number];

// Cuadro de 100 × 100 con home abajo. La distancia va con la potencia 0,6: el cuadro interior sale grande (se ven los
// corredores) y los jardines más apretados, pero la dirección es exacta y la profundidad guarda el orden (un elevado al
// center corto cae antes que uno a la cerca). La 2da base queda a 38 unidades de home y la cerca de 400 pies a unas 75.
export const MAP_HOME: MapPoint = [50, 92];
const POWER = 0.6;
const SCALE = 38 / Math.pow(127.3, POWER);

/** Pies (home en 0, 0; +y al center, +x a primera) → punto del mapa */
export const toMap = (feet: Feet): MapPoint => {
    const r = Math.hypot(feet.x, feet.y);
    if (r < 0.01) return [...MAP_HOME];
    const k = (SCALE * Math.pow(r, POWER)) / r;
    return [MAP_HOME[0] + feet.x * k, MAP_HOME[1] - feet.y * k];
};

const BASE_FEET: Feet[] = [
    { x: 0, y: 0 },
    { x: 63.6, y: 63.6 },
    { x: 0, y: 127.3 },
    { x: -63.6, y: 63.6 }
];
/** Home, 1ra, 2da y 3ra en el mapa (en ese orden, como BASES del diamante) */
export const MAP_BASES: MapPoint[] = BASE_FEET.map(toMap);

const pts = (list: MapPoint[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** El dibujo fijo del parque: territorio bueno hasta la cerca, tierra del cuadro, grama interior y el montículo */
export const mapField = (park: Park) => {
    const fence: MapPoint[] = [];
    for (let a = -45; a <= 45.001; a += 3) fence.push(toMap(polar(a, wallAt(park, a))));
    // La tierra: arco de 95 pies desde el montículo, de línea a línea
    const dirt: MapPoint[] = [MAP_HOME, toMap({ x: 90.2, y: 90.2 })];
    for (let phi = 18; phi <= 162; phi += 8) dirt.push(toMap({ x: 95 * Math.cos((phi * Math.PI) / 180), y: 60.5 + 95 * Math.sin((phi * Math.PI) / 180) }));
    dirt.push(toMap({ x: -90.2, y: 90.2 }));
    const grass = [{ x: 0, y: 8 }, { x: 57, y: 63.6 }, { x: 0, y: 120 }, { x: -57, y: 63.6 }].map(toMap);
    return {
        fair: pts([MAP_HOME, ...fence]),
        fence: `M${fence.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}`,
        lines: [fence[0], fence[fence.length - 1]],
        dirt: pts(dirt),
        grass: pts(grass),
        mound: toMap({ x: 0, y: 60.5 })
    };
};

export interface Batted {
    /** Dónde la marcó MLB, en pies y en el mapa */
    land: Feet;
    at: MapPoint;
    /** Pies desde home y ángulo (grados; negativo = lado del left) */
    dist: number;
    deg: number;
    /** Rodado (va por el piso) o en el aire, con su altura máxima en pies */
    ground: boolean;
    apex: number;
    traj: string | null;
    /** Cuánto tarda en llegar (ms) */
    ms: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** El batazo del turno donde lo marcó MLB; null si no lo marcó (entonces va la animación de siempre) */
export const battedOf = (atBat: Pick<AtBat, 'pitches'> | null | undefined): Batted | null => {
    const hit = [...(atBat?.pitches ?? [])].reverse().find((pitch) => pitch.hit && pitch.hit.x != null && pitch.hit.y != null)?.hit;
    if (!hit || hit.x == null || hit.y == null) return null;
    const land = gamedayToFeet(hit.x, hit.y);
    const dist = Math.hypot(land.x, land.y);
    const traj = hit.traj ?? null;
    const la = hit.la ?? null;
    const air = /popup|fly|line/i.test(traj ?? '');
    const ground = /ground|bunt_grounder/i.test(traj ?? '') || (!air && la !== null && la < 8);
    const popup = /popup/i.test(traj ?? '') || (la !== null && la >= 50);
    // Altura: la del ángulo de salida (sin él, una media de su trayectoria); el elevado al cuadro sube mucho más
    const angle = la !== null ? clamp(la, 0, 80) : popup ? 65 : /fly/i.test(traj ?? '') ? 30 : /line/i.test(traj ?? '') ? 14 : 0;
    const apex = ground ? 0 : popup ? Math.max(90, (dist * Math.tan((angle * Math.PI) / 180)) / 4) : clamp((dist * Math.tan((angle * Math.PI) / 180)) / 4, 8, 140);
    const ms = ground ? Math.round(clamp(380 + dist * 2.6, 450, 950)) : popup ? 1400 : Math.round(clamp(650 + dist * 2, 800, 1500));
    return { land, at: toMap(land), dist, deg: (Math.atan2(land.x, land.y) * 180) / Math.PI, ground, apex, traj, ms };
};

// La bola en el aire: sube en la pantalla (0,07 por pie) y se agranda (como si se acercara a la cámara de arriba)
const LIFT = 0.07;
const GROW = 110;

export interface BallFrame {
    /** La sombra en el piso */
    x: number;
    y: number;
    /** Cuánto sube la bola sobre su sombra y cuánto crece */
    lift: number;
    scale: number;
}

/** El recorrido de la bola de home al punto, en `steps` tramos: el rodado sale rápido, se frena y da botes */
export const ballFrames = (batted: Pick<Batted, 'land' | 'ground' | 'apex'>, steps = 16): BallFrame[] =>
    Array.from({ length: steps + 1 }, (_, index) => {
        const p = index / steps;
        const s = batted.ground ? 1 - (1 - p) * (1 - p) : p;
        const height = batted.ground ? Math.abs(Math.sin(p * Math.PI * 3)) * 3 * (1 - p) : 4 * batted.apex * p * (1 - p);
        const [x, y] = toMap({ x: batted.land.x * s, y: batted.land.y * s });
        return { x, y, lift: height * LIFT, scale: 1 + height / GROW };
    });

export interface TrackKey {
    /** Momento (0-1 del total) */
    at: number;
    /** La bola (ya subida por la altura) y cuánto crece */
    x: number;
    y: number;
    scale: number;
    /** Su sombra en el piso y qué tan oscura */
    sx: number;
    sy: number;
    shadow: number;
}

/**
 * Todo el recorrido de la bola en una sola pista (la web y la app la animan igual): de home al punto marcado y después
 * cada tiro en línea recta (`legMs` cada uno), un poco por el aire a la mitad.
 */
export const ballTrack = (batted: Pick<Batted, 'land' | 'ground' | 'apex' | 'ms' | 'at'>, throws: MapPoint[], legMs: number) => {
    const total = batted.ms + throws.length * legMs;
    const flight = ballFrames(batted);
    const keys: TrackKey[] = flight.map((frame, index) => ({ at: ((index / (flight.length - 1)) * batted.ms) / total, x: frame.x, y: frame.y - frame.lift, scale: frame.scale, sx: frame.x, sy: frame.y, shadow: 0.45 }));
    let from = batted.at;
    throws.forEach((to, index) => {
        const start = batted.ms + index * legMs;
        const mid: MapPoint = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        keys.push({ at: (start + legMs / 2) / total, x: mid[0], y: mid[1] - 2, scale: 1.2, sx: mid[0], sy: mid[1], shadow: 0.3 });
        keys.push({ at: (start + legMs) / total, x: to[0], y: to[1], scale: 1, sx: to[0], sy: to[1], shadow: 0.45 });
        from = to;
    });
    return { total, keys };
};

// Dónde se para cada uno a la defensa (1 lanzador … 9 right; sin el receptor, que va aparte)
const FIELDERS: Feet[] = [
    { x: 0, y: 60.5 },
    polar(40, 108),
    polar(17, 150),
    polar(-40, 108),
    polar(-17, 150),
    polar(-28, 290),
    polar(0, 315),
    polar(28, 290)
];

/** El que va por la bola: el más cercano al punto (el receptor si es un toque o un elevado cerca de home) */
export const fielderFor = (land: Feet): MapPoint => {
    if (Math.hypot(land.x, land.y) < 35) return toMap({ x: 0, y: -4 });
    const nearest = FIELDERS.reduce((best, spot) => (Math.hypot(spot.x - land.x, spot.y - land.y) < Math.hypot(best.x - land.x, best.y - land.y) ? spot : best));
    return toMap(nearest);
};

/** Después de llegar al punto: a qué bases tiran, dónde se marca cada out y el corredor que pisa home en el sacrificio */
export const outPlan = (variant: OutVariant, at: MapPoint): { throws: MapPoint[]; outsAt: MapPoint[]; runner?: [MapPoint, MapPoint] } => {
    const [, first, second, third] = MAP_BASES;
    switch (variant) {
        case 'ground':
            return { throws: [first], outsAt: [first] };
        case 'force':
            return { throws: [second], outsAt: [second] };
        case 'dp':
            return { throws: [second, first], outsAt: [second, first] };
        case 'tp':
            return { throws: [third, second, first], outsAt: [third, second, first] };
        case 'sac':
            return { throws: [], outsAt: [at], runner: [third, MAP_BASES[0]] };
        default:
            return { throws: [], outsAt: [at] };
    }
};

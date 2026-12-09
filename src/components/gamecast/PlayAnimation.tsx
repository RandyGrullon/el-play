import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions, type TextStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Pattern, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { lastName } from '../../lib/format';
import type { OutVariant, PlayEvent } from '../../lib/playEvents';
import { useIsPro } from '../../lib/pro';
import { useMotion } from '../../lib/motion';
import { legsOf, runnerPaths, walkPaths, type RunnerPath } from '../../lib/runners';
import { parkFor } from '../../lib/flight';
import { MAP_BASES, MAP_HOME, ballTrack, battedOf, fielderFor, mapField, outPlan, type TrackKey } from '../../lib/sprayMap';
import { alpha, fonts, inkOn } from '../../theme/tokens';
import { PlayerPhoto, TeamLogo, Txt } from '../ui';
import { ProPlayAnimation } from '../pro/animaciones/ProPlayAnimation';
import { MissedCard } from '../pro/animaciones/MissedCard';
import { playHaptic } from '../pro/animaciones/haptics';
import { hasProScene } from '../pro/animaciones/scenes';
import { ReplayTag } from './ReplayTag';
import { Confetti, type Burst } from './Confetti';
import { HomeRunFlight, homeRunFlightMs } from './HomeRunFlight';

// Animaciones de jugada en el juego en vivo (calcadas de la web): fin de entrada, ponche, hit, doble, triple, jonrón,
// outs, reto del ABS, base por bolas, error, robo, emergentes, cambio de lanzador, cambio en el marcador, la victoria (o el dejado en el
// terreno) al terminar y el campeonato cuando ese juego da el título; con el logo y los colores del equipo protagonista.
// Se cierran solas o al tocarlas y solo ocupan la parte de arriba. Con «reducir movimiento» en el teléfono solo aparecen
// y desaparecen.

// Las del modo PRO (WP/PB, carrera…) no llegan al Lite; si alguna llegara, dura como un hit. El error dura como el hit
const HOLD: Record<PlayEvent['kind'], number> = {
    inning: 2800,
    k: 2300,
    single: 2120,
    double: 2340,
    triple: 2560,
    hr: 3300,
    win: 3400,
    champion: 6000,
    pinchHitter: 2800,
    pinchRunner: 2800,
    out: 2300,
    abs: 3000,
    walk: 2120,
    steal: 2700,
    pitchingChange: 3000,
    lead: 2800,
    walkoff: 4300,
    error: 2120,
    wildPitch: 2120,
    run: 2120,
    noHitter: 2800,
    missed: 2120
};
const STAGE_H = 430;
const EXIT = 380;

// Reto del ABS: la zona en pies (vista del receptor) dentro de un cuadro de 200×250, centrada (0,9 pies en y = 226),
// que se pinta a 172×215
const ABS_FT = 60;
const absX = (ft: number) => Math.min(188, Math.max(12, 100 + ft * ABS_FT));
const absY = (ft: number) => Math.min(232, Math.max(12, 226 - (ft - 0.9) * ABS_FT));
const ABS_SCALE = 172 / 200;

// Trayectoria de la bola en cada tipo de out (cuadro de 100×100, home abajo): puntos [x, y, tamaño] y dónde la atrapan
type Point = [number, number, number];
const OUT_PATHS: Record<OutVariant, { legs: Point[][]; outsAt: [number, number][]; runner?: [number, number][] }> = {
    ground: { legs: [[[50, 88, 1], [44, 76, 1], [40, 66, 1], [36, 58, 1]], [[36, 58, 1], [86, 52, 1]]], outsAt: [[86, 52]] },
    line: { legs: [[[50, 88, 1], [22, 42, 1]]], outsAt: [[22, 42]] },
    fly: { legs: [[[50, 88, 1], [50, 58, 2], [50, 28, 1.7], [50, 10, 1]]], outsAt: [[50, 10]] },
    pop: { legs: [[[50, 88, 1], [52, 72, 2.2], [56, 64, 1.7], [60, 62, 1]]], outsAt: [[60, 62]] },
    force: { legs: [[[50, 88, 1], [42, 70, 1], [36, 58, 1]], [[36, 58, 1], [50, 16, 1]]], outsAt: [[50, 16]] },
    dp: { legs: [[[50, 88, 1], [42, 70, 1], [36, 58, 1]], [[36, 58, 1], [50, 16, 1]], [[50, 16, 1], [86, 52, 1]]], outsAt: [[50, 16], [86, 52]] },
    tp: { legs: [[[50, 88, 1], [30, 66, 1], [14, 52, 1]], [[14, 52, 1], [50, 16, 1]], [[50, 16, 1], [86, 52, 1]]], outsAt: [[14, 52], [50, 16], [86, 52]] },
    sac: { legs: [[[50, 88, 1], [64, 56, 2], [74, 32, 1.6], [80, 20, 1]]], outsAt: [[80, 20]], runner: [[14, 52], [50, 88]] }
};
const LEG_MS = 340;
const BASES: [number, number][] = [
    [50, 88],
    [86, 52],
    [50, 16],
    [14, 52]
];
const DIAMOND = 92; // el cuadrito de 100×100 se pinta a 92 px
const k = DIAMOND / 100;

// El jonrón con el batazo marcado: el campo aparece, la bola sale a los 450 ms y la tarjeta espera a que caiga
const FLIGHT_DELAY = 450;
// …y la escena es más alta (sin tapar la barra de abajo)
const FLIGHT_STAGE_H = 570;

// Hits: los corredores salen a la vez (380 ms por base) cuando ya entró la tarjeta
const RUN_START = 620;
const RUN_LEG = 380;

// Robo: el corredor sale, el tiro llega a la base casi a la vez y después se sabe si fue quieto o out
const STEAL_START = 450;
const STEAL_RUN = 650;
const STEAL_THROW = 430;

/** Tamaño de la palabra grande según su renglón más largo (para que quepa al lado del diamante en un teléfono) */
const bigSize = (word: string) => {
    const longest = Math.max(...word.split('|').map((line) => [...line].length));
    return longest <= 4 ? 74 : longest <= 6 ? 54 : longest <= 8 ? 44 : longest <= 10 ? 32 : 28;
};

/** Puntos del diamante (cuadro de 100) que recorre un corredor; anotar es volver a home */
const routeOf = (path: Pick<RunnerPath, 'from' | 'to'>, bases: [number, number][] = BASES) =>
    Array.from({ length: path.to - path.from + 1 }, (_, step) => bases[(path.from + step) % 4]);

// Hit u out con el batazo marcado (como en la web): el parque desde arriba, de 124 px. La bola sale a los 420 ms, el
// fildeador reacciona a los 150 y en el hit llega 240 ms después que la bola.
const MAP = 124;
const km = MAP / 100;
const BALL_START = 420;
const REACT = 150;
const HIT_LATE = 240;
/** Con el mapa la palabra tiene menos ancho: más chica mientras más larga («HIT», «DOBLE», «TRIPLE») */
const mapWordSize = (word: string) => {
    const length = [...word].length;
    return length <= 3 ? 64 : length <= 5 ? 50 : length <= 6 ? 44 : 38;
};

// Curvas de la web
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const BOUNCE = Easing.bezier(0.3, 1.5, 0.5, 1);
const BOUNCE_BIG = Easing.bezier(0.3, 1.6, 0.5, 1);
const native = Platform.OS !== 'web';

// «Reducir movimiento» del sistema (se lee una vez y se sigue con el cambio)
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
    .then((value) => (reduceMotion = value))
    .catch(() => undefined);
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) => (reduceMotion = value));

// r0…r3: cada corredor del hit (bases recorridas); g0…g3: el que anota se desvanece; field: el vuelo del jonrón;
// leadPop: el salto del número del que anotó en el cambio en el marcador
const NAMES = ['stage', 'card', 'logo', 'sub', 'kicker', 'runner', 'rays', 'trail', 'ball', 'zone', 'k', 'shake', 'label', 'wipe', 'scoreline', 'glow', 'trophy', 'panel', 'shutter', 'nextLogo', 'outP', 'inP', 'arrows', 'm0', 'm1', 'm2', 'd0', 'd1', 'd2', 'b1', 'b2', 'b3', 'r0', 'r1', 'r2', 'r3', 'g0', 'g1', 'g2', 'g3', 'field', 'rbiPop', 'plus', 'scorePop', 'leadPop', 'absHead', 'absZone', 'absBall', 'absBox', 'absVerdict', 'scan', 'ring', 'dot0', 'dot1', 'dot2', 'fielder', 'land'] as const;
type Name = (typeof NAMES)[number];
// Empiezan «en reposo» (1): los saltos de «+N» y del marcador, que se reinician con cada carrera
const REST: Name[] = ['rbiPop', 'scorePop'];

/** Punto de la curva del jonrón (Q de 30,400 a 330,70 pasando por 150,-60) con el avance suave de la web */
const homerPoint = (t: number) => {
    const p = t * t * (3 - 2 * t);
    const a = (1 - p) * (1 - p);
    const b = 2 * (1 - p) * p;
    const c = p * p;
    return [a * 30 + b * 150 + c * 330, a * 400 + b * -60 + c * 70];
};

/** Rayas diagonales del fondo de las tarjetas (repeating-linear-gradient de la web) */
const Stripes: React.FC<{ color: string; id: string }> = ({ color, id }) => (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
            <Pattern id={`st${id}`} patternUnits="userSpaceOnUse" width={34} height={34} patternTransform="rotate(30)">
                <Rect x={22} y={0} width={12} height={34} fill={color} />
            </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#st${id})`} opacity={0.18} />
    </Svg>
);

/** Logo en círculo blanco con sombra (pa-logo) */
const Badge: React.FC<{ team: PlayEvent['team']; size: number; pad: number; ring?: boolean }> = ({ team, size, pad, ring }) => (
    <View
        style={[
            { width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
            ring && { borderWidth: 6, borderColor: 'rgba(255,255,255,0.35)' },
            Platform.select({ web: { boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }, default: { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 } }) as object
        ]}
    >
        <TeamLogo team={team} size={size - pad * 2 - (ring ? 12 : 0)} />
    </View>
);

/**
 * La animación de jugada del juego en vivo. En el modo PRO las jugadas con datos reales (batazo, corredores, base por
 * bolas, robo, error, relevo, sin hit…) y «Te lo perdiste» las pinta el PRO (components/pro/animaciones); el resto
 * (fin de entrada, emergentes, victoria y campeonato) sigue con la del Lite. Sin PRO, todo va con la del Lite (que tiene
 * su propia base por bolas, error, robo, relevo, cambio en el marcador y dejado en el terreno).
 */
export const PlayAnimation: React.FC<{ event: PlayEvent; onDone: () => void }> = ({ event, onDone }) => {
    const pro = useIsPro();
    return pro ? <ProPlay event={event} onDone={onDone} /> : <LitePlayAnimation event={event} onDone={onDone} />;
};

const ProPlay: React.FC<{ event: PlayEvent; onDone: () => void }> = ({ event, onDone }) => {
    const motion = useMotion();
    const lite = event.kind !== 'missed' && !hasProScene(event);
    // Las del Lite en PRO también vibran (victoria y campeonato); las PRO vibran en su momento
    useEffect(() => {
        if (lite) playHaptic(event.kind, motion.animate);
        // Una vez por jugada
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    if (event.kind === 'missed') return event.missed ? <MissedCard summary={event.missed} away={event.away} home={event.home} onClose={onDone} /> : <Skip onDone={onDone} />;
    if (!lite) return <ProPlayAnimation event={event} onDone={onDone} />;
    return <LitePlayAnimation event={event} onDone={onDone} />;
};

/** Sin nada que mostrar: pasa la cola */
const Skip: React.FC<{ onDone: () => void }> = ({ onDone }) => {
    useEffect(() => {
        onDone();
        // Una vez
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
};

/** La animación del Lite (en PRO también la de fin de entrada, emergentes, victoria y campeonato) */
export const LitePlayAnimation: React.FC<{ event: PlayEvent; onDone: () => void }> = ({ event, onDone }) => {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const window = useWindowDimensions();
    const W = Math.min(window.width, 480);
    // Jonrón: cuánto vuela la bola (null si MLB no marcó dónde cayó: entonces va la curva de siempre)
    const flight = event.kind === 'hr' ? homeRunFlightMs(event.atBat) : null;
    const landAt = flight !== null ? FLIGHT_DELAY + flight : 0;
    const H = (flight !== null ? Math.min(FLIGHT_STAGE_H, Math.max(STAGE_H, window.height - 120)) : STAGE_H) + insets.top;
    const [reduce] = useState(() => reduceMotion);
    const [v] = useState(() => Object.fromEntries(NAMES.map((name) => [name, new Animated.Value((name === 'stage' && !reduce) || REST.includes(name) ? 1 : 0)])) as Record<Name, Animated.Value>);
    const [letterValues] = useState(() => Array.from({ length: 24 }, () => new Animated.Value(0)));
    // Cambio en el marcador: la mitad del que anotó crece (flexGrow no va por el hilo nativo: valor aparte y sin él)
    const [grow] = useState(() => new Animated.Value(0));
    // Etiqueta «Repetición» (solo al repetir una jugada del historial)
    const [tag] = useState(() => new Animated.Value(reduce ? 1 : 0));
    const doneRef = useRef(onDone);
    useEffect(() => {
        doneRef.current = onDone;
    });
    const closeRef = useRef<() => void>(() => undefined);
    const id = useId().replace(/[^a-zA-Z0-9]/g, '');

    const { kind, team, rival, atBat } = event;
    const on = inkOn(team.color);
    const second = team.color2 || on;
    const outPath = kind === 'out' && event.out ? OUT_PATHS[event.out.variant] : null;
    const outTotal = outPath ? outPath.legs.length * LEG_MS + (event.out?.variant === 'fly' || event.out?.variant === 'sac' ? 260 : 0) : 0;
    // Hits y bases por bolas: quién corre y cuántas entran (del marcador; si no se sabe, las impulsadas)
    const rbi = atBat?.rbi ?? 0;
    const scored = event.runs ? event.runs.count : rbi;
    // El error (o la interferencia) va con la tarjeta del hit y corren como en un sencillo
    const runnerCard = kind === 'single' || kind === 'double' || kind === 'triple' || kind === 'walk' || kind === 'error';
    // En la base por bolas solo entra carrera con las bases llenas
    const walkBases = kind === 'walk' ? event.bases ?? (scored > 0 ? { first: true, second: true, third: true } : null) : null;
    const forced = kind === 'walk' ? walkPaths(walkBases) : [];
    // …y los que no van forzados se quedan quietos en su base (un recorrido de cero bases: se ven, sin moverse)
    const stay = ([1, 2, 3] as const)
        .filter((base) => (base === 1 ? walkBases?.first : base === 2 ? walkBases?.second : walkBases?.third) && !forced.some((path) => path.from === base))
        .map((base): RunnerPath => ({ from: base, to: base, batter: false }));
    const hitPaths =
        kind === 'walk' ? [...stay, ...forced] : kind === 'single' || kind === 'double' || kind === 'triple' || kind === 'error' ? runnerPaths(kind === 'error' ? 'single' : kind, event.bases ?? null, scored) : [];
    const runLegs = Math.max(0, ...hitPaths.map(legsOf));
    // Hit u out con el punto que marcó MLB: el parque visto desde arriba, la bola va a ese punto, el fildeador más
    // cercano corre por ella y el out se marca donde se hizo (sin el punto queda el diamante de siempre). Igual que la web.
    const batted = useMemo(() => ((runnerCard && kind !== 'walk') || (kind === 'out' && event.out) ? battedOf(atBat) : null), [atBat, kind, runnerCard, event.out]);
    const plan = batted && kind === 'out' && event.out ? outPlan(event.out.variant, batted.at) : null;
    const fielder = batted ? fielderFor(batted.land) : null;
    const field = useMemo(() => (batted ? mapField(parkFor(event.venue)) : null), [batted, event.venue]);
    const track = useMemo(() => (batted ? ballTrack(batted, plan?.throws ?? [], LEG_MS) : null), [batted, plan]);
    // Lo que dura el out con el punto: el batazo, los tiros y (en el sacrificio) el corredor que entra
    const outMs = batted && plan ? batted.ms + plan.throws.length * LEG_MS + (plan.runner ? 600 : 0) : 0;
    // La palabra grande de la tarjeta del hit, la base por bolas y el robo («BASE|POR BOLAS» va en dos renglones)
    const cardWord =
        kind === 'walk'
            ? t(`anim.walk_${event.walk ?? 'bb'}`)
            : kind === 'steal'
              ? t(event.steal?.caught ? 'anim.caught' : 'anim.steal')
              : runnerCard
                ? t(`anim.${kind}`)
                : '';
    // Marcador del equipo al bate antes y después de la jugada: sube con cada corredor que pisa home. En el cambio en el
    // marcador, el lado del que anotó.
    const runsSide = team.id === event.away.id ? 'away' : 'home';
    const score = event.runs ? { before: event.runs[runsSide] - event.runs.count, after: event.runs[runsSide] } : null;
    const [runsIn, setRunsIn] = useState(() => (reduce ? hitPaths.filter((path) => path.to === 4).length : 0));
    // Cambio en el marcador: el número del que anotó pasa del de antes al de ahora a mitad de la animación
    const [leadScored, setLeadScored] = useState(reduce);

    useLayoutEffect(() => {
        const running: Animated.CompositeAnimation[] = [];
        const timers: ReturnType<typeof setTimeout>[] = [];
        let closed = false;
        // Cada paso: valor, hasta dónde, cuánto dura y cuándo empieza (en reducido todo queda en su sitio de una vez)
        const go = (value: Animated.Value, toValue: number, duration: number, delay = 0, easing: (x: number) => number = EASE) => {
            if (reduce) {
                value.setValue(toValue);
                return;
            }
            const animation = Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: native });
            running.push(animation);
            animation.start();
        };
        const letters = (count: number, duration: number, start: number, step: number, easing?: (x: number) => number) => letterValues.slice(0, count).forEach((value, index) => go(value, 1, duration, start + index * step, easing));
        // Letras de la palabra (la «|» solo separa los renglones)
        const word = (text: string) => [...text.replace(/\|/g, '')].length;

        if (reduce) {
            v.stage.setValue(0);
            running.push(Animated.timing(v.stage, { toValue: 1, duration: 200, useNativeDriver: native }));
            running[0].start();
        }
        if (event.replay) go(tag, 1, 300, 180);

        if (runnerCard) {
            go(v.card, 1, 480);
            go(v.logo, 1, 520, 220);
            letters(word(cardWord), 300, 300, 60);
            go(v.sub, 1, 300, 650);
            // Todos corren a la vez: el bateador a su base, los que anotan cruzan home (+1 y sube el marcador) y el resto
            // avanza. Sin movimiento cada uno queda ya en su base (los que anotaron no se ven) y la cuenta, completa.
            let runs = 0;
            const score = () => {
                runs += 1;
                setRunsIn(runs);
                v.rbiPop.setValue(0);
                go(v.rbiPop, 1, 360, 0, BOUNCE_BIG);
                v.plus.setValue(0);
                go(v.plus, 1, 700, 0, Easing.out(Easing.quad));
                v.scorePop.setValue(0);
                go(v.scorePop, 1, 320, 0, BOUNCE_BIG);
            };
            // La bola va a donde la marcó MLB; el fildeador llega tarde (por eso es hit)
            if (batted) {
                go(v.ball, 1, batted.ms, BALL_START, Easing.linear);
                go(v.fielder, 1, Math.max(200, batted.ms - REACT + HIT_LATE), BALL_START + REACT, Easing.bezier(0.3, 0.1, 0.4, 1));
                go(v.land, 1, 320, BALL_START + batted.ms);
            }
            hitPaths.forEach((path, index) => {
                const legs = legsOf(path);
                const arrive = RUN_START + RUN_LEG * legs;
                if (legs > 0) go(v[`r${index}` as Name], legs, RUN_LEG * legs, RUN_START, Easing.linear);
                if (path.to === 4) {
                    go(v[`g${index}` as Name], 1, 200, arrive);
                    if (!reduce) timers.push(setTimeout(score, arrive));
                } else go(v[`b${path.to}` as Name], 1, 120, arrive);
            });
        } else if (kind === 'steal' && event.steal) {
            const { base, caught } = event.steal;
            const arrive = STEAL_START + STEAL_RUN;
            go(v.card, 1, 480);
            go(v.logo, 1, 520, 220);
            go(v.kicker, 1, 260, 260);
            // Se barre al final: sale rápido y frena llegando a la base
            go(v.runner, 1, STEAL_RUN, STEAL_START, Easing.bezier(0.3, 0.1, 0.3, 1));
            // El tiro llega un poco antes que el corredor si lo atrapan y un poco después si llega quieto
            go(v.ball, 1, STEAL_THROW, arrive - STEAL_THROW - (caught ? 80 : -60), Easing.linear);
            if (caught) go(v.m0, 1, 300, arrive + 40);
            else if (base < 4) go(v[`b${base}` as Name], 1, 160, arrive);
            letters(word(cardWord), 260, arrive + 120, 45, BOUNCE);
            go(v.sub, 1, 260, arrive + 380);
            // Robo del home: «+1» salta cuando aparece «Entra la carrera»
            if (base === 4 && !caught) {
                v.scorePop.setValue(0);
                go(v.scorePop, 1, 320, arrive + 380, BOUNCE_BIG);
            }
        } else if (kind === 'hr' && flight !== null) {
            // El batazo de verdad: primero el vuelo sobre el parque y, al caer, el logo, «¡JONRÓN!» y el confeti
            go(v.rays, 1, landAt + 2600, 0, Easing.out(Easing.quad));
            go(v.field, 1, 380, 60);
            go(v.kicker, 1, 300, 120);
            go(v.logo, 1, 650, landAt + 80);
            letters(word(t('anim.hr')), 360, landAt + 300, 55, BOUNCE_BIG);
            go(v.sub, 1, 300, landAt + 800);
        } else if (kind === 'hr') {
            go(v.rays, 1, 3600, 0, Easing.out(Easing.quad));
            go(v.trail, 1, 900, 100, Easing.in(Easing.quad));
            timers.push(setTimeout(() => go(v.trail, 0, 300), 1150));
            go(v.ball, 1, 900, 100, Easing.linear);
            go(v.logo, 1, 700, 850);
            letters(word(t('anim.hr')), 360, 1150, 55, BOUNCE_BIG);
            go(v.kicker, 1, 300, 1000);
            go(v.sub, 1, 300, 1700);
        } else if (kind === 'k') {
            go(v.zone, 1, 700, 380);
            go(v.k, 1, 420, 150, Easing.bezier(0.5, 0, 0.75, 0));
            go(v.shake, 1, 280, 440, Easing.linear);
            go(v.logo, 1, 420, 600);
            go(v.label, 1, 420, 700);
            go(v.sub, 1, 300, 950);
        } else if (kind === 'out' && event.out && batted && plan && track) {
            go(v.card, 1, 420);
            go(v.logo, 1, 460, 180);
            // La bola al punto real, el fildeador llega justo y después los tiros a las bases del out
            go(v.ball, 1, track.total, 320, Easing.linear);
            go(v.fielder, 1, Math.max(200, batted.ms - REACT), 320 + REACT, Easing.bezier(0.3, 0.1, 0.4, 1));
            go(v.land, 1, 320, 320 + batted.ms);
            // Cada out donde se hizo: el atrapado en el punto o el tiro que llega a su base
            plan.outsAt.forEach((_, index) => go(v[`m${index}` as Name], 1, 300, 320 + batted.ms + (plan.throws.length ? (index + 1) * LEG_MS : 0)));
            // Sacrificio: con la bola atrapada, el de tercera pisa y entra
            if (plan.runner) go(v.runner, 1, 520, 320 + batted.ms + 80);
            const outWord = event.out.variant === 'dp' ? t('anim.doublePlay') : event.out.variant === 'tp' ? t('anim.triplePlay') : t('anim.outWord');
            letters(word(outWord.replace(' ', '')), 260, 320 + outMs, 50, BOUNCE);
            for (let index = 0; index < Math.min(3, event.out.outs); index++) go(v[`d${index}` as Name], 1, 320, 380 + outMs + index * 80);
            go(v.sub, 1, 260, 420 + outMs);
        } else if (kind === 'out' && outPath && event.out) {
            go(v.card, 1, 420);
            go(v.logo, 1, 460, 180);
            go(v.ball, 1, outTotal, 320, Easing.linear);
            outPath.outsAt.forEach((_, index) => {
                const at = 320 + Math.round(((index + outPath.legs.length - outPath.outsAt.length + 1) / outPath.legs.length) * outTotal);
                go(v[`m${index}` as Name], 1, 300, at);
            });
            if (outPath.runner) go(v.runner, 1, 420, 320 + outTotal);
            const outWord = event.out.variant === 'dp' ? t('anim.doublePlay') : event.out.variant === 'tp' ? t('anim.triplePlay') : t('anim.outWord');
            letters(word(outWord.replace(' ', '')), 260, 320 + outTotal, 50, BOUNCE);
            for (let index = 0; index < Math.min(3, event.out.outs); index++) go(v[`d${index}` as Name], 1, 320, 380 + outTotal + index * 80);
            go(v.sub, 1, 260, 420 + outTotal);
        } else if (kind === 'pinchHitter' || kind === 'pinchRunner' || kind === 'pitchingChange') {
            go(v.card, 1, 460);
            letters(word(t(kind === 'pitchingChange' ? 'anim.reliever' : 'anim.sub')), 280, 260, 50);
            go(v.outP, 1, 500, 800);
            go(v.arrows, 1, 600, 700, Easing.bezier(0.6, 0, 0.2, 1));
            go(v.inP, 1, 560, 950);
        } else if (kind === 'win' || kind === 'walkoff') {
            go(v.wipe, 1, 520, 0, Easing.bezier(0.7, 0, 0.2, 1));
            go(v.logo, 1, 600, 380);
            if (kind === 'walkoff') {
                // En el terreno: las letras caen de golpe, la pantalla tiembla y salen dos ráfagas de papelitos
                go(v.kicker, 1, 420, 300);
                letters(word(t('anim.walkoff')), 360, 640, 35, Easing.bezier(0.5, 0, 0.75, 0));
                go(v.shake, 1, 300, 1000, Easing.linear);
                go(v.scoreline, 1, 380, 1300);
                go(v.sub, 1, 300, 1600);
            } else {
                letters(word(t('anim.win')), 340, 620, 50, BOUNCE);
                go(v.scoreline, 1, 380, 1100);
                go(v.sub, 1, 300, 1350);
            }
        } else if (kind === 'lead' && event.lead) {
            // Las dos mitades entran, el número del que anotó cambia y su mitad crece (en el empate quedan iguales)
            go(v.shutter, 1, 380);
            go(v.panel, 1, 380, 300);
            letters(word(t(`anim.lead_${event.lead.change}`)), 340, 520, 40, BOUNCE_BIG);
            if (!reduce) timers.push(setTimeout(() => setLeadScored(true), 760));
            go(v.leadPop, 1, 560, 560, BOUNCE_BIG);
            if (event.lead.change !== 'tie') {
                if (reduce) grow.setValue(1);
                else {
                    const animation = Animated.timing(grow, { toValue: 1, duration: 700, delay: 820, easing: EASE, useNativeDriver: false });
                    running.push(animation);
                    animation.start();
                }
            }
            go(v.sub, 1, 300, 1100);
        } else if (kind === 'abs' && event.abs) {
            go(v.panel, 1, 220);
            go(v.absHead, 1, 380, 120);
            go(v.absZone, 1, 420, 160);
            go(v.absBall, 1, 420, 420, BOUNCE_BIG);
            // Lo que se repite mientras revisan: la línea que barre la zona, el anillo de la bola y los puntitos
            const loop = (animation: Animated.CompositeAnimation) => {
                if (reduce) return;
                running.push(animation);
                animation.start();
            };
            const timing = (value: Animated.Value, toValue: number, duration: number, easing: (x: number) => number) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: native });
            if (event.abs.phase === 'checking') {
                letters(word(t('anim.absChecking')), 280, 520, 45);
                loop(Animated.loop(Animated.sequence([timing(v.scan, 1, 1050, Easing.inOut(Easing.ease)), timing(v.scan, 0, 1050, Easing.inOut(Easing.ease))])));
                loop(Animated.loop(timing(v.ring, 1, 1200, Easing.out(Easing.quad))));
                (['dot0', 'dot1', 'dot2'] as const).forEach((name, index) =>
                    loop(Animated.sequence([Animated.delay(index * 180), Animated.loop(Animated.sequence([timing(v[name], 1, 480, Easing.inOut(Easing.ease)), timing(v[name], 0, 480, Easing.inOut(Easing.ease)), Animated.delay(240)]))]))
                );
            } else {
                // La zona destella en el color de la decisión y la palabra cae letra por letra
                go(v.absBox, 1, 620, 600, Easing.linear);
                go(v.absVerdict, 1, 420, 640, Easing.bezier(0.5, 0, 0.75, 0));
                letters(word(t(event.abs.call === 'ball' ? 'anim.absBall' : 'anim.absStrike')), 340, 900, 55, BOUNCE_BIG);
                // Sin movimiento el destello no se queda encendido
                if (reduce) v.absBox.setValue(0);
            }
            go(v.sub, 1, 300, event.abs.phase === 'checking' ? 900 : 1300);
        } else if (kind === 'champion') {
            go(v.glow, 1, 1600, 200);
            go(v.trophy, 1, 900, 300, Easing.bezier(0.2, 0.9, 0.3, 1.2));
            go(v.logo, 1, 600, 1050);
            letters(word(t('anim.champions')), 380, 1300, 60, BOUNCE_BIG);
            go(v.kicker, 1, 500, 1900);
            go(v.sub, 1, 400, 2200);
        } else {
            go(v.shutter, 1, 380);
            go(v.panel, 1, 360, 360);
            go(v.nextLogo, 1, 560, 900);
        }

        // Salida (sola al terminar o al tocar)
        const close = () => {
            if (closed) return;
            closed = true;
            const exit = (value: Animated.Value, toValue: number, duration = EXIT, delay = 0) => {
                const animation = Animated.timing(value, { toValue, duration, delay, easing: EASE, useNativeDriver: native });
                running.push(animation);
                animation.start();
            };
            if (event.replay) exit(tag, 0, 200);
            if (reduce) exit(v.stage, 0);
            else if (runnerCard || kind === 'steal' || kind === 'out' || kind === 'pinchHitter' || kind === 'pinchRunner' || kind === 'pitchingChange') exit(v.card, 2);
            else if (kind === 'inning' || kind === 'lead') {
                exit(v.panel, 2, 200);
                exit(v.shutter, 2, EXIT, 120);
            } else exit(v.stage, 0);
            timers.push(setTimeout(() => doneRef.current(), EXIT + 160));
        };
        closeRef.current = close;
        const hold = outPath
            ? batted && plan
                ? Math.max(HOLD.out, 320 + outMs + 1500)
                : HOLD.out + (outPath.legs.length - 1) * LEG_MS
            : flight !== null
              ? landAt + 2900
              : hitPaths.length
                ? Math.max(HOLD[kind], RUN_START + runLegs * RUN_LEG + 1300, batted ? BALL_START + batted.ms + HIT_LATE + 1100 : 0)
                : kind === 'abs' && event.abs?.phase === 'checking'
                  ? 2600
                  : HOLD[kind];
        // Con menos movimiento el jonrón sale ya caído: un poco más de tiempo para leer la distancia
        timers.push(setTimeout(close, reduce ? Math.min(hold, flight !== null ? 3200 : 1600) : hold));

        return () => {
            closed = true;
            timers.forEach(clearTimeout);
            running.forEach((animation) => animation.stop());
        };
        // Una animación por jugada
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ---------------------------------------------------------------- piezas comunes
    const pop = (value: Animated.Value, scales: number[], at: number[], rotate?: string[]) => ({
        opacity: value.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 1] }),
        transform: [{ scale: value.interpolate({ inputRange: at, outputRange: scales }) }, ...(rotate ? [{ rotate: value.interpolate({ inputRange: at, outputRange: rotate }) }] : [])]
    });
    const fade = (value: Animated.Value, max = 1) => ({ opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0, max] }) });

    const kicker: TextStyle = { fontFamily: fonts.extrabold, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: on, opacity: 0.85 };
    const subStyle: TextStyle = { fontFamily: fonts.semibold, fontSize: 13, color: on };
    const big = (size: number, color = on): TextStyle => ({ fontFamily: fonts.condensed, fontSize: size, lineHeight: size * 0.95, color, includeFontPadding: false });

    /** Letras de la palabra grande, cada una con su entrada */
    const letters = (text: string, size: number, offset = 0, color = on, spacing = 0) => (
        <View style={{ flexDirection: 'row', columnGap: spacing }}>
            {[...text].map((char, index) => {
                const value = letterValues[Math.min(offset + index, letterValues.length - 1)];
                let transform: object[];
                // En el terreno cada letra cae de golpe (ya se ve al 70 % de su caída)
                const opacity = kind === 'walkoff' ? value.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }) : value.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
                if (kind === 'hr') transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [-size * 1.2, 0] }) }, { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) }];
                else if (kind === 'out' || kind === 'steal') transform = [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [2, 1] }) }];
                else if (kind === 'win') transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [size * 0.8, 0] }) }, { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ['6deg', '0deg'] }) }];
                else if (kind === 'walkoff') transform = [{ scale: value.interpolate({ inputRange: [0, 0.7, 1], outputRange: [2.6, 0.94, 1] }) }];
                else if (kind === 'champion') transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.9, 0] }) }, { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }];
                else if (kind === 'lead') transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.9, 0] }) }, { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) }];
                // ABS: «REVISANDO» sube un poco; la decisión cae desde arriba
                else if (kind === 'abs' && event.abs?.phase === 'result') transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [-size * 1.1, 0] }) }, { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.3, 1] }) }];
                else if (kind === 'abs') transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [size * 0.5, 0] }) }];
                else transform = [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [size * 0.6, 0] }) }];
                return (
                    <Animated.Text
                        key={index}
                        style={[
                            big(size, color),
                            (kind === 'champion' || (kind === 'abs' && size > 60)) && Platform.select({ web: { textShadow: '0 4px 12px rgba(0,0,0,0.5)' } as object, default: { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 12, textShadowOffset: { width: 0, height: 4 } } }),
                            { opacity, transform: transform as never }
                        ]}
                    >
                        {char === ' ' ? ' ' : char}
                    </Animated.Text>
                );
            })}
        </View>
    );

    /** La palabra grande en uno o dos renglones («BASE|POR BOLAS»); cada renglón sigue la numeración de letras del anterior */
    const bigWord = (text: string, size = bigSize(text), color = on, center = false) => (
        <View style={center ? { alignItems: 'center' } : undefined}>
            {text.split('|').map((line, index, all) => (
                <React.Fragment key={index}>{letters(line, size, [...all.slice(0, index).join('')].length, color)}</React.Fragment>
            ))}
        </View>
    );

    const cardShadow = Platform.select({ web: { boxShadow: '0 18px 40px rgba(0,0,0,0.35)' }, default: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 40, shadowOffset: { width: 0, height: 18 }, elevation: 12 } }) as object;
    const scoreline = (size: number, color: string) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Badge team={event.away} size={46} pad={6} />
            <Txt style={big(size, color)}>
                {event.away.runs} – {event.home.runs}
            </Txt>
            <Badge team={event.home} size={46} pad={6} />
        </View>
    );

    // ---------------------------------------------------------------- cada jugada
    // Tarjeta del hit, la base por bolas y el robo: entra por la derecha y sale por la izquierda
    const hitCard = [
        styles.card,
        { top: insets.top + 70, height: 168, backgroundColor: team.color },
        cardShadow,
        {
            opacity: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: [0, 1, 1, 0] }),
            transform: [
                { translateX: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: [W * 1.15, -W * 0.03, 0, -W * 1.15] }) },
                { skewX: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: ['-8deg', '2deg', '0deg', '8deg'] }) }
            ]
        }
    ];
    /** El diamante de la tarjeta con sus tres bases, que se encienden al llegar alguien (b1…b3) */
    const diamondBases = (
        <>
            <Svg width={DIAMOND} height={DIAMOND} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
                <Path d="M50 88 L86 52 L50 16 L14 52 Z" fill="none" stroke={on} strokeOpacity={0.45} strokeWidth={3} />
            </Svg>
            {BASES.slice(1).map(([x, y], index) => (
                <Animated.View
                    key={index}
                    style={{
                        position: 'absolute',
                        left: (x - 8) * k,
                        top: (y - 8) * k,
                        width: 16 * k,
                        height: 16 * k,
                        backgroundColor: on,
                        transform: [{ rotate: '45deg' }],
                        opacity: v[(['b1', 'b2', 'b3'] as const)[index]].interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] })
                    }}
                />
            ))}
        </>
    );

    // Para el lector de pantalla: «320 pies por el center»
    const mapLabel = batted ? `${t('anim.feet', { ft: Math.round(batted.dist) })} ${t(batted.deg < -15 ? 'anim.toLeft' : batted.deg > 15 ? 'anim.toRight' : 'anim.toCenter')}` : '';

    /** Un punto del mapa (cuadro de 100) en la tarjeta: círculo de `size` px centrado ahí */
    const mapDot = ([x, y]: [number, number], size: number) => ({ position: 'absolute' as const, left: x * km - size / 2, top: y * km - size / 2, width: size, height: size, borderRadius: size / 2 });

    /** El parque desde arriba (como en la web): la bola con su sombra, el fildeador, el punto marcado y lo de cada jugada */
    const fieldMap = (children: React.ReactNode, label: string) => {
        if (!batted || !field || !fielder || !track) return null;
        const [hx, hy] = MAP_HOME;
        const [lx, ly] = batted.at;
        const input = track.keys.map((key) => key.at);
        const along = (pick: (key: TrackKey) => number) => v.ball.interpolate({ inputRange: input, outputRange: track.keys.map(pick) });
        return (
            <View style={{ width: MAP, height: MAP }} accessible accessibilityRole="image" accessibilityLabel={label}>
                <Svg width={MAP} height={MAP} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
                    <Polygon points={field.fair} fill={on} fillOpacity={0.13} />
                    <Polygon points={field.dirt} fill={on} fillOpacity={0.16} />
                    <Polygon points={field.grass} fill={on} fillOpacity={0.1} />
                    {field.lines.map(([x, y], index) => (
                        <Line key={index} x1={hx} y1={hy} x2={x} y2={y} stroke={on} strokeOpacity={0.5} strokeWidth={1} />
                    ))}
                    <Path d={field.fence} fill="none" stroke={on} strokeOpacity={0.75} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                    <Circle cx={field.mound[0]} cy={field.mound[1]} r={1.8} fill={on} fillOpacity={0.35} />
                    <Path d={`M${hx - 2.6} ${hy - 1.6} H${hx + 2.6} V${hy + 0.6} L${hx} ${hy + 2.6} L${hx - 2.6} ${hy + 0.6} Z`} fill={on} />
                </Svg>
                {/* Las bases, que se encienden al llegar alguien (b1…b3) */}
                {MAP_BASES.slice(1).map(([x, y], index) => (
                    <Animated.View
                        key={index}
                        style={{
                            position: 'absolute',
                            left: (x - 3.5) * km,
                            top: (y - 3.5) * km,
                            width: 7 * km,
                            height: 7 * km,
                            backgroundColor: on,
                            transform: [{ rotate: '45deg' }],
                            opacity: v[(['b1', 'b2', 'b3'] as const)[index]].interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] })
                        }}
                    />
                ))}
                {/* El punto que marcó MLB (y, si fue por el aire, cuántos pies) */}
                <Animated.View pointerEvents="none" style={[mapDot([lx, ly], 11 * km), { borderWidth: 1.4, borderColor: on }, pop(v.land, [0.3, 1.25, 1], [0, 0.5, 1])]} />
                {!batted.ground && (
                    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: Math.min(88, Math.max(12, lx)) * km - 40, width: 80, top: (ly - 8) * km - 13, alignItems: 'center' }, fade(v.land)]}>
                        <Txt style={{ fontFamily: fonts.extrabold, fontSize: 7.5 * km, color: on }}>{t('anim.feet', { ft: Math.round(batted.dist) })}</Txt>
                    </Animated.View>
                )}
                {/* El fildeador del otro equipo corre por la bola */}
                <Animated.View
                    pointerEvents="none"
                    style={[
                        mapDot(fielder, 6.8 * km),
                        {
                            backgroundColor: rival.color,
                            borderWidth: 1.2,
                            borderColor: '#fff',
                            transform: [
                                { translateX: v.fielder.interpolate({ inputRange: [0, 1], outputRange: [0, (lx - fielder[0]) * km] }) },
                                { translateY: v.fielder.interpolate({ inputRange: [0, 1], outputRange: [0, (ly - fielder[1]) * km] }) }
                            ]
                        }
                    ]}
                />
                {children}
                {/* La sombra por el piso y la bola encima, subiendo y creciendo con la altura */}
                <Animated.View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: hx * km - 2.6 * km,
                        top: hy * km - 1.3 * km,
                        width: 5.2 * km,
                        height: 2.6 * km,
                        borderRadius: 2.6 * km,
                        backgroundColor: '#000',
                        opacity: along((key) => key.shadow),
                        transform: [{ translateX: along((key) => (key.sx - hx) * km) }, { translateY: along((key) => (key.sy - hy) * km) }]
                    }}
                />
                <Animated.View
                    pointerEvents="none"
                    style={[
                        mapDot(MAP_HOME, 6 * km),
                        {
                            backgroundColor: '#fff',
                            borderWidth: 1.2,
                            borderColor: second,
                            transform: [{ translateX: along((key) => (key.x - hx) * km) }, { translateY: along((key) => (key.y - hy) * km) }, { scale: along((key) => key.scale) }]
                        }
                    ]}
                />
            </View>
        );
    };

    /**
     * Las carreras que entran (el total en el diamante y un «+1» que salta en home) y los corredores del hit, en el
     * diamante de siempre (escala `s`, BASES) o en el parque (km, MAP_BASES)
     */
    const runnersAndRuns = (s: number, bases: [number, number][], size: { rbiY: number; plusY: number; rbi: number; plus: number; batter: number; other: number; border: number }) => (
        <>
            {scored > 0 && (
                <Animated.View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: size.rbiY * s - size.rbi / 2,
                        alignItems: 'center',
                        opacity: v.rbiPop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
                        transform: [{ scale: v.rbiPop.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }]
                    }}
                >
                    <Txt style={[big(size.rbi), { lineHeight: size.rbi }]}>+{runsIn}</Txt>
                </Animated.View>
            )}
            <Animated.View
                pointerEvents="none"
                style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: size.plusY * s - 9,
                    alignItems: 'center',
                    opacity: v.plus.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] }),
                    transform: [{ translateY: v.plus.interpolate({ inputRange: [0, 0.3, 1], outputRange: [4, -6, -16] }) }]
                }}
            >
                <Txt size={size.plus} weight="black" color={on} style={{ lineHeight: 18 }}>
                    +1
                </Txt>
            </Animated.View>
            {hitPaths.map((path, index) => {
                const route = routeOf(path, bases);
                const [x0, y0] = route[0];
                const dot = path.batter ? size.batter : size.other;
                const value = v[`r${index}` as Name];
                const steps = route.map((_, step) => step);
                return (
                    <Animated.View
                        key={index}
                        style={{
                            position: 'absolute',
                            left: x0 * s - dot / 2,
                            top: y0 * s - dot / 2,
                            width: dot,
                            height: dot,
                            borderRadius: dot / 2,
                            backgroundColor: '#fff',
                            borderWidth: size.border,
                            borderColor: second,
                            opacity: path.to === 4 ? v[`g${index}` as Name].interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 1,
                            transform:
                                route.length > 1
                                    ? [
                                          { translateX: value.interpolate({ inputRange: steps, outputRange: route.map(([x]) => (x - x0) * s) }) },
                                          { translateY: value.interpolate({ inputRange: steps, outputRange: route.map(([, y]) => (y - y0) * s) }) }
                                      ]
                                    : []
                        }}
                    />
                );
            })}
        </>
    );

    let body: React.ReactNode;
    if (runnerCard) {
        const drivesIn = rbi > 0 ? t('anim.drivesIn', { count: rbi }) : undefined;
        // Sin impulsadas, el error dice cómo se embasó (por error o por interferencia); lo demás, contra quién
        const subText = drivesIn ?? (kind === 'error' ? t(event.reach === 'interference' ? 'anim.reachInterference' : 'anim.reachError') : t('anim.vs', { pitcher: atBat?.pitcher.name ?? '' }));
        body = (
            <Animated.View style={hitCard}>
                <Stripes color={on} id={id} />
                <Animated.View style={pop(v.logo, [0, 1.18, 1], [0, 0.7, 1], ['-30deg', '6deg', '0deg'])}>
                    <Badge team={team} size={batted ? 56 : 74} pad={batted ? 7 : 9} />
                </Animated.View>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt style={kicker} numberOfLines={1}>
                        {team.abbrev} · {atBat?.batter.name}
                    </Txt>
                    {/* La base por bolas en uno o dos renglones, al tamaño que quepa junto al diamante (o al parque) */}
                    {kind === 'walk' ? bigWord(cardWord) : letters(cardWord, batted ? mapWordSize(cardWord) : 74)}
                    <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 }, fade(v.sub, 0.9)]}>
                        <Txt style={[subStyle, { flexShrink: 1 }]} numberOfLines={1}>
                            {subText}
                        </Txt>
                        {/* El marcador del equipo, que sube con cada carrera que entra */}
                        {score && score.after > score.before && (
                            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 999, backgroundColor: alpha(on, 0.16) }}>
                                <Txt style={[subStyle, { fontFamily: fonts.extrabold }]}>{team.abbrev}</Txt>
                                <Animated.Text style={[big(16), { lineHeight: 18, transform: [{ scale: v.scorePop.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }] }]}>
                                    {Math.min(score.after, score.before + runsIn)}
                                </Animated.Text>
                            </View>
                        )}
                    </Animated.View>
                </View>
                {batted ? (
                    fieldMap(runnersAndRuns(km, MAP_BASES, { rbiY: 76, plusY: 84, rbi: 18, plus: 12, batter: 11, other: 10, border: 1.5 }), [drivesIn, mapLabel].filter(Boolean).join(' · '))
                ) : (
                    <View style={{ width: DIAMOND, height: DIAMOND }} accessible={!!drivesIn} accessibilityRole={drivesIn ? 'image' : undefined} accessibilityLabel={drivesIn}>
                        {diamondBases}
                        {runnersAndRuns(k, BASES, { rbiY: 52, plusY: 74, rbi: 26, plus: 15, batter: 14, other: 12, border: 2 })}
                    </View>
                )}
            </Animated.View>
        );
    } else if (kind === 'steal' && event.steal) {
        const { base, caught, runner: who } = event.steal;
        const [x0, y0] = BASES[base - 1];
        const [x1, y1] = BASES[base % 4];
        // El tiro sale del receptor (o del lanzador, si se roban el home)
        const [bx, by] = base === 4 ? [50, 52] : BASES[0];
        const home = base === 4 && !caught;
        body = (
            <Animated.View style={hitCard}>
                <Stripes color={on} id={id} />
                <Animated.View style={pop(v.logo, [0, 1.18, 1], [0, 0.7, 1], ['-30deg', '6deg', '0deg'])}>
                    <Badge team={team} size={74} pad={9} />
                </Animated.View>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Animated.Text style={[kicker, fade(v.kicker, 0.85)]} numberOfLines={1}>
                        {team.abbrev} · {t(caught ? `anim.caughtTo_${base}` : `anim.stealTo_${base}`)}
                    </Animated.Text>
                    {bigWord(cardWord)}
                    <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 }, fade(v.sub, 0.9)]}>
                        <Txt style={[subStyle, { flexShrink: 1 }]} numberOfLines={1}>
                            {who ?? ''}
                        </Txt>
                        {/* Robo del home: entra la carrera */}
                        {home && (
                            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 999, backgroundColor: alpha(on, 0.16) }}>
                                <Txt style={[subStyle, { fontFamily: fonts.extrabold }]}>{t('anim.runScores')}</Txt>
                                <Animated.Text style={[big(16), { lineHeight: 18, transform: [{ scale: v.scorePop.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }] }]}>+1</Animated.Text>
                            </View>
                        )}
                    </Animated.View>
                </View>
                <View style={{ width: DIAMOND, height: DIAMOND }}>
                    {diamondBases}
                    {/* El corredor (con el color de su equipo) se barre a la base y el tiro llega */}
                    <Animated.View
                        style={{
                            position: 'absolute',
                            left: x0 * k - 7,
                            top: y0 * k - 7,
                            width: 14,
                            height: 14,
                            borderRadius: 7,
                            backgroundColor: '#fff',
                            borderWidth: 2.5,
                            borderColor: caught ? rival.color : second,
                            transform: [{ translateX: v.runner.interpolate({ inputRange: [0, 1], outputRange: [0, (x1 - x0) * k] }) }, { translateY: v.runner.interpolate({ inputRange: [0, 1], outputRange: [0, (y1 - y0) * k] }) }]
                        }}
                    />
                    <Animated.View
                        style={{
                            position: 'absolute',
                            left: bx * k - 4,
                            top: by * k - 4,
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: '#fff',
                            borderWidth: 1.5,
                            borderColor: on,
                            transform: [{ translateX: v.ball.interpolate({ inputRange: [0, 1], outputRange: [0, (x1 - bx) * k] }) }, { translateY: v.ball.interpolate({ inputRange: [0, 1], outputRange: [0, (y1 - by) * k] }) }]
                        }}
                    />
                    {/* Atrapado: la X del out en la base */}
                    {caught && (
                        <Animated.View style={[{ position: 'absolute', left: x1 * k - 12, top: y1 * k - 12, width: 24, height: 24 }, pop(v.m0, [0, 1.3, 1], [0, 0.6, 1])]}>
                            <Svg width={24} height={24} viewBox="-13 -13 26 26">
                                <Circle r={13} fill="#fff" />
                                <Path d="M-6 -6 L6 6 M6 -6 L-6 6" stroke={team.color} strokeWidth={4.5} strokeLinecap="round" />
                            </Svg>
                        </Animated.View>
                    )}
                </View>
            </Animated.View>
        );
    } else if (kind === 'hr') {
        const dist = atBat?.pitches.find((pitch) => pitch.hit?.dist)?.hit?.dist ?? null;
        const homeRuns = Math.max(1, rbi);
        const what = homeRuns >= 4 ? t('anim.grandSlam') : homeRuns <= 1 ? t('anim.solo') : t('anim.hrRuns', { count: homeRuns });
        // La curva de la bola en el cuadro de 340×430 de la web, recortado para llenar la pantalla
        const scale = Math.max(W / 340, H / 430);
        const offsetX = (W - 340 * scale) / 2;
        const offsetY = (H - 430 * scale) / 2;
        const samples = Array.from({ length: 21 }, (_, index) => index / 20);
        const points = samples.map(homerPoint);
        // Con el batazo marcado: el parque arriba y la tarjeta más compacta. El campo (360 × 250) cabe a lo ancho y, en
        // pantallas bajas, en el alto que dejan el logo, «¡JONRÓN!», las cifras y el texto (~255 px)
        const flightWidth = Math.round(Math.min(W - 24, 400, Math.max(200, ((H - insets.top - 255) * 360) / 250)));
        body = (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: team.color, alignItems: 'center', justifyContent: 'center', gap: flight !== null ? 4 : 6, paddingTop: insets.top, paddingHorizontal: flight !== null ? 12 : 0, overflow: 'hidden' }]}>
                <Animated.View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: W / 2 - 450,
                        top: H * 0.46 - 450,
                        width: 900,
                        height: 900,
                        opacity: 0.16,
                        transform: [{ rotate: v.rays.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '40deg'] }) }, { scale: v.rays.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }]
                    }}
                >
                    <Svg width={900} height={900} viewBox="-450 -450 900 900">
                        {Array.from({ length: 20 }, (_, index) => {
                            const a = (index * 18 * Math.PI) / 180;
                            const b = ((index * 18 + 9) * Math.PI) / 180;
                            return <Path key={index} d={`M0 0 L${450 * Math.sin(a)} ${-450 * Math.cos(a)} L${450 * Math.sin(b)} ${-450 * Math.cos(b)} Z`} fill={on} />;
                        })}
                    </Svg>
                </Animated.View>
                {flight === null && (
                    <>
                        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade(v.trail, 0.6)]}>
                            <Svg width={W} height={H} viewBox="0 0 340 430" preserveAspectRatio="xMidYMid slice">
                                <Path d="M30 400 Q 150 -60 330 70" fill="none" stroke={on} strokeWidth={4} strokeLinecap="round" strokeDasharray="6 10" />
                            </Svg>
                        </Animated.View>
                        <Animated.View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: -11 * scale,
                                top: -11 * scale,
                                width: 22 * scale,
                                height: 22 * scale,
                                borderRadius: 11 * scale,
                                backgroundColor: '#fff',
                                borderWidth: 2,
                                borderColor: second,
                                transform: [
                                    { translateX: v.ball.interpolate({ inputRange: samples, outputRange: points.map(([x]) => offsetX + x * scale) }) },
                                    { translateY: v.ball.interpolate({ inputRange: samples, outputRange: points.map(([, y]) => offsetY + y * scale) }) }
                                ]
                            }}
                        />
                    </>
                )}
                <Animated.Text style={[kicker, fade(v.kicker, 0.85)]} numberOfLines={1}>
                    {team.abbrev} · {atBat?.batter.name}
                </Animated.Text>
                {flight !== null && (
                    <Animated.View
                        style={{
                            opacity: v.field,
                            transform: [{ translateY: v.field.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: v.field.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }]
                        }}
                    >
                        <HomeRunFlight atBat={atBat} venue={event.venue} color={team.color} ink={on} accent={second} delay={FLIGHT_DELAY} reduce={reduce} bases={event.bases ?? null} scored={scored} width={flightWidth} />
                    </Animated.View>
                )}
                <Animated.View style={{ opacity: v.logo.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.logo.interpolate({ inputRange: [0, 0.6, 0.8, 1], outputRange: [0, 1.25, 0.95, 1] }) }] }}>
                    {flight !== null ? <Badge team={team} size={84} pad={10} ring /> : <Badge team={team} size={132} pad={14} ring />}
                </Animated.View>
                {letters(t('anim.hr'), flight !== null ? 62 : 78)}
                <Animated.Text style={[subStyle, fade(v.sub, 0.9)]}>{dist && dist > 200 ? `${what} · ${t('anim.feet', { ft: dist })}` : what}</Animated.Text>
                {!reduce && <Confetti width={W} height={H} colors={[team.color, second, '#ffffff']} bursts={[{ at: flight !== null ? landAt + 250 : 1150, count: 70 }]} />}
            </View>
        );
    } else if (kind === 'k') {
        const lastPitch = atBat?.pitches[atBat.pitches.length - 1];
        const looking = lastPitch?.code === 'C';
        body = (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0d0e13', overflow: 'hidden' }]}>
                <Animated.View
                    style={[
                        StyleSheet.absoluteFill,
                        { alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: insets.top },
                        {
                            transform: [
                                { translateX: v.shake.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -6, 5, -3, 0] }) },
                                { translateY: v.shake.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 3, -3, 2, 0] }) }
                            ]
                        }
                    ]}
                >
                    {/* Zona de strike de fondo en el color del equipo */}
                    <Animated.View
                        style={{
                            position: 'absolute',
                            left: W / 2 - 85,
                            top: insets.top + (H - insets.top) / 2 - 126,
                            width: 170,
                            height: 220,
                            borderWidth: 4,
                            borderColor: team.color,
                            borderRadius: 6,
                            opacity: v.zone.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.9, 0.35] }),
                            transform: [{ scale: v.zone.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1.3, 1, 1] }) }]
                        }}
                    >
                        {[1, 2].map((step) => (
                            <React.Fragment key={step}>
                                <View style={{ position: 'absolute', top: 0, bottom: 0, left: `${(step * 100) / 3}%`, width: 2, backgroundColor: team.color }} />
                                <View style={{ position: 'absolute', left: 0, right: 0, top: `${(step * 100) / 3}%`, height: 2, backgroundColor: team.color }} />
                            </React.Fragment>
                        ))}
                    </Animated.View>
                    {/* Ponche cantado: la K al revés, como en la libreta de anotación */}
                    <View style={looking ? { transform: [{ scaleX: -1 }] } : undefined}>
                        <Animated.Text
                            style={[
                                big(210, team.color),
                                { lineHeight: 190 },
                                Platform.select({ web: { textShadow: '0 0 40px rgba(0,0,0,0.6)' } as object, default: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 40 } }),
                                {
                                    opacity: v.k.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }),
                                    transform: [{ scale: v.k.interpolate({ inputRange: [0, 0.7, 1], outputRange: [3.2, 0.92, 1] }) }, { rotate: v.k.interpolate({ inputRange: [0, 0.7, 1], outputRange: ['-14deg', '2deg', '0deg'] }) }]
                                }
                            ]}
                        >
                            K
                        </Animated.Text>
                    </View>
                    <Animated.Text style={[big(34, '#fff'), { letterSpacing: 2.7, opacity: v.label, transform: [{ scaleX: v.label.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }) }] }]}>
                        {looking ? t('anim.kLooking') : t('anim.k')}
                    </Animated.Text>
                    <Animated.Text style={[subStyle, { color: '#fff', paddingHorizontal: 24, textAlign: 'center' }, fade(v.sub, 0.85)]}>
                        {t('anim.kSub', { pitcher: atBat?.pitcher.name ?? '', batter: lastName(atBat?.batter.name ?? ''), count: event.strikeouts ?? 1 })}
                    </Animated.Text>
                </Animated.View>
                <Animated.View style={{ position: 'absolute', top: insets.top + 22, left: 22, transform: [{ translateX: v.logo.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) }] }}>
                    <Badge team={team} size={64} pad={8} />
                </Animated.View>
            </View>
        );
    } else if (kind === 'out' && event.out && outPath) {
        const { variant, outs } = event.out;
        const outWord = variant === 'dp' ? t('anim.doublePlay') : variant === 'tp' ? t('anim.triplePlay') : t('anim.outWord');
        const twoLines = variant === 'dp' || variant === 'tp';
        const frames = outPath.legs.flatMap((leg, legIndex) => leg.slice(legIndex ? 1 : 0));
        const input = frames.map((_, index) => index / (frames.length - 1));
        // Cada renglón de la palabra sigue la numeración de letras del anterior (para la entrada escalonada)
        const lines = outWord.split(' ').map((line, index, all) => ({ line, offset: all.slice(0, index).join('').length }));
        body = (
            <Animated.View
                style={[
                    styles.card,
                    { top: insets.top + 70, height: 168, backgroundColor: team.color },
                    cardShadow,
                    {
                        opacity: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: [0, 1, 1, 0] }),
                        transform: [
                            { translateX: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: [-W * 1.15, W * 0.03, 0, W * 1.15] }) },
                            { skewX: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: ['8deg', '-2deg', '0deg', '-8deg'] }) }
                        ]
                    }
                ]}
            >
                <Stripes color={on} id={id} />
                <Animated.View style={pop(v.logo, [0, 1.15, 1], [0, 0.7, 1])}>
                    <Badge team={team} size={batted && plan ? 56 : 64} pad={batted && plan ? 7 : 8} />
                </Animated.View>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt style={kicker} numberOfLines={1}>
                        {team.abbrev} · {t(`anim.outType.${variant}`)}
                    </Txt>
                    {/* «DOBLE PLAY» y «TRIPLE PLAY» en dos renglones para no tapar el cuadro */}
                    {lines.map(({ line, offset }, index) => (
                        <React.Fragment key={index}>{letters(line, twoLines ? 40 : 74, offset)}</React.Fragment>
                    ))}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Animated.Text style={[subStyle, { flexShrink: 1 }, fade(v.sub, 0.9)]} numberOfLines={1}>
                            {atBat?.batter.name}
                        </Animated.Text>
                        <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={t('anim.outsCount', { count: outs })}>
                            {[1, 2, 3].map((n) => (
                                <Animated.View
                                    key={n}
                                    style={[
                                        { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: on, backgroundColor: n <= outs ? on : 'transparent', opacity: n <= outs ? 1 : 0.7 },
                                        n <= outs && { transform: [{ scale: v[`d${n - 1}` as Name].interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.3, 1.3, 1] }) }] }
                                    ]}
                                />
                            ))}
                        </View>
                    </View>
                </View>
                {batted && plan ? (
                    fieldMap(
                        <>
                            {plan.runner && (
                                <Animated.View
                                    style={[
                                        mapDot(plan.runner[0], 9),
                                        {
                                            backgroundColor: on,
                                            transform: [
                                                { translateX: v.runner.interpolate({ inputRange: [0, 1], outputRange: [0, (plan.runner[1][0] - plan.runner[0][0]) * km] }) },
                                                { translateY: v.runner.interpolate({ inputRange: [0, 1], outputRange: [0, (plan.runner[1][1] - plan.runner[0][1]) * km] }) }
                                            ]
                                        }
                                    ]}
                                />
                            )}
                            {/* La X del out donde se hizo: el atrapado en el punto o la base del tiro */}
                            {plan.outsAt.map(([x, y], index) => (
                                <Animated.View key={index} style={[{ position: 'absolute', left: x * km - 8, top: y * km - 8, width: 16, height: 16 }, pop(v[`m${index}` as Name], [0, 1.3, 1], [0, 0.6, 1])]}>
                                    <Svg width={16} height={16} viewBox="-13 -13 26 26">
                                        <Circle r={13} fill="#fff" />
                                        <Path d="M-6 -6 L6 6 M6 -6 L-6 6" stroke={team.color} strokeWidth={4.5} strokeLinecap="round" />
                                    </Svg>
                                </Animated.View>
                            ))}
                        </>,
                        `${t(`anim.outType.${variant}`)} · ${mapLabel}`
                    )
                ) : (
                <View style={{ width: DIAMOND, height: DIAMOND }}>
                    <Svg width={DIAMOND} height={DIAMOND} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
                        <Path d="M50 88 L86 52 L50 16 L14 52 Z" fill="none" stroke={on} strokeOpacity={0.45} strokeWidth={3} />
                        {[
                            [86, 52],
                            [50, 16],
                            [14, 52]
                        ].map(([x, y]) => (
                            <Rect key={`${x}${y}`} x={x - 7} y={y - 7} width={14} height={14} transform={`rotate(45 ${x} ${y})`} fill={on} fillOpacity={0.3} />
                        ))}
                    </Svg>
                    {outPath.runner && (
                        <Animated.View
                            style={{
                                position: 'absolute',
                                left: outPath.runner[0][0] * k - 6,
                                top: outPath.runner[0][1] * k - 6,
                                width: 12,
                                height: 12,
                                borderRadius: 6,
                                backgroundColor: on,
                                transform: [
                                    { translateX: v.runner.interpolate({ inputRange: [0, 1], outputRange: [0, (outPath.runner[1][0] - outPath.runner[0][0]) * k] }) },
                                    { translateY: v.runner.interpolate({ inputRange: [0, 1], outputRange: [0, (outPath.runner[1][1] - outPath.runner[0][1]) * k] }) }
                                ]
                            }}
                        />
                    )}
                    {outPath.outsAt.map(([x, y], index) => (
                        <Animated.View key={index} style={[{ position: 'absolute', left: x * k - 12, top: y * k - 12, width: 24, height: 24 }, pop(v[`m${index}` as Name], [0, 1.3, 1], [0, 0.6, 1])]}>
                            <Svg width={24} height={24} viewBox="-13 -13 26 26">
                                <Circle r={13} fill="#fff" />
                                <Path d="M-6 -6 L6 6 M6 -6 L-6 6" stroke={team.color} strokeWidth={4.5} strokeLinecap="round" />
                            </Svg>
                        </Animated.View>
                    ))}
                    <Animated.View
                        style={{
                            position: 'absolute',
                            left: 50 * k - 5,
                            top: 88 * k - 5,
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            backgroundColor: '#fff',
                            borderWidth: 1.5,
                            borderColor: second,
                            transform: [
                                { translateX: v.ball.interpolate({ inputRange: input, outputRange: frames.map(([x]) => (x - 50) * k) }) },
                                { translateY: v.ball.interpolate({ inputRange: input, outputRange: frames.map(([, y]) => (y - 88) * k) }) },
                                { scale: v.ball.interpolate({ inputRange: input, outputRange: frames.map(([, , size]) => size) }) }
                            ]
                        }}
                    />
                </View>
                )}
            </Animated.View>
        );
    } else if (kind === 'pinchHitter' || kind === 'pinchRunner' || kind === 'pitchingChange') {
        const pitching = kind === 'pitchingChange';
        const person = (who: { id: number | null; name: string } | null, label: string, style: object, detail?: string | null) =>
            who && (
                <Animated.View style={[{ flex: 1, minWidth: 0, alignItems: 'center', gap: 4 }, style]}>
                    <PlayerPhoto personId={who.id} name={who.name} size={64} background="rgba(255,255,255,0.9)" team={team} />
                    <Txt size={10} weight="extrabold" color={on} style={{ letterSpacing: 1.4, textTransform: 'uppercase', opacity: 0.8 }}>
                        {label}
                    </Txt>
                    <Txt size={14} weight="bold" color={on} numberOfLines={1} center style={{ maxWidth: 120 }}>
                        {who.name}
                    </Txt>
                    {detail ? (
                        <Txt size={11} weight="semibold" color={on} tabular numberOfLines={1} center style={{ maxWidth: 140, opacity: 0.8 }}>
                            {detail}
                        </Txt>
                    ) : null}
                </Animated.View>
            );
        // Lo que hizo en el juego el lanzador que sale
        const line = pitching ? event.change?.line : null;
        const detail = line ? t(line.np ? 'anim.pitcherLineNp' : 'anim.pitcherLine', { ip: line.ip, k: line.k, np: line.np }) : null;
        const outgoing = pitching ? event.change?.out ?? null : event.sub?.out ?? null;
        const incoming = pitching ? event.change?.in ?? null : event.sub?.in ?? null;
        body = (
            <Animated.View
                style={[
                    styles.card,
                    { top: insets.top + 64, flexDirection: 'column', alignItems: 'stretch', gap: 12, paddingTop: 16, paddingBottom: 18, paddingHorizontal: 16, backgroundColor: team.color },
                    cardShadow,
                    {
                        opacity: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: [0, 1, 1, 0] }),
                        transform: [{ translateY: v.card.interpolate({ inputRange: [0, 0.75, 1, 2], outputRange: [-300, 10, 0, -300] }) }]
                    }
                ]}
            >
                <Stripes color={on} id={id} />
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt style={kicker} numberOfLines={1}>
                            {team.abbrev} · {t(pitching ? 'anim.pitchingChange' : kind === 'pinchHitter' ? 'anim.pinchHitter' : 'anim.pinchRunner')}
                        </Txt>
                        {letters(t(pitching ? 'anim.reliever' : 'anim.sub'), 54)}
                    </View>
                    <Badge team={team} size={48} pad={6} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {person(
                        outgoing,
                        t('anim.out'),
                        {
                            opacity: v.outP.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }),
                            transform: [{ translateX: v.outP.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }, { scale: v.outP.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }]
                        },
                        detail
                    )}
                    <Animated.View style={{ transform: [{ rotate: v.arrows.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
                        <Svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke={on} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M4 9h14l-4-4M20 15H6l4 4" />
                        </Svg>
                    </Animated.View>
                    {person(incoming, t('anim.in'), {
                        opacity: v.inP.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }),
                        transform: [{ translateX: v.inP.interpolate({ inputRange: [0, 0.7, 1], outputRange: [70, -4, 0] }) }, { scale: v.inP.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.6, 1.08, 1] }) }]
                    })}
                </View>
            </Animated.View>
        );
    } else if (kind === 'win' || kind === 'walkoff') {
        // En el terreno es la victoria más fuerte: «¡EN EL TERRENO!» cae de golpe, todo tiembla y hay dos ráfagas
        const walkoff = kind === 'walkoff';
        const shake = walkoff
            ? [
                  { translateX: v.shake.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -7, 6, -4, 0] }) },
                  { translateY: v.shake.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 4, -4, 2, 0] }) }
              ]
            : [];
        // La cortina entra desde la izquierda y su contenido se queda quieto (como el clip-path de la web)
        body = (
            <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', transform: [{ translateX: v.wipe.interpolate({ inputRange: [0, 1], outputRange: [-W, 0] }) }, ...shake] }]}>
                <Animated.View
                    style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: team.color, alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: insets.top, transform: [{ translateX: v.wipe.interpolate({ inputRange: [0, 1], outputRange: [W, 0] }) }] }
                    ]}
                >
                    <Stripes color={on} id={id} />
                    {walkoff ? (
                        <Animated.Text style={[kicker, { opacity: v.kicker.interpolate({ inputRange: [0, 1], outputRange: [0, 0.9] }), transform: [{ scaleX: v.kicker.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) }] }]} numberOfLines={1}>
                            {atBat?.inning ? t('anim.walkoffKicker', { n: atBat.inning }) : t('anim.final')}
                        </Animated.Text>
                    ) : (
                        <Txt style={kicker}>{t('anim.final')}</Txt>
                    )}
                    <Animated.View style={pop(v.logo, [0, 1.2, 1], [0, 0.7, 1], ['-20deg', '4deg', '0deg'])}>
                        <Badge team={team} size={104} pad={12} />
                    </Animated.View>
                    {walkoff ? bigWord(t('anim.walkoff'), 64, on, true) : letters(t('anim.win'), 76)}
                    <Animated.View style={{ opacity: v.scoreline, transform: [{ translateY: v.scoreline.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>{scoreline(40, on)}</Animated.View>
                    <Animated.Text style={[subStyle, { paddingHorizontal: 24, textAlign: 'center' }, fade(v.sub, 0.9)]}>
                        {walkoff && atBat
                            ? t('anim.walkoffSub', { batter: atBat.batter.name, rival: rival.name })
                            : event.seriesRecord
                              ? t('anim.seriesLead', { team: team.name, wins: event.seriesRecord.wins, losses: event.seriesRecord.losses })
                              : team.name}
                    </Animated.Text>
                </Animated.View>
                {!reduce && (
                    <Confetti
                        width={W}
                        height={H}
                        colors={[team.color, second, '#ffffff']}
                        bursts={
                            walkoff
                                ? [
                                      { at: 1000, count: 90 },
                                      { at: 2200, count: 70 }
                                  ]
                                : [{ at: 700, count: 50 }]
                        }
                    />
                )}
            </Animated.View>
        );
    } else if (kind === 'lead' && event.lead) {
        // El marcador partido en los dos colores: entra cada mitad por su lado, el número del que anotó salta al nuevo y su
        // mitad crece (en el empate quedan iguales); arriba, el letrero
        const { change, before } = event.lead;
        const half = (side: 'away' | 'home') => {
            const club = event[side];
            const ink = inkOn(club.color);
            const scoring = side === runsSide;
            return (
                <Animated.View key={side} style={{ flexBasis: 0, minWidth: 0, flexGrow: scoring && change !== 'tie' ? grow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) : 1 }}>
                    <Animated.View
                        style={[
                            StyleSheet.absoluteFill,
                            {
                                backgroundColor: club.color,
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 4,
                                paddingBottom: 54,
                                transform: [{ translateX: v.shutter.interpolate({ inputRange: [0, 1, 2], outputRange: side === 'away' ? [-W, 0, -W] : [W, 0, W] }) }]
                            }
                        ]}
                    >
                        <Badge team={club} size={62} pad={8} />
                        <Animated.Text
                            style={[
                                big(104, ink),
                                { lineHeight: 96, fontVariant: ['tabular-nums'] },
                                scoring && { transform: [{ scale: v.leadPop.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.6, 1], extrapolate: 'clamp' }) }] }
                            ]}
                        >
                            {scoring && !leadScored ? before[side] : club.runs}
                        </Animated.Text>
                        <Txt size={14} weight="extrabold" color={ink} style={{ letterSpacing: 1.7 }}>
                            {club.abbrev}
                        </Txt>
                    </Animated.View>
                </Animated.View>
            );
        };
        body = (
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', overflow: 'hidden' }]} accessible accessibilityLabel={`${team.name}: ${t(`anim.lead_${change}`).replace(/\|/g, ' ')}`}>
                {half('away')}
                {half('home')}
                <Animated.View
                    style={{
                        position: 'absolute',
                        left: 14,
                        right: 14,
                        top: insets.top + 30,
                        alignItems: 'center',
                        gap: 6,
                        paddingTop: 14,
                        paddingBottom: 16,
                        paddingHorizontal: 16,
                        borderRadius: 26,
                        backgroundColor: 'rgba(0,0,0,0.58)',
                        opacity: v.panel.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
                        transform: [{ translateY: v.panel.interpolate({ inputRange: [0, 1, 2], outputRange: [-24, 0, 0] }) }, { scale: v.panel.interpolate({ inputRange: [0, 1, 2], outputRange: [0.92, 1, 1] }) }]
                    }}
                >
                    <Txt style={[kicker, { color: '#fff' }]} numberOfLines={1}>
                        {team.name}
                    </Txt>
                    {bigWord(t(`anim.lead_${change}`), 50, '#fff', true)}
                    <Animated.Text style={[subStyle, { color: '#fff' }, fade(v.sub, 0.9)]}>
                        {t(change === 'tie' ? 'anim.leadTie' : 'anim.leadAhead', { team: team.abbrev, runs: event[runsSide].runs, rival: rival.abbrev, rivalRuns: rival.runs })}
                    </Animated.Text>
                </Animated.View>
            </View>
        );
    } else if (kind === 'abs' && event.abs) {
        const { phase, overturned, call, original, by, player, remaining, pitch } = event.abs;
        const callName = (value: 'ball' | 'strike') => t(value === 'ball' ? 'anim.absBall' : 'anim.absStrike');
        const who = by && player ? t(`anim.absBy_${by}`, { name: player }) : t('anim.absByTeam', { team: team.name });
        // Dónde pasó el lanzamiento (si no lo ubicaron, al centro de la zona)
        const top = pitch.top ?? 3.4;
        const bot = pitch.bot ?? 1.6;
        const ball = { x: absX(pitch.x ?? 0), y: absY(pitch.z ?? (top + bot) / 2) };
        const zone = { x: absX(-17 / 24), y: absY(top), w: (17 / 12) * ABS_FT, h: (top - bot) * ABS_FT };
        const decided = phase === 'result' ? call : null;
        const stroke = decided === 'strike' ? '#ff5a5f' : decided === 'ball' ? '#34c778' : '#ffffff';
        const sc = ABS_SCALE;
        const dot = 16 * sc;
        const subLine = [subStyle, { color: '#fff', paddingHorizontal: 24, textAlign: 'center' as const }, fade(v.sub, 0.9)];
        body = (
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0b0d12', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: insets.top + 64, overflow: 'hidden' }, fade(v.panel)]}>
                {/* Cuadrícula que se pierde hacia los bordes */}
                <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                    <Defs>
                        <Pattern id={`ag${id}`} patternUnits="userSpaceOnUse" width={22} height={22}>
                            <Path d="M22 0H0V22" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
                        </Pattern>
                        <RadialGradient id={`af${id}`} cx="50%" cy="45%" r="60%">
                            <Stop offset="0.45" stopColor="#0b0d12" stopOpacity={0} />
                            <Stop offset="1" stopColor="#0b0d12" stopOpacity={1} />
                        </RadialGradient>
                    </Defs>
                    <Rect x={0} y={0} width="100%" height="100%" fill={`url(#ag${id})`} />
                    <Rect x={0} y={0} width="100%" height="100%" fill={`url(#af${id})`} />
                </Svg>
                <Animated.View
                    style={{
                        position: 'absolute',
                        top: insets.top + 18,
                        left: 16,
                        right: 16,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        opacity: v.absHead,
                        transform: [{ translateX: v.absHead.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }]
                    }}
                >
                    <Badge team={team} size={46} pad={6} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt style={[kicker, { color: '#fff' }]} numberOfLines={1}>
                            {t('anim.absKicker', { team: team.abbrev })}
                        </Txt>
                        <Txt size={12} weight="semibold" tone="white" numberOfLines={1} style={{ opacity: 0.8 }}>
                            {who}
                        </Txt>
                    </View>
                </Animated.View>
                <Animated.View style={{ width: 172, height: 215, opacity: v.absZone, transform: [{ scale: v.absZone.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] }}>
                    <Svg width={172} height={215} viewBox="0 0 200 250">
                        {/* Esquinas de visor alrededor de la zona */}
                        {[
                            [zone.x - 10, zone.y - 10, 1, 1],
                            [zone.x + zone.w + 10, zone.y - 10, -1, 1],
                            [zone.x - 10, zone.y + zone.h + 10, 1, -1],
                            [zone.x + zone.w + 10, zone.y + zone.h + 10, -1, -1]
                        ].map(([x, y, sx, sy], index) => (
                            <Path key={index} d={`M${x} ${y + 14 * sy}V${y}H${x + 14 * sx}`} fill="none" stroke={team.color} strokeWidth={3} strokeLinecap="round" />
                        ))}
                        <Rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} rx={3} fill="rgba(255,255,255,0.04)" stroke={stroke} strokeWidth={2.5} />
                        {[1, 2].map((part) => (
                            <G key={part} stroke="rgba(255,255,255,0.22)" strokeWidth={1}>
                                <Path d={`M${zone.x + (zone.w * part) / 3} ${zone.y}V${zone.y + zone.h}`} />
                                <Path d={`M${zone.x} ${zone.y + (zone.h * part) / 3}H${zone.x + zone.w}`} />
                            </G>
                        ))}
                        <Path d="M83 238h34v6l-17 6-17-6z" fill="rgba(255,255,255,0.5)" />
                    </Svg>
                    {/* Al decidir, la zona destella en el color de la decisión */}
                    {phase === 'result' && (
                        <Animated.View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: zone.x * sc - 2,
                                top: zone.y * sc - 2,
                                width: zone.w * sc + 4,
                                height: zone.h * sc + 4,
                                borderRadius: 4,
                                borderWidth: 5,
                                borderColor: stroke,
                                opacity: v.absBox.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 0] })
                            }}
                        />
                    )}
                    {/* Revisando: la línea barre la zona de arriba abajo y la bola late */}
                    {phase === 'checking' && (
                        <>
                            <Animated.View
                                pointerEvents="none"
                                style={[
                                    {
                                        position: 'absolute',
                                        left: (zone.x - 18) * sc,
                                        top: zone.y * sc - 1.5,
                                        width: (zone.w + 36) * sc,
                                        height: 3,
                                        borderRadius: 1.5,
                                        backgroundColor: team.color,
                                        transform: [{ translateY: v.scan.interpolate({ inputRange: [0, 1], outputRange: [0, zone.h * sc] }) }]
                                    },
                                    Platform.select({ ios: { shadowColor: team.color, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }, default: {} })
                                ]}
                            />
                            <Animated.View
                                pointerEvents="none"
                                style={{
                                    position: 'absolute',
                                    left: ball.x * sc - dot / 2,
                                    top: ball.y * sc - dot / 2,
                                    width: dot,
                                    height: dot,
                                    borderRadius: dot / 2,
                                    borderWidth: 2,
                                    borderColor: '#fff',
                                    opacity: v.ring.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 0 : 0.9, 0] }),
                                    transform: [{ scale: v.ring.interpolate({ inputRange: [0, 1], outputRange: [1, 3] }) }]
                                }}
                            />
                        </>
                    )}
                    <Animated.View
                        pointerEvents="none"
                        style={{
                            position: 'absolute',
                            left: ball.x * sc - (dot + 3) / 2,
                            top: ball.y * sc - (dot + 3) / 2,
                            width: dot + 3,
                            height: dot + 3,
                            borderRadius: (dot + 3) / 2,
                            backgroundColor: '#fff',
                            borderWidth: 3 * sc,
                            borderColor: phase === 'result' ? stroke : team.color,
                            transform: [{ scale: v.absBall.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1.5, 1] }) }]
                        }}
                    />
                </Animated.View>
                {phase === 'checking' ? (
                    <>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                            {letters(t('anim.absChecking'), 40, 0, '#fff', 4.8)}
                            <View style={{ flexDirection: 'row', gap: 4, marginBottom: 9 }}>
                                {(['dot0', 'dot1', 'dot2'] as const).map((name) => (
                                    <Animated.View
                                        key={name}
                                        style={{
                                            width: 6,
                                            height: 6,
                                            borderRadius: 3,
                                            backgroundColor: '#fff',
                                            opacity: v[name].interpolate({ inputRange: [0, 1], outputRange: [reduce ? 1 : 0.25, 1] }),
                                            transform: [{ translateY: v[name].interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }]
                                        }}
                                    />
                                ))}
                            </View>
                        </View>
                        <Animated.Text style={subLine}>{t('anim.absCalled', { call: callName(original) })}</Animated.Text>
                    </>
                ) : (
                    <>
                        <Animated.View
                            style={{
                                paddingHorizontal: 12,
                                paddingVertical: 4,
                                borderRadius: 999,
                                backgroundColor: overturned ? '#22c55e' : 'rgba(255,255,255,0.14)',
                                opacity: v.absVerdict.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }),
                                transform: [{ scale: v.absVerdict.interpolate({ inputRange: [0, 0.7, 1], outputRange: [2.2, 0.94, 1] }) }]
                            }}
                        >
                            <Txt size={12} weight="black" color={overturned ? '#052e14' : '#fff'} style={{ letterSpacing: 1.9, textTransform: 'uppercase' }}>
                                {overturned ? t('anim.absOverturned') : t('anim.absConfirmed')}
                            </Txt>
                        </Animated.View>
                        {letters(callName(call).toUpperCase(), 88, 0, call === 'ball' ? '#34c778' : '#ff5a5f')}
                        <Animated.Text style={subLine}>
                            {overturned ? t('anim.absChange', { from: callName(original), to: callName(call) }) : t('anim.absStays', { call: callName(call) })}
                            {remaining !== null ? ` · ${t(overturned ? 'anim.absWon' : 'anim.absLost', { count: remaining, team: team.abbrev })}` : ''}
                        </Animated.Text>
                    </>
                )}
            </Animated.View>
        );
    } else if (kind === 'champion') {
        const colorsList = [team.color, second, '#f2c14e', '#ffe08a', '#ffffff'];
        const bursts: Burst[] = [
            { at: 1250, count: 60, rain: true },
            { at: 2700, count: 50, rain: true },
            { at: 4100, count: 50, rain: true }
        ];
        body = (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0b0c10', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: insets.top, overflow: 'hidden' }]}>
                <Animated.View
                    pointerEvents="none"
                    style={{
                        position: 'absolute',
                        left: W / 2 - 260,
                        top: H * 0.4 - 260,
                        width: 520,
                        height: 520,
                        opacity: v.glow.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.9, 0.7] }),
                        transform: [{ scale: v.glow.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1.1, 1] }) }]
                    }}
                >
                    <Svg width={520} height={520}>
                        <Defs>
                            <RadialGradient id={`gl${id}`} cx="50%" cy="50%" r="50%">
                                <Stop offset="0" stopColor={team.color} stopOpacity={1} />
                                <Stop offset="0.62" stopColor={team.color} stopOpacity={0} />
                            </RadialGradient>
                        </Defs>
                        <Circle cx={260} cy={260} r={260} fill={`url(#gl${id})`} />
                    </Svg>
                </Animated.View>
                <Animated.View
                    style={{
                        width: 150,
                        height: 150,
                        opacity: v.trophy.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0, 1, 1] }),
                        transform: [{ translateY: v.trophy.interpolate({ inputRange: [0, 0.75, 1], outputRange: [90, -6, 0] }) }, { scale: v.trophy.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.6, 1.04, 1] }) }]
                    }}
                >
                    <Svg width={150} height={150} viewBox="0 0 120 120">
                        <Defs>
                            <LinearGradient id={`gd${id}`} x1="0" y1="0" x2="1" y2="1">
                                <Stop offset="0" stopColor="#ffe08a" />
                                <Stop offset="0.5" stopColor="#f2c14e" />
                                <Stop offset="1" stopColor="#c8901f" />
                            </LinearGradient>
                        </Defs>
                        <G>
                            <Path d="M32 14 L32 20 Q12 20 14 38 Q16 52 34 54" fill="none" stroke={`url(#gd${id})`} strokeWidth={6} strokeLinecap="round" />
                            <Path d="M88 14 L88 20 Q108 20 106 38 Q104 52 86 54" fill="none" stroke={`url(#gd${id})`} strokeWidth={6} strokeLinecap="round" />
                            <Path d="M28 10 H92 V38 Q92 70 60 74 Q28 70 28 38 Z" fill={`url(#gd${id})`} />
                            <Rect x={53} y={73} width={14} height={16} fill={`url(#gd${id})`} />
                            <Rect x={38} y={88} width={44} height={9} rx={3} fill={`url(#gd${id})`} />
                            <Rect x={30} y={97} width={60} height={13} rx={4} fill="#c8901f" />
                        </G>
                    </Svg>
                    <Animated.View style={[{ position: 'absolute', left: 75 - 31, top: 14 }, pop(v.logo, [0, 1.3, 1], [0, 0.6, 1])]}>
                        <Badge team={team} size={62} pad={7} />
                    </Animated.View>
                </Animated.View>
                {letters(t('anim.champions'), 68, 0, '#f2c14e')}
                <Animated.Text style={[kicker, { color: '#fff' }, fade(v.kicker, 0.9)]}>{t(`anim.championOf.${event.league ?? 'lidom'}`)}</Animated.Text>
                <Animated.Text style={[subStyle, { color: '#fff' }, fade(v.sub, 0.9)]}>
                    {event.seriesRecord ? t('anim.seriesWon', { team: team.name, wins: event.seriesRecord.wins, losses: event.seriesRecord.losses }) : team.name}
                </Animated.Text>
                {!reduce && <Confetti width={W} height={H} colors={colorsList} bursts={bursts} />}
            </View>
        );
    } else {
        const half = event.inning?.isTop ? 'top' : 'bottom';
        body = (
            <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
                <Animated.View
                    style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: W / 2, backgroundColor: rival.color, transform: [{ translateX: v.shutter.interpolate({ inputRange: [0, 1, 2], outputRange: [-W / 2, 0, -W / 2] }) }] }}
                />
                <Animated.View
                    style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: W / 2, backgroundColor: team.color, transform: [{ translateX: v.shutter.interpolate({ inputRange: [0, 1, 2], outputRange: [W / 2, 0, W / 2] }) }] }}
                />
                <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingTop: insets.top }]}>
                    <Animated.View
                        style={{
                            backgroundColor: 'rgba(0,0,0,0.55)',
                            borderRadius: 26,
                            paddingVertical: 18,
                            paddingHorizontal: 22,
                            alignItems: 'center',
                            gap: 10,
                            opacity: v.panel.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
                            transform: [{ scale: v.panel.interpolate({ inputRange: [0, 1, 2], outputRange: [0.8, 1, 1] }) }]
                        }}
                    >
                        <Txt style={[kicker, { color: '#fff' }]}>{t(`anim.inningEnd_${half}`, { n: event.inning?.n ?? '' })}</Txt>
                        {scoreline(48, '#fff')}
                        <Txt style={[kicker, { color: '#fff' }]}>{t('anim.nowBatting')}</Txt>
                        <Animated.View
                            style={{
                                opacity: v.nextLogo.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }),
                                transform: [{ translateY: v.nextLogo.interpolate({ inputRange: [0, 0.7, 1], outputRange: [30, -8, 0] }) }, { scale: v.nextLogo.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.4, 1.1, 1] }) }]
                            }}
                        >
                            <Badge team={team} size={96} pad={11} />
                        </Animated.View>
                        <Txt size={18} weight="extrabold" tone="white">
                            {team.name}
                        </Txt>
                    </Animated.View>
                </View>
            </View>
        );
    }

    return (
        <View pointerEvents="box-none" style={styles.root} accessibilityLiveRegion="polite">
            <Animated.View style={{ width: W, height: H, opacity: v.stage }}>
                <Pressable onPress={() => closeRef.current()} accessibilityLabel={event.replay ? `${t('anim.replay')}. ${t('anim.close')}` : t('anim.close')} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
                    {body}
                </Pressable>
                {/* Repetición desde el historial: la etiqueta baja un poco después de que entra la jugada y se va al cerrar */}
                {event.replay && (
                    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: tag, transform: [{ translateY: tag.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }]}>
                        <ReplayTag style={{ top: insets.top + 14 }} />
                    </Animated.View>
                )}
            </Animated.View>
        </View>
    );
};

const styles = StyleSheet.create({
    root: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 45, elevation: 45, alignItems: 'center' },
    card: { position: 'absolute', left: 10, right: 10, borderRadius: 26, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }
});

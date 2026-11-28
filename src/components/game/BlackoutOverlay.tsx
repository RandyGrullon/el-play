import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { RadialGlow, type GlowStop } from './RadialGlow';
import { useOverlayMount } from './useOverlayMount';

// Juego detenido por falla eléctrica (como BlackoutOverlay de la web): las luces del play bajan del techo de la app, se
// balancean y parpadean al azar (cada foco por su cuenta, calculado en vivo con temporizadores: nunca se repite igual)
// y la app se queda a oscuras salvo el cono de luz sobre el marcador. El brillo de cada foco va en un shared value: el
// parpadeo no vuelve a pintar React. No se toca (pointerEvents none) y no la lee el lector de pantalla. Entra y sale
// con un fundido, como la lluvia; se detiene fuera de la pantalla o en segundo plano.

/** Cuando termina de bajar la torre empiezan a prender */
const LIGHTS_ON_MS = 1000;
/** Los primeros segundos: chispazos (fallan mucho más) */
const SPARKS_MS = 2200;

type Health = 'good' | 'bad' | 'dead';
/** Qué tan seguido falla cada foco en cada pasada (chispazo al prender / después) */
const FAIL: Record<Health, [number, number]> = { good: [0.45, 0.05], bad: [0.6, 0.28], dead: [0.5, 0.1] };

/** Los seis focos de la torre (en el dibujo de 120 × 104): dos fallan más que los demás y uno está casi muerto */
const BULBS: { x: number; y: number; health: Health }[] = [
    { x: 24, y: 50, health: 'good' },
    { x: 60, y: 50, health: 'bad' },
    { x: 96, y: 50, health: 'good' },
    { x: 24, y: 84, health: 'dead' },
    { x: 60, y: 84, health: 'good' },
    { x: 96, y: 84, health: 'bad' }
];
/** Todos apagados (el brillo de cada foco, 0–1) */
export const BULBS_OFF: number[] = BULBS.map(() => 0);

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Brillo de un foco en esta pasada */
const brightness = (health: Health, sparking: boolean) => {
    const fails = Math.random() < FAIL[health][sparking ? 0 : 1];
    if (health === 'dead') return fails ? between(0.4, 0.9) : between(0.04, 0.14);
    if (fails) return between(0, 0.35);
    return health === 'bad' ? between(0.7, 1) : between(0.9, 1);
};

/** Parpadeo al azar: cada 40–280 ms se decide de nuevo el brillo de cada foco (el cono de luz sigue al promedio) */
const useRandomFlicker = (levels: SharedValue<number[]>, on: boolean) => {
    useEffect(() => {
        if (!on) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let started = 0;
        const tick = () => {
            const sparking = Date.now() - started < SPARKS_MS;
            // De vez en cuando la planta no da: se cae todo un instante
            const dip = Math.random() < (sparking ? 0.12 : 0.03);
            levels.set(BULBS.map(({ health }) => (dip ? between(0, 0.1) : brightness(health, sparking))));
            timer = setTimeout(tick, dip ? between(60, 180) : between(40, 280));
        };
        const start = setTimeout(() => {
            started = Date.now();
            tick();
        }, LIGHTS_ON_MS);
        return () => {
            clearTimeout(start);
            clearTimeout(timer);
        };
    }, [levels, on]);
};

// ---------------------------------------------------------------- La torre de luces del play

/** El dibujo de 120 × 104 se ve a 150 × 130, como en la web */
const SCALE = 1.25;
const TOWER_W = 120 * SCALE;
const TOWER_H = 104 * SCALE;
const BULB = 20 * SCALE;

/** Un foco: la luz (su brillo en `levels`) y el aro encima, que no cambia */
const Bulb: React.FC<{ index: number; levels: SharedValue<number[]>; x: number; y: number }> = ({ index, levels, x, y }) => {
    const glow = useAnimatedStyle(() => ({ opacity: levels.get()[index] ?? 0 }));
    const place = { position: 'absolute' as const, left: x - BULB / 2, top: y - BULB / 2, width: BULB, height: BULB, borderRadius: BULB / 2 };
    return (
        <>
            <Animated.View style={[place, { backgroundColor: '#f3f7ff' }, glow]} />
            <View style={[place, { borderWidth: SCALE, borderColor: '#4a5060' }]} />
        </>
    );
};

/**
 * Banco de luces del play: el poste, dos travesaños y dos filas de focos redondos. `hang`: cuánto sube el poste por
 * encima del banco (para que cuelgue desde arriba de la pantalla, por encima de la barra de estado).
 */
export const LightTower: React.FC<{ levels: SharedValue<number[]>; hang?: number }> = ({ levels, hang = 0 }) => {
    const top = hang / SCALE;
    return (
        <View style={{ width: TOWER_W, height: TOWER_H + hang }}>
            <Svg width={TOWER_W} height={TOWER_H + hang} viewBox={`0 ${-top} 120 ${104 + top}`}>
                <Rect x="56" y={-top} width="8" height={40 + top} fill="#2a2d36" />
                <Rect x="8" y="36" width="104" height="6" rx="2" fill="#3a3e4b" />
                <Rect x="8" y="68" width="104" height="6" rx="2" fill="#3a3e4b" />
                <Rect x="56" y="36" width="8" height="40" fill="#2a2d36" />
                {BULBS.map(({ x, y }, index) => (
                    <Circle key={index} cx={x} cy={y} r="13" fill="#2b2f38" stroke="#14161b" strokeWidth="1.5" />
                ))}
            </Svg>
            {BULBS.map(({ x, y }, index) => (
                <Bulb key={index} index={index} levels={levels} x={x * SCALE} y={hang + y * SCALE} />
            ))}
        </View>
    );
};

/** Bajada con rebote (cubic-bezier(.3,1.45,.5,1) de la web) y vaivén suave */
const DROP_EASE = Easing.bezier(0.3, 1.45, 0.5, 1);
const SWAY_EASE = Easing.bezier(0.42, 0, 0.58, 1);
const DROP_MS = 1000;
/** Medio vaivén (de −2° a 2°): la vuelta entera son 4,2 s */
const SWAY_MS = 2100;

/**
 * La torre baja del techo (1 s, con rebote) y después se balancea colgada de arriba (±2°). Va arriba al centro, sobre
 * el marcador, igual en el apagón y en «¡Playball!».
 */
export const HangingTower: React.FC<{ levels: SharedValue<number[]> }> = ({ levels }) => {
    const insets = useSafeAreaInsets();
    // En la web la torre empieza 6 px por encima del borde seguro; aquí el poste sigue hasta arriba de la pantalla
    const hang = insets.top;
    const height = TOWER_H + hang;
    const drop = useSharedValue(0);
    const sway = useSharedValue(0);
    useEffect(() => {
        drop.set(withTiming(1, { duration: DROP_MS, easing: DROP_EASE }));
        sway.set(
            withDelay(
                DROP_MS,
                withSequence(
                    withTiming(-2, { duration: SWAY_MS / 2, easing: SWAY_EASE }),
                    withRepeat(withSequence(withTiming(2, { duration: SWAY_MS, easing: SWAY_EASE }), withTiming(-2, { duration: SWAY_MS, easing: SWAY_EASE })), -1, false)
                )
            )
        );
        return () => {
            cancelAnimation(drop);
            cancelAnimation(sway);
        };
    }, [drop, sway]);
    // Arranca escondida arriba (160 px más el poste) y cae hasta su lugar
    const dropStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - drop.get()) * -(160 + hang) }] }));
    // Gira desde arriba al centro: se sube medio alto, se gira y se baja otra vez
    const swayStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -height / 2 }, { rotate: `${sway.get()}deg` }, { translateY: height / 2 }] }));
    return (
        <Animated.View style={[{ position: 'absolute', top: -6, left: '50%', marginLeft: -TOWER_W / 2 }, dropStyle]}>
            <Animated.View style={swayStyle}>
                <LightTower levels={levels} hang={hang} />
            </Animated.View>
        </Animated.View>
    );
};

// ---------------------------------------------------------------- El apagón

// La oscuridad de la web (.blackout-dark): casi clara alrededor del marcador y cada vez más negra hacia afuera
const DARK: GlowStop[] = [
    [0, 'rgb(225,235,255)', 0.08],
    [0.42, 'rgb(225,235,255)', 0],
    [0.4201, 'rgb(3,4,8)', 0],
    [0.78, 'rgb(3,4,8)', 0.66],
    [1, 'rgb(3,4,8)', 0.82]
];

/** Puntos del cono (trapecio de la web: 36–64 % arriba, todo el ancho abajo), abierto `spread` % a cada lado */
const conePoints = (spread: number) => `${36 - spread},0 ${64 + spread},0 ${100 + spread},100 ${-spread},100`;

/**
 * El cono de luz que baja de los focos sobre el marcador. La web lo difumina (blur de 4 px): aquí van tres capas un
 * poco más anchas cada una, así el borde queda suave sin filtros.
 */
const Cone: React.FC<{ width: number; height: number }> = ({ width, height }) => (
    <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
            <LinearGradient id="blackout-cone" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="rgb(232,240,255)" stopOpacity={0.166} />
                <Stop offset="0.55" stopColor="rgb(232,240,255)" stopOpacity={0.046} />
                <Stop offset="1" stopColor="rgb(232,240,255)" stopOpacity={0} />
            </LinearGradient>
        </Defs>
        {[2, 1, 0].map((spread) => (
            <Polygon key={spread} points={conePoints(spread)} fill="url(#blackout-cone)" />
        ))}
    </Svg>
);

const CONE_H = 380;

const BlackoutLayer: React.FC<{ opacity: SharedValue<number>; running: boolean }> = ({ opacity, running }) => {
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const levels = useSharedValue(BULBS_OFF);
    const dark = useSharedValue(0);
    useRandomFlicker(levels, running);
    useEffect(() => {
        // La app se oscurece mientras baja la torre
        dark.set(withDelay(200, withTiming(1, { duration: 900, easing: Easing.bezier(0.25, 0.1, 0.25, 1) })));
        return () => cancelAnimation(dark);
    }, [dark]);

    const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
    const darkStyle = useAnimatedStyle(() => ({ opacity: dark.get() }));
    const coneStyle = useAnimatedStyle(() => {
        const all = levels.get();
        let total = 0;
        for (const level of all) total += level;
        return { opacity: all.length ? total / all.length : 0 };
    });
    // La elipse clara: min(80 % del ancho, 520 px) × 300 px, centrada a 190 px de arriba (bajo el borde seguro)
    const rx = Math.min(width * 0.8, 520);
    const coneW = Math.min(width, 680);
    return (
        <Animated.View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { zIndex: 60, overflow: 'hidden' }, fade]}>
            <Animated.View style={[StyleSheet.absoluteFill, darkStyle]}>
                <RadialGlow cx={50} cy={((insets.top + 190) / height) * 100} rx={(rx / width) * 100} ry={(300 / height) * 100} stops={DARK} />
            </Animated.View>
            <Animated.View style={[{ position: 'absolute', top: insets.top + 100, left: (width - coneW) / 2, width: coneW, height: CONE_H }, coneStyle]}>
                <Cone width={coneW} height={CONE_H} />
            </Animated.View>
            <HangingTower levels={levels} />
        </Animated.View>
    );
};

/**
 * Capa del apagón de la pantalla del juego. `active`: el juego está detenido por falla eléctrica, no se quitó y se
 * anima (con «Apagadas» o reducir movimiento no se pinta). Al cambiar a false se desvanece.
 */
export const BlackoutOverlay: React.FC<{ active: boolean }> = ({ active }) => {
    const { mounted, opacity, moving } = useOverlayMount(active);
    if (!mounted) return null;
    return <BlackoutLayer opacity={opacity} running={moving} />;
};

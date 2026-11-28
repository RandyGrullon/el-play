import React, { useEffect, useId, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { boltPath } from '../../lib/lightning';
import { useOverlayMount } from './useOverlayMount';

// Juego detenido por tormenta eléctrica (como StormOverlay de la web): cielo cargado arriba y relámpagos al azar
// (cuándo, dónde caen, cuántos destellos y sus ramas se deciden en vivo con temporizadores: nunca se repite igual). Va
// junto con la lluvia (RainOverlay), encima de ella. No se toca (pointerEvents none) y no la lee el lector de pantalla.
// Entra y sale con un fundido; se detiene fuera de la pantalla o en segundo plano.

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Las nubes van y vienen despacio (38 s cada vez) */
const DRIFT_MS = 38000;
/** El rayo nuevo se dibuja antes de prender (un cuadro de React): así no se asoma el anterior */
const DRAW_MS = 40;
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

// Cuatro nubes oscuras en la franja de arriba (las de .storm-clouds de la web), en % de la franja
const CLOUDS = [
    { cx: 12, cy: 40, rx: 22, ry: 60, color: 'rgb(26,32,48)', alpha: 0.9 },
    { cx: 38, cy: 30, rx: 26, ry: 55, color: 'rgb(34,40,58)', alpha: 0.85 },
    { cx: 64, cy: 42, rx: 24, ry: 65, color: 'rgb(24,30,46)', alpha: 0.9 },
    { cx: 88, cy: 32, rx: 22, ry: 55, color: 'rgb(32,38,56)', alpha: 0.85 }
];

/** La franja de nubes: más ancha que la pantalla (−20 % a cada lado), pasa de −6 % a 6 % de su ancho */
const Clouds: React.FC<{ running: boolean }> = ({ running }) => {
    const { width } = useWindowDimensions();
    const id = `storm${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const drift = useSharedValue(0);
    useEffect(() => {
        if (!running) {
            cancelAnimation(drift);
            return;
        }
        // Siempre desde 0: withRepeat va y vuelve hasta el valor con que empezó
        drift.set(0);
        drift.set(withRepeat(withTiming(1, { duration: DRIFT_MS, easing: Easing.bezier(0.42, 0, 0.58, 1) }), -1, true));
        return () => cancelAnimation(drift);
    }, [running, drift]);
    const band = width * 1.4;
    const move = useAnimatedStyle(() => ({ transform: [{ translateX: (drift.get() * 0.12 - 0.06) * band }] }));
    return (
        <Animated.View style={[{ position: 'absolute', left: -width * 0.2, width: band, top: -40, height: 210, opacity: 0.85 }, move]}>
            {/* La web las difumina (blur de 16 px); aquí cada nube ya se desvanece hacia el borde */}
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                <Defs>
                    {CLOUDS.map((cloud, index) => (
                        <RadialGradient key={index} id={`${id}-${index}`}>
                            <Stop offset="0" stopColor={cloud.color} stopOpacity={cloud.alpha} />
                            <Stop offset="0.7" stopColor={cloud.color} stopOpacity={0} />
                        </RadialGradient>
                    ))}
                </Defs>
                {CLOUDS.map((cloud, index) => (
                    <Ellipse key={index} cx={cloud.cx} cy={cloud.cy} rx={cloud.rx} ry={cloud.ry} fill={`url(#${id}-${index})`} />
                ))}
            </Svg>
        </Animated.View>
    );
};

interface Bolt {
    d: string;
    width: number;
    height: number;
}

/** Los relámpagos: uno a tres destellos seguidos cada vez y el próximo en 2–9 s (a veces enseguida, un doble) */
const useLightning = (running: boolean, flash: SharedValue<number>, glow: SharedValue<number>) => {
    const { width, height } = useWindowDimensions();
    const size = useRef({ width, height });
    const [bolt, setBolt] = useState<Bolt | null>(null);
    useEffect(() => {
        size.current = { width, height };
    }, [width, height]);

    useEffect(() => {
        if (!running) return;
        // Cada temporizador se quita de la lista al correr: la tormenta puede durar horas
        const timers = new Set<ReturnType<typeof setTimeout>>();
        const at = (ms: number, run: () => void) => {
            const timer = setTimeout(() => {
                timers.delete(timer);
                run();
            }, ms);
            timers.add(timer);
        };
        const set = (value: SharedValue<number>, to: number, fade = 0) => value.set(fade ? withTiming(to, { duration: fade, easing: EASE_OUT }) : to);

        const strike = () => {
            const { width: w, height: h } = size.current;
            setBolt({ d: boltPath(w, h), width: w, height: h });
            // Uno a tres destellos seguidos, cada uno con su fuerza
            const pulses = 1 + Math.floor(Math.random() * 3);
            let t = DRAW_MS;
            for (let index = 0; index < pulses; index++) {
                const peak = between(0.4, 0.85);
                const last = index === pulses - 1;
                at(t, () => {
                    set(flash, peak);
                    set(glow, 1);
                });
                t += between(45, 110);
                at(t, () => {
                    set(flash, between(0.04, 0.18));
                    set(glow, last ? 0.7 : 0.25);
                });
                t += between(50, 150);
            }
            at(t, () => {
                set(flash, 0, 550);
                set(glow, 0, 380);
            });
            // El próximo: a veces enseguida (un doble), casi siempre entre 2 y 9 s
            at(t + (Math.random() < 0.18 ? between(500, 1200) : between(2000, 9000)), strike);
        };
        at(between(700, 1600), strike);
        return () => {
            timers.forEach((timer) => clearTimeout(timer));
            cancelAnimation(flash);
            cancelAnimation(glow);
            flash.set(0);
            glow.set(0);
        };
    }, [running, flash, glow]);
    return bolt;
};

// El trazo del rayo: blanco con dos halos azules debajo (la web los hace con drop-shadow de 6 y 18 px)
const STROKES = [
    { color: '#8fb4ff', width: 16, opacity: 0.22 },
    { color: '#cfe0ff', width: 8, opacity: 0.45 },
    { color: '#ffffff', width: 3, opacity: 1 }
];

const StormLayer: React.FC<{ opacity: SharedValue<number>; running: boolean }> = ({ opacity, running }) => {
    const flash = useSharedValue(0);
    const glow = useSharedValue(0);
    const bolt = useLightning(running, flash, glow);
    const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
    const flashStyle = useAnimatedStyle(() => ({ opacity: flash.get() }));
    const boltStyle = useAnimatedStyle(() => ({ opacity: glow.get() }));
    return (
        <Animated.View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { zIndex: 60, overflow: 'hidden' }, fade]}>
            {/* El cielo cargado: oscuro arriba, se aclara al medio y vuelve a oscurecer abajo */}
            <LinearGradient colors={['rgba(12,18,34,0.55)', 'rgba(12,18,34,0.16)', 'rgba(12,18,34,0.3)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
            <Clouds running={running} />
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgb(226,236,255)' }, flashStyle]} />
            <Animated.View style={[StyleSheet.absoluteFill, boltStyle]}>
                {bolt && (
                    <View style={StyleSheet.absoluteFill}>
                        <Svg width="100%" height="100%" viewBox={`0 0 ${bolt.width} ${bolt.height}`} preserveAspectRatio="none">
                            {STROKES.map((stroke) => (
                                <Path key={stroke.width} d={bolt.d} fill="none" stroke={stroke.color} strokeOpacity={stroke.opacity} strokeWidth={stroke.width} strokeLinejoin="round" strokeLinecap="round" />
                            ))}
                        </Svg>
                    </View>
                )}
            </Animated.View>
        </Animated.View>
    );
};

/**
 * Capa de la tormenta eléctrica de la pantalla del juego (la lluvia va aparte, debajo). `active`: el juego está detenido
 * por tormenta, no se quitó y se anima (con «Apagadas» o reducir movimiento no se pinta). Al cambiar a false se
 * desvanece.
 */
export const StormOverlay: React.FC<{ active: boolean }> = ({ active }) => {
    const { mounted, opacity, moving } = useOverlayMount(active);
    if (!mounted) return null;
    return <StormLayer opacity={opacity} running={moving} />;
};

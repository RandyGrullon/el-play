import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions, type TextStyle } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { fonts } from '../../theme/tokens';
import { BULBS_OFF, HangingTower } from './BlackoutOverlay';
import { RadialGlow, type GlowStop } from './RadialGlow';

// Empezó el juego (como PlayballOverlay de la web): la app se oscurece, bajan las luces del play, los focos prenden uno
// a uno en orden al azar (cada uno con su chispazo), estalla la luz y sale «¡Playball!» con los dos equipos. Dura
// ~4,4 s y se va sola. No se toca (pointerEvents none) y no la lee el lector de pantalla.

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Cuándo pasa cada cosa (ms desde que aparece) */
export const PLAYBALL_TIMES = { lightsFrom: 1000, lightsTo: 1950, burst: 2100, leave: 3800, done: 4400 };

// Las curvas de la web: ease, ease-out y el rebote del letrero (cubic-bezier(.2,1.6,.4,1))
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const POP = Easing.bezier(0.2, 1.6, 0.4, 1);

// El estallido de luz (.playball-flash): blanco arriba al centro que se abre a toda la pantalla
const BURST: GlowStop[] = [
    [0, '#ffffff', 0.95],
    [0.55, 'rgb(232,240,255)', 0.55],
    [1, 'rgb(232,240,255)', 0]
];

const shadow = Platform.select({
    web: { textShadow: '0 4px 24px rgba(0,0,0,0.55)' } as object,
    default: { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 24, textShadowOffset: { width: 0, height: 4 } }
}) as TextStyle;

/** Los focos en orden al azar (Fisher-Yates) */
const shuffled = (count: number) => {
    const order = Array.from({ length: count }, (_, index) => index);
    for (let index = order.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [order[index], order[other]] = [order[other], order[index]];
    }
    return order;
};

export const PlayballOverlay: React.FC<{ away: string; home: string; onDone: () => void }> = ({ away, home, onDone }) => {
    const { t } = useTranslation();
    const { width } = useWindowDimensions();
    const levels = useSharedValue(BULBS_OFF);
    const root = useSharedValue(1);
    const dark = useSharedValue(0);
    const flash = useSharedValue(0);
    const pop = useSharedValue(0);
    const done = useRef(onDone);
    useEffect(() => {
        done.current = onDone;
    }, [onDone]);

    useEffect(() => {
        const timers: ReturnType<typeof setTimeout>[] = [];
        const at = (ms: number, run: () => void) => timers.push(setTimeout(run, Math.max(0, ms)));
        dark.set(withTiming(1, { duration: 350, easing: EASE }));
        // Cada foco prende a su tiempo, con un chispazo antes de quedarse
        const current = [...BULBS_OFF];
        const light = (bulb: number, level: number) => {
            current[bulb] = level;
            levels.set([...current]);
        };
        const order = shuffled(current.length);
        const span = PLAYBALL_TIMES.lightsTo - PLAYBALL_TIMES.lightsFrom;
        order.forEach((bulb, index) => {
            const start = PLAYBALL_TIMES.lightsFrom + (span / order.length) * index + between(-60, 60);
            at(start, () => light(bulb, between(0.5, 0.9)));
            at(start + between(50, 90), () => light(bulb, 0.1));
            at(start + between(120, 200), () => light(bulb, 1));
        });
        // Estalla la luz: se va lo oscuro, destella y salta el letrero
        at(PLAYBALL_TIMES.burst, () => {
            dark.set(withTiming(0, { duration: 500, easing: EASE }));
            flash.set(withSequence(withTiming(1, { duration: 108, easing: EASE_OUT }), withTiming(0, { duration: 792, easing: EASE_OUT })));
            pop.set(withTiming(1, { duration: 600, easing: POP }));
        });
        at(PLAYBALL_TIMES.leave, () => root.set(withTiming(0, { duration: 500, easing: EASE })));
        at(PLAYBALL_TIMES.done, () => done.current());
        return () => {
            timers.forEach((timer) => clearTimeout(timer));
            [root, dark, flash, pop].forEach((value) => cancelAnimation(value));
        };
    }, [levels, root, dark, flash, pop]);

    const rootStyle = useAnimatedStyle(() => ({ opacity: root.get() }));
    const darkStyle = useAnimatedStyle(() => ({ opacity: dark.get() }));
    const flashStyle = useAnimatedStyle(() => ({ opacity: flash.get() }));
    // El rebote pasa de 1 en la escala; la opacidad se queda en 1
    const popStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.get()), transform: [{ scale: 0.6 + 0.4 * pop.get() }] }));
    // clamp(64px, 20vw, 140px) de la web
    const size = Math.min(140, Math.max(64, width * 0.2));

    return (
        <Animated.View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { zIndex: 65, overflow: 'hidden' }, rootStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(3,4,8,0.78)' }, darkStyle]} />
            <Animated.View style={[StyleSheet.absoluteFill, flashStyle]}>
                <RadialGlow cx={50} cy={20} rx={90} ry={70} stops={BURST} />
            </Animated.View>
            <HangingTower levels={levels} />
            <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, popStyle]}>
                <View style={{ alignItems: 'center', gap: 6 }}>
                    <Text allowFontScaling={false} style={[{ fontFamily: fonts.condensed, fontSize: size, lineHeight: size * 0.9, letterSpacing: size * 0.02, color: '#fff', textAlign: 'center' }, shadow]}>
                        {t('lights.playball')}
                    </Text>
                    <Text allowFontScaling={false} style={[{ fontFamily: fonts.condensed, fontSize: 26, letterSpacing: 26 * 0.12, color: '#fff', opacity: 0.9 }, shadow]}>
                        {away} · {home}
                    </Text>
                </View>
            </Animated.View>
        </Animated.View>
    );
};

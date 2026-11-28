import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useMotion } from '../../lib/motion';
import { Txt } from '../ui';
import { RadialGlow, type GlowStop } from '../game/RadialGlow';

// Marcador de estadio de la cabecera del juego (como RollingScore de la web): cuando cambian las carreras, el número
// viejo sube y se va y el nuevo entra desde abajo con un rebote (al revés si bajan, una corrección), y la mitad del
// equipo destella al anotar. Solo cuando cambia de verdad en el mismo juego: no al abrirlo ni al pasar a otro juego
// (cambia el equipo). Sin animaciones («Apagadas» o reducir movimiento) queda el número quieto.

const OUT_MS = 450;
const IN_MS = 650;
// ease-in para el que se va; el rebote de la web (cubic-bezier(.2,1.5,.4,1)) para el que entra
const OUT_EASE = Easing.bezier(0.42, 0, 1, 1);
const IN_EASE = Easing.bezier(0.2, 1.5, 0.4, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
/** Margen arriba y abajo de la ventana del número: el rebote y los trazos altos no se cortan */
const ROOM = 16;

export interface ScoreChange {
    /** Cuántas veces cambió (sube con cada cambio del mismo equipo) */
    count: number;
    /** De cuánto venía en el último cambio */
    from: number;
    /** El último cambio subió (anotó); si no, bajó (corrección) */
    up: boolean;
    /** Cuántas veces anotó (solo sube cuando sube el marcador): dispara el destello y el «+N» */
    scored: number;
    /** Cuántas carreras entraron la última vez que anotó */
    runs: number;
}

/**
 * Los cambios del marcador de un equipo: 0 al empezar y nada si cambió el equipo (otro juego). Un solo contador para
 * el número que rueda, el destello y el «+N» del PRO.
 */
export const useScoreChange = (value: number, teamId: number): ScoreChange => {
    const [seen, setSeen] = useState({ value, teamId });
    const [change, setChange] = useState<ScoreChange>({ count: 0, from: value, up: true, scored: 0, runs: 0 });
    // Ajustar el estado cuando cambia el marcador (el patrón de React para «el valor anterior»)
    if (seen.value !== value || seen.teamId !== teamId) {
        setSeen({ value, teamId });
        if (seen.teamId === teamId) {
            const up = value > seen.value;
            setChange({ count: change.count + 1, from: seen.value, up, scored: change.scored + (up ? 1 : 0), runs: up ? value - seen.value : change.runs });
        }
    }
    return change;
};

interface RollingScoreProps {
    value: number;
    change: ScoreChange;
    color: string;
    /** Alto de línea del número (la letra va a 76) */
    lineHeight: number;
    /** Barlow Condensed (PRO) en vez de Outfit */
    condensed?: boolean;
    /** Alineado a la derecha (la mitad del local) */
    end?: boolean;
}

/**
 * Un cambio: el viejo se va y el nuevo entra. Se monta de nuevo con cada cambio (key) ya en su punto de partida (el
 * nuevo escondido abajo), como una animación de CSS al aparecer: así no se asoma el número nuevo antes de rodar.
 */
const Roll: React.FC<{ up: boolean; travel: number; leaving: React.ReactNode; entering: React.ReactNode }> = ({ up, travel, leaving, entering }) => {
    const out = useSharedValue(0);
    const enter = useSharedValue(0);
    useEffect(() => {
        out.set(withTiming(1, { duration: OUT_MS, easing: OUT_EASE }));
        enter.set(withTiming(1, { duration: IN_MS, easing: IN_EASE }));
        return () => {
            cancelAnimation(out);
            cancelAnimation(enter);
        };
    }, [out, enter]);
    // Si subió, el viejo se va por arriba y el nuevo llega de abajo; si bajó, al revés
    const direction = up ? 1 : -1;
    const outStyle = useAnimatedStyle(() => ({ opacity: 1 - out.get(), transform: [{ translateY: -direction * out.get() * travel }] }));
    const inStyle = useAnimatedStyle(() => ({ transform: [{ translateY: direction * (1 - enter.get()) * travel }] }));
    return (
        <>
            <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ position: 'absolute', left: 0, right: 0, top: ROOM }, outStyle]}>
                {leaving}
            </Animated.View>
            <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={inStyle}>
                {entering}
            </Animated.View>
        </>
    );
};

export const RollingScore: React.FC<RollingScoreProps> = ({ value, change, color, lineHeight, condensed, end }) => {
    const motion = useMotion();
    // Alto del número (se mide: «Texto grande» lo agranda) y el último cambio que ya terminó de rodar
    const [height, setHeight] = useState(lineHeight);
    const [settled, setSettled] = useState(0);
    const rolling = change.count > 0 && motion.animate && settled !== change.count;
    useEffect(() => {
        if (!rolling) return;
        // Al terminar vuelve a ser el número quieto de siempre (sin la ventana que lo recorta)
        const timer = setTimeout(() => setSettled(change.count), IN_MS + 50);
        return () => clearTimeout(timer);
    }, [rolling, change.count]);

    const number = (shown: number) => (
        <Txt size={76} weight="extrabold" condensed={condensed} color={color} tabular style={{ lineHeight, textAlign: end ? 'right' : 'left' }}>
            {shown}
        </Txt>
    );
    if (!rolling) return <View onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>{number(value)}</View>;
    return (
        <View accessible accessibilityRole="text" accessibilityLabel={String(value)} style={{ overflow: 'hidden', paddingVertical: ROOM, marginVertical: -ROOM }}>
            <Roll key={change.count} up={change.up} travel={height + 2 * ROOM} leaving={number(change.from)} entering={number(value)} />
        </View>
    );
};

// El destello de la web (.score-flash): blanco desde abajo al centro, que se apaga hacia los bordes
const FLASH: GlowStop[] = [
    [0, '#ffffff', 0.55],
    [0.7, '#ffffff', 0]
];

/** Destello sobre toda la mitad del equipo cuando anota (`trigger`: change.scored). Va con posición absoluta. */
export const ScoreFlash: React.FC<{ trigger: number }> = ({ trigger }) => {
    const motion = useMotion();
    const on = trigger > 0 && motion.animate;
    const glow = useSharedValue(0);
    useEffect(() => {
        if (!on) return;
        // Prende, baja, vuelve a subir y se apaga (1,1 s, los pasos de la web)
        glow.set(0);
        glow.set(
            withSequence(
                withTiming(1, { duration: 165, easing: EASE_OUT }),
                withTiming(0.35, { duration: 220, easing: EASE_OUT }),
                withTiming(0.8, { duration: 165, easing: EASE_OUT }),
                withTiming(0, { duration: 550, easing: EASE_OUT })
            )
        );
        return () => cancelAnimation(glow);
    }, [on, trigger, glow]);
    const style = useAnimatedStyle(() => ({ opacity: glow.get() }));
    if (!on) return null;
    return (
        <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, style]}>
            <RadialGlow cx={50} cy={70} rx={80} ry={70} stops={FLASH} />
        </Animated.View>
    );
};

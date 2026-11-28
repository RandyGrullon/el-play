import React, { useEffect, useId } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '../../theme/theme';
import { useOverlayMount } from './useOverlayMount';

// Juego detenido por niebla (como FogOverlay de la web): un velo de bruma y tres capas que pasan despacio por la
// pantalla, cada una a su velocidad (una en sentido contrario). Deja leer la página. Todo se mueve en el hilo de la
// interfaz. No se toca (pointerEvents none) y no la lee el lector de pantalla. Entra y sale con un fundido de 900 ms;
// se detiene fuera de la pantalla o en segundo plano.

const FADE_MS = 900;

// Las manchas de bruma de un tramo del ancho de la pantalla (las de .fog-layer de la web), en % del tramo
const BLOBS = [
    { cx: 10, cy: 28, rx: 26, ry: 22, alpha: 0.9 },
    { cx: 36, cy: 66, rx: 30, ry: 18, alpha: 0.85 },
    { cx: 60, cy: 38, rx: 24, ry: 24, alpha: 0.9 },
    { cx: 86, cy: 78, rx: 28, ry: 20, alpha: 0.8 }
];
// Cada capa mide dos pantallas de ancho y pasa una entera por vuelta; el tramo se repite (también medio afuera a los
// lados), así la vuelta empata sin salto
const COPIES = [-1, 0, 1, 2];

interface LayerSpec {
    /** Dónde empieza, en fracción del alto */
    top: number;
    opacity: number;
    /** Lo que tarda en pasar una pantalla */
    ms: number;
    /** De izquierda a derecha (las otras van al revés) */
    reverse: boolean;
}

const LAYERS: LayerSpec[] = [
    { top: 0, opacity: 0.9, ms: 70000, reverse: false },
    { top: 0.18, opacity: 0.75, ms: 46000, reverse: true },
    { top: -0.22, opacity: 0.6, ms: 95000, reverse: false }
];

const FogLayer: React.FC<{ spec: LayerSpec; color: string; running: boolean }> = ({ spec, color, running }) => {
    const { width, height } = useWindowDimensions();
    const id = `fog${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const pass = useSharedValue(0);
    useEffect(() => {
        if (!running) {
            cancelAnimation(pass);
            return;
        }
        pass.set(0);
        pass.set(withRepeat(withTiming(1, { duration: spec.ms, easing: Easing.linear }), -1, false));
        return () => cancelAnimation(pass);
    }, [running, pass, spec.ms]);
    const move = useAnimatedStyle(() => ({ transform: [{ translateX: -(spec.reverse ? 1 - pass.get() : pass.get()) * width }] }));
    return (
        <Animated.View style={[{ position: 'absolute', left: 0, top: spec.top * height, width: width * 2, height, opacity: spec.opacity }, move]}>
            {/* La web las difumina (blur de 18 px); aquí cada mancha ya se desvanece hacia el borde */}
            <Svg width="100%" height="100%" viewBox="0 0 200 100" preserveAspectRatio="none">
                <Defs>
                    {BLOBS.map((blob, index) => (
                        <RadialGradient key={index} id={`${id}-${index}`}>
                            <Stop offset="0" stopColor={color} stopOpacity={blob.alpha} />
                            <Stop offset="0.72" stopColor={color} stopOpacity={0} />
                        </RadialGradient>
                    ))}
                </Defs>
                {COPIES.map((copy) =>
                    BLOBS.map((blob, index) => <Ellipse key={`${copy}-${index}`} cx={copy * 100 + blob.cx} cy={blob.cy} rx={blob.rx} ry={blob.ry} fill={`url(#${id}-${index})`} />)
                )}
            </Svg>
        </Animated.View>
    );
};

const FogLayers: React.FC<{ opacity: SharedValue<number>; running: boolean }> = ({ opacity, running }) => {
    const { isDark } = useTheme();
    // El gris de la bruma de la web (--fog): más oscuro en el tema oscuro
    const rgb = isDark ? '168,176,192' : '222,226,234';
    const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
    return (
        <Animated.View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { zIndex: 60, overflow: 'hidden' }, fade]}>
            {/* Velo de bruma, más denso abajo */}
            <LinearGradient colors={[`rgba(${rgb},0.22)`, `rgba(${rgb},0.42)`]} style={StyleSheet.absoluteFill} />
            {LAYERS.map((spec) => (
                <FogLayer key={spec.ms} spec={spec} color={`rgb(${rgb})`} running={running} />
            ))}
        </Animated.View>
    );
};

/**
 * Capa de niebla de la pantalla del juego. `active`: el juego está detenido por niebla, no se quitó y se anima (con
 * «Apagadas» o reducir movimiento no se pinta). Al cambiar a false se desvanece.
 */
export const FogOverlay: React.FC<{ active: boolean }> = ({ active }) => {
    const { mounted, opacity, moving } = useOverlayMount(active, FADE_MS);
    if (!mounted) return null;
    return <FogLayers opacity={opacity} running={moving} />;
};

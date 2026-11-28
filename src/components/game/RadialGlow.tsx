import React, { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

// Degradado radial elíptico a lo ancho de la caja, como `radial-gradient(ellipse rx ry at cx cy, …)` de la web: fuera
// de la elipse sigue el último color. Se dibuja con unidades de la caja (objectBoundingBox) en un rectángulo que
// envuelve la elipse, así sale igual en iOS, Android y la web (sin rx/ry ni gradientTransform, que la web no entiende).

/** Una parada: dónde (0–1 del radio), color y opacidad */
export type GlowStop = [offset: number, color: string, opacity: number];

interface RadialGlowProps {
    /** Centro de la elipse en % de la caja */
    cx: number;
    cy: number;
    /** Radios en % del ancho y del alto de la caja */
    rx: number;
    ry: number;
    stops: GlowStop[];
    style?: StyleProp<ViewStyle>;
}

export const RadialGlow: React.FC<RadialGlowProps> = ({ cx, cy, rx, ry, stops, style }) => {
    const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    // Cuántas veces la elipse hace falta para cubrir toda la caja (lo de fuera es la última parada)
    const cover = Math.max(1, cx / rx, (100 - cx) / rx, cy / ry, (100 - cy) / ry) * 1.02;
    return (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                <Defs>
                    <RadialGradient id={id} cx="0.5" cy="0.5" r={(0.5 / cover).toFixed(4)}>
                        {stops.map(([offset, color, opacity], index) => (
                            <Stop key={index} offset={offset} stopColor={color} stopOpacity={opacity} />
                        ))}
                    </RadialGradient>
                </Defs>
                <Rect x={cx - cover * rx} y={cy - cover * ry} width={2 * cover * rx} height={2 * cover * ry} fill={`url(#${id})`} />
            </Svg>
        </View>
    );
};

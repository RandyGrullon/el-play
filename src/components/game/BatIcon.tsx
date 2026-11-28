import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

// Bate de béisbol en diagonal (barril arriba a la derecha, mango y perilla abajo), del color del texto que acompaña.
// Con `label` el lector lo dice junto al nombre (va dentro del enlace o la pestaña); sin él, queda oculto.
export const BatIcon: React.FC<{ color: string; size?: number; label?: string; style?: StyleProp<ViewStyle> }> = ({ color, size = 16, label, style }) => (
    <View style={style} {...(label ? { accessibilityRole: 'image' as const, accessibilityLabel: label } : { 'aria-hidden': true })}>
        <Svg width={size} height={size} viewBox="0 0 24 24">
            <Path d="M15.74 3.74a3.2 3.2 0 0 1 4.52 4.52L8.64 16.64l-1.28-1.28Z" fill={color} />
            <Path d="M8 16 5.2 18.8" stroke={color} strokeWidth={2} strokeLinecap="round" />
            <Circle cx={4.4} cy={19.6} r={1.8} fill={color} />
        </Svg>
    </View>
);

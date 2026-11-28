// Encima del juego a juego de un bateador (igual que la web): escoges cuántos de sus últimos juegos medir y salen
// sumados (juegos, turnos, hits y promedio) junto a lo de la temporada y la carrera en la liga. Lo escogido vale para
// todos los peloteros y para «Últ. N» de la tarjeta del bateador en vivo (lib/recentGames.ts).
import React, { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Minus, Plus } from 'lucide-react-native';
import type { PlayerDetail } from '../../lib/stats';
import { lastGames, MAX_RECENT, recentHitting, setRecentCount, sumHitting, useRecentCount } from '../../lib/recentGames';
import { useTextScale } from '../../state/preferences';
import { useColors } from '../../theme/theme';
import { fonts, radius } from '../../theme/tokens';
import { Card, Row, Txt } from '../ui';

interface Line {
    key: 'recent' | 'season' | 'career';
    label: string;
    g: number;
    ab: number;
    h: number;
    avg: string | null;
}

/** Alto de los botones − + y de «Todos» */
const STEP = 36;
/** Ancho de las columnas de números (J, Turnos, Hits, AVG) */
const COLUMNS = [
    { key: 'g', width: 36 },
    { key: 'ab', width: 60 },
    { key: 'h', width: 44 },
    { key: 'avg', width: 52 }
] as const;

/** − 8 + : se puede escribir cualquier número (lo que no cabe en sus juegos se mide con todos) */
const GamesStepper: React.FC<{ value: number; max: number }> = ({ value, max }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const scale = useTextScale();
    // Lo que se va escribiendo («» mientras se borra); al salir del campo vuelve a lo que se mide
    const [draft, setDraft] = useState<string | null>(null);
    const step = (by: number) => {
        setDraft(null);
        setRecentCount(Math.max(1, Math.min(max, value + by)));
    };
    const button = (by: number, disabled: boolean, label: string, Icon: typeof Minus) => (
        <Pressable
            onPress={() => step(by)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            aria-disabled={disabled || undefined}
            hitSlop={4}
            style={({ pressed }) => ({ width: STEP, height: STEP, borderRadius: STEP / 2, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}
        >
            <Icon size={16} color={colors.ink} />
        </Pressable>
    );
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, backgroundColor: colors.raised }}>
            {button(-1, value <= 1, t('statsPage.measure.fewer'), Minus)}
            <TextInput
                value={draft ?? String(value)}
                onChangeText={(text) => {
                    const digits = text.replace(/\D/g, '');
                    setDraft(digits);
                    const typed = Number.parseInt(digits, 10);
                    if (typed >= 1) setRecentCount(typed);
                }}
                onBlur={() => setDraft(null)}
                keyboardType="number-pad"
                returnKeyType="done"
                // Hasta 200 (más de eso se queda en 200)
                maxLength={String(MAX_RECENT).length}
                selectTextOnFocus
                accessibilityLabel={t('statsPage.measure.input')}
                selectionColor={colors.accent}
                // 16 px: en la web del iPhone un campo más chico agranda la pantalla al tocarlo
                style={[
                    { width: 44 * scale, height: STEP, padding: 0, textAlign: 'center', fontFamily: fonts.extrabold, fontSize: 16 * scale, color: colors.ink, fontVariant: ['tabular-nums'] },
                    Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)
                ]}
            />
            {button(1, value >= max, t('statsPage.measure.more'), Plus)}
        </View>
    );
};

/** «Últimos − 8 + juegos · Todos» y la tabla de lo medido; sin juegos no sale */
export const RecentTotal: React.FC<{ player: PlayerDetail }> = ({ player }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const count = useRecentCount();
    const total = player.log.length;
    if (!total) return null;
    // Más de los que jugó (o 0) es medirlos todos
    const all = count === 0 || count >= total;
    const shown = all ? total : count;
    const recent = recentHitting(lastGames(player.log, shown));

    const lines: Line[] = [];
    const season = player.hitting;
    // Con todos sus juegos, la fila de lo medido sobra si da lo mismo que la temporada
    if (!all || !season || season.ab !== recent.ab || season.h !== recent.h) {
        lines.push({ key: 'recent', label: all ? t('statsPage.measure.allGames', { count: recent.games }) : t('statsPage.recentTotal', { count: shown }), g: recent.games, ...recent });
    }
    if (season) lines.push({ key: 'season', label: t('statsPage.measure.season'), g: season.g, ...sumHitting([season]) });
    if (player.career.length > 1) {
        const career = player.career.map((row) => row.hitting);
        lines.push({ key: 'career', label: t('statsPage.measure.career'), g: career.reduce((sum, line) => sum + (line?.g ?? 0), 0), ...sumHitting(career) });
    }

    return (
        <View accessibilityLabel={t('statsPage.measure.title')}>
            <Card style={{ padding: 12, gap: 10 }}>
                <Row gap={8} wrap>
                    <Txt size={14} weight="bold">
                        {t('statsPage.measure.lastBefore', { count: shown })}
                    </Txt>
                    <GamesStepper value={shown} max={total} />
                    <Txt size={14} weight="bold">
                        {t('statsPage.measure.lastAfter', { count: shown })}
                    </Txt>
                    {/* Medir toda la temporada: marcado mientras se miden todos sus juegos */}
                    <Pressable
                        onPress={() => setRecentCount(0)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: all }}
                        // En la web (react-native-web) el estado solo llega como aria-*
                        aria-selected={all}
                        style={({ pressed }) => ({ marginLeft: 'auto', height: STEP, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: all ? colors.ink : colors.raised, opacity: pressed ? 0.8 : 1 })}
                    >
                        <Txt size={12} weight="bold" color={all ? colors.bg : colors.ink}>
                            {t('statsPage.measure.all')}
                        </Txt>
                    </Pressable>
                </Row>
                <TotalsTable lines={lines} />
            </Card>
        </View>
    );
};

/** Lo medido, la temporada y la carrera: juegos, turnos, hits y promedio */
const TotalsTable: React.FC<{ lines: Line[] }> = ({ lines }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const head = (key: (typeof COLUMNS)[number]['key']) => (key === 'avg' ? 'AVG' : t(`statsPage.measure.${key}`));
    return (
        <View>
            {/* Cabecera: el lector de pantalla la lee de una vez; cada fila dice lo suyo completo */}
            <View accessible accessibilityLabel={[t('statsPage.measure.span'), ...COLUMNS.map((column) => head(column.key))].join(', ')} style={{ flexDirection: 'row', alignItems: 'flex-end', paddingBottom: 4 }}>
                <View style={{ flex: 1 }} />
                {COLUMNS.map((column) => (
                    <Txt key={column.key} size={11} weight="bold" tone="muted" numberOfLines={1} style={{ width: column.width, textAlign: 'right', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        {head(column.key)}
                    </Txt>
                ))}
            </View>
            {lines.map((line) => {
                const strong = line.key === 'recent';
                const avg = line.avg ?? '—';
                return (
                    <View
                        key={line.key}
                        accessible
                        accessibilityLabel={`${line.label}: ${t('statsPage.measure.g')} ${line.g}, ${t('statsPage.recentAb', { count: line.ab })}, ${t('statsPage.recentHits', { count: line.h })}, AVG ${avg}`}
                        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line }}
                    >
                        <Txt size={14} weight={strong ? 'extrabold' : 'semibold'} tone={strong ? 'ink' : 'muted'} style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                            {line.label}
                        </Txt>
                        {[line.g, line.ab, line.h, avg].map((value, index) => (
                            <Txt key={COLUMNS[index].key} size={14} weight={strong && index >= 2 ? 'extrabold' : 'regular'} tabular numberOfLines={1} style={{ width: COLUMNS[index].width, textAlign: 'right' }}>
                                {value}
                            </Txt>
                        ))}
                    </View>
                );
            })}
        </View>
    );
};

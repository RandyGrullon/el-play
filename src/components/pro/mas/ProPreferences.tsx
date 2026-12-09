import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight } from 'lucide-react-native';
import { usePreferences, type AnimationMode } from '../../../state/preferences';
import { useColors } from '../../../theme/theme';
import { alpha, radius, shadow } from '../../../theme/tokens';
import { TeamLogo, Txt } from '../../ui';
import { ModuleHeader, fmtSigned, useProColors, useReducedMotion } from '../kit';
import { ChoiceGroup } from './ChoiceGroup';
import type { TableRow } from './logic';
import { PRO_COLUMN_CHOICES, setTableDensity, toggleProColumn, useProColumns, useTableDensity, type ProColumns, type TableDensity } from './prefs';

// Preferencias PRO (como la web): densidad de las tablas (con una vista previa de la tabla de verdad), columnas que se
// ven primero y el nivel de animación (Grandes, Todas, Cine, Apagadas), con el enlace a verlas en acción.

const ANIMATION_ORDER: AnimationMode[] = ['smart', 'all', 'cine', 'off'];

export const ProPreferences: React.FC<{ rows: TableRow[] | undefined; onShowAnimations: () => void }> = ({ rows, onShowAnimations }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const pro = useProColors();
    const reduced = useReducedMotion();
    const density = useTableDensity();
    const columns = useProColumns();
    const { animationMode, setAnimationMode } = usePreferences();
    const compact = density === 'compact';
    const preview = [...(rows ?? [])].sort((a, b) => a.rank - b.rank).slice(0, 3);
    const cell = compact ? 14 : 16;

    const chips = (group: keyof ProColumns) => (
        <View role="group" accessibilityLabel={t(`pro.mas.prefs.${group}`)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRO_COLUMN_CHOICES[group].map((key) => {
                const on = columns[group].includes(key);
                return (
                    <Pressable
                        key={key}
                        onPress={() => toggleProColumn(group, key)}
                        role="checkbox"
                        aria-checked={on}
                        accessibilityLabel={`${t(`pro.short.${key}`)}, ${t(`pro.mas.prefs.columnName.${key}`)}`}
                        style={({ pressed }) => ({
                            height: 44,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            borderRadius: radius.pill,
                            paddingHorizontal: 14,
                            borderWidth: 1,
                            borderColor: on ? alpha(colors.accent, 0.7) : alpha(colors.line, 0.2),
                            backgroundColor: on ? alpha(colors.accent, 0.16) : 'transparent',
                            opacity: pressed ? 0.85 : 1
                        })}
                    >
                        {on && <Check size={14} color={colors.accentInk} />}
                        <Txt condensed size={15} color={on ? colors.accentInk : colors.muted} style={{ letterSpacing: 0.3 }}>
                            {t(`pro.short.${key}`)}
                        </Txt>
                    </Pressable>
                );
            })}
        </View>
    );

    const head = (text: string, accent = false, left = false) => (
        <Txt size={11} weight="extrabold" color={accent ? colors.accentInk : colors.muted} style={{ textTransform: 'uppercase', letterSpacing: 0.5, textAlign: left ? 'left' : 'right' }}>
            {text}
        </Txt>
    );

    return (
        <View>
            <ModuleHeader title={t('pro.mas.prefs.title')} style={{ marginBottom: 12 }} />
            <View style={[{ gap: 20, borderRadius: radius.card, backgroundColor: colors.surface, padding: 16, borderWidth: 1, borderColor: alpha(colors.line, 0.06) }, shadow('card')]}>
                <View style={{ gap: 12 }}>
                    <Txt weight="extrabold">{t('pro.mas.prefs.density')}</Txt>
                    <ChoiceGroup<TableDensity>
                        label={t('pro.mas.prefs.density')}
                        value={density}
                        onChange={setTableDensity}
                        options={[
                            { value: 'comfortable', label: t('pro.mas.prefs.comfortable') },
                            { value: 'compact', label: t('pro.mas.prefs.compact') }
                        ]}
                    />
                    {preview.length > 0 && (
                        <View accessible accessibilityLabel={t('pro.mas.prefs.previewCaption', { rows: compact ? 32 : 40 })} style={{ borderRadius: radius.tile, overflow: 'hidden', borderWidth: 1, borderColor: alpha(colors.line, 0.1) }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.raised, height: 32 }}>
                                <View style={{ flex: 1, paddingHorizontal: 12 }}>{head(t('pro.mas.prefs.team'), false, true)}</View>
                                <View style={{ width: 40, paddingHorizontal: 6 }}>{head(t('pro.short.w'))}</View>
                                <View style={{ width: 40, paddingHorizontal: 6 }}>{head(t('pro.short.l'))}</View>
                                <View style={{ width: 56, paddingHorizontal: 6 }}>{head('PCT')}</View>
                                <View style={{ width: 64, height: '100%', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: alpha(colors.accent, 0.1) }}>{head(t('pro.mas.prefs.diff'), true)}</View>
                            </View>
                            {preview.map((row) => {
                                const diff = row.pro?.runDiff ?? (typeof row.runsScored === 'number' && typeof row.runsAllowed === 'number' ? row.runsScored - row.runsAllowed : null);
                                const tone = diff === null || diff === 0 ? colors.ink : diff > 0 ? pro.up : pro.down;
                                return (
                                    <View key={row.team.id} style={{ flexDirection: 'row', alignItems: 'center', height: compact ? 32 : 40, borderTopWidth: 1, borderTopColor: alpha(colors.line, 0.1) }}>
                                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 }}>
                                            <TeamLogo team={row.team} size={compact ? 16 : 20} />
                                            <Txt size={cell} weight="extrabold">
                                                {row.team.abbrev}
                                            </Txt>
                                        </View>
                                        <Txt size={cell} weight="bold" tabular style={{ width: 40, paddingHorizontal: 6, textAlign: 'right' }}>
                                            {row.wins}
                                        </Txt>
                                        <Txt size={cell} weight="bold" tabular style={{ width: 40, paddingHorizontal: 6, textAlign: 'right' }}>
                                            {row.losses}
                                        </Txt>
                                        <Txt size={cell} weight="bold" tabular style={{ width: 56, paddingHorizontal: 6, textAlign: 'right' }}>
                                            {row.pct}
                                        </Txt>
                                        <View style={{ width: 64, height: '100%', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: alpha(colors.accent, 0.1) }}>
                                            <Txt size={cell} weight="extrabold" tabular color={tone} style={{ textAlign: 'right' }}>
                                                {diff === null ? '—' : fmtSigned(diff)}
                                            </Txt>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>

                <View style={{ gap: 10 }}>
                    <View>
                        <Txt weight="extrabold">{t('pro.mas.prefs.columns')}</Txt>
                        <Txt size={13} tone="muted">
                            {t('pro.mas.prefs.columnsHint')}
                        </Txt>
                    </View>
                    <Txt eyebrow style={{ paddingTop: 4 }}>
                        {t('pro.mas.prefs.hitting')}
                    </Txt>
                    {chips('hitting')}
                    <Txt eyebrow style={{ paddingTop: 4 }}>
                        {t('pro.mas.prefs.pitching')}
                    </Txt>
                    {chips('pitching')}
                </View>

                <View style={{ gap: 10 }}>
                    <Txt weight="extrabold">{t('pro.mas.prefs.animation')}</Txt>
                    <ChoiceGroup<AnimationMode>
                        grid
                        label={t('pro.mas.prefs.animation')}
                        value={animationMode}
                        onChange={setAnimationMode}
                        options={ANIMATION_ORDER.map((mode) => ({ value: mode, label: mode === 'cine' ? t('pro.mas.prefs.cine') : t(`more.animationMode.${mode}`), special: mode === 'cine' }))}
                    />
                    <Txt size={13} color={alpha(colors.ink, 0.85)} style={{ lineHeight: 18 }} accessibilityLiveRegion="polite">
                        {t(`pro.mas.prefs.animationHint.${animationMode}`)}
                    </Txt>
                    <Txt size={12} tone="muted">
                        {reduced ? t('pro.mas.prefs.reducedOn') : t('pro.mas.prefs.reduced')}
                    </Txt>
                    <Pressable
                        onPress={onShowAnimations}
                        accessibilityRole="button"
                        style={({ pressed }) => ({ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, backgroundColor: colors.raised, opacity: pressed ? 0.85 : 1 })}
                    >
                        <Txt size={14} weight="bold">
                            {t('pro.mas.prefs.showAnimations')}
                        </Txt>
                        <ChevronRight size={16} color={colors.ink} />
                    </Pressable>
                </View>
            </View>
        </View>
    );
};

import React, { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react-native';
import type { LeagueId } from '../../../types';
import { seasonLabel } from '../../../lib/format';
import { useProGlossary, type GlossaryMetric } from '../../../lib/pro/pantallas';
import { useColors } from '../../../theme/theme';
import { alpha, fonts, radius } from '../../../theme/tokens';
import { PlayerPhoto, Skeleton, Txt } from '../../ui';
import { ChipButton, Enter, GradientCard, GrowBar, ModuleHeader, ProButton, ProNote, useInView } from '../kit';
import { formatMetric, metricBar, plain } from './logic';

// Glosario PRO (como la web): qué mide cada cifra, su fórmula, el líder de la liga y una barra con la marca del
// promedio. La barra más larga siempre es la mejor (en «menos es mejor» la escala va al revés). Con buscador sin tildes.

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const MetricRow: React.FC<{ metric: GlossaryMetric; index: number; fip: number | null; first: boolean }> = ({ metric, index, fip, first }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const colors = useColors();
    const { setNode, onLayout, seen } = useInView();
    const [width, setWidth] = useState(0);
    const term = t(`pro.mas.glossary.metrics.${metric.id}.term`);
    const leader = metric.leader;
    const value = formatMetric(metric.value, metric.format, lang);
    const league = formatMetric(metric.league, metric.format, lang);
    const color = leader?.color ?? colors.accent;
    const bar = metricBar(metric.value, metric.max, metric.lowerIsBetter);
    const mark = metricBar(metric.league, metric.max, metric.lowerIsBetter);
    // Extremos de la escala: «0» y el tope redondo («1.200», «30 %», «6.00»)
    const pct = (n: number) => (lang.startsWith('en') ? `${n}%` : `${n} %`);
    const zero = metric.format === 'pct' ? pct(0) : '0';
    const top = metric.format === 'pct' && metric.max !== null ? pct(Number(metric.max.toFixed(1))) : formatMetric(metric.max, metric.format, lang);
    const formula = t(`pro.mas.glossary.metrics.${metric.id}.formula`, { fip: fip !== null ? fip.toFixed(2) : t('pro.mas.glossary.fipConstant') });
    const leagueText = t('pro.mas.glossary.league', { value: league });
    // La etiqueta del promedio va centrada en la marca, sin salirse por los lados (20-80 %)
    const labelAt = Math.min(0.8, Math.max(0.2, mark)) * width;

    return (
        <View ref={setNode} onLayout={onLayout} style={{ gap: 8, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: alpha(colors.line, 0.1) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Txt condensed size={26} style={{ lineHeight: 28 }}>
                    {term}
                </Txt>
                <Txt size={13} weight="semibold" tone="muted" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                    {t(`pro.mas.glossary.metrics.${metric.id}.name`)}
                </Txt>
                {metric.lowerIsBetter && (
                    <View style={{ borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: colors.raised }}>
                        <Txt size={11} weight="bold" color={alpha(colors.ink, 0.8)}>
                            {t('pro.kit.glossary.lowerBetter')}
                        </Txt>
                    </View>
                )}
            </View>
            <View style={{ borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.bg, borderWidth: 1, borderColor: alpha(colors.line, 0.1) }}>
                <Txt size={13} color={alpha(colors.ink, 0.9)} style={{ fontFamily: MONO }}>
                    {formula}
                </Txt>
            </View>
            {leader && metric.value !== null ? (
                <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <PlayerPhoto personId={leader.id} name={leader.name} size={30} background={color} team={leader.teamId ? { id: leader.teamId, logo: leader.logo, color: leader.color } : null} />
                        <Txt size={13} tone="muted" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                            {t('pro.mas.glossary.leader')}{' '}
                            <Txt size={13} weight="extrabold">
                                {leader.name}
                            </Txt>
                            {leader.abbrev ? ` · ${leader.abbrev}` : ''}
                        </Txt>
                        <Txt condensed size={26} tabular style={{ lineHeight: 28 }}>
                            {value}
                        </Txt>
                    </View>
                    <View
                        accessible
                        accessibilityRole="image"
                        accessibilityLabel={t('pro.mas.glossary.barAria', {
                            leader: leader.name,
                            value,
                            league,
                            scale: metric.lowerIsBetter ? t('pro.mas.glossary.scaleLower', { top, zero }) : t('pro.mas.glossary.scale', { top, zero })
                        })}
                    >
                        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ justifyContent: 'center', height: 16 }}>
                            <GrowBar value={bar} color={color} index={index} seen={seen} height={8} />
                            {metric.league !== null && width > 0 && <View style={{ position: 'absolute', top: 0, left: mark * width - 1, width: 2, height: 16, borderRadius: 1, backgroundColor: colors.ink }} />}
                        </View>
                        <View style={{ height: 18, marginTop: 2 }}>
                            <Txt size={11} weight="semibold" tone="muted" style={{ position: 'absolute', left: 0 }}>
                                {metric.lowerIsBetter ? top : zero}
                            </Txt>
                            {metric.league !== null && width > 0 && (
                                <Txt size={11} weight="bold" color={alpha(colors.ink, 0.8)} numberOfLines={1} style={{ position: 'absolute', left: labelAt - 60, width: 120, textAlign: 'center' }}>
                                    {leagueText}
                                </Txt>
                            )}
                            <Txt size={11} weight="semibold" tone="muted" style={{ position: 'absolute', right: 0 }}>
                                {metric.lowerIsBetter ? zero : top}
                            </Txt>
                        </View>
                    </View>
                </>
            ) : (
                <Txt size={13} tone="muted">
                    {t('pro.mas.glossary.noLeader')}
                </Txt>
            )}
        </View>
    );
};

export const ProGlossary: React.FC<{ league: LeagueId }> = ({ league }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const query = useProGlossary(league);
    const [group, setGroup] = useState<'hitting' | 'pitching'>('hitting');
    const [search, setSearch] = useState('');
    const data = query.data;
    const needle = plain(search.trim());
    const matches = (metric: GlossaryMetric) =>
        [t(`pro.mas.glossary.metrics.${metric.id}.term`), t(`pro.mas.glossary.metrics.${metric.id}.name`), metric.id].some((text) => plain(text).includes(needle));
    const shown = data ? (needle ? data.metrics.filter(matches) : data.metrics.filter((metric) => metric.group === group)) : [];

    return (
        <View>
            <ModuleHeader title={t('pro.mas.glossary.section')} style={{ marginBottom: 12 }} />
            <GradientCard>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                    <Txt size={20} weight="black" accessibilityRole="header" style={{ flexShrink: 1, letterSpacing: -0.3 }}>
                        {t('pro.mas.glossary.title')}
                    </Txt>
                    {data && (
                        <Txt size={13} tone="muted">
                            {t('pro.mas.glossary.count', { count: data.metrics.length })}
                        </Txt>
                    )}
                </View>
                <View style={{ justifyContent: 'center', marginBottom: 12 }}>
                    <TextInput
                        value={search}
                        onChangeText={setSearch}
                        placeholder={t('pro.mas.glossary.placeholder')}
                        placeholderTextColor={colors.muted}
                        accessibilityLabel={t('pro.kit.glossary.search')}
                        autoCorrect={false}
                        autoCapitalize="none"
                        returnKeyType="search"
                        clearButtonMode="while-editing"
                        style={{ height: 48, borderRadius: radius.tile, backgroundColor: colors.raised, paddingLeft: 44, paddingRight: 12, fontSize: 15, fontFamily: fonts.regular, color: colors.ink, borderWidth: 1, borderColor: alpha(colors.line, 0.1) }}
                    />
                    <View pointerEvents="none" style={{ position: 'absolute', left: 14 }}>
                        <Search size={18} color={colors.muted} />
                    </View>
                </View>
                {!needle && (
                    <View role="group" accessibilityLabel={t('pro.mas.glossary.groups')} style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
                        {(['hitting', 'pitching'] as const).map((value) => (
                            <ChipButton key={value} active={group === value} onPress={() => setGroup(value)}>
                                {t(`pro.mas.prefs.${value}`)}
                            </ChipButton>
                        ))}
                    </View>
                )}

                {query.isLoading ? (
                    <View style={{ gap: 12, paddingTop: 12 }}>
                        <Skeleton height={120} round={radius.tile} />
                        <Skeleton height={120} round={radius.tile} />
                    </View>
                ) : query.isError && !data ? (
                    <View style={{ gap: 8, paddingTop: 12 }}>
                        <ProNote tone="warn">{t('pro.mas.glossary.error')}</ProNote>
                        <ProButton label={t('pro.mas.retry')} onPress={() => void query.refetch()} />
                    </View>
                ) : data ? (
                    <>
                        <Enter key={needle ? 'search' : group} accessibilityLiveRegion="polite">
                            {shown.length ? (
                                shown.map((metric, index) => <MetricRow key={metric.id} metric={metric} index={index} fip={data.fip} first={index === 0} />)
                            ) : (
                                <Txt size={13} tone="muted" style={{ paddingVertical: 16 }}>
                                    {t('pro.kit.glossary.empty')}
                                </Txt>
                            )}
                        </Enter>
                        <Txt size={12} tone="muted" style={{ marginTop: 8, lineHeight: 16 }}>
                            {[
                                t('pro.mas.glossary.noteBar'),
                                data.isPreviousSeason
                                    ? t('pro.mas.glossary.notePrevious', {
                                          season: seasonLabel(data.season, league),
                                          current: seasonLabel(data.currentSeason, league),
                                          count: data.currentTeamGames
                                      })
                                    : t('pro.mas.glossary.noteCurrent', { season: seasonLabel(data.season, league) }),
                                t('pro.mas.glossary.noteQualified', { pa: data.minPa, ip: Math.round(data.minOuts / 3) }),
                                data.fip !== null ? t('pro.mas.glossary.noteFip', { season: seasonLabel(data.season, league), fip: data.fip.toFixed(2) }) : null
                            ]
                                .filter(Boolean)
                                .join(' ')}
                        </Txt>
                    </>
                ) : null}
            </GradientCard>
        </View>
    );
};

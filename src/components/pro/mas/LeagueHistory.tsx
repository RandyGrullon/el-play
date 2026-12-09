import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Trophy } from 'lucide-react-native';
import type { LeagueId } from '../../../types';
import type { LeagueHistory as History } from '../../../types/pro-liga';
import { seasonLabel } from '../../../lib/format';
import { useProHistory } from '../../../lib/pro/liga';
import { useColors } from '../../../theme/theme';
import { alpha, fonts, radius, shadow } from '../../../theme/tokens';
import { Sheet, Skeleton, TeamLogo, Txt } from '../../ui';
import { Enter, HBarChart, MOTION_STAGGER, ModuleHeader, ProButton, ProNote, useProColors } from '../kit';
import { titlesByTeam } from './logic';

// Historia de la liga (como la web): campeonatos por equipo desde 2006, los últimos campeones con su serie final y los
// premios de la última temporada. Lo que los datos oficiales no tienen no se inventa: se dice qué temporadas faltan.

const AWARDS = ['mvp', 'pitcher', 'rookie', 'manager', 'finalMvp'] as const;
const LATEST = 5;

type Champion = History['champions'][number];

const ChampionRow: React.FC<{ champion: Champion; league: LeagueId; index: number; first: boolean; animate: boolean }> = ({ champion, league, index, first, animate }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const row = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: alpha(colors.line, 0.1) }}>
            <Txt tabular numberOfLines={1} style={{ width: 64, fontFamily: fonts.condensed, fontSize: 17 }}>
                {seasonLabel(champion.season, league)}
            </Txt>
            <TeamLogo team={champion.team} size={28} />
            <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="extrabold" numberOfLines={1}>
                    {champion.team.name}
                </Txt>
                {champion.opponent && (
                    <Txt size={12} tone="muted" numberOfLines={1}>
                        {champion.wins !== null && champion.losses !== null
                            ? t('pro.mas.history.series', { wins: champion.wins, losses: champion.losses, team: champion.opponent.abbrev })
                            : t('pro.mas.history.against', { team: champion.opponent.abbrev })}
                    </Txt>
                )}
            </View>
        </View>
    );
    return animate ? (
        <Enter index={index} step={MOTION_STAGGER.list}>
            {row}
        </Enter>
    ) : (
        row
    );
};

export const LeagueHistory: React.FC<{ league: LeagueId }> = ({ league }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const pro = useProColors();
    const query = useProHistory(league);
    const [open, setOpen] = useState(false);
    const data = query.data;
    if (data && !data.supported) return null;

    const ranking = data ? titlesByTeam(data) : [];
    const champions = data?.champions ?? [];
    const lastSeason = champions[0]?.season ?? null;
    // Temporadas sin campeón en los datos oficiales: se dicen, no se rellenan
    const first = data?.firstSeason ?? champions[champions.length - 1]?.season ?? null;
    const missing = first !== null && lastSeason !== null ? Array.from({ length: lastSeason - first + 1 }, (_, index) => first + index).filter((season) => !champions.some((item) => item.season === season)) : [];
    const note = [t('pro.mas.history.note', { year: first ?? '' }), missing.length ? t('pro.mas.history.missing', { seasons: missing.map((season) => seasonLabel(season, league)).join(', ') }) : null].filter(Boolean).join(' ');
    const awards = AWARDS.map((key) => ({ key, winner: (data?.awards[key] ?? []).find((item) => item.season === lastSeason) ?? null })).filter((item) => item.winner);

    return (
        <View>
            <ModuleHeader title={t('pro.mas.history.title')} aside={data?.firstSeason ? t('pro.mas.history.since', { year: data.firstSeason }) : undefined} style={{ marginBottom: 12 }} />
            <View style={[{ gap: 16, borderRadius: radius.card, backgroundColor: colors.surface, padding: 16, borderWidth: 1, borderColor: alpha(colors.line, 0.06) }, shadow('card')]}>
                {query.isLoading ? (
                    <Skeleton height={240} round={radius.tile} />
                ) : query.isError && !data ? (
                    <View style={{ gap: 8 }}>
                        <ProNote tone="warn">{t('pro.mas.history.error')}</ProNote>
                        <ProButton label={t('pro.mas.retry')} onPress={() => void query.refetch()} />
                    </View>
                ) : data && champions.length ? (
                    <>
                        <View>
                            <Txt eyebrow style={{ marginBottom: 8 }}>
                                {t('pro.mas.history.titles')}
                            </Txt>
                            <HBarChart
                                label={t('pro.mas.history.titlesAria', { year: data.firstSeason ?? champions[champions.length - 1].season })}
                                labelWidth={70}
                                rows={ranking.map((entry, index) => ({
                                    id: String(entry.team.id),
                                    name: entry.team.name,
                                    label: (
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                            <TeamLogo team={entry.team} size={20} />
                                            <Txt size={13} weight="bold">
                                                {entry.team.abbrev}
                                            </Txt>
                                        </View>
                                    ),
                                    value: entry.titles,
                                    display: String(entry.titles),
                                    color: entry.team.color,
                                    emphasis: index === 0
                                }))}
                            />
                        </View>
                        <View>
                            <Txt eyebrow>{t('pro.mas.history.latest')}</Txt>
                            {champions.slice(0, LATEST).map((champion, index) => (
                                <ChampionRow key={champion.season} champion={champion} league={league} index={index} first={index === 0} animate />
                            ))}
                        </View>
                        {awards.length > 0 && lastSeason && (
                            <View>
                                <Txt eyebrow style={{ marginBottom: 8 }}>
                                    {t('pro.mas.history.awards', { season: seasonLabel(lastSeason, league) })}
                                </Txt>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                    {awards.map(({ key, winner }) => (
                                        <View key={key} style={{ flexBasis: '47%', flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.tile, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.raised }}>
                                            <Trophy size={16} color={pro.warn} />
                                            <View style={{ flex: 1, minWidth: 0 }}>
                                                <Txt size={11} weight="extrabold" tone="muted" numberOfLines={1} style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                                    {t(`pro.mas.history.award.${key}`)}
                                                </Txt>
                                                <Txt size={14} weight="extrabold" numberOfLines={1}>
                                                    {winner!.person.name}
                                                </Txt>
                                            </View>
                                            {winner!.team && <TeamLogo team={winner!.team} size={22} />}
                                        </View>
                                    ))}
                                </View>
                            </View>
                        )}
                        <Pressable
                            onPress={() => setOpen(true)}
                            accessibilityRole="button"
                            style={({ pressed }) => ({ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, backgroundColor: colors.raised, opacity: pressed ? 0.85 : 1 })}
                        >
                            <Txt size={14} weight="bold">
                                {t('pro.mas.history.seeAll', { count: champions.length })}
                            </Txt>
                            <ChevronRight size={16} color={colors.ink} />
                        </Pressable>
                        <Txt size={12} tone="muted" style={{ lineHeight: 16 }}>
                            {note}
                        </Txt>
                    </>
                ) : (
                    <Txt size={13} tone="muted">
                        {t('pro.mas.history.none')}
                    </Txt>
                )}
            </View>
            <Sheet open={open} onClose={() => setOpen(false)} title={t('pro.mas.history.sheet')}>
                <View>
                    {champions.map((champion, index) => (
                        <ChampionRow key={champion.season} champion={champion} league={league} index={index} first={index === 0} animate={false} />
                    ))}
                </View>
                <Txt size={12} tone="muted">
                    {note}
                </Txt>
            </Sheet>
        </View>
    );
};

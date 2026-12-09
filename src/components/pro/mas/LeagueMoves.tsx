import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react-native';
import type { LeagueId } from '../../../types';
import type { Transaction } from '../../../types/pro-liga';
import type { StatsTeam } from '../../../lib/stats';
import { useProTransactions } from '../../../lib/pro/liga';
import { useColors } from '../../../theme/theme';
import { alpha, fonts, radius, shadow } from '../../../theme/tokens';
import { Sheet, Skeleton, TeamLogo, Txt } from '../../ui';
import { ChipButton, CountUp, Enter, MOTION_STAGGER, ModuleHeader, ProButton, ProNote, useProColors } from '../kit';
import { moveKind, movePosition, moveTeam, movesOf, shortDay } from './logic';

// Movimientos de la liga (como la web): línea de tiempo con el logo, el pelotero, su posición, el tipo (asignado,
// activado…) y la fecha; filtrable por el equipo favorito. «Ver los N» abre la lista completa agrupada por fecha.

const SHOWN = 7;

const MoveRow: React.FC<{ move: Transaction; index: number; last: boolean; animate: boolean }> = ({ move, index, last, animate }) => {
    const { t, i18n } = useTranslation();
    const colors = useColors();
    const pro = useProColors();
    const team = moveTeam(move);
    const kind = moveKind(move);
    const position = movePosition(move);
    const label = kind ? t(`pro.mas.moves.kind.${kind}`) : (move.typeDesc ?? '');
    const tone: Record<string, { bg: string; ink: string }> = {
        assigned: { bg: alpha(colors.accent, 0.15), ink: colors.accentInk },
        activated: { bg: alpha(pro.fantasy, 0.16), ink: pro.fantasy },
        status: { bg: alpha(pro.fantasy, 0.16), ink: pro.fantasy },
        signed: { bg: alpha(pro.up, 0.15), ink: pro.up },
        released: { bg: alpha(pro.down, 0.14), ink: pro.down }
    };
    const look = tone[kind ?? ''] ?? { bg: colors.raised, ink: alpha(colors.ink, 0.8) };
    const row = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            {!last && <View style={{ position: 'absolute', left: 15, top: '50%', bottom: 0, width: 2, backgroundColor: alpha(colors.line, 0.15) }} />}
            <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 2, borderColor: alpha(colors.line, 0.1) }}>
                {team && <TeamLogo team={team} size={22} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="extrabold" numberOfLines={1}>
                    {move.person?.name ?? move.description}
                </Txt>
                <Txt size={12} tone="muted" numberOfLines={1} accessibilityLabel={[team?.name, position ? t(`pro.mas.moves.position.${position}`) : null].filter(Boolean).join(', ')}>
                    {team?.name}
                    {position ? ` · ${t(`pro.mas.moves.short.${position}`)}` : ''}
                </Txt>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                {!!label && (
                    <View style={{ borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: look.bg }}>
                        <Txt size={11} weight="extrabold" color={look.ink}>
                            {label}
                        </Txt>
                    </View>
                )}
                <Txt size={12} weight="semibold" tone="muted">
                    {shortDay(move.date, i18n.language)}
                </Txt>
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

export const LeagueMoves: React.FC<{ league: LeagueId; favorite: StatsTeam | null }> = ({ league, favorite }) => {
    const { t, i18n } = useTranslation();
    const colors = useColors();
    const query = useProTransactions(league, 30);
    const [onlyMine, setOnlyMine] = useState(false);
    const [open, setOpen] = useState(false);
    const data = query.data;
    const filter = onlyMine && favorite ? favorite.id : null;
    const moves = useMemo(() => movesOf(data?.transactions ?? [], filter), [data, filter]);
    const range = data ? `${shortDay(data.startDate, i18n.language)}–${shortDay(data.endDate, i18n.language)}` : null;

    if (data && !data.supported) return null;

    // La lista completa, agrupada por fecha
    const byDate = moves.reduce<{ date: string; moves: Transaction[] }[]>((groups, move) => {
        const date = move.date ?? '';
        const group = groups[groups.length - 1];
        if (group && group.date === date) group.moves.push(move);
        else groups.push({ date, moves: [move] });
        return groups;
    }, []);

    return (
        <View>
            <ModuleHeader title={t('pro.mas.moves.title')} aside={range} style={{ marginBottom: 12 }} />
            <View style={[{ borderRadius: radius.card, backgroundColor: colors.surface, padding: 16, borderWidth: 1, borderColor: alpha(colors.line, 0.06) }, shadow('card')]}>
                {query.isLoading ? (
                    <View style={{ gap: 12 }}>
                        <Skeleton height={40} width={160} round={radius.tile} />
                        <Skeleton height={260} round={radius.tile} />
                    </View>
                ) : query.isError && !data ? (
                    <View style={{ gap: 8 }}>
                        <ProNote tone="warn">{t('pro.mas.moves.error')}</ProNote>
                        <ProButton label={t('pro.mas.retry')} onPress={() => void query.refetch()} />
                    </View>
                ) : data ? (
                    <>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                            <Txt style={{ fontFamily: fonts.condensed, fontSize: 40, lineHeight: 42 }} tabular>
                                <CountUp value={moves.length} format={(n) => String(Math.round(n))} />
                            </Txt>
                            <Txt size={13} weight="semibold" tone="muted" style={{ flexShrink: 1 }}>
                                {filter ? t('pro.mas.moves.ofTeam', { count: moves.length, team: favorite?.name }) : t('pro.mas.moves.ofAll', { count: moves.length })}
                            </Txt>
                        </View>
                        {favorite && (
                            <View role="group" accessibilityLabel={t('pro.mas.moves.filter')} style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                                <ChipButton active={!onlyMine} onPress={() => setOnlyMine(false)}>
                                    {t('pro.mas.moves.all')}
                                </ChipButton>
                                <ChipButton active={onlyMine} onPress={() => setOnlyMine(true)} icon={<TeamLogo team={favorite} size={20} />}>
                                    {t('pro.mas.moves.only', { team: favorite.abbrev })}
                                </ChipButton>
                            </View>
                        )}
                        {moves.length ? (
                            <View key={filter ?? 'all'} style={{ marginTop: 8 }}>
                                {moves.slice(0, SHOWN).map((move, index) => (
                                    <MoveRow key={move.id} move={move} index={index} last={index === Math.min(SHOWN, moves.length) - 1} animate />
                                ))}
                            </View>
                        ) : (
                            <Txt size={13} tone="muted" style={{ paddingVertical: 16 }}>
                                {t('pro.mas.moves.none')}
                            </Txt>
                        )}
                        {moves.length > SHOWN && (
                            <Pressable
                                onPress={() => setOpen(true)}
                                accessibilityRole="button"
                                style={({ pressed }) => ({ marginTop: 8, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, backgroundColor: colors.raised, opacity: pressed ? 0.85 : 1 })}
                            >
                                <Txt size={14} weight="bold">
                                    {t('pro.mas.moves.seeAll', { count: moves.length })}
                                </Txt>
                                <ChevronRight size={16} color={colors.ink} />
                            </Pressable>
                        )}
                    </>
                ) : null}
            </View>
            <Sheet open={open} onClose={() => setOpen(false)} title={t('pro.mas.moves.sheet', { count: moves.length })}>
                {byDate.map((group) => (
                    <View key={group.date}>
                        <Txt eyebrow style={{ marginBottom: 4 }}>
                            {shortDay(group.date, i18n.language)}
                        </Txt>
                        {group.moves.map((move, index) => (
                            <MoveRow key={move.id} move={move} index={index} last={index === group.moves.length - 1} animate={false} />
                        ))}
                    </View>
                ))}
                <Txt size={12} tone="muted">
                    {t('pro.mas.moves.source')}
                </Txt>
            </Sheet>
        </View>
    );
};

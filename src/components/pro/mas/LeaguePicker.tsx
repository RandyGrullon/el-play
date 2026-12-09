import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react-native';
import type { LeagueId } from '../../../types';
import { dayKey, todayKey } from '../../../lib/format';
import { useSchedule } from '../../../lib/queries';
import { useProSeasons } from '../../../lib/pro/liga';
import { useLeague } from '../../../state/league';
import { useColors } from '../../../theme/theme';
import { alpha, radius, shadow } from '../../../theme/tokens';
import { Sheet, Txt } from '../../ui';
import { ModuleHeader, teamInk } from '../kit';
import { LEAGUE_SHORT, seasonState } from './logic';

// Liga (como la web): selector compacto con el estado de la temporada de cada una (regular hasta…, empieza en N días,
// terminó…) y, en la elegida, cuántos juegos hay en vivo y hoy. Abre una hoja con las tres ligas.

const Badge: React.FC<{ id: LeagueId; color: string; size?: number }> = ({ id, color, size = 44 }) => (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Txt size={id === 'lidom' ? 10 : 12} weight="extrabold" color={teamInk(color)}>
            {LEAGUE_SHORT[id]}
        </Txt>
    </View>
);

export const LeaguePicker: React.FC = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const colors = useColors();
    const { leagues, activeLeague, setActiveLeague, leagueConfig } = useLeague();
    const seasons = useProSeasons();
    const schedule = useSchedule(activeLeague);
    const [open, setOpen] = useState(false);
    const today = todayKey(leagueConfig.timeZone);
    const games = schedule.data?.games ?? [];
    const live = games.filter((game) => game.state === 'live').length;
    const todayCount = games.filter((game) => dayKey(game.date, leagueConfig.timeZone) === today).length;
    const stateOf = (id: LeagueId) => seasonState(seasons.data?.leagues.find((season) => season.league === id), t, lang);
    const activeState = [stateOf(activeLeague), schedule.data ? t('pro.mas.league.games', { live, today: todayCount }) : null].filter(Boolean).join(' · ');

    return (
        <View>
            <ModuleHeader title={t('pro.mas.league.title')} style={{ marginBottom: 12 }} />
            <Pressable
                onPress={() => setOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={t('pro.mas.league.change', { league: t(`leagues.${activeLeague}.name`), state: activeState })}
                style={({ pressed }) => [
                    { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.card, backgroundColor: colors.surface, padding: 14, borderWidth: 1, borderColor: alpha(colors.line, 0.06), opacity: pressed ? 0.85 : 1 },
                    shadow('card')
                ]}
            >
                <Badge id={activeLeague} color={leagueConfig.color} />
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt numberOfLines={1}>
                        <Txt size={18} weight="black">
                            {t(`leagues.${activeLeague}.name`)}
                        </Txt>{' '}
                        <Txt size={14} weight="semibold" tone="muted">
                            {t(`leagues.${activeLeague}.fullName`)}
                        </Txt>
                    </Txt>
                    {!!activeState && (
                        <Txt size={13} weight="semibold" tone="muted" numberOfLines={1}>
                            {activeState}
                        </Txt>
                    )}
                </View>
                <ChevronDown size={20} color={colors.accentInk} />
            </Pressable>
            <Sheet open={open} onClose={() => setOpen(false)} title={t('leagues.choose')}>
                <View style={{ gap: 8 }}>
                    {leagues.map((league) => {
                        const active = league.id === activeLeague;
                        const state = stateOf(league.id);
                        return (
                            <Pressable
                                key={league.id}
                                onPress={() => {
                                    setActiveLeague(league.id);
                                    setOpen(false);
                                }}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
                                style={({ pressed }) => ({
                                    minHeight: 64,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 12,
                                    borderRadius: radius.tile,
                                    padding: 12,
                                    backgroundColor: active ? alpha(colors.accent, 0.1) : colors.surface,
                                    borderWidth: 1,
                                    borderColor: active ? alpha(colors.accent, 0.4) : 'transparent',
                                    opacity: pressed ? 0.85 : 1
                                })}
                            >
                                <Badge id={league.id} color={league.color} size={40} />
                                <View style={{ flex: 1, minWidth: 0 }}>
                                    <Txt weight="extrabold">{t(`leagues.${league.id}.name`)}</Txt>
                                    <Txt size={13} tone="muted" numberOfLines={1}>
                                        {state ?? t(`leagues.${league.id}.fullName`)}
                                    </Txt>
                                </View>
                                {active && <Check size={20} color={colors.accentInk} />}
                            </Pressable>
                        );
                    })}
                </View>
            </Sheet>
        </View>
    );
};

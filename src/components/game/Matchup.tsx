import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../types';
import { usePlayer } from '../../lib/stats';
import { lastGames, recentHitting, useRecentCount } from '../../lib/recentGames';
import { useColors } from '../../theme/theme';
import { Card, Txt } from '../ui';
import { openPlayer, playerTextLink } from '../stats/common';

/** `description`: lo que dice el lector de pantalla en vez de la etiqueta corta (en la web es el title) */
const Stat: React.FC<{ label: string; value: React.ReactNode; description?: string }> = ({ label, value, description }) => {
    const colors = useColors();
    return (
        // Con tres que no caben, se encogen (y la cifra con ellas) en vez de salirse de la tarjeta
        <View {...(description ? { accessible: true, accessibilityLabel: description } : null)} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, backgroundColor: colors.raised, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 6, alignItems: 'center' }}>
            <Txt size={10} weight="semibold" tone="faint" numberOfLines={1} style={{ textTransform: 'uppercase', letterSpacing: 0.3 }}>
                {label}
            </Txt>
            <Txt size={18} weight="bold" tabular numberOfLines={1} adjustsFontSizeToFit>
                {value ?? '—'}
            </Txt>
        </View>
    );
};

/**
 * Hits-turnos del bateador en sus últimos juegos antes de hoy («2-22»; cuántos, lo que escogiste en su perfil, 8 si no);
 * de su perfil, que ya viene en caché si lo abriste. Igual que la web.
 */
const useRecentLine = (batterId: number | null | undefined, game: GameDetail) => {
    const count = useRecentCount();
    const { data: player } = usePlayer(batterId || null, game.league);
    if (!player || player.id !== batterId) return null;
    const line = recentHitting(lastGames(player.log, count, game.gamePk));
    return line.games ? line : null;
};

// Lanzador contra bateador con su línea del día
export const Matchup: React.FC<{ game: GameDetail }> = ({ game }) => {
    const { t } = useTranslation();
    const colors = useColors();
    const matchup = game.matchup;
    const recent = useRecentLine(matchup?.batter.id, game);
    if (!matchup) return null;
    const { pitcher, batter } = matchup;
    const hand = (code: string | null, kind: 'throws' | 'bats') => (code ? t(`game.${kind}${code}`, { defaultValue: code }) : '');

    return (
        <Card padded={false} style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1, padding: 16, borderRightWidth: 1, borderRightColor: colors.line }} accessibilityLabel={t('game.pitcher')}>
                <Txt eyebrow>{t('game.pitcher')}</Txt>
                {/* El nombre abre su página */}
                <Pressable onPress={() => pitcher.id && openPlayer({ id: pitcher.id, name: pitcher.name, teamId: (game.inning?.isTop ? game.home : game.away).id })} disabled={!pitcher.id} accessibilityRole="link" accessibilityLabel={t('statsPage.viewPlayer', { name: pitcher.name })} hitSlop={6}>
                    <Txt weight="semibold" numberOfLines={1} style={{ marginTop: 4 }}>
                        {pitcher.name}
                    </Txt>
                </Pressable>
                <Txt size={12} tone="muted">
                    {hand(pitcher.hand, 'throws')}
                </Txt>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
                    <Stat label={t('game.pitchCount')} value={pitcher.pitches} />
                    <Stat label={t('stats.ip')} value={pitcher.ip} />
                    <Stat label={t('stats.k')} value={pitcher.k} />
                </View>
                {pitcher.era ? (
                    <Txt size={11} tone="faint" style={{ marginTop: 8 }}>
                        {t('game.seasonEra', { era: pitcher.era })}
                    </Txt>
                ) : null}
            </View>
            <View style={{ flex: 1, padding: 16 }} accessibilityLabel={t('game.batter')}>
                <Txt eyebrow>{t('game.batter')}</Txt>
                <Pressable onPress={() => batter.id && openPlayer({ id: batter.id, name: batter.name, teamId: (game.inning?.isTop ? game.away : game.home).id })} disabled={!batter.id} accessibilityRole="link" accessibilityLabel={t('statsPage.viewPlayer', { name: batter.name })} hitSlop={6}>
                    <Txt weight="semibold" numberOfLines={1} style={{ marginTop: 4 }}>
                        {batter.name}
                    </Txt>
                </Pressable>
                <Txt size={12} tone="muted">
                    {hand(batter.side, 'bats')}
                </Txt>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
                    <Stat label={t('game.today')} value={batter.ab !== null ? `${batter.h ?? 0}-${batter.ab}` : null} />
                    {recent && (
                        <Stat
                            label={t('game.lastGames', { count: recent.games })}
                            value={`${recent.h}-${recent.ab}`}
                            description={`${t('statsPage.recentTotal', { count: recent.games })}: ${t('statsPage.recentAb', { count: recent.ab })} · ${t('statsPage.recentHits', { count: recent.h })}`}
                        />
                    )}
                    <Stat label={t('stats.avg')} value={batter.avg} />
                </View>
                {matchup.onDeck ? (
                    <Txt size={11} tone="faint" numberOfLines={1} style={{ marginTop: 8 }} {...playerTextLink({ ...matchup.onDeck, teamId: (game.inning?.isTop ? game.away : game.home).id })}>
                        {t('game.onDeck', { name: matchup.onDeck.name })}
                    </Txt>
                ) : null}
            </View>
        </Card>
    );
};

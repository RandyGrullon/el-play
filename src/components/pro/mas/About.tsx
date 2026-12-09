import React, { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Database, RefreshCw, ShieldCheck, User as UserIcon } from 'lucide-react-native';
import type { LeagueId } from '../../../types';
import { signOut, useSession } from '../../../lib/account';
import { WEB_URL } from '../../../lib/config';
import { localeFor, seasonLabel } from '../../../lib/format';
import { updatesOn } from '../../../hooks/useAppUpdate';
import { useColors } from '../../../theme/theme';
import { alpha, radius, shadow } from '../../../theme/tokens';
import { Sheet, Txt } from '../../ui';
import { AccountCard } from '../../account/AccountCard';
import { ModuleHeader, useMotion, useProColors } from '../kit';
import { LogoMark } from './LogoMark';

// Acerca de (como la web): versión de la app y cuándo se publicó lo que corre, «Buscar actualización» (expo-updates,
// solo en un build del teléfono conectado a EAS Update), la cuenta en una fila (no abierta arriba), de dónde salen los
// datos y Privacidad.

type UpdatesModule = typeof import('expo-updates');

/** expo-updates solo donde hay actualizaciones sin reinstalar (como hooks/useAppUpdate.ts: sin el módulo nativo rompe) */
const loadUpdates = (): UpdatesModule | null => {
    if (!updatesOn) return null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-updates') as UpdatesModule;
    } catch {
        return null;
    }
};

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
const HOST = WEB_URL.replace(/^https?:\/\//, '');

/** Ícono que gira mientras se busca */
const Spinner: React.FC<{ spinning: boolean; color: string }> = ({ spinning, color }) => {
    const turn = useSharedValue(0);
    useEffect(() => {
        if (!spinning) {
            turn.set(0);
            return;
        }
        turn.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1, false));
        return () => cancelAnimation(turn);
    }, [spinning, turn]);
    const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
    return (
        <Animated.View style={style}>
            <RefreshCw size={18} color={color} />
        </Animated.View>
    );
};

export const About: React.FC<{ league: LeagueId; season: number | null }> = ({ league, season }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const colors = useColors();
    const pro = useProColors();
    const motion = useMotion();
    const router = useRouter();
    const session = useSession();
    const [updates] = useState(loadUpdates);
    const [state, setState] = useState<'idle' | 'checking' | 'current' | 'updating' | 'failed'>('idle');
    const [accountOpen, setAccountOpen] = useState(false);
    const version = Constants.expoConfig?.version ?? '1.0.0';
    // Lo que corre: la actualización bajada (su fecha) o lo que trae el build (sin fecha)
    const published = updates && !updates.isEmbeddedLaunch ? updates.createdAt : null;
    const when = published ? published.toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', year: published.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).replace('.', '') : '—';
    const whenTime = published ? published.toLocaleTimeString(localeFor(lang), { hour: 'numeric', minute: '2-digit' }) : null;
    const busy = state === 'checking' || state === 'updating';

    const check = async () => {
        if (!updates || busy) return;
        setState('checking');
        try {
            const result = await updates.checkForUpdateAsync();
            if (!result.isAvailable) {
                setState('current');
                return;
            }
            setState('updating');
            await updates.fetchUpdateAsync();
            await updates.reloadAsync();
        } catch {
            setState('failed');
        }
    };

    const message =
        state === 'checking'
            ? t('pro.mas.about.checking')
            : state === 'current'
              ? t('pro.mas.about.current', { version })
              : state === 'updating'
                ? t('pro.mas.about.updating')
                : state === 'failed'
                  ? t('pro.mas.about.failed')
                  : updates
                    ? t('pro.mas.about.auto')
                    : t('pro.mas.about.noCheck');
    const today = new Date().toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' });
    const rowStyle = { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: alpha(colors.line, 0.1) } as const;

    return (
        <View>
            <ModuleHeader title={t('pro.mas.about.title')} style={{ marginBottom: 12 }} />
            <View style={[{ gap: 12, borderRadius: radius.card, backgroundColor: colors.surface, padding: 16, borderWidth: 1, borderColor: alpha(colors.line, 0.06) }, shadow('card')]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <LogoMark size={48} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt size={18} weight="black">
                            El Play
                        </Txt>
                        <Txt size={13} tone="muted" numberOfLines={1}>
                            {t('more.tagline')} · {HOST}
                        </Txt>
                    </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1, borderRadius: radius.tile, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.raised }} accessible accessibilityLabel={t('pro.mas.about.versionAria', { version })}>
                        <Txt size={18} weight="bold" numberOfLines={1} style={{ fontFamily: MONO }}>
                            {version}
                        </Txt>
                        <Txt size={11} weight="extrabold" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            {t('pro.mas.about.version')}
                        </Txt>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, borderRadius: radius.tile, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.raised }}>
                        <Txt size={18} weight="extrabold" numberOfLines={1}>
                            {when}
                        </Txt>
                        <Txt size={11} weight="extrabold" tone="muted" numberOfLines={1} style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            {t('pro.mas.about.published')}
                            {whenTime ? <Txt size={11} tone="muted">{` · ${whenTime}`}</Txt> : null}
                        </Txt>
                    </View>
                </View>
                {updates && (
                    <Pressable
                        onPress={() => void check()}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busy, busy }}
                        style={({ pressed }) => ({ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.pill, backgroundColor: colors.accent, opacity: busy ? 0.8 : pressed ? 0.85 : 1 })}
                    >
                        <Spinner spinning={busy && motion.animate} color="#fff" />
                        <Txt size={15} weight="extrabold" tone="white">
                            {state === 'checking' ? t('pro.mas.about.checkingButton') : t('pro.mas.about.check')}
                        </Txt>
                    </Pressable>
                )}
                <Txt size={13} center color={state === 'current' ? pro.up : state === 'failed' ? pro.warn : colors.muted} accessibilityLiveRegion="polite">
                    {message}
                </Txt>

                <View>
                    {session && (
                        <View style={rowStyle}>
                            <Pressable onPress={() => setAccountOpen(true)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
                                <UserIcon size={20} color={colors.muted} />
                                <View style={{ flex: 1, minWidth: 0 }}>
                                    <Txt weight="extrabold">{t('pro.mas.about.account')}</Txt>
                                    <Txt size={13} tone="muted" numberOfLines={1}>
                                        {session.user.email}
                                    </Txt>
                                </View>
                                <ChevronRight size={16} color={colors.muted} />
                            </Pressable>
                            <Pressable
                                onPress={() => void signOut()}
                                accessibilityRole="button"
                                style={({ pressed }) => ({ height: 44, justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: 16, borderWidth: 1, borderColor: alpha(colors.line, 0.2), backgroundColor: pressed ? colors.raised : 'transparent' })}
                            >
                                <Txt size={14} weight="bold">
                                    {t('pro.mas.about.signOut')}
                                </Txt>
                            </Pressable>
                        </View>
                    )}
                    <View style={rowStyle}>
                        <Database size={20} color={colors.muted} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Txt weight="extrabold">{t('pro.mas.about.data')}</Txt>
                            <Txt size={13} tone="muted">
                                {t('pro.mas.about.dataHint', { league: t(`leagues.${league}.name`) })}
                            </Txt>
                        </View>
                    </View>
                    <Pressable onPress={() => router.push('/privacidad')} accessibilityRole="link" style={({ pressed }) => [rowStyle, { opacity: pressed ? 0.7 : 1 }]}>
                        <ShieldCheck size={20} color={colors.muted} />
                        <Txt weight="extrabold" style={{ flex: 1 }}>
                            {t('privacy.title')}
                        </Txt>
                        <ChevronRight size={16} color={colors.muted} />
                    </Pressable>
                </View>
            </View>
            <Txt size={12} tone="muted" style={{ marginTop: 12, paddingHorizontal: 4 }}>
                {t('pro.mas.about.footer', { league: t(`leagues.${league}.name`), season: season ? seasonLabel(season, league) : '', date: today })}
            </Txt>
            <Sheet open={accountOpen} onClose={() => setAccountOpen(false)} title={t('pro.mas.about.account')}>
                <AccountCard />
            </Sheet>
        </View>
    );
};

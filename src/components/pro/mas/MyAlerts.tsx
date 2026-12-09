import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, Send, ShieldAlert, Star } from 'lucide-react';
import type { ScheduleGame } from '../../../types';
import { dayKey, formatDayNumber, formatTime, formatWeekday, todayKey } from '../../../lib/format';
import { alertGamesOf } from '../../../lib/pro/mas';
import { MOTION_MS, MOTION_STAGGER, motionStyle, useMotion } from '../../../lib/motion';
import { openInstallSheet } from '../../../lib/install';
import { showToast } from '../../../lib/toast';
import { usePreferences } from '../../../store/preferences';
import { useAlertToggle } from '../../../hooks/useAlertToggle';
import { showAlert } from '../../../hooks/useGameAlerts';
import { LogoMark } from '../../brand/Logo';
import { TeamLogo } from '../../ui/TeamLogo';
import { Skeleton } from '../../ui/States';
import { ModuleHeader, ProNote } from '../kit';
import { askPermission, recheckPermission, useNotificationPermission, type PermissionState } from './notifications';
import { useExitList } from './useExitList';

// Mis avisos: el permiso del navegador (con «Probar aviso» y «Revisar permiso»), cómo llega el aviso y los juegos con
// y sin campana. Los avisos son locales: salen con El Play abierta en este teléfono, 10 minutos antes y al empezar.
// Al quitar un aviso la fila se colapsa con altura animada; las filas entran escalonadas.

const COLLAPSE_MS = 260;

const TONE: Record<PermissionState, { box: string; dot: string; title: string }> = {
    granted: { box: 'bg-[rgb(var(--pro-up)/0.08)] ring-[rgb(var(--pro-up)/0.35)]', dot: 'bg-[rgb(var(--pro-up))]', title: 'text-[rgb(var(--pro-up))]' },
    denied: { box: 'bg-[rgb(var(--pro-warn)/0.1)] ring-[rgb(var(--pro-warn)/0.4)]', dot: 'bg-[rgb(var(--pro-warn))]', title: 'text-[rgb(var(--pro-warn))]' },
    default: { box: 'bg-raised ring-line/10', dot: 'bg-muted', title: 'text-ink' },
    'needs-install': { box: 'bg-raised ring-line/10', dot: 'bg-muted', title: 'text-ink' },
    unsupported: { box: 'bg-raised ring-line/10', dot: 'bg-muted', title: 'text-ink' }
};

const Switch: React.FC<{ on: boolean; label: string; onToggle: () => void }> = ({ on, label, onToggle }) => {
    const motion = useMotion();
    return (
        <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onToggle} className="flex h-11 w-[60px] shrink-0 items-center justify-center">
            <span className={`relative h-[30px] w-[52px] rounded-full ring-1 ring-inset transition-colors duration-200 ${on ? 'bg-[#16a34a] ring-[#16a34a]' : 'bg-line/20 ring-line/15'}`}>
                <span
                    className="absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white shadow-card"
                    style={{ transform: `translateX(${on ? 22 : 0}px)`, transition: motion.animate ? 'transform 380ms cubic-bezier(.3,1.35,.5,1)' : 'none' }}
                />
            </span>
        </button>
    );
};

/** Fila que se colapsa (altura y opacidad) cuando se va de la lista */
const Collapse: React.FC<{ leaving: boolean; index: number; children: React.ReactNode }> = ({ leaving, index, children }) => {
    const ref = useRef<HTMLLIElement>(null);
    const motion = useMotion();
    useLayoutEffect(() => {
        const node = ref.current;
        if (!leaving || !node || !motion.animate) return;
        node.animate?.([{ height: `${node.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: COLLAPSE_MS, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    }, [leaving, motion.animate]);
    return (
        <li ref={ref} aria-hidden={leaving || undefined} className={`overflow-hidden ${!leaving && motion.animate ? 'pro-anim-enter' : ''}`} style={motionStyle(motion, MOTION_MS.flip, index, MOTION_STAGGER.list)}>
            {children}
        </li>
    );
};

export const MyAlerts: React.FC<{ games: ScheduleGame[] | undefined; loading: boolean }> = ({ games, loading }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const permission = useNotificationPermission();
    const { subscribedGames, favoriteTeamId } = usePreferences();
    const toggleAlert = useAlertToggle();
    const [checked, setChecked] = useState<'idle' | 'checking' | 'done'>('idle');
    const [tested, setTested] = useState(0);
    const { on, off } = alertGamesOf(games ?? [], subscribedGames);
    const onRows = useExitList(on, (game) => String(game.gamePk), COLLAPSE_MS, motion.animate);
    const offRows = useExitList(off, (game) => String(game.gamePk), COLLAPSE_MS, motion.animate);
    const sample = on[0] ?? off[0] ?? null;
    const tone = TONE[permission];

    const test = async () => {
        const state = permission === 'default' ? await askPermission() : permission;
        if (state !== 'granted') {
            if (state === 'needs-install') openInstallSheet();
            else showToast(t(state === 'denied' ? 'alerts.blocked' : 'alerts.unsupported'), undefined, 6000);
            return;
        }
        const names = sample ? { away: sample.away.name, home: sample.home.name } : null;
        const shown = await showAlert(t('notifications.gameStarting'), {
            body: names ? t('notifications.gameStartingBody', names) : t('pro.mas.alerts.testBody'),
            icon: '/icons/icon-192-v2.png',
            tag: 'el-play-prueba'
        });
        setTested((value) => value + 1);
        showToast(shown ? t('pro.mas.alerts.testSent') : t('pro.mas.alerts.testFailed'), undefined, 4000);
    };

    const recheck = () => {
        setChecked('checking');
        recheckPermission();
        window.setTimeout(() => setChecked('done'), motion.animate ? 500 : 0);
    };

    const dayLabel = (game: ScheduleGame) => {
        const key = dayKey(game.date);
        return key === todayKey() ? t('pro.mas.alerts.today') : `${formatWeekday(key, lang)} ${formatDayNumber(key)}`;
    };
    const timeParts = (game: ScheduleGame) => {
        const text = formatTime(game.date, lang);
        const match = /^(\d{1,2}:\d{2})\s*(.*)$/.exec(text);
        return match ? { time: match[1], suffix: match[2] } : { time: text, suffix: '' };
    };

    const row = (game: ScheduleGame, subscribed: boolean) => {
        const mine = favoriteTeamId !== null && (game.away.id === favoriteTeamId || game.home.id === favoriteTeamId);
        const { time, suffix } = timeParts(game);
        const today = dayKey(game.date) === todayKey();
        const label = t(subscribed ? 'pro.mas.alerts.rowOn' : 'pro.mas.alerts.rowOff', { away: game.away.name, home: game.home.name, day: dayLabel(game), time: formatTime(game.date, lang) });
        return (
            <div className="flex items-center gap-3 py-2.5">
                <div className="w-[74px] shrink-0">
                    <p className="whitespace-nowrap font-condensed text-[24px] font-extrabold leading-none tabular-nums">
                        {time}
                        {suffix && <span className="ml-0.5 font-sans text-[10px] font-bold text-muted">{suffix}</span>}
                    </p>
                    <p className={`mt-0.5 text-[11px] font-extrabold uppercase ${today ? 'text-accent-ink' : 'text-muted'}`}>{dayLabel(game)}</p>
                </div>
                <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-extrabold">
                        <TeamLogo team={game.away} size={22} />
                        <span>{game.away.abbrev}</span>
                        <span className="text-xs font-semibold text-muted">{t('pro.mas.alerts.at')}</span>
                        <TeamLogo team={game.home} size={22} />
                        <span>{game.home.abbrev}</span>
                        {mine && <Star className="h-3.5 w-3.5 shrink-0 fill-[rgb(var(--pro-warn))] text-[rgb(var(--pro-warn))]" aria-hidden="true" />}
                    </p>
                    <p className="truncate text-[12px] text-muted">{game.venue}</p>
                </div>
                <Switch on={subscribed} label={label} onToggle={() => void toggleAlert(game.gamePk)} />
            </div>
        );
    };

    return (
        <section aria-labelledby="pro-alerts-title">
            <ModuleHeader id="pro-alerts-title" title={t('pro.mas.alerts.title')} aside={t('pro.mas.alerts.limit')} className="mb-3" />
            <div className="space-y-4 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className={`rounded-2xl p-3.5 ring-1 ring-inset ${tone.box}`}>
                    <p className={`flex items-center gap-2 text-base font-extrabold ${tone.title}`}>
                        <span className={`h-2.5 w-2.5 rounded-full ${tone.dot} ${permission === 'granted' && motion.animate ? 'pro-anim-pulse' : ''}`} aria-hidden="true" />
                        {t(`pro.mas.alerts.state.${permission}.title`)}
                    </p>
                    <p className="mt-1 text-[13px] leading-snug text-ink/85">{t(`pro.mas.alerts.state.${permission}.text`)}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {permission === 'needs-install' ? (
                            <button type="button" onClick={openInstallSheet} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white">
                                {t('alerts.howToInstall')}
                            </button>
                        ) : permission !== 'unsupported' ? (
                            <>
                                {permission !== 'denied' && (
                                    <button type="button" onClick={() => void test()} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-white">
                                        <Send className="h-4 w-4" aria-hidden="true" />
                                        {permission === 'default' ? t('pro.mas.alerts.allow') : t('pro.mas.alerts.test')}
                                    </button>
                                )}
                                <button type="button" onClick={recheck} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold ring-1 ring-inset ring-line/20">
                                    {checked === 'checking' ? t('pro.mas.alerts.checking') : t('pro.mas.alerts.check')}
                                </button>
                            </>
                        ) : null}
                    </div>
                    <p className="mt-2 text-[12px] text-muted" aria-live="polite">
                        {checked === 'done' ? t(`pro.mas.alerts.checked.${permission === 'granted' ? 'granted' : permission === 'denied' ? 'denied' : 'other'}`) : t('pro.mas.alerts.checkHint')}
                    </p>
                    {permission === 'denied' && (
                        <ProNote tone="warn" icon={<ShieldAlert className="h-[18px] w-[18px]" aria-hidden="true" />} className="mt-2">
                            {t('pro.mas.alerts.howToUnblock')}
                        </ProNote>
                    )}
                </div>

                <div>
                    <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.alerts.preview')}</h3>
                    <div key={tested} className={`flex gap-3 rounded-2xl bg-raised p-3 ${tested && motion.animate ? 'pro-anim-flash' : ''}`}>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface">
                            <LogoMark size={28} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.8px] text-muted">
                                <span>El Play</span>
                                <span className="normal-case tracking-normal">{tested ? t('pro.mas.alerts.now') : t('pro.mas.alerts.before')}</span>
                            </p>
                            <p className="font-extrabold">{t('notifications.gameStarting')}</p>
                            <p className="text-[13px] text-ink/85">{sample ? t('notifications.gameStartingBody', { away: sample.away.name, home: sample.home.name }) : t('pro.mas.alerts.testBody')}</p>
                        </div>
                    </div>
                </div>

                {loading && !games ? (
                    <Skeleton className="h-[180px] rounded-2xl" />
                ) : (
                    <>
                        <div>
                            <h3 className="flex items-baseline justify-between gap-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">
                                <span>{t('pro.mas.alerts.on')}</span>
                                <span className="normal-case tracking-normal">{t('pro.mas.alerts.count', { count: on.length })}</span>
                            </h3>
                            {onRows.length ? (
                                <ul className="divide-y divide-line/10">
                                    {onRows.map((entry, index) => (
                                        <Collapse key={entry.key} leaving={entry.leaving} index={index}>
                                            {row(entry.item, !entry.leaving)}
                                        </Collapse>
                                    ))}
                                </ul>
                            ) : (
                                <p className="flex items-center gap-2 py-3 text-[13px] text-muted">
                                    <BellRing className="h-4 w-4" aria-hidden="true" />
                                    {t('pro.mas.alerts.noneOn')}
                                </p>
                            )}
                        </div>
                        {offRows.length > 0 && (
                            <div>
                                <h3 className="flex items-baseline justify-between gap-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">
                                    <span>{t('pro.mas.alerts.off')}</span>
                                    <span className="normal-case tracking-normal">{t('pro.mas.alerts.tapToAdd')}</span>
                                </h3>
                                <ul className="divide-y divide-line/10">
                                    {offRows.map((entry, index) => (
                                        <Collapse key={entry.key} leaving={entry.leaving} index={index + onRows.length}>
                                            {row(entry.item, entry.leaving)}
                                        </Collapse>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {!on.length && !off.length && <p className="text-[13px] text-muted">{t('pro.mas.alerts.noGames')}</p>}
                    </>
                )}
            </div>
        </section>
    );
};

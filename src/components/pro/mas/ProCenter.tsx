import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, BarChart3, Check, Download, Sparkles, Star, Table2, User as UserIcon } from 'lucide-react';
import { useSession } from '../../../lib/account';
import { justActivatedPro, setUiMode, useUiModeSyncState, type UiMode } from '../../../lib/pro';
import { APP_VERSION } from '../../../lib/appUpdate';
import { requestInstall, useInstallMode } from '../../../lib/install';
import { useMotion } from '../../../lib/motion';
import { LogoMark } from '../../brand/Logo';
import { TeamLogo } from '../../ui/TeamLogo';
import { CountUp } from '../kit';
import { ProBadge } from '../ProBadge';
import type { StatsTeam } from '../../../lib/stats';
import { useNotificationPermission } from './notifications';

// Centro PRO: la cabecera de «Más» con el degradado de la marca (que se mueve lento), la cuenta, el interruptor
// Lite ↔ PRO y el estado de la app (instalada, avisos, juegos con aviso). Al activar PRO, un barrido cruza la pantalla.

const PERKS = [
    { key: 'stats', Icon: Table2 },
    { key: 'live', Icon: Activity },
    { key: 'standings', Icon: BarChart3 },
    { key: 'fantasy', Icon: Star }
] as const;

const SPRING = 'cubic-bezier(.3,1.35,.5,1)';

export const ProCenter: React.FC<{ favorite: StatsTeam | null; alertCount: number }> = ({ favorite, alertCount }) => {
    const { t } = useTranslation();
    const session = useSession();
    const motion = useMotion();
    const sync = useUiModeSyncState();
    const install = useInstallMode();
    const permission = useNotificationPermission();
    const [sweep, setSweep] = useState(() => justActivatedPro());
    const [mode, setMode] = useState<UiMode>('pro');

    useEffect(() => {
        if (!sweep) return;
        const timer = window.setTimeout(() => setSweep(false), 1000);
        return () => window.clearTimeout(timer);
    }, [sweep]);

    const choose = (next: UiMode) => {
        if (!session || next === mode) return;
        setMode(next);
        // El interruptor llega a su lado y luego cambia la app (con «Apagadas», al instante)
        window.setTimeout(() => setUiMode(session.user.id, next), motion.animate ? 260 : 0);
    };

    const name = session?.name || t('pro.mas.center.noName');
    const email = session?.user.email ?? '';
    const where = sync === 'account' ? t('pro.mas.center.syncAccount') : sync === 'device' ? t('pro.mas.center.syncDevice') : null;
    const short = APP_VERSION === 'dev' ? 'dev' : APP_VERSION.slice(0, 7);

    return (
        <section aria-labelledby="pro-center-title" className="relative overflow-hidden rounded-b-[28px] text-white shadow-float">
            <div aria-hidden="true" className={`absolute inset-0 bg-[image:var(--pro-gradient)] ${motion.animate ? 'pro-gradient-flow' : ''}`} />
            <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.18),rgb(0_0_0/0.05)_40%,rgb(0_0_0/0.22))]" />
            {sweep && motion.animate && (
                <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
                    <div className="pro-anim-sweep absolute inset-y-0 -left-1/2 w-[200%] bg-[linear-gradient(100deg,transparent_30%,rgb(255_255_255/0.28)_45%,rgb(var(--pro-grad-2)/0.35)_50%,rgb(255_255_255/0.22)_55%,transparent_70%)]" />
                </div>
            )}
            <div className="relative space-y-4 px-4 pb-5 pt-5">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-white/85">{t('pro.mas.center.eyebrow')}</p>
                        <h1 id="pro-center-title" className="flex items-center gap-2.5 text-[32px] font-black leading-[1.05] tracking-[-0.5px]">
                            {t('more.title')}
                            <ProBadge className="ring-1 ring-white/50" />
                        </h1>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                            <LogoMark size={36} />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-white/85">v {short}</span>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/70">
                        {session?.name ? <span className="text-xl font-black">{session.name.trim().charAt(0).toUpperCase()}</span> : <UserIcon className="h-6 w-6" aria-hidden="true" />}
                        {favorite && (
                            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white p-0.5 ring-2 ring-[rgb(var(--pro-grad-2))]">
                                <TeamLogo team={favorite} size={18} />
                            </span>
                        )}
                    </span>
                    <div className="min-w-0">
                        <p className="truncate text-lg font-extrabold">{name}</p>
                        <p className="truncate text-[13px] text-white/85">{[email, where].filter(Boolean).join(' · ')}</p>
                    </div>
                </div>

                <div role="radiogroup" aria-label={t('pro.title')} className="relative grid h-14 grid-cols-2 rounded-full bg-black/25 p-1 ring-1 ring-white/20">
                    <span
                        aria-hidden="true"
                        className="absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full bg-white shadow-float"
                        style={{ left: mode === 'pro' ? 'calc(50% + 0px)' : '4px', transition: motion.animate ? `left 420ms ${SPRING}` : 'none' }}
                    />
                    {(['lite', 'pro'] as const).map((value) => {
                        const active = mode === value;
                        return (
                            <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => choose(value)}
                                onKeyDown={(event) => {
                                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                                        event.preventDefault();
                                        choose(value === 'pro' ? 'lite' : 'pro');
                                    }
                                }}
                                tabIndex={active ? 0 : -1}
                                className={`relative z-[1] flex items-center justify-center gap-1.5 rounded-full text-base font-extrabold transition-colors duration-200 ${active ? 'text-[rgb(var(--pro-grad-2))]' : 'text-white/90'}`}
                            >
                                {value === 'pro' && <Sparkles className="h-4 w-4" aria-hidden="true" />}
                                {value === 'pro' ? 'PRO' : 'Lite'}
                            </button>
                        );
                    })}
                </div>

                <p className="text-sm leading-snug text-white/95">{t('pro.hintPro')}</p>

                <ul className="grid grid-cols-2 gap-2">
                    {PERKS.map(({ key, Icon }) => (
                        <li key={key} className="rounded-2xl bg-white/[0.12] p-3 ring-1 ring-white/15">
                            <Icon className="mb-2 h-[18px] w-[18px]" aria-hidden="true" />
                            <span className="block text-[13px] font-semibold leading-snug">{t(`pro.perks.${key}`)}</span>
                        </li>
                    ))}
                </ul>

                <div className="flex flex-wrap items-center gap-2">
                    {install === 'installed' ? (
                        <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/25 px-3 text-[13px] font-bold">
                            <Check className="h-4 w-4 text-[#7ef0ad]" aria-hidden="true" />
                            {t('pro.mas.center.installed')}
                        </span>
                    ) : install !== 'unsupported' ? (
                        <button type="button" onClick={() => void requestInstall()} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-extrabold text-[rgb(var(--pro-grad-2))]">
                            <Download className="h-4 w-4" aria-hidden="true" />
                            {t('pro.mas.center.install')}
                        </button>
                    ) : null}
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/25 px-3 text-[13px] font-bold">
                        <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ background: permission === 'granted' ? '#5fe39a' : permission === 'denied' ? '#f2b84b' : 'rgb(255 255 255 / 0.6)' }}
                        />
                        {t(`pro.mas.center.permission.${permission}`)}
                    </span>
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/25 px-3 text-[13px] font-bold">
                        <CountUp value={alertCount} format={(n) => String(Math.round(n))} className="font-condensed text-base font-extrabold" />
                        {t('pro.mas.center.withAlert', { count: alertCount })}
                    </span>
                </div>
            </div>
        </section>
    );
};

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Database, RefreshCw, ShieldCheck, User as UserIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LeagueId } from '../../../types';
import { signOut, useSession } from '../../../lib/account';
import { APP_VERSION, applyUpdate, fetchServerVersion, isOutdated } from '../../../lib/appUpdate';
import { localeFor, seasonLabel } from '../../../lib/format';
import { useBuildInfo } from '../../../lib/pro/mas';
import { useMotion } from '../../../lib/motion';
import { LogoMark } from '../../brand/Logo';
import { BottomSheet } from '../../ui/BottomSheet';
import { AccountCard } from '../../account/AccountCard';
import { ModuleHeader } from '../kit';

// Acerca de: versión de esta app y cuándo se publicó, «Buscar actualización», la cuenta (en una fila, no abierta
// arriba), de dónde salen los datos y Privacidad.

const short = (version: string | null | undefined) => (!version ? '—' : version === 'dev' || version === 'unknown' ? version : version.slice(0, 7));

export const About: React.FC<{ league: LeagueId; season: number | null }> = ({ league, season }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const session = useSession();
    const build = useBuildInfo();
    const [state, setState] = useState<'idle' | 'checking' | 'current' | 'updating' | 'failed'>('idle');
    const [accountOpen, setAccountOpen] = useState(false);
    // La fecha publicada es la de esta versión solo si el servidor tiene la misma
    const published = build.data && build.data.version === APP_VERSION && build.data.timestamp ? new Date(build.data.timestamp) : null;
    const when = published ? published.toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', year: published.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).replace('.', '') : '—';
    const whenTime = published ? published.toLocaleTimeString(localeFor(lang), { hour: 'numeric', minute: '2-digit' }) : null;

    const check = async () => {
        if (state === 'checking' || state === 'updating') return;
        setState('checking');
        const server = await fetchServerVersion();
        void build.refetch();
        if (!server) return setState('failed');
        if (isOutdated(server)) {
            setState('updating');
            await applyUpdate();
            return;
        }
        setState('current');
    };

    const message =
        state === 'checking'
            ? t('pro.mas.about.checking')
            : state === 'current'
              ? t('pro.mas.about.current', { version: short(APP_VERSION) })
              : state === 'updating'
                ? t('pro.mas.about.updating')
                : state === 'failed'
                  ? t('pro.mas.about.failed')
                  : t('pro.mas.about.auto');
    const today = new Date().toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' });

    return (
        <section aria-labelledby="pro-about-title">
            <ModuleHeader id="pro-about-title" title={t('pro.mas.about.title')} className="mb-3" />
            <div className="space-y-3 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className="flex items-center gap-3">
                    <LogoMark size={48} />
                    <div className="min-w-0">
                        <p className="text-lg font-black">El Play</p>
                        <p className="text-[13px] text-muted">
                            {t('more.tagline')} · {typeof window !== 'undefined' ? window.location.host : ''}
                        </p>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-raised px-3 py-2.5">
                        <p className="font-mono text-lg font-bold">{short(APP_VERSION)}</p>
                        <p className="text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">{t('pro.mas.about.version')}</p>
                    </div>
                    <div className="rounded-2xl bg-raised px-3 py-2.5">
                        <p className="truncate text-lg font-extrabold">{when}</p>
                        <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">
                            {t('pro.mas.about.published')}
                            {whenTime ? <span className="normal-case tracking-normal"> · {whenTime}</span> : null}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => void check()}
                    disabled={state === 'checking' || state === 'updating'}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-extrabold text-white disabled:opacity-80"
                >
                    <RefreshCw className={`h-[18px] w-[18px] ${(state === 'checking' || state === 'updating') && motion.animate ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {state === 'checking' ? t('pro.mas.about.checkingButton') : t('pro.mas.about.check')}
                </button>
                <p aria-live="polite" className={`text-center text-[13px] ${state === 'current' ? 'text-[rgb(var(--pro-up))]' : state === 'failed' ? 'text-[rgb(var(--pro-warn))]' : 'text-muted'}`}>
                    {message}
                </p>

                <ul className="divide-y divide-line/10 border-t border-line/10">
                    <li className="flex items-center gap-3 py-3">
                        <button type="button" onClick={() => setAccountOpen(true)} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left" aria-haspopup="dialog">
                            <UserIcon className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                                <span className="block font-extrabold">{t('pro.mas.about.account')}</span>
                                <span className="block truncate text-[13px] text-muted">{session?.user.email}</span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => void signOut()} className="h-11 shrink-0 rounded-full px-4 text-sm font-bold ring-1 ring-inset ring-line/20">
                            {t('pro.mas.about.signOut')}
                        </button>
                    </li>
                    <li className="flex items-center gap-3 py-3">
                        <Database className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                        <span className="min-w-0">
                            <span className="block font-extrabold">{t('pro.mas.about.data')}</span>
                            <span className="block text-[13px] text-muted">{t('pro.mas.about.dataHint', { league: t(`leagues.${league}.name`) })}</span>
                        </span>
                    </li>
                    <li>
                        <Link to="/privacidad" className="flex min-h-[52px] items-center gap-3 py-3">
                            <ShieldCheck className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                            <span className="flex-1 font-extrabold">{t('privacy.title')}</span>
                            <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
                        </Link>
                    </li>
                </ul>
            </div>
            <p className="mt-3 px-1 text-[12px] text-muted">
                {t('pro.mas.about.footer', { league: t(`leagues.${league}.name`), season: season ? seasonLabel(season, league) : '', date: today })}
            </p>
            <BottomSheet open={accountOpen} onClose={() => setAccountOpen(false)} title={t('pro.mas.about.account')}>
                <div className="pb-2">
                    <AccountCard />
                </div>
            </BottomSheet>
        </section>
    );
};

import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { seasonLabel } from '../../../lib/format';
import { formatMetric, metricBar, plain, useProGlossary, type GlossaryMetric } from '../../../lib/pro/mas';
import { useMotion } from '../../../lib/motion';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { Skeleton } from '../../ui/States';
import { GradientCard, GrowBar, ModuleHeader, ProButton, ProNote, useInView } from '../kit';

// Glosario PRO: qué mide cada cifra, su fórmula, el líder de la liga y una barra con la marca del promedio.
// La barra más larga siempre es la mejor (en «menos es mejor» la escala va al revés). Con buscador sin tildes.

const MetricRow: React.FC<{ metric: GlossaryMetric; index: number; fip: number | null; first: boolean }> = ({ metric, index, fip, first }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [ref, seen] = useInView<HTMLDivElement>();
    const term = t(`pro.mas.glossary.metrics.${metric.id}.term`);
    const leader = metric.leader;
    const value = formatMetric(metric.value, metric.format, lang);
    const league = formatMetric(metric.league, metric.format, lang);
    const color = leader?.color ?? 'rgb(var(--accent))';
    const bar = metricBar(metric.value, metric.max, metric.lowerIsBetter);
    const mark = metricBar(metric.league, metric.max, metric.lowerIsBetter);
    // Extremos de la escala: «0» y el tope redondo («1.200», «30 %», «6.00»)
    const pct = (n: number) => (lang.startsWith('en') ? `${n}%` : `${n} %`);
    const zero = metric.format === 'pct' ? pct(0) : '0';
    const top = metric.format === 'pct' && metric.max !== null ? pct(Number(metric.max.toFixed(1))) : formatMetric(metric.max, metric.format, lang);
    const formula = t(`pro.mas.glossary.metrics.${metric.id}.formula`, { fip: fip !== null ? fip.toFixed(2) : t('pro.mas.glossary.fipConstant') });

    return (
        <div ref={ref} className={`space-y-2 py-3.5 ${first ? '' : 'border-t border-line/10'}`}>
            <div className="flex items-center gap-2">
                <h4 className="font-condensed text-[26px] font-extrabold leading-none">{term}</h4>
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted">{t(`pro.mas.glossary.metrics.${metric.id}.name`)}</span>
                {metric.lowerIsBetter && <span className="shrink-0 rounded-full bg-raised px-2.5 py-1 text-[11px] font-bold text-ink/80">{t('pro.kit.glossary.lowerBetter')}</span>}
            </div>
            <p className="rounded-xl bg-bg px-3 py-2 font-mono text-[13px] text-ink/90 ring-1 ring-inset ring-line/10">{formula}</p>
            {leader && metric.value !== null ? (
                <>
                    <div className="flex items-center gap-2.5">
                        <PlayerPhoto personId={leader.id} name={leader.name} size={30} background={color} team={leader.teamId ? { id: leader.teamId, logo: leader.logo, color: leader.color } : null} />
                        <p className="min-w-0 flex-1 truncate text-[13px] text-muted">
                            {t('pro.mas.glossary.leader')} <b className="font-extrabold text-ink">{leader.name}</b>
                            {leader.abbrev ? ` · ${leader.abbrev}` : ''}
                        </p>
                        <span className="font-condensed text-[26px] font-extrabold leading-none tabular-nums">{value}</span>
                    </div>
                    <div
                        role="img"
                        aria-label={t('pro.mas.glossary.barAria', {
                            leader: leader.name,
                            value,
                            league,
                            scale: metric.lowerIsBetter ? t('pro.mas.glossary.scaleLower', { top, zero }) : t('pro.mas.glossary.scale', { top, zero })
                        })}
                    >
                        <div className="relative">
                            <GrowBar value={bar} color={color} index={index} seen={seen} className="h-2" />
                            {metric.league !== null && <span aria-hidden="true" className="absolute -top-1 h-4 w-0.5 rounded-full bg-ink" style={{ left: `calc(${(mark * 100).toFixed(1)}% - 1px)` }} />}
                        </div>
                        <div aria-hidden="true" className="relative mt-1 h-4 text-[11px] font-semibold text-muted">
                            <span className="absolute left-0">{metric.lowerIsBetter ? top : zero}</span>
                            {metric.league !== null && (
                                <span className="absolute -translate-x-1/2 whitespace-nowrap font-bold text-ink/80" style={{ left: `${Math.min(80, Math.max(20, mark * 100)).toFixed(1)}%` }}>
                                    {t('pro.mas.glossary.league', { value: league })}
                                </span>
                            )}
                            <span className="absolute right-0">{metric.lowerIsBetter ? zero : top}</span>
                        </div>
                    </div>
                </>
            ) : (
                <p className="text-[13px] text-muted">{t('pro.mas.glossary.noLeader')}</p>
            )}
        </div>
    );
};

export const ProGlossary: React.FC<{ league: LeagueId }> = ({ league }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const query = useProGlossary(league);
    const [group, setGroup] = useState<'hitting' | 'pitching'>('hitting');
    const [search, setSearch] = useState('');
    const searchId = useId();
    const data = query.data;
    const needle = plain(search.trim());
    const matches = (metric: GlossaryMetric) =>
        [t(`pro.mas.glossary.metrics.${metric.id}.term`), t(`pro.mas.glossary.metrics.${metric.id}.name`), metric.id].some((text) => plain(text).includes(needle));
    const shown = data ? (needle ? data.metrics.filter(matches) : data.metrics.filter((metric) => metric.group === group)) : [];

    return (
        <section aria-labelledby="pro-glossary-title">
            <ModuleHeader id="pro-glossary-title" title={t('pro.mas.glossary.section')} className="mb-3" />
            <GradientCard>
                <div className="mb-3 flex items-baseline justify-between gap-3">
                    <h3 className="text-xl font-black tracking-[-0.3px]">{t('pro.mas.glossary.title')}</h3>
                    {data && <span className="shrink-0 text-[13px] text-muted">{t('pro.mas.glossary.count', { count: data.metrics.length })}</span>}
                </div>
                <label htmlFor={searchId} className="sr-only">
                    {t('pro.kit.glossary.search')}
                </label>
                <div className="relative mb-3">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" aria-hidden="true" />
                    <input
                        id={searchId}
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder={t('pro.mas.glossary.placeholder')}
                        className="h-12 w-full rounded-2xl bg-raised pl-11 pr-3 text-[15px] outline-none ring-1 ring-inset ring-line/10 placeholder:text-muted focus:ring-2 focus:ring-accent"
                    />
                </div>
                {!needle && (
                    <div role="group" aria-label={t('pro.mas.glossary.groups')} className="mb-1 flex gap-2">
                        {(['hitting', 'pitching'] as const).map((value) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={group === value}
                                onClick={() => setGroup(value)}
                                className={`h-11 rounded-full px-5 text-sm font-extrabold ring-1 ring-inset transition-colors duration-200 ${group === value ? 'bg-ink text-bg ring-ink' : 'text-ink/80 ring-line/20'}`}
                            >
                                {t(`pro.mas.prefs.${value}`)}
                            </button>
                        ))}
                    </div>
                )}

                {query.isLoading ? (
                    <div className="space-y-3 pt-3">
                        <Skeleton className="h-[120px] rounded-2xl" />
                        <Skeleton className="h-[120px] rounded-2xl" />
                    </div>
                ) : query.isError && !data ? (
                    <div className="space-y-2 pt-3">
                        <ProNote tone="warn">{t('pro.mas.glossary.error')}</ProNote>
                        <ProButton onClick={() => void query.refetch()}>{t('pro.mas.retry')}</ProButton>
                    </div>
                ) : data ? (
                    <>
                        <div key={needle ? 'search' : group} className={motion.animate ? 'pro-anim-fade' : ''} aria-live="polite">
                            {shown.length ? (
                                shown.map((metric, index) => <MetricRow key={metric.id} metric={metric} index={index} fip={data.fip} first={index === 0} />)
                            ) : (
                                <p className="py-4 text-[13px] text-muted">{t('pro.kit.glossary.empty')}</p>
                            )}
                        </div>
                        <p className="mt-2 text-[12px] leading-snug text-muted">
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
                        </p>
                    </>
                ) : null}
            </GradientCard>
        </section>
    );
};

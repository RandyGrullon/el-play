import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight } from 'lucide-react';
import type { ProStandingRow } from '../../../types/pro-liga';
import { PRO_COLUMN_CHOICES, usePreferences, type AnimationMode, type ProColumns, type TableDensity } from '../../../store/preferences';
import { useReducedMotion } from '../../../lib/motion';
import { TeamLogo } from '../../ui/TeamLogo';
import { ModuleHeader, fmtSigned } from '../kit';
import { ChoiceGroup } from './ChoiceGroup';

// Preferencias PRO: densidad de las tablas (con una vista previa de la tabla de verdad), columnas que se ven primero
// y el nivel de animación (Grandes, Todas, Cine, Apagadas), con el enlace a verlas en acción.

const ANIMATION_ORDER: AnimationMode[] = ['smart', 'all', 'cine', 'off'];

export const ProPreferences: React.FC<{ rows: ProStandingRow[] | undefined; onShowAnimations: () => void }> = ({ rows, onShowAnimations }) => {
    const { t } = useTranslation();
    const reduced = useReducedMotion();
    const { tableDensity, setTableDensity, proColumns, toggleProColumn, animationMode, setAnimationMode } = usePreferences();
    const compact = tableDensity === 'compact';
    const preview = [...(rows ?? [])].sort((a, b) => a.rank - b.rank).slice(0, 3);

    const chips = (group: keyof ProColumns) => (
        <div role="group" aria-label={t(`pro.mas.prefs.${group}`)} className="flex flex-wrap gap-2">
            {PRO_COLUMN_CHOICES[group].map((key) => {
                const on = proColumns[group].includes(key);
                return (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${t(`pro.short.${key}`)}, ${t(`pro.mas.prefs.columnName.${key}`)}`}
                        onClick={() => toggleProColumn(group, key)}
                        className={`inline-flex h-11 items-center gap-1 rounded-full px-3.5 font-condensed text-[15px] font-extrabold tracking-[0.3px] ring-1 ring-inset transition-colors duration-200 ${
                            on ? 'bg-accent/[0.16] text-accent-ink ring-accent/70' : 'text-muted ring-line/20'
                        }`}
                    >
                        {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        {t(`pro.short.${key}`)}
                    </button>
                );
            })}
        </div>
    );

    return (
        <section aria-labelledby="pro-prefs-title">
            <ModuleHeader id="pro-prefs-title" title={t('pro.mas.prefs.title')} className="mb-3" />
            <div className="space-y-5 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className="space-y-3">
                    <h3 className="font-extrabold">{t('pro.mas.prefs.density')}</h3>
                    <ChoiceGroup<TableDensity>
                        label={t('pro.mas.prefs.density')}
                        value={tableDensity}
                        onChange={setTableDensity}
                        options={[
                            { value: 'comfortable', label: t('pro.mas.prefs.comfortable') },
                            { value: 'compact', label: t('pro.mas.prefs.compact') }
                        ]}
                    />
                    {preview.length > 0 && (
                        <div className="overflow-hidden rounded-2xl ring-1 ring-inset ring-line/10">
                            <table className="w-full border-collapse text-right tabular-nums">
                                <caption className="sr-only">{t('pro.mas.prefs.previewCaption', { rows: compact ? 32 : 40 })}</caption>
                                <thead>
                                    <tr className="bg-raised text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">
                                        <th scope="col" className="px-3 py-2 text-left">
                                            {t('pro.mas.prefs.team')}
                                        </th>
                                        <th scope="col" className="px-2 py-2">
                                            {t('pro.short.w')}
                                        </th>
                                        <th scope="col" className="px-2 py-2">
                                            {t('pro.short.l')}
                                        </th>
                                        <th scope="col" className="px-2 py-2">
                                            PCT
                                        </th>
                                        <th scope="col" className="bg-accent/10 px-3 py-2 text-accent-ink">
                                            {t('pro.mas.prefs.diff')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {preview.map((row) => {
                                        const diff = row.pro?.runDiff ?? null;
                                        return (
                                            <tr key={row.team.id} className="border-t border-line/10 transition-[height] duration-200" style={{ height: compact ? 32 : 40 }}>
                                                <th scope="row" className={`px-3 text-left font-extrabold ${compact ? 'text-sm' : 'text-base'}`}>
                                                    <span className="flex items-center gap-2">
                                                        <TeamLogo team={row.team} size={compact ? 16 : 20} />
                                                        {row.team.abbrev}
                                                    </span>
                                                </th>
                                                <td className={`px-2 font-bold ${compact ? 'text-sm' : 'text-base'}`}>{row.wins}</td>
                                                <td className={`px-2 font-bold ${compact ? 'text-sm' : 'text-base'}`}>{row.losses}</td>
                                                <td className={`px-2 font-bold ${compact ? 'text-sm' : 'text-base'}`}>{row.pct}</td>
                                                <td
                                                    className={`bg-accent/10 px-3 font-extrabold ${compact ? 'text-sm' : 'text-base'} ${diff === null || diff === 0 ? '' : diff > 0 ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'}`}
                                                >
                                                    {diff === null ? '—' : fmtSigned(diff)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className="space-y-2.5">
                    <div>
                        <h3 className="font-extrabold">{t('pro.mas.prefs.columns')}</h3>
                        <p className="text-[13px] text-muted">{t('pro.mas.prefs.columnsHint')}</p>
                    </div>
                    <h4 className="pt-1 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.prefs.hitting')}</h4>
                    {chips('hitting')}
                    <h4 className="pt-1 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.prefs.pitching')}</h4>
                    {chips('pitching')}
                </div>

                <div className="space-y-2.5">
                    <h3 className="font-extrabold">{t('pro.mas.prefs.animation')}</h3>
                    <ChoiceGroup<AnimationMode>
                        grid
                        label={t('pro.mas.prefs.animation')}
                        value={animationMode}
                        onChange={setAnimationMode}
                        options={ANIMATION_ORDER.map((mode) => ({ value: mode, label: mode === 'cine' ? t('pro.mas.prefs.cine') : t(`more.animationMode.${mode}`), special: mode === 'cine' }))}
                    />
                    <p className="text-[13px] leading-snug text-ink/85">{t(`pro.mas.prefs.animationHint.${animationMode}`)}</p>
                    <p className="text-[12px] text-muted">{reduced ? t('pro.mas.prefs.reducedOn') : t('pro.mas.prefs.reduced')}</p>
                    <button type="button" onClick={onShowAnimations} className="flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-raised text-sm font-bold">
                        {t('pro.mas.prefs.showAnimations')}
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            </div>
        </section>
    );
};

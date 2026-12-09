import React from 'react';
import { useTranslation } from 'react-i18next';
import { percentileTint } from '../../../lib/pro/estadisticas';
import { HEAT_SCALES, heatColor, hexToRgb } from '../kit';

const rgb = (hex: string) => (hexToRgb(hex) ?? [100, 116, 139]).join(' ');

/** Color de una barra por percentil (más fuerte que el de la celda: va sin texto encima) */
export const barTone = (pct: number | null | undefined) => {
    if (pct === null || pct === undefined) return 'rgb(var(--line) / 0.2)';
    const { side, alpha } = percentileTint(pct);
    if (side === 'mid') return `rgb(${rgb(HEAT_SCALES.percentile[1])} / 0.55)`;
    return `rgb(${rgb(HEAT_SCALES.percentile[side === 'good' ? 2 : 0])} / ${Math.min(1, 0.45 + alpha * 0.7).toFixed(2)})`;
};

// Leyenda de los percentiles de la tabla: rojo el peor, gris el medio, azul el mejor
export const PercentileLegend: React.FC = () => {
    const { t } = useTranslation();
    return (
        <div className="flex items-center gap-3 text-[11px] font-semibold text-muted">
            <span className="shrink-0 font-bold text-ink">{t('pro.estadisticas.legend.title')}</span>
            <span className="min-w-0 flex-1">
                <span className="block h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(0, 'percentile')}, ${heatColor(0.5, 'percentile')}, ${heatColor(1, 'percentile')})` }} aria-hidden="true" />
                <span className="mt-1 flex justify-between gap-2">
                    <span>{t('pro.estadisticas.legend.low')}</span>
                    <span>50</span>
                    <span>{t('pro.estadisticas.legend.high')}</span>
                </span>
            </span>
        </div>
    );
};

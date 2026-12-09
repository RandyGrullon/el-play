import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { ProPhaseId } from '../../../types/pro-liga';

// Fase (Serie regular, Round Robin, Final…) en una píldora de 44 px: el <select> ocupa toda la píldora, así que
// tocar cualquier parte la abre (no solo el texto).
export const PhaseSelect: React.FC<{ value: ProPhaseId; phases: ProPhaseId[]; onChange: (phase: ProPhaseId) => void; className?: string }> = ({ value, phases, onChange, className = '' }) => {
    const { t } = useTranslation();
    return (
        <label className={`relative flex h-11 shrink-0 items-center rounded-full bg-surface text-[13px] font-bold shadow-card ring-1 ring-inset ring-line/[0.06] focus-within:ring-2 focus-within:ring-[rgb(var(--pro-grad-2))] ${className}`}>
            <span className="sr-only">{t('pro.estadisticas.phaseLabel')}</span>
            <select value={value} onChange={(event) => onChange(event.target.value as ProPhaseId)} className="h-full w-full cursor-pointer appearance-none rounded-full bg-transparent pl-4 pr-9 font-bold text-ink outline-none">
                {phases.map((item) => (
                    <option key={item} value={item}>
                        {t(`pro.estadisticas.phases.${item}`)}
                    </option>
                ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted" aria-hidden="true" />
        </label>
    );
};

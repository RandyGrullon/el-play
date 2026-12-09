import React from 'react';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../kit';

// Chips de los turnos de hoy de un bateador: «BB», «1B», «6-3», «K». Hits en verde, bases por bolas en acento.

interface PaChipsProps {
    pas: { i: number; code: string | null; tone: 'hit' | 'walk' | 'out' }[];
    className?: string;
}

export const PaChips: React.FC<PaChipsProps> = ({ pas, className = '' }) => {
    const { t } = useTranslation();
    if (!pas.length) return <p className={`text-xs text-muted ${className}`}>{t('pro.vivo.firstPa')}</p>;
    const codes = pas.map((pa) => pa.code ?? t('pro.vivo.outShort'));
    return (
        <ul aria-label={t('pro.vivo.pasAria', { list: codes.join(', ') })} className={`flex flex-wrap gap-1 ${className}`}>
            {pas.map((pa, index) => (
                <li key={pa.i}>
                    <Chip tone={pa.tone === 'hit' ? 'up' : pa.tone === 'walk' ? 'accent' : 'neutral'} className="h-[22px] px-2 text-[11px]">
                        {codes[index]}
                    </Chip>
                </li>
            ))}
        </ul>
    );
};

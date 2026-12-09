// Chips de días PRO: cada día con su número de juegos y un punto rojo por juego en vivo. El indicador del día
// elegido se desliza al nuevo (no cambia de golpe) y, con un equipo filtrado, se atenúan los días en que no juega.
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLongDate } from '../../../lib/format';
import { shiftDay, type DayInfo } from '../../../lib/pro/portada';
import { MOTION_EASE, useMotion } from '../kit';
import { weekdayShort } from './shared';

const CHIP = 80;
const GAP = 8;

interface DayChipsProProps {
    days: DayInfo[];
    selected: string;
    today: string;
    onSelect: (day: string) => void;
}

export const DayChipsPro: React.FC<DayChipsProProps> = ({ days, selected, today, onSelect }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const scroller = useRef<HTMLElement>(null);
    const index = Math.max(0, days.findIndex((info) => info.day === selected));
    const yesterday = shiftDay(today, -1);
    const tomorrow = shiftDay(today, 1);

    // El día elegido queda en el centro de la franja
    useEffect(() => {
        const container = scroller.current;
        if (!container) return;
        const left = 16 + index * (CHIP + GAP) - (container.clientWidth - CHIP) / 2;
        container.scrollTo?.({ left: Math.max(0, left), behavior: motion.animate ? 'smooth' : 'auto' });
    }, [index, days.length, motion.animate]);

    const label = (day: string) =>
        day === today ? t('games.today') : day === yesterday ? t('games.yesterday') : day === tomorrow ? t('games.tomorrow') : weekdayShort(day, i18n.language);

    if (!days.length) return null;
    const width = days.length * CHIP + (days.length - 1) * GAP;

    return (
        <nav ref={scroller} aria-label={t('pro.portada.days.label')} className="-mx-4 overflow-x-auto px-4 scrollbar-none">
            <div className="relative h-[52px]" style={{ width }}>
                <div aria-hidden="true" className="absolute inset-0 flex gap-2">
                    {days.map((info) => (
                        <span key={info.day} className="h-[52px] w-20 shrink-0 rounded-full bg-surface shadow-card" />
                    ))}
                </div>
                <span
                    aria-hidden="true"
                    className="absolute left-0 top-0 h-[52px] w-20 rounded-full bg-ink"
                    style={{ transform: `translateX(${index * (CHIP + GAP)}px)`, transition: motion.animate ? `transform 350ms ${MOTION_EASE}` : 'none' }}
                />
                <div className="absolute inset-0 flex gap-2">
                    {days.map((info) => {
                        const active = info.day === selected;
                        const count = info.total ? t('pro.portada.days.games', { count: info.total }) : t('pro.portada.days.none');
                        return (
                            <button
                                key={info.day}
                                type="button"
                                aria-pressed={active}
                                aria-current={info.day === today ? 'date' : undefined}
                                aria-label={[formatLongDate(info.day, i18n.language), count, info.live ? t('pro.portada.days.live', { count: info.live }) : null].filter(Boolean).join(', ')}
                                onClick={() => onSelect(info.day)}
                                className={`flex h-[52px] w-20 shrink-0 flex-col items-center justify-center gap-px rounded-full ${active ? 'text-bg' : 'text-ink'} ${!info.withTeam && !active ? 'opacity-[0.35]' : ''}`}
                                style={{ transition: motion.animate ? `color 300ms ease, opacity 250ms ease` : 'none' }}
                            >
                                <span className="flex items-center gap-1 text-sm font-extrabold capitalize">
                                    {label(info.day)}
                                    {Array.from({ length: Math.min(3, info.live) }, (_, dot) => (
                                        <span key={dot} aria-hidden="true" className={`h-1.5 w-1.5 rounded-full bg-live ${motion.animate ? 'pro-anim-pulse' : ''}`} />
                                    ))}
                                </span>
                                <span className="text-[11px] font-semibold opacity-75">{count}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </nav>
    );
};

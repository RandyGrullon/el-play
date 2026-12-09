import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMotion } from '../../../lib/motion';
import { agoParts, toTime } from './format';
import { useNow } from './hooks';

export type LiveTone = 'live' | 'ok' | 'warn' | 'muted';

const DOT: Record<LiveTone, string> = {
    live: 'bg-live',
    ok: 'bg-ball',
    warn: 'bg-gold',
    muted: 'bg-faint'
};

interface LiveDotProps {
    tone?: LiveTone;
    /** Diámetro en px (8) */
    size?: number;
    /** Late con una onda (solo si se anima) */
    pulse?: boolean;
    className?: string;
}

// Punto «en vivo» que late. Es decorativo: va siempre junto a un texto que diga lo mismo.
export const LiveDot: React.FC<LiveDotProps> = ({ tone = 'live', size = 8, pulse = true, className = '' }) => {
    const motion = useMotion();
    return (
        <span aria-hidden="true" className={`relative inline-flex shrink-0 ${className}`} style={{ width: size, height: size }}>
            {pulse && motion.animate && <span className={`pro-anim-ping absolute inset-0 rounded-full ${DOT[tone]}`} />}
            <span className={`relative inline-block h-full w-full rounded-full ${DOT[tone]}`} />
        </span>
    );
};

interface UpdatedAgoProps {
    /** Hora de la última lectura: ms (dataUpdatedAt de react-query), ISO o el timecode de MLB (GameDetail.updatedAt) */
    at: string | number | Date | null | undefined;
    /** Pasado este tiempo (s) el punto se vuelve ámbar */
    staleAfter?: number;
    /** «full»: «Actualizado hace 7 s»; «short»: «hace 7 s» */
    variant?: 'full' | 'short';
    className?: string;
}

// «Actualizado hace 7 s» con el punto verde que late; ámbar si la lectura tiene más de un minuto.
export const UpdatedAgo: React.FC<UpdatedAgoProps> = ({ at, staleAfter = 60, variant = 'full', className = '' }) => {
    const { t } = useTranslation();
    const now = useNow(1000);
    const time = toTime(at);
    if (!Number.isFinite(time)) return null;
    const elapsed = Math.max(0, now - time);
    const stale = elapsed > staleAfter * 1000;
    const { count, unit } = agoParts(elapsed);
    const ago = t(`pro.kit.time.${unit}`, { count });
    return (
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold text-muted ${className}`}>
            <LiveDot tone={stale ? 'warn' : 'ok'} size={6} pulse={!stale} />
            {variant === 'short' ? t('pro.kit.updated.short', { time: ago }) : t('pro.kit.updated.full', { time: ago })}
        </span>
    );
};

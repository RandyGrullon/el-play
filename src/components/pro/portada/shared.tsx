// Piezas comunes de la portada PRO: racha, ordinal, fechas cortas, flecha de enlace y el texto con color de equipo.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { localeFor } from '../../../lib/format';
import { teamDisplayName } from '../../../lib/teams';
import { lineParts, parseStreak, type LinePart, type PortadaPerformer } from '../../../lib/pro/portada';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { TeamLogo } from '../../ui/TeamLogo';
import { fmtSigned } from '../kit';

const noon = (key: string) => new Date(`${key}T12:00:00Z`);

/** «18 dic» / «Dec 18» */
export const shortDate = (key: string, lang: string) =>
    noon(key).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');

/** «1 feb 2027» / «Feb 1, 2027» */
export const shortDateYear = (key: string, lang: string) =>
    noon(key)
        .toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
        .replace('.', '')
        .replace(/ de (\d{4})$/, ' $1');

/** Nombre corto de un equipo: en LIDOM la primera palabra («Águilas», «Toros»); selecciones y otras ligas, el nombre */
export const teamShort = (team: { name: string; abbrev: string; flag?: string | null }, league: string, lang: string) =>
    team.flag || league !== 'lidom' ? teamDisplayName(team, lang) : team.name.split(/\s+/)[0] || team.name;

/** «1 de febrero» / «February 1» */
export const dayMonth = (key: string, lang: string) => noon(key).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «lunes 1 de febrero» / «Monday, February 1» */
export const weekdayDayMonth = (key: string, lang: string) =>
    lang.startsWith('en')
        ? noon(key).toLocaleDateString(localeFor(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
        : noon(key).toLocaleDateString(localeFor(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(',', '');

/** «sábado 17» / «Saturday 17» (para los encabezados de sección) */
export const weekdayDay = (key: string, lang: string) => `${noon(key).toLocaleDateString(localeFor(lang), { weekday: 'long', timeZone: 'UTC' })} ${noon(key).getUTCDate()}`;

/** «Dom 18» (chips y próximos juegos) */
export const weekdayShort = (key: string, lang: string) => {
    const text = noon(key).toLocaleDateString(localeFor(lang), { weekday: 'short', timeZone: 'UTC' }).replace('.', '');
    return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${noon(key).getUTCDate()}`;
};

/** 1.º / 1st */
export const ordinal = (n: number, lang: string) => {
    if (!lang.startsWith('en')) return `${n}.º`;
    const tens = n % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
    return `${n}${suffix}`;
};

/** «+11» / «−3» con el menos tipográfico; 0 sin signo */
export const signed = (n: number) => (n === 0 ? '0' : fmtSigned(n));

// Texto chico legible en los dos temas. El gris y los tonos de la app pasan 4.5:1 sobre `surface`, pero no siempre sobre
// `raised` ni sobre su propia chapa al 16 % en claro (4.32:1 el gris). Mezclados con la tinta del tema salen un poco más
// oscuros en claro y un poco más claros en oscuro: medido ≥ 4.5:1 en surface, raised y chapa, en claro y en oscuro.
/** Gris de texto sobre `raised` o sobre el acento suave */
export const MUTED_STRONG = 'color-mix(in srgb, rgb(var(--muted)) 80%, rgb(var(--ink)))';

const TONE_TOKEN = { up: '--pro-up', down: '--pro-down', warn: '--pro-warn', live: '--pro-live', inplay: '--inplay' } as const;

/** Texto en un tono (sube, baja, aviso, en vivo, azul de la app) para chapas y cifras chicas */
export const toneText = (tone: keyof typeof TONE_TOKEN) => `color-mix(in srgb, rgb(var(${TONE_TOKEN[tone]})) 75%, rgb(var(--ink)))`;

/** «G1» / «P2» (W/L en inglés); null si MLB no manda racha */
export const streakText = (code: string | null | undefined, t: (key: string) => string) => {
    const streak = parseStreak(code);
    return streak ? `${streak.win ? t('pro.portada.streak.win') : t('pro.portada.streak.loss')}${streak.count}` : null;
};

/** Racha «G1» / «P2» (W/L en inglés) en una pastilla verde o roja */
export const StreakChip: React.FC<{ code: string | null | undefined; className?: string }> = ({ code, className = '' }) => {
    const { t } = useTranslation();
    const streak = parseStreak(code);
    const text = streakText(code, t);
    if (!streak || !text) return null;
    return (
        <span
            className={`inline-flex shrink-0 items-center rounded-full px-[5px] py-px font-sans text-[10px] font-extrabold leading-[14px] ${
                streak.win ? 'bg-[rgb(var(--pro-up)/0.16)]' : 'bg-[rgb(var(--pro-down)/0.16)]'
            } ${className}`}
            style={{ color: toneText(streak.win ? 'up' : 'down') }}
        >
            <span aria-hidden="true">{text}</span>
            <span className="sr-only">{t(streak.win ? 'pro.portada.streak.winLong' : 'pro.portada.streak.lossLong', { count: streak.count })}</span>
        </span>
    );
};

/** Clase de color para una diferencia de carreras */
export const diffTone = (n: number | null) => (n === null || n === 0 ? 'text-muted' : n > 0 ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]');

/** Enlace corto «Ver juego ›» en el color de acento, de 44 px de alto */
export const MoreLink: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
    <span className={`inline-flex min-h-11 items-center gap-0.5 whitespace-nowrap text-[13px] font-extrabold text-accent-ink ${className}`}>
        {children}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </span>
);

/** Escribe la línea del pelotero en el idioma activo: «3-4 · HR · 2B · 3 CI · BB», «5.0 IP · 3 H · 1 CL · 9 K» */
export const useLineText = () => {
    const { t } = useTranslation();
    return (source: LinePart[] | Pick<PortadaPerformer, 'hitting' | 'pitching'>) => {
        const parts = Array.isArray(source) ? source : lineParts(source);
        return parts.map((part) => t(`pro.portada.line.${part.key}`, { count: part.count, value: part.value ?? String(part.count) })).join(' · ');
    };
};

interface TeamRef {
    id: number;
    abbrev: string;
    logo: string;
    color: string;
}

/** Foto del pelotero en círculo con el logo chico de su equipo abajo a la derecha (tarjetas compactas) */
export const PhotoWithLogo: React.FC<{ id: number | null | undefined; name: string; team: TeamRef | null | undefined; size: number; logo?: number; ring?: string; className?: string }> = ({
    id,
    name,
    team,
    size,
    logo = 14,
    ring = 'rgb(var(--raised))',
    className = ''
}) => (
    <span className={`relative inline-block shrink-0 ${className}`} style={{ width: size, height: size }}>
        {/* Sin foto salen las iniciales: oscuras sobre blanco, legibles en los dos temas y sobre cualquier color de equipo */}
        <span className="block text-[#14151a]">
            <PlayerPhoto personId={id} name={name} size={size} team={team ? { id: team.id, color: null } : null} background="#ffffff" />
        </span>
        {team && (
            <span className="absolute -bottom-[3px] -right-[3px] flex items-center justify-center rounded-full bg-white" style={{ width: logo, height: logo, boxShadow: `0 0 0 2px ${ring}` }} aria-hidden="true">
                <TeamLogo team={team} size={logo - 2} />
            </span>
        )}
    </span>
);

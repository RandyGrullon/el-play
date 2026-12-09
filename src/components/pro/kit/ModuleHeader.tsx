import React, { useId } from 'react';
import { ProBadge } from '../ProBadge';

interface ModuleHeaderProps {
    title: React.ReactNode;
    /** A la derecha de la línea: «por turno · MLB», «Top 10», un enlace corto */
    aside?: React.ReactNode;
    /** id del título (para aria-labelledby de la sección) */
    id?: string;
    as?: 'h2' | 'h3';
    className?: string;
}

// Encabezado de módulo PRO: eyebrow de 11 px en mayúsculas y una línea fina con el degradado de la marca.
export const ModuleHeader: React.FC<ModuleHeaderProps> = ({ title, aside, id, as: Tag = 'h2', className = '' }) => (
    <div className={`flex min-w-0 items-center gap-2.5 ${className}`}>
        <Tag id={id} className="m-0 min-w-0 truncate text-[11px] font-extrabold uppercase leading-4 tracking-[1.4px] text-muted">
            {title}
        </Tag>
        <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-[image:var(--pro-gradient-line)] opacity-70" />
        {aside && <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-muted">{aside}</span>}
    </div>
);

interface ProSectionProps {
    title?: React.ReactNode;
    aside?: React.ReactNode;
    /** Nombre de la sección si no lleva título visible */
    label?: string;
    /** El encabezado va fuera de la tarjeta (como «Cara a cara» en la previa) */
    headerOutside?: boolean;
    /** Borde con el degradado de la marca (lo destacado) */
    gradient?: boolean;
    className?: string;
    /** Clases de la tarjeta (p-4 por defecto) */
    bodyClassName?: string;
    children: React.ReactNode;
}

// Módulo PRO: tarjeta de radio 24 con su encabezado. Es una <section> con nombre para los lectores de pantalla.
export const ProSection: React.FC<ProSectionProps> = ({ title, aside, label, headerOutside = false, gradient = false, className = '', bodyClassName = 'p-4', children }) => {
    const id = useId();
    const header = title ? <ModuleHeader id={id} title={title} aside={aside} className={headerOutside ? 'mb-3' : 'mb-3.5'} /> : null;
    const card = (
        <div className={`rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06] ${bodyClassName}`}>
            {!headerOutside && header}
            {children}
        </div>
    );
    return (
        <section aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label} className={className}>
            {headerOutside && header}
            {gradient ? <div className="rounded-[25px] bg-[image:var(--pro-gradient)] p-px">{card}</div> : card}
        </section>
    );
};

interface ScreenTitleProps {
    title: React.ReactNode;
    /** Arriba, pequeño: «LIDOM · Temporada 2026-27» */
    eyebrow?: React.ReactNode;
    subtitle?: React.ReactNode;
    /** Botones a la derecha (compartir, glosario): de 44 px */
    actions?: React.ReactNode;
    as?: 'h1' | 'h2';
    className?: string;
}

// Título de pantalla PRO: 32 px, 900, con la insignia PRO al lado.
export const ScreenTitle: React.FC<ScreenTitleProps> = ({ title, eyebrow, subtitle, actions, as: Tag = 'h1', className = '' }) => (
    <header className={`flex items-start gap-3 ${className}`}>
        <div className="min-w-0 flex-1">
            {eyebrow && <p className="mb-0.5 text-sm font-semibold text-muted">{eyebrow}</p>}
            <Tag className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[32px] font-black leading-[1.05] tracking-[-0.5px]">
                <span className="min-w-0 break-words">{title}</span>
                <ProBadge />
            </Tag>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
);

// Piezas comunes de las gráficas PRO: ids para <defs>, márgenes y el botón táctil que va encima del SVG.
import React, { useId } from 'react';

/** id válido para url(#…) en SVG (useId trae «:» que hay que quitar) */
export const useSvgId = (prefix: string) => `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

/** Estilo de los rótulos de eje (11 px, semibold, color apagado del tema) */
export const AXIS_TEXT = 'fill-muted text-[11px] font-semibold';

interface ChartHotspotProps {
    /** Centro en px dentro del contenedor de la gráfica (que va con `relative`) */
    x: number;
    y: number;
    /** Lo que dice el lector de pantalla: «Sencillo de Mejía, +12.4 %» */
    label: string;
    onSelect: () => void;
    /** Lo que se ve (un círculo con número, «HR»…); el botón mide 44 px aunque se vea más chico */
    children?: React.ReactNode;
    active?: boolean;
    className?: string;
}

// Botón real encima de una gráfica (role="img" no deja botones adentro): 44 × 44 px centrado en (x, y).
export const ChartHotspot: React.FC<ChartHotspotProps> = ({ x, y, label, onSelect, children, active = false, className = '' }) => (
    <button
        type="button"
        onClick={onSelect}
        aria-label={label}
        aria-pressed={active}
        className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${className}`}
        style={{ left: x, top: y }}
    >
        {children}
    </button>
);

/** Círculo con número o texto corto para las jugadas clave (1, 2, 3, HR) */
export const MarkerBadge: React.FC<{ children: React.ReactNode; active?: boolean; color?: string }> = ({ children, active = false, color }) => (
    <span
        aria-hidden="true"
        className={`flex h-6 min-w-6 items-center justify-center rounded-full border-2 px-1 text-[11px] font-extrabold leading-none shadow-card ${active ? 'border-ink bg-ink text-bg' : 'border-ink bg-surface text-ink'}`}
        style={color ? { backgroundColor: color, borderColor: color, color: '#14151a' } : undefined}
    >
        {children}
    </span>
);

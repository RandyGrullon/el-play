import React from 'react';

type ButtonVariant = 'gradient' | 'solid' | 'soft' | 'ghost';

const VARIANT: Record<ButtonVariant, string> = {
    // Acción principal PRO («Compartir imagen», «Repetir»)
    gradient: 'bg-[image:var(--pro-gradient)] text-white shadow-float',
    // Principal sin degradado (como «Compartir» del Lite)
    solid: 'bg-ink text-bg',
    // Secundaria sobre la página o una tarjeta
    soft: 'bg-raised text-ink hover:bg-line/10',
    // Enlace con área táctil («Ver el final ›»)
    ghost: 'text-accent-ink hover:bg-accent/10'
};

interface ProButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
    variant?: ButtonVariant;
    /** Ícono lucide de 16-18 px */
    icon?: React.ReactNode;
    /** Ocupa todo el ancho (o reparte con flex-1) */
    block?: boolean;
    size?: 'md' | 'lg';
}

// Botón PRO en píldora: 44 px (md) o 48 px (lg) de alto.
export const ProButton: React.FC<ProButtonProps> = ({ variant = 'soft', icon, block = false, size = 'md', className = '', children, ...rest }) => (
    <button
        {...rest}
        type="button"
        className={`inline-flex min-w-0 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full px-5 text-sm font-bold transition-colors disabled:opacity-40 ${size === 'lg' ? 'h-12' : 'h-11'} ${block ? 'w-full' : ''} ${VARIANT[variant]} ${className}`}
    >
        {icon}
        {children}
    </button>
);

import React from 'react';
import { createPortal } from 'react-dom';
import { useOverlayMount } from './useOverlayMount';

// Juego detenido por niebla: tres capas de bruma que pasan despacio por la pantalla, cada una a su velocidad. No se
// toca (pointer-events: none) y deja leer la página. Estilos: .fog en styles.css.
export const FogOverlay: React.FC<{ active: boolean }> = ({ active }) => {
    const { mounted, visible } = useOverlayMount(active, 900);
    if (!mounted) return null;
    return createPortal(
        <div className="fog" style={{ opacity: visible ? 1 : 0 }} aria-hidden="true" data-testid="fog-overlay">
            <div className="fog-layer fog-a" />
            <div className="fog-layer fog-b" />
            <div className="fog-layer fog-c" />
        </div>,
        document.body
    );
};

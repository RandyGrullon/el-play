import { useEffect, useState } from 'react';

/**
 * Montar y desmontar una capa a pantalla completa con fundido: con `active` se monta y un cuadro después se hace
 * visible; al apagarse se desvanece (`fadeMs`) y recién entonces se desmonta
 */
export const useOverlayMount = (active: boolean, fadeMs = 600) => {
    const [mounted, setMounted] = useState(active);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        if (active) {
            setMounted(true);
            const timer = window.setTimeout(() => setVisible(true), 30);
            return () => window.clearTimeout(timer);
        }
        setVisible(false);
        const timer = window.setTimeout(() => setMounted(false), fadeMs + 50);
        return () => window.clearTimeout(timer);
    }, [active, fadeMs]);
    return { mounted, visible };
};

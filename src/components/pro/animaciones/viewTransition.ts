// View Transitions del modo PRO, donde el navegador las tiene (Chrome, Edge, Safari 18): al cambiar de pestaña la
// página se funde en vez de saltar, y un elemento con el mismo `view-transition-name` en las dos páginas viaja de
// una a otra (el logo del equipo de la tarjeta a la cabecera del juego). Sin soporte, o con «Apagadas» / «reducir
// movimiento», se navega como siempre.
import { flushSync } from 'react-dom';

type DocumentWithTransitions = Document & { startViewTransition?: (update: () => void) => unknown };

export const canViewTransition = () => typeof document !== 'undefined' && typeof (document as DocumentWithTransitions).startViewTransition === 'function';

/** Corre `update` (una navegación) dentro de una View Transition si se puede; si no, tal cual */
export const withViewTransition = (update: () => void, enabled = true) => {
    if (!enabled || !canViewTransition()) {
        update();
        return;
    }
    (document as DocumentWithTransitions).startViewTransition!(() => flushSync(update));
};

/** Nombre del logo de un equipo en un juego: el mismo en la tarjeta de la portada y en la cabecera del juego */
export const logoTransitionName = (gamePk: number | string, side: 'away' | 'home') => `pro-logo-${gamePk}-${side}`;

/** ¿El clic es una navegación normal (sin Ctrl/Cmd, sin botón del medio)? Solo esas pasan por la transición */
export const plainClick = (event: { button: number; metaKey: boolean; altKey: boolean; ctrlKey: boolean; shiftKey: boolean; defaultPrevented: boolean }) =>
    !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey;

// Los avisos que corren en cualquier pantalla (como AlertsWatcher y FantasyWatcher de AppShell en la web): el resultado
// final, el juego sin hit y cada jugada con la app abierta y lo que suma tu equipo del Fantasy. Va en el layout raíz, dentro del
// navegador y de los proveedores, junto a useAlertTaps (tocar un aviso abre su juego). useRemotePush le pasa al servidor
// qué seguir para que esos avisos lleguen también con la app cerrada (y entonces los de juego los manda solo el servidor).
import { useFantasyAlerts } from './useFantasyAlerts';
import { useGameAlerts } from './useGameAlerts';
import { useRemotePush } from './useRemotePush';

export const useAlerts = () => {
    useGameAlerts();
    useFantasyAlerts();
    useRemotePush();
};

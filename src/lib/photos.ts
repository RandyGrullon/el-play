// Fotos de peloteros, de la más LIDOM a la más genérica:
// 1) su retrato con el uniforme de su equipo LIDOM (los publica la web en /retratos/lidom-2026/, igual que en la web),
// 2) la del equipo con su uniforme (solo los equipos que la publican; el servidor las sirve en /api/v2/photos),
// 3) la oficial de MLB (recorte sin fondo), 4) la de ligas menores de MLB (MiLB: casi todo LIDOM la tiene),
// y si ninguna existe, las iniciales en el color del equipo.
import { useQuery } from '@tanstack/react-query';
import { API_BASE, WEB_URL } from './config';
import { getItem, onHydrated, setItem } from './storage';

/** Retrato listo de un pelotero: su equipo LIDOM (el del uniforme) y la versión del archivo */
export interface Retrato {
    t: number;
    v: string;
}

export interface PhotoIndex {
    teams: Record<string, Record<string, string>>;
    /** Por id del pelotero (lo arma la web al publicarse: retratos.vite.js en main) */
    retratos?: Record<string, Retrato>;
}

export type PhotoKind = 'retrato' | 'team' | 'mlb' | 'milb';
export interface PhotoSource {
    url: string;
    kind: PhotoKind;
}

const MLB = 'https://img.mlbstatic.com/mlb-photos/image/upload';
// Siempre de la web publicada, también con el servidor local
const RETRATOS = `${WEB_URL}/retratos/lidom-2026/`;
const EMPTY: PhotoIndex = { teams: {} };
// Las Estrellas tienen dos ids (el viejo se deja por compatibilidad)
const SAME_TEAM: Record<number, number> = { 673: 669 };
const sameTeam = (a: number, b: number) => (SAME_TEAM[a] ?? a) === (SAME_TEAM[b] ?? b);

/** Misma clave que el servidor (server/services/teamPhotos.js); acepta "Apellido, Nombre" del box score */
export const nameKey = (name: string) => {
    const ordered = name.includes(',') ? name.split(',').reverse().join(' ') : name;
    return ordered
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '')
        .replace(/[^a-z]/g, '');
};

let indexPromise: Promise<PhotoIndex> | null = null;

async function getJson<T>(url: string): Promise<T | null> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    return response.ok ? ((await response.json()) as T) : null;
}

/** Se pide una vez por sesión; si falla, la app sigue con las fotos de MLB y lo reintenta la próxima vez */
export const loadPhotoIndex = (): Promise<PhotoIndex> =>
    (indexPromise ||= Promise.all([
        getJson<PhotoIndex>(`${API_BASE}/api/v2/photos`),
        // Sin índice de retratos (o si responde otra cosa) se sigue con las demás fotos
        getJson<Record<string, Retrato>>(`${RETRATOS}indice.json`).catch(() => null)
    ])
        .then(([photos, retratos]): PhotoIndex => ({ teams: photos?.teams ?? {}, retratos: retratos ?? {} }))
        .catch(() => {
            indexPromise = null;
            return EMPTY;
        }));

export const usePhotoIndex = () =>
    useQuery({ queryKey: ['photos'], queryFn: loadPhotoIndex, staleTime: 6 * 60 * 60 * 1000, gcTime: Infinity, retry: false }).data;

// Fotos que MLB no tiene (respondió 404): se recuerdan una semana para no pedirlas de nuevo en cada pantalla
const MISS_KEY = 'el-play-photo-miss';
const MISS_MS = 7 * 24 * 60 * 60 * 1000;
let misses: Record<string, number> | null = null;
onHydrated(() => {
    misses = null;
});

const loadMisses = () => {
    if (misses) return misses;
    try {
        const saved = JSON.parse(getItem(MISS_KEY) || '{}') as Record<string, number>;
        const now = Date.now();
        misses = Object.fromEntries(Object.entries(saved).filter(([, at]) => now - at < MISS_MS));
    } catch {
        misses = {};
    }
    return misses;
};

export const rememberMiss = (kind: PhotoKind, personId: number | null | undefined) => {
    if (!personId || (kind !== 'mlb' && kind !== 'milb')) return;
    const all = loadMisses();
    const key = `${kind}:${personId}`;
    if (all[key]) return;
    all[key] = Date.now();
    try {
        const recent = Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 3000);
        setItem(MISS_KEY, JSON.stringify(Object.fromEntries(recent)));
    } catch {
        /* sin almacenamiento: solo se recuerda mientras la app esté abierta */
    }
};

const missing = (kind: PhotoKind, personId: number) => !!loadMisses()[`${kind}:${personId}`];

export const photoSources = (personId: number | null | undefined, name: string, teamId: number | null | undefined, index: PhotoIndex | undefined, size: number): PhotoSource[] => {
    const list: PhotoSource[] = [];
    const retrato = personId ? index?.retratos?.[String(personId)] : undefined;
    // El retrato lleva el uniforme de su equipo LIDOM: con otro equipo (Serie del Caribe, Clásico) va la foto de siempre
    if (retrato && (!teamId || sameTeam(teamId, retrato.t))) list.push({ url: `${RETRATOS}${personId}.webp?v=${retrato.v}`, kind: 'retrato' });
    const team = teamId ? index?.teams[String(teamId)]?.[nameKey(name)] : undefined;
    // El índice trae la ruta relativa (/api/v2/photos/…): en el teléfono hay que pedirla al servidor
    if (team) list.push({ url: /^https?:\/\//.test(team) ? team : `${API_BASE}${team}`, kind: 'team' });
    if (personId) {
        // Sin imagen por defecto (d_…): si MLB no tiene la foto responde 404 y se pasa a la siguiente
        if (!missing('mlb', personId)) list.push({ url: `${MLB}/r_max,c_pad,ar_1:1,w_${size},q_auto:best/v1/people/${personId}/headshot/silo/current`, kind: 'mlb' });
        if (!missing('milb', personId)) list.push({ url: `${MLB}/c_fill,g_face,ar_1:1,w_${size},q_auto:best/v1/people/${personId}/headshot/milb/current`, kind: 'milb' });
    }
    return list;
};

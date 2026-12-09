import React from 'react';
import { Delta, type DeltaProps } from '../kit';

// Tile chico de la ficha (4 por fila a 390 px): cifra en Barlow, variación al lado y etiqueta de dos líneas sin
// cortar palabras. Variante del StatTile del kit, que a este ancho partía «CARRE-RAS».
export const FichaTile: React.FC<{ value: React.ReactNode; label: string; delta?: DeltaProps; sub?: React.ReactNode }> = ({ value, label, delta, sub }) => (
    <div className="flex min-h-[84px] min-w-0 flex-col items-center gap-1 rounded-2xl bg-raised px-1.5 py-2.5 text-center">
        <div className="flex flex-wrap items-center justify-center gap-1">
            <span className="font-condensed text-[26px] font-extrabold leading-none tabular-nums">{value}</span>
            {delta && <Delta {...delta} />}
        </div>
        <span className="text-[10px] font-extrabold uppercase leading-tight tracking-[0.4px] text-muted">{label}</span>
        {sub && <span className="text-[10px] font-bold leading-tight text-[rgb(var(--pro-warn))]">{sub}</span>}
    </div>
);

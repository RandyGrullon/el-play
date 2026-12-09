import React from 'react';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { teamInk } from '../kit';

interface LeaderPhotoProps {
    personId: number;
    name: string;
    size: number;
    /** Color del equipo (o el neutro si no tiene) */
    color: string;
    teamId: number | null;
    logo?: string | null;
    /** N.º 1 sobre el degradado de su equipo: círculo oscurecido (o aclarado) con aro blanco, como el diseño */
    hero?: boolean;
    className?: string;
}

// Foto del pelotero en Líderes. Cuando MLB no tiene foto (pasa mucho en el Clásico) salen las iniciales en la tinta
// legible del equipo (blanca u oscura) sobre un círculo sólido de su color; PlayerPhoto las pinta del color del
// equipo sobre ese mismo color al 20 %, y sobre el degradado del equipo casi no se ven.
export const LeaderPhoto: React.FC<LeaderPhotoProps> = ({ personId, name, size, color, teamId, logo = null, hero = false, className = '' }) => {
    const ink = teamInk(color);
    const background = hero ? (ink === '#ffffff' ? 'rgba(0,0,0,0.24)' : 'rgba(255,255,255,0.45)') : color;
    return (
        <span className={`inline-flex shrink-0 rounded-full ${className}`} style={{ color: ink, boxShadow: hero ? '0 0 0 2px #ffffff' : undefined }}>
            <PlayerPhoto personId={personId} name={name} size={size} background={background} team={{ id: teamId, logo, color: null }} />
        </span>
    );
};

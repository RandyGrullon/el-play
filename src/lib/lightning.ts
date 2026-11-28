// Relámpagos de la tormenta eléctrica (components/game/StormOverlay.tsx): el dibujo de cada rayo se decide en vivo,
// nunca sale igual. Igual que boltPath de StormOverlay.tsx de la web; aquí aparte para probarlo sin React Native.

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Un rayo quebrado de arriba hacia abajo, con alguna rama; en px de la pantalla (trazo de SVG) */
export const boltPath = (width: number, height: number) => {
    let x = width * between(0.12, 0.88);
    let y = 0;
    const end = height * between(0.42, 0.75);
    const main = [`M${x.toFixed(0)} 0`];
    const branches: string[] = [];
    while (y < end) {
        y += between(16, 46);
        x += between(-34, 34);
        main.push(`L${x.toFixed(0)} ${y.toFixed(0)}`);
        if (Math.random() < 0.2) {
            const dir = Math.random() < 0.5 ? -1 : 1;
            let bx = x;
            let by = y;
            const branch = [`M${bx.toFixed(0)} ${by.toFixed(0)}`];
            const steps = 2 + Math.floor(Math.random() * 4);
            for (let index = 0; index < steps; index++) {
                by += between(12, 30);
                bx += dir * between(8, 30);
                branch.push(`L${bx.toFixed(0)} ${by.toFixed(0)}`);
            }
            branches.push(branch.join(' '));
        }
    }
    return [main.join(' '), ...branches].join(' ');
};

// js/levels.js

function buildChallengingAscentLevel({
    targetHeight = 42 // Triple de Nivel 1 (14 * 3 = 42)
} = {}) {
    const obstacles = [];
    const stepCoords = [];

    // ---------------------------------------------------------
    // TRAMO 1: Plataformas separadas hacia adelante (-Z) y arriba (+Y)
    // Suben desde Z = +20 hasta Z = -20, llegando a Y = 24
    // ---------------------------------------------------------
    const forwardSteps = 16;
    const startZ = 20;
    const endZ = -18;
    const midHeight = 24;

    for (let i = 1; i <= forwardSteps; i++) {
        const t = i / forwardSteps;
        const y = Number((t * midHeight).toFixed(2));
        const z = Number((startZ + (endZ - startZ) * t).toFixed(2));
        // Zigzag suave en X para dar perspectiva al salto sin tapar el siguiente peldaño
        const x = Number((Math.sin(i * 0.85) * 4.2).toFixed(2));

        obstacles.push({
            shape: "cylinder",
            kind: i % 4 === 0 ? "catwalk" : "pillar",
            x,
            y,
            z,
            r: 1.65,
            h: 0.7,
            ring: true,
            color: i % 4 === 0 ? 0xf97316 : 0x71717a
        });

        stepCoords.push({ x, y: y + 0.35, z });
    }

    // ---------------------------------------------------------
    // TRAMO 2: "Cuerda floja" en el plano X (a Y = 24m de altura)
    // Cruce estrecho de izquierda (-X) a derecha (+X)
    // ---------------------------------------------------------
    const ropeY = midHeight;
    const ropeZ = -22;

    // Plataforma de entrada a la cuerda floja (lado Oeste)
    obstacles.push({
        kind: "catwalk",
        x: -17,
        y: ropeY,
        z: ropeZ,
        w: 4.5,
        h: 0.7,
        d: 4.5,
        color: 0x64748b
    });

    // Cuerda floja 1 (viga ultra estrecha: 0.75m de ancho en Z, 12m de largo en X)
    obstacles.push({
        kind: "catwalk",
        x: -8.5,
        y: ropeY,
        z: ropeZ,
        w: 11.5,
        h: 0.45,
        d: 0.75,
        color: 0xeab308
    });

    // Micro-plataforma central en la cuerda floja (donde está el interruptor)
    const ropeMidPos = { x: 0, y: ropeY + 0.35, z: ropeZ };
    obstacles.push({
        shape: "cylinder",
        kind: "catwalk",
        x: 0,
        y: ropeY,
        z: ropeZ,
        r: 1.55,
        h: 0.7,
        ring: true,
        color: 0xf97316
    });

    // Cuerda floja 2 (aún más estrecha: 0.65m de ancho y con leve subida +0.8m)
    obstacles.push({
        kind: "catwalk",
        x: 8.8,
        y: ropeY + 0.6,
        z: ropeZ,
        w: 11.5,
        h: 0.45,
        d: 0.65,
        color: 0xef4444
    });

    // Plataforma de salida de la cuerda floja (lado Este)
    obstacles.push({
        kind: "catwalk",
        x: 17.5,
        y: ropeY + 0.8,
        z: ropeZ,
        w: 4.5,
        h: 0.7,
        d: 4.5,
        color: 0x64748b
    });

    // ---------------------------------------------------------
    // TRAMO 3: Caracol abierto de pilares pequeños hasta el techo (Y = 42)
    // ---------------------------------------------------------
    const spiralSteps = 11;
    const spiralStartY = ropeY + 1.2;
    const orbitRadius = 11.5; // Radio amplio para que cada pilar quede bien separado

    for (let j = 1; j <= spiralSteps; j++) {
        const t = j / spiralSteps;
        const y = Number((spiralStartY + (targetHeight - spiralStartY) * t).toFixed(2));
        // Empieza en ángulo ~ -0.7 rad (noreste) y da casi una vuelta completa
        const angle = -0.65 + j * 0.52;
        const x = Number((Math.cos(angle) * orbitRadius).toFixed(2));
        const z = Number((Math.sin(angle) * orbitRadius).toFixed(2));

        obstacles.push({
            shape: "cylinder",
            kind: "pillar",
            x,
            y,
            z,
            r: 1.45, // Pilares más pequeños y desafiantes en la cima
            h: 0.7,
            ring: true,
            color: j % 2 === 0 ? 0xf97316 : 0x94a3b8
        });

        stepCoords.push({ x, y: y + 0.35, z });
    }

    // Plataforma meta en el techo (Y = 42)
    const roofPos = { x: 0, y: targetHeight, z: 0 };
    obstacles.push({
        shape: "cylinder",
        kind: "catwalk",
        x: roofPos.x,
        y: roofPos.y - 0.4,
        z: roofPos.z,
        r: 4.2,
        h: 0.8,
        ring: true,
        color: 0x38bdf8
    });

    return {
        obstacles,
        stepCoords,
        ropeMidPos,
        roofPosition: roofPos
    };
}

const ascentLevel = buildChallengingAscentLevel({ targetHeight: 42 });
const healStep1 = ascentLevel.stepCoords[7] || { x: 0, y: 12.35, z: 0 };
const healStep2 = ascentLevel.stepCoords[20] || { x: 8, y: 31, z: 8 };

export const LEVELS = [
    {
        id: 1,
        name: "Nivel 1: Sótano de Almacenamiento",
        objective: "Sube por las cajas hasta la escotilla de salida en el norte.",
        roomSize: { width: 60, depth: 60, height: 14 },
        colors: {
            background: 0x1c1917,
            fog: 0x26221e,
            wall: 0x44403c,
            floorTint: 0xd6c7b2,
            hemiSky: 0xffedd5,
            hemiGround: 0x44403c,
            sunColor: 0xfdba74
        },
        playerSpawn: { x: 0, y: 1.0, z: 22 },
        enemyConfig: {
            initial: 5,
            max: 12,
            baseSpeed: 3.2,
            spawnInterval: 12
        },
        obstacles: [
            { kind: "crate",   x: -10, y: 0.55, z: 10,  w: 5,  h: 1.1, d: 5, color: 0x8a5a36 },
            { kind: "crate",   x: -10, y: 1.1,  z: 2,   w: 5,  h: 2.2, d: 5, color: 0x96633d },
            { kind: "crate",   x: -3,  y: 1.65, z: -5,  w: 5,  h: 3.3, d: 5, color: 0x8a5a36 },
            { kind: "pillar",  x: 4,   y: 2.2,  z: -13, w: 6,  h: 4.4, d: 6, color: 0x6b7280 },
            { kind: "catwalk", x: 0,   y: 2.2,  z: -24, w: 14, h: 4.4, d: 8, color: 0x64748b },
            { kind: "crate",   x: 14,  y: 0.75, z: 8,   w: 4,  h: 1.5, d: 4, color: 0x8a5a36 },
            { kind: "crate",   x: -16, y: 0.9,  z: -14, w: 4,  h: 1.8, d: 4, color: 0x8a5a36 }
        ],
        ramps: [],
        switches: [],
        pickups: [
            { x: 14, y: 1.5, z: 8 },
            { x: -16, y: 1.8, z: -14 }
        ],
        exit: { x: 0, y: 4.4, z: -25, radius: 2.4 }
    },
    {
        id: 2,
        name: "Nivel 2: Laboratorio de Contención",
        objective: "Activa los 2 interruptores en las pasarelas para abrir la salida.",
        roomSize: { width: 76, depth: 76, height: 16 },
        colors: {
            background: 0x0f172a,
            fog: 0x1e293b,
            wall: 0x334155,
            floorTint: 0xcbd5e1,
            hemiSky: 0xe0f2fe,
            hemiGround: 0x334155,
            sunColor: 0x7dd3fc
        },
        playerSpawn: { x: 0, y: 1.0, z: 30 },
        enemyConfig: {
            initial: 8,
            max: 18,
            baseSpeed: 3.8,
            spawnInterval: 9
        },
        obstacles: [
            { kind: "catwalk", x: -18, y: 1.3, z: 0,   w: 8, h: 2.6, d: 28, color: 0x64748b },
            { kind: "catwalk", x: 18,  y: 1.3, z: 0,   w: 8, h: 2.6, d: 28, color: 0x64748b },
            { kind: "crate",   x: -6,  y: 1.3, z: -4,  w: 5, h: 2.6, d: 5,  color: 0x38bdf8 },
            { kind: "crate",   x: 6,   y: 1.3, z: 4,   w: 5, h: 2.6, d: 5,  color: 0x38bdf8 },
            { kind: "rack",    x: 0,   y: 1.0, z: 16,  w: 6, h: 2.0, d: 3,  color: 0x334155 },
            { kind: "rack",    x: 0,   y: 1.0, z: -18, w: 8, h: 2.0, d: 3,  color: 0x334155 }
        ],
        ramps: [
            { kind: "catwalk", x: -18, y: 1.3, z: 19, w: 6, h: 0.4, d: 11, rotX: 0.24, color: 0x94a3b8 }
        ],
        switches: [
            { x: -18, y: 2.6, z: -11 },
            { x: 18,  y: 2.6, z: 11 }
        ],
        pickups: [
            { x: -18, y: 2.6, z: 0 },
            { x: 18,  y: 2.6, z: -10 },
            { x: 0,   y: 0,   z: 0 }
        ],
        exit: { x: 0, y: 0, z: -32, radius: 2.6 }
    },
    {
        id: 3,
        name: "Nivel 3: Ascenso Aéreo y Cuerda Floja",
        objective: "Salta las plataformas hacia el norte, cruza la cuerda floja en X y sube al techo (42m).",
        roomSize: { width: 64, depth: 64, height: 50 },
        colors: {
            background: 0x18181b,
            fog: 0x27272a,
            wall: 0x3f3f46,
            floorTint: 0xa1a1aa,
            hemiSky: 0xfed7aa,
            hemiGround: 0x27272a,
            sunColor: 0xf97316
        },
        playerSpawn: { x: 0, y: 1.0, z: 26 },
        enemyConfig: {
            initial: 8,
            max: 20,
            baseSpeed: 4.1,
            spawnInterval: 8
        },
        obstacles: ascentLevel.obstacles,
        ramps: [],
        switches: [
            // Interruptor justo a la mitad de la cuerda floja
            { x: ascentLevel.ropeMidPos.x, y: ascentLevel.ropeMidPos.y, z: ascentLevel.ropeMidPos.z }
        ],
        pickups: [
            { x: healStep1.x, y: healStep1.y, z: healStep1.z },
            { x: healStep2.x, y: healStep2.y, z: healStep2.z },
            { x: -17, y: 24.35, z: -22 }
        ],
        exit: { ...ascentLevel.roofPosition, radius: 2.5 }
    }
];
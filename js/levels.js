// js/levels.js

function buildChallengingAscentLevel({
    targetHeight = 42
} = {}) {
    const obstacles = [];
    const stepCoords = [];

    const forwardSteps = 16;
    const startZ = 20;
    const endZ = -18;
    const midHeight = 24;

    for (let i = 1; i <= forwardSteps; i++) {
        const t = i / forwardSteps;
        const y = Number((t * midHeight).toFixed(2));
        const z = Number((startZ + (endZ - startZ) * t).toFixed(2));
        const x = Number((Math.sin(i * 0.85) * 4.2).toFixed(2));

        obstacles.push({
            shape: "cylinder",
            kind: i % 4 === 0 ? "catwalk" : "pillar",
            x,
            y,
            z,
            r: 1.75,
            h: 0.7,
            ring: true,
            color: i % 4 === 0 ? 0xf97316 : 0x71717a
        });

        stepCoords.push({ x, y: y + 0.35, z });
    }

    const ropeY = midHeight;
    const ropeZ = -22;

    obstacles.push({
        shape: "cylinder",
        kind: "catwalk",
        x: -6.8,
        y: ropeY,
        z: -19.8,
        r: 1.75,
        h: 0.7,
        ring: true,
        color: 0xf97316
    });

    obstacles.push({
        shape: "cylinder",
        kind: "catwalk",
        x: -12.2,
        y: ropeY,
        z: -21.0,
        r: 1.75,
        h: 0.7,
        ring: true,
        color: 0x71717a
    });

    obstacles.push({
        kind: "catwalk",
        x: -19.5,
        y: ropeY,
        z: ropeZ,
        w: 4.2,
        h: 0.7,
        d: 4.2,
        color: 0x64748b
    });

    obstacles.push({
        kind: "catwalk",
        tightrope: true,
        x: -13.5,
        y: ropeY + 0.1,
        z: -24.8,
        w: 13.5,
        h: 0.4,
        d: 0.34,
        rotY: 0.52,
        color: 0xeab308
    });

    obstacles.push({
        shape: "cylinder",
        kind: "pillar",
        x: -7.5,
        y: ropeY + 0.15,
        z: -27.8,
        r: 0.85,
        h: 0.55,
        ring: true,
        color: 0xf97316
    });

    obstacles.push({
        kind: "catwalk",
        tightrope: true,
        x: -1.2,
        y: ropeY + 0.25,
        z: -24.6,
        w: 14.5,
        h: 0.4,
        d: 0.34,
        rotY: -0.46,
        color: 0xeab308
    });

    const ropeMidPos = { x: 5.0, y: ropeY + 0.65, z: -21.5 };
    obstacles.push({
        shape: "cylinder",
        kind: "catwalk",
        x: 5.0,
        y: ropeY + 0.3,
        z: -21.5,
        r: 1.25,
        h: 0.65,
        ring: true,
        color: 0xf97316
    });

    obstacles.push({
        kind: "catwalk",
        tightrope: true,
        x: 14.5,
        y: ropeY + 0.55,
        z: -21.5,
        w: 18.5,
        h: 0.4,
        d: 0.32,
        color: 0xef4444
    });

    const exitEastX = 25.0;
    const exitEastY = ropeY + 0.8;
    const exitEastZ = -21.5;

    obstacles.push({
        kind: "catwalk",
        x: exitEastX,
        y: exitEastY,
        z: exitEastZ,
        w: 4.4,
        h: 0.7,
        d: 4.4,
        color: 0x64748b
    });

    const spiralSteps = 13;
    const spiralStartY = exitEastY + 1.15;
    const startAngle = Math.atan2(exitEastZ, exitEastX) - 0.16;
    const startRadius = 27.5;
    const endRadius = 6.2;

    for (let j = 1; j <= spiralSteps; j++) {
        const t = (j - 1) / (spiralSteps - 1);
        const y = Number((spiralStartY + (targetHeight - 0.5 - spiralStartY) * t).toFixed(2));
        const angle = startAngle - (j - 1) * 0.30;
        const radius = startRadius + (endRadius - startRadius) * t;
        const x = Number((Math.cos(angle) * radius).toFixed(2));
        const z = Number((Math.sin(angle) * radius).toFixed(2));

        obstacles.push({
            shape: "cylinder",
            kind: "pillar",
            x,
            y,
            z,
            r: 1.75,
            h: 0.7,
            ring: true,
            color: j % 2 === 0 ? 0xf97316 : 0x94a3b8
        });

        stepCoords.push({ x, y: y + 0.35, z });
    }

    const roofPos = { x: 0, y: targetHeight, z: 0 };
    obstacles.push({
        shape: "cylinder",
        kind: "catwalk",
        x: roofPos.x,
        y: roofPos.y - 0.4,
        z: roofPos.z,
        r: 4.4,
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
        name: "Nivel 1: Laberinto Vertical y Cuerda Floja",
        objective: "Cruza por los arcos abiertos de los muros, sube a las torres, equilibra en la cuerda floja larga y escapa.",
        roomSize: { width: 64, depth: 64, height: 28 },
        colors: {
            background: 0x1c1917,
            fog: 0x26221e,
            wall: 0x44403c,
            floorTint: 0xd6c7b2,
            hemiSky: 0xffedd5,
            hemiGround: 0x44403c,
            sunColor: 0xfdba74
        },
        playerSpawn: { x: -24, y: 1.0, z: 22.5 },
        enemyConfig: {
            initial: 5,
            max: 11,
            baseSpeed: 3.1,
            spawnInterval: 13
        },
        // Zona segura alrededor de la plataforma "?" donde los enemigos no pueden acercarse
        safeZones: [
            { x: -25.5, z: 28.5, radius: 7.5 }
        ],
        // Bloque "?" flotante que se abre y cierra al golpearlo
        infoBlock: {
            x: -26.5,
            y: 2.35,
            z: 29.2
        },
        obstacles: [
            // Escalón secundario seguro para leer el bloque "?" sin ser atacado
            { kind: "catwalk", x: -26.5, y: 0.45, z: 28.5, w: 5.5, h: 0.9, d: 5.2, color: 0x334155 },

            { kind: "pillar", x: -17, y: 5.0, z: 18,  w: 2.2, h: 10.0, d: 18, color: 0x57534e },
            { kind: "pillar", x: -7,  y: 5.0, z: 23,  w: 20,  h: 10.0, d: 2.2, color: 0x57534e },
            { kind: "pillar", x: -8,  y: 5.0, z: 8.5, w: 2.2, h: 10.0, d: 13, color: 0x57534e },

            { kind: "pillar", x: -25.5, y: 8.6, z: -2, w: 13,  h: 2.8,  d: 2.2, color: 0x57534e },
            { kind: "pillar", x: -15.2, y: 5.0, z: -2, w: 8.5, h: 10.0, d: 2.2, color: 0x57534e },

            { kind: "pillar", x: 8,   y: 5.0, z: 14,  w: 2.2, h: 10.0, d: 18, color: 0x57534e },
            { kind: "pillar", x: 14,  y: 5.0, z: 6,   w: 11,  h: 10.0, d: 2.2, color: 0x57534e },
            { kind: "pillar", x: 24,  y: 8.6, z: 6,   w: 9.0, h: 2.8,  d: 2.2, color: 0x57534e },
            { kind: "pillar", x: 14,  y: 5.0, z: -4,  w: 2.2, h: 10.0, d: 10, color: 0x57534e },

            { kind: "pillar", x: -9,  y: 5.0, z: -16.5, w: 22, h: 10.0, d: 2.2, color: 0x57534e },
            { kind: "pillar", x: 7.5, y: 8.6, z: -16.5, w: 11, h: 2.8,  d: 2.2, color: 0x57534e },

            // Escalones Oeste -> Torre Llave 1
            { kind: "crate",  x: -24, y: 0.55, z: 15.5, w: 3.6, h: 1.1, d: 3.6, color: 0x8a5a36 },
            { kind: "crate",  x: -24, y: 1.1,  z: 11.2, w: 3.6, h: 2.2, d: 3.6, color: 0x96633d },
            { shape: "cylinder", kind: "pillar", x: -24, y: 1.65, z: 6.5,  r: 1.75, h: 3.3, ring: true, color: 0x71717a },
            { shape: "cylinder", kind: "pillar", x: -24, y: 2.2,  z: 1.8,  r: 1.75, h: 4.4, ring: true, color: 0xf97316 },
            { shape: "cylinder", kind: "pillar", x: -24, y: 2.75, z: -6.2, r: 1.75, h: 5.5, ring: true, color: 0x71717a },
            { kind: "catwalk", x: -25.5, y: 2.75, z: -12.5, w: 5.6, h: 5.5, d: 6.4, color: 0x64748b },

            // Cuerda floja extendida en zigzag
            { kind: "catwalk", tightrope: true, x: -16.0, y: 5.35, z: -10.4, w: 15.6, h: 0.32, d: 0.32, rotY: -0.28, color: 0xeab308 },
            { shape: "cylinder", kind: "pillar", x: -8.2,  y: 2.75, z: -8.2,  r: 0.85, h: 5.5, ring: true, color: 0xf97316 },

            { kind: "catwalk", tightrope: true, x: 0,     y: 5.35, z: -10.7, w: 17.5, h: 0.32, d: 0.32, rotY: 0.31, color: 0xef4444 },
            { shape: "cylinder", kind: "pillar", x: 8.2,   y: 2.75, z: -13.2, r: 0.85, h: 5.5, ring: true, color: 0xf97316 },

            { kind: "catwalk", tightrope: true, x: 16.0,  y: 5.35, z: -12.8, w: 15.6, h: 0.32, d: 0.32, rotY: -0.09, color: 0xeab308 },

            // Escalones Este -> Torre Llave 2
            { kind: "crate",  x: 16,   y: 0.55, z: 16,   w: 3.6, h: 1.1, d: 3.6, color: 0x8a5a36 },
            { kind: "crate",  x: 22.5, y: 1.1,  z: 16,   w: 3.6, h: 2.2, d: 3.6, color: 0x96633d },
            { shape: "cylinder", kind: "pillar", x: 24, y: 1.65, z: 10.5, r: 1.75, h: 3.3, ring: true, color: 0x71717a },
            { shape: "cylinder", kind: "pillar", x: 24, y: 2.2,  z: 3.0,  r: 1.75, h: 4.4, ring: true, color: 0xf97316 },
            { shape: "cylinder", kind: "pillar", x: 24, y: 2.75, z: -2.2, r: 1.75, h: 5.5, ring: true, color: 0x71717a },
            { shape: "cylinder", kind: "pillar", x: 24, y: 2.75, z: -7.2, r: 1.75, h: 5.5, ring: true, color: 0xf97316 },
            { kind: "catwalk", x: 25.5, y: 2.75, z: -12.5, w: 5.6, h: 5.5, d: 6.4, color: 0x64748b },

            // Escalones Norte -> Portal de salida elevado
            { kind: "crate",  x: 2,   y: 0.55, z: -3,    w: 3.6, h: 1.1, d: 3.6, color: 0x8a5a36 },
            { kind: "crate",  x: 2,   y: 1.1,  z: -8.2,  w: 3.6, h: 2.2, d: 3.6, color: 0x96633d },
            { shape: "cylinder", kind: "pillar", x: 7.5,  y: 1.65, z: -13.5, r: 1.75, h: 3.3, ring: true, color: 0x71717a },
            { shape: "cylinder", kind: "pillar", x: 7.5,  y: 2.2,  z: -19.5, r: 1.75, h: 4.4, ring: true, color: 0xf97316 },
            { shape: "cylinder", kind: "pillar", x: 2.0,  y: 2.75, z: -24.5, r: 1.75, h: 5.5, ring: true, color: 0x71717a },
            { shape: "cylinder", kind: "pillar", x: -3.8, y: 3.3,  z: -24.5, r: 1.75, h: 6.6, ring: true, color: 0xf97316 },
            { kind: "catwalk", x: -12, y: 3.85, z: -24.5, w: 8.5, h: 7.7, d: 8.5, color: 0x475569 }
        ],
        ramps: [],
        switches: [
            { x: -25.5, y: 5.5, z: -12.5 },
            { x: 25.5,  y: 5.5, z: -12.5 }
        ],
        torches: [
            { x: -24.0, y: 0.9, z: 27.5, intensity: 2.8, distance: 16 },
            { x: -18.2, y: 2.6, z: 21,   rotY: -Math.PI / 2, wallMount: true, intensity: 2.5, distance: 16 },
            { x: -13,   y: 2.6, z: 21.8, rotY: Math.PI,      wallMount: true, intensity: 2.5, distance: 16 },
            { x: -9.2,  y: 2.6, z: 11,   rotY: -Math.PI / 2, wallMount: true, intensity: 2.5, distance: 16 },
            { x: -20.2, y: 4.6, z: -0.8, rotY: 0,            wallMount: true, intensity: 2.7, distance: 17 },
            { x: 20.2,  y: 4.6, z: 7.2,  rotY: 0,            wallMount: true, intensity: 2.7, distance: 17 },
            { x: 3.2,   y: 4.6, z: -15.3, rotY: 0,           wallMount: true, intensity: 2.7, distance: 17 },
            { x: -8.2,  y: 5.5,  z: -7.1,  intensity: 2.4, distance: 16 },
            { x: 8.2,   y: 5.5,  z: -14.3, intensity: 2.4, distance: 16 },
            { x: 6.8,   y: 2.6,  z: 14,   rotY: -Math.PI / 2, wallMount: true, intensity: 2.5, distance: 16 },
            { x: 14,    y: 10.0, z: -4,   intensity: 2.8, distance: 18 },
            { x: -3.8,  y: 6.6,  z: -23.0, intensity: 2.5, distance: 16 }
        ],
        pickups: [
            { x: -25.5, y: 5.5, z: -14.8 },
            { x: 25.5,  y: 5.5, z: -14.8 },
            { x: -3,    y: 0,   z: 18 }
        ],
        exit: { x: -12, y: 7.7, z: -24.5, radius: 2.4 }
    },
    {
        id: 2,
        name: "Nivel 2: Arena de Torres y Puentes Largos",
        objective: "Sube por los escalones hacia ambas torres, cruza la cuerda floja larga y entra al portal del Norte.",
        roomSize: { width: 76, depth: 76, height: 26 },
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
            initial: 7,
            max: 16,
            baseSpeed: 3.7,
            spawnInterval: 10
        },
        obstacles: [
            // =========================================================================
            // ESCALERA OESTE -> TORRE LLAVE 1 (6 peldaños suaves de 0.70m cada uno, muy anchos)
            // =========================================================================
            { kind: "crate",  x: -20, y: 0.35, z: 25.0, w: 5.4, h: 0.70, d: 4.4, color: 0x38bdf8 },
            { kind: "crate",  x: -20, y: 0.70, z: 20.6, w: 5.4, h: 1.40, d: 4.4, color: 0x0284c7 },
            { kind: "crate",  x: -20, y: 1.05, z: 16.2, w: 5.4, h: 2.10, d: 4.4, color: 0x38bdf8 },
            { kind: "crate",  x: -20, y: 1.40, z: 11.8, w: 5.4, h: 2.80, d: 4.4, color: 0x0284c7 },
            { kind: "crate",  x: -20, y: 1.75, z: 7.4,  w: 5.4, h: 3.50, d: 4.4, color: 0x38bdf8 },
            // Torre Oeste (Y = 4.20m)
            { kind: "catwalk", x: -21.5, y: 2.10, z: -3.5, w: 8.6, h: 4.20, d: 17.5, color: 0x64748b },

            // =========================================================================
            // ESCALERA ESTE -> TORRE LLAVE 2 (6 peldaños suaves de 0.70m cada uno, muy anchos)
            // =========================================================================
            { kind: "crate",  x: 20,  y: 0.35, z: 25.0, w: 5.4, h: 0.70, d: 4.4, color: 0x38bdf8 },
            { kind: "crate",  x: 20,  y: 0.70, z: 20.6, w: 5.4, h: 1.40, d: 4.4, color: 0x0284c7 },
            { kind: "crate",  x: 20,  y: 1.05, z: 16.2, w: 5.4, h: 2.10, d: 4.4, color: 0x38bdf8 },
            { kind: "crate",  x: 20,  y: 1.40, z: 11.8, w: 5.4, h: 2.80, d: 4.4, color: 0x0284c7 },
            { kind: "crate",  x: 20,  y: 1.75, z: 7.4,  w: 5.4, h: 3.50, d: 4.4, color: 0x38bdf8 },
            // Torre Este (Y = 4.20m)
            { kind: "catwalk", x: 21.5,  y: 2.10, z: -3.5, w: 8.6, h: 4.20, d: 17.5, color: 0x64748b },

            // =========================================================================
            // PUENTES LARGOS DE CUERDA FLOJA ENTRE TORRE OESTE Y TORRE ESTE (Y = 4.20m)
            // =========================================================================
            { kind: "catwalk", tightrope: true, x: -12.0, y: 4.05, z: -9.5, w: 12.8, h: 0.32, d: 0.32, rotY: 0.32, color: 0xeab308 },
            { shape: "cylinder", kind: "pillar", x: -6.0, y: 2.10, z: -11.6, r: 1.05, h: 4.20, ring: true, color: 0xf97316 },

            { kind: "catwalk", tightrope: true, x: 0,     y: 4.05, z: -9.5, w: 13.0, h: 0.32, d: 0.32, rotY: -0.34, color: 0xef4444 },
            { shape: "cylinder", kind: "pillar", x: 6.0,  y: 2.10, z: -7.4, r: 1.05, h: 4.20, ring: true, color: 0xf97316 },

            { kind: "catwalk", tightrope: true, x: 12.0,  y: 4.05, z: -8.6, w: 12.8, h: 0.32, d: 0.32, rotY: 0.20, color: 0xeab308 },

            // =========================================================================
            // ESCALERA CENTRAL AMPLIA Y SUAVE HACIA EL PORTAL NORTE (4 peldaños de 0.65m)
            // =========================================================================
            { kind: "crate",  x: 0,   y: 0.325, z: -14.5, w: 6.4, h: 0.65, d: 3.8, color: 0x38bdf8 },
            { kind: "crate",  x: 0,   y: 0.65,  z: -18.3, w: 6.4, h: 1.30, d: 3.8, color: 0x0284c7 },
            { kind: "crate",  x: 0,   y: 0.975, z: -22.1, w: 6.4, h: 1.95, d: 3.8, color: 0x38bdf8 },
            { kind: "catwalk", x: 0,  y: 1.30,  z: -28.8, w: 11.0, h: 2.60, d: 9.6, color: 0x475569 }
        ],
        ramps: [],
        switches: [
            { x: -21.5, y: 4.20, z: -8.5 },
            { x: 21.5,  y: 4.20, z: -8.5 }
        ],
        torches: [
            { x: -16.8, y: 0.7,  z: 25.0, intensity: 2.6, distance: 17 },
            { x: 16.8,  y: 0.7,  z: 25.0, intensity: 2.6, distance: 17 },
            { x: -21.5, y: 4.20, z: -2.0, intensity: 2.7, distance: 18 },
            { x: 21.5,  y: 4.20, z: -2.0, intensity: 2.7, distance: 18 },
            { x: -6.0,  y: 4.20, z: -10.5, intensity: 2.5, distance: 17 },
            { x: 6.0,   y: 4.20, z: -6.3,  intensity: 2.5, distance: 17 },
            { x: -4.2,  y: 2.60, z: -25.0, intensity: 2.7, distance: 18 },
            { x: 4.2,   y: 2.60, z: -25.0, intensity: 2.7, distance: 18 },
            { x: 0,     y: 0,    z: 8.0,   intensity: 2.6, distance: 18 }
        ],
        pickups: [
            { x: -21.5, y: 4.20, z: 2.0 },
            { x: 21.5,  y: 4.20, z: 2.0 },
            { x: 0,     y: 0,    z: 14.0 }
        ],
        exit: { x: 0, y: 2.60, z: -28.8, radius: 2.6 }
    },
    {
        id: 3,
        name: "Nivel 3: Ascenso Aéreo y Cuerda Floja",
        objective: "Salta las plataformas hacia el norte, cruza la cuerda floja larga en X y sube al techo (42m).",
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
            { x: ascentLevel.ropeMidPos.x, y: ascentLevel.ropeMidPos.y, z: ascentLevel.ropeMidPos.z }
        ],
        torches: [
            { x: 0, y: 0, z: 22, intensity: 2.6, distance: 16 },
            { x: -19.5, y: 24.35, z: -20.5, intensity: 2.5, distance: 16 },
            { x: 25.0, y: 25.15, z: -20.0, intensity: 2.5, distance: 16 }
        ],
        pickups: [
            { x: healStep1.x, y: healStep1.y, z: healStep1.z },
            { x: healStep2.x, y: healStep2.y, z: healStep2.z },
            { x: -19.5, y: 24.35, z: -22 }
        ],
        exit: { ...ascentLevel.roofPosition, radius: 2.5 }
    }
];  
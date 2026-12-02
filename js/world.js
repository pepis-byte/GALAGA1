// js/world.js
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import * as CANNON from 'cannon-es';
import { CONFIG, ASSETS, GROUP } from './config.js';
import { state } from './state.js';
import { playerBody } from './character.js';

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(
    68,
    window.innerWidth / window.innerHeight,
    0.1,
    300
);

// === [CAMBIO 1ª PERSONA / VR] ===
// Rig del jugador: en VR, Meta Quest 3 mueve 'camera' localmente y nosotros movemos 'playerRig'
export const playerRig = new THREE.Group();
playerRig.add(camera);
scene.add(playerRig);
// ================================

export const renderer = new THREE.WebGLRenderer({ antialias: true });

const roomGroup = new THREE.Group();
scene.add(roomGroup);

let floorTexture = null;
const structureTextures = {};
const materialsInRoom = [];

// Vectores auxiliares para respaldo en 3ª persona:
const desiredCameraPosition = new THREE.Vector3();
const lookAtTarget = new THREE.Vector3();

// === [CAMBIO 1ª PERSONA / VR] ===
// Botón WebXR limpio (evita el enlace file:/// de VRButton.js que genera error de seguridad en Firefox/LiveServer)
function createCleanVRButton() {
    const button = document.createElement("button");
    button.id = "VRButton";
    button.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        padding: 12px 18px;
        border: 1px solid #38bdf8;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.88);
        color: #f8fafc;
        font: bold 13px sans-serif;
        cursor: pointer;
        z-index: 9999;
    `;
    button.textContent = "MODO VR (QUEST 3)";

    let currentSession = null;

    async function onSessionStarted(session) {
        session.addEventListener("end", onSessionEnded);
        await renderer.xr.setSession(session);
        button.textContent = "SALIR DE VR";
        currentSession = session;
    }

    function onSessionEnded() {
        currentSession = null;
        button.textContent = "MODO VR (QUEST 3)";
    }

    if ("xr" in navigator) {
        navigator.xr.isSessionSupported("immersive-vr").then(supported => {
            if (!supported) {
                button.textContent = "VR LISTO (CONECTAR QUEST 3)";
                button.style.opacity = "0.75";
            }
        }).catch(() => {
            button.textContent = "VR LISTO (CONECTAR QUEST 3)";
        });

        button.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (currentSession) {
                await currentSession.end();
                return;
            }
            try {
                const supported = await navigator.xr.isSessionSupported("immersive-vr");
                if (!supported) {
                    alert("Conecta tus Meta Quest 3 (o abre esta página desde el navegador de Meta Quest por HTTPS) para activar VR.");
                    return;
                }
                const session = await navigator.xr.requestSession("immersive-vr", {
                    optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"]
                });
                await onSessionStarted(session);
            } catch (err) {
                console.warn("No se pudo iniciar sesión WebXR:", err);
            }
        });
    } else {
        button.textContent = "VR NO DISPONIBLE EN ESTE NAVEGADOR";
    }

    document.body.appendChild(button);
}
// ================================

export function initWorld(container) {
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    // === [CAMBIO 1ª PERSONA / VR] ===
    renderer.xr.enabled = true;
    createCleanVRButton();
    // ================================

    container.appendChild(renderer.domElement);
}

function createProceduralTileTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#5a534a";
    ctx.fillRect(0, 0, 512, 512);

    const step = 64;
    for (let y = 0; y < 512; y += step) {
        for (let x = 0; x < 512; x += step) {
            const shade = 75 + Math.floor(Math.random() * 26);
            ctx.fillStyle = `rgb(${shade + 12}, ${shade + 5}, ${shade - 4})`;
            ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

function createProceduralStructureTexture(kind) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    if (kind === "crate") {
        ctx.fillStyle = "#8a5a36";
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = "#6e4425";
        for (let y = 0; y < 512; y += 64) {
            ctx.fillRect(0, y, 512, 6);
        }
        ctx.strokeStyle = "#4a2c16";
        ctx.lineWidth = 22;
        ctx.strokeRect(11, 11, 490, 490);
        ctx.beginPath();
        ctx.moveTo(16, 16);
        ctx.lineTo(496, 496);
        ctx.stroke();
    } else if (kind === "catwalk") {
        ctx.fillStyle = "#475569";
        ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 4;
        for (let i = -512; i < 512; i += 32) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + 512, 512);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(i + 512, 0);
            ctx.lineTo(i, 512);
            ctx.stroke();
        }
    } else if (kind === "rack") {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = "#0f172a";
        for (let y = 24; y < 488; y += 36) {
            ctx.fillRect(36, y, 440, 20);
        }
        for (let y = 32; y < 488; y += 72) {
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(420, y, 14, 8);
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(444, y, 14, 8);
        }
    } else {
        ctx.fillStyle = "#6b7280";
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = "#4b5563";
        for (let y = 0; y < 512; y += 128) {
            ctx.fillRect(0, y, 512, 6);
        }
        for (let x = 0; x < 512; x += 256) {
            ctx.fillRect(x, 0, 6, 512);
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

export async function loadGroundTexture() {
    if (!ASSETS.groundTexture) {
        floorTexture = createProceduralTileTexture();
        return;
    }

    const loader = new THREE.TextureLoader();
    try {
        floorTexture = await loader.loadAsync(ASSETS.groundTexture);
        floorTexture.colorSpace = THREE.SRGBColorSpace;
        floorTexture.wrapS = THREE.RepeatWrapping;
        floorTexture.wrapT = THREE.RepeatWrapping;
    } catch {
        floorTexture = createProceduralTileTexture();
    }
}

export async function loadStructureTextures() {
    const entries = Object.entries(ASSETS.textures || {});
    const loader = new THREE.TextureLoader();

    for (const [kind, url] of entries) {
        if (!url) {
            structureTextures[kind] = createProceduralStructureTexture(kind);
            continue;
        }
        try {
            const tex = await loader.loadAsync(url);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            structureTextures[kind] = tex;
        } catch {
            structureTextures[kind] = createProceduralStructureTexture(kind);
        }
    }
}

export async function loadHDR() {
    if (!ASSETS.hdr) return;

    const isEXR = ASSETS.hdr.toLowerCase().endsWith(".exr");
    const loader = isEXR ? new EXRLoader() : new RGBELoader();

    try {
        const hdrTexture = await loader.loadAsync(ASSETS.hdr);
        hdrTexture.mapping = THREE.EquirectangularReflectionMapping;

        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        pmremGenerator.compileEquirectangularShader();
        scene.environment = pmremGenerator.fromEquirectangular(hdrTexture).texture;
        scene.environmentIntensity = 0.7;

        hdrTexture.dispose();
        pmremGenerator.dispose();
    } catch (error) {
        console.warn("No se pudo cargar el mapa HDR/EXR:", error);
    }
}

export function clearRoom(physicsWorld) {
    while (roomGroup.children.length > 0) {
        const child = roomGroup.children[0];
        roomGroup.remove(child);
    }

    for (const material of materialsInRoom) {
        material.dispose();
    }
    materialsInRoom.length = 0;

    for (const body of state.roomBodies) {
        physicsWorld.removeBody(body);
    }
    state.roomBodies = [];
    state.obstacles = [];
    state.switches = [];
    state.exitZone = null;
}

function getStructureMaterial(kind, fallbackColor, w, h, d) {
    const baseTex = structureTextures[kind] || createProceduralStructureTexture(kind);
    const clonedTex = baseTex.clone();
    clonedTex.needsUpdate = true;

    const tileSize = kind === "crate" ? 2.5 : 3.5;
    const span = Math.max(w, d);
    clonedTex.repeat.set(Math.max(1, span / tileSize), Math.max(1, h / tileSize));

    const material = new THREE.MeshStandardMaterial({
        map: clonedTex,
        color: structureTextures[kind] ? 0xffffff : fallbackColor,
        roughness: kind === "rack" ? 0.35 : 0.75,
        metalness: kind === "rack" || kind === "catwalk" ? 0.45 : 0.1
    });
    materialsInRoom.push(material);
    return material;
}

function createWall(x, y, z, w, h, d, color, physicsWorld) {
    const material = getStructureMaterial("pillar", color, w, h, d);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    roomGroup.add(mesh);

    const body = new CANNON.Body({
        mass: 0,
        position: new CANNON.Vec3(x, y, z),
        collisionFilterGroup: GROUP.WALL,
        collisionFilterMask: GROUP.PLAYER | GROUP.ENEMY
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)));
    physicsWorld.addBody(body);
    state.roomBodies.push(body);
}

function createStaticObstacle(data, physicsWorld) {
    const kind = data.kind || "crate";
    const isCylinder = data.shape === "cylinder";
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);

    const span = isCylinder ? data.r * 2 : data.w;
    const depthSpan = isCylinder ? data.r * 2 : data.d;

    const geometry = isCylinder
        ? new THREE.CylinderGeometry(data.r, data.r, data.h, 24)
        : new THREE.BoxGeometry(data.w, data.h, data.d);

    const mainMesh = new THREE.Mesh(
        geometry,
        getStructureMaterial(kind, data.color, span, data.h, depthSpan)
    );
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    group.add(mainMesh);

    if (isCylinder && data.ring) {
        const ringMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.9
        });
        materialsInRoom.push(ringMat);

        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(data.r * 0.95, 0.06, 8, 24),
            ringMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = data.h / 2 + 0.03;
        group.add(ring);
    }

    if (!isCylinder && kind === "catwalk" && data.h >= 1.2) {
        const railMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            roughness: 0.4,
            metalness: 0.6
        });
        materialsInRoom.push(railMat);

        const railHeight = 0.9;
        const railY = data.h / 2 + railHeight / 2;
        const edgeZ = data.d / 2 - 0.1;

        for (const side of [-1, 1]) {
            const topBar = new THREE.Mesh(new THREE.BoxGeometry(data.w, 0.08, 0.08), railMat);
            topBar.position.set(0, data.h / 2 + railHeight, side * edgeZ);
            group.add(topBar);

            const posts = Math.max(2, Math.floor(data.w / 3.5));
            for (let i = 0; i <= posts; i++) {
                const px = -data.w / 2 + (data.w / posts) * i;
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, railHeight, 0.08), railMat);
                post.position.set(px, railY, side * edgeZ);
                group.add(post);
            }
        }
    }

    if (!isCylinder && kind === "rack") {
        const ledMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 1.5
        });
        materialsInRoom.push(ledMat);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(data.w * 0.85, 0.08, data.d + 0.04), ledMat);
        strip.position.set(0, data.h * 0.25, 0);
        group.add(strip);
    }

    roomGroup.add(group);

    const body = new CANNON.Body({
        mass: 0,
        position: new CANNON.Vec3(data.x, data.y, data.z),
        collisionFilterGroup: GROUP.OBSTACLE,
        collisionFilterMask: GROUP.PLAYER | GROUP.ENEMY
    });

    if (isCylinder) {
        body.addShape(new CANNON.Cylinder(data.r, data.r, data.h, 16));
    } else {
        body.addShape(new CANNON.Box(new CANNON.Vec3(data.w / 2, data.h / 2, data.d / 2)));
    }

    physicsWorld.addBody(body);
    state.roomBodies.push(body);

    state.obstacles.push({
        mesh: mainMesh,
        body,
        shape: isCylinder ? "cylinder" : "box",
        x: data.x,
        z: data.z,
        r: data.r || 0,
        w: data.w || 0,
        h: data.h,
        d: data.d || 0,
        radius: isCylinder ? data.r : Math.max(data.w, data.d) / 2
    });
}

function createRamp(data, physicsWorld) {
    const kind = data.kind || "catwalk";
    const material = getStructureMaterial(kind, data.color, data.w, data.h, data.d);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(data.w, data.h, data.d), material);
    mesh.position.set(data.x, data.y, data.z);
    mesh.rotation.x = data.rotX;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roomGroup.add(mesh);

    const body = new CANNON.Body({
        mass: 0,
        position: new CANNON.Vec3(data.x, data.y, data.z),
        collisionFilterGroup: GROUP.OBSTACLE,
        collisionFilterMask: GROUP.PLAYER | GROUP.ENEMY
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(data.w / 2, data.h / 2, data.d / 2)));
    body.quaternion.setFromEuler(data.rotX, 0, 0);
    physicsWorld.addBody(body);
    state.roomBodies.push(body);
}

function createSwitch(data) {
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);

    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
    const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.4
    });
    materialsInRoom.push(pedestalMat, crystalMat);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.9, 12), pedestalMat);
    base.position.y = 0.45;
    base.castShadow = true;
    group.add(base);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), crystalMat);
    beacon.position.y = 1.4;
    beacon.castShadow = true;
    group.add(beacon);

    roomGroup.add(group);
    state.switches.push({
        x: data.x,
        y: data.y,
        z: data.z,
        activated: false,
        beacon,
        material: crystalMat
    });
}

function createExitPortal(exitData, startsUnlocked) {
    const group = new THREE.Group();
    group.position.set(exitData.x, exitData.y, exitData.z);

    const ringMat = new THREE.MeshStandardMaterial({
        color: startsUnlocked ? 0x22c55e : 0xef4444,
        emissive: startsUnlocked ? 0x16a34a : 0xdc2626,
        emissiveIntensity: 1.4
    });
    const padMat = new THREE.MeshStandardMaterial({
        color: startsUnlocked ? 0x14532d : 0x450a0a,
        roughness: 0.5
    });
    materialsInRoom.push(ringMat, padMat);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(exitData.radius, exitData.radius, 0.25, 24), padMat);
    pad.position.y = 0.125;
    pad.receiveShadow = true;
    group.add(pad);

    const arch = new THREE.Mesh(new THREE.TorusGeometry(exitData.radius * 0.85, 0.16, 12, 32), ringMat);
    arch.position.y = exitData.radius * 0.85 + 0.2;
    group.add(arch);

    roomGroup.add(group);
    state.exitZone = {
        ...exitData,
        unlocked: startsUnlocked,
        ringMat,
        padMat,
        arch
    };
}

export function buildLevelRoom(level, physicsWorld) {
    clearRoom(physicsWorld);

    const { width, depth } = level.roomSize;
    const { colors } = level;

    scene.background = new THREE.Color(colors.background);
    scene.fog = new THREE.Fog(colors.fog, CONFIG.FOG_NEAR, CONFIG.FOG_FAR);

    const hemiLight = new THREE.HemisphereLight(colors.hemiSky, colors.hemiGround, 0.9);
    roomGroup.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(colors.sunColor, 1.35);
    sunLight.position.set(22, 34, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 110;
    const shadowExtent = Math.max(width, depth) * 0.6;
    sunLight.shadow.camera.left = -shadowExtent;
    sunLight.shadow.camera.right = shadowExtent;
    sunLight.shadow.camera.top = shadowExtent;
    sunLight.shadow.camera.bottom = -shadowExtent;
    roomGroup.add(sunLight);

    if (!floorTexture) {
        floorTexture = createProceduralTileTexture();
    }
    floorTexture.repeat.set(width / 4, depth / 4);

    const floorMat = new THREE.MeshStandardMaterial({
        map: floorTexture,
        color: colors.floorTint,
        roughness: 0.82,
        metalness: 0.08
    });
    materialsInRoom.push(floorMat);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    roomGroup.add(floor);

    // Techo y paredes comentados para entorno abierto:
    /*
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 });
    materialsInRoom.push(ceilingMat);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = level.roomSize.height;
    roomGroup.add(ceiling);

    const thickness = 3;
    const halfW = width / 2;
    const halfD = depth / 2;

    createWall(0, level.roomSize.height / 2, -halfD - thickness / 2, width + thickness * 2, level.roomSize.height, thickness, colors.wall, physicsWorld);
    createWall(0, level.roomSize.height / 2, halfD + thickness / 2, width + thickness * 2, level.roomSize.height, thickness, colors.wall, physicsWorld);
    createWall(-halfW - thickness / 2, level.roomSize.height / 2, 0, thickness, level.roomSize.height, depth, colors.wall, physicsWorld);
    createWall(halfW + thickness / 2, level.roomSize.height / 2, 0, thickness, level.roomSize.height, depth, colors.wall, physicsWorld);
    */

    for (const obs of level.obstacles) {
        createStaticObstacle(obs, physicsWorld);
    }

    for (const ramp of level.ramps) {
        createRamp(ramp, physicsWorld);
    }

    for (const sw of level.switches) {
        createSwitch(sw);
    }

    createExitPortal(level.exit, level.switches.length === 0);
}

export function updateRoomProps(delta) {
    for (const sw of state.switches) {
        sw.beacon.rotation.y += delta * 2.2;
        sw.beacon.position.y = 1.4 + Math.sin(state.gameElapsed * 3 + sw.x) * 0.12;
    }

    if (state.exitZone) {
        state.exitZone.arch.rotation.z += delta * 0.6;
    }
}

export function updateCamera(level) {
    const feetY = playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT;

    // === [CAMBIO 1ª PERSONA / VR] ===
    if (renderer.xr && renderer.xr.isPresenting) {
        playerRig.position.set(
            playerBody.position.x,
            feetY,
            playerBody.position.z
        );
        return;
    }

    if (CONFIG.FIRST_PERSON) {
        playerRig.position.set(0, 0, 0);
        camera.position.set(
            playerBody.position.x,
            feetY + CONFIG.EYE_HEIGHT,
            playerBody.position.z
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.y = state.playerYaw;
        camera.rotation.x = state.playerPitch;
        return;
    }
    // ================================

    /* [MODO ANTERIOR - 3ª PERSONA]
    const forwardX = -Math.sin(state.playerYaw);
    const forwardZ = -Math.cos(state.playerYaw);

    desiredCameraPosition.set(
        playerBody.position.x - forwardX * CONFIG.CAMERA_DISTANCE,
        playerBody.position.y + CONFIG.CAMERA_HEIGHT,
        playerBody.position.z - forwardZ * CONFIG.CAMERA_DISTANCE
    );

    const halfW = level.roomSize.width / 2 - 1.5;
    const halfD = level.roomSize.depth / 2 - 1.5;
    desiredCameraPosition.x = THREE.MathUtils.clamp(desiredCameraPosition.x, -halfW, halfW);
    desiredCameraPosition.z = THREE.MathUtils.clamp(desiredCameraPosition.z, -halfD, halfD);
    desiredCameraPosition.y = Math.min(desiredCameraPosition.y, level.roomSize.height - 1.5);

    camera.position.lerp(desiredCameraPosition, 0.14);

    lookAtTarget.set(
        playerBody.position.x + forwardX * CONFIG.CAMERA_LOOK_AHEAD,
        playerBody.position.y + 1.0,
        playerBody.position.z + forwardZ * CONFIG.CAMERA_LOOK_AHEAD
    );
    camera.lookAt(lookAtTarget);
    */
}
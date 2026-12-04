// js/world.js
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as CANNON from 'cannon-es';
import { CONFIG, ASSETS, GROUP } from './config.js';
import { state } from './state.js';
import { playerBody } from './character.js';
import { createPortalIdleSound } from './audio.js';
import { INFO_BLOCK_CONTENT } from './infoText.js';

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(
    68,
    window.innerWidth / window.innerHeight,
    0.1,
    300
);

export const playerRig = new THREE.Group();
playerRig.add(camera);
scene.add(playerRig);

export const renderer = new THREE.WebGLRenderer({ antialias: true });

const roomGroup = new THREE.Group();
scene.add(roomGroup);

let floorTexture = null;
let skyboxTexture = null;

let portalBaseModel = null;
let portalTextures = null;
let portalLoadPromise = null;

let keyBaseModel = null;
let keyTextures = null;
let keyLoadPromise = null;

let torchBaseModel = null;
let torchTextures = null;
let torchLoadPromise = null;

let wallModels = [];
let wallLoadPromise = null;

let playerTorchLight = null;

const activeTorches = [];
const structureTextures = {};
const materialsInRoom = [];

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

export function initWorld(container) {
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.48;

    renderer.xr.enabled = true;
    createCleanVRButton();

    if (!playerTorchLight) {
        playerTorchLight = new THREE.PointLight(0x93c5fd, 0.25, 7.5, 2.2);
        playerTorchLight.position.set(0, -0.15, 0);
        camera.add(playerTorchLight);
    }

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

function createQuestionBlockTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);

    // Remaches en las 4 esquinas
    ctx.fillStyle = "#451a03";
    const corners = [[28, 28], [228, 28], [28, 228], [228, 228]];
    for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
    }

    // Símbolo "?"
    ctx.font = "bold 165px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#451a03";
    ctx.fillText("?", 134, 144);
    ctx.fillStyle = "#fef3c7";
    ctx.fillText("?", 128, 138);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createInfoPanelTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 680;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "rgba(15, 23, 42, 0.96)";
    ctx.fillRect(0, 0, 1024, 680);

    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 652);

    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 40px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(INFO_BLOCK_CONTENT.title || "INFORMACIÓN", 512, 76);

    ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 104);
    ctx.lineTo(964, 104);
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "28px sans-serif";
    ctx.textAlign = "left";

    let y = 160;
    for (const line of INFO_BLOCK_CONTENT.lines || []) {
        if (line === "") {
            y += 20;
            continue;
        }
        ctx.fillText(line, 64, y);
        y += 44;
    }

    ctx.fillStyle = "#94a3b8";
    ctx.font = "italic 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Golpea el bloque [?] nuevamente para cerrar", 512, 632);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createInfoBlock(data) {
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);

    const blockTex = createQuestionBlockTexture();
    const blockMat = new THREE.MeshStandardMaterial({
        map: blockTex,
        emissive: new THREE.Color(0xd97706),
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2
    });
    materialsInRoom.push(blockMat);

    const cubeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), blockMat);
    cubeMesh.castShadow = true;
    cubeMesh.receiveShadow = true;
    group.add(cubeMesh);

    const blockLight = new THREE.PointLight(0xfbbf24, 2.2, 8.5, 1.5);
    blockLight.position.set(0, 0.6, 0);
    group.add(blockLight);

    // Panel flotante 3D legible tanto en escritorio como dentro de Meta Quest 3
    const panelTex = createInfoPanelTexture();
    const panelMat = new THREE.MeshBasicMaterial({
        map: panelTex,
        side: THREE.DoubleSide,
        transparent: true
    });
    materialsInRoom.push(panelMat);

    const panelMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.25), panelMat);
    panelMesh.position.set(0, 1.85, -0.4);
    panelMesh.visible = false;
    group.add(panelMesh);

    roomGroup.add(group);

    state.infoBlock = {
        x: data.x,
        y: data.y,
        z: data.z,
        baseY: data.y,
        group,
        cubeMesh,
        panelMesh,
        bumpTimer: 0
    };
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

        skyboxTexture = hdrTexture;
        scene.background = skyboxTexture;
        scene.backgroundBlurriness = 0.1;
        scene.backgroundIntensity = 0.08;

        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        pmremGenerator.compileEquirectangularShader();
        scene.environment = pmremGenerator.fromEquirectangular(hdrTexture).texture;
        scene.environmentIntensity = 0.09;

        pmremGenerator.dispose();
    } catch (error) {
        console.warn("No se pudo cargar el mapa HDR/EXR:", error);
    }
}

function createSanitizedFBXLoader() {
    const transparentPixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
        if (url.startsWith('file://') || /^[a-zA-Z]:[\\/]/.test(url)) {
            return transparentPixel;
        }
        return url;
    });
    return new FBXLoader(manager);
}

export function loadWallAssets() {
    if (wallLoadPromise) return wallLoadPromise;
    const cfg = ASSETS.walls;
    if (!cfg) return Promise.resolve();

    const fbxLoader = createSanitizedFBXLoader();

    const loadSingleWall = async (candidates) => {
        for (const candidate of candidates) {
            if (!candidate) continue;
            try {
                const fullUrl = new URL(candidate, window.location.href).href;
                const fbx = await fbxLoader.loadAsync(fullUrl);
                fbx.updateMatrixWorld(true);

                const rawBox = new THREE.Box3().setFromObject(fbx);
                const rawSize = rawBox.getSize(new THREE.Vector3());

                if (rawSize.z > rawSize.x * 1.15) {
                    fbx.rotation.y = Math.PI / 2;
                    fbx.updateMatrixWorld(true);
                }

                const orientedBox = new THREE.Box3().setFromObject(fbx);
                const size = orientedBox.getSize(new THREE.Vector3());
                const center = orientedBox.getCenter(new THREE.Vector3());

                fbx.position.x -= center.x;
                fbx.position.z -= center.z;
                fbx.position.y -= orientedBox.min.y;

                fbx.traverse(child => {
                    if (!child.isMesh) return;
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.frustumCulled = false;
                });

                const pivot = new THREE.Group();
                pivot.add(fbx);

                return {
                    model: pivot,
                    width: Math.max(0.5, size.x),
                    height: Math.max(0.5, size.y),
                    depth: Math.max(0.4, size.z)
                };
            } catch {}
        }
        return null;
    };

    wallLoadPromise = (async () => {
        const [w1, w2] = await Promise.all([
            loadSingleWall([cfg.wall1, "./assets/objects/wall1.fbx", "./assets/objects/Wall1.fbx"]),
            loadSingleWall([cfg.wall2, "./assets/objects/wall2.fbx", "./assets/objects/Wall2.fbx"])
        ]);

        wallModels = [w1, w2].filter(Boolean);
    })();

    return wallLoadPromise;
}

export function loadPortalAssets() {
    if (portalLoadPromise) return portalLoadPromise;
    const cfg = ASSETS.portal;
    if (!cfg?.model) return Promise.resolve();

    const fbxLoader = createSanitizedFBXLoader();
    const texLoader = new THREE.TextureLoader();

    const loadTex = async (relPath, isColor = false) => {
        if (!relPath) return null;
        const fileName = relPath.split('/').pop();
        const candidates = [
            relPath,
            `./assets/objects/textures/portal/${fileName}`,
            `./assets/textures/portal/textures/${fileName}`
        ];

        for (const candidate of candidates) {
            try {
                const fullUrl = new URL(candidate, window.location.href).href;
                const tex = await texLoader.loadAsync(fullUrl);
                if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.RepeatWrapping;
                tex.needsUpdate = true;
                return tex;
            } catch {}
        }
        return null;
    };

    portalLoadPromise = (async () => {
        try {
            const [
                fbx,
                aoTex,
                stoneBase,
                stoneEmis,
                stoneNorm,
                stoneMossBase,
                surfaceBase,
                surfaceEmis,
                surfaceNorm
            ] = await Promise.all([
                fbxLoader.loadAsync(new URL(cfg.model, window.location.href).href),
                loadTex(cfg.aoMap, false),
                loadTex(cfg.stoneBase, true),
                loadTex(cfg.stoneEmis, true),
                loadTex(cfg.stoneNorm, false),
                loadTex(cfg.stoneMossBase, true),
                loadTex(cfg.surfaceBase, true),
                loadTex(cfg.surfaceEmis, true),
                loadTex(cfg.surfaceNorm, false)
            ]);

            portalTextures = {
                aoTex,
                stoneBase,
                stoneEmis,
                stoneNorm,
                stoneMossBase,
                surfaceBase,
                surfaceEmis,
                surfaceNorm
            };

            fbx.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(fbx);
            const rawSize = rawBox.getSize(new THREE.Vector3());
            const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
            fbx.scale.multiplyScalar(4.4 / maxDim);
            fbx.updateMatrixWorld(true);

            const scaledBox = new THREE.Box3().setFromObject(fbx);
            const center = scaledBox.getCenter(new THREE.Vector3());
            fbx.position.x -= center.x;
            fbx.position.z -= center.z;
            fbx.position.y -= scaledBox.min.y;

            portalBaseModel = fbx;
        } catch (err) {
            console.warn("No se pudo cargar Portal.fbx:", err);
            portalBaseModel = null;
        }
    })();

    return portalLoadPromise;
}

export function loadKeyAssets() {
    if (keyLoadPromise) return keyLoadPromise;
    const cfg = ASSETS.key;
    if (!cfg?.model) return Promise.resolve();

    const fbxLoader = createSanitizedFBXLoader();
    const texLoader = new THREE.TextureLoader();

    const loadTex = async (relPath, isColor = false) => {
        if (!relPath) return null;
        try {
            const fullUrl = new URL(relPath, window.location.href).href;
            const tex = await texLoader.loadAsync(fullUrl);
            if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
            tex.needsUpdate = true;
            return tex;
        } catch {
            return null;
        }
    };

    const loadModelWithCandidates = async () => {
        const candidates = [
            cfg.model,
            "./assets/objects/Llave.fbx",
            "./assets/objects/key.fbx",
            "./assets/objects/Key.fbx"
        ];
        for (const candidate of candidates) {
            try {
                const fullUrl = new URL(candidate, window.location.href).href;
                return await fbxLoader.loadAsync(fullUrl);
            } catch {}
        }
        throw new Error("No se encontró llave.fbx en ./assets/objects/");
    };

    keyLoadPromise = (async () => {
        try {
            const [fbx, baseColor, heightMap, metallicMap, normalMap, roughnessMap] = await Promise.all([
                loadModelWithCandidates(),
                loadTex(cfg.baseColor, true),
                loadTex(cfg.heightMap, false),
                loadTex(cfg.metallicMap, false),
                loadTex(cfg.normalMap, false),
                loadTex(cfg.roughnessMap, false)
            ]);

            keyTextures = {
                baseColor,
                heightMap,
                metallicMap,
                normalMap,
                roughnessMap
            };

            fbx.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(fbx);
            const rawSize = rawBox.getSize(new THREE.Vector3());
            const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
            fbx.scale.multiplyScalar(1.15 / maxDim);
            fbx.updateMatrixWorld(true);

            const scaledBox = new THREE.Box3().setFromObject(fbx);
            const center = scaledBox.getCenter(new THREE.Vector3());
            fbx.position.sub(center);

            keyBaseModel = fbx;
        } catch (err) {
            console.warn("No se pudo cargar llave.fbx:", err);
            keyBaseModel = null;
        }
    })();

    return keyLoadPromise;
}

export function loadTorchAssets() {
    if (torchLoadPromise) return torchLoadPromise;
    const cfg = ASSETS.torch;
    if (!cfg?.model) return Promise.resolve();

    const fbxLoader = createSanitizedFBXLoader();
    const texLoader = new THREE.TextureLoader();

    const loadTex = async (relPath, isColor = false) => {
        if (!relPath) return null;
        const fileName = relPath.split('/').pop();
        const candidates = [
            relPath,
            `./assets/textures/antorcha/${fileName}`,
            `./assets/objects/textures/antorcha/${fileName}`
        ];
        for (const candidate of candidates) {
            try {
                const fullUrl = new URL(candidate, window.location.href).href;
                const tex = await texLoader.loadAsync(fullUrl);
                if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                tex.needsUpdate = true;
                return tex;
            } catch {}
        }
        return null;
    };

    const loadModelWithCandidates = async () => {
        const candidates = [
            cfg.model,
            "./assets/objects/Antorcha.fbx",
            "./assets/objects/torch.fbx"
        ];
        for (const candidate of candidates) {
            try {
                const fullUrl = new URL(candidate, window.location.href).href;
                return await fbxLoader.loadAsync(fullUrl);
            } catch {}
        }
        throw new Error("No se encontró antorcha.fbx en ./assets/objects/");
    };

    torchLoadPromise = (async () => {
        try {
            const [fbx, colorMap, emissiveMap, normalMap, roughnessMap] = await Promise.all([
                loadModelWithCandidates(),
                loadTex(cfg.colorMap, true),
                loadTex(cfg.emissiveMap, true),
                loadTex(cfg.normalMap, false),
                loadTex(cfg.roughnessMap, false)
            ]);

            torchTextures = {
                colorMap,
                emissiveMap,
                normalMap,
                roughnessMap
            };

            fbx.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(fbx);
            const rawSize = rawBox.getSize(new THREE.Vector3());
            const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
            fbx.scale.multiplyScalar(1.55 / maxDim);
            fbx.updateMatrixWorld(true);

            const scaledBox = new THREE.Box3().setFromObject(fbx);
            const center = scaledBox.getCenter(new THREE.Vector3());
            fbx.position.x -= center.x;
            fbx.position.z -= center.z;
            fbx.position.y -= scaledBox.min.y;

            torchBaseModel = fbx;
        } catch (err) {
            console.warn("No se pudo cargar antorcha.fbx, se usará antorcha geométrica de respaldo:", err);
            torchBaseModel = null;
        }
    })();

    return torchLoadPromise;
}

export function clearRoom(physicsWorld) {
    if (state.exitZone?.idleSound) {
        try {
            if (state.exitZone.idleSound.isPlaying) {
                state.exitZone.idleSound.stop();
            }
            state.exitZone.idleSound.disconnect();
        } catch {}
    }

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
    state.infoBlock = null;
    state.infoPanelOpen = false;
    state.safeZones = [];
    activeTorches.length = 0;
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
        roughness: kind === "rack" ? 0.45 : 0.88,
        metalness: kind === "rack" || kind === "catwalk" ? 0.35 : 0.08
    });
    materialsInRoom.push(material);
    return material;
}

function createPerimeterWalls(level, physicsWorld) {
    const { width, depth } = level.roomSize;
    const targetHeight = level.id === 3 ? 18.0 : 13.5;
    const wallThickness = 1.6;
    const halfW = width / 2;
    const halfD = depth / 2;

    const wallSpecs = [
        { x: 0, z: -halfD - wallThickness / 2, len: width + wallThickness * 2, rotY: 0, alongX: true },
        { x: 0, z: halfD + wallThickness / 2, len: width + wallThickness * 2, rotY: Math.PI, alongX: true },
        { x: -halfW - wallThickness / 2, z: 0, len: depth + wallThickness * 2, rotY: Math.PI / 2, alongX: false },
        { x: halfW + wallThickness / 2, z: 0, len: depth + wallThickness * 2, rotY: -Math.PI / 2, alongX: false }
    ];

    for (const spec of wallSpecs) {
        const body = new CANNON.Body({
            mass: 0,
            position: new CANNON.Vec3(spec.x, targetHeight / 2, spec.z),
            collisionFilterGroup: GROUP.WALL,
            collisionFilterMask: GROUP.PLAYER | GROUP.ENEMY
        });

        const hx = spec.alongX ? spec.len / 2 : wallThickness / 2;
        const hz = spec.alongX ? wallThickness / 2 : spec.len / 2;
        body.addShape(new CANNON.Box(new CANNON.Vec3(hx, targetHeight / 2 + 12, hz)));
        physicsWorld.addBody(body);
        state.roomBodies.push(body);
    }

    if (wallModels.length > 0) {
        const ref = wallModels[0];
        const scaleY = targetHeight / ref.height;
        const scaledWidth = Math.max(2.0, ref.width * scaleY);
        const scaledDepth = Math.max(0.6, ref.depth * scaleY);
        const scaleZ = Math.min(2.2, wallThickness / scaledDepth);

        let variantIndex = 0;

        for (const spec of wallSpecs) {
            const count = Math.max(1, Math.round(spec.len / scaledWidth));
            const stepLen = spec.len / count;

            for (let i = 0; i < count; i++) {
                const variant = wallModels[variantIndex % wallModels.length];
                variantIndex++;

                const clone = SkeletonUtils.clone(variant.model);
                const vScaleY = targetHeight / variant.height;
                const vScaleX = (stepLen / variant.width) * 1.01;
                const vScaleZ = Math.min(2.2, wallThickness / Math.max(0.6, variant.depth * vScaleY)) * scaleZ;
                clone.scale.set(vScaleX, vScaleY, vScaleZ);

                const offset = -spec.len / 2 + stepLen * (i + 0.5);
                if (spec.alongX) {
                    clone.position.set(offset, 0, spec.z);
                } else {
                    clone.position.set(spec.x, 0, offset);
                }
                clone.rotation.y = spec.rotY;
                roomGroup.add(clone);
            }
        }
        return;
    }

    for (const spec of wallSpecs) {
        const w = spec.alongX ? spec.len : wallThickness;
        const d = spec.alongX ? wallThickness : spec.len;
        const mat = getStructureMaterial("pillar", level.colors.wall || 0x475569, w, targetHeight, d);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, targetHeight, d), mat);
        mesh.position.set(spec.x, targetHeight / 2, spec.z);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        roomGroup.add(mesh);
    }
}

function createStaticObstacle(data, physicsWorld) {
    const kind = data.kind || "crate";
    const isCylinder = data.shape === "cylinder";
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);
    if (data.rotY) group.rotation.y = data.rotY;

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
            emissiveIntensity: 0.4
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

    if (!isCylinder && kind === "rack") {
        const ledMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.65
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
    if (data.rotY) body.quaternion.setFromEuler(0, data.rotY, 0);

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
        rotY: data.rotY || 0,
        isTightrope: Boolean(data.tightrope),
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

function createTorch(data) {
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);
    if (data.rotY) group.rotation.y = data.rotY;

    if (data.wallMount) {
        const bracketMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.45,
            metalness: 0.85
        });
        materialsInRoom.push(bracketMat);
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.42), bracketMat);
        bracket.position.set(0, 0.25, -0.15);
        group.add(bracket);
    }

    const tiltAngle = data.wallMount ? (data.tiltX ?? 0.42) : (data.tiltX || 0);

    const torchMat = new THREE.MeshStandardMaterial({
        color: torchTextures?.colorMap ? 0xffffff : 0x78350f,
        map: torchTextures?.colorMap || null,
        emissiveMap: torchTextures?.emissiveMap || null,
        emissive: new THREE.Color(0xff6b00),
        emissiveIntensity: torchTextures?.emissiveMap ? 3.8 : 0.75,
        normalMap: torchTextures?.normalMap || null,
        roughnessMap: torchTextures?.roughnessMap || null,
        roughness: torchTextures?.roughnessMap ? 1.0 : 0.75,
        metalness: 0.1,
        vertexColors: false
    });
    materialsInRoom.push(torchMat);

    if (torchBaseModel) {
        const torchClone = SkeletonUtils.clone(torchBaseModel);
        if (tiltAngle) torchClone.rotation.x = tiltAngle;
        torchClone.traverse(child => {
            if (!child.isMesh) return;
            if (child.geometry?.attributes?.color) {
                child.geometry.deleteAttribute("color");
            }
            child.material = Array.isArray(child.material)
                ? child.material.map(() => torchMat)
                : torchMat;
            child.castShadow = true;
            child.receiveShadow = true;
            child.frustumCulled = false;
        });
        group.add(torchClone);
    } else {
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 10), torchMat);
        stick.position.y = 0.65;
        if (tiltAngle) stick.rotation.x = tiltAngle;
        stick.castShadow = true;
        group.add(stick);
    }

    const flameMat = new THREE.MeshBasicMaterial({
        color: 0xffa733,
        transparent: true,
        opacity: 0.94
    });
    materialsInRoom.push(flameMat);

    const forwardOffset = tiltAngle ? Math.sin(tiltAngle) * 1.45 : 0;
    const heightOffset = tiltAngle ? Math.cos(tiltAngle) * 1.45 : 1.48;

    const flameMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), flameMat);
    flameMesh.scale.set(0.85, 1.5, 0.85);
    flameMesh.position.set(0, heightOffset, forwardOffset);
    group.add(flameMesh);

    const baseIntensity = (data.intensity ?? 2.4) * 9.0;
    const range = (data.distance ?? 16) * 2.5;
    const light = new THREE.PointLight(0xff8c2b, baseIntensity, range, 1.15);
    light.position.set(0, heightOffset + 0.25, forwardOffset + (tiltAngle ? 0.25 : 0));
    group.add(light);

    roomGroup.add(group);
    activeTorches.push({
        light,
        flameMesh,
        flameMat,
        torchMat,
        baseEmissive: torchTextures?.emissiveMap ? 3.8 : 0.75,
        baseIntensity,
        phase: Math.random() * Math.PI * 2,
        pulseSpeed: 1.6 + Math.random() * 1.2
    });
}

function createSwitch(data) {
    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);

    const pedestalMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.55,
        metalness: 0.5
    });

    const crystalMat = new THREE.MeshStandardMaterial({
        color: keyTextures?.baseColor ? 0xffffff : 0xf59e0b,
        map: keyTextures?.baseColor || null,
        normalMap: keyTextures?.normalMap || null,
        metalnessMap: keyTextures?.metallicMap || null,
        roughnessMap: keyTextures?.roughnessMap || null,
        bumpMap: keyTextures?.heightMap || null,
        bumpScale: keyTextures?.heightMap ? 0.015 : 0,
        metalness: keyTextures?.metallicMap ? 0.6 : 0.45,
        roughness: keyTextures?.roughnessMap ? 0.85 : 0.45,
        envMapIntensity: 0.35,
        emissive: new THREE.Color(0xf59e0b),
        emissiveIntensity: 0.16,
        vertexColors: false
    });
    materialsInRoom.push(pedestalMat, crystalMat);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.9, 12), pedestalMat);
    base.position.y = 0.45;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const beaconPivot = new THREE.Group();
    beaconPivot.position.y = 1.65;

    if (keyBaseModel) {
        const keyMesh = SkeletonUtils.clone(keyBaseModel);
        keyMesh.rotation.x = Math.PI / 2;

        keyMesh.traverse(child => {
            if (!child.isMesh) return;
            if (child.geometry?.attributes?.color) {
                child.geometry.deleteAttribute("color");
            }
            child.material = Array.isArray(child.material)
                ? child.material.map(() => crystalMat)
                : crystalMat;
            child.castShadow = true;
            child.receiveShadow = true;
            child.frustumCulled = false;
        });
        beaconPivot.add(keyMesh);
    } else {
        const fallbackMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), crystalMat);
        fallbackMesh.castShadow = true;
        beaconPivot.add(fallbackMesh);
    }

    group.add(beaconPivot);

    const keyLight = new THREE.PointLight(0xf59e0b, 1.3, 7.5, 1.6);
    keyLight.position.set(0, 1.75, 0);
    group.add(keyLight);

    roomGroup.add(group);
    state.switches.push({
        x: data.x,
        y: data.y,
        z: data.z,
        activated: false,
        beacon: beaconPivot,
        material: crystalMat,
        light: keyLight
    });
}

function applyPortalMaterials(portalRoot, startsUnlocked) {
    if (!portalTextures) return { stoneMat: null, surfaceMat: null };

    const stoneMat = new THREE.MeshStandardMaterial({
        map: portalTextures.stoneBase || portalTextures.stoneMossBase || null,
        emissiveMap: portalTextures.stoneEmis || null,
        emissive: new THREE.Color(startsUnlocked ? 0x22c55e : 0x9333ea),
        emissiveIntensity: startsUnlocked
            ? (portalTextures.stoneEmis ? 1.15 : 0.25)
            : 0.45,
        normalMap: portalTextures.stoneNorm || null,
        aoMap: portalTextures.aoTex || null,
        aoMapIntensity: portalTextures.aoTex ? 0.75 : 0,
        roughness: 0.75,
        metalness: 0.1,
        vertexColors: false
    });

    const surfaceMat = new THREE.MeshStandardMaterial({
        map: portalTextures.surfaceBase || null,
        emissiveMap: portalTextures.surfaceEmis || null,
        emissive: new THREE.Color(startsUnlocked ? 0x22c55e : 0x9333ea),
        emissiveIntensity: startsUnlocked ? 1.35 : 0.42,
        normalMap: portalTextures.surfaceNorm || null,
        transparent: true,
        opacity: startsUnlocked ? 0.92 : 0.42,
        side: THREE.DoubleSide,
        roughness: 0.2,
        vertexColors: false
    });

    materialsInRoom.push(stoneMat, surfaceMat);

    portalRoot.traverse(child => {
        if (!child.isMesh) return;

        if (child.geometry?.attributes?.color) {
            child.geometry.deleteAttribute("color");
        }
        if (portalTextures.aoTex && child.geometry?.attributes?.uv && !child.geometry.attributes.uv1) {
            child.geometry.setAttribute("uv1", child.geometry.attributes.uv);
        }

        const isSurfaceName = (name = "") => {
            const n = name.toLowerCase();
            return n.includes("surface") || n.includes("vortex") || n.includes("energy") || (n.includes("portal") && !n.includes("stone") && !n.includes("arch") && !n.includes("frame"));
        };

        if (Array.isArray(child.material)) {
            child.material = child.material.map(m =>
                (isSurfaceName(child.name) || isSurfaceName(m?.name)) ? surfaceMat : stoneMat
            );
        } else {
            const matName = child.material?.name || "";
            child.material = (isSurfaceName(child.name) || isSurfaceName(matName)) ? surfaceMat : stoneMat;
        }

        child.castShadow = true;
        child.receiveShadow = true;
        child.frustumCulled = false;
    });

    return { stoneMat, surfaceMat };
}

function createExitPortal(exitData, startsUnlocked) {
    const group = new THREE.Group();
    group.position.set(exitData.x, exitData.y, exitData.z);

    const ringMat = new THREE.MeshStandardMaterial({
        color: startsUnlocked ? 0x22c55e : 0x9333ea,
        emissive: startsUnlocked ? 0x16a34a : 0x7e22ce,
        emissiveIntensity: startsUnlocked ? 1.0 : 0.45
    });
    const padMat = new THREE.MeshStandardMaterial({
        color: startsUnlocked ? 0x14532d : 0x2e1065,
        roughness: 0.55
    });
    materialsInRoom.push(ringMat, padMat);

    let arch = null;
    let stoneMat = null;
    let surfaceMat = null;

    if (portalBaseModel) {
        const portalClone = SkeletonUtils.clone(portalBaseModel);
        const applied = applyPortalMaterials(portalClone, startsUnlocked);
        stoneMat = applied.stoneMat;
        surfaceMat = applied.surfaceMat;
        group.add(portalClone);

        const pad = new THREE.Mesh(new THREE.CylinderGeometry(exitData.radius, exitData.radius, 0.14, 24), padMat);
        pad.position.y = 0.07;
        pad.receiveShadow = true;
        group.add(pad);
    } else {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(exitData.radius, exitData.radius, 0.25, 24), padMat);
        pad.position.y = 0.125;
        pad.receiveShadow = true;
        group.add(pad);

        arch = new THREE.Mesh(new THREE.TorusGeometry(exitData.radius * 0.85, 0.16, 12, 32), ringMat);
        arch.position.y = exitData.radius * 0.85 + 0.2;
        group.add(arch);
    }

    const portalLight = new THREE.PointLight(
        startsUnlocked ? 0x22c55e : 0x9333ea,
        startsUnlocked ? 1.8 : 0.55,
        startsUnlocked ? 11 : 7.5,
        1.6
    );
    portalLight.position.set(0, 2.2, 0);
    group.add(portalLight);

    const idleSound = createPortalIdleSound(group);

    roomGroup.add(group);
    state.exitZone = {
        ...exitData,
        unlocked: startsUnlocked,
        ringMat,
        padMat,
        stoneMat,
        surfaceMat,
        arch,
        portalLight,
        idleSound,
        unlock() {
            this.unlocked = true;
            this.ringMat.color.setHex(0x22c55e);
            this.ringMat.emissive.setHex(0x16a34a);
            this.ringMat.emissiveIntensity = 1.0;
            this.padMat.color.setHex(0x14532d);
            if (this.stoneMat) {
                this.stoneMat.emissive.setHex(0x22c55e);
                this.stoneMat.emissiveIntensity = 1.15;
            }
            if (this.surfaceMat) {
                this.surfaceMat.emissive.setHex(0x22c55e);
                this.surfaceMat.emissiveIntensity = 1.35;
                this.surfaceMat.opacity = 0.92;
            }
            if (this.portalLight) {
                this.portalLight.color.setHex(0x22c55e);
                this.portalLight.intensity = 1.8;
                this.portalLight.distance = 11;
            }
        }
    };
}

export function buildLevelRoom(level, physicsWorld) {
    clearRoom(physicsWorld);

    const { width, depth } = level.roomSize;
    const { colors } = level;

    const darkFogColor = new THREE.Color(colors.fog || 0x050811).multiplyScalar(0.09);
    scene.fog = new THREE.FogExp2(darkFogColor.getHex(), 0.032);

    if (skyboxTexture) {
        scene.background = skyboxTexture;
    } else {
        scene.background = darkFogColor;
    }

    const hemiLight = new THREE.HemisphereLight(colors.hemiSky, colors.hemiGround, 0.07);
    roomGroup.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(colors.sunColor, 0.11);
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
        roughness: 0.9,
        metalness: 0.05
    });
    materialsInRoom.push(floorMat);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    roomGroup.add(floor);

    createPerimeterWalls(level, physicsWorld);

    state.safeZones = Array.isArray(level.safeZones) ? [...level.safeZones] : [];

    for (const obs of level.obstacles) {
        createStaticObstacle(obs, physicsWorld);
    }

    for (const ramp of level.ramps) {
        createRamp(ramp, physicsWorld);
    }

    for (const sw of level.switches) {
        createSwitch(sw);
    }

    if (Array.isArray(level.torches)) {
        for (const torch of level.torches) {
            createTorch(torch);
        }
    }

    if (level.infoBlock) {
        createInfoBlock(level.infoBlock);
    }

    createExitPortal(level.exit, level.switches.length === 0);
}

export function updateRoomProps(delta) {
    for (const sw of state.switches) {
        sw.beacon.rotation.y += delta * 2.2;
        sw.beacon.position.y = 1.65 + Math.sin(state.gameElapsed * 3 + sw.x) * 0.12;
    }

    if (state.infoBlock) {
        const ib = state.infoBlock;
        if (ib.bumpTimer > 0) {
            ib.bumpTimer = Math.max(0, ib.bumpTimer - delta);
            const bumpOffset = Math.sin((1 - ib.bumpTimer / 0.25) * Math.PI) * 0.28;
            ib.group.position.y = ib.baseY + bumpOffset;
        } else {
            ib.group.position.y = ib.baseY + Math.sin(state.gameElapsed * 2.4) * 0.06;
        }

        ib.cubeMesh.rotation.y += delta * 0.9;
        ib.panelMesh.visible = Boolean(state.infoPanelOpen);

        if (state.infoPanelOpen && playerBody) {
            ib.panelMesh.lookAt(
                playerBody.position.x,
                ib.group.position.y + 1.85,
                playerBody.position.z
            );
        }
    }

    for (const torch of activeTorches) {
        const t = state.gameElapsed;
        const p = torch.phase;
        const deepPulse = Math.sin(t * torch.pulseSpeed + p) * 0.34;
        const fastFlicker =
            Math.sin(t * 14 + p * 1.3) * 0.16 +
            Math.cos(t * 23 + p * 2.1) * 0.10;
        const factor = THREE.MathUtils.clamp(0.88 + deepPulse + fastFlicker, 0.22, 1.38);

        torch.light.intensity = torch.baseIntensity * factor;
        torch.torchMat.emissiveIntensity = torch.baseEmissive * (0.45 + factor * 0.65);

        const flameScale = 0.65 + factor * 0.45;
        torch.flameMesh.scale.set(0.85 * flameScale, 1.55 * flameScale, 0.85 * flameScale);
        torch.flameMat.opacity = THREE.MathUtils.clamp(0.45 + factor * 0.45, 0.35, 0.98);
    }

    if (state.exitZone) {
        if (state.exitZone.arch) {
            state.exitZone.arch.rotation.z += delta * 0.6;
        }
        if (state.exitZone.idleSound && !state.exitZone.idleSound.isPlaying) {
            try {
                state.exitZone.idleSound.play();
            } catch {}
        }
    }
}

export function updateCamera(level) {
    const feetY = playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT;

    if (renderer.xr && renderer.xr.isPresenting) {
        playerRig.position.set(
            playerBody.position.x,
            feetY,
            playerBody.position.z
        );
        playerRig.rotation.z = state.playerRoll;
        return;
    }

    if (CONFIG.FIRST_PERSON) {
        playerRig.position.set(0, 0, 0);
        playerRig.rotation.z = 0;
        camera.position.set(
            playerBody.position.x,
            feetY + CONFIG.EYE_HEIGHT,
            playerBody.position.z
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.y = state.playerYaw;
        camera.rotation.x = state.playerPitch;
        camera.rotation.z = state.playerRoll;
        return;
    }
}
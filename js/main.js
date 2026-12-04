// js/main.js
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state, resetLevelState } from './state.js';
import { LEVELS } from './levels.js';
import {
    scene,
    camera,
    renderer,
    initWorld,
    loadGroundTexture,
    loadStructureTextures,
    loadHDR,
    loadPortalAssets,
    loadKeyAssets,
    loadTorchAssets,
    buildLevelRoom,
    updateRoomProps,
    updateCamera
} from './world.js';
import { physicsWorld } from './physics.js';
import {
    playerBody,
    initPlayerPhysics,
    loadCharacterAndAnimations,
    playAction,
    triggerAttack,
    updatePlayerMovement,
    updatePlayerTimersAndAnimation
} from './character.js';
import {
    loadEnemyAssets,
    clearAllEntities,
    createLevelEnemies,
    updateEnemyAI,
    processAttackHits,
    updateRepelledEnemies,
    updateEnemyDamage,
    updateEnemySpawning,
    createLevelPickups,
    updatePickups
} from './entities.js';
import {
    loadGameAudio,
    unlockAndStartAmbient,
    playPortalPassSound
} from './audio.js';

const dom = {
    container: document.body,
    loading: document.getElementById("loading"),
    status: document.getElementById("status"),
    levelTitle: document.getElementById("levelTitle"),
    levelObjective: document.getElementById("levelObjective"),
    gameTime: document.getElementById("gameTime"),
    enemyCount: document.getElementById("enemyCount"),
    healthFill: document.getElementById("healthFill"),
    healthLabel: document.getElementById("healthLabel"),
    gameOver: document.getElementById("gameOver"),
    victoryScreen: document.getElementById("victoryScreen"),
    victoryStats: document.getElementById("victoryStats"),
    restartButton: document.getElementById("restartButton"),
    playAgainButton: document.getElementById("playAgainButton")
};

let lastFrameTime = performance.now();
let transitioningLevel = false;
let balanceBanner = null;

function createBalanceBanner() {
    const div = document.createElement("div");
    div.style.cssText = `
        position: fixed;
        top: 22%;
        left: 50%;
        transform: translateX(-50%);
        padding: 10px 18px;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid #f59e0b;
        color: #fef3c7;
        font: bold 14px sans-serif;
        letter-spacing: 0.4px;
        pointer-events: none;
        display: none;
        z-index: 9000;
    `;
    div.textContent = "¡CUERDA FLOJA! Pulsa repetidamente [E] o [Y / B] para no caer";
    document.body.appendChild(div);
    balanceBanner = div;
}

function setStatus(text) {
    if (dom.status) {
        dom.status.textContent = text;
    }
}

function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(total / 60)).padStart(2, "0");
    const secs = String(total % 60).padStart(2, "0");
    return `${mins}:${secs}`;
}

function releasePointerIfLocked() {
    if (document.pointerLockElement) {
        document.exitPointerLock();
    }
}

function updateHealthBar() {
    const pct = THREE.MathUtils.clamp(state.health, 0, CONFIG.MAX_HEALTH);
    if (dom.healthFill) {
        dom.healthFill.style.width = `${pct}%`;
        if (pct > 55) {
            dom.healthFill.style.backgroundColor = "#22c55e";
        } else if (pct > 25) {
            dom.healthFill.style.backgroundColor = "#f59e0b";
        } else {
            dom.healthFill.style.backgroundColor = "#ef4444";
        }
    }
    if (dom.healthLabel) {
        dom.healthLabel.textContent = `VIDA: ${Math.round(pct)} / ${CONFIG.MAX_HEALTH}%`;
    }
}

function changeHealth(amount) {
    if (state.gameOver || state.victory) return;
    state.health = THREE.MathUtils.clamp(state.health + amount, 0, CONFIG.MAX_HEALTH);
    updateHealthBar();

    if (state.health <= 0) {
        triggerDefeat();
    }
}

function updateObjectiveHUD(level) {
    const remaining = state.switches.filter(sw => !sw.activated).length;
    if (dom.levelTitle) {
        dom.levelTitle.textContent = `NIVEL ${level.id}/${LEVELS.length} — ${level.name.split(": ")[1] || level.name}`;
    }
    if (dom.levelObjective) {
        dom.levelObjective.textContent = remaining > 0
            ? `Objetivo: Activa los interruptores restantes (${remaining}) y ve a la salida.`
            : `Objetivo: ${level.objective}`;
    }
}

function updateStatsHUD() {
    const activeEnemies = state.enemies.filter(e => !e.repelled).length;
    const formatted = formatTime(state.gameElapsed);

    if (dom.gameTime) {
        dom.gameTime.textContent = formatted;
    }
    if (dom.enemyCount) {
        dom.enemyCount.textContent = String(activeEnemies);
    }
    if (balanceBanner) {
        if (state.onTightrope && !state.gameOver) {
            balanceBanner.style.display = "block";
            const pct = Math.min(100, Math.round(Math.abs(state.ropeBalance) * 100));
            balanceBanner.style.borderColor = pct > 65 ? "#ef4444" : (pct > 30 ? "#f59e0b" : "#22c55e");
            balanceBanner.textContent = `¡RESBALÓN ${pct}%! Pulsa repetidamente [E] o [Y / B] para equilibrarte`;
        } else {
            balanceBanner.style.display = "none";
        }
    }
}

function updateXRControllers() {
    state.vrMoveX = 0;
    state.vrMoveY = 0;
    state.vrJumpPressed = false;
    state.vrBalancePressed = false;

    if (!renderer.xr || !renderer.xr.isPresenting) return;
    const session = renderer.xr.getSession();
    if (!session) return;

    for (const source of session.inputSources) {
        const gp = source.gamepad;
        if (!gp) continue;

        if (source.handedness === "left") {
            const xAxis = gp.axes[2] ?? gp.axes[0] ?? 0;
            const yAxis = gp.axes[3] ?? gp.axes[1] ?? 0;
            state.vrMoveX = Math.abs(xAxis) > 0.12 ? xAxis : 0;
            state.vrMoveY = Math.abs(yAxis) > 0.12 ? -yAxis : 0;

            if (gp.buttons[0]?.pressed) triggerAttack(1);
            if (gp.buttons[5]?.pressed || gp.buttons[1]?.pressed) {
                state.vrBalancePressed = true;
            }
        } else if (source.handedness === "right") {
            if (gp.buttons[0]?.pressed) triggerAttack(2);
            if (gp.buttons[4]?.pressed) state.vrJumpPressed = true;
            if (gp.buttons[5]?.pressed || gp.buttons[1]?.pressed) {
                state.vrBalancePressed = true;
            }
        }
    }
}

function hideOverlays() {
    if (dom.gameOver) dom.gameOver.style.display = "none";
    if (dom.victoryScreen) dom.victoryScreen.style.display = "none";
}

function triggerDefeat() {
    if (state.gameOver) return;
    state.gameOver = true;
    state.victory = false;
    releasePointerIfLocked();
    setStatus("Partida finalizada.");
    playAction("defeated", 0.12);
    if (dom.gameOver) {
        dom.gameOver.style.display = "flex";
    }
}

function triggerVictory() {
    if (state.gameOver || transitioningLevel) return;

    playPortalPassSound();

    const isLastLevel = state.levelIndex >= LEVELS.length - 1;
    if (!isLastLevel) {
        transitioningLevel = true;
        const nextIndex = state.levelIndex + 1;
        setStatus(`¡Nivel ${state.levelIndex + 1} completado! Cargando Nivel ${nextIndex + 1}...`);
        setTimeout(() => {
            loadLevel(nextIndex);
            transitioningLevel = false;
        }, 700);
        return;
    }

    state.gameOver = true;
    state.victory = true;
    releasePointerIfLocked();
    setStatus("¡Has escapado de todos los niveles!");

    if (dom.victoryStats) {
        dom.victoryStats.textContent = `Tiempo total: ${formatTime(state.gameElapsed)} | Vida restante: ${Math.round(state.health)}%`;
    }
    if (dom.victoryScreen) {
        dom.victoryScreen.style.display = "flex";
    }
}

function checkLevelObjectives(level) {
    if (state.gameOver || transitioningLevel) return;

    const feetY = playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT;

    let anySwitchChanged = false;
    for (const sw of state.switches) {
        if (sw.activated) continue;
        const dist = Math.hypot(playerBody.position.x - sw.x, playerBody.position.z - sw.z);
        const dy = Math.abs(feetY - sw.y);
        if (dist <= 2.2 && dy <= 2.2) {
            sw.activated = true;
            sw.material.emissive.setHex(0x22c55e);
            sw.material.emissiveIntensity = 0.25;
            if (sw.light) {
                sw.light.color.setHex(0x22c55e);
                sw.light.intensity = 1.1;
            }
            anySwitchChanged = true;
        }
    }

    if (anySwitchChanged) {
        const allActivated = state.switches.every(sw => sw.activated);
        if (allActivated && state.exitZone) {
            if (typeof state.exitZone.unlock === "function") {
                state.exitZone.unlock();
            } else {
                state.exitZone.unlocked = true;
                state.exitZone.ringMat.color.setHex(0x22c55e);
                state.exitZone.ringMat.emissive.setHex(0x16a34a);
                state.exitZone.padMat.color.setHex(0x14532d);
            }
        }
        updateObjectiveHUD(level);
    }

    if (state.exitZone && state.exitZone.unlocked) {
        const distExit = Math.hypot(
            playerBody.position.x - state.exitZone.x,
            playerBody.position.z - state.exitZone.z
        );
        const dyExit = Math.abs(feetY - state.exitZone.y);
        if (distExit <= state.exitZone.radius && dyExit <= 2.4) {
            triggerVictory();
        }
    }
}

function loadLevel(index) {
    const level = LEVELS[index];
    hideOverlays();
    clearAllEntities();
    resetLevelState(index);

    buildLevelRoom(level, physicsWorld);

    playerBody.position.set(level.playerSpawn.x, level.playerSpawn.y, level.playerSpawn.z);
    playerBody.velocity.set(0, 0, 0);

    createLevelEnemies(level);
    createLevelPickups(level);

    lastFrameTime = performance.now();
    updateHealthBar();
    updateObjectiveHUD(level);
    updateStatsHUD();
    setStatus(`Nivel ${level.id} activo`);
    playAction("idle", 0.05);
}

function bindEvents() {
    window.addEventListener("keydown", event => {
        unlockAndStartAmbient();
        if (event.code in state.keys) {
            if (event.code === "Space") event.preventDefault();
            if (event.code === "KeyE" && event.repeat) return;
            state.keys[event.code] = true;
        }
    });

    window.addEventListener("keyup", event => {
        if (event.code in state.keys) {
            state.keys[event.code] = false;
        }
    });

    renderer.domElement.addEventListener("click", () => {
        unlockAndStartAmbient();
        if (!CONFIG.FIRST_PERSON || state.gameOver) return;
        if (renderer.xr && renderer.xr.isPresenting) return;
        if (document.pointerLockElement !== renderer.domElement) {
            renderer.domElement.requestPointerLock();
        }
    });

    window.addEventListener("mousemove", event => {
        if (!CONFIG.FIRST_PERSON || state.gameOver) return;
        if (document.pointerLockElement !== renderer.domElement) return;

        state.playerYaw -= event.movementX * CONFIG.MOUSE_SENSITIVITY;
        state.playerPitch = THREE.MathUtils.clamp(
            state.playerPitch - event.movementY * CONFIG.MOUSE_SENSITIVITY,
            -Math.PI / 2.2,
            Math.PI / 2.2
        );
    });

    window.addEventListener("mousedown", event => {
        unlockAndStartAmbient();
        if (event.target.tagName === "BUTTON") return;
        if (event.button === 0) {
            triggerAttack(1);
        } else if (event.button === 2) {
            triggerAttack(2);
        }
    });

    window.addEventListener("contextmenu", event => {
        event.preventDefault();
    });

    if (dom.restartButton) {
        dom.restartButton.addEventListener("click", () => {
            unlockAndStartAmbient();
            loadLevel(state.levelIndex);
        });
    }

    if (dom.playAgainButton) {
        dom.playAgainButton.addEventListener("click", () => {
            unlockAndStartAmbient();
            loadLevel(0);
        });
    }

    window.addEventListener("resize", () => {
        if (renderer.xr && renderer.xr.isPresenting) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function animate(now) {
    const currentTime = typeof now === "number" ? now : performance.now();
    const rawDelta = (currentTime - lastFrameTime) / 1000;
    lastFrameTime = currentTime;
    const delta = Math.min(Math.max(rawDelta, 0.001), 0.05);

    const level = LEVELS[state.levelIndex];

    if (!state.gameOver) {
        state.gameElapsed += delta;
    }

    updateXRControllers();
    updatePlayerMovement(delta);
    updateEnemyAI(delta, level);

    physicsWorld.step(CONFIG.PHYSICS_STEP, delta, 3);

    for (const enemy of state.enemies) {
        enemy.mesh.position.set(
            enemy.body.position.x,
            enemy.body.position.y - 0.9,
            enemy.body.position.z
        );
        if (!enemy.repelled) {
            enemy.sensorBody.position.copy(enemy.body.position);
        }
    }

    updatePlayerTimersAndAnimation(delta);
    processAttackHits();
    updateRepelledEnemies(delta);
    updateEnemyDamage(delta, changeHealth);
    updateEnemySpawning(delta, level);
    updatePickups(delta, changeHealth);
    updateRoomProps(delta);
    checkLevelObjectives(level);
    updateCamera(level);
    updateStatsHUD();

    renderer.render(scene, camera);
}

async function initializeGame() {
    setStatus("Inicializando motor 3D, físicas y audio...");
    initWorld(dom.container);
    createBalanceBanner();
    initPlayerPhysics();
    bindEvents();

    await Promise.all([
        loadGroundTexture(),
        loadStructureTextures(),
        loadHDR(),
        loadPortalAssets(),
        loadKeyAssets(),
        loadTorchAssets(),
        loadCharacterAndAnimations(setStatus),
        loadEnemyAssets(),
        loadGameAudio()
    ]);

    updateHealthBar();
    if (dom.loading) {
        dom.loading.style.display = "none";
    }
    loadLevel(0);

    lastFrameTime = performance.now();
    renderer.setAnimationLoop(animate);
}

initializeGame();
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

const dom = {
    container: document.getElementById("game-container") || document.body,
    loading: document.getElementById("loading"),
    loadingStatus: document.getElementById("loading-status") || document.getElementById("status"),
    objectiveText: document.getElementById("objective-text"),
    levelTitle: document.getElementById("level-title"),
    levelObjective: document.getElementById("level-objective"),
    statsLine: document.getElementById("stats-line"),
    enemyCount: document.getElementById("enemy-count"),
    gameTime: document.getElementById("game-time"),
    healthFill: document.getElementById("health-fill"),
    healthText: document.getElementById("health-text") || document.getElementById("health-label"),
    messageOverlay: document.getElementById("message-overlay"),
    messageTitle: document.getElementById("message-title"),
    messageSubtitle: document.getElementById("message-subtitle"),
    messageButton: document.getElementById("message-button"),
    gameOverScreen: document.getElementById("game-over"),
    victoryScreen: document.getElementById("victory-screen"),
    victoryStats: document.getElementById("victory-stats"),
    nextLevelButton: document.getElementById("next-level-btn"),
    restartButton: document.getElementById("restart-btn") || document.getElementById("restart-button"),
    playAgainButton: document.getElementById("play-again-btn") || document.getElementById("victory-restart-btn")
};

const clock = new THREE.Clock();
let transitioningLevel = false;

function setStatus(text) {
    if (dom.loadingStatus) {
        dom.loadingStatus.textContent = text;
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
    if (dom.healthText) {
        dom.healthText.textContent = dom.healthText.id === "health-label"
            ? `VIDA: ${Math.round(pct)} / ${CONFIG.MAX_HEALTH}%`
            : `${Math.round(pct)}%`;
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
    if (dom.objectiveText) {
        dom.objectiveText.textContent = remaining > 0
            ? `Objetivo: Activa los interruptores restantes (${remaining}) y ve a la salida.`
            : `Objetivo: ¡Salida abierta! Ve al portal verde.`;
    }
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

    if (dom.statsLine) {
        dom.statsLine.textContent = `Tiempo: ${formatted} | Enemigos: ${activeEnemies}`;
    }
    if (dom.enemyCount) {
        dom.enemyCount.textContent = String(activeEnemies);
    }
    if (dom.gameTime) {
        dom.gameTime.textContent = formatted;
    }
}

function showOverlay(title, subtitle, buttonLabel) {
    releasePointerIfLocked();

    if (dom.messageOverlay) {
        if (dom.messageTitle) dom.messageTitle.textContent = title;
        if (dom.messageSubtitle) dom.messageSubtitle.textContent = subtitle;
        if (dom.messageButton) dom.messageButton.textContent = buttonLabel;
        dom.messageOverlay.style.display = "flex";
        return;
    }

    if (state.victory && dom.victoryScreen) {
        if (dom.victoryStats) {
            dom.victoryStats.textContent = `${subtitle} | Vida restante: ${Math.round(state.health)}%`;
        }
        dom.victoryScreen.style.display = "flex";
    } else if (!state.victory && dom.gameOverScreen) {
        dom.gameOverScreen.style.display = "flex";
    }
}

function hideOverlay() {
    if (dom.messageOverlay) dom.messageOverlay.style.display = "none";
    if (dom.gameOverScreen) dom.gameOverScreen.style.display = "none";
    if (dom.victoryScreen) dom.victoryScreen.style.display = "none";
}

function triggerDefeat() {
    if (state.gameOver) return;
    state.gameOver = true;
    state.victory = false;
    setStatus("Partida finalizada.");
    playAction("defeated", 0.12);
    showOverlay("¡Has sido derrotado!", "Tu salud llegó a 0%. Inténtalo de nuevo.", "Reintentar nivel");
}

function triggerVictory() {
    if (state.gameOver || transitioningLevel) return;

    const isLastLevel = state.levelIndex >= LEVELS.length - 1;
    if (!isLastLevel) {
        // Avanza automáticamente al siguiente nivel (Nivel 1 -> Nivel 2 -> Nivel 3)
        transitioningLevel = true;
        const nextIndex = state.levelIndex + 1;
        setStatus(`¡Nivel ${state.levelIndex + 1} completado! Cargando Nivel ${nextIndex + 1}...`);
        setTimeout(() => {
            loadLevel(nextIndex);
            transitioningLevel = false;
        }, 700);
        return;
    }

    // Último nivel completado:
    state.gameOver = true;
    state.victory = true;
    setStatus("¡Has escapado de todos los niveles!");
    showOverlay(
        "¡Juego completado!",
        `Superaste todos los niveles en ${formatTime(state.gameElapsed)}.`,
        "Jugar de nuevo"
    );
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
            sw.material.color.setHex(0x22c55e);
            sw.material.emissive.setHex(0x16a34a);
            anySwitchChanged = true;
        }
    }

    if (anySwitchChanged) {
        const allActivated = state.switches.every(sw => sw.activated);
        if (allActivated && state.exitZone) {
            state.exitZone.unlocked = true;
            state.exitZone.ringMat.color.setHex(0x22c55e);
            state.exitZone.ringMat.emissive.setHex(0x16a34a);
            state.exitZone.padMat.color.setHex(0x14532d);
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
    hideOverlay();
    clearAllEntities();
    resetLevelState(index);

    buildLevelRoom(level, physicsWorld);

    playerBody.position.set(level.playerSpawn.x, level.playerSpawn.y, level.playerSpawn.z);
    playerBody.velocity.set(0, 0, 0);

    createLevelEnemies(level);
    createLevelPickups(level);

    updateHealthBar();
    updateObjectiveHUD(level);
    updateStatsHUD();
    setStatus(`Nivel ${level.id} activo`);
    playAction("idle", 0.05);
}

function goToNextLevel() {
    const nextIndex = state.levelIndex >= LEVELS.length - 1 ? 0 : state.levelIndex + 1;
    loadLevel(nextIndex);
}

function bindEvents() {
    window.addEventListener("keydown", event => {
        if (event.code in state.keys) {
            if (event.code === "Space") event.preventDefault();
            state.keys[event.code] = true;
        }

        /* [MODO ANTERIOR - 3ª PERSONA]
        if (!CONFIG.FIRST_PERSON && event.code === "KeyS" && !event.repeat && !state.gameOver) {
            state.playerYaw += Math.PI;
        }
        */
    });

    window.addEventListener("keyup", event => {
        if (event.code in state.keys) {
            state.keys[event.code] = false;
        }
    });

    // === [CAMBIO 1ª PERSONA / VR] ===
    renderer.domElement.addEventListener("click", () => {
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
    // ================================

    window.addEventListener("mousedown", event => {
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

    if (dom.messageButton) {
        dom.messageButton.addEventListener("click", () => {
            if (state.victory) {
                goToNextLevel();
            } else {
                loadLevel(state.levelIndex);
            }
        });
    }

    if (dom.nextLevelButton) {
        dom.nextLevelButton.addEventListener("click", goToNextLevel);
    }
    if (dom.restartButton) {
        dom.restartButton.addEventListener("click", () => loadLevel(state.levelIndex));
    }
    if (dom.playAgainButton) {
        dom.playAgainButton.addEventListener("click", () => loadLevel(0));
    }

    document.addEventListener("click", event => {
        const btn = event.target.closest("button");
        if (!btn || btn.id === "VRButton") return;

        if (state.gameOver && state.victory) {
            goToNextLevel();
        } else if (state.gameOver && !state.victory) {
            loadLevel(state.levelIndex);
        }
    });

    window.addEventListener("resize", () => {
        if (renderer.xr && renderer.xr.isPresenting) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function animate() {
    // === [CAMBIO 1ª PERSONA / VR] ===
    // /* [MODO ANTERIOR] requestAnimationFrame(animate); */
    // ================================

    const delta = Math.min(clock.getDelta(), 0.05);
    const level = LEVELS[state.levelIndex];

    if (!state.gameOver) {
        state.gameElapsed += delta;
    }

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
    setStatus("Inicializando motor 3D y físicas...");
    initWorld(dom.container);
    initPlayerPhysics();
    bindEvents();

    await Promise.all([
        loadGroundTexture(),
        loadStructureTextures(),
        loadHDR(),
        loadCharacterAndAnimations(setStatus),
        loadEnemyAssets()
    ]);

    updateHealthBar();
    if (dom.loading) {
        dom.loading.style.display = "none";
    }
    loadLevel(0);

    // === [CAMBIO 1ª PERSONA / VR] ===
    renderer.setAnimationLoop(animate);
    // /* [MODO ANTERIOR] animate(); */
    // ================================
}

initializeGame();
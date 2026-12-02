// js/character.js
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as CANNON from 'cannon-es';
import { CONFIG, ASSETS, GROUP } from './config.js';
import { state } from './state.js';
import { scene, renderer, camera } from './world.js';
import { physicsWorld } from './physics.js';

export let playerBody = null;
export let attackSensorBody = null;
export let characterMesh = null;
export let mixer = null;

const actions = {};
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();

export function initPlayerPhysics() {
    playerBody = new CANNON.Body({
        mass: 5,
        position: new CANNON.Vec3(0, 1.5, 20),
        fixedRotation: true,
        linearDamping: 0.05,
        angularDamping: 1,
        allowSleep: false,
        collisionFilterGroup: GROUP.PLAYER,
        collisionFilterMask:
            GROUP.FLOOR |
            GROUP.WALL |
            GROUP.OBSTACLE |
            GROUP.ENEMY |
            GROUP.ENEMY_SENSOR |
            GROUP.PICKUP |
            GROUP.EXIT
    });

    playerBody.addShape(
        new CANNON.Sphere(CONFIG.PLAYER_RADIUS),
        new CANNON.Vec3(0, CONFIG.PLAYER_HALF_HEIGHT - CONFIG.PLAYER_RADIUS, 0)
    );
    playerBody.addShape(
        new CANNON.Sphere(CONFIG.PLAYER_RADIUS),
        new CANNON.Vec3(0, -(CONFIG.PLAYER_HALF_HEIGHT - CONFIG.PLAYER_RADIUS), 0)
    );
    playerBody.addShape(
        new CANNON.Cylinder(
            CONFIG.PLAYER_RADIUS,
            CONFIG.PLAYER_RADIUS,
            (CONFIG.PLAYER_HALF_HEIGHT - CONFIG.PLAYER_RADIUS) * 2,
            12
        )
    );

    playerBody.linearFactor.set(1, 1, 1);
    playerBody.angularFactor.set(0, 0, 0);
    physicsWorld.addBody(playerBody);

    attackSensorBody = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        isTrigger: true,
        position: new CANNON.Vec3(0, -100, 0),
        collisionFilterGroup: GROUP.ATTACK_SENSOR,
        collisionFilterMask: GROUP.ENEMY_SENSOR
    });
    attackSensorBody.addShape(new CANNON.Sphere(CONFIG.ATTACK_RADIUS));
    physicsWorld.addBody(attackSensorBody);
}

function createFallbackCharacter() {
    const group = new THREE.Group();

    const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.45, 0.9, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    group.add(body);

    const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.2, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.5 })
    );
    visor.position.set(0, 1.38, -0.36);
    group.add(visor);

    return group;
}

export async function loadCharacterAndAnimations(onStatus) {
    const loader = new FBXLoader();

    try {
        onStatus("Cargando personaje 3D...");
        const fbx = await loader.loadAsync(ASSETS.character);

        fbx.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(fbx);
        const height = box.getSize(new THREE.Vector3()).y || 1;
        fbx.scale.multiplyScalar(1.8 / height);
        fbx.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(fbx);
        fbx.position.y -= scaledBox.min.y;

        fbx.traverse(child => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false;
            }
        });

        characterMesh = new THREE.Group();
        characterMesh.add(fbx);

        // === [CAMBIO 1ª PERSONA / VR] ===
        // Ocultamos el cuerpo completo en 1ª persona para que la cabeza/torso no tape la cámara
        characterMesh.visible = !CONFIG.FIRST_PERSON;
        // ================================

        scene.add(characterMesh);

        mixer = new THREE.AnimationMixer(fbx);

        if (fbx.animations && fbx.animations.length > 0) {
            actions.idle = mixer.clipAction(fbx.animations[0]);
            actions.idle.setLoop(THREE.LoopRepeat, Infinity);
            actions.idle.play();
            state.currentActionName = "idle";
        }

        const clipEntries = Object.entries(ASSETS.animations);
        for (const [name, url] of clipEntries) {
            if (name === "idle" && actions.idle) continue;
            onStatus(`Cargando animación: ${name}...`);
            try {
                const animAsset = await loader.loadAsync(url);
                if (animAsset.animations && animAsset.animations.length > 0) {
                    const action = mixer.clipAction(animAsset.animations[0]);
                    if (name === "attack1" || name === "attack2" || name === "defeated") {
                        action.setLoop(THREE.LoopOnce, 1);
                        action.clampWhenFinished = true;
                    } else {
                        action.setLoop(THREE.LoopRepeat, Infinity);
                    }
                    actions[name] = action;
                }
            } catch (err) {
                console.warn(`No se pudo cargar la animación ${name}:`, err);
            }
        }
    } catch (error) {
        console.warn("No se encontró el FBX del personaje, usando modelo de respaldo:", error);
        characterMesh = createFallbackCharacter();
        // === [CAMBIO 1ª PERSONA / VR] ===
        characterMesh.visible = !CONFIG.FIRST_PERSON;
        // ================================
        scene.add(characterMesh);
    }
}

export function playAction(name, fadeTime = 0.16) {
    const nextAction = actions[name];
    if (!nextAction || state.currentActionName === name) return;

    const currentAction = actions[state.currentActionName];
    nextAction.reset();

    if (name === "attack1" || name === "attack2") {
        nextAction.timeScale = 1.45;
    } else {
        nextAction.timeScale = 1.0;
    }

    nextAction.play();
    if (currentAction) {
        currentAction.crossFadeTo(nextAction, fadeTime, true);
    }
    state.currentActionName = name;
}

export function getPlayerForward() {
    // === [CAMBIO 1ª PERSONA / VR] ===
    // Si estamos en Meta Quest 3 (WebXR), usamos la dirección horizontal hacia donde mira el visor
    if (renderer.xr && renderer.xr.isPresenting) {
        camera.getWorldDirection(forwardDirection);
        forwardDirection.y = 0;
        if (forwardDirection.lengthSq() > 0.0001) {
            return forwardDirection.normalize();
        }
    }
    // ================================

    forwardDirection.set(-Math.sin(state.playerYaw), 0, -Math.cos(state.playerYaw));
    return forwardDirection.normalize();
}

export function getPlayerRight() {
    // === [CAMBIO 1ª PERSONA / VR] ===
    // Vector lateral derecho para hacer strafe (A/D) en primera persona y VR
    const forward = getPlayerForward();
    rightDirection.set(-forward.z, 0, forward.x);
    return rightDirection.normalize();
    // ================================
}

export function triggerAttack(type) {
    if (state.gameOver) return;
    if (state.attackCooldownRemaining > 0) return;

    state.activeAttack = type;
    state.attackWindowRemaining = CONFIG.ATTACK_ACTIVE_TIME;
    state.attackCooldownRemaining = CONFIG.ATTACK_COOLDOWN;
    state.attackSequenceId += 1;

    playAction(type === 1 ? "attack1" : "attack2", 0.08);
}

export function refreshGroundedState() {
    const feetY = playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT;
    const nearFloor = feetY <= 0.1 && Math.abs(playerBody.velocity.y) < 0.45;

    const nearObstacleTop = state.obstacles.some(obs => {
        const topY = obs.body.position.y + obs.h / 2;
        if (Math.abs(feetY - topY) > 0.22 || Math.abs(playerBody.velocity.y) >= 0.45) {
            return false;
        }

        if (obs.shape === "cylinder") {
            const dx = playerBody.position.x - obs.x;
            const dz = playerBody.position.z - obs.z;
            return Math.hypot(dx, dz) <= obs.r + 0.3;
        }

        const withinX = Math.abs(playerBody.position.x - obs.x) <= obs.w / 2 + 0.3;
        const withinZ = Math.abs(playerBody.position.z - obs.z) <= obs.d / 2 + 0.3;
        return withinX && withinZ;
    });

    if (nearFloor || nearObstacleTop) {
        state.isGrounded = true;
    } else if (playerBody.velocity.y < -0.8 || playerBody.velocity.y > 0.8) {
        state.isGrounded = false;
    }
}

export function updatePlayerMovement(delta) {
    if (state.gameOver) {
        playerBody.velocity.x = 0;
        playerBody.velocity.z = 0;
        return;
    }

    // === [CAMBIO 1ª PERSONA / VR] ===
    // Movimiento estilo FPS / VR: W/S adelante-atrás, A/D desplazamiento lateral (strafe)
    if (CONFIG.FIRST_PERSON) {
        const forward = getPlayerForward();
        const right = getPlayerRight();

        let moveForward = 0;
        let moveRight = 0;
        if (state.keys.KeyW) moveForward += 1;
        if (state.keys.KeyS) moveForward -= 1;
        if (state.keys.KeyD) moveRight += 1;
        if (state.keys.KeyA) moveRight -= 1;

        const moveVec = new THREE.Vector3()
            .addScaledVector(forward, moveForward)
            .addScaledVector(right, moveRight);

        if (moveVec.lengthSq() > 0.0001) {
            moveVec.normalize();
            playerBody.velocity.x = moveVec.x * CONFIG.PLAYER_SPEED;
            playerBody.velocity.z = moveVec.z * CONFIG.PLAYER_SPEED;
        } else {
            playerBody.velocity.x = 0;
            playerBody.velocity.z = 0;
        }
    } else {
        /* [MODO ANTERIOR - 3ª PERSONA]
        if (state.keys.KeyA) state.playerYaw += CONFIG.TURN_SPEED * delta;
        if (state.keys.KeyD) state.playerYaw -= CONFIG.TURN_SPEED * delta;

        const forward = getPlayerForward();

        if (state.keys.KeyW) {
            playerBody.velocity.x = forward.x * CONFIG.PLAYER_SPEED;
            playerBody.velocity.z = forward.z * CONFIG.PLAYER_SPEED;
        } else {
            playerBody.velocity.x = 0;
            playerBody.velocity.z = 0;
        }
        */
    }
    // ================================

    refreshGroundedState();

    if (state.keys.Space && state.isGrounded && Math.abs(playerBody.velocity.y) < 0.35) {
        playerBody.velocity.y = CONFIG.JUMP_FORCE;
        state.isGrounded = false;
    }
}

export function updatePlayerTimersAndAnimation(delta) {
    if (state.attackWindowRemaining > 0) {
        state.attackWindowRemaining -= delta;
        if (state.attackWindowRemaining <= 0) {
            state.attackWindowRemaining = 0;
            state.activeAttack = null;
        }
    }

    if (state.attackCooldownRemaining > 0) {
        state.attackCooldownRemaining = Math.max(0, state.attackCooldownRemaining - delta);
    }

    const forward = getPlayerForward();
    if (state.attackWindowRemaining > 0) {
        attackSensorBody.position.set(
            playerBody.position.x + forward.x * CONFIG.ATTACK_FORWARD_OFFSET,
            playerBody.position.y,
            playerBody.position.z + forward.z * CONFIG.ATTACK_FORWARD_OFFSET
        );
    } else {
        attackSensorBody.position.set(0, -100, 0);
    }

    if (characterMesh) {
        characterMesh.position.set(
            playerBody.position.x,
            playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT,
            playerBody.position.z
        );
        characterMesh.rotation.y = state.playerYaw + Math.PI;
    }

    if (mixer) {
        mixer.update(delta);
    }

    if (state.gameOver) return;

    if (state.attackWindowRemaining > 0) {
        state.idleTimer = 0;
        return;
    }

    // === [CAMBIO 1ª PERSONA / VR] ===
    const isMoving = CONFIG.FIRST_PERSON
        ? (state.keys.KeyW || state.keys.KeyS || state.keys.KeyA || state.keys.KeyD)
        : state.keys.KeyW;
    // ================================

    if (isMoving) {
        state.idleTimer = 0;
        playAction("walk");
    } else {
        state.idleTimer += delta;
        if (state.idleTimer > 4.2 && actions.idle2) {
            playAction("idle2");
        } else {
            playAction("idle");
        }
    }
}
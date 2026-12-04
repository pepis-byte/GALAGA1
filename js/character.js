// js/character.js
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as CANNON from 'cannon-es';
import { CONFIG, ASSETS, GROUP } from './config.js';
import { state } from './state.js';
import { scene, renderer, camera } from './world.js';
import { physicsWorld } from './physics.js';
import { playJumpSound, playHitSound } from './audio.js';

export let playerBody = null;
export let attackSensorBody = null;
export let characterMesh = null;
export let mixer = null;

const actions = {};
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();

const COYOTE_TIME_MAX = 0.16;
let coyoteTimer = 0;
let activeRopeObstacle = null;
let ropeWobbleTimer = 0;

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
        characterMesh.visible = !CONFIG.FIRST_PERSON;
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
        characterMesh.visible = !CONFIG.FIRST_PERSON;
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
    if (renderer.xr && renderer.xr.isPresenting) {
        camera.getWorldDirection(forwardDirection);
        forwardDirection.y = 0;
        if (forwardDirection.lengthSq() > 0.0001) {
            return forwardDirection.normalize();
        }
    }

    forwardDirection.set(-Math.sin(state.playerYaw), 0, -Math.cos(state.playerYaw));
    return forwardDirection.normalize();
}

export function getPlayerRight() {
    const forward = getPlayerForward();
    rightDirection.set(-forward.z, 0, forward.x);
    return rightDirection.normalize();
}

function tryToggleInfoBlock() {
    const ib = state.infoBlock;
    if (!ib || !playerBody) return;

    const dx = ib.x - playerBody.position.x;
    const dz = ib.z - playerBody.position.z;
    const dy = Math.abs(ib.y - playerBody.position.y);
    const dist = Math.hypot(dx, dz);

    if (dist <= 3.6 && dy <= 2.4) {
        const forward = getPlayerForward();
        const dir = new THREE.Vector3(dx, 0, dz).normalize();
        if (dist < 0.8 || forward.dot(dir) >= 0.25) {
            state.infoPanelOpen = !state.infoPanelOpen;
            ib.bumpTimer = 0.25;
            playHitSound();
        }
    }
}

export function triggerAttack(type) {
    if (state.gameOver) return;
    if (state.attackCooldownRemaining > 0) return;

    state.activeAttack = type;
    state.attackWindowRemaining = CONFIG.ATTACK_ACTIVE_TIME;
    state.attackCooldownRemaining = CONFIG.ATTACK_COOLDOWN;
    state.attackSequenceId += 1;

    tryToggleInfoBlock();
    playAction(type === 1 ? "attack1" : "attack2", 0.08);
}

export function refreshGroundedState(delta = 0.016) {
    let hasPhysicsSupport = false;

    for (const contact of physicsWorld.contacts) {
        if (contact.bi !== playerBody && contact.bj !== playerBody) continue;
        const normalUp = contact.bj === playerBody ? contact.ni.y : -contact.ni.y;
        if (normalUp > 0.35) {
            hasPhysicsSupport = true;
            break;
        }
    }

    const feetY = playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT;
    const edgeMargin = CONFIG.PLAYER_RADIUS + 0.14;
    const verticalSettled = Math.abs(playerBody.velocity.y) < 1.35;

    const nearFloor = feetY <= 0.14 && verticalSettled;

    let standingObstacle = null;

    for (const obs of state.obstacles) {
        const topY = obs.body.position.y + obs.h / 2;
        if (Math.abs(feetY - topY) > 0.30 || !verticalSettled) {
            continue;
        }

        const dx = playerBody.position.x - obs.x;
        const dz = playerBody.position.z - obs.z;

        if (obs.shape === "cylinder") {
            if (Math.hypot(dx, dz) <= obs.r + edgeMargin) {
                standingObstacle = obs;
                break;
            }
            continue;
        }

        let localX = dx;
        let localZ = dz;
        if (obs.rotY) {
            const cos = Math.cos(-obs.rotY);
            const sin = Math.sin(-obs.rotY);
            localX = dx * cos - dz * sin;
            localZ = dx * sin + dz * cos;
        }

        const withinX = Math.abs(localX) <= obs.w / 2 + edgeMargin;
        const withinZ = Math.abs(localZ) <= obs.d / 2 + edgeMargin;
        if (withinX && withinZ) {
            standingObstacle = obs;
            break;
        }
    }

    activeRopeObstacle = standingObstacle?.isTightrope ? standingObstacle : null;
    state.onTightrope = Boolean(activeRopeObstacle);

    if (hasPhysicsSupport || nearFloor || standingObstacle) {
        state.isGrounded = true;
        coyoteTimer = COYOTE_TIME_MAX;
    } else {
        coyoteTimer = Math.max(0, coyoteTimer - delta);
        if (coyoteTimer <= 0 || playerBody.velocity.y > 1.25) {
            state.isGrounded = false;
        }
    }
}

function updateTightropeBalance(delta) {
    const isBalanceHeld = Boolean(state.keys.KeyE || state.vrBalancePressed);
    const justTapped = isBalanceHeld && !state.ropeBalancePrevHeld;
    state.ropeBalancePrevHeld = isBalanceHeld;

    if (!state.onTightrope || !activeRopeObstacle) {
        ropeWobbleTimer = 0;
        state.ropeBalance = THREE.MathUtils.damp(state.ropeBalance, 0, 9, delta);
        state.playerRoll = THREE.MathUtils.damp(state.playerRoll, 0, 9, delta);
        return;
    }

    ropeWobbleTimer += delta;

    if (ropeWobbleTimer >= 0.62) {
        ropeWobbleTimer = 0;
        state.ropeDriftDir *= -1;
        if (Math.abs(state.ropeBalance) < 0.25) {
            state.ropeBalance += state.ropeDriftDir * 0.24;
        }
    }

    const speedRatio =
        Math.hypot(playerBody.velocity.x, playerBody.velocity.z) / Math.max(1, CONFIG.PLAYER_SPEED);

    const driftRate = (1.36 + speedRatio * 1.15) * state.ropeDriftDir;
    state.ropeBalance += driftRate * delta;

    if (justTapped) {
        const sign = Math.sign(state.ropeBalance) || state.ropeDriftDir;
        state.ropeBalance -= sign * 0.19;

        if (Math.abs(state.ropeBalance) < 0.10) {
            state.ropeDriftDir *= -1;
            ropeWobbleTimer = 0;
        }
    }

    const wobbleWave = Math.sin(state.gameElapsed * 10.5) * 0.06 * Math.min(1, Math.abs(state.ropeBalance) + 0.25);
    const targetRoll = THREE.MathUtils.clamp(state.ropeBalance, -1, 1) * 0.50 + wobbleWave;
    state.playerRoll = THREE.MathUtils.damp(state.playerRoll, targetRoll, 16, delta);

    const rotY = activeRopeObstacle.rotY || 0;
    const perpX = -Math.sin(rotY);
    const perpZ = Math.cos(rotY);

    const absBal = Math.abs(state.ropeBalance);
    if (absBal > 0.18) {
        const slipPush = (absBal - 0.18) * 2.75 * Math.sign(state.ropeBalance);
        playerBody.velocity.x += perpX * slipPush;
        playerBody.velocity.z += perpZ * slipPush;
    }

    if (absBal >= 1.0) {
        const fallDir = Math.sign(state.ropeBalance) || 1;
        playerBody.velocity.x = perpX * fallDir * 5.4;
        playerBody.velocity.z = perpZ * fallDir * 5.4;
        playerBody.velocity.y = -1.9;
        state.ropeBalance = 0;
        state.onTightrope = false;
        activeRopeObstacle = null;
        state.isGrounded = false;
        coyoteTimer = 0;
    }
}

export function updatePlayerMovement(delta) {
    if (state.gameOver) {
        playerBody.velocity.x = 0;
        playerBody.velocity.z = 0;
        return;
    }

    if (CONFIG.FIRST_PERSON) {
        const forward = getPlayerForward();
        const right = getPlayerRight();

        let moveForward = state.vrMoveY || 0;
        let moveRight = state.vrMoveX || 0;

        if (state.keys.KeyW) moveForward += 1;
        if (state.keys.KeyS) moveForward -= 1;
        if (state.keys.KeyD) moveRight += 1;
        if (state.keys.KeyA) moveRight -= 1;

        moveForward = THREE.MathUtils.clamp(moveForward, -1, 1);
        moveRight = THREE.MathUtils.clamp(moveRight, -1, 1);

        const moveVec = new THREE.Vector3()
            .addScaledVector(forward, moveForward)
            .addScaledVector(right, moveRight);

        const speedMultiplier = state.onTightrope ? 0.52 : 1.0;

        if (moveVec.lengthSq() > 0.0001) {
            moveVec.normalize();
            playerBody.velocity.x = moveVec.x * CONFIG.PLAYER_SPEED * speedMultiplier;
            playerBody.velocity.z = moveVec.z * CONFIG.PLAYER_SPEED * speedMultiplier;
        } else {
            playerBody.velocity.x = 0;
            playerBody.velocity.z = 0;
        }
    }

    refreshGroundedState(delta);
    updateTightropeBalance(delta);

    const canJump = (state.isGrounded || coyoteTimer > 0) && playerBody.velocity.y <= 1.25;
    if ((state.keys.Space || state.vrJumpPressed) && canJump) {
        playerBody.velocity.y = CONFIG.JUMP_FORCE;
        state.isGrounded = false;
        state.onTightrope = false;
        activeRopeObstacle = null;
        coyoteTimer = 0;
        playJumpSound();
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

    const isMoving = CONFIG.FIRST_PERSON
        ? (
            state.keys.KeyW || state.keys.KeyS || state.keys.KeyA || state.keys.KeyD ||
            Math.abs(state.vrMoveX) > 0.08 || Math.abs(state.vrMoveY) > 0.08
        )
        : state.keys.KeyW;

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
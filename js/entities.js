// js/entities.js
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as CANNON from 'cannon-es';
import { CONFIG, ASSETS, GROUP } from './config.js';
import { state } from './state.js';
import { scene } from './world.js';
import { physicsWorld } from './physics.js';
import { playerBody, getPlayerForward } from './character.js';
import { createEnemySound, playHitSound } from './audio.js';

let spiderBaseModel = null;
let spiderWalkClip = null;
let spiderAttackClip = null;
let spiderDeathClip = null;

let ratBaseModel = null;
let ratBaseClip = null;

let pickupBaseModel = null;
let pickupBaseClip = null;
let pickupLoadPromise = null;

const SPIDER_YAW_OFFSET = 0;
const RAT_YAW_OFFSET = 0;

function isInsideSafeZone(x, z, extraMargin = 0) {
    if (!Array.isArray(state.safeZones) || state.safeZones.length === 0) return false;
    return state.safeZones.some(zone => Math.hypot(x - zone.x, z - zone.z) < zone.radius + extraMargin);
}

function normalizeFBXModel(fbx, targetSize, alignFeetToZero = true) {
    fbx.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(fbx);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
    fbx.scale.multiplyScalar(targetSize / maxDim);
    fbx.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(fbx);
    const center = scaledBox.getCenter(new THREE.Vector3());

    if (alignFeetToZero) {
        fbx.position.x -= center.x;
        fbx.position.z -= center.z;
        fbx.position.y -= scaledBox.min.y;
    } else {
        fbx.position.sub(center);
    }
}

export async function loadEnemyAssets() {
    const fbxLoader = new FBXLoader();
    const texLoader = new THREE.TextureLoader();

    const loadSpiderPromise = (async () => {
        const spiderCfg = ASSETS.enemySpider;
        if (!spiderCfg?.walk) return;

        try {
            const [walkFbx, attackFbx, deathFbx] = await Promise.all([
                fbxLoader.loadAsync(spiderCfg.walk),
                spiderCfg.attack ? fbxLoader.loadAsync(spiderCfg.attack).catch(() => null) : null,
                spiderCfg.death ? fbxLoader.loadAsync(spiderCfg.death).catch(() => null) : null
            ]);

            normalizeFBXModel(walkFbx, 1.75, true);

            walkFbx.traverse(child => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.frustumCulled = false;
                }
            });

            spiderBaseModel = walkFbx;
            if (walkFbx.animations?.length > 0) {
                spiderWalkClip = walkFbx.animations[0];
            }
            if (attackFbx?.animations?.length > 0) {
                spiderAttackClip = attackFbx.animations[0];
            }
            if (deathFbx?.animations?.length > 0) {
                spiderDeathClip = deathFbx.animations[0];
            }
        } catch (error) {
            console.warn('No se pudo cargar SPIDER_WALK_FAST.fbx, usará respaldo:', error);
            spiderBaseModel = null;
        }
    })();

    const loadRatPromise = (async () => {
        const ratCfg = ASSETS.enemyRat;
        if (!ratCfg?.model) return;
        try {
            const [fbx, colTex, nrmTex, roughTex] = await Promise.all([
                fbxLoader.loadAsync(ratCfg.model),
                ratCfg.colorMap ? texLoader.loadAsync(ratCfg.colorMap).catch(() => null) : null,
                ratCfg.normalMap ? texLoader.loadAsync(ratCfg.normalMap).catch(() => null) : null,
                ratCfg.roughnessMap ? texLoader.loadAsync(ratCfg.roughnessMap).catch(() => null) : null
            ]);

            if (colTex) colTex.colorSpace = THREE.SRGBColorSpace;

            const ratMat = new THREE.MeshStandardMaterial({
                map: colTex || null,
                normalMap: nrmTex || null,
                roughnessMap: roughTex || null,
                roughness: roughTex ? 1.0 : 0.75,
                metalness: 0.05
            });

            normalizeFBXModel(fbx, 1.65, true);

            fbx.traverse(child => {
                if (child.isMesh) {
                    if (colTex || nrmTex || roughTex) {
                        child.material = ratMat;
                    }
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.frustumCulled = false;
                }
            });

            ratBaseModel = fbx;
            if (fbx.animations?.length > 0) {
                ratBaseClip = fbx.animations[0];
            }
        } catch (error) {
            console.warn('No se pudo cargar RAT.fbx, usará respaldo:', error);
            ratBaseModel = null;
        }
    })();

    await Promise.all([loadSpiderPromise, loadRatPromise]);
}

export function loadPickupAssets() {
    if (pickupLoadPromise) return pickupLoadPromise;

    const cfg = ASSETS.avocado;
    if (!cfg?.model) return Promise.resolve();

    const transparentPixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
        if (url.startsWith('file://') || /^[a-zA-Z]:[\\/]/.test(url)) {
            return transparentPixel;
        }
        return url;
    });

    const fbxLoader = new FBXLoader(manager);
    const texLoader = new THREE.TextureLoader();
    const exrLoader = new EXRLoader();

    const loadWithFallback = async (loader, relPath, isColor = false) => {
        if (!relPath) return null;
        const fileName = relPath.split('/').pop();
        const candidates = [
            relPath,
            `./assets/objects/textures/avocado/${fileName}`,
            `./assets/objects/textures/${fileName}`,
            `./assets/textures/avocado/textures/${fileName}`
        ];

        for (const candidate of candidates) {
            try {
                const fullUrl = new URL(candidate, window.location.href).href;
                const tex = await loader.loadAsync(fullUrl);
                if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                tex.needsUpdate = true;
                return tex;
            } catch {}
        }
        return null;
    };

    pickupLoadPromise = (async () => {
        try {
            const [fbx, diffTex, roughTex, normalTex] = await Promise.all([
                fbxLoader.loadAsync(new URL(cfg.model, window.location.href).href),
                loadWithFallback(texLoader, cfg.colorMap, true),
                loadWithFallback(texLoader, cfg.roughnessMap, false),
                loadWithFallback(exrLoader, cfg.normalMap, false)
            ]);

            const avocadoMat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: diffTex || null,
                roughnessMap: roughTex || null,
                normalMap: normalTex || null,
                normalScale: new THREE.Vector2(1, 1),
                roughness: roughTex ? 1.0 : 0.65,
                metalness: 0.0,
                vertexColors: false
            });

            normalizeFBXModel(fbx, 1.05, false);

            fbx.traverse(child => {
                if (!child.isMesh) return;
                if (child.geometry?.attributes?.color) {
                    child.geometry.deleteAttribute('color');
                }
                child.material = Array.isArray(child.material)
                    ? child.material.map(() => avocadoMat)
                    : avocadoMat;
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false;
            });

            pickupBaseModel = fbx;
            if (fbx.animations && fbx.animations.length > 0) {
                pickupBaseClip = fbx.animations[0];
            }

            for (const pickup of state.pickups) {
                if (!pickup.isCustomModel && pickup.group && pickup.itemNode) {
                    pickup.group.remove(pickup.itemNode);
                    const newItemNode = SkeletonUtils.clone(pickupBaseModel);
                    newItemNode.position.y = 1.1;
                    pickup.group.add(newItemNode);
                    pickup.itemNode = newItemNode;
                    pickup.isCustomModel = true;

                    if (pickupBaseClip) {
                        const mixer = new THREE.AnimationMixer(newItemNode);
                        const action = mixer.clipAction(pickupBaseClip);
                        action.setLoop(THREE.LoopRepeat, Infinity);
                        action.play();
                        pickup.mixer = mixer;
                    }
                }
            }
        } catch (error) {
            console.warn('No se pudo cargar avocado.fbx, se usará cristal verde de respaldo:', error);
            pickupBaseModel = null;
        }
    })();

    return pickupLoadPromise;
}
loadPickupAssets();

function disposeEnemySound(enemy) {
    if (!enemy?.sound) return;
    try {
        if (enemy.sound.isPlaying) enemy.sound.stop();
        enemy.sound.disconnect();
    } catch {}
    enemy.sound = null;
}

export function clearAllEntities() {
    for (const enemy of [...state.enemies]) {
        disposeEnemySound(enemy);
        physicsWorld.removeBody(enemy.body);
        physicsWorld.removeBody(enemy.sensorBody);
        scene.remove(enemy.mesh);
    }
    state.enemies = [];
    state.enemyByBody.clear();

    for (const pickup of [...state.pickups]) {
        physicsWorld.removeBody(pickup.body);
        scene.remove(pickup.group);
    }
    state.pickups = [];
}

function createEnemyVisual(type) {
    const group = new THREE.Group();
    let mixer = null;
    const actions = {};

    const isSpider = type === 1;
    const baseModel = isSpider ? spiderBaseModel : ratBaseModel;
    const yawOffset = isSpider ? SPIDER_YAW_OFFSET : RAT_YAW_OFFSET;
    const ringColor = isSpider ? 0xe74747 : 0x4e83ed;

    if (baseModel) {
        const modelClone = SkeletonUtils.clone(baseModel);
        group.add(modelClone);

        const indicator = new THREE.Mesh(
            new THREE.RingGeometry(0.65, 0.82, 24),
            new THREE.MeshBasicMaterial({
                color: ringColor,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.8
            })
        );
        indicator.rotation.x = -Math.PI / 2;
        indicator.position.y = 0.03;
        group.add(indicator);

        mixer = new THREE.AnimationMixer(modelClone);

        if (isSpider) {
            if (spiderWalkClip) {
                const walkAct = mixer.clipAction(spiderWalkClip);
                walkAct.setLoop(THREE.LoopRepeat, Infinity);
                walkAct.time = Math.random() * spiderWalkClip.duration;
                walkAct.play();
                actions.walk = walkAct;
            }
            if (spiderAttackClip) {
                const atkAct = mixer.clipAction(spiderAttackClip);
                atkAct.setLoop(THREE.LoopOnce, 1);
                atkAct.clampWhenFinished = true;
                actions.attack = atkAct;
            }
            if (spiderDeathClip) {
                const deathAct = mixer.clipAction(spiderDeathClip);
                deathAct.setLoop(THREE.LoopOnce, 1);
                deathAct.clampWhenFinished = true;
                actions.death = deathAct;
            }
        } else if (ratBaseClip) {
            const walkAct = mixer.clipAction(ratBaseClip);
            walkAct.setLoop(THREE.LoopRepeat, Infinity);
            walkAct.time = Math.random() * ratBaseClip.duration;
            walkAct.play();
            actions.walk = walkAct;
        }

        scene.add(group);
        return {
            group,
            mixer,
            actions,
            currentAction: actions.walk ? 'walk' : null,
            isCustomModel: true,
            yawOffset
        };
    }

    const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.85, 1),
        new THREE.MeshStandardMaterial({
            color: ringColor,
            roughness: 0.55,
            metalness: 0.1,
            emissive: ringColor,
            emissiveIntensity: 0.12
        })
    );
    core.position.y = 0.85;
    core.castShadow = true;
    group.add(core);

    const eyeMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.5
    });

    for (let i = 0; i < 2; i++) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), eyeMaterial);
        eye.position.set(i === 0 ? -0.25 : 0.25, 1.02, -0.69);
        group.add(eye);
    }

    scene.add(group);
    return {
        group,
        mixer: null,
        actions: {},
        currentAction: null,
        isCustomModel: false,
        yawOffset: 0
    };
}

function playEnemyAction(enemy, actionName, fadeTime = 0.12) {
    const nextAction = enemy.actions?.[actionName];
    if (!nextAction) return;
    if (enemy.currentAction === actionName && nextAction.isRunning()) return;

    const prevAction = enemy.actions?.[enemy.currentAction];
    nextAction.reset();
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
        prevAction.crossFadeTo(nextAction, fadeTime, true);
    }
    enemy.currentAction = actionName;
}

export function createEnemy(type, x, z) {
    const visual = createEnemyVisual(type);
    const sound = createEnemySound(type, visual.group);

    const body = new CANNON.Body({
        mass: 1.6,
        position: new CANNON.Vec3(x, 0.9, z),
        fixedRotation: true,
        linearDamping: 0.08,
        angularDamping: 1,
        allowSleep: false,
        collisionFilterGroup: GROUP.ENEMY,
        collisionFilterMask:
            GROUP.PLAYER |
            GROUP.ENEMY |
            GROUP.OBSTACLE |
            GROUP.FLOOR |
            GROUP.WALL
    });
    body.addShape(new CANNON.Sphere(0.85));
    body.linearFactor.set(1, 1, 1);
    body.angularFactor.set(0, 0, 0);
    physicsWorld.addBody(body);

    const isSpider = type === 1;
    const maxHp = isSpider ? (CONFIG.SPIDER_MAX_HITS || 3) : 1;

    const enemy = {
        type,
        isSpider,
        hp: maxHp,
        maxHp,
        mesh: visual.group,
        mixer: visual.mixer,
        actions: visual.actions,
        currentAction: visual.currentAction,
        isCustomModel: visual.isCustomModel,
        yawOffset: visual.yawOffset,
        sound,
        soundTimer: Math.random() * 5.0,
        body,
        sensorBody: null,
        touchingPlayer: false,
        inAttackArea: false,
        damageCooldown: 0,
        isAttacking: false,
        attackTimer: 0,
        repelled: false,
        repelTimer: 0,
        lastAttackId: -1
    };

    const sensorBody = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        isTrigger: true,
        position: new CANNON.Vec3(x, 0.9, z),
        collisionFilterGroup: GROUP.ENEMY_SENSOR,
        collisionFilterMask: GROUP.PLAYER | GROUP.ATTACK_SENSOR
    });
    sensorBody.addShape(new CANNON.Sphere(CONFIG.DAMAGE_RADIUS));

    enemy.sensorBody = sensorBody;
    physicsWorld.addBody(sensorBody);

    state.enemyByBody.set(body, enemy);
    state.enemyByBody.set(sensorBody, enemy);
    state.enemies.push(enemy);
    return enemy;
}

function getEnemySpawnPosition(level) {
    const halfW = level.roomSize.width / 2 - 5;
    const halfD = level.roomSize.depth / 2 - 5;

    let x = 0;
    let z = 0;

    for (let attempt = 0; attempt < 30; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const distance =
            CONFIG.ENEMY_DISTANCE_MIN +
            Math.random() * (CONFIG.ENEMY_DISTANCE_MAX - CONFIG.ENEMY_DISTANCE_MIN);

        x = THREE.MathUtils.clamp(playerBody.position.x + Math.cos(angle) * distance, -halfW, halfW);
        z = THREE.MathUtils.clamp(playerBody.position.z + Math.sin(angle) * distance, -halfD, halfD);

        const farFromPlayer = Math.hypot(x - playerBody.position.x, z - playerBody.position.z) > 10;
        const outsideSafeZone = !isInsideSafeZone(x, z, 2.5);
        const notInsideObstacle = !state.obstacles.some(obs => {
            if (obs.shape === 'cylinder') {
                return Math.hypot(x - obs.x, z - obs.z) < obs.r + 1.5;
            }
            return Math.abs(x - obs.x) < obs.w / 2 + 1.5 && Math.abs(z - obs.z) < obs.d / 2 + 1.5;
        });

        if (farFromPlayer && outsideSafeZone && notInsideObstacle) break;
    }

    return { x, z };
}

export function spawnEnemy(level, type = Math.random() < 0.5 ? 1 : 2) {
    const position = getEnemySpawnPosition(level);
    createEnemy(type, position.x, position.z);
}

export function createLevelEnemies(level) {
    for (let i = 0; i < level.enemyConfig.initial; i++) {
        spawnEnemy(level, i % 2 === 0 ? 1 : 2);
    }
}

export function updateEnemyAI(delta, level) {
    if (state.gameOver) return;

    const speedIncrease = Math.min(
        CONFIG.ENEMY_MAX_EXTRA_SPEED,
        state.gameElapsed * CONFIG.ENEMY_SPEED_INCREASE
    );
    const enemySpeed = level.enemyConfig.baseSpeed + speedIncrease;
    const animSpeedFactor = enemySpeed / Math.max(1, level.enemyConfig.baseSpeed);
    const playerInSafeZone = isInsideSafeZone(playerBody.position.x, playerBody.position.z, 0);

    for (const enemy of state.enemies) {
        if (enemy.mixer) {
            const factor = (enemy.repelled || enemy.isAttacking) ? 1.0 : animSpeedFactor;
            enemy.mixer.update(delta * factor);
        }

        if (enemy.repelled) continue;

        // Barrera de exclusión: impide que los enemigos entren al área segura del bloque "?"
        let blockedBySafeZone = false;
        for (const zone of state.safeZones) {
            const zdx = enemy.body.position.x - zone.x;
            const zdz = enemy.body.position.z - zone.z;
            const zdist = Math.hypot(zdx, zdz) || 0.01;
            if (zdist < zone.radius) {
                enemy.body.position.x = zone.x + (zdx / zdist) * (zone.radius + 0.15);
                enemy.body.position.z = zone.z + (zdz / zdist) * (zone.radius + 0.15);
                enemy.body.velocity.x = (zdx / zdist) * enemySpeed * 0.6;
                enemy.body.velocity.z = (zdz / zdist) * enemySpeed * 0.6;
                blockedBySafeZone = true;
                break;
            }
        }
        if (blockedBySafeZone) continue;

        const dx = playerBody.position.x - enemy.body.position.x;
        const dy = playerBody.position.y - enemy.body.position.y;
        const dz = playerBody.position.z - enemy.body.position.z;
        const distance = Math.hypot(dx, dz);

        if (enemy.sound && enemy.sound.buffer) {
            const dist3D = Math.hypot(dx, dy, dz);
            const proximity = THREE.MathUtils.clamp((dist3D - 2.5) / 19.5, 0, 1);
            const targetInterval = 1.1 + proximity * 3.9;

            if (enemy.soundTimer > targetInterval) {
                enemy.soundTimer = targetInterval;
            }

            enemy.soundTimer -= delta;
            if (enemy.soundTimer <= 0) {
                if (!enemy.sound.isPlaying) {
                    try {
                        enemy.sound.play();
                    } catch {}
                }
                enemy.soundTimer = targetInterval;
            }
        }

        if (distance < 0.01) continue;

        // Si el jugador está leyendo en la zona segura, los enemigos patrullan fuera sin acercarse
        if (playerInSafeZone) {
            enemy.body.velocity.x = (-dz / distance) * (enemySpeed * 0.45);
            enemy.body.velocity.z = (dx / distance) * (enemySpeed * 0.45);
            continue;
        }

        if (enemy.isSpider && enemy.isAttacking) {
            enemy.body.velocity.x = 0;
            enemy.body.velocity.z = 0;
        } else {
            enemy.body.velocity.x = (dx / distance) * enemySpeed;
            enemy.body.velocity.z = (dz / distance) * enemySpeed;
        }

        if (enemy.isCustomModel) {
            const targetYaw = Math.atan2(dx, dz) + (enemy.yawOffset || 0);
            let diff = targetYaw - enemy.mesh.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            enemy.mesh.rotation.y += diff * Math.min(1, delta * 10);
        }
    }
}

function isEnemyInsideFront180(enemy) {
    const forward = getPlayerForward();
    const direction = new THREE.Vector3(
        enemy.body.position.x - playerBody.position.x,
        0,
        enemy.body.position.z - playerBody.position.z
    );
    if (direction.lengthSq() < 0.0001) return true;
    direction.normalize();
    return forward.dot(direction) >= -0.15;
}

function repelEnemy(enemy) {
    if (enemy.repelled) return;

    enemy.repelled = true;
    enemy.isAttacking = false;
    disposeEnemySound(enemy);

    const direction = new CANNON.Vec3(
        enemy.body.position.x - playerBody.position.x,
        0,
        enemy.body.position.z - playerBody.position.z
    );

    if (direction.lengthSquared() < 0.0001) {
        const forward = getPlayerForward();
        direction.set(forward.x, 0, forward.z);
    } else {
        direction.normalize();
    }

    if (enemy.isSpider && enemy.actions?.death) {
        enemy.body.velocity.set(0, 0, 0);
        enemy.body.applyImpulse(
            new CANNON.Vec3(direction.x * 7, 1.5, direction.z * 7),
            new CANNON.Vec3(0, 0, 0)
        );
        playEnemyAction(enemy, 'death', 0.08);
        const clipDuration = enemy.actions.death.getClip()?.duration || 1.1;
        enemy.repelDuration = Math.max(0.8, clipDuration);
        enemy.repelTimer = enemy.repelDuration;
    } else {
        enemy.repelDuration = CONFIG.REPULSION_DURATION;
        enemy.repelTimer = enemy.repelDuration;
        enemy.body.applyImpulse(
            new CANNON.Vec3(
                direction.x * CONFIG.REPULSION_IMPULSE,
                4,
                direction.z * CONFIG.REPULSION_IMPULSE
            ),
            new CANNON.Vec3(0, 0, 0)
        );
    }

    physicsWorld.removeBody(enemy.sensorBody);
    enemy.damageCooldown = 0;
}

function hitEnemy(enemy) {
    if (enemy.repelled) return;

    playHitSound();
    enemy.hp -= 1;

    if (enemy.hp > 0) {
        const dir = new CANNON.Vec3(
            enemy.body.position.x - playerBody.position.x,
            0,
            enemy.body.position.z - playerBody.position.z
        );
        if (dir.lengthSquared() < 0.0001) {
            const forward = getPlayerForward();
            dir.set(forward.x, 0, forward.z);
        } else {
            dir.normalize();
        }
        enemy.body.applyImpulse(
            new CANNON.Vec3(dir.x * 8.5, 2.2, dir.z * 8.5),
            new CANNON.Vec3(0, 0, 0)
        );
        return;
    }

    repelEnemy(enemy);
}

export function processAttackHits() {
    if (state.attackWindowRemaining <= 0 || state.activeAttack === null) return;

    const rangeSq = CONFIG.ATTACK_RANGE ** 2;

    for (const enemy of state.enemies) {
        if (enemy.repelled) continue;
        if (enemy.type !== state.activeAttack) continue;
        if (!isEnemyInsideFront180(enemy)) continue;

        const dx = enemy.body.position.x - playerBody.position.x;
        const dz = enemy.body.position.z - playerBody.position.z;
        const dy = Math.abs(enemy.body.position.y - playerBody.position.y);

        if (dx * dx + dz * dz > rangeSq || dy > 1.8) continue;
        if (enemy.lastAttackId === state.attackSequenceId) continue;

        enemy.lastAttackId = state.attackSequenceId;
        hitEnemy(enemy);
    }
}

function removeEnemy(enemy) {
    if (!enemy) return;
    disposeEnemySound(enemy);
    physicsWorld.removeBody(enemy.body);
    physicsWorld.removeBody(enemy.sensorBody);
    scene.remove(enemy.mesh);
    state.enemyByBody.delete(enemy.body);
    state.enemyByBody.delete(enemy.sensorBody);

    const index = state.enemies.indexOf(enemy);
    if (index !== -1) state.enemies.splice(index, 1);
}

export function updateRepelledEnemies(delta) {
    for (const enemy of [...state.enemies]) {
        if (!enemy.repelled) continue;
        enemy.repelTimer -= delta;

        const total = enemy.repelDuration || CONFIG.REPULSION_DURATION;
        const progress = THREE.MathUtils.clamp(enemy.repelTimer / total, 0, 1);

        if (enemy.isSpider && enemy.actions?.death) {
            const scale = progress > 0.25 ? 1 : progress / 0.25;
            enemy.mesh.scale.setScalar(scale);
        } else {
            enemy.mesh.scale.setScalar(progress);
        }

        if (enemy.repelTimer <= 0) {
            removeEnemy(enemy);
        }
    }
}

export function updateEnemyDamage(delta, onDamage) {
    if (state.gameOver) return;
    if (isInsideSafeZone(playerBody.position.x, playerBody.position.z, 0)) return;

    const effectiveRadius = CONFIG.DAMAGE_RADIUS + 0.55;
    const damageRadiusSq = effectiveRadius ** 2;

    for (const enemy of state.enemies) {
        if (enemy.repelled) continue;

        const dx = enemy.body.position.x - playerBody.position.x;
        const dz = enemy.body.position.z - playerBody.position.z;
        const dy = Math.abs(enemy.body.position.y - playerBody.position.y);
        const distSq = dx * dx + dz * dz;
        const inRange = distSq <= damageRadiusSq && dy <= 1.8;

        if (enemy.isSpider) {
            if (enemy.isAttacking) {
                enemy.attackTimer -= delta;
                if (enemy.attackTimer <= 0) {
                    enemy.isAttacking = false;
                    if (inRange) {
                        onDamage(-(CONFIG.SPIDER_ATTACK_DAMAGE || 30));
                    }
                    if (inRange) {
                        enemy.isAttacking = true;
                        const atkDuration = enemy.actions?.attack?.getClip()?.duration || 0.9;
                        enemy.attackTimer = atkDuration;
                        playEnemyAction(enemy, 'attack', 0.08);
                    } else {
                        playEnemyAction(enemy, 'walk', 0.12);
                    }
                }
            } else if (inRange) {
                enemy.isAttacking = true;
                const atkDuration = enemy.actions?.attack?.getClip()?.duration || 0.9;
                enemy.attackTimer = atkDuration;
                playEnemyAction(enemy, 'attack', 0.08);
            } else if (enemy.currentAction !== 'walk') {
                playEnemyAction(enemy, 'walk', 0.12);
            }
            continue;
        }

        if (!inRange) {
            enemy.damageCooldown = Math.max(0, enemy.damageCooldown - delta);
            continue;
        }

        enemy.damageCooldown -= delta;
        if (enemy.damageCooldown <= 0) {
            onDamage(-CONFIG.DAMAGE_PERCENT);
            enemy.damageCooldown = CONFIG.DAMAGE_INTERVAL;
        }
    }
}

export function updateEnemySpawning(delta, level) {
    if (state.gameOver) return;
    state.enemySpawnTimer -= delta;

    const activeEnemyCount = state.enemies.filter(enemy => !enemy.repelled).length;
    const allowedEnemies = Math.min(
        level.enemyConfig.max,
        level.enemyConfig.initial + Math.floor(state.gameElapsed / 25)
    );

    if (activeEnemyCount < allowedEnemies && state.enemySpawnTimer <= 0) {
        spawnEnemy(level);
        state.enemySpawnTimer = Math.max(
            CONFIG.ENEMY_MIN_SPAWN_INTERVAL,
            level.enemyConfig.spawnInterval - state.gameElapsed * 0.025
        );
    }
}

function createPickupVisual() {
    const group = new THREE.Group();
    let itemNode = null;
    let mixer = null;
    let isCustomModel = false;

    if (pickupBaseModel) {
        itemNode = SkeletonUtils.clone(pickupBaseModel);
        itemNode.position.y = 1.1;
        group.add(itemNode);
        isCustomModel = true;

        if (pickupBaseClip) {
            mixer = new THREE.AnimationMixer(itemNode);
            const action = mixer.clipAction(pickupBaseClip);
            action.setLoop(THREE.LoopRepeat, Infinity);
            action.play();
        }
    } else {
        itemNode = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.8),
            new THREE.MeshStandardMaterial({
                color: 0x5cff8a,
                emissive: 0x20ff62,
                emissiveIntensity: 1.1,
                metalness: 0.2,
                roughness: 0.3
            })
        );
        itemNode.position.y = 1.1;
        itemNode.castShadow = true;
        group.add(itemNode);
    }

    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.07, 8, 24),
        new THREE.MeshStandardMaterial({
            color: 0x8affad,
            emissive: 0x29ff68,
            emissiveIntensity: 0.85
        })
    );
    ring.position.y = 0.35;
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    scene.add(group);
    return { group, itemNode, ring, mixer, isCustomModel };
}

export function createHealthPickup(x, y, z) {
    const visual = createPickupVisual();
    visual.group.position.set(x, y, z);

    const body = new CANNON.Body({
        mass: 0,
        isTrigger: true,
        collisionFilterGroup: GROUP.PICKUP,
        collisionFilterMask: GROUP.PLAYER,
        position: new CANNON.Vec3(x, y + 1.0, z)
    });
    body.addShape(new CANNON.Sphere(CONFIG.PICKUP_RADIUS));

    const pickup = {
        group: visual.group,
        itemNode: visual.itemNode,
        ring: visual.ring,
        mixer: visual.mixer,
        isCustomModel: visual.isCustomModel,
        body,
        baseY: y,
        touching: false,
        progress: 0,
        nextHeal: CONFIG.HEAL_INTERVAL,
        consumed: false
    };

    physicsWorld.addBody(body);
    state.pickups.push(pickup);
}

export function createLevelPickups(level) {
    for (const p of level.pickups) {
        createHealthPickup(p.x, p.y, p.z);
    }
}

function removePickup(pickup) {
    physicsWorld.removeBody(pickup.body);
    scene.remove(pickup.group);
    const index = state.pickups.indexOf(pickup);
    if (index !== -1) state.pickups.splice(index, 1);
}

export function updatePickups(delta, onHeal) {
    const pickupRadiusSq = CONFIG.PICKUP_RADIUS ** 2;

    for (const pickup of [...state.pickups]) {
        if (pickup.consumed) continue;

        if (pickup.mixer) {
            pickup.mixer.update(delta);
        }

        pickup.itemNode.rotation.y += delta * 1.6;
        pickup.itemNode.position.y = 1.1 + Math.sin(state.gameElapsed * 3 + pickup.body.position.x) * 0.14;
        pickup.ring.rotation.z += delta * 0.8;

        const dx = playerBody.position.x - pickup.body.position.x;
        const dz = playerBody.position.z - pickup.body.position.z;
        const dy = Math.abs(playerBody.position.y - pickup.body.position.y);

        if (dx * dx + dz * dz <= pickupRadiusSq && dy < 2.2) {
            pickup.progress += delta;

            while (
                pickup.progress >= pickup.nextHeal &&
                pickup.nextHeal <= CONFIG.HEAL_TOTAL_TIME
            ) {
                onHeal(CONFIG.HEAL_PERCENT);
                pickup.nextHeal += CONFIG.HEAL_INTERVAL;
            }

            if (pickup.progress >= CONFIG.HEAL_TOTAL_TIME) {
                pickup.consumed = true;
                removePickup(pickup);
            }
        }
    }
}
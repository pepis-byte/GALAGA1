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
import { createEnemySound } from './audio.js';

let catBaseModel = null;
let catBaseClip = null;

let ratBaseModel = null;
let ratBaseClip = null;

let pickupBaseModel = null;
let pickupBaseClip = null;
let pickupLoadPromise = null;

const CAT_YAW_OFFSET = 0;
const RAT_YAW_OFFSET = 0;

const CAT_ASSET_PATHS = {
    model: 'assets/enemy/rat2/source/macdonald cat.fbx',
    colorMap: 'assets/enemy/rat2/textures/psx_texture_processed(7).png',
    aoMap: 'assets/enemy/rat2/textures/internal_ground_ao_texture.jpeg'
};

const RAT_ASSET_PATHS = {
    model: ASSETS.enemyRat?.model || 'assets/enemy/rat/source/RAT.fbx',
    colorMap: ASSETS.enemyRat?.colorMap || '',
    normalMap: ASSETS.enemyRat?.normalMap || '',
    roughnessMap: ASSETS.enemyRat?.roughnessMap || ''
};

const PICKUP_ASSET_PATHS = {
    model: ASSETS.healthPickupModel || 'assets/objects/avocado.fbx',
    colorMap: 'assets/objects/textures/food_avocado_01_diff_2k.jpg',
    roughnessMap: 'assets/objects/textures/food_avocado_01_rough_2k.jpg',
    normalMap: 'assets/objects/textures/food_avocado_01_nor_gl_2k.exr'
};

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

    const loadCatPromise = (async () => {
        try {
            const [fbx, colTex, aoTex] = await Promise.all([
                fbxLoader.loadAsync(CAT_ASSET_PATHS.model),
                texLoader.loadAsync(CAT_ASSET_PATHS.colorMap).catch(() => null),
                texLoader.loadAsync(CAT_ASSET_PATHS.aoMap).catch(() => null)
            ]);

            if (colTex) colTex.colorSpace = THREE.SRGBColorSpace;

            const catMat = new THREE.MeshStandardMaterial({
                map: colTex || null,
                aoMap: aoTex || null,
                aoMapIntensity: aoTex ? 0.85 : 0,
                roughness: 0.75,
                metalness: 0.05
            });

            normalizeFBXModel(fbx, 1.65, true);

            fbx.traverse(child => {
                if (child.isMesh) {
                    if (aoTex && child.geometry?.attributes?.uv && !child.geometry.attributes.uv1) {
                        child.geometry.setAttribute('uv1', child.geometry.attributes.uv);
                    }
                    if (colTex || aoTex) {
                        child.material = catMat;
                    }
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.frustumCulled = false;
                }
            });

            catBaseModel = fbx;
            if (fbx.animations && fbx.animations.length > 0) {
                catBaseClip = fbx.animations[0];
            }
        } catch (error) {
            console.warn('No se pudo cargar macdonald cat.fbx, usará respaldo:', error);
            catBaseModel = null;
        }
    })();

    const loadRatPromise = (async () => {
        if (!RAT_ASSET_PATHS.model) return;
        try {
            const [fbx, colTex, nrmTex, roughTex] = await Promise.all([
                fbxLoader.loadAsync(RAT_ASSET_PATHS.model),
                RAT_ASSET_PATHS.colorMap ? texLoader.loadAsync(RAT_ASSET_PATHS.colorMap).catch(() => null) : null,
                RAT_ASSET_PATHS.normalMap ? texLoader.loadAsync(RAT_ASSET_PATHS.normalMap).catch(() => null) : null,
                RAT_ASSET_PATHS.roughnessMap ? texLoader.loadAsync(RAT_ASSET_PATHS.roughnessMap).catch(() => null) : null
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
            if (fbx.animations && fbx.animations.length > 0) {
                ratBaseClip = fbx.animations[0];
            }
        } catch (error) {
            console.warn('No se pudo cargar RAT.fbx, usará esfera azul de respaldo:', error);
            ratBaseModel = null;
        }
    })();

    await Promise.all([loadCatPromise, loadRatPromise]);
}

export function loadPickupAssets() {
    if (pickupLoadPromise) return pickupLoadPromise;

    const fbxLoader = new FBXLoader();
    const texLoader = new THREE.TextureLoader();
    const exrLoader = new EXRLoader();

    pickupLoadPromise = (async () => {
        try {
            const [fbx, diffTex, roughTex, normalTex] = await Promise.all([
                fbxLoader.loadAsync(PICKUP_ASSET_PATHS.model),
                texLoader.loadAsync(PICKUP_ASSET_PATHS.colorMap).catch(() => null),
                texLoader.loadAsync(PICKUP_ASSET_PATHS.roughnessMap).catch(() => null),
                exrLoader.loadAsync(PICKUP_ASSET_PATHS.normalMap).catch(() => null)
            ]);

            if (diffTex) {
                diffTex.colorSpace = THREE.SRGBColorSpace;
            }

            const avocadoMat = new THREE.MeshStandardMaterial({
                map: diffTex || null,
                roughnessMap: roughTex || null,
                normalMap: normalTex || null,
                normalScale: new THREE.Vector2(1, 1),
                roughness: roughTex ? 1.0 : 0.65,
                metalness: 0.0
            });

            normalizeFBXModel(fbx, 1.05, false);

            fbx.traverse(child => {
                if (child.isMesh) {
                    if (diffTex || roughTex || normalTex) {
                        child.material = avocadoMat;
                    }
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.frustumCulled = false;
                }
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

    const baseModel = type === 1 ? catBaseModel : ratBaseModel;
    const baseClip = type === 1 ? catBaseClip : ratBaseClip;
    const yawOffset = type === 1 ? CAT_YAW_OFFSET : RAT_YAW_OFFSET;
    const ringColor = type === 1 ? 0xe74747 : 0x4e83ed;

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

        if (baseClip) {
            mixer = new THREE.AnimationMixer(modelClone);
            const action = mixer.clipAction(baseClip);
            action.setLoop(THREE.LoopRepeat, Infinity);
            action.time = Math.random() * baseClip.duration;
            action.play();
        }

        scene.add(group);
        return { group, mixer, isCustomModel: true, yawOffset };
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
    return { group, mixer: null, isCustomModel: false, yawOffset: 0 };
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

    const enemy = {
        type,
        mesh: visual.group,
        mixer: visual.mixer,
        isCustomModel: visual.isCustomModel,
        yawOffset: visual.yawOffset,
        sound,
        // Desfase inicial aleatorio entre 0 y 5s para que no suenen todos al unísono
        soundTimer: Math.random() * 5.0,
        body,
        sensorBody: null,
        touchingPlayer: false,
        inAttackArea: false,
        damageCooldown: 0,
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

    for (let attempt = 0; attempt < 25; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const distance =
            CONFIG.ENEMY_DISTANCE_MIN +
            Math.random() * (CONFIG.ENEMY_DISTANCE_MAX - CONFIG.ENEMY_DISTANCE_MIN);

        x = THREE.MathUtils.clamp(playerBody.position.x + Math.cos(angle) * distance, -halfW, halfW);
        z = THREE.MathUtils.clamp(playerBody.position.z + Math.sin(angle) * distance, -halfD, halfD);

        const farFromPlayer = Math.hypot(x - playerBody.position.x, z - playerBody.position.z) > 10;
        const notInsideObstacle = !state.obstacles.some(obs => {
            if (obs.shape === 'cylinder') {
                return Math.hypot(x - obs.x, z - obs.z) < obs.r + 1.5;
            }
            return Math.abs(x - obs.x) < obs.w / 2 + 1.5 && Math.abs(z - obs.z) < obs.d / 2 + 1.5;
        });

        if (farFromPlayer && notInsideObstacle) break;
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

    for (const enemy of state.enemies) {
        if (enemy.mixer) {
            enemy.mixer.update(delta * animSpeedFactor);
        }

        if (enemy.repelled) continue;

        const dx = playerBody.position.x - enemy.body.position.x;
        const dy = playerBody.position.y - enemy.body.position.y;
        const dz = playerBody.position.z - enemy.body.position.z;
        const distance = Math.hypot(dx, dz);

        // Audio 3D por enemigo: cada 5s lejos (>= 22m), acelerando hasta 1.1s cuando está encima
        if (enemy.sound && enemy.sound.buffer) {
            const dist3D = Math.hypot(dx, dy, dz);
            const proximity = THREE.MathUtils.clamp((dist3D - 2.5) / 19.5, 0, 1);
            const targetInterval = 1.1 + proximity * 3.9; // 1.1s muy cerca -> 5.0s lejos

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

        enemy.body.velocity.x = (dx / distance) * enemySpeed;
        enemy.body.velocity.z = (dz / distance) * enemySpeed;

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
    enemy.repelTimer = CONFIG.REPULSION_DURATION;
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

    enemy.body.applyImpulse(
        new CANNON.Vec3(
            direction.x * CONFIG.REPULSION_IMPULSE,
            4,
            direction.z * CONFIG.REPULSION_IMPULSE
        ),
        new CANNON.Vec3(0, 0, 0)
    );

    physicsWorld.removeBody(enemy.sensorBody);
    enemy.damageCooldown = 0;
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
        repelEnemy(enemy);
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

        const progress = THREE.MathUtils.clamp(
            enemy.repelTimer / CONFIG.REPULSION_DURATION,
            0,
            1
        );
        enemy.mesh.scale.setScalar(progress);

        if (enemy.repelTimer <= 0) {
            removeEnemy(enemy);
        }
    }
}

export function updateEnemyDamage(delta, onDamage) {
    if (state.gameOver) return;

    const effectiveRadius = CONFIG.DAMAGE_RADIUS + 0.55;
    const damageRadiusSq = effectiveRadius ** 2;

    for (const enemy of state.enemies) {
        if (enemy.repelled) continue;

        const dx = enemy.body.position.x - playerBody.position.x;
        const dz = enemy.body.position.z - playerBody.position.z;
        const dy = Math.abs(enemy.body.position.y - playerBody.position.y);
        const distSq = dx * dx + dz * dz;

        if (distSq > damageRadiusSq || dy > 1.8) {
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
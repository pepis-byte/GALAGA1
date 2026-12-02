// js/entities.js
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as CANNON from 'cannon-es';
import { CONFIG, ASSETS, GROUP } from './config.js';
import { state } from './state.js';
import { scene } from './world.js';
import { physicsWorld } from './physics.js';
import { playerBody, getPlayerForward } from './character.js';

let ratBaseModel = null;
let ratBaseClip = null;
let ratMaterial = null;

export async function loadEnemyAssets() {
    if (!ASSETS.enemyRat?.model) return;

    const fbxLoader = new FBXLoader();
    const texLoader = new THREE.TextureLoader();

    try {
        const [fbx, colTex, nrmTex, roughTex] = await Promise.all([
            fbxLoader.loadAsync(ASSETS.enemyRat.model),
            texLoader.loadAsync(ASSETS.enemyRat.colorMap).catch(() => null),
            texLoader.loadAsync(ASSETS.enemyRat.normalMap).catch(() => null),
            texLoader.loadAsync(ASSETS.enemyRat.roughnessMap).catch(() => null)
        ]);

        if (colTex) {
            colTex.colorSpace = THREE.SRGBColorSpace;
        }

        ratMaterial = new THREE.MeshStandardMaterial({
            map: colTex || null,
            normalMap: nrmTex || null,
            roughnessMap: roughTex || null,
            roughness: roughTex ? 1.0 : 0.75,
            metalness: 0.05
        });

        // Normalizar tamaño y centrar patas en Y = 0
        fbx.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(fbx);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
        const targetSize = 1.65;
        fbx.scale.multiplyScalar(targetSize / maxDim);
        fbx.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(fbx);
        const center = scaledBox.getCenter(new THREE.Vector3());
        fbx.position.x -= center.x;
        fbx.position.z -= center.z;
        fbx.position.y -= scaledBox.min.y;

        fbx.traverse(child => {
            if (child.isMesh) {
                child.material = ratMaterial;
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false;
            }
        });

        ratBaseModel = fbx;
        if (fbx.animations && fbx.animations.length > 0) {
            ratBaseClip = fbx.animations[0];
        }
        console.info("Modelo enemigo RAT.fbx cargado correctamente.");
    } catch (error) {
        console.warn("No se pudo cargar RAT.fbx, se usará la geometría por defecto:", error);
        ratBaseModel = null;
    }
}

export function clearAllEntities() {
    for (const enemy of [...state.enemies]) {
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

    // Tipo 1 usa el modelo 3D RAT.fbx (con respaldo si no cargó)
    if (type === 1 && ratBaseModel) {
        const ratClone = SkeletonUtils.clone(ratBaseModel);
        group.add(ratClone);

        // Aro indicador rojo discreto en el suelo para identificar ataque 1 (Rojo)
        const indicator = new THREE.Mesh(
            new THREE.RingGeometry(0.65, 0.82, 24),
            new THREE.MeshBasicMaterial({
                color: 0xe74747,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.75
            })
        );
        indicator.rotation.x = -Math.PI / 2;
        indicator.position.y = 0.03;
        group.add(indicator);

        if (ratBaseClip) {
            mixer = new THREE.AnimationMixer(ratClone);
            const action = mixer.clipAction(ratBaseClip);
            action.setLoop(THREE.LoopRepeat, Infinity);
            action.play();
        }

        scene.add(group);
        return { group, mixer, isRatModel: true };
    }

    // Tipo 2 (o respaldo de Tipo 1) mantiene la esfera estilizada
    const color = type === 1 ? 0xe74747 : 0x4e83ed;
    const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.85, 1),
        new THREE.MeshStandardMaterial({
            color,
            roughness: 0.55,
            metalness: 0.1,
            emissive: color,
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
    return { group, mixer: null, isRatModel: false };
}

export function createEnemy(type, x, z) {
    const visual = createEnemyVisual(type);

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
        isRatModel: visual.isRatModel,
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
        const notInsideBox = !state.obstacles.some(
            obs => Math.abs(x - obs.x) < obs.w / 2 + 1.5 && Math.abs(z - obs.z) < obs.d / 2 + 1.5
        );

        if (farFromPlayer && notInsideBox) break;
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

    for (const enemy of state.enemies) {
        if (enemy.mixer) {
            enemy.mixer.update(delta);
        }

        if (enemy.repelled) continue;

        const dx = playerBody.position.x - enemy.body.position.x;
        const dz = playerBody.position.z - enemy.body.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 0.01) continue;

        enemy.body.velocity.x = (dx / distance) * enemySpeed;
        enemy.body.velocity.z = (dz / distance) * enemySpeed;

        // Orienta el modelo 3D hacia el jugador
        if (enemy.isRatModel) {
            enemy.mesh.rotation.y = Math.atan2(dx, dz);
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

    const forward = getPlayerForward();
    const halfAngleCos = Math.cos(THREE.MathUtils.degToRad(CONFIG.DAMAGE_HALF_ANGLE));
    const damageRadiusSq = CONFIG.DAMAGE_RADIUS ** 2;

    for (const enemy of state.enemies) {
        if (enemy.repelled) continue;

        const dx = enemy.body.position.x - playerBody.position.x;
        const dz = enemy.body.position.z - playerBody.position.z;
        const dy = Math.abs(enemy.body.position.y - playerBody.position.y);
        const distSq = dx * dx + dz * dz;

        if (distSq > damageRadiusSq || dy > 1.6) {
            enemy.damageCooldown = 0;
            continue;
        }

        const direction = new THREE.Vector3(dx, 0, dz);
        if (direction.lengthSq() < 0.0001) continue;
        direction.normalize();

        if (forward.dot(direction) < halfAngleCos) {
            enemy.damageCooldown = 0;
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

    const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.8),
        new THREE.MeshStandardMaterial({
            color: 0x5cff8a,
            emissive: 0x20ff62,
            emissiveIntensity: 1.1,
            metalness: 0.2,
            roughness: 0.3
        })
    );
    crystal.position.y = 1.1;
    crystal.castShadow = true;
    group.add(crystal);

    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.07, 8, 24),
        new THREE.MeshStandardMaterial({
            color: 0x8affad,
            emissive: 0x29ff68,
            emissiveIntensity: 0.7
        })
    );
    ring.position.y = 0.75;
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    scene.add(group);
    return { group, crystal, ring };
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
        crystal: visual.crystal,
        ring: visual.ring,
        body,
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

        pickup.crystal.rotation.y += delta * 1.5;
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
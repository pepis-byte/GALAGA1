// js/physics.js
import * as CANNON from 'cannon-es';
import { CONFIG, GROUP } from './config.js';
import { state } from './state.js';

export const physicsWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, CONFIG.GRAVITY, 0)
});
physicsWorld.allowSleep = true;

export const noFrictionMaterial = new CANNON.Material("noFriction");
const noFrictionContact = new CANNON.ContactMaterial(
    noFrictionMaterial,
    noFrictionMaterial,
    {
        friction: 0.0,
        restitution: 0.0
    }
);

physicsWorld.addContactMaterial(noFrictionContact);
physicsWorld.defaultContactMaterial = noFrictionContact;

const floorBody = new CANNON.Body({
    mass: 0,
    collisionFilterGroup: GROUP.FLOOR,
    collisionFilterMask: GROUP.PLAYER | GROUP.ENEMY
});


floorBody.addShape(new CANNON.Plane());
floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
physicsWorld.addBody(floorBody);

export const attackSensor = new CANNON.Body({
    mass: 0,
    type: CANNON.Body.KINEMATIC,
    isTrigger: true,
    position: new CANNON.Vec3(0, 0.82, 0),
    collisionFilterGroup: GROUP.ATTACK_SENSOR,
    collisionFilterMask: GROUP.ENEMY_SENSOR
});
attackSensor.addShape(new CANNON.Sphere(CONFIG.ATTACK_RANGE));
physicsWorld.addBody(attackSensor);

export function updateSensorPositions(playerBody) {
    attackSensor.position.set(
        playerBody.position.x,
        playerBody.position.y,
        playerBody.position.z
    );

    for (const enemy of state.enemies) {
        if (enemy.repelled) continue;
        enemy.sensorBody.position.copy(enemy.body.position);
    }
}

export function resetCollisionFlags() {
    for (const pickup of state.pickups) {
        pickup.touching = false;
    }
    for (const enemy of state.enemies) {
        enemy.touchingPlayer = false;
        enemy.inAttackArea = false;
    }
}

export function updateVisualPositions(playerBody, playerRoot) {
    const visualY = Math.max(0, playerBody.position.y - CONFIG.PLAYER_HALF_HEIGHT);
    playerRoot.position.set(playerBody.position.x, visualY, playerBody.position.z);

    for (const enemy of state.enemies) {
        const enemyY = Math.max(0, enemy.body.position.y - 0.85);
        enemy.mesh.position.set(enemy.body.position.x, enemyY, enemy.body.position.z);
    }
}
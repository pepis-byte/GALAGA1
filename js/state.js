// js/state.js
export const state = {
    levelIndex: 0,
    health: 100,
    gameElapsed: 0,
    gameOver: false,
    victory: false,

    playerYaw: 0,
    // === [CAMBIO 1ª PERSONA / VR] ===
    playerPitch: 0, // Ángulo vertical (mirar arriba/abajo) en 1ª persona
    // ================================
    isGrounded: false,
    idleTimer: 0,
    currentActionName: "",

    activeAttack: null,
    attackWindowRemaining: 0,
    attackCooldownRemaining: 0,
    attackSequenceId: 0,

    enemySpawnTimer: 0,
    enemies: [],
    enemyByBody: new Map(),

    pickups: [],
    obstacles: [],
    switches: [],
    roomBodies: [],
    exitZone: null,

    keys: {
        KeyW: false,
        KeyA: false,
        KeyS: false,
        KeyD: false,
        Space: false
    }
};

export function resetLevelState(levelIndex) {
    state.levelIndex = levelIndex;
    state.health = 100;
    state.gameElapsed = 0;
    state.gameOver = false;
    state.victory = false;

    state.playerYaw = 0;
    // === [CAMBIO 1ª PERSONA / VR] ===
    state.playerPitch = 0;
    // ================================
    state.isGrounded = false;
    state.idleTimer = 0;
    state.currentActionName = "";

    state.activeAttack = null;
    state.attackWindowRemaining = 0;
    state.attackCooldownRemaining = 0;
    state.attackSequenceId = 0;

    state.enemySpawnTimer = 5;
    state.enemies = [];
    state.enemyByBody.clear();

    state.pickups = [];
    state.obstacles = [];
    state.switches = [];
    state.roomBodies = [];
    state.exitZone = null;

    state.keys.KeyW = false;
    state.keys.KeyA = false;
    state.keys.KeyS = false;
    state.keys.KeyD = false;
    state.keys.Space = false;
}   
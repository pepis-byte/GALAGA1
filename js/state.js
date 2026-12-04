// js/state.js
export const state = {
    levelIndex: 0,
    health: 100,
    gameElapsed: 0,
    gameOver: false,
    victory: false,

    playerYaw: 0,
    playerPitch: 0,
    playerRoll: 0,

    // Entradas analógicas y botones procedentes de los mandos WebXR (Meta Quest 3)
    vrMoveX: 0,
    vrMoveY: 0,
    vrJumpPressed: false,
    vrBalancePressed: false,

    // Estado de equilibrio en cuerda floja
    onTightrope: false,
    ropeBalance: 0,
    ropeDriftDir: 1,
    ropeBalancePrevHeld: false,

    // Bloque "?" de información en Nivel 1
    infoBlock: null,
    infoPanelOpen: false,
    safeZones: [],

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
        KeyE: false,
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
    state.playerPitch = 0;
    state.playerRoll = 0;

    state.vrMoveX = 0;
    state.vrMoveY = 0;
    state.vrJumpPressed = false;
    state.vrBalancePressed = false;

    state.onTightrope = false;
    state.ropeBalance = 0;
    state.ropeDriftDir = Math.random() < 0.5 ? 1 : -1;
    state.ropeBalancePrevHeld = false;

    state.infoBlock = null;
    state.infoPanelOpen = false;
    state.safeZones = [];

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
    state.keys.KeyE = false;
    state.keys.Space = false;
}
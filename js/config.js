// js/config.js
export const CONFIG = {
    FIRST_PERSON: true,
    EYE_HEIGHT: 1.65,
    MOUSE_SENSITIVITY: 0.0022,

    PLAYER_RADIUS: 0.55,
    PLAYER_HALF_HEIGHT: 0.9,
    PLAYER_SPEED: 6.2,
    TURN_SPEED: 2.8,
    JUMP_FORCE: 8.6,
    GRAVITY: -18,
    PHYSICS_STEP: 1 / 60,

    CAMERA_DISTANCE: 8.5,
    CAMERA_HEIGHT: 5.5,
    CAMERA_LOOK_AHEAD: 4.5,

    FOG_NEAR: 18,
    FOG_FAR: 130,

    ATTACK_RANGE: 3.1,
    ATTACK_RADIUS: 2.35,
    ATTACK_FORWARD_OFFSET: 1.55,
    ATTACK_ACTIVE_TIME: 0.24,
    ATTACK_COOLDOWN: 0.45,
    REPULSION_IMPULSE: 22,
    REPULSION_DURATION: 0.65,

    DAMAGE_RADIUS: 1.9,
    DAMAGE_HALF_ANGLE: 60,
    DAMAGE_PERCENT: 3,
    DAMAGE_INTERVAL: 1,

    // Configuración específica del Enemigo Tipo 1 (Araña / rat3)
    SPIDER_MAX_HITS: 3,
    SPIDER_ATTACK_DAMAGE: 30,

    PICKUP_RADIUS: 1.9,
    HEAL_PERCENT: 2,
    HEAL_INTERVAL: 1,
    HEAL_TOTAL_TIME: 5,

    ENEMY_DISTANCE_MIN: 12,
    ENEMY_DISTANCE_MAX: 32,
    ENEMY_SPEED_INCREASE: 0.025,
    ENEMY_MAX_EXTRA_SPEED: 3.2,
    ENEMY_MIN_SPAWN_INTERVAL: 3.5,

    MAX_HEALTH: 100
};

export const ASSETS = {
    character: "./assets/character/2/idle.fbx",
    animations: {
        idle: "./assets/character/2/idle.fbx",
        idle2: "./assets/character/2/idle_2.fbx",
        walk: "./assets/character/2/walk.fbx",
        attack1: "./assets/character/2/attack_1.fbx",
        attack2: "./assets/character/2/attack_2.fbx",
        defeated: "./assets/character/2/defeated.fbx"
    },
    enemySpider: {
        walk: "./assets/enemy/rat3/SPIDER_WALK_FAST.fbx",
        attack: "./assets/enemy/rat3/SPIDER_ATTACK.fbx",
        death: "./assets/enemy/rat3/SPIDER_DEATH.fbx"
    },
    enemyRat: {
        model: "./assets/enemy/rat/RAT.fbx",
        colorMap: "./assets/enemy/rat/Rat_COL.png",
        normalMap: "./assets/enemy/rat/Rat_NRM.png",
        roughnessMap: "./assets/enemy/rat/Rat_roughness.png"
    },
    walls: {
        wall1: "./assets/objects/WALL1.fbx",
        wall2: "./assets/objects/WALL2.fbx"
    },
    portal: {
        model: "./assets/objects/Portal.fbx",
        aoMap: "./assets/textures/portal/internal_ground_ao_texture.jpeg",
        stoneBase: "./assets/textures/portal/MagicStone_base.png",
        stoneEmis: "./assets/textures/portal/MagicStone_emis.png",
        stoneNorm: "./assets/textures/portal/MagicStone_norm.png",
        stoneMossBase: "./assets/textures/portal/MagicStoneMoss_base.png",
        surfaceBase: "./assets/textures/portal/PortalSurface_base.png",
        surfaceEmis: "./assets/textures/portal/PortalSurface_emis.png",
        surfaceNorm: "./assets/textures/portal/PortalSurface_norm.png"
    },
    avocado: {
        model: "./assets/objects/avocado.fbx",
        colorMap: "./assets/textures/avocado/food_avocado_01_diff_2k.jpg",
        roughnessMap: "./assets/textures/avocado/food_avocado_01_rough_2k.jpg",
        normalMap: "./assets/textures/avocado/food_avocado_01_nor_gl_2k.exr"
    },
    torch: {
        model: "./assets/objects/antorcha.fbx",
        colorMap: "./assets/objects/textures/antorcha/torchstickColor.png",
        emissiveMap: "./assets/objects/textures/antorcha/torchstickemmision.png",
        normalMap: "./assets/objects/textures/antorcha/torchstickNormal.png",
        roughnessMap: "./assets/objects/textures/antorcha/torchstickRoughness.png"
    },
    groundTexture: "./assets/environment/ground.jpg",
    hdr: "./assets/environment/environment.hdr",
    textures: {
        crate: "./assets/textures/crate.jpg",
        catwalk: "./assets/textures/catwalk.jpg",
        rack: "./assets/textures/rack.jpg",
        pillar: "./assets/textures/pillar.jpg"
    },
    sounds: {
        ambient: "./assets/sonidos/ambiente1.mp3",
        jump: "./assets/sonidos/jump.mp3",
        hit: "./assets/sonidos/hit.mp3",
        rat1: "./assets/sonidos/rat1.mp3",
        rat2: "./assets/sonidos/rat2.mp3",
        rat3: "./assets/sonidos/rat3.mp3",
        portalIdle: "./assets/sonidos/portal_idle.mp3",
        portalPass: "./assets/sonidos/portal_pase.mp3"
    },
    key: {
        model: "./assets/objects/llave.fbx",
        baseColor: "./assets/objects/textures/llave/untitled_DefaultMaterial_BaseColor.png",
        heightMap: "./assets/objects/textures/llave/untitled_DefaultMaterial_Height.png",
        metallicMap: "./assets/objects/textures/llave/untitled_DefaultMaterial_Metallic.png",
        normalMap: "./assets/objects/textures/llave/untitled_DefaultMaterial_Normal.png",
        roughnessMap: "./assets/objects/textures/llave/untitled_DefaultMaterial_Roughness.png"
    }
};

export const GROUP = {
    FLOOR: 1 << 0,
    WALL: 1 << 1,
    OBSTACLE: 1 << 2,
    PLAYER: 1 << 3,
    ENEMY: 1 << 4,
    ENEMY_SENSOR: 1 << 5,
    ATTACK_SENSOR: 1 << 6,
    PICKUP: 1 << 7,
    EXIT: 1 << 8
};
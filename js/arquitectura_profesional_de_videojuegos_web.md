# Arquitectura de Software y Referencia Técnica (Enfoque Profesional)

Este documento describe la arquitectura modular de la aplicación web 3D interactiva construida sobre **Three.js** (renderizado WebGL PBR), **Cannon-es** (simulación física rígida) y **ES Modules nativos**, detallando contratos de interfaz, flujo de datos, gestión de memoria GPU/CPU y puntos de mejora hacia estándares de producción.

---

## 1. Patrón Arquitectónico y Desacoplamiento

El proyecto implementa una arquitectura **orientada a módulos por dominio** con un **Estado Centralizado Mutable (`state.js`)** y un **Bucle de Simulación de Paso Fijo (*Fixed-Timestep Physics* + *Variable-Timestep Rendering*)** en `main.js`.

```text
                       ┌─────────────────────┐
                       │      main.js        │
                       │ (Orquestador / Loop)│
                       └──────────┬──────────┘
         ┌────────────────────────┼────────────────────────┐
         ▼                        ▼                        ▼
┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
│    world.js     │      │  character.js   │      │   entities.js   │
│ (Escena/GPU/Env)│      │ (Avatar/FSM/IK) │      │ (IA/Spawns/Loot)│
└────────┬────────┘      └────────┬────────┘      └────────┬────────┘
         │                        │                        │
         └────────────────────────┼────────────────────────┘
                                  ▼
                 ┌─────────────────────────────────┐
                 │  physics.js  ◄───►   state.js   │
                 │ (CANNON.World)     (Store/DOM)  │
                 └────────────────┬────────────────┘
                                  ▼
                       ┌─────────────────────┐
                       │ config.js / levels  │
                       │ (Data-Driven Specs) │
                       └─────────────────────┘
```

### Principios Aplicados
* **Data-Driven Level Design (`levels.js` + `config.js`):** La geometría de niveles, iluminación ambiental, parámetros de balanceo y assets están desacoplados de la lógica de instanciación.
* **Sincronización Física $\rightarrow$ Visual:** La simulación de colisiones y gravedad reside en `CANNON.World`; las mallas de `THREE.Scene` actúan como vista proyectada de los cuerpos rígidos (`updateVisualPositions`).
* **Gestión Explícita de Recursos GPU (`dispose`):** Al transicionar entre niveles (`clearRoom`), se liberan geometrías, materiales y clones de textura para prevenir fugas de VRAM.

---

## 2. Contrato de Módulos, Firmas y Tipos

### 2.1 `js/config.js` — Constantes Inmutables y Manifiesto de Assets
* `CONFIG`: `Readonly<Record<string, number>>` — Parámetros físicos (`FIXED_TIME_STEP`, `GRAVITY`, `JUMP_FORCE`), jugabilidad (`ATTACK_WINDOW`, `REPULSION_IMPULSE`) y cámara.
* `ASSETS`: `{ character: string, animations: Record<string, string>, groundTexture: string, hdr: string, textures: Record<string, string> }`.
* `GROUP`: `Record<string, number>` — Bitmasks de colisión (`1 << 0` hasta `1 << 7`) para `collisionFilterGroup` y `collisionFilterMask`.

### 2.2 `js/state.js` — Almacén de Estado en Tiempo de Ejecución
* `UP`: `THREE.Vector3` — Vector unitario $(0, 1, 0)$ reutilizable para evitar asignaciones en el *hot path* del render loop.
* `dom`: `Record<string, HTMLElement | null>` — Caché de nodos DOM del HUD.
* `state`: `GameState` — Estado mutable compartido (progresión de nivel, salud, estado de suelo `isGrounded`, tabla de entrada `keys`, colecciones de entidades activas `enemies`, `pickups`, `obstacles`, `roomBodies`, `switches`, e índice inverso `enemyByBody: Map<CANNON.Body, EnemyEntity>` para búsquedas en $O(1)$).

### 2.3 `js/physics.js` — Capa de Simulación Física
| Firma | Parámetros y Origen | Retorno | Responsabilidad Técnica |
| :--- | :--- | :--- | :--- |
| `updateSensorPositions(playerBody)` | `playerBody: CANNON.Body` (desde `character.js`) | `void` | Sincroniza cuerpos cinemáticos de tipo *trigger* (`attackSensor` y `enemy.sensorBody`) con las coordenadas de simulación. |
| `resetCollisionFlags()` | — | `void` | Limpia flags transitorios de colisión antes de invocar `physicsWorld.step()`. |
| `updateVisualPositions(playerBody, playerRoot)` | `playerBody: CANNON.Body`, `playerRoot: THREE.Group` | `void` | Proyecta transformaciones del espacio físico al grafo de escena 3D aplicando el offset vertical (`PLAYER_HALF_HEIGHT`). |

### 2.4 `js/world.js` — Subsistema de Renderizado PBR y Construcción de Escena
| Firma | Parámetros y Origen | Retorno | Responsabilidad Técnica |
| :--- | :--- | :--- | :--- |
| `configureColorTexture(texture, repeatX?, repeatY?)` | `texture: THREE.Texture`, `repeatX?: number`, `repeatY?: number` | `THREE.Texture` | Configura pipeline lineal/sRGB (`SRGBColorSpace`), modo de muestreo UV (`RepeatWrapping`) y filtrado anisotrópico máximo soportado por la GPU. |
| `createFallbackStructureTexture(kind)` | `kind: string` (`"crate" \| "catwalk" \| "rack" \| "pillar"`) | `THREE.CanvasTexture` | Genera texturas procedurales de contingencia en canvas 2D ante fallos de red o 404. |
| `loadStructureTextures()` | — | `Promise<void>` | Precarga asíncrona en paralelo (`Promise.all`) del diccionario `ASSETS.textures` en `structureTextureCache`. |
| `getStructureMaterial(kind, fallbackColor, w, h, d)` | `kind: string`, `fallbackColor: number`, `w: number`, `h: number`, `d: number` | `THREE.MeshStandardMaterial` | Instancia materiales PBR clonando la textura cacheada para escalar `repeat` proporcionalmente a las dimensiones métricas del volumen, registrando referencias para su posterior `dispose()`. |
| `clearRoom(physicsWorld)` | `physicsWorld: CANNON.World` | `void` | Desmonta el subgrafo `roomGroup`, ejecuta `.dispose()` en geometrías, materiales y texturas clonadas de la sala, y remueve cuerpos estáticos de Cannon-es. |
| `buildLevelRoom(level, physicsWorld)` | `level: LevelSpec`, `physicsWorld: CANNON.World` | `void` | Instancia iluminación direccional/hemisférica, niebla exponencial/lineal, envolvente arquitectónica (piso, techo, muros) y elementos interactivos a partir del esquema declarativo `level`. |
| `createWall(x, y, z, width, height, depth, color, physicsWorld)` | Coordenadas y dimensiones `number`, `color: number`, `physicsWorld: CANNON.World` | `void` | Genera un par acoplado `CANNON.Body` (masa `0`, grupo `GROUP.WALL`) + `THREE.Mesh`. |
| `createStaticObstacle(data, physicsWorld)` | `data: ObstacleSpec`, `physicsWorld: CANNON.World` | `void` | Construye volúmenes estáticos compuestos (incluyendo detalles geométricos condicionales como barandillas o emisores) y registra su AABB en `state.obstacles`. |
| `createRamp(data, physicsWorld)` | `data: RampSpec`, `physicsWorld: CANNON.World` | `void` | Instancia planos inclinados sincronizando rotación Euler en `THREE.Mesh` y cuaternión en `CANNON.Body`. |
| `createSwitch(data)` | `data: { x: number, y: number, z: number }` | `void` | Crea nodos de activación con material emisivo y registra su estado en `state.switches`. |
| `createExitZone(exitData, initiallyUnlocked)` | `exitData: ExitSpec`, `initiallyUnlocked: boolean` | `void` | Construye el volumen de objetivo del nivel y configura su estado inicial de bloqueo. |
| `updateWorldInteractables(delta, playerBody, onStatus, onLevelComplete)` | `delta: number`, `playerBody: CANNON.Body`, `onStatus: (msg: string) => void`, `onLevelComplete: () => void` | `void` | Evalúa proximidad espacial mediante distancia euclidiana al cuadrado ($d^2 \le r^2$, evitando `Math.sqrt`) para activación de interruptores y transición de nivel. |
| `loadHDR()` | — | `Promise<void>` | Carga mapas equirectangulares `.hdr`/`.exr` (`HDRLoader`/`EXRLoader`) y prefiltra el mapa de irradiancia/especularidad mediante `THREE.PMREMGenerator` asignándolo a `scene.environment`. |
| `loadGroundTexture()` | — | `Promise<void>` | Precarga y cachea el mapa difuso del suelo. |
| `updateCamera(delta, playerRoot)` | `delta: number`, `playerRoot: THREE.Group` | `void` | Implementa seguimiento de cámara en tercera persona con amortiguamiento exponencial independiente del framerate ($1 - e^{-\lambda \Delta t}$). |
| `handleResize()` | — | `void` | Recalcula matriz de proyección perspectiva y viewport del `WebGLRenderer`. |

### 2.5 `js/character.js` — Controlador del Jugador y Máquina de Estados de Animación
| Firma | Parámetros y Origen | Retorno | Responsabilidad Técnica |
| :--- | :--- | :--- | :--- |
| `createFallbackCharacter()` | — | `THREE.Group` | Construye jerarquía geométrica mínima como *placeholder* no bloqueante durante la carga asíncrona del asset. |
| `normalizeCharacterModel(model)` | `model: THREE.Group` | `void` | Calcula `THREE.Box3` en espacio mundial, normaliza escala métrica (`CHARACTER_HEIGHT`), centra pivote en XZ con base en $Y=0$ y habilita sombras. |
| `loadCharacterModel(onErrorStatus)` | `onErrorStatus: (msg: string) => void` | `Promise<boolean>` | Carga el modelo `.fbx` principal e inicializa `THREE.AnimationMixer`. |
| `loadAnimation(name, path)` | `name: string`, `path: string` | `Promise<void>` | Carga clips `.fbx` individuales y configura políticas de bucle (`LoopRepeat` vs `LoopOnce` + `clampWhenFinished`). |
| `playAnimation(name, fadeDuration?, timeScale?)` | `name: string`, `fadeDuration?: number`, `timeScale?: number` | `boolean` | Gestiona *cross-fading* ponderado entre `THREE.AnimationAction` activas. |
| `loadCharacterAndAnimations(onErrorStatus)` | `onErrorStatus: (msg: string) => void` | `Promise<void>` | Orquesta la carga secuencial/paralela del avatar y suscripción al evento `finished` del mixer. |
| `jumpPlayer()` | — | `void` | Aplica impulso vertical instantáneo (`velocity.y`) validando precondición `state.isGrounded` y ausencia de bloqueo por ataque. |
| `refreshGroundedState()` | — | `void` | Verifica soporte vertical contra el plano base o superficies superiores de `state.obstacles` para garantizar consistencia en saltos sobre plataformas. |
| `updatePlayerMovement(delta)` | `delta: number` | `void` | Integra rotación angular suavizada (`yaw`) y velocidad lineal horizontal en el cuerpo físico. |
| `startAttack(type)` / `updateAttackTimer(delta)` | `type: 1 \| 2`, `delta: number` | `void` | Ejecuta ataques por polaridad, abre la ventana activa de detección (`attackWindowRemaining`) y controla el bloqueo de movimiento durante la animación. |

### 2.6 `js/entities.js` — Ciclo de Vida de Enemigos y Consumibles
| Firma | Parámetros y Origen | Retorno | Responsabilidad Técnica |
| :--- | :--- | :--- | :--- |
| `clearAllEntities()` | — | `void` | Purga cuerpos físicos, mallas y entradas de `Map` entre niveles. |
| `createEnemy(type, x, z)` | `type: 1 \| 2`, `x: number`, `z: number` | `EnemyEntity` | Instancia un agente enemigo con cuerpo dinámico (`GROUP.ENEMY`) y trigger cinemático (`GROUP.ENEMY_SENSOR`). |
| `getEnemySpawnPosition(level)` | `level: LevelSpec` | `{ x: number, z: number }` | Muestrea coordenadas válidas dentro de los límites de sala descartando solapamientos con obstáculos y proximidad inmediata al jugador. |
| `updateEnemyAI(delta, level)` | `delta: number`, `level: LevelSpec` | `void` | Calcula vectores de persecución directa hacia el jugador modulando la velocidad según el tiempo de supervivencia. |
| `processAttackHits()` | — | `void` | Evalúa intersección espacial, filtrado por cono frontal (`dot product >= -0.15`), coincidencia de tipo (`enemy.type === activeAttack`) e idempotencia por ataque (`attackSequenceId`). |
| `repelEnemy(enemy)` / `updateRepelledEnemies(delta)` | `enemy: EnemyEntity`, `delta: number` | `void` | Aplica impulso de repulsión física, desactiva sensor de daño e interpola escala de desaparición antes de liberar el recurso. |
| `updateEnemyDamage(delta, onDamage)` | `delta: number`, `onDamage: (amount: number) => void` | `void` | Evalúa cono frontal de vulnerabilidad (`DAMAGE_HALF_ANGLE`) y aplica daño por ticks (`DAMAGE_INTERVAL`). |
| `updatePickups(delta, onHeal)` | `delta: number`, `onHeal: (amount: number) => void` | `void` | Gestiona curación progresiva por permanencia dentro del volumen del consumible. |

### 2.7 `js/ui.js` y `js/main.js` — Presentación y Bucle Principal
* **`ui.js`:** Encapsula mutaciones del DOM (`setStatus`, `updateLevelHUD`, `updateHealthBar`, `updateHUD`, `showGameOver`, `showVictory`) y provee el *closure* `createHealthController(onDefeat)` para encapsular reglas de clamping y condición de derrota.
* **`main.js`:** Implementa el punto de entrada asíncrono (`initializeGame`), registro de listeners de entrada (`bindEvents`), transiciones de nivel (`loadLevel`, `handleLevelComplete`) y el loop `animate()` con clamping de `delta` (`MAX_FRAME_DELTA = 0.05s`) para evitar túneles físicos en caídas de FPS.

---

## 3. Recomendaciones de Evolución a Estándar de Producción

1. **Migración de `THREE.Clock` a `THREE.Timer` (`main.js`):** En Three.js `>= r170+`, `THREE.Timer` (de `'three/addons/misc/Timer.js'`) reemplaza a `THREE.Clock` ofreciendo control explícito de `timer.update()` y manejo limpio de pestañas en segundo plano (`Page Visibility API`).
2. **Materiales Físicos sin Fricción Lateral (`physics.js`):** Definir un `CANNON.ContactMaterial` con `friction: 0.0` entre el cilindro del jugador y los volúmenes estáticos evita que el avatar quede suspendido por fricción al rozar aristas verticales durante un salto.
3. **Object Pooling y Reutilización de Geometrías:** En producción, en lugar de instanciar `new THREE.BoxGeometry(...)` y `new THREE.SphereGeometry(...)` por cada enemigo o cristal, conviene compartir instancias de geometría y material entre entidades homogéneas para minimizar llamadas de dibujo (*draw calls*) y presión sobre el Garbage Collector.
4. **Detección de Suelo mediante Raycasting (`CANNON.World.raycastClosest`):** Sustituir las comprobaciones por bounding-box (`refreshGroundedState`) por un rayo vertical corto lanzado desde la base del cilindro del jugador permite soportar de forma unificada pisos planos, plataformas elevadas, escaleras y rampas de cualquier inclinación.
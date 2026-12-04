# Guía de Aprendizaje: Cómo funciona tu juego en Three.js (Nivel Principiante)

Esta guía explica **qué hace cada archivo `.js`**, **qué hace cada función** y **de dónde salen o qué tipo tienen sus parámetros**, pensada para entender paso a paso cómo se construye un juego 3D en el navegador con **Three.js** (gráficos 3D) y **Cannon-es** (físicas y colisiones).

---

## Mapa General de Archivos

| Archivo | Rol principal en el juego |
| :--- | :--- |
| `js/config.js` | Guarda los números constantes (velocidad, salto, vida) y rutas de archivos (`.fbx`, `.jpg`, `.hdr`). |
| `js/state.js` | Guarda la "memoria viva" del juego mientras ocurre (vida actual, teclas presionadas, enemigos activos). |
| `js/levels.js` | Define el diseño de los 3 niveles (tamaño de sala, cajas, rampas, interruptores y salida). |
| `js/physics.js` | Crea el mundo invisible de físicas donde los objetos chocan y caen por gravedad. |
| `js/world.js` | Crea todo lo que se ve: cámara, luces, texturas, paredes, plataformas, rampas y salida. |
| `js/character.js` | Controla al personaje jugable: cuerpo físico, modelo 3D `.fbx`, animaciones, salto y ataques. |
| `js/entities.js` | Crea y controla a los enemigos y a los cristales verdes de curación. |
| `js/ui.js` | Actualiza los textos y barras HTML de la pantalla (vida, tiempo, nivel, Game Over y Victoria). |
| `js/main.js` | Es el "director de orquesta": carga todo, escucha el teclado/ratón y ejecuta el bucle principal (`animate`). |

---

## 1. `js/config.js` (Configuración y Rutas)

No contiene funciones, sino 3 objetos exportados:
* **`CONFIG`** (`Object`): Números de ajuste del juego (`PLAYER_SPEED`, `JUMP_FORCE`, `GRAVITY`, `MAX_HEALTH`, etc.).
* **`ASSETS`** (`Object`): Rutas relativas (`string`) hacia modelos `.fbx`, texturas `.jpg` y entorno `.hdr`.
* **`GROUP`** (`Object`): Máscaras numéricas (`number` en potencias de 2: `1, 2, 4, 8...`) usadas por Cannon-es para decidir qué objetos chocan entre sí.

---

## 2. `js/state.js` (Estado Compartido y Referencias HTML)

No contiene funciones, sino objetos compartidos entre todos los módulos:
* **`UP`** (`THREE.Vector3`): Vector `(0, 1, 0)` que apunta hacia arriba; sirve para rotar al personaje alrededor del eje vertical Y.
* **`dom`** (`Object`): Referencias a elementos HTML (`HTMLElement`) obtenidas con `document.getElementById(...)` para actualizar la interfaz sin buscarlas en cada frame.
* **`state`** (`Object`): Variables dinámicas del juego (`currentLevelIndex`, `health`, `isGrounded`, `keys`, `enemies`, `pickups`, `obstacles`, `switches`, `exitZone`, etc.).

---

## 3. `js/levels.js` (Datos de los 3 Niveles)

Exporta **`LEVELS`** (`Array<Object>`), una lista donde cada objeto representa un nivel con:
* `id` (`number`), `name` (`string`), `objective` (`string`).
* `roomSize` (`{ width: number, depth: number, height: number }`).
* `colors` (`Object` con colores hexadecimales `number` como `0x1c1917`).
* `playerSpawn` (`{ x: number, y: number, z: number }`).
* `obstacles`, `ramps`, `switches`, `pickups` (`Array<Object>`) y `exit` (`Object`).

---

## 4. `js/physics.js` (Mundo Físico Invisible)

Aquí se sincronizan los sensores y posiciones entre el motor físico (`CANNON.World`) y el motor gráfico (`THREE.Scene`).

### Funciones de `js/physics.js`

* **`updateSensorPositions(playerBody)`**
  * **Qué hace:** Mueve la esfera invisible de ataque del jugador y las esferas de detección de cada enemigo para que sigan sus cuerpos físicos.
  * **Parámetros:**
    * `playerBody` (`CANNON.Body`): El cuerpo físico del jugador, enviado desde `main.js` dentro de `animate()`.
* **`resetCollisionFlags()`**
  * **Qué hace:** Reinicia a `false` las banderas temporales de contacto (`touching`, `touchingPlayer`, `inAttackArea`) antes de cada paso de física.
  * **Parámetros:** Ninguno (lee `state.pickups` y `state.enemies` desde `state.js`).
* **`updateVisualPositions(playerBody, playerRoot)`**
  * **Qué hace:** Copia la posición `(x, y, z)` calculada por Cannon-es hacia los modelos visuales 3D de Three.js (jugador y enemigos).
  * **Parámetros:**
    * `playerBody` (`CANNON.Body`): Cuerpo físico del jugador (desde `character.js`, pasado por `main.js`).
    * `playerRoot` (`THREE.Group`): Grupo visual 3D del jugador (desde `character.js`, pasado por `main.js`).

---

## 5. `js/world.js` (Escena 3D, Cámara, Luces, Texturas y Salas)

Es el corazón visual de Three.js. Crea `scene`, `camera` y `renderer`, y construye las salas de cada nivel.

### Funciones de `js/world.js`

* **`configureColorTexture(texture, repeatX = 1, repeatY = 1)`**
  * **Qué hace:** Configura una textura de color en espacio `SRGBColorSpace` (para que los colores no se vean lavados), activa la repetición en mosaico (`RepeatWrapping`) y mejora su nitidez (`anisotropy`).
  * **Parámetros:**
    * `texture` (`THREE.Texture`): Textura recién cargada por `TextureLoader` o `CanvasTexture`.
    * `repeatX` (`number`, opcional, defecto `1`): Cuántas veces se repite la imagen a lo ancho.
    * `repeatY` (`number`, opcional, defecto `1`): Cuántas veces se repite la imagen a lo alto/largo.
* **`createFallbackStructureTexture(kind)`**
  * **Qué hace:** Dibuja una textura de respaldo en un `<canvas>` 2D si alguna imagen `.jpg` falla al cargarse.
  * **Parámetros:**
    * `kind` (`string`): Tipo de estructura (`"crate"`, `"catwalk"`, `"rack"` o `"pillar"`), tomado de las claves de `ASSETS.textures`.
* **`loadStructureTextures()`** *(asíncrona)*
  * **Qué hace:** Descarga en paralelo todas las imágenes `.jpg` definidas en `ASSETS.textures` y las guarda en `structureTextureCache`.
  * **Parámetros:** Ninguno (lee `ASSETS.textures` de `config.js`; se llama desde `initializeGame()` en `main.js`).
* **`getStructureMaterial(kind, fallbackColor, w, h, d)`**
  * **Qué hace:** Clona la textura base del tipo de estructura, ajusta su repetición según el tamaño del bloque y devuelve un `MeshStandardMaterial` listo para aplicar a una malla 3D.
  * **Parámetros:**
    * `kind` (`string`): Tipo de estructura (`"crate"`, `"catwalk"`, etc.).
    * `fallbackColor` (`number`): Color hexadecimal definido en `levels.js`.
    * `w`, `h`, `d` (`number`): Ancho, alto y profundidad del bloque en metros (desde `levels.js`).
* **`clearRoom(physicsWorld)`**
  * **Qué hace:** Borra todos los objetos 3D de la sala anterior, libera memoria GPU de geometrías/materiales/texturas clonadas y elimina sus cuerpos físicos antes de cargar un nuevo nivel.
  * **Parámetros:**
    * `physicsWorld` (`CANNON.World`): Mundo físico exportado por `physics.js` y pasado desde `main.js`.
* **`buildLevelRoom(level, physicsWorld)`**
  * **Qué hace:** Construye la sala completa de un nivel: ajusta niebla y luces, crea piso, techo, 4 paredes, obstáculos, rampas, interruptores y la zona de salida.
  * **Parámetros:**
    * `level` (`Object`): Objeto de nivel proveniente de `LEVELS` (`levels.js`).
    * `physicsWorld` (`CANNON.World`): Mundo físico proveniente de `physics.js`.
* **`createWall(x, y, z, width, height, depth, color, physicsWorld)`**
  * **Qué hace:** Crea un muro sólido tanto en física (`CANNON.Body` estático) como en gráficos (`THREE.Mesh`).
  * **Parámetros:**
    * `x, y, z` (`number`): Coordenadas del centro del muro, calculadas en `buildLevelRoom`.
    * `width, height, depth` (`number`): Dimensiones del muro.
    * `color` (`number`): Color hexadecimal tomado de `level.colors.wall`.
    * `physicsWorld` (`CANNON.World`): Mundo físico.
* **`createStaticObstacle(data, physicsWorld)`**
  * **Qué hace:** Crea una caja, pilar, rack o pasarela (añadiendo barandillas amarillas si es `catwalk` alto o una luz LED si es `rack`) y registra su caja de colisión en `state.obstacles`.
  * **Parámetros:**
    * `data` (`Object`): Un elemento del arreglo `level.obstacles` (`{ kind, x, y, z, w, h, d, color }`).
    * `physicsWorld` (`CANNON.World`): Mundo físico.
* **`createRamp(data, physicsWorld)`**
  * **Qué hace:** Crea una rampa inclinada (`rotation.x = data.rotX`) en Three.js y Cannon-es.
  * **Parámetros:**
    * `data` (`Object`): Un elemento del arreglo `level.ramps` (`{ kind, x, y, z, w, h, d, rotX, color }`).
    * `physicsWorld` (`CANNON.World`): Mundo físico.
* **`createSwitch(data)`**
  * **Qué hace:** Coloca en la escena un pedestal con un cristal amarillo giratorio que desbloquea la salida al acercarse.
  * **Parámetros:**
    * `data` (`Object`): Un elemento de `level.switches` (`{ x, y, z }`).
* **`createExitZone(exitData, initiallyUnlocked)`**
  * **Qué hace:** Crea el arco (`TorusGeometry`) y plataforma (`CylinderGeometry`) de salida en rojo (bloqueado) o azul (desbloqueado).
  * **Parámetros:**
    * `exitData` (`Object`): Objeto `level.exit` (`{ x, y, z, radius }`).
    * `initiallyUnlocked` (`boolean`): `true` si el nivel no tiene interruptores (`level.switches.length === 0`).
* **`updateWorldInteractables(delta, playerBody, onStatus, onLevelComplete)`**
  * **Qué hace:** Anima interruptores y salida en cada frame, detecta si el jugador activa un interruptor y comprueba si cruza la salida desbloqueada.
  * **Parámetros:**
    * `delta` (`number`): Tiempo transcurrido desde el frame anterior (en segundos), calculado en `main.js`.
    * `playerBody` (`CANNON.Body`): Cuerpo físico del jugador.
    * `onStatus` (`Function`): Callback (`setStatus` de `ui.js`) para mostrar mensajes en pantalla.
    * `onLevelComplete` (`Function`): Callback (`handleLevelComplete` de `main.js`) que avanza al siguiente nivel.
* **`loadHDR()`** y **`loadGroundTexture()`** *(asíncronas)*
  * **Qué hacen:** Cargan el mapa de iluminación ambiental (`.hdr` o `.exr`) mediante `PMREMGenerator` y la textura del piso (`ground.jpg`).
  * **Parámetros:** Ninguno (leen `ASSETS.hdr` y `ASSETS.groundTexture` de `config.js`).
* **`updateCamera(delta, playerRoot)`**
  * **Qué hace:** Mueve la cámara suavemente (`lerp`) detrás de la espalda del jugador y apunta hacia su torso.
  * **Parámetros:**
    * `delta` (`number`): Tiempo de frame en segundos (desde `main.js`).
    * `playerRoot` (`THREE.Group`): Grupo visual del jugador.
* **`handleResize()`**
  * **Qué hace:** Actualiza la relación de aspecto de la cámara y el tamaño del canvas WebGL cuando el usuario redimensiona la ventana del navegador.
  * **Parámetros:** Ninguno (se conecta al evento `window.resize` en `main.js`).

---

## 6. `js/character.js` (Personaje, Animaciones y Controles)

Gestiona el cuerpo físico del jugador, la carga del personaje `.fbx`, el mezclador de animaciones (`AnimationMixer`), el salto y los ataques.

### Funciones de `js/character.js`

* **`createFallbackCharacter()`**
  * **Qué hace:** Construye un muñeco provisional (cápsula + esfera) visible mientras descarga el modelo `.fbx` o si este falla.
  * **Parámetros:** Ninguno.
* **`normalizeCharacterModel(model)`**
  * **Qué hace:** Mide el tamaño original del `.fbx` (`THREE.Box3`), lo escala a la altura exacta de `CONFIG.CHARACTER_HEIGHT`, apoya sus pies en `y = 0` y activa sombras en todas sus mallas.
  * **Parámetros:**
    * `model` (`THREE.Group`): Escena cargada por `FBXLoader`.
* **`loadCharacterModel(onErrorStatus)`** *(asíncrona)*
  * **Qué hace:** Descarga `ASSETS.character`, lo normaliza, reemplaza al muñeco provisional y crea `state.mixer` (`THREE.AnimationMixer`).
  * **Parámetros:**
    * `onErrorStatus` (`Function`): Callback (`setStatus` de `ui.js`) en caso de error.
* **`loadAnimation(name, path)`** *(asíncrona)*
  * **Qué hace:** Carga un archivo `.fbx` de animación, extrae su `AnimationClip` y lo registra como `AnimationAction` en `state.actions[name]`.
  * **Parámetros:**
    * `name` (`string`): Nombre interno (`"idle"`, `"walk"`, `"attack1"`, `"attack2"`, `"defeated"`), clave de `ASSETS.animations`.
    * `path` (`string`): Ruta del `.fbx`, valor de `ASSETS.animations`.
* **`playAnimation(name, fadeDuration = 0.18, timeScale = 1)`**
  * **Qué hace:** Realiza una transición suave (`fadeIn` / `fadeOut`) desde la animación actual hacia la nueva animación solicitada.
  * **Parámetros:**
    * `name` (`string`): Clave de `state.actions`.
    * `fadeDuration` (`number`, opcional): Segundos que dura el fundido entre animaciones.
    * `timeScale` (`number`, opcional): Velocidad de reproducción (`1` = normal).
* **`finishAttack(name)`** / **`setupMixerEvents()`** / **`loadCharacterAndAnimations(onErrorStatus)`**
  * **Qué hacen:** Limpian las variables de ataque al terminar el clip, escuchan el evento `"finished"` del `AnimationMixer` y coordinan la carga completa del personaje y sus clips.
  * **Parámetros:** `name` (`string`) y `onErrorStatus` (`Function`, `setStatus`).
* **`getPlayerForward()`** / **`normalizeAngle(angle)`**
  * **Qué hacen:** Devuelven el vector unitario hacia donde mira el jugador (`THREE.Vector3`) y normalizan cualquier ángulo al rango $[-\pi, \pi]$.
  * **Parámetros:** `angle` (`number` en radianes).
* **`jumpPlayer()`** / **`refreshGroundedState()`**
  * **Qué hacen:** Impulsan al jugador hacia arriba (`velocity.y = CONFIG.JUMP_FORCE`) si está tocando suelo o plataforma, y comprueban en cada frame si sus pies están apoyados en el piso o encima de un obstáculo.
  * **Parámetros:** Ninguno (usan `playerBody`, `state` y `CONFIG`).
* **`updatePlayerMovement(delta)`** / **`updateLocomotionAnimation(delta)`**
  * **Qué hacen:** Rotan al jugador con `A`/`D` (o giro de $180^\circ$ con `S`), lo avanzan con `W` y eligen automáticamente entre `"walk"`, `"idle"` o `"idle2"`.
  * **Parámetros:** `delta` (`number`, tiempo de frame desde `main.js`).
* **`startAttack(type)`** / **`updateAttackTimer(delta)`**
  * **Qué hacen:** Inician el ataque `1` (clic izquierdo) o `2` (clic derecho), abren la ventana de golpeo y descuentan el temporizador hasta finalizar el ataque.
  * **Parámetros:** `type` (`number`: `1` o `2`) y `delta` (`number`).

---

## 7. `js/entities.js` (Enemigos y Cristales de Vida)

* **`clearAllEntities()`**: Elimina todos los enemigos y cristales de la escena y del mundo físico al cambiar de nivel. *(Sin parámetros)*.
* **`createEnemyVisual(type)`** / **`createEnemy(type, x, z)`**: Crean la malla 3D (`IcosahedronGeometry` roja si `type === 1` o azul si `type === 2`), su cuerpo físico y su sensor de daño.
  * **Parámetros:** `type` (`number`: `1` o `2`), `x` y `z` (`number`: coordenadas en el mapa).
* **`getEnemySpawnPosition(level)`** / **`spawnEnemy(level, type)`** / **`createLevelEnemies(level)`**: Calculan una posición válida lejos del jugador y fuera de las cajas para generar oleadas de enemigos.
  * **Parámetros:** `level` (`Object` de `LEVELS`) y `type` (`number`, opcional).
* **`updateEnemyAI(delta, level)`**: Mueve cada enemigo activo directamente hacia la posición `(x, z)` del jugador escalando su velocidad con el tiempo transcurrido.
  * **Parámetros:** `delta` (`number`) y `level` (`Object`).
* **`isEnemyInsideFront180(enemy)`** / **`repelEnemy(enemy)`** / **`processAttackHits()`** / **`removeEnemy(enemy)`** / **`updateRepelledEnemies(delta)`**: Comprueban si el enemigo está delante del jugador durante un ataque del color correspondiente (`type === activeAttack`), lo lanzan hacia atrás con impulso físico, lo encogen hasta escala `0` y lo eliminan.
  * **Parámetros:** `enemy` (`Object` creado en `createEnemy`) y `delta` (`number`).
* **`updateEnemyDamage(delta, onDamage)`**: Si un enemigo está cerca y frente al jugador, aplica daño periódico llamando a `onDamage(-CONFIG.DAMAGE_PERCENT)`.
  * **Parámetros:** `delta` (`number`) y `onDamage` (`Function`: `changeHealth` de `ui.js`).
* **`updateEnemySpawning(delta, level)`**: Genera nuevos enemigos periódicamente hasta el límite permitido del nivel.
  * **Parámetros:** `delta` (`number`) y `level` (`Object`).
* **`createPickupVisual()`** / **`createHealthPickup(x, y, z)`** / **`createLevelPickups(level)`** / **`removePickup(pickup)`** / **`updatePickups(delta, onHeal)`**: Crean los cristales verdes giratorios de curación y curan al jugador cada segundo mientras permanece dentro de su radio.
  * **Parámetros:** `x, y, z` (`number`), `level` (`Object`), `pickup` (`Object`), `delta` (`number`) y `onHeal` (`Function`: `changeHealth`).

---

## 8. `js/ui.js` (Interfaz HTML / HUD)

* **`setStatus(message)`**: Escribe un mensaje informativo en la barra superior (`message`: `string`).
* **`updateLevelHUD(level, totalLevels)`**: Muestra el número/nombre de nivel (`level`: `Object`, `totalLevels`: `number`) e indica cuántos interruptores faltan.
* **`updateHealthBar()`** / **`updateHUD()`**: Actualizan el ancho visual de la barra de vida, el contador de enemigos activos y el reloj `MM:SS`. *(Sin parámetros)*.
* **`showGameOver()`** / **`showVictory()`**: Muestran las pantallas finales HTML correspondientes. *(Sin parámetros)*.
* **`createHealthController(onDefeat)`**: Función de orden superior (*factory*) que devuelve la función `changeHealth(amount)` encargada de sumar/restar vida y disparar `onDefeat` (`defeatPlayer` de `main.js`) si la vida llega a `0`.
  * **Parámetros:** `onDefeat` (`Function`).

---

## 9. `js/main.js` (Bucle Principal y Ciclo de Vida)

* **`getCurrentLevel()`**: Devuelve el objeto `LEVELS[state.currentLevelIndex]` actual. *(Sin parámetros)*.
* **`loadLevel(index)`**: Limpia entidades anteriores, construye la sala con `buildLevelRoom`, coloca al jugador en `playerSpawn` y crea enemigos y cristales del nivel `index` (`number`).
* **`handleLevelComplete()`**: Avanza a `loadLevel(nextIndex)` o activa `showVictory()` si era el último nivel. *(Sin parámetros)*.
* **`defeatPlayer()`**: Detiene controles y animaciones, reproduce `"defeated"` y muestra Game Over. *(Sin parámetros)*.
* **`bindEvents()`**: Conecta teclado (`keydown`/`keyup`), ratón (`mousedown`), pérdida de foco (`blur`), botones de reinicio (`click`) y redimensionado (`resize`). *(Sin parámetros)*.
* **`animate()`**: Bucle continuo (`requestAnimationFrame`) que calcula `delta`, avanza movimientos, físicas (`physicsWorld.step`), colisiones, IA, animaciones (`state.mixer.update`), cámara y finalmente dibuja el frame con `renderer.render(scene, camera)`. *(Sin parámetros)*.
* **`initializeGame()`** *(asíncrona)*: Muestra `"Cargando recursos..."`, espera con `Promise.all` a que carguen texturas, HDR y modelo `.fbx`, oculta la pantalla de carga y arranca `loadLevel(0)`. *(Sin parámetros)*.
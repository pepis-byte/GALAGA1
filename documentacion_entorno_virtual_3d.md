# Documentación técnica: entorno virtual 3D con Three.js y Cannon-es

## 1. Objetivo

Comprender la arquitectura de un entorno 3D interactivo y sus dependencias para disponer de una base ampliable hacia un entorno virtual. El proyecto integra escena, cámara, renderizador, iluminación, panorama HDR, texturas, modelos FBX, animaciones, física, colisiones, sensores, controles y actualización continua.

## 2. Librerías utilizadas

| Librería / módulo | Procedencia | Responsabilidad en el proyecto |
|---|---|---|
| `three` | `three@0.187.0/build/three.module.js` | Núcleo gráfico: `Scene`, `PerspectiveCamera`, `WebGLRenderer`, `Mesh`, geometrías, materiales, luces, vectores, niebla, reloj, animaciones y utilidades matemáticas. |
| `FBXLoader` | `three/addons/loaders/FBXLoader.js` | Complemento de Three.js para cargar modelos y archivos de animación FBX. |
| `RGBELoader` | `three/addons/loaders/RGBELoader.js` | Complemento para cargar imágenes HDR en formato RGBE, usadas como panorama y fuente de iluminación ambiental. |
| `cannon-es` | `cannon-es@0.20.0/dist/cannon-es.js` | Motor de física independiente: mundo, gravedad, cuerpos, formas de colisión, sensores, velocidades, impulsos y eventos de contacto. |
| JavaScript del navegador | API nativa | Eventos de teclado/ratón, temporización, promesas, `requestAnimationFrame`, manipulación DOM y carga de módulos. |
| HTML/CSS | Estándares web | Estructura de la interfaz, paneles de información, barra de vida, carga y pantalla final. |

### 2.1 Importaciones

- `import * as THREE from 'three'`: importa el espacio de nombres principal de Three.js.
- `import { FBXLoader } ...`: importa únicamente el cargador FBX.
- `import { RGBELoader } ...`: importa únicamente el cargador HDR.
- `import * as CANNON from 'cannon-es'`: importa el espacio de nombres del motor físico.

El `importmap` relaciona los nombres cortos (`three`, `three/addons/` y `cannon-es`) con las direcciones CDN. Por ello, el proyecto necesita conexión para descargar esas dependencias cuando no se encuentran almacenadas localmente.

## 3. Organización de recursos

El objeto `CONFIG` concentra parámetros numéricos de comportamiento: dimensiones del mapa, velocidades, vida, daño, curación, distancias, cantidad de entidades, altura del personaje, cámara y niebla. Centralizar estos valores permite ajustar el entorno sin localizar números dispersos por todas las funciones.

El objeto `ASSETS` concentra las rutas de los recursos externos. Las rutas son relativas al documento HTML y deben corresponder con la estructura real del proyecto.

Estructura esperada:

```text
proyecto/
├── index.html
└── assets/
    ├── character/
    │   ├── character.fbx
    │   ├── idle.fbx
    │   ├── idle_2.fbx
    │   ├── walk.fbx
    │   ├── attack_1.fbx
    │   ├── attack_2.fbx
    │   └── defeated.fbx
    └── environment/
        ├── ground.jpg
        └── environment.hdr
```

## 4. Elementos fundamentales de la escena

### 4.1 Escena (`THREE.Scene`)

`scene` es el contenedor principal de los objetos 3D. Recibe el piso, las luces, el personaje, enemigos, obstáculos, objetos de curación y elementos visuales de los límites. `scene.background` establece un fondo y `scene.fog` incorpora niebla mediante `THREE.Fog(color, near, far)`.

### 4.2 Cámara (`THREE.PerspectiveCamera`)

Sintaxis:

```js
new THREE.PerspectiveCamera(fov, aspect, near, far);
```

- `fov`: campo visual vertical en grados.
- `aspect`: relación ancho/alto de la ventana.
- `near`: distancia mínima visible.
- `far`: distancia máxima visible.

La cámara se actualiza en `updateCamera(delta)` para seguir al personaje desde atrás. `camera.lookAt()` establece el punto al que mira.

### 4.3 Renderizador (`THREE.WebGLRenderer`)

El renderizador convierte la escena y la cámara en una imagen WebGL. `setSize()` ajusta el área de dibujo, `setPixelRatio()` controla la resolución según la pantalla y `render(scene, camera)` dibuja cada fotograma.

El código habilita antialiasing, sombras, espacio de color sRGB y mapeo tonal ACES.

### 4.4 Iluminación

- `THREE.HemisphereLight`: iluminación ambiental desde el cielo y el suelo.
- `THREE.DirectionalLight`: luz direccional que simula una fuente distante y proyecta sombras.

`castShadow` habilita la proyección de sombras en el objeto; `receiveShadow` permite recibirlas.

### 4.5 Ambiente HDR 360°

`loadHDR()` carga la imagen HDR con `RGBELoader`. `EquirectangularReflectionMapping` interpreta la textura como una proyección equirectangular. `scene.background` la utiliza como fondo y `scene.environment` la utiliza para iluminación/reflejos de materiales compatibles.

`PMREMGenerator` prepara una representación filtrada del entorno para el cálculo de iluminación basada en imagen. `dispose()` libera el generador una vez procesada la textura.

### 4.6 Piso y textura

`THREE.PlaneGeometry(width, height)` crea la superficie. La rotación `-Math.PI / 2` la coloca horizontalmente. `MeshStandardMaterial` proporciona un material físicamente basado. `loadGroundTexture()` usa `THREE.TextureLoader`, configura repetición (`RepeatWrapping`), espacio de color y anisotropía, y asigna la textura a `ground.material.map`.

### 4.7 Geometrías, mallas y grupos

- `THREE.Geometry`: define la forma.
- `THREE.Material`: define color y respuesta a la luz.
- `THREE.Mesh(geometry, material)`: combina geometría y material en un objeto visible.
- `THREE.Group`: agrupa objetos para moverlos o rotarlos como una unidad.

El proyecto utiliza `PlaneGeometry`, `BoxGeometry`, `CapsuleGeometry`, `SphereGeometry`, `IcosahedronGeometry`, `OctahedronGeometry` y `TorusGeometry`.

## 5. Integración de modelos FBX y animaciones

`FBXLoader` carga el modelo principal. `normalizeCharacterModel(model)` calcula su caja envolvente mediante `THREE.Box3`, mide su altura, escala el modelo a `CONFIG.CHARACTER_HEIGHT`, lo centra horizontalmente y coloca sus pies en el plano del suelo.

`THREE.AnimationMixer` administra las animaciones del modelo. `mixer.clipAction(clip)` obtiene una acción a partir de un `AnimationClip`. `playAnimation()` configura peso, velocidad, reinicio y fundido de entrada/salida. `mixer.update(delta)` avanza las animaciones en cada fotograma.

Las acciones se guardan en `actions`, usando como clave el nombre lógico (`idle`, `walk`, `attack1`, etc.). `ASSETS.animations` proporciona las rutas. Los clips `idle` y `walk` se repiten; las demás animaciones se reproducen una vez.

## 6. Motor físico Cannon-es

`new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) })` crea el mundo físico con gravedad. `CANNON.Body` representa un cuerpo y `addShape()` agrega su forma de colisión.

- `mass: 0`: cuerpo estático.
- `mass` mayor que cero: cuerpo dinámico.
- `CANNON.Box`, `CANNON.Sphere`, `CANNON.Cylinder` y `CANNON.Plane`: formas físicas.
- `isTrigger: true`: cuerpo sensor que detecta contactos sin actuar como una superficie sólida convencional.
- `CANNON.Body.KINEMATIC`: cuerpo cuya posición se controla desde el código.
- `applyImpulse()`: aplica un impulso físico.
- `physicsWorld.step(fixedTimeStep, delta, maxSubSteps)`: avanza la simulación.

`GROUP` define máscaras de colisión para separar jugador, enemigos, obstáculos, objetos, piso, sensores y paredes.

## 7. Funciones definidas: propósito, parámetros y procedencia

En el archivo HTML documentado se agrega un comentario JSDoc antes de cada función. La siguiente referencia agrupa las funciones según su responsabilidad.

### 7.1 Entorno y recursos

| Función | Parámetros | Procedencia de datos y responsabilidad |
|---|---|---|
| `loadHDR()` | Ninguno | `ASSETS.hdr`, `renderer`, `scene`; carga panorama HDR y entorno de iluminación. |
| `loadGroundTexture()` | Ninguno | `ASSETS.groundTexture`, `ground`, `renderer`; carga y asigna textura. |
| `createWall(x,y,z,width,height,depth)` | Coordenadas y dimensiones | Recibe valores de `createWorldBoundaries`; crea pared visual y física. |
| `createWorldBoundaries()` | Ninguno | Usa `CONFIG.MAP_SIZE`; crea cuatro paredes mediante `createWall`. |
| `createStaticObstacle(data)` | Objeto con `x,z,w,h,d` | Recibe elementos de `obstacleDefinitions`; crea malla y cuerpo físico. |
| `createFallbackCharacter()` | Ninguno | Usa primitivas de Three.js; crea un personaje provisional. |

### 7.2 Modelos y animaciones

| Función | Parámetros | Procedencia de datos y responsabilidad |
|---|---|---|
| `normalizeCharacterModel(model)` | `model` | Objeto FBX recibido del cargador; normaliza tamaño, centro y sombras. |
| `loadCharacterModel()` | Ninguno | Usa `ASSETS.character`, `fbxLoader`, `modelOffset`; carga el modelo y crea `mixer`. |
| `loadAnimation(name,path)` | Nombre lógico y ruta FBX | Los valores provienen de `ASSETS.animations`; registra una acción en `actions`. |
| `playAnimation(name,fadeDuration,timeScale)` | Nombre, transición y velocidad | `name` es una clave de `actions`; cambia la animación activa. |
| `finishAttack(name)` | Nombre de ataque | Recibe el identificador de la acción finalizada; limpia el estado de ataque. |
| `setupMixerEvents()` | Ninguno | Usa `mixer` y `actions`; escucha el evento `finished`. |
| `loadCharacterAndAnimations()` | Ninguno | Coordina carga del FBX, clips y animación inicial. |

### 7.3 Entidades y comportamiento

| Función | Parámetros | Procedencia de datos y responsabilidad |
|---|---|---|
| `createEnemyVisual(type)` | Tipo de enemigo | `type` determina color; crea grupo visual Three.js. |
| `createEnemy(type,x,z)` | Tipo y posición | `spawnEnemy()` aporta los valores; crea cuerpo, sensor y registro. |
| `getEnemySpawnPosition()` | Ninguno | Usa posición del jugador, configuración y obstáculos; devuelve coordenadas. |
| `spawnEnemy(type)` | Tipo opcional | Usa `getEnemySpawnPosition()` y llama a `createEnemy()`. |
| `createInitialEnemies()` | Ninguno | Usa `CONFIG.INITIAL_ENEMIES`; genera el grupo inicial. |
| `updateEnemyAI(delta)` | Tiempo del fotograma | `delta` procede de `animate()`; actualiza velocidades hacia el jugador. |
| `getPlayerForward()` | Ninguno | Usa la rotación de `playerRoot`; devuelve un vector Three.js. |
| `isEnemyInsideFront180(enemy)` | Enemigo | Recibe una entidad de `enemies`; evalúa el semicírculo frontal. |
| `repelEnemy(enemy)` | Enemigo | Aplica impulso Cannon-es y desactiva sensor. |
| `processAttackHits()` | Ninguno | Consulta ataque activo, ventana, enemigos, distancia y orientación. |
| `startAttack(type)` | Tipo 1 o 2 | Se invoca desde `mousedown`; inicia animación y ventana de impacto. |

### 7.4 Objetos de curación y vida

| Función | Parámetros | Procedencia de datos y responsabilidad |
|---|---|---|
| `createPickupVisual()` | Ninguno | Crea cristal y anillo con geometrías Three.js. |
| `getPickupSpawnPosition()` | Ninguno | Usa jugador y obstáculos; devuelve posición aleatoria. |
| `createHealthPickup(x,z)` | Coordenadas | Recibidas de `getPickupSpawnPosition()`; crea objeto y sensor. |
| `spawnPickup()` | Ninguno | Coordina posición y creación de curación. |
| `createInitialPickups()` | Ninguno | Usa `CONFIG.MAX_PICKUPS`; crea objetos iniciales. |
| `updateHealthBar()` | Ninguno | Usa `health`, `CONFIG.MAX_HEALTH` y referencias DOM. |
| `changeHealth(amount)` | Variación de vida | Valor positivo o negativo; limita vida y verifica derrota. |
| `removePickup(pickup)` | Objeto de curación | Lo elimina de física, escena y arreglo. |
| `updatePickups(delta)` | Tiempo del fotograma | Actualiza curación progresiva y desaparición del objeto. |
| `updateEnemyDamage(delta)` | Tiempo del fotograma | Calcula daño por contacto y orientación. |

### 7.5 Movimiento, cámara y actualización

| Función | Parámetros | Procedencia de datos y responsabilidad |
|---|---|---|
| `removeEnemy(enemy)` | Enemigo | Elimina cuerpos, malla y referencias. |
| `updateRepelledEnemies(delta)` | Tiempo del fotograma | Actualiza escala y temporizador; elimina enemigos al terminar. |
| `normalizeAngle(angle)` | Ángulo en radianes | Normaliza la diferencia angular. |
| `updatePlayerMovement(delta)` | Tiempo del fotograma | Lee `keys`, rota `playerRoot` y modifica velocidad de `playerBody`. |
| `updateLocomotionAnimation(delta)` | Tiempo del fotograma | Selecciona animación según controles y temporizador de inactividad. |
| `defeatPlayer()` | Ninguno | Detiene movimiento y muestra la interfaz final. |
| `updateVisualPositions()` | Ninguno | Sincroniza posiciones Cannon → Three.js. |
| `updateSensorPositions()` | Ninguno | Sincroniza sensores con cuerpos físicos. |
| `resetCollisionFlags()` | Ninguno | Reinicia indicadores de contacto. |
| `updateCamera(delta)` | Tiempo del fotograma | Sigue al jugador y suaviza el movimiento de cámara. |
| `updateEnemySpawning(delta)` | Tiempo del fotograma | Controla cantidad e intervalo de aparición de enemigos. |
| `updatePickupSpawning(delta)` | Tiempo del fotograma | Controla reaparición de curaciones. |
| `updateHUD()` | Ninguno | Actualiza reloj y contador de enemigos. |
| `setStatus(message)` | Texto | Actualiza el panel de estado DOM. |
| `clampPlayerToMap()` | Ninguno | Limita la posición del cuerpo del jugador al mapa. |
| `updateAttackTimer(delta)` | Tiempo del fotograma | Finaliza el estado de ataque por temporizador. |
| `animate()` | Ninguno | Coordina todas las actualizaciones y renderiza la escena. |
| `initializeGame()` | Ninguno | Crea elementos iniciales y carga recursos asíncronos. |

## 8. Variables principales y origen de sus valores

| Variable | Origen | Uso |
|---|---|---|
| `CONFIG` | Definición local | Parámetros centrales de la simulación. |
| `ASSETS` | Definición local | Rutas a modelos, animaciones, textura y HDR. |
| `scene` | `new THREE.Scene()` | Contenedor gráfico. |
| `camera` | `new THREE.PerspectiveCamera()` | Punto de vista. |
| `renderer` | `new THREE.WebGLRenderer()` | Dibujo WebGL. |
| `physicsWorld` | `new CANNON.World()` | Simulación física. |
| `playerBody` | `new CANNON.Body()` | Cuerpo físico del jugador. |
| `playerRoot` | `new THREE.Group()` | Raíz visual del jugador. |
| `modelOffset` | `new THREE.Group()` | Corrección de orientación del modelo. |
| `mixer` | `new THREE.AnimationMixer(character)` | Control de animaciones FBX. |
| `actions` | Objeto local | Acciones registradas por `loadAnimation()`. |
| `keys` | Objeto local | Estados de teclas actualizados por eventos `keydown`/`keyup`. |
| `enemies` | Arreglo local | Entidades creadas por `createEnemy()`. |
| `pickups` | Arreglo local | Objetos creados por `createHealthPickup()`. |
| `obstacles` | Arreglo local | Obstáculos creados por `createStaticObstacle()`. |
| `enemyByBody` | `new Map()` | Relaciona cuerpos Cannon con su entidad lógica. |
| `delta` | `clock.getDelta()` en `animate()` | Tiempo transcurrido desde el fotograma anterior. |
| `UP` | `new THREE.Vector3(0,1,0)` | Eje vertical usado para rotaciones. |

### 8.1 Procedencia de los parámetros

- **Parámetros de configuración:** se consultan desde `CONFIG`, por ejemplo `CONFIG.PLAYER_SPEED`.
- **Parámetros de recursos:** se consultan desde `ASSETS`.
- **Parámetros de tiempo:** `delta` se calcula en `animate()` y se transmite a funciones de actualización.
- **Parámetros de eventos:** `event` es proporcionado por el navegador en eventos como `keydown`, `mousedown`, `click` o `collide`.
- **Parámetros de entidades:** objetos como `enemy` y `pickup` se originan en las funciones que los construyen y se almacenan en arreglos.
- **Parámetros de carga:** `model`, `clip` y `event.action` proceden de los cargadores y del sistema de animación de Three.js.

## 9. Flujo de ejecución

1. El navegador interpreta HTML y CSS y resuelve el `importmap`.
2. JavaScript importa Three.js, FBXLoader, RGBELoader y Cannon-es.
3. Se definen parámetros, rutas, variables, escena, cámara, renderizador y luces.
4. Se crea el piso, los límites, obstáculos y cuerpos físicos.
5. `animate()` comienza a solicitar fotogramas mediante `requestAnimationFrame`.
6. `initializeGame()` crea entidades iniciales y carga textura, HDR, modelo y animaciones.
7. En cada fotograma se actualizan controles, IA, sensores y mundo físico.
8. Se procesan contactos, daño, ataques, curaciones y temporizadores.
9. Se sincronizan objetos visuales con cuerpos físicos y se actualiza la cámara.
10. `renderer.render(scene,camera)` presenta el resultado.

## 10. Sintaxis recurrente de Three.js

```js
const group = new THREE.Group();
scene.add(group);

const geometry = new THREE.BoxGeometry(width, height, depth);
const material = new THREE.MeshStandardMaterial({ color: 0xffffff });
const mesh = new THREE.Mesh(geometry, material);
group.add(mesh);

mesh.position.set(x, y, z);
mesh.rotation.y = angle;
mesh.scale.setScalar(scale);
```

Para crear un objeto nuevo se construye su geometría, se asigna un material, se combinan ambos en una malla y se añade a la escena o a un grupo que ya pertenezca a la escena.

## 11. Sintaxis recurrente de Cannon-es

```js
const body = new CANNON.Body({
    mass: 0,
    position: new CANNON.Vec3(x, y, z)
});

body.addShape(
    new CANNON.Box(new CANNON.Vec3(width / 2, height / 2, depth / 2))
);

physicsWorld.addBody(body);
```

El cuerpo físico se construye de forma independiente de la malla visual. La sincronización entre ambos debe realizarse explícitamente, como se hace en `updateVisualPositions()`.

## 12. Consideraciones para convertir la base en un entorno virtual

1. **Separar módulos:** dividir escena, recursos, entidades, física, controles, interfaz y ciclo de actualización en archivos JavaScript independientes.
2. **Crear un gestor de recursos:** centralizar carga, progreso, errores y liberación de modelos, texturas y audio.
3. **Usar entidades reutilizables:** definir funciones o clases para objetos del mundo, personajes, puertas, mobiliario y elementos interactivos.
4. **Separar visual y colisión:** usar geometrías detalladas para renderizado y formas simples para colisiones.
5. **Optimizar escenas grandes:** incorporar instancing, niveles de detalle, frustum culling y carga por zonas cuando el tamaño del mundo lo requiera.
6. **Mejorar navegación:** añadir controles de cámara, navegación del usuario, colisiones del avatar y, si hace falta, un sistema de navegación para personajes no controlados.
7. **Incorporar interacción:** raycasting para seleccionar objetos, interfaces contextuales y eventos de proximidad.
8. **Diseñar persistencia:** guardar configuración y estado de la experiencia si se requiere continuidad entre sesiones.
9. **Preparar mult usuario:** si el entorno será compartido, diseñar una capa de red y sincronización de estados; Three.js y Cannon-es no proporcionan por sí solos un sistema multijugador.
10. **Accesibilidad y rendimiento:** controles alternativos, límites de movimiento, escalabilidad de resolución y pruebas en los equipos objetivo.

## 13. Observaciones técnicas sobre el código actual

- El modelo visual del personaje se sustituye por el FBX cuando la carga tiene éxito; el cuerpo físico continúa siendo el cilindro Cannon-es. Esto permite conservar una colisión sencilla sin depender de la geometría detallada del modelo.
- Los obstáculos y paredes tienen representación gráfica y cuerpo físico por separado.
- El código crea `attackSensor` y sensores individuales de enemigos; las máscaras `GROUP` determinan qué pares pueden generar contacto.
- `updateVisualPositions()` sincroniza las coordenadas del personaje y enemigos, mientras `updateSensorPositions()` actualiza los sensores.
- `updateCamera()` declara `currentTarget` y `lookPoint`, pero ambos no intervienen en el resultado actual. Pueden retirarse si no se van a utilizar.
- `currentAnimationName` se asigna en `playAnimation()`, aunque no participa en otras decisiones del flujo mostrado.
- `enemy.inAttackArea` se marca mediante el sensor de ataque, pero `processAttackHits()` realiza sus comprobaciones de tipo, semicírculo y distancia directamente; la bandera no se utiliza para decidir el impacto.
- El cuerpo del piso se agrega al mundo físico con `physicsWorld.addBody(floorBody)`, y el suelo visual se agrega a `scene`; ambos son elementos independientes.
- La pantalla de derrota reinicia la página completa mediante `window.location.reload()`. Un reinicio interno requeriría restablecer explícitamente los cuerpos, arreglos, temporizadores, vida y estados.

## 14. Conclusión

El proyecto constituye una base funcional para el desarrollo de un entorno 3D interactivo porque integra los componentes esenciales de una escena tridimensional: representación gráfica, cámara, iluminación, texturizado, ambiente HDR, modelos animados, física y control del usuario. La separación entre Three.js y Cannon-es permite que la representación visual y el comportamiento físico evolucionen de forma independiente, facilitando la incorporación de modelos más complejos y escenarios con mayor nivel de detalle.

Para avanzar hacia un entorno virtual, el siguiente paso consiste en convertir esta estructura centrada en una arena de supervivencia en una arquitectura modular y reutilizable, donde la carga de recursos, creación de objetos, navegación, interacción y administración del mundo estén desacopladas de las reglas específicas del minijuego.

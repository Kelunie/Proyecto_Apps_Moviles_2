# RISK Halloween - Server

Backend en Node.js + Socket.IO para el juego por turnos estilo RISK/Halloween.

## 1) Que hace este servidor

- Maneja partidas en tiempo real con Socket.IO.
- Administra fases del juego:
  - `lobby`
  - `pairing` (equipos)
  - `card_shop` (compra de cartas)
  - `vp_transfer` (intercambio de puntos/cartas entre aliados)
  - `planning`
  - `resolving`
  - `finished`
- Gestiona monstruos, recompensas, cartas, bots y orden de turno.
- Expone archivos estaticos de cartas y monstruos para frontend.

## 2) Requisitos

- Node.js 20+
- npm 10+
- MongoDB (Atlas o local)

## 3) Instalacion (proyecto RISK en local)

1. Entrar a la carpeta del server.
2. Instalar dependencias:

```bash
npm install
```

3. Crear archivo `.env` en la raiz con:

```env
MONGODB_URI=mongodb+srv://usuario:password@cluster.mongodb.net/risk_halloween
PORT=3000
```

Notas:

- `MONGODB_URI` es obligatorio.
- `PORT` es opcional (por defecto usa `3000`).

4. Ejecutar en desarrollo:

```bash
npm run dev
```

5. Ejecutar en modo normal:

```bash
npm start
```

## 4) Endpoints HTTP utiles

- `GET /` -> health simple del server.
- `GET /cards/catalog` -> catalogo de cartas con metadata visual (bordes/colores, costo, imagen).
- `GET /games/:id` -> estado completo de juego (debug).
- `GET /monster-gallery.html` -> preview visual de monstruos.
- `GET /card-gallery.html` -> preview visual de cartas.
- `GET /monsters/...` y `GET /cards/...` -> assets estaticos.

## 5) Scripts disponibles

- `npm start` -> levanta el server con Node.
- `npm run dev` -> levanta el server con nodemon.

## 6) Estructura del proyecto y explicacion archivo por archivo

### Raiz

- `package.json`
  - Dependencias, scripts y metadata del proyecto.
- `package-lock.json`
  - Lockfile de npm.
- `.env`
  - Variables de entorno (`MONGODB_URI`, `PORT`).
- `test-client.js`
  - Script de prueba de cliente Socket.IO basico.
- `test-cards.js`
  - Prueba funcional del flujo de cartas/combate.
- `test-rewards.js`
  - Prueba de recompensas.
- `debug-test.js`
  - Script auxiliar de depuracion.
- `check-db.js`
  - Verificacion de conexion/estado de DB.
- `README.md`
  - Esta documentacion.

### public/

- `public/monster-gallery.html`
  - Vista web para revisar imagenes de monstruos tipo cartas.
- `public/card-gallery.html`
  - Vista web para revisar cartas y su estilo visual por tipo.
- `public/monsters/*`
  - Imagenes de monstruos.
- `public/cards/*`
  - Imagenes de cartas.

### src/

- `src/index.js`
  - Punto de entrada del servidor.
  - Configura Express, Socket.IO y rutas HTTP.
  - Contiene eventos de juego (crear, unirse, iniciar, comprar, transferir, planificar, resolver).
- `src/mongo.js`
  - Conexion a MongoDB usando `MONGODB_URI`.
- `src/constants.js`
  - Constantes globales del juego (min/max jugadores, puntos iniciales, ids de cartas por tipo).

### src/models/

- `src/models/Game.js`
  - Esquema principal de partida:
  - jugadores, equipos, fases, monstruos, planes de ataque, transferencias, log publico, etc.
- `src/models/GameEvent.js`
  - Event sourcing/auditoria de eventos importantes del juego.

### src/domain/

- `src/domain/gameEngine.js`
  - Logica de engine general:
  - orden de turno por VP y setup aleatorio de monstruos.
- `src/domain/monsters.js`
  - Utilidades para monstruos:
  - buscar monstruo, validar battlefield, reemplazos al morir, etc.
- `src/domain/combat.js`
  - Reglas de dano/efectos por arma/carta.
- `src/domain/rewards.js`
  - Distribucion de recompensas al matar monstruos (VP, piezas, cartas).
- `src/domain/alliances.js`
  - Creacion/validacion de equipos y utilidades de alianzas.
- `src/domain/bots.js`
  - Comportamiento de bots:
  - autocompletar lobby, compra automatica, ready en fases y planificacion de ataques.
- `src/domain/cards.js`
  - Validaciones y operaciones de inventario de cartas:
  - agregar/remover, consumo, compra posible por costo, etc.
- `src/domain/weapons.js`
  - Catalogo de cartas/armas con:
  - tipo (ataque/soporte), subtipo (basic/special/support), costo, imagen y estilo UI.
- `src/domain/gameHelpers.js`
  - Helpers generales (shuffle, conflictos de version, readiness por fase).
- `src/domain/sanitize.js`
  - Sanitiza estado antes de enviarlo al cliente:
  - oculta info sensible (vida actual de monstruos, planes privados, etc.).

## 7) Flujo de juego actual (alto nivel)

1. `game:create`
2. `game:join`
3. `game:start`
4. Equipos (`pairing`) o autoequipos
5. `card_shop` (compra de cartas)
6. `vp_transfer` (intercambio de VP/cartas entre aliados)
7. `planning`
8. `round:resolve`
9. Repite desde `card_shop` hasta `finished`

## 8) Eventos Socket importantes

- Juego:
  - `game:create`
  - `game:join`
  - `game:start`
  - `game:state` (salida del server)
- Equipos:
  - `alliance:create`
  - `alliances:lock`
- Tienda y transferencias:
  - `shop:buy-card`
  - `alliance:transfer-vp`
  - `alliance:transfer-card`
- Ronda:
  - `round:ready`
  - `attack:plan`
  - `round:resolve`
  - `scanner:use`

## 9) Troubleshooting rapido

### Error: `Falta MONGODB_URI en .env`

- Crear o corregir `.env` con `MONGODB_URI` valido.

### Error: `EADDRINUSE: address already in use :::3000`

- Ya hay otro proceso Node usando el puerto.
- En PowerShell:

```powershell
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
```

### `node src/index.js` termina con codigo 1

- Revisar primero `MONGODB_URI` y puerto ocupado.
- Verificar sintaxis:

```bash
node --check src/index.js
```

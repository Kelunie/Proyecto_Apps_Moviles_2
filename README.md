# RISK Halloween - Server

Backend en Node.js + Socket.IO para el juego por turnos.

## 1) Que hace este servidor

- Maneja partidas en tiempo real con Socket.IO.
- Las salas son solo para jugadores humanos, sin bots.
- Cada sala se crea con host e `inviteCode` para invitar al resto.
- Administra fases del juego:
  - `lobby`
  - `pairing` (equipos)
  - `card_shop` (compra de cartas)
  - `vp_transfer` (intercambio de puntos/cartas entre aliados)
  - `planning`
  - `resolving`
  - `finished`
- Gestiona monstruos, recompensas, cartas y orden de turno.
- Guarda todos los eventos importantes por partida en MongoDB con orden secuencial.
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

## 4) Como esta pensado el proyecto

Esta parte es importante para el uso que va a hacer la interfaz.

### Responsabilidad del server

El server es la fuente de verdad del juego. Eso significa que el server:

- crea y cierra salas
- decide quien puede entrar o salir
- valida si ya se puede iniciar la partida
- controla en que fase esta el juego
- controla alianzas
- valida compras, cartas, transferencias y ataques
- calcula dano, recompensas y resolucion de ronda
- guarda el historial del juego en MongoDB
- emite el estado actualizado para que el frontend solo lo dibuje

### Responsabilidad del frontend

La app o interfaz grafica no deberia implementar reglas propias del juego. El frontend deberia:

- mostrar pantallas y botones segun la fase actual
- pedir nombre o datos del usuario ya creado en la app
- llamar a APIs HTTP para listar salas, catalogos o historial
- conectarse por Socket.IO para crear sala, unirse, jugar y escuchar cambios
- mostrar mensajes de error que devuelve el server
- renderizar el `game:state` que manda el server

### Regla practica importante

Si hay una duda entre lo que cree el frontend y lo que responda el server, siempre manda el server.

Eso evita bugs como:

- dejar comprar una carta cuando ya no alcanza el VP
- dejar transferir a alguien que no es aliado
- dejar atacar fuera de turno
- dejar empezar la partida sin jugadores suficientes

## 5) Guia rapida para el frontend

Si alguien quiere integrar la UI sin leer todo el codigo del server, este es el flujo minimo recomendado:

### Caso 1: crear una partida

1. El usuario ya existe en la app del telefono.
2. La app abre Socket.IO con el server.
3. La app emite `game:create` con `hostUserId` y `hostName`.
4. El server responde con `gameId` e `inviteCode`.
5. La app muestra el codigo de invitacion o comparte ese codigo.
6. La app escucha `game:state` para actualizar la pantalla del lobby.

### Caso 2: encontrar y unirse a una partida

Hay dos caminos:

- pedir `GET /games/open` para mostrar salas abiertas
- o usar `inviteCode` y hacer `game:join`

Flujo recomendado:

1. La app lista salas con `GET /games/open` o pide un codigo manual.
2. La app abre Socket.IO.
3. La app emite `game:join` con `gameId` o `inviteCode`, mas `userId` y `name`.
4. El server responde con `gameId`, `inviteCode` y `status`.
5. La app empieza a escuchar `game:state`.

### Caso 3: jugar una partida ya iniciada

El frontend deberia mirar dos cosas todo el tiempo:

- `phase` para saber que acciones mostrar
- `turn` para saber si es el turno del usuario o si debe esperar

### Caso 4: reconstruir una partida o mostrar historial

Para eso usar:

- `GET /games/:id/events` si queres todo el timeline
- `GET /games/:id/events?visibility=public` si queres solo lo publico
- `GET /games/:id/spectator` si queres un estado listo para observacion

## 6) Que debe usar el frontend segun la necesidad

### Si la pantalla necesita estado actual del juego

Usar `game:state`.

Ese evento es el mas importante de todos porque representa el estado actual listo para dibujarse.

### Si la pantalla necesita historial o timeline

Usar `GET /games/:id/events`.

### Si la pantalla necesita una lista de salas

Usar `GET /games/open`.

### Si la pantalla necesita cartas disponibles

Usar `GET /cards/catalog`.

### Si la pantalla necesita modo observador

Usar `GET /games/:id/spectator`.

## 7) APIs HTTP del server

El server expone estas APIs HTTP para consulta. Toda la logica del juego vive en el server: validaciones, fases, compra de cartas, alianzas, ataques, resolucion de ronda, persistencia en MongoDB y timeline de eventos. El frontend solo tiene que enviar acciones validas y renderizar la respuesta.

### `GET /`

Uso:

```http
GET /
```

Respuesta:

```json
{
  "ok": true,
  "name": "Halloween Monsters Server"
}
```

### `GET /cards/catalog`

Devuelve el catalogo de cartas/armas configuradas en el server.

Uso:

```http
GET /cards/catalog
```

Respuesta:

```json
{
  "ok": true,
  "cards": [
    {
      "id": "dagger",
      "name": "Dagger",
      "type": "attack"
    }
  ]
}
```

### `GET /games/open`

Lista las salas en estado `lobby` para que otro usuario pueda encontrarlas sin tener el `gameId`.

Uso:

```http
GET /games/open
```

Respuesta:

```json
{
  "ok": true,
  "rooms": [
    {
      "gameId": "...",
      "inviteCode": "ABC123",
      "status": "lobby",
      "phase": "lobby",
      "host": {
        "userId": "user_1",
        "name": "Julio"
      },
      "playerCount": 3,
      "minPlayers": 5,
      "maxPlayers": 10,
      "createdAt": "2026-04-11T...",
      "updatedAt": "2026-04-11T..."
    }
  ]
}
```

### `GET /games/:id`

Devuelve el documento completo del juego. Es util para debug y backoffice, no como API principal del cliente.

Uso:

```http
GET /games/:id
```

Respuesta:

```json
{
  "_id": "...",
  "status": "active",
  "phase": "planning",
  "hostUserId": "user_1",
  "inviteCode": "ABC123",
  "players": [],
  "pairs": [],
  "plannedAttacks": []
}
```

### `GET /games/:id/events`

Devuelve el timeline persistido del juego. Es la API principal para reconstruir historial o sincronizar UI.

Parámetros opcionales:

- `visibility=public` para traer solo eventos visibles para todos.
- `limit=100` para limitar cantidad de eventos, con maximo `500`.

Uso:

```http
GET /games/:id/events
GET /games/:id/events?visibility=public&limit=100
```

Respuesta:

```json
{
  "ok": true,
  "game": {
    "gameId": "...",
    "status": "active",
    "phase": "vp_transfer",
    "roundNumber": 2,
    "inviteCode": "ABC123",
    "hostUserId": "user_1"
  },
  "events": [
    {
      "sequence": 1,
      "type": "GAME_CREATED",
      "category": "lobby",
      "visibility": "public",
      "summary": "Julio created the lobby.",
      "actor": {
        "userId": "user_1",
        "name": "Julio"
      },
      "phase": "lobby",
      "roundNumber": 1,
      "createdAt": "2026-04-11T...",
      "data": {
        "hostName": "Julio",
        "inviteCode": "ABC123"
      }
    }
  ]
}
```

### `GET /games/:id/spectator`

Devuelve el estado sanitizado del juego y los eventos publicos. Sirve para modo espectador o una vista de seguimiento sin datos privados.

Uso:

```http
GET /games/:id/spectator
```

Respuesta:

```json
{
  "ok": true,
  "game": {
    "status": "active",
    "phase": "planning",
    "players": [],
    "monsters": [],
    "reserveCount": 4,
    "turn": {
      "index": 0,
      "isYourTurn": false,
      "playersAheadOfYou": null,
      "playersRemainingThisRound": 5
    }
  },
  "events": []
}
```

### Assets estaticos

- `GET /monster-gallery.html`
- `GET /card-gallery.html`
- `GET /monsters/...`
- `GET /cards/...`

## 8) Scripts disponibles

- `npm start` -> levanta el server con Node.
- `npm run dev` -> levanta el server con nodemon.

## 9) Estructura del proyecto y explicacion archivo por archivo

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
  - jugadores, host, `inviteCode`, fases, monstruos, planes de ataque, transferencias y timeline publico.
- `src/models/GameEvent.js`
  - Event sourcing/auditoria por partida con `sequence`, `summary`, `visibility`, `actor` y `payload`.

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
- `src/domain/gameEvents.js`
  - Normaliza la forma de guardar eventos para que los GET sean faciles de consumir.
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

## 10) Flujo de juego actual (alto nivel)

1. `game:create`
2. Compartir `inviteCode` o mostrar la sala en `GET /games/open`
3. `game:join`
4. Equipos (`pairing`) o autoequipos
5. `card_shop` (compra de cartas)
6. `vp_transfer` (intercambio de VP/cartas entre aliados)
7. `planning`
8. `round:resolve`
9. Repite desde `card_shop` hasta `finished`

## 11) Que hacer en cada fase del juego

Esto le sirve mucho al frontend para decidir que botones o pantallas mostrar.

### Fase `lobby`

Que mostrar:

- lista de jugadores de la sala
- host actual
- codigo de invitacion
- boton para salir de la sala
- boton para iniciar partida solo si el usuario es host

Eventos que normalmente se usan:

- `game:create`
- `game:join`
- `game:leave`
- `game:start`

### Fase `pairing`

Que mostrar:

- lista de jugadores
- alianzas creadas
- selector para formar alianza
- boton para bloquear alianzas

Eventos que normalmente se usan:

- `alliance:create`
- `alliances:lock`

### Fase `card_shop`

Que mostrar:

- cartas disponibles del catalogo
- VP actual del jugador
- cartas que ya compro
- boton de listo

Eventos que normalmente se usan:

- `shop:buy-card`
- `round:ready`

### Fase `vp_transfer`

Que mostrar:

- aliados del jugador
- opcion para transferir VP
- opcion para transferir carta
- opcion para usar scanner
- boton de listo

Eventos que normalmente se usan:

- `alliance:transfer-vp`
- `alliance:transfer-card`
- `scanner:use`
- `round:ready`

### Fase `planning`

Que mostrar:

- monstruos actuales
- cartas del jugador
- si es su turno o no
- selector de arma, soporte y objetivo
- boton para confirmar ataque
- boton para resolver ronda cuando todos hayan planeado

Eventos que normalmente se usan:

- `attack:plan`
- `round:resolve`

### Fase `resolving`

Que mostrar:

- animacion o pantalla de espera
- resultado del combate
- timeline de eventos o resumen de kills

Normalmente el frontend espera el nuevo `game:state` y/o consulta eventos.

### Fase `finished`

Que mostrar:

- ranking final
- ganador
- resumen de partida
- historial de eventos

Usar especialmente:

- `GET /games/:id/events`
- `GET /games/:id/spectator`

## 12) API Socket.IO

Todos estos eventos usan callback `cb` con respuesta tipo:

```json
{ "ok": true }
```

o en caso de error:

```json
{ "ok": false, "error": "..." }
```

### `game:create`

Crea una sala nueva o devuelve la sala `lobby` existente del mismo host.

Payload:

```json
{
  "hostUserId": "user_1",
  "hostName": "Julio"
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "gameId": "...",
  "inviteCode": "ABC123",
  "reused": false
}
```

### `game:join`

Permite unirse por `gameId` o por `inviteCode`.

Payload:

```json
{
  "gameId": "...",
  "inviteCode": "ABC123",
  "userId": "user_2",
  "name": "Ana"
}
```

Notas:

- Hay que mandar `gameId` o `inviteCode`.
- Si el usuario ya estaba en la partida, el server lo toma como reconexion.

Respuesta exitosa:

```json
{
  "ok": true,
  "gameId": "...",
  "inviteCode": "ABC123",
  "status": "lobby"
}
```

### `game:leave`

Solo funciona mientras la partida sigue en `lobby`.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_2"
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "roomClosed": false
}
```

### `game:start`

Solo el host puede iniciar. El server valida minimo de jugadores y prepara la fase inicial.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1",
  "autoAlliances": true
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "phase": "card_shop",
  "players": 5,
  "inviteCode": "ABC123",
  "autoAlliances": true
}
```

### `alliance:create`

Se usa cuando `autoAlliances` fue `false` y la partida esta en fase `pairing`.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1",
  "members": ["user_2", "user_3"]
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "pairId": "alliance_xxx",
  "members": ["user_1", "user_2", "user_3"]
}
```

### `alliances:lock`

Valida alianzas, crea monstruos y arranca `card_shop`.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1"
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "phase": "card_shop",
  "roundNumber": 1
}
```

### `shop:buy-card`

Compra cartas durante `card_shop`.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1",
  "cardId": "poison",
  "quantity": 1
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "cardId": "poison",
  "quantity": 1,
  "remainingVictoryPoints": 5
}
```

### `alliance:transfer-vp`

Transfiere puntos entre aliados durante `vp_transfer`.

Payload:

```json
{
  "gameId": "...",
  "fromUserId": "user_1",
  "toUserId": "user_2",
  "amount": 2
}
```

Respuesta exitosa:

```json
{
  "ok": true
}
```

### `alliance:transfer-card`

Transfiere una carta entre aliados durante `vp_transfer`.

Payload:

```json
{
  "gameId": "...",
  "fromUserId": "user_1",
  "toUserId": "user_2",
  "cardId": "scanner"
}
```

### `scanner:use`

Consume una carta scanner y devuelve monstruos visibles con HP actual.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1"
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "monsters": [
    {
      "slotIndex": 0,
      "monsterId": "m1",
      "name": "Wraith",
      "hp": 4,
      "maxHp": 4
    }
  ]
}
```

### `round:ready`

Se usa en dos fases distintas:

- En `card_shop` marca listo para cerrar compras.
- En `vp_transfer` marca listo para empezar planning.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1"
}
```

Respuesta posible cuando todavia faltan jugadores:

```json
{
  "ok": true,
  "waitingForOthers": true,
  "phase": "card_shop"
}
```

Respuesta posible cuando cambia la fase:

```json
{
  "ok": true,
  "waitingForOthers": false,
  "phase": "planning",
  "playersRemainingThisRound": 5
}
```

### `attack:plan`

Registra el ataque planeado de un jugador durante `planning`.

Payload:

```json
{
  "gameId": "...",
  "userId": "user_1",
  "weaponId": "dagger",
  "supportCardIds": ["change_order"],
  "desiredAttackPosition": 0,
  "targets": ["m1"]
}
```

Respuesta exitosa:

```json
{
  "ok": true
}
```

### `round:resolve`

Resuelve toda la ronda en el server. El frontend no calcula daño ni recompensas.

Payload:

```json
{
  "gameId": "..."
}
```

Respuesta exitosa:

```json
{
  "ok": true,
  "kills": ["..."],
  "status": "active",
  "phase": "card_shop"
}
```

### `round:next`

Se mantiene por compatibilidad. Hoy el cambio de ronda es automatico al resolver.

### Evento emitido por el server: `game:state`

Cada vez que cambia algo importante, el server emite `game:state` a los sockets de esa partida.

Este es el payload mas importante para la UI. La recomendacion es que cada vez que llegue un `game:state`, la app re-renderice la pantalla usando ese objeto como fuente principal.

El payload es el estado sanitizado para ese usuario:

```json
{
  "status": "active",
  "phase": "planning",
  "players": [],
  "pairs": [],
  "publicLog": [],
  "monsters": [],
  "reserveCount": 4,
  "turn": {
    "index": 0,
    "isYourTurn": true,
    "playersAheadOfYou": 0,
    "playersRemainingThisRound": 5
  }
}
```

### Como interpretar `game:state`

- `status` indica si la partida sigue en lobby, activa o finalizada.
- `phase` indica que acciones puede mostrar la UI en ese momento.
- `players` es la lista de jugadores con sus datos visibles para cliente.
- `pairs` son las alianzas actuales.
- `publicLog` sirve para mostrar mensajes rapidos o historial publico.
- `monsters` contiene los monstruos visibles del battlefield.
- `reserveCount` dice cuantos monstruos quedan en reserva.
- `turn.isYourTurn` indica si el usuario actual debe actuar.
- `turn.playersAheadOfYou` sirve para mostrar cuantas personas faltan antes del turno.
- `turn.playersRemainingThisRound` sirve para mostrar progreso de la ronda.

## 13) Eventos persistidos en MongoDB

Todos los eventos importantes quedan guardados por partida en la coleccion `GameEvent`.

Formato general:

```json
{
  "gameId": "...",
  "sequence": 12,
  "type": "CARD_PURCHASED",
  "category": "round",
  "visibility": "public",
  "summary": "Ana bought 1 poison.",
  "actor": {
    "userId": "user_2",
    "name": "Ana"
  },
  "phase": "card_shop",
  "roundNumber": 2,
  "payload": {
    "cardId": "poison",
    "quantity": 1
  },
  "createdAt": "2026-04-11T..."
}
```

Tipos que hoy registra el server:

- `GAME_CREATED`
- `PLAYER_JOINED`
- `PLAYER_RECONNECTED`
- `PLAYER_LEFT_LOBBY`
- `HOST_CHANGED`
- `ROOM_CLOSED`
- `GAME_STARTED`
- `ALLIANCE_CREATED`
- `ALLIANCES_LOCKED`
- `CARD_PURCHASED`
- `VP_TRANSFERRED`
- `CARD_TRANSFERRED`
- `SCANNER_USED`
- `PLAYER_READY_FOR_SHOP`
- `CARD_SHOP_COMPLETED`
- `PLAYER_READY_FOR_TRANSFER`
- `ROUND_STARTED`
- `ATTACK_PLANNED`
- `ROUND_RESOLVE_STARTED`
- `MONSTER_DEFEATED`
- `ROUND_RESOLVED`
- `GAME_FINISHED`
- `PLAYER_DISCONNECTED`

## 14) Recomendaciones de implementacion para el frontend

### Recomendacion 1

Guardar localmente:

- `userId`
- `name`
- `gameId`
- `inviteCode`

Eso facilita reconexion y reingreso.

### Recomendacion 2

Al entrar a una sala, suscribirse inmediatamente a `game:state`.

### Recomendacion 3

No esconder botones solo por logica local. Usar siempre `phase`, `status` y la respuesta del server.

### Recomendacion 4

Si una accion falla, mostrar el texto de `error` que devuelve el callback. Ya viene con la validacion real del server.

### Recomendacion 5

Si la app se cierra o pierde conexion, al volver puede usar:

- `game:join` si ya conoce `gameId` o `inviteCode`
- `GET /games/:id/events` para reconstruir historial
- `GET /games/:id/spectator` si solo necesita ver el estado actual publico

## 15) Resumen final para el compañero

Si queres una version corta de todo este README, es esta:

1. El server manda en toda la logica del juego.
2. El frontend solo envia acciones y renderiza respuestas.
3. El estado vivo del juego viene por `game:state`.
4. El historial viene por `GET /games/:id/events`.
5. Las salas abiertas vienen por `GET /games/open`.
6. El frontend no tiene que calcular reglas, daño, recompensas ni turnos.

## 16) Troubleshooting rapido

### Sala creada pero no aparece en lobby

- Revisar que el juego siga con `status: "lobby"`.
- Consultar `GET /games/open` para validar que la sala no se haya cancelado por salida de todos los jugadores.

### Necesito reconstruir la partida para la UI o modo espectador

- Usar `GET /games/:id/events` para el timeline completo.
- Usar `GET /games/:id/spectator` para estado sanitizado + eventos publicos.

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

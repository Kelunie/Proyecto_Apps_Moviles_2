const { io } = require("socket.io-client");

const socket = io("http://localhost:3000", {
  transports: ["websocket"], // fuerza websocket (más estable para pruebas)
});

socket.on("connect", () => {
  console.log("✅ conectado:", socket.id);

  // 1) Crear juego
  socket.emit("game:create", { hostUserId: "u1", hostName: "Julio" }, (res) => {
    console.log("game:create =>", res);

    if (!res.ok) return;

    const gameId = res.gameId;

    // 2) Solo entra un jugador real adicional; el resto se rellena con bots
    socket.emit(
      "game:join",
      { gameId, userId: "u2", name: "Ana" },
      console.log,
    );

    // 3) Iniciar juego con autofill y alianzas automáticas
    setTimeout(() => {
      socket.emit(
        "game:start",
        { gameId, targetPlayers: 6, autoAlliances: true },
        (r) => {
          console.log("game:start =>", r);
          if (!r?.ok) return;

          // 4) Solo humanos hacen ready; bots se auto-marcan
          socket.emit("round:ready", { gameId, userId: "u1" }, (resR1) =>
            console.log("round:ready u1 =>", resR1),
          );
          socket.emit("round:ready", { gameId, userId: "u2" }, (resR2) =>
            console.log("round:ready u2 =>", resR2),
          );
        },
      );
    }, 500);
  });
});

socket.on("game:state", (state) => {
  console.log(
    "📣 game:state (status):",
    state.status,
    "players:",
    state.players.length,
  );
  if (state.status === "active") {
    console.log("phase:", state.phase);
    console.log(
      "pairs:",
      state.pairs?.length,
      "players:",
      state.players?.length,
    );
    const botCount = (state.players || []).filter((p) => p.isBot).length;
    console.log("bots:", botCount);
    console.log("isYourTurn:", state.turn?.isYourTurn);
    console.log("playersAheadOfYou:", state.turn?.playersAheadOfYou);
    console.log(
      "playersRemainingThisRound:",
      state.turn?.playersRemainingThisRound,
    );
    console.log(
      "monsters:",
      state.monsters
        ?.map((m) => `${m.slotIndex}:${m.name}:max${m.maxHp}`)
        .join(", "),
    );
    console.log("reserveCount:", state.reserveCount);
  }
});

socket.on("connect_error", (err) => {
  console.error("❌ connect_error:", err.message);
});

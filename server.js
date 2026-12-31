const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

const rooms = {};

function generateCode() {
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += Math.floor(Math.random() * 10);
  }
  return code;
}

app.get("/", (req, res) => {
  res.send("Void Cabin multiplayer server is running.");
});

io.on("connection", (socket) => {
  socket.on("createRoom", (name, cb) => {
    let code = generateCode();
    while (rooms[code]) code = generateCode();

    rooms[code] = {
      hostId: socket.id,
      players: {
        [socket.id]: {
          id: socket.id,
          name: name || "Survivor",
          x: 0,
          y: 120,
          floor: "outside",
          hidden: false,
          hp: 100
        }
      },
      world: { fire: 80, time: 0.25 }
    };

    socket.join(code);
    socket.data.roomCode = code;
    if (typeof cb === "function") cb({ ok: true, code });
  });

  socket.on("joinRoom", (payload, cb) => {
    const code = payload && payload.code;
    const name = (payload && payload.name) || "Survivor";
    const room = rooms[code];

    if (!room) {
      if (typeof cb === "function") cb({ ok: false, error: "Room not found." });
      return;
    }

    room.players[socket.id] = {
      id: socket.id,
      name,
      x: 0,
      y: 120,
      floor: "outside",
      hidden: false,
      hp: 100
    };

    socket.join(code);
    socket.data.roomCode = code;
    socket.to(code).emit("playerJoined", room.players[socket.id]);

    if (typeof cb === "function") {
      cb({ ok: true, code, players: room.players });
    }
  });

  socket.on("playerMove", (data) => {
    const code = socket.data.roomCode;
    const room = code && rooms[code];
    if (!room || !room.players[socket.id]) return;

    room.players[socket.id] = {
      ...room.players[socket.id],
      ...data
    };
    socket.to(code).emit("playerMoved", room.players[socket.id]);
  });

  socket.on("stokeFire", (amount) => {
    const code = socket.data.roomCode;
    const room = code && rooms[code];
    if (!room) return;

    room.world.fire = Math.min(100, (room.world.fire || 80) + (amount || 20));
    io.to(code).emit("fireUpdated", room.world.fire);
  });

  socket.on("worldSync", (worldState) => {
    const code = socket.data.roomCode;
    const room = code && rooms[code];
    if (!room || room.hostId !== socket.id) return;

    room.world = worldState;
    socket.to(code).emit("worldUpdated", worldState);
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    const room = code && rooms[code];
    if (!room) return;

    delete room.players[socket.id];
    socket.to(code).emit("playerLeft", socket.id);

    if (Object.keys(room.players).length === 0) {
      delete rooms[code];
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

// Throwaway spike server: serves /screen and /phone, relays WebSocket messages.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = 3000;
const COLORS = ["#ff5252", "#40c4ff", "#69f0ae", "#ffd740", "#e040fb", "#ff9100", "#18ffff", "#b2ff59"];

const pages = {
  "/screen": "screen.html",
  "/phone": "phone.html",
};

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const file = pages[pathname];
  if (!file) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found. Try /screen or /phone");
    return;
  }
  fs.readFile(path.join(__dirname, file), (err, data) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("Read error");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: "/ws" });

const screens = new Set();
const phones = new Map(); // id -> { ws, color }
let nextId = 1;

function send(ws, obj) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
}

wss.on("connection", (ws, req) => {
  const role = new URL(req.url, "http://localhost").searchParams.get("role");

  if (role === "screen") {
    screens.add(ws);
    for (const [id, p] of phones) send(ws, { type: "join", id, color: p.color });

    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.type === "echo") {
        const p = phones.get(msg.to);
        if (p) send(p.ws, { type: "echo", seq: msg.seq });
      } else if (msg.type === "buzz") {
        for (const p of phones.values()) send(p.ws, { type: "buzz" });
      }
    });
    ws.on("close", () => screens.delete(ws));
    return;
  }

  if (role === "phone") {
    const id = "p" + nextId;
    const color = COLORS[(nextId - 1) % COLORS.length];
    nextId++;
    phones.set(id, { ws, color });
    send(ws, { type: "welcome", id, color });
    for (const s of screens) send(s, { type: "join", id, color });

    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      msg.id = id; // never trust a client-supplied id
      for (const s of screens) send(s, msg);
    });
    ws.on("close", () => {
      phones.delete(id);
      for (const s of screens) send(s, { type: "leave", id });
    });
    return;
  }

  ws.close();
});

server.listen(PORT, () => {
  console.log(`Spike server on http://localhost:${PORT}  (/screen, /phone)`);
});

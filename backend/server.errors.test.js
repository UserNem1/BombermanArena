/** Tests d'intégration : le serveur survit à un client qui viole le protocole. */
const net = require("node:net");
const WebSocket = require("ws");

/** Ouvre une connexion TCP brute et réalise la poignée de main WebSocket. */
function openRawWebSocket(port) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => {
      socket.write(
        [
          "GET / HTTP/1.1",
          "Host: 127.0.0.1",
          "Upgrade: websocket",
          "Connection: Upgrade",
          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
          "Sec-WebSocket-Version: 13",
          "\r\n",
        ].join("\r\n"),
      );
    });
    socket.once("data", () => resolve(socket));
    socket.once("error", reject);
  });
}

describe("Serveur WebSocket : trames invalides", () => {
  let serverModule;
  let port;

  beforeEach(async () => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
    serverModule = require("./dist/server");
    port = await serverModule.startServer(0);
  });

  afterEach(async () => {
    await serverModule.stopServer();
    jest.restoreAllMocks();
  });

  test("une trame non masquée ferme ce client sans arrêter le serveur", async () => {
    const serverSide = new Promise((resolve) =>
      serverModule.wss.once("connection", resolve),
    );
    const raw = await openRawWebSocket(port);
    const closed = new Promise((resolve) =>
      serverSide.then((socket) => socket.once("close", resolve)),
    );
    raw.on("error", () => {});

    raw.write(Buffer.from([0x81, 0x02, 0x68, 0x69]));
    await closed;
    raw.destroy();

    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("MASK must be set"),
    );
    // Le serveur accepte toujours de nouveaux clients.
    const client = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise((resolve, reject) => {
      client.once("open", resolve);
      client.once("error", reject);
    });
    client.terminate();
  });
});

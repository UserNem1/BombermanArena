// Vérifie qu'un serveur de jeu répond : se connecte, envoie JOIN_LOBBY et
// attend JOINED_LOBBY. Utilise le WebSocket natif de Node, sans dépendance.
const url = process.argv[2] ?? "ws://127.0.0.1:8080";
const deadline = Date.now() + 30_000;

function attempt() {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => finish(new Error("pas de réponse")), 3_000);
    function finish(error) {
      clearTimeout(timer);
      socket.close();
      if (error) reject(error);
      else resolve();
    }
    socket.onopen = () => socket.send(JSON.stringify({ type: "JOIN_LOBBY" }));
    socket.onmessage = (event) => {
      if (JSON.parse(event.data).type === "JOINED_LOBBY") finish();
    };
    socket.onerror = () => finish(new Error("connexion impossible"));
  });
}

for (;;) {
  try {
    await attempt();
    console.log(`OK : ${url} a répondu JOINED_LOBBY`);
    process.exit(0);
  } catch (error) {
    if (Date.now() > deadline) {
      console.error(`ÉCHEC : ${url} (${error.message})`);
      process.exit(1);
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
}

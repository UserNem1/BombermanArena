"use strict";
/**
 * Processus principal Electron.
 *
 * Le processus main est responsable du cycle de vie de l'application :
 * création des fenêtres, enregistrement des handlers IPC et gestion
 * de la fermeture selon la plateforme.
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
let backendProcess;
function waitForBackend(port = 8080, timeoutMs = 5000) {
    const startedAt = Date.now();
    return new Promise((resolve) => {
        const check = () => {
            const socket = net.createConnection({ host: '127.0.0.1', port });
            socket.once('connect', () => {
                socket.destroy();
                resolve();
            });
            socket.once('error', () => {
                socket.destroy();
                if (Date.now() - startedAt < timeoutMs) {
                    setTimeout(check, 100);
                }
                else {
                    resolve();
                }
            });
        };
        check();
    });
}
function startBackend() {
    const backendDir = path.join(__dirname, '..', '..', 'backend');
    backendProcess = spawn(process.execPath, [path.join(backendDir, 'dist', 'server.js')], {
        cwd: backendDir,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: 'inherit',
    });
    backendProcess.once('error', (error) => {
        console.error('[backend] Impossible de démarrer le serveur :', error);
    });
}
/**
 * Crée et affiche la fenêtre principale de l'application.
 *
 * La fenêtre charge le fichier HTML du renderer et injecte le script
 * de préchargement (`preload.js`) qui expose les APIs au renderer via
 * le contextBridge.
 *
 * @returns {void} Aucune valeur de retour ; la fenêtre est rendue visible.
 */
const createWindow = () => {
    const win = new BrowserWindow({
        width: 1280,
        height: 720,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            // Les réglages de sécurité sont explicites : le renderer est isolé,
            // sans accès direct à Node (seule l'API exposée par preload est visible).
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    win.loadFile(path.join(__dirname, '..', 'index.html'));
};
/**
 * Enregistre le handler IPC `ping` et créé la fenêtre dès que
 * Electron est prêt.
 *
 * Sur macOS, si aucune fenêtre n'est ouverte alors que l'application
 * est relancée (clic sur l'icône du dock), on recrée la fenêtre.
 */
app.whenReady().then(async () => {
    startBackend();
    await waitForBackend();
    ipcMain.handle('ping', () => 'pong');
    // Redimensionnement demandé par l'écran d'affichage des options.
    ipcMain.on('bomberman:set-size', (event, width, height) => {
        if (!Number.isFinite(width) || !Number.isFinite(height))
            return;
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win)
            return;
        // Sous Windows, redimensionner une fenêtre maximisée la minimise au
        // lieu de la redimensionner : on repasse d'abord en mode normal.
        if (win.isMinimized())
            win.restore();
        if (win.isMaximized())
            win.unmaximize();
        win.setContentSize(Math.round(width), Math.round(height));
    });
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
/**
 * Quitte l'application lorsque toutes les fenêtres sont fermées,
 * sauf sur macOS où l'application reste généralement active.
 */
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
app.on('before-quit', () => {
    backendProcess?.kill();
});
//# sourceMappingURL=mainMenu.js.map
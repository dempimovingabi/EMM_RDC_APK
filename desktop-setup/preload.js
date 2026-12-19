// desktop-setup/preload.js
// Pont sécurisé entre Electron et l'interface web — EMM RD CONGO

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('emmDesktop', {
  isDesktop: true,
  platform: process.platform
});

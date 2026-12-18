const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const vendorDir = path.join(publicDir, 'vendor');

const socketSrc = path.join(rootDir, 'node_modules', 'socket.io', 'client-dist', 'socket.io.min.js');
const socketDest = path.join(vendorDir, 'socket.io.min.js');
const threeModuleSrc = path.join(rootDir, 'node_modules', 'three', 'build', 'three.module.js');
const threeModuleDest = path.join(vendorDir, 'three.module.js');
const threeCoreSrc = path.join(rootDir, 'node_modules', 'three', 'build', 'three.core.js');
const threeCoreDest = path.join(vendorDir, 'three.core.js');

fs.mkdirSync(vendorDir, { recursive: true });
fs.copyFileSync(socketSrc, socketDest);
if (fs.existsSync(threeModuleSrc)) fs.copyFileSync(threeModuleSrc, threeModuleDest);
if (fs.existsSync(threeCoreSrc)) fs.copyFileSync(threeCoreSrc, threeCoreDest);

const publicConfig = {
  socketUrl: (process.env.PUBLIC_SOCKET_URL || '').trim(),
  reconnectGraceMs: Number(process.env.RECONNECT_GRACE_MS) || 60000,
};

const configPath = path.join(publicDir, 'config.js');
fs.writeFileSync(
  configPath,
  `window.__FUNLOBBY_CONFIG__ = window.__FUNLOBBY_CONFIG__ || ${JSON.stringify(publicConfig, null, 2)};\n`,
  'utf8',
);

console.log('Built static frontend assets in public/');

// desktop-setup/make-ico.mjs
// Convertit un PNG carré (ex. 512x512) en build/icon.ico — EMM RD CONGO

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pngToIco from 'png-to-ico';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Chemin du PNG source : argument CLI ou valeurs par défaut
const candidates = [
  process.argv[2],
  path.join(__dirname, 'build', 'icon-512.png'),
  path.join(__dirname, '..', 'assets', 'icons', 'icon-512.png'),
  path.join(__dirname, '..', 'assets', 'icons', 'logo-emm.png')
].filter(Boolean);

const inputPng = candidates.find((p) => fs.existsSync(p));

if (!inputPng) {
  console.error('Aucun PNG source trouvé. Passe le chemin en argument :');
  console.error('  node make-ico.mjs ./build/icon-512.png');
  process.exit(1);
}

const outDir = path.join(__dirname, 'build');
const outIco = path.join(outDir, 'icon.ico');

fs.mkdirSync(outDir, { recursive: true });

const buf = await pngToIco(inputPng);
fs.writeFileSync(outIco, buf);

console.log(`OK : ${outIco} généré depuis ${inputPng}`);

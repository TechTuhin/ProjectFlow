import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Minimal polyfill for Node FileReader used by Three.js GLTFExporter binary mode
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

const scene = new THREE.Scene();
const hub = new THREE.Group();
hub.name = 'ProjectFlowCentralHub';

const matCharcoal = new THREE.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.55, metalness: 0.15 });
const matWhite = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.42, metalness: 0.05 });
const matStone = new THREE.MeshStandardMaterial({ color: 0xdcdcdc, roughness: 0.65, metalness: 0.05 });
const matGold = new THREE.MeshStandardMaterial({ color: 0xd6a52c, roughness: 0.28, metalness: 0.45 });
const matGlass = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.72 });

const addBox = (name, w, h, d, x, y, z, mat) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.name = name;
  m.position.set(x, y, z);
  hub.add(m);
  return m;
};

// Lower architectural charcoal plinth
addBox('PlinthBase', 4.6, 0.36, 4.6, 0, 0.18, 0, matCharcoal);
// Thin gold trim strip along front/side edge
addBox('PlinthTrim', 4.64, 0.04, 4.64, 0, 0.37, 0, matGold);
// Elevated matte white studio floor
addBox('StudioDeck', 3.7, 0.28, 3.7, -0.15, 0.52, -0.15, matWhite);
// Back and left architectural cutaway walls
addBox('BackWall', 3.55, 1.35, 0.18, -0.15, 1.32, -1.85, matWhite);
addBox('LeftWall', 0.18, 1.35, 3.4, -1.85, 1.32, -0.2, matWhite);
// Translucent corner glass window band
addBox('CornerGlassBack', 1.45, 0.75, 0.08, 0.65, 1.32, -1.78, matGlass);
addBox('CornerGlassLeft', 0.08, 0.75, 1.35, -1.78, 1.32, 0.55, matGlass);
// Interior central conference desk
addBox('MainDeskTop', 1.75, 0.1, 0.9, -0.15, 0.96, -0.25, matWhite);
addBox('MainDeskLegL', 0.14, 0.3, 0.72, -0.82, 0.78, -0.25, matStone);
addBox('MainDeskLegR', 0.14, 0.3, 0.72, 0.52, 0.78, -0.25, matStone);
// Gold lounge chairs / collaboration seating
addBox('AccentChairA', 0.48, 0.38, 0.46, -1.15, 0.85, 0.72, matGold);
addBox('AccentChairB', 0.48, 0.38, 0.46, 1.05, 0.85, 0.95, matGold);
// Raised terrace stone lounge step
addBox('SideBench', 0.55, 0.34, 1.55, 1.35, 0.82, -0.55, matStone);
// Floating minimalist roof beam
addBox('RoofBeamA', 3.55, 0.1, 0.2, -0.15, 2.02, -1.85, matCharcoal);
addBox('RoofBeamB', 0.2, 0.1, 3.4, -1.85, 2.02, -0.2, matCharcoal);
// Elevated gold planning panel pedestal behind hub
addBox('PanelStand', 0.12, 1.2, 0.12, 0.95, 1.55, -1.45, matCharcoal);
addBox('GoldPlanningBoard', 1.75, 1.22, 0.07, 0.95, 2.55, -1.45, matGold);
// Minimal white grid lines on the gold planning board
addBox('BoardStripe1', 1.4, 0.03, 0.09, 0.95, 2.8, -1.45, matWhite);
addBox('BoardStripe2', 1.4, 0.03, 0.09, 0.95, 2.55, -1.45, matWhite);
addBox('BoardStripe3', 1.4, 0.03, 0.09, 0.95, 2.3, -1.45, matWhite);
// Mini monitor on central desk
addBox('DeskMonitor', 0.68, 0.42, 0.05, -0.15, 1.28, -0.5, matCharcoal);
addBox('DeskMonitorScreen', 0.6, 0.34, 0.06, -0.15, 1.28, -0.49, matGold);

scene.add(hub);

const exporter = new GLTFExporter();
const outPath = path.resolve('public/models/projectflow-hub.glb');
fs.mkdirSync(path.dirname(outPath), { recursive: true });

exporter.parse(
  scene,
  (result) => {
    const buffer = Buffer.from(result);
    fs.writeFileSync(outPath, buffer);
    console.log(`Generated GLB model: ${outPath} (${buffer.length} bytes)`);
  },
  (err) => {
    console.error('GLB export failed:', err);
    process.exit(1);
  },
  { binary: true }
);

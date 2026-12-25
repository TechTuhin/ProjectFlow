import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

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

const matWhite = () => new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.52, metalness: 0.04 });
const matPlaster = () => new THREE.MeshStandardMaterial({ color: 0xebebeb, roughness: 0.68, metalness: 0.02 });
const matStone = () => new THREE.MeshStandardMaterial({ color: 0xd6d6d6, roughness: 0.72, metalness: 0.05 });
const matCharcoal = () => new THREE.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.45, metalness: 0.25 });
const matSlate = () => new THREE.MeshStandardMaterial({ color: 0x2f2f2f, roughness: 0.5, metalness: 0.2 });
const matGold = () => new THREE.MeshStandardMaterial({ color: 0xc99a2e, roughness: 0.3, metalness: 0.65 });
const matPartition = () => new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.22, metalness: 0.12, transparent: true, opacity: 0.62 });

function box(parent, name, w, h, d, x, y, z, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.name = name;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addDeskWithChair(parent, prefix, x, z, rotY = 0) {
  const g = new THREE.Group();
  g.name = prefix;
  g.position.set(x, 0.22, z);
  g.rotation.y = rotY;
  // Desk surface & legs
  box(g, `${prefix}_top`, 1.4, 0.07, 0.7, 0, 0.52, 0, matWhite());
  box(g, `${prefix}_legL`, 0.07, 0.5, 0.58, -0.62, 0.25, 0, matCharcoal());
  box(g, `${prefix}_legR`, 0.07, 0.5, 0.58, 0.62, 0.25, 0, matCharcoal());
  // Dual monitor
  box(g, `${prefix}_monBase`, 0.42, 0.04, 0.18, 0, 0.57, -0.18, matCharcoal());
  box(g, `${prefix}_monStand`, 0.06, 0.22, 0.05, 0, 0.67, -0.2, matCharcoal());
  box(g, `${prefix}_monL`, 0.54, 0.34, 0.04, -0.29, 0.82, -0.18, matCharcoal());
  box(g, `${prefix}_monR`, 0.54, 0.34, 0.04, 0.29, 0.82, -0.18, matCharcoal());
  // Office chair
  box(g, `${prefix}_chairBase`, 0.42, 0.06, 0.42, 0, 0.08, 0.56, matCharcoal());
  box(g, `${prefix}_chairStem`, 0.06, 0.22, 0.06, 0, 0.2, 0.56, matCharcoal());
  box(g, `${prefix}_chairSeat`, 0.46, 0.08, 0.44, 0, 0.34, 0.56, matSlate());
  box(g, `${prefix}_chairBack`, 0.44, 0.44, 0.08, 0, 0.58, 0.76, matCharcoal());
  parent.add(g);
}

function addOfficeShell(parent, name, cx, cz, w, d, accentGold = false) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(cx, 0, cz);
  box(g, `${name}_plinth`, w, 0.22, d, 0, 0.11, 0, accentGold ? matCharcoal() : matStone());
  if (accentGold) {
    box(g, `${name}_trim`, w + 0.05, 0.04, d + 0.05, 0, 0.23, 0, matGold());
  }
  box(g, `${name}_floor`, w - 0.18, 0.06, d - 0.18, 0, 0.25, 0, matWhite());
  box(g, `${name}_backWall`, w - 0.16, 1.38, 0.12, 0, 0.94, -d / 2 + 0.12, matPlaster());
  box(g, `${name}_sideWall`, 0.12, 1.38, d - 0.16, -w / 2 + 0.12, 0.94, 0, matPlaster());
  box(g, `${name}_topRailA`, w - 0.16, 0.07, 0.14, 0, 1.66, -d / 2 + 0.12, matCharcoal());
  box(g, `${name}_topRailB`, 0.14, 0.07, d - 0.16, -w / 2 + 0.12, 1.66, 0, matCharcoal());
  parent.add(g);
  return g;
}

const exporter = new GLTFExporter();
const outDir = path.resolve('public/models');
fs.mkdirSync(outDir, { recursive: true });

function exportScene(scene, fileName) {
  return new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        const buffer = Buffer.from(result);
        const outPath = path.join(outDir, fileName);
        fs.writeFileSync(outPath, buffer);
        console.log(`Exported ${fileName}: ${buffer.length} bytes`);
        resolve();
      },
      reject,
      { binary: true }
    );
  });
}

// 1. Hero: Complete Isometric Corporate Ecosystem (4 Offices)
async function buildEcosystem() {
  const scene = new THREE.Scene();
  // Base architectural campus floor plate
  box(scene, 'CampusBase', 15.2, 0.16, 11.4, 0, -0.08, 0, matPlaster());

  // Client Office (front-left)
  const client = addOfficeShell(scene, 'ClientOffice', -4.2, 2.7, 4.1, 3.2, false);
  addDeskWithChair(client, 'ClientDesk', -0.5, -0.3, 0.2);
  box(client, 'ClientSofa', 1.35, 0.36, 0.56, 0.8, 0.44, 0.85, matStone());
  box(client, 'ClientTable', 0.85, 0.24, 0.46, 0.8, 0.38, 0.15, matWhite());

  // Project Manager Office (back-left)
  const pm = addOfficeShell(scene, 'PmOffice', -4.2, -2.5, 4.2, 3.3, false);
  addDeskWithChair(pm, 'PmDesk', -0.45, -0.15, 0);
  box(pm, 'PmBoard', 1.75, 0.96, 0.06, 0.75, 1.05, -1.42, matCharcoal());
  box(pm, 'PmBoardGold', 0.48, 0.22, 0.08, 0.35, 1.25, -1.4, matGold());
  box(pm, 'PmBoardWhite', 0.48, 0.22, 0.08, 0.95, 1.02, -1.4, matWhite());

  // Employee Workspace (front-right)
  const emp = addOfficeShell(scene, 'EmployeeWorkspace', 4.1, 2.5, 4.7, 3.6, false);
  addDeskWithChair(emp, 'EmpDeskA', -0.95, -0.55, 0);
  addDeskWithChair(emp, 'EmpDeskB', 0.95, -0.55, 0);
  addDeskWithChair(emp, 'EmpDeskC', -0.95, 0.9, 0);
  addDeskWithChair(emp, 'EmpDeskD', 0.95, 0.9, 0);

  // CEO Office (back-right — elevated charcoal plinth with gold trim)
  const ceo = addOfficeShell(scene, 'CeoOffice', 4.1, -2.5, 4.5, 3.5, true);
  addDeskWithChair(ceo, 'CeoDesk', -0.2, -0.2, -0.15);
  box(ceo, 'CeoCredenza', 2.4, 0.56, 0.46, 0.1, 0.54, -1.36, matCharcoal());
  box(ceo, 'CeoAccentScreen', 1.9, 0.85, 0.06, 0.1, 1.18, -1.46, matGold());

  await exportScene(scene, 'office-ecosystem.glb');
}

// 2. Features: Interactive 3D Project Management Workspace
async function buildPmWorkspace() {
  const scene = new THREE.Scene();
  box(scene, 'PmFloor', 9.2, 0.26, 6.2, 0, 0.13, 0, matWhite());
  box(scene, 'PmBorderTrim', 9.28, 0.05, 6.28, 0, 0.27, 0, matCharcoal());
  box(scene, 'PmBackWall', 9.0, 2.9, 0.18, 0, 1.72, -2.92, matPlaster());
  box(scene, 'PmSideWall', 0.18, 2.9, 5.9, -4.42, 1.72, 0, matPlaster());
  box(scene, 'PmHeaderBeam', 9.0, 0.12, 0.22, 0, 3.22, -2.92, matCharcoal());
  // Central Kanban wall frame
  box(scene, 'KanbanFrame', 5.2, 2.2, 0.12, -1.1, 1.55, -2.74, matCharcoal());
  // Right wall timeline panel
  box(scene, 'TimelineFrame', 2.5, 2.0, 0.12, 3.05, 1.55, -2.74, matCharcoal());
  // Foreground collaboration planning table
  box(scene, 'PlanningTable', 3.4, 0.1, 1.4, -0.8, 0.86, 1.1, matWhite());
  box(scene, 'TablePedestalL', 0.24, 0.56, 1.0, -2.15, 0.56, 1.1, matCharcoal());
  box(scene, 'TablePedestalR', 0.24, 0.56, 1.0, 0.55, 0.56, 1.1, matCharcoal());
  box(scene, 'TableTablet', 0.9, 0.05, 0.6, -0.8, 0.93, 1.1, matGold());
  // Minimal seating stools
  [-1.7, -0.8, 0.1].forEach((sx, i) => {
    box(scene, `Stool_${i}`, 0.44, 0.44, 0.44, sx, 0.5, 2.15, i === 1 ? matGold() : matCharcoal());
  });
  await exportScene(scene, 'pm-workspace.glb');
}

// 3. Collaboration: Detailed 3D Team Workspace & Meeting Room
async function buildCollaborationStudio() {
  const scene = new THREE.Scene();
  box(scene, 'StudioBase', 9.8, 0.26, 6.8, 0, 0.13, 0, matWhite());
  box(scene, 'StudioBack', 9.6, 2.5, 0.18, 0, 1.52, -3.22, matPlaster());
  box(scene, 'StudioLeft', 0.18, 2.5, 6.5, -4.72, 1.52, 0, matPlaster());
  // Partitioned Meeting Room on the right
  box(scene, 'MeetingDivider', 0.1, 2.25, 4.4, 1.05, 1.38, -0.9, matPartition());
  box(scene, 'MeetingFrameTop', 0.14, 0.1, 4.45, 1.05, 2.52, -0.9, matCharcoal());
  box(scene, 'MeetingRug', 3.2, 0.03, 3.8, 2.95, 0.28, -0.65, matStone());
  // Conference table & chairs
  box(scene, 'ConfTable', 2.2, 0.1, 1.3, 2.95, 0.86, -0.65, matCharcoal());
  box(scene, 'ConfLegA', 0.18, 0.56, 0.9, 2.15, 0.56, -0.65, matSlate());
  box(scene, 'ConfLegB', 0.18, 0.56, 0.9, 3.75, 0.56, -0.65, matSlate());
  [-0.7, 0, 0.7].forEach((offset, i) => {
    box(scene, `ConfChairN_${i}`, 0.38, 0.48, 0.38, 2.95 + offset, 0.52, -1.65, matSlate());
    box(scene, `ConfChairS_${i}`, 0.38, 0.48, 0.38, 2.95 + offset, 0.52, 0.35, i === 1 ? matGold() : matSlate());
  });
  // Meeting room display screen
  box(scene, 'MeetingScreen', 2.0, 1.05, 0.07, 2.95, 1.65, -3.08, matCharcoal());
  box(scene, 'MeetingScreenBar', 1.5, 0.16, 0.09, 2.95, 1.82, -3.07, matGold());
  // Open studio team desk cluster (4 workstations)
  addDeskWithChair(scene, 'CollabDesk1', -2.9, -1.35, 0);
  addDeskWithChair(scene, 'CollabDesk2', -0.95, -1.35, 0);
  addDeskWithChair(scene, 'CollabDesk3', -2.9, 1.15, 0);
  addDeskWithChair(scene, 'CollabDesk4', -0.95, 1.15, 0);
  // Central storage credenza
  box(scene, 'StudioCredenza', 2.8, 0.52, 0.42, -1.9, 0.52, -2.85, matCharcoal());
  await exportScene(scene, 'collab-studio.glb');
}

// 4. Analytics: 3D CEO Control Center
async function buildCeoControlCenter() {
  const scene = new THREE.Scene();
  box(scene, 'CeoBase', 9.4, 0.3, 6.4, 0, 0.15, 0, matCharcoal());
  box(scene, 'CeoBaseTrim', 9.48, 0.04, 6.48, 0, 0.31, 0, matGold());
  box(scene, 'CeoDeck', 8.9, 0.08, 5.9, 0, 0.34, 0, matWhite());
  box(scene, 'CeoBackWall', 8.9, 2.85, 0.18, 0, 1.78, -2.86, matCharcoal());
  box(scene, 'CeoSideWall', 0.18, 2.85, 5.9, -4.36, 1.78, 0, matPlaster());
  // Panoramic central analytics screen frame
  box(scene, 'WallDisplayMain', 4.6, 1.85, 0.1, -0.1, 1.82, -2.72, matSlate());
  box(scene, 'WallDisplayLeft', 1.7, 1.45, 0.1, -3.25, 1.7, -2.35, matSlate()).rotation.y = 0.25;
  box(scene, 'WallDisplayRight', 1.7, 1.45, 0.1, 3.05, 1.7, -2.35, matSlate()).rotation.y = -0.25;
  // Executive command desk
  box(scene, 'ExecDeskTop', 3.4, 0.1, 1.15, -0.1, 0.94, 0.65, matCharcoal());
  box(scene, 'ExecDeskFront', 3.25, 0.56, 0.08, -0.1, 0.66, 1.18, matGold());
  box(scene, 'ExecDeskLegL', 0.2, 0.56, 0.98, -1.65, 0.66, 0.65, matCharcoal());
  box(scene, 'ExecDeskLegR', 0.2, 0.56, 0.98, 1.45, 0.66, 0.65, matCharcoal());
  // Executive chair
  box(scene, 'ExecChairSeat', 0.62, 0.1, 0.58, -0.1, 0.64, -0.28, matCharcoal());
  box(scene, 'ExecChairBack', 0.6, 0.72, 0.1, -0.1, 1.02, -0.54, matCharcoal());
  // Analytics metric plinths on foreground flanks
  box(scene, 'KpiPlinthL', 1.5, 0.2, 1.2, -3.05, 0.48, 1.35, matStone());
  box(scene, 'KpiPlinthR', 1.5, 0.2, 1.2, 2.85, 0.48, 1.35, matStone());

  await exportScene(scene, 'ceo-control.glb');
}

async function run() {
  await buildEcosystem();
  await buildPmWorkspace();
  await buildCollaborationStudio();
  await buildCeoControlCenter();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

import React, { useEffect, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ArchitecturalStage,
  HotspotMarker,
  PALETTE,
  SceneControlsBar,
  WorkflowCurve,
} from './SceneKit';

const HOTSPOTS = [
  {
    id: 'client',
    position: [-4.2, 2.25, 2.7],
    tag: 'External Stakeholder',
    title: 'Client Office',
    description: 'Receives live milestone progress, approved project summaries, and deadline updates with zero internal clutter.',
  },
  {
    id: 'pm',
    position: [-4.2, 2.25, -2.5],
    tag: 'Delivery Control',
    title: 'Project Manager Office',
    description: 'Orchestrates Kanban workflows, task dependencies, sprint timelines, team assignments, and project health.',
  },
  {
    id: 'employee',
    position: [4.1, 2.25, 2.5],
    tag: 'Execution Hub',
    title: 'Employee Workspace',
    description: 'Focused multi-desk execution area connected via real-time chat, subtasks, comments, and file attachments.',
  },
  {
    id: 'ceo',
    position: [4.1, 2.45, -2.5],
    tag: 'Executive Oversight',
    title: 'CEO Office',
    description: 'Monitors multi-tenant org analytics, completed vs. pending workloads, user activity, and full security audit trails.',
  },
];

function EcosystemContent({ playing, replayKey, activeHotspot, onSelectHotspot }) {
  const { scene } = useGLTF('/models/office-ecosystem.glb');
  const { camera, size } = useThree();
  const introRef = useRef(0);
  const doneRef = useRef(false);
  const [hoveredOffice, setHoveredOffice] = useState(null);

  // Responsive framing so desktop pushes campus cleanly right of Hero copy, and mobile fits all 4 offices
  const aspect = size.width / Math.max(1, size.height);
  const isWide = aspect >= 1.35;
  const radiusScale = aspect < 0.75 ? 1.85 : aspect < 1.05 ? 1.48 : aspect < 1.35 ? 1.24 : 1.16;
  const targetX = isWide ? -2.85 : 0;
  const targetY = isWide ? 0.35 : 0.1;

  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useEffect(() => {
    introRef.current = 0;
    doneRef.current = false;
  }, [replayKey]);

  useFrame((_, delta) => {
    if (!playing || doneRef.current) return;
    introRef.current += Math.min(delta, 0.05);
    const raw = Math.min(1, introRef.current / 1.4);
    const ease = 1 - Math.pow(1 - raw, 3);
    const angle = THREE.MathUtils.lerp(-Math.PI * 0.55, Math.PI * 0.18, ease);
    const radius = THREE.MathUtils.lerp(24, 18.2, ease) * radiusScale;
    const height = THREE.MathUtils.lerp(14.5, 11.4, ease) * (aspect < 1 ? 1.18 : 1.0);
    camera.position.set(targetX + Math.sin(angle) * radius, height, Math.cos(angle) * radius);
    camera.lookAt(targetX, targetY, 0);
    if (raw >= 1) doneRef.current = true;
  });

  return (
    <group position={[0, -0.35, 0]}>
      <primitive object={scene} />

      {/* Animated Metallic-Gold Workflow Connections Between All 4 Offices */}
      <WorkflowCurve points={[[-2.1, 0.2, 2.7], [0, 0.2, 1.4], [1.7, 0.2, 2.5]]} playing={playing} speed={0.28} offset={0.0} />
      <WorkflowCurve points={[[-4.2, 0.2, 1.0], [-4.2, 0.2, 0], [-4.2, 0.2, -0.8]]} playing={playing} speed={0.32} offset={0.22} />
      <WorkflowCurve points={[[-2.1, 0.2, -2.5], [0, 0.2, -1.5], [1.8, 0.2, -2.5]]} playing={playing} speed={0.26} offset={0.44} />
      <WorkflowCurve points={[[4.1, 0.2, 0.6], [4.1, 0.2, -0.4], [4.1, 0.2, -0.75]]} playing={playing} speed={0.3} offset={0.68} />
      <WorkflowCurve points={[[-2.1, 0.22, -1.8], [0, 0.22, 0], [1.8, 0.22, 1.8]]} playing={playing} speed={0.24} offset={0.5} />

      {/* Central Ecosystem Junction Ring */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.72, 0.94, 48]} />
        <meshStandardMaterial color={PALETTE.gold} roughness={0.3} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.56, 0.64, 0.26, 32]} />
        <meshStandardMaterial color={PALETTE.charcoal} roughness={0.4} metalness={0.3} />
      </mesh>

      {/* Subtle Hover Highlight Pedestals */}
      {[
        { id: 'client', pos: [-4.2, 0.01, 2.7], size: [4.35, 3.45] },
        { id: 'pm', pos: [-4.2, 0.01, -2.5], size: [4.45, 3.55] },
        { id: 'employee', pos: [4.1, 0.01, 2.5], size: [4.95, 3.85] },
        { id: 'ceo', pos: [4.1, 0.01, -2.5], size: [4.75, 3.75] },
      ].map((zone) => (
        <mesh
          key={zone.id}
          position={zone.pos}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHoveredOffice(zone.id);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            setHoveredOffice(null);
            document.body.style.cursor = 'auto';
          }}
          onClick={(e) => {
            e.stopPropagation();
            const found = HOTSPOTS.find((h) => h.id === zone.id);
            if (found) onSelectHotspot(found);
          }}
        >
          <planeGeometry args={zone.size} />
          <meshStandardMaterial
            color={PALETTE.gold}
            transparent
            opacity={hoveredOffice === zone.id || activeHotspot?.id === zone.id ? 0.18 : 0.0}
          />
        </mesh>
      ))}

      {HOTSPOTS.map((hs) => (
        <HotspotMarker
          key={hs.id}
          position={hs.position}
          label={hs.title}
          active={activeHotspot?.id === hs.id}
          onClick={() => onSelectHotspot(hs)}
        />
      ))}
    </group>
  );
}

export default function HeroEcosystemScene() {
  const [activeHotspot, setActiveHotspot] = useState(null);

  return (
    <ArchitecturalStage
      title="ProjectFlow Corporate Ecosystem"
      subtitle="Client, PM, Employee, and CEO Offices connected in real time"
      cameraPosition={[8.5, 11.4, 18.2]}
      fov={35}
      minDistance={12}
      maxDistance={36}
      target={[-2.85, 0.35, 0]}
      autoRotate={false}
      height="100%"
      overlay={
        <SceneControlsBar
          activeHotspot={activeHotspot}
          onCloseHotspot={() => setActiveHotspot(null)}
        />
      }
    >
      <EcosystemContent
        playing={true}
        replayKey={0}
        activeHotspot={activeHotspot}
        onSelectHotspot={setActiveHotspot}
      />
    </ArchitecturalStage>
  );
}

useGLTF.preload('/models/office-ecosystem.glb');

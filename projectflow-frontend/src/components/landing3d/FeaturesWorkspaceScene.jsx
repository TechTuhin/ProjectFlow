import React, { useEffect, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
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
    id: 'kanban',
    position: [-1.1, 2.85, -2.5],
    tag: 'Task Delivery',
    title: 'Interactive Kanban Board',
    description: 'Drag-and-drop task cards across To Do, In Progress, Review, and Done with automatic project progress recalculation.',
  },
  {
    id: 'timeline',
    position: [3.05, 2.75, -2.5],
    tag: 'Scheduling',
    title: 'Project Timeline View',
    description: 'Monitor milestones, start dates, deadlines, and cross-task dependencies with circular-dependency cycle detection.',
  },
  {
    id: 'table',
    position: [-0.8, 1.35, 1.1],
    tag: 'Sprint Planning',
    title: 'Planning Desk & Progress Dial',
    description: 'Plan sprints, assign owners, attach files securely, and track real-time completion %.',
  },
];

function KanbanTaskCard({ position, color, index, playing, onClick }) {
  const ref = useRef();
  const [hovered, setHovered] = useState(false);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const baseZ = position[2];
    const pulse = playing ? Math.sin(clock.getElapsedTime() * 1.4 + index * 0.9) * 0.03 : 0;
    const targetZ = hovered ? baseZ + 0.24 : baseZ + pulse;
    ref.current.position.z = THREE.MathUtils.lerp(ref.current.position.z, targetZ, 0.14);
  });

  return (
    <mesh
      ref={ref}
      position={position}
      castShadow
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      <boxGeometry args={[1.38, 0.34, 0.09]} />
      <meshStandardMaterial
        color={hovered ? PALETTE.gold : color}
        roughness={0.35}
        metalness={hovered ? 0.55 : 0.1}
      />
    </mesh>
  );
}

function WorkspaceContent({ playing, replayKey, activeHotspot, onSelectHotspot }) {
  const { scene } = useGLTF('/models/pm-workspace.glb');
  const barsRef = useRef([]);
  const ringRef = useRef();
  const animRef = useRef(0);

  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useEffect(() => {
    animRef.current = 0;
  }, [replayKey]);

  const timelineWidths = [2.05, 1.55, 1.85, 1.25];

  useFrame((_, delta) => {
    if (playing) animRef.current += Math.min(delta, 0.05);
    const t = animRef.current;
    barsRef.current.forEach((bar, i) => {
      if (!bar) return;
      const scale = 0.55 + (Math.sin(t * 1.1 + i * 0.8) * 0.5 + 0.5) * 0.45;
      bar.scale.x = scale;
      bar.position.x = 2.02 + (timelineWidths[i] * scale) / 2;
    });
    if (ringRef.current && playing) {
      ringRef.current.rotation.z += Math.min(delta, 0.05) * 0.5;
    }
  });

  const colX = [-2.75, -1.1, 0.55];
  const cardRows = [1.95, 1.48, 1.01];

  return (
    <group>
      <primitive object={scene} />

      {/* 3D Kanban Column Headers & Interactive Task Cards */}
      {colX.map((cx, ci) => (
        <group key={cx}>
          <mesh position={[cx, 2.38, -2.62]} castShadow>
            <boxGeometry args={[1.38, 0.2, 0.1]} />
            <meshStandardMaterial color={ci === 1 ? PALETTE.gold : '#FFFFFF'} roughness={0.4} metalness={ci === 1 ? 0.55 : 0.05} />
          </mesh>
          {cardRows.slice(0, ci === 2 ? 2 : 3).map((cy, ri) => (
            <KanbanTaskCard
              key={`${ci}-${ri}`}
              index={ci * 3 + ri}
              playing={playing}
              position={[cx, cy, -2.6]}
              color={ci === 1 && ri === 0 ? PALETTE.gold : '#F4F4F4'}
              onClick={() => onSelectHotspot(HOTSPOTS[0])}
            />
          ))}
        </group>
      ))}

      {/* Animated 3D Timeline Progress Bars */}
      {timelineWidths.map((w, i) => (
        <mesh
          key={i}
          ref={(el) => {
            barsRef.current[i] = el;
          }}
          position={[2.02 + w / 2, 2.15 - i * 0.42, -2.62]}
          castShadow
        >
          <boxGeometry args={[w, 0.22, 0.1]} />
          <meshStandardMaterial color={i % 2 === 0 ? PALETTE.gold : '#F4F4F4'} roughness={0.35} metalness={i % 2 === 0 ? 0.5 : 0.05} />
        </mesh>
      ))}

      {/* Rotating Gold Progress Indicator Ring on the right flank */}
      <mesh ref={ringRef} position={[3.05, 0.72, 1.15]} rotation={[0, -0.3, 0]}>
        <torusGeometry args={[0.58, 0.075, 16, 48, Math.PI * 1.55]} />
        <meshStandardMaterial color={PALETTE.gold} roughness={0.28} metalness={0.68} />
      </mesh>
      <mesh position={[3.05, 0.28, 1.15]} castShadow>
        <cylinderGeometry args={[0.45, 0.52, 0.12, 32]} />
        <meshStandardMaterial color={PALETTE.charcoal} roughness={0.4} />
      </mesh>

      {/* Workflow connection from Kanban to Planning Table */}
      <WorkflowCurve points={[[-1.1, 0.34, -2.4], [-1.0, 0.34, -0.8], [-0.8, 0.34, 0.4]]} playing={playing} speed={0.32} />
      <WorkflowCurve points={[[3.05, 0.34, -2.4], [2.4, 0.34, -0.6], [0.9, 0.34, 1.1]]} playing={playing} speed={0.28} offset={0.45} />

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

export default function FeaturesWorkspaceScene() {
  const [activeHotspot, setActiveHotspot] = useState(null);

  return (
    <ArchitecturalStage
      title="Interactive 3D Project Management Workspace"
      subtitle="Kanban boards, timelines, and live completion indicators"
      cameraPosition={[6.4, 5.2, 8.8]}
      fov={34}
      minDistance={7}
      maxDistance={18}
      target={[0.2, 1.1, -0.8]}
      autoRotate
      height={480}
      overlay={
        <SceneControlsBar
          activeHotspot={activeHotspot}
          onCloseHotspot={() => setActiveHotspot(null)}
        />
      }
    >
      <WorkspaceContent
        playing={true}
        replayKey={0}
        activeHotspot={activeHotspot}
        onSelectHotspot={setActiveHotspot}
      />
    </ArchitecturalStage>
  );
}

useGLTF.preload('/models/pm-workspace.glb');

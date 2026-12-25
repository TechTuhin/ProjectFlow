import React, { useEffect, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  ArchitecturalStage,
  HotspotMarker,
  PALETTE,
  SceneControlsBar,
  WorkflowCurve,
} from './SceneKit';

const HOTSPOTS = [
  {
    id: 'mainWall',
    position: [-0.1, 2.95, -2.5],
    tag: 'Executive BI',
    title: 'Project Performance Wall',
    description: 'Live executive dashboards tracking completed projects, pending tasks, and team workload across all active workspaces.',
  },
  {
    id: 'orgStats',
    position: [-3.05, 1.85, 1.35],
    tag: 'Super Admin',
    title: 'Organizational Statistics',
    description: 'Platform-wide user counts, active organizations, status toggles, and full RBAC governance inside one console.',
  },
  {
    id: 'audit',
    position: [2.85, 1.85, 1.35],
    tag: 'Compliance',
    title: 'Audit Logs & Telemetry',
    description: 'Complete timestamped audit trail for sign-ins, project updates, team actions, and AI approvals.',
  },
];

function AnalyticsContent({ playing, replayKey, activeHotspot, onSelectHotspot }) {
  const { scene } = useGLTF('/models/ceo-control.glb');
  const wallBarsRef = useRef([]);
  const leftPillarsRef = useRef([]);
  const ringRef = useRef();
  const timeRef = useRef(0);

  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useEffect(() => {
    timeRef.current = 0;
  }, [replayKey]);

  const wallHeights = [0.65, 1.05, 0.85, 1.32, 1.12, 1.48, 0.96];
  const pillarHeights = [0.5, 0.92, 0.72, 1.15];

  useFrame((_, delta) => {
    if (playing) timeRef.current += Math.min(delta, 0.05);
    const t = timeRef.current;

    wallBarsRef.current.forEach((mesh, i) => {
      if (!mesh) return;
      const mult = 0.75 + (Math.sin(t * 1.2 + i * 0.55) * 0.5 + 0.5) * 0.35;
      mesh.scale.y = mult;
      mesh.position.y = 1.0 + (wallHeights[i] * mult) / 2;
    });

    leftPillarsRef.current.forEach((mesh, i) => {
      if (!mesh) return;
      const mult = 0.8 + (Math.sin(t * 0.95 + i * 0.7) * 0.5 + 0.5) * 0.3;
      mesh.scale.y = mult;
      mesh.position.y = 0.58 + (pillarHeights[i] * mult) / 2;
    });

    if (ringRef.current && playing) {
      ringRef.current.rotation.z += Math.min(delta, 0.05) * 0.45;
    }
  });

  return (
    <group>
      <primitive object={scene} />

      {/* Animated Bar Charts on Panoramic Center Display */}
      {wallHeights.map((h, i) => (
        <mesh
          key={i}
          ref={(el) => {
            wallBarsRef.current[i] = el;
          }}
          position={[-1.78 + i * 0.56, 1.0 + h / 2, -2.58]}
          castShadow
        >
          <boxGeometry args={[0.32, h, 0.1]} />
          <meshStandardMaterial
            color={i % 2 === 1 ? PALETTE.gold : '#F2F2F2'}
            roughness={0.3}
            metalness={i % 2 === 1 ? 0.65 : 0.08}
          />
        </mesh>
      ))}

      {/* Left Wing Organizational Metric Towers */}
      {pillarHeights.map((h, i) => (
        <mesh
          key={i}
          ref={(el) => {
            leftPillarsRef.current[i] = el;
          }}
          position={[-3.45 + i * 0.28, 0.58 + h / 2, 1.35]}
          castShadow
        >
          <boxGeometry args={[0.18, h, 0.18]} />
          <meshStandardMaterial
            color={i === 3 || i === 1 ? PALETTE.gold : PALETTE.charcoal}
            roughness={0.35}
            metalness={0.3}
          />
        </mesh>
      ))}

      {/* Right Wing Completion Radial Dial */}
      <mesh ref={ringRef} position={[2.85, 1.15, 1.35]} rotation={[0, -0.35, 0]}>
        <torusGeometry args={[0.46, 0.075, 16, 48, Math.PI * 1.65]} />
        <meshStandardMaterial color={PALETTE.gold} roughness={0.25} metalness={0.72} />
      </mesh>
      <mesh position={[2.85, 1.15, 1.35]} rotation={[0, -0.35, 0]}>
        <torusGeometry args={[0.46, 0.04, 12, 48]} />
        <meshStandardMaterial color={PALETTE.slate} roughness={0.5} />
      </mesh>

      {/* Side Telemetry Paths Feeding Command Desk */}
      <WorkflowCurve points={[[-3.05, 0.42, 1.35], [-1.6, 0.42, 1.0], [-0.2, 0.42, 0.65]]} playing={playing} speed={0.3} />
      <WorkflowCurve points={[[2.85, 0.42, 1.35], [1.4, 0.42, 1.0], [0.1, 0.42, 0.65]]} playing={playing} speed={0.3} offset={0.5} />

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

export default function AnalyticsControlScene() {
  const [activeHotspot, setActiveHotspot] = useState(null);

  return (
    <ArchitecturalStage
      title="3D CEO Control Center"
      subtitle="Business analytics displays, project performance, and organizational telemetry"
      cameraPosition={[6.6, 5.4, 9.0]}
      fov={35}
      minDistance={7}
      maxDistance={19}
      target={[0, 1.1, -0.5]}
      autoRotate
      height={480}
      overlay={
        <SceneControlsBar
          activeHotspot={activeHotspot}
          onCloseHotspot={() => setActiveHotspot(null)}
        />
      }
    >
      <AnalyticsContent
        playing={true}
        replayKey={0}
        activeHotspot={activeHotspot}
        onSelectHotspot={setActiveHotspot}
      />
    </ArchitecturalStage>
  );
}

useGLTF.preload('/models/ceo-control.glb');

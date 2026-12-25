import React, { useEffect, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import {
  ArchitecturalStage,
  HotspotMarker,
  PALETTE,
  SceneControlsBar,
  WorkflowCurve,
} from './SceneKit';

const HOTSPOTS = [
  {
    id: 'desks',
    position: [-1.9, 1.65, -0.2],
    tag: 'Team Desks',
    title: 'Focused Workstations',
    description: 'Four connected workstations with real-time online/offline presence indicators, @mention alerts, and task assignments.',
  },
  {
    id: 'meeting',
    position: [2.95, 2.05, -0.65],
    tag: 'Project Rooms',
    title: 'Glass Meeting Room',
    description: 'Access-controlled project group chat rooms with live messaging, typing indicators, and read receipts.',
  },
  {
    id: 'screen',
    position: [2.95, 2.3, -2.95],
    tag: 'AI Summary',
    title: 'Shared Discussion Display',
    description: 'Summarize long project discussions into clear decisions and action items—with user approval before applying.',
  },
];

function CollabContent({ playing, activeHotspot, onSelectHotspot }) {
  const { scene } = useGLTF('/models/collab-studio.glb');

  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  return (
    <group>
      <primitive object={scene} />

      {/* Online Presence Gold Indicators Above Desk Monitors */}
      {[
        [-2.9, 1.24, -1.52],
        [-0.95, 1.24, -1.52],
        [-2.9, 1.24, 0.98],
        [-0.95, 1.24, 0.98],
      ].map((pos, i) => (
        <mesh key={i} position={pos}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshStandardMaterial
            color={PALETTE.goldBright}
            emissive={PALETTE.gold}
            emissiveIntensity={playing ? 0.9 : 0.25}
          />
        </mesh>
      ))}

      {/* Real-Time Chat Pulse Arcs From Team Desks into Meeting Room */}
      <WorkflowCurve points={[[-2.9, 1.35, -1.35], [0.2, 2.0, -1.2], [2.95, 1.35, -0.65]]} playing={playing} speed={0.34} offset={0.0} />
      <WorkflowCurve points={[[-0.95, 1.35, 1.15], [1.0, 1.85, 0.5], [2.95, 1.35, -0.65]]} playing={playing} speed={0.3} offset={0.35} />
      <WorkflowCurve points={[[-2.9, 1.35, 1.15], [-0.4, 2.2, 0.1], [2.95, 1.65, -2.95]]} playing={playing} speed={0.26} offset={0.65} />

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

export default function CollaborationScene() {
  const [activeHotspot, setActiveHotspot] = useState(null);

  return (
    <ArchitecturalStage
      title="3D Team Collaboration Workspace"
      subtitle="Connected employee desks, meeting room, and live chat arcs"
      cameraPosition={[-6.2, 5.8, 9.2]}
      fov={35}
      minDistance={7}
      maxDistance={19}
      target={[0, 0.85, -0.6]}
      autoRotate
      height={480}
      overlay={
        <SceneControlsBar
          activeHotspot={activeHotspot}
          onCloseHotspot={() => setActiveHotspot(null)}
        />
      }
    >
      <CollabContent
        playing={true}
        activeHotspot={activeHotspot}
        onSelectHotspot={setActiveHotspot}
      />
    </ArchitecturalStage>
  );
}

useGLTF.preload('/models/collab-studio.glb');

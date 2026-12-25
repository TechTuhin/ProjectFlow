import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Float, Lightformer, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useTheme } from '../context/ThemeContext';

const GOLD = '#D6A52C';
const CHARCOAL = '#171717';
const WHITE = '#F8F8F8';
const STONE = '#DCDCDC';

// Polar scroll keyframes for true circular ("round") orbit + smooth zoom-in / zoom-out
const ORBIT_KEYFRAMES = [
  { t: 0.0, angle: Math.PI * 0.25, radius: 13.8, height: 9.2, targetY: 0.65, fov: 35 },  // Settled establishing hero
  { t: 0.25, angle: Math.PI * 0.9, radius: 7.6, height: 5.4, targetY: 1.25, fov: 32 },   // Round ZOOM IN to hub
  { t: 0.5, angle: Math.PI * 1.55, radius: 13.2, height: 9.8, targetY: 0.55, fov: 37 },  // Round ZOOM OUT panoramic
  { t: 0.78, angle: Math.PI * 2.25, radius: 7.2, height: 5.1, targetY: 0.95, fov: 31 },  // Round ZOOM IN AI & collab
  { t: 1.0, angle: Math.PI * 2.9, radius: 13.6, height: 10.6, targetY: 0.45, fov: 36 },  // Final round ZOOM OUT
];

function sampleOrbit(progress) {
  const p = Math.max(0, Math.min(1, progress));
  let a = ORBIT_KEYFRAMES[0];
  let b = ORBIT_KEYFRAMES[ORBIT_KEYFRAMES.length - 1];
  for (let i = 0; i < ORBIT_KEYFRAMES.length - 1; i++) {
    if (p >= ORBIT_KEYFRAMES[i].t && p <= ORBIT_KEYFRAMES[i + 1].t) {
      a = ORBIT_KEYFRAMES[i];
      b = ORBIT_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = b.t - a.t || 1;
  const local = (p - a.t) / span;
  const ease = local < 0.5 ? 4 * local * local * local : 1 - Math.pow(-2 * local + 2, 3) / 2;

  return {
    angle: THREE.MathUtils.lerp(a.angle, b.angle, ease),
    radius: THREE.MathUtils.lerp(a.radius, b.radius, ease),
    height: THREE.MathUtils.lerp(a.height, b.height, ease),
    targetY: THREE.MathUtils.lerp(a.targetY, b.targetY, ease),
    fov: THREE.MathUtils.lerp(a.fov, b.fov, ease),
  };
}

function detectWebGL() {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function CentralHubGLB() {
  const { scene } = useGLTF('/models/projectflow-hub.glb');
  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  return <primitive object={scene} scale={1.04} />;
}

function LaptopWorkstation({ position }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.14, 0]}>
        <boxGeometry args={[2.1, 0.28, 1.55]} />
        <meshStandardMaterial color={WHITE} roughness={0.45} />
      </mesh>
      <mesh castShadow position={[0, 0.31, 0.12]}>
        <boxGeometry args={[1.3, 0.06, 0.92]} />
        <meshStandardMaterial color={STONE} roughness={0.35} metalness={0.25} />
      </mesh>
      <group position={[0, 0.72, -0.34]} rotation={[-0.18, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.3, 0.85, 0.06]} />
          <meshStandardMaterial color={CHARCOAL} roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <boxGeometry args={[1.14, 0.69, 0.01]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.22} roughness={0.3} />
        </mesh>
      </group>
      <mesh position={[-0.65, 0.31, 0.56]}>
        <boxGeometry args={[0.38, 0.04, 0.24]} />
        <meshStandardMaterial color={GOLD} roughness={0.35} />
      </mesh>
    </group>
  );
}

function KanbanTower({ position }) {
  const columns = [-0.6, 0, 0.6];
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.15, 0]}>
        <boxGeometry args={[2.3, 0.3, 1.5]} />
        <meshStandardMaterial color={STONE} roughness={0.55} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.05, -0.2]}>
        <boxGeometry args={[2.0, 1.55, 0.12]} />
        <meshStandardMaterial color={WHITE} roughness={0.4} />
      </mesh>
      {columns.map((cx, ci) => (
        <group key={cx} position={[cx, 1.05, -0.11]}>
          <mesh position={[0, 0.52, 0]}>
            <boxGeometry args={[0.48, 0.14, 0.04]} />
            <meshStandardMaterial color={ci === 1 ? GOLD : CHARCOAL} roughness={0.35} />
          </mesh>
          {[0.2, -0.1, -0.4].slice(0, ci === 2 ? 2 : 3).map((cy, ri) => (
            <mesh key={cy} castShadow position={[0, cy, 0.02]}>
              <boxGeometry args={[0.48, 0.22, 0.05]} />
              <meshStandardMaterial color={ri === 0 && ci === 1 ? GOLD : '#F0F0F0'} roughness={0.45} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function AnalyticsPlatform({ position }) {
  const barsRef = useRef([]);
  const heights = [0.55, 1.1, 0.85, 1.45, 1.25];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    barsRef.current.forEach((bar, i) => {
      if (!bar) return;
      const wave = 1 + Math.sin(t * 1.6 + i * 0.7) * 0.07;
      bar.scale.y = wave;
      bar.position.y = 0.28 + (heights[i] * wave) / 2;
    });
  });

  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.14, 0]}>
        <boxGeometry args={[2.1, 0.28, 1.65]} />
        <meshStandardMaterial color={WHITE} roughness={0.45} />
      </mesh>
      {heights.map((h, i) => (
        <mesh
          key={i}
          ref={(el) => {
            barsRef.current[i] = el;
          }}
          castShadow
          position={[-0.64 + i * 0.32, 0.28 + h / 2, -0.1]}
        >
          <boxGeometry args={[0.2, h, 0.2]} />
          <meshStandardMaterial color={i === 3 || i === 1 ? GOLD : CHARCOAL} roughness={0.35} metalness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function CollaborationPod({ position }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.16, 0]}>
        <cylinderGeometry args={[1.05, 1.1, 0.32, 32]} />
        <meshStandardMaterial color={WHITE} roughness={0.42} />
      </mesh>
      <mesh castShadow position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.52, 0.52, 0.14, 24]} />
        <meshStandardMaterial color={STONE} roughness={0.5} />
      </mesh>
      <Float speed={2.2} floatIntensity={0.28} rotationIntensity={0.1}>
        <mesh castShadow position={[-0.3, 0.92, 0]}>
          <boxGeometry args={[0.62, 0.36, 0.14]} />
          <meshStandardMaterial color={CHARCOAL} roughness={0.35} />
        </mesh>
        <mesh castShadow position={[0.32, 1.24, 0.18]}>
          <boxGeometry args={[0.58, 0.32, 0.14]} />
          <meshStandardMaterial color={GOLD} roughness={0.3} />
        </mesh>
      </Float>
    </group>
  );
}

function FileStacks({ position }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.12, 0]}>
        <boxGeometry args={[1.6, 0.24, 1.3]} />
        <meshStandardMaterial color={WHITE} roughness={0.45} />
      </mesh>
      {[0, 0.14, 0.28, 0.42, 0.56].map((y, idx) => (
        <mesh key={y} castShadow receiveShadow position={[-0.25, 0.3 + y, 0]} rotation={[0, idx * 0.04, 0]}>
          <boxGeometry args={[0.72, 0.1, 0.72]} />
          <meshStandardMaterial color={idx === 4 ? GOLD : WHITE} roughness={0.5} />
        </mesh>
      ))}
      {[0, 0.14, 0.28].map((y, idx) => (
        <mesh key={y} castShadow receiveShadow position={[0.42, 0.3 + y, 0.15]}>
          <boxGeometry args={[0.48, 0.1, 0.56]} />
          <meshStandardMaterial color={idx === 2 ? CHARCOAL : STONE} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function AiAssistantNode({ position }) {
  const ringRef = useRef();
  const coreRef = useRef();

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.75;
      ringRef.current.rotation.x = Math.sin(t * 0.45) * 0.35 + 1.1;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.9;
    }
  });

  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.78, 0.85, 0.24, 32]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} metalness={0.3} />
      </mesh>
      <Float speed={2.6} floatIntensity={0.38}>
        <mesh ref={coreRef} castShadow position={[0, 1.05, 0]}>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.34} roughness={0.2} metalness={0.65} />
        </mesh>
        <mesh ref={ringRef} position={[0, 1.05, 0]}>
          <torusGeometry args={[0.68, 0.035, 16, 48]} />
          <meshStandardMaterial color={GOLD} roughness={0.25} metalness={0.7} />
        </mesh>
      </Float>
    </group>
  );
}

function WorkflowPaths() {
  const curves = useMemo(() => {
    const endpoints = [
      [-4.6, -2.5],
      [-4.4, 2.3],
      [4.5, -2.6],
      [4.7, 1.7],
      [0.6, 4.3],
      [-0.6, -4.2],
    ];
    return endpoints.map(([ex, ez]) => {
      const midX = ex * 0.5;
      const midZ = ez * 0.5 + (ex > 0 ? 0.55 : -0.55);
      return new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.12, 0),
        new THREE.Vector3(midX, 0.12, midZ),
        new THREE.Vector3(ex, 0.12, ez),
      ]);
    });
  }, []);

  const pulsesRef = useRef([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    curves.forEach((curve, i) => {
      const mesh = pulsesRef.current[i];
      if (!mesh) return;
      const u = (t * 0.34 + i * 0.17) % 1;
      const pt = curve.getPointAt(u);
      mesh.position.copy(pt);
    });
  });

  return (
    <group>
      {curves.map((curve, i) => {
        const tubeGeom = new THREE.TubeGeometry(curve, 32, 0.035, 8, false);
        return (
          <group key={i}>
            <mesh geometry={tubeGeom}>
              <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.22} roughness={0.35} />
            </mesh>
            <mesh
              ref={(el) => {
                pulsesRef.current[i] = el;
              }}
            >
              <sphereGeometry args={[0.105, 16, 16]} />
              <meshStandardMaterial color="#FFFFFF" emissive={GOLD} emissiveIntensity={1.2} roughness={0.2} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

const INTRO_DURATION = 1.45; // Fast 1.45s circular zoom-in opening intro

function RoundZoomCameraRig({ scrollProgressRef, mouseRef, onIntroComplete }) {
  const { camera } = useThree();
  const elapsedRef = useRef(0);
  const introDoneRef = useRef(false);
  const smoothScroll = useRef(0);
  const currentTarget = useRef(new THREE.Vector3(0, 0.65, 0));

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (!introDoneRef.current) {
      elapsedRef.current += dt;
      const raw = Math.min(1, elapsedRef.current / INTRO_DURATION);
      // Fast exponential ease-out for punchy round zoom-in entrance
      const ease = 1 - Math.pow(1 - raw, 3);

      // Sweeps a crisp full 360° circle while zooming rapidly inward from radius 24 -> 13.8
      const startAngle = -Math.PI * 1.75;
      const endAngle = Math.PI * 0.25;
      const angle = THREE.MathUtils.lerp(startAngle, endAngle, ease);
      const radius = THREE.MathUtils.lerp(24.5, 13.8, ease);
      const height = THREE.MathUtils.lerp(16.5, 9.2, ease);
      const fov = THREE.MathUtils.lerp(42, 35, ease);

      camera.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      currentTarget.current.set(0, THREE.MathUtils.lerp(0.2, 0.65, ease), 0);
      camera.lookAt(currentTarget.current);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      if (raw >= 1) {
        introDoneRef.current = true;
        onIntroComplete?.();
      }
      return;
    }

    // After intro: continuous circular ("round") orbit + zoom-in / zoom-out driven by scroll
    smoothScroll.current = THREE.MathUtils.lerp(
      smoothScroll.current,
      scrollProgressRef.current,
      0.08
    );
    const orbit = sampleOrbit(smoothScroll.current);
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;

    const angle = orbit.angle + mx * 0.14;
    const radius = orbit.radius;
    const height = orbit.height - my * 0.6;

    const desiredX = Math.sin(angle) * radius;
    const desiredZ = Math.cos(angle) * radius;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredX, 0.09);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, height, 0.09);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredZ, 0.09);

    currentTarget.current.y = THREE.MathUtils.lerp(currentTarget.current.y, orbit.targetY, 0.09);
    camera.lookAt(0, currentTarget.current.y, 0);

    if (Math.abs(camera.fov - orbit.fov) > 0.04) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, orbit.fov, 0.09);
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

function EcosystemWorld({ isDark }) {
  return (
    <group>
      <gridHelper args={[46, 46, '#D6A52C', isDark ? '#2A2A2A' : '#E2E2E2']} position={[0, 0.01, 0]} />
      <CentralHubGLB />
      <LaptopWorkstation position={[-4.6, 0, -2.5]} />
      <KanbanTower position={[-4.4, 0, 2.3]} />
      <AnalyticsPlatform position={[4.5, 0, -2.6]} />
      <CollaborationPod position={[4.7, 0, 1.7]} />
      <FileStacks position={[0.6, 0, 4.3]} />
      <AiAssistantNode position={[-0.6, 0, -4.2]} />
      <WorkflowPaths />
    </group>
  );
}

function StaticFallback({ onIntroComplete }) {
  useEffect(() => {
    const id = setTimeout(() => onIntroComplete?.(), 50);
    return () => clearTimeout(id);
  }, [onIntroComplete]);

  return (
    <div className="pf-3d-fullscreen">
      <img
        src="/assets/ecosystem-fallback.jpg"
        alt="ProjectFlow isometric 3D project management ecosystem"
        className="w-100 h-100"
        style={{ objectFit: 'cover', opacity: 0.42 }}
      />
    </div>
  );
}

export default function ProjectFlowEcosystem3D({ scrollProgressRef, onIntroComplete }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [webglReady, setWebglReady] = useState(true);
  const localScrollRef = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0 });
  const activeScrollRef = scrollProgressRef || localScrollRef;

  useEffect(() => {
    setWebglReady(detectWebGL());
  }, []);

  useEffect(() => {
    const onMove = (e) => {
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  if (!webglReady) {
    return <StaticFallback onIntroComplete={onIntroComplete} />;
  }

  const fogColor = isDark ? '#121212' : '#f1f1f1';

  return (
    <SceneErrorBoundary fallback={<StaticFallback onIntroComplete={onIntroComplete} />}>
      <div className="pf-3d-fullscreen" aria-hidden="true">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [-17.3, 16.5, 17.3], fov: 42, near: 0.1, far: 120 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        >
          <fog attach="fog" args={[fogColor, 19, 40]} />
          <ambientLight intensity={isDark ? 0.55 : 0.82} />
          <directionalLight
            position={[12, 18, 9]}
            intensity={isDark ? 1.15 : 1.4}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-10}
            shadow-camera-right={10}
            shadow-camera-top={10}
            shadow-camera-bottom={-10}
          />
          <directionalLight position={[-10, 6, -8]} intensity={0.45} color="#fff6e0" />

          <Environment resolution={128} frames={1}>
            <Lightformer form="rect" intensity={1.8} position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[22, 22, 1]} />
            <Lightformer form="circle" intensity={1.3} color="#f6e3b0" position={[10, 6, 8]} scale={5} />
          </Environment>

          <Suspense fallback={null}>
            <EcosystemWorld isDark={isDark} />
          </Suspense>

          <ContactShadows
            position={[0, 0.005, 0]}
            opacity={isDark ? 0.45 : 0.28}
            scale={24}
            blur={2.2}
            far={8}
            color="#171717"
          />

          <RoundZoomCameraRig
            scrollProgressRef={activeScrollRef}
            mouseRef={mouseRef}
            onIntroComplete={onIntroComplete}
          />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}

useGLTF.preload('/models/projectflow-hub.glb');

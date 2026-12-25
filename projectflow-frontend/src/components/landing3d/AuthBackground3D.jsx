import React, { Component, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Float, Lightformer, useGLTF } from '@react-three/drei';
import { useTheme } from '../../context/ThemeContext';
import { detectWebGL } from './SceneKit';

class AuthSceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function SlowHubScene() {
  const { scene } = useGLTF('/models/projectflow-hub.glb');
  const rigRef = useRef();
  const ringRef = useRef();

  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [scene]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (rigRef.current) {
      // Very slow, calm architectural rotation
      rigRef.current.rotation.y = Math.sin(t * 0.14) * 0.42 + t * 0.06;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.12;
    }
  });

  return (
    <group ref={rigRef} position={[0, -0.35, 0]}>
      <Float speed={1.1} floatIntensity={0.18} rotationIntensity={0.04}>
        <primitive object={scene} scale={0.96} />
      </Float>

      {/* Subtle architectural metallic-gold orbital rings */}
      <mesh ref={ringRef} position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.85, 3.92, 64]} />
        <meshStandardMaterial color="#C99A2E" roughness={0.32} metalness={0.72} />
      </mesh>
      <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.45, 4.49, 64]} />
        <meshStandardMaterial color="#D4D4D4" roughness={0.5} metalness={0.2} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

export default function AuthBackground3D() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    setWebglReady(detectWebGL());
  }, []);

  if (!webglReady) return null;

  return (
    <AuthSceneErrorBoundary>
      <div className="pf-auth-3d-wrap" aria-hidden="true">
        <Canvas
          shadows
          dpr={[1, 1.75]}
          camera={{ position: [7.8, 5.9, 8.6], fov: 34, near: 0.1, far: 80 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          style={{ background: 'transparent' }}
        >
          <ambientLight intensity={isDark ? 0.52 : 0.85} />
          <directionalLight
            position={[9, 14, 7]}
            intensity={isDark ? 1.1 : 1.3}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-7}
            shadow-camera-right={7}
            shadow-camera-top={7}
            shadow-camera-bottom={-7}
          />
          <directionalLight position={[-8, 5, -6]} intensity={0.45} color="#FFF4D8" />

          <Environment resolution={128} frames={1}>
            <Lightformer form="rect" intensity={1.7} position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[20, 20, 1]} />
            <Lightformer form="circle" intensity={1.2} color="#F5E1A9" position={[8, 6, 7]} scale={5} />
          </Environment>

          <Suspense fallback={null}>
            <SlowHubScene />
          </Suspense>

          <ContactShadows
            position={[0, -0.35, 0]}
            opacity={isDark ? 0.45 : 0.24}
            scale={16}
            blur={2.4}
            far={7}
            color="#171717"
          />
        </Canvas>
      </div>
    </AuthSceneErrorBoundary>
  );
}

useGLTF.preload('/models/projectflow-hub.glb');

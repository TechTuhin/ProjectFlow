import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export const PALETTE = {
  white: '#F7F7F7',
  lightGrey: '#EAEAEA',
  stone: '#D6D6D6',
  charcoal: '#171717',
  slate: '#2E2E2E',
  gold: '#C99A2E',
  goldBright: '#DFB44B',
};

export function detectWebGL() {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

export class SceneErrorBoundary extends Component {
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

export function StaticSceneFallback({ title, subtitle, image = '/assets/ecosystem-fallback.jpg' }) {
  return (
    <div className="pf-scene-frame d-flex align-items-center justify-content-center position-relative overflow-hidden">
      <img
        src={image}
        alt={title}
        className="w-100 h-100"
        style={{ objectFit: 'cover', opacity: 0.85 }}
      />
      <div
        className="position-absolute bottom-0 start-0 end-0 p-3 d-flex justify-content-between align-items-center"
        style={{ background: '#FFFFFF', borderTop: '1px solid #E5E5E5' }}
      >
        <div>
          <div className="fw-semibold small" style={{ color: '#171717' }}>{title}</div>
          {subtitle && <div style={{ fontSize: '0.75rem', color: '#777777' }}>{subtitle}</div>}
        </div>
        <span className="pf-pill-muted">Static Preview</span>
      </div>
    </div>
  );
}

export function HotspotMarker({ position, label, active, onClick }) {
  return (
    <Html position={position} center distanceFactor={14} zIndexRange={[10, 0]}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className={`pf-hotspot-pin ${active ? 'active' : ''}`}
        aria-label={`Inspect ${label}`}
      >
        <span className="pf-hotspot-dot" />
        <span className="pf-hotspot-label">{label}</span>
      </button>
    </Html>
  );
}

export function WorkflowCurve({ points, playing = true, speed = 0.28, offset = 0 }) {
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))),
    [points]
  );
  const tubeGeometry = useMemo(() => new THREE.TubeGeometry(curve, 36, 0.038, 8, false), [curve]);
  const pulseRef = useRef();
  const progressRef = useRef(offset);

  useEffect(() => () => tubeGeometry.dispose(), [tubeGeometry]);

  useFrame((_, delta) => {
    if (playing) {
      progressRef.current = (progressRef.current + Math.min(delta, 0.05) * speed) % 1;
    }
    if (pulseRef.current) {
      pulseRef.current.position.copy(curve.getPointAt(progressRef.current));
    }
  });

  return (
    <group>
      <mesh geometry={tubeGeometry}>
        <meshStandardMaterial color={PALETTE.gold} roughness={0.32} metalness={0.62} />
      </mesh>
      <mesh ref={pulseRef}>
        <sphereGeometry args={[0.1, 16, 16]} />
        <meshStandardMaterial
          color="#FFFFFF"
          emissive={PALETTE.goldBright}
          emissiveIntensity={1.1}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

export function SceneControlsBar({ activeHotspot, onCloseHotspot }) {
  if (!activeHotspot) return null;
  return (
    <div className="pf-scene-controls">
      <div className="pf-hotspot-panel">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <div className="pf-pill-gold mb-1 d-inline-block">{activeHotspot.tag}</div>
            <div className="fw-bold small" style={{ color: '#171717' }}>{activeHotspot.title}</div>
            <p className="mb-0 mt-1" style={{ fontSize: '0.78rem', color: '#555555' }}>
              {activeHotspot.description}
            </p>
          </div>
          <button
            type="button"
            className="btn-close btn-close-sm"
            style={{ fontSize: '0.65rem' }}
            onClick={onCloseHotspot}
            aria-label="Close hotspot details"
          />
        </div>
      </div>
    </div>
  );
}

export function ArchitecturalStage({
  title,
  subtitle,
  cameraPosition,
  fov = 34,
  minDistance = 7,
  maxDistance = 24,
  target = [0, 0.7, 0],
  autoRotate = false,
  controlsRef,
  fallbackImage,
  height = 500,
  children,
  overlay,
}) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    setWebglReady(detectWebGL());
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05, rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!webglReady) {
    return <StaticSceneFallback title={title} subtitle={subtitle} image={fallbackImage} />;
  }

  return (
    <SceneErrorBoundary fallback={<StaticSceneFallback title={title} subtitle={subtitle} image={fallbackImage} />}>
      <div
        ref={containerRef}
        className="pf-scene-frameless"
        style={{ height, background: 'transparent' }}
      >
        {inView && (
          <Canvas
            shadows
            dpr={[1, 1.75]}
            camera={{ position: cameraPosition, fov, near: 0.1, far: 120 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            style={{ background: 'transparent' }}
          >

            <ambientLight intensity={0.78} />
            <directionalLight
              position={[12, 18, 10]}
              intensity={1.35}
              castShadow
              shadow-mapSize={[1024, 1024]}
              shadow-camera-left={-11}
              shadow-camera-right={11}
              shadow-camera-top={11}
              shadow-camera-bottom={-11}
            />
            <directionalLight position={[-10, 7, -9]} intensity={0.42} color="#FFF6E0" />

            <Environment resolution={128} frames={1}>
              <Lightformer form="rect" intensity={1.7} position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[24, 24, 1]} />
              <Lightformer form="circle" intensity={1.2} color="#F5E1A9" position={[10, 6, 8]} scale={5} />
            </Environment>

            <Suspense fallback={null}>{children}</Suspense>

            <ContactShadows
              position={[0, 0.005, 0]}
              opacity={0.28}
              scale={24}
              blur={2.1}
              far={9}
              color="#171717"
            />

            <OrbitControls
              ref={controlsRef}
              target={target}
              enablePan={false}
              enableZoom={false}
              minDistance={minDistance}
              maxDistance={maxDistance}
              maxPolarAngle={Math.PI / 2.2}
              minPolarAngle={Math.PI / 5.5}
              autoRotate={autoRotate}
              autoRotateSpeed={0.35}
            />
          </Canvas>
        )}
        {overlay}
      </div>
    </SceneErrorBoundary>
  );
}

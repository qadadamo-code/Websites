"use client";

import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";

interface WaveAnimationProps {
  /** Point size in device pixels. */
  pointSize?: number;
  /** Base wave speed. Scroll progress modulates this at runtime. */
  waveSpeed?: number;
  /** Base wave frequency. */
  waveIntensity?: number;
  /** Vertical displacement of the wave. */
  amplitude?: number;
  particleColor?: string;
  /** Grid spacing — smaller means more particles. */
  gridDistance?: number;
  /**
   * Live scroll progress (0–1), read every frame.
   *
   * Passed as a ref rather than a prop so scrolling never re-renders React;
   * the render loop reads `.current` directly.
   */
  progressRef?: RefObject<number>;
  className?: string;
}

/**
 * Particle wave field.
 *
 * Adapted from the supplied component. Changes needed before it could sit
 * behind a page section:
 *
 *  1. It sized itself to `window.innerWidth/innerHeight` and defaulted to
 *     `100vw/100vh`. As a section background that overflowed its container, so
 *     it now measures the host element with a ResizeObserver.
 *  2. `waveSpeed` and `waveIntensity` were interpolated into the shader source
 *     as string literals, which meant they could only change by recompiling the
 *     program. They are uniforms now — required for scroll to drive them.
 *  3. The render loop never stopped: not off-screen, not in a background tab.
 *  4. `prefers-reduced-motion` was ignored, and device pixel ratio was
 *     uncapped — expensive on a retina display for a full-width field.
 *  5. The `particles` prop was never used; particle count comes from
 *     `gridDistance`. It is dropped rather than left as a dead knob.
 *
 * Points are drawn as soft round sprites that fade with depth, so the grid
 * dissolves at the horizon instead of ending on a hard edge.
 */
export function WaveAnimation({
  pointSize = 2,
  waveSpeed = 1.2,
  waveIntensity = 8,
  amplitude = 1,
  particleColor = "#9ccaf9",
  gridDistance = 4,
  progressRef,
  className = "",
}: WaveAnimationProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const rect = host.getBoundingClientRect();
    let width = Math.max(1, rect.width);
    let height = Math.max(1, rect.height);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // No WebGL — the section keeps its own background.
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    /* Framing: the plane sits at y=0 and the camera just above it, looking
       down the -z axis. The original put the grid 42 units below a camera with
       a ~35-unit visible half-height at that distance, so the near field fell
       outside the frustum entirely and only a sliver of horizon was drawn. */
    const fov = 55;
    const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 1200);
    camera.position.set(0, 9, 34);
    camera.lookAt(0, 1, -190);

    const scene = new THREE.Scene();

    /* Grid of points on the XZ plane; the shader displaces Y.
       Width is capped: on a wide, short section the aspect ratio pushed the
       count past 30k points, most of them outside the frustum, which was
       enough to stall a software renderer. */
    const positions: number[] = [];
    const gridWidth = 420 * Math.min(2, Math.max(1, width / height));
    const depth = 380;
    for (let x = 0; x < gridWidth; x += gridDistance) {
      for (let z = 0; z < depth; z += gridDistance) {
        positions.push(-gridWidth / 2 + x, 0, -depth / 2 + z);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        u_time: { value: 0 },
        u_point_size: { value: pointSize * dpr },
        u_color: { value: new THREE.Color(particleColor) },
        u_speed: { value: waveSpeed },
        u_intensity: { value: waveIntensity },
        u_amplitude: { value: amplitude },
        u_progress: { value: 0 },
        u_depth: { value: depth },
      },
      vertexShader: `
        #define M_PI 3.1415926535897932384626433832795
        precision mediump float;

        uniform float u_time;
        uniform float u_point_size;
        uniform float u_speed;
        uniform float u_intensity;
        uniform float u_amplitude;
        uniform float u_progress;
        uniform float u_depth;

        varying float v_fade;

        void main() {
          vec3 p = position;

          // Scroll lifts the crest and tightens the frequency, so the field
          // visibly responds as the section moves through the viewport.
          float intensity = u_intensity * (1.0 + u_progress * 0.55);
          float amp = u_amplitude * (1.0 + u_progress * 2.4);

          p.y += (
            cos(p.x / M_PI * intensity + u_time * u_speed) +
            sin(p.z / M_PI * intensity + u_time * u_speed)
          ) * amp;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);

          // Fade with distance so the grid dissolves rather than ending flat.
          v_fade = 1.0 - smoothstep(0.0, u_depth * 0.75, -mv.z);

          // Perspective-correct point size, clamped so near points stay sane.
          gl_PointSize = clamp(u_point_size * (140.0 / -mv.z), 0.6, u_point_size * 2.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision mediump float;

        uniform vec3 u_color;
        varying float v_fade;

        void main() {
          // Round, soft-edged points — square GL points read as noise.
          vec2 d = gl_PointCoord - vec2(0.5);
          float r = dot(d, d);
          if (r > 0.25) discard;

          float edge = smoothstep(0.25, 0.04, r);
          gl_FragColor = vec4(u_color, edge * v_fade * 0.85);
        }
      `,
    });

    const mesh = new THREE.Points(geometry, material);
    scene.add(mesh);

    const clock = new THREE.Clock();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let frame: number | null = null;
    let visible = document.visibilityState === "visible";
    let inView = true;
    let disposed = false;

    const draw = () => {
      const progress = progressRef?.current ?? 0;
      material.uniforms.u_progress.value = progress;
      if (!reduceMotion) material.uniforms.u_time.value = clock.getElapsedTime();

      // Gentle parallax: the camera rises slightly through the section.
      camera.position.y = 9 + progress * 9;
      camera.lookAt(0, 1, -190);

      renderer.render(scene, camera);
    };

    const loop = () => {
      frame = null;
      if (disposed) return;
      draw();
      if (!reduceMotion && visible && inView) frame = requestAnimationFrame(loop);
    };

    const request = () => {
      if (!disposed && frame === null) frame = requestAnimationFrame(loop);
    };

    const resize = () => {
      const next = host.getBoundingClientRect();
      const w = Math.max(1, next.width);
      const h = Math.max(1, next.height);
      if (w === width && h === height) return;
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      draw();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      if (inView) request();
    });
    intersectionObserver.observe(host);

    const onVisibility = () => {
      visible = document.visibilityState === "visible";
      if (visible) request();
    };
    document.addEventListener("visibilitychange", onVisibility);

    // First frame synchronously — if rAF is throttled at mount the field would
    // otherwise stay blank.
    draw();
    request();

    return () => {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [
    pointSize,
    waveSpeed,
    waveIntensity,
    amplitude,
    particleColor,
    gridDistance,
    progressRef,
  ]);

  return <div ref={hostRef} aria-hidden="true" className={className} />;
}

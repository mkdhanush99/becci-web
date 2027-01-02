"use client";
import { useEffect, useRef, useState } from "react";

// 3D BECCI infinity mark (ported from the Stitch three.js scene). three is loaded lazily on the client only;
// the static SVG stays visible for reduced-motion users, without WebGL, or until the scene is ready.
export default function Symbol3D({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gl: WebGLRenderingContext | null = null;
    try { gl = document.createElement("canvas").getContext("webgl"); } catch { /* no WebGL */ }
    if (!gl) return;
    let stop = () => {};
    let cancelled = false;
    import("three").then((T) => {
      if (cancelled) return;
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.set(0, 0, 8.5);
      const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      el.appendChild(renderer.domElement);
      renderer.domElement.setAttribute("aria-hidden", "true");

      scene.add(new T.AmbientLight(0xffffff, 0.9));
      const key = new T.DirectionalLight(0x3d6fb6, 2.2); key.position.set(5, 6, 6); scene.add(key);
      const rim = new T.DirectionalLight(0x0e7c7b, 3.2); rim.position.set(-6, -3, -4); scene.add(rim);
      const top = new T.PointLight(0x8fb5e8, 30, 20); top.position.set(0, 4, 3); scene.add(top);

      const base = dark ? 0xdce7f5 : 0x0a2352;
      const mat = new T.MeshPhysicalMaterial({ color: base, roughness: 0.28, metalness: 0.18, clearcoat: 0.45, clearcoatRoughness: 0.15, emissive: dark ? 0x173c75 : 0x061638, emissiveIntensity: 0.2 });
      const geo = new T.TorusGeometry(1.35, 0.32, 36, 80, Math.PI * 1.65);
      const group = new T.Group();
      const left = new T.Mesh(geo, mat); left.position.x = -1.25; left.rotation.z = Math.PI * 0.18;
      const right = new T.Mesh(geo, mat); right.position.x = 1.25; right.rotation.z = Math.PI * 1.18;
      const coreGeo = new T.TorusGeometry(0.38, 0.08, 24, 48);
      const coreMat = new T.MeshStandardMaterial({ color: 0x0e7c7b, roughness: 0.2, metalness: 0.8, emissive: 0x0e7c7b, emissiveIntensity: 0.3 });
      const core = new T.Mesh(coreGeo, coreMat); core.rotation.y = Math.PI / 2;
      group.add(left, right, core);
      scene.add(group);

      const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); };
      size();
      const ro = new ResizeObserver(size); ro.observe(el);
      let mx = 0, my = 0, tx = 0, ty = 0;
      const onMove = (e: PointerEvent) => { mx = (e.clientX - innerWidth / 2) * 0.0006; my = (e.clientY - innerHeight / 2) * 0.0006; };
      addEventListener("pointermove", onMove);
      const clock = new T.Clock();
      let raf = 0;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const t = clock.getElapsedTime();
        tx += (mx - tx) * 0.05; ty += (my - ty) * 0.05;
        group.rotation.set(Math.sin(t * 0.5) * 0.08 + ty, Math.sin(t * 0.35) * 0.6 + tx, Math.cos(t * 0.3) * 0.05);
        group.position.y = Math.sin(t * 0.8) * 0.12;
        renderer.render(scene, camera);
      };
      tick();
      setLive(true);
      stop = () => {
        cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", onMove);
        geo.dispose(); coreGeo.dispose(); mat.dispose(); coreMat.dispose(); renderer.dispose();
        renderer.domElement.remove();
      };
    }).catch(() => {});
    return () => { cancelled = true; stop(); };
  }, [dark]);

  return (
    <div ref={ref} className={`relative [&>canvas]:absolute [&>canvas]:inset-0 [&>canvas]:size-full ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo: a vector file, nothing for the image optimiser to resize */}
      {!live && <img src={dark ? "/logo-white.svg" : "/logo-symbol.svg"} alt="" className="absolute inset-0 m-auto max-h-[45%] max-w-[70%] object-contain" />}
    </div>
  );
}

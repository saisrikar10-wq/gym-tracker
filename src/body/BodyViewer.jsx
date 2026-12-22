// The 3D body: drag to spin, pinch to zoom, tap a muscle to light it up.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { cssVar } from '../theme';

const MODEL_URL = './body.glb';
let modelPromise = null;

function loadModel() {
  if (!modelPromise) {
    const draco = new DRACOLoader();
    draco.setDecoderPath('./draco/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    modelPromise = loader.loadAsync(MODEL_URL).catch((e) => {
      modelPromise = null;
      throw e;
    });
  }
  return modelPromise;
}

// Mesh names look like "Chest|r" or "Lower_back|l" (three.js swaps spaces for underscores).
function groupOf(name) {
  const base = name.split('|')[0].replace(/_/g, ' ');
  if (base === 'Other' || base === 'Bones' || !name.includes('|')) return null;
  return base;
}

const muscleMat = new THREE.MeshPhysicalMaterial({
  color: '#8f8580', roughness: 0.42, metalness: 0, sheen: 0.7, sheenRoughness: 0.5, sheenColor: '#ffd8c8',
  clearcoat: 0.15, clearcoatRoughness: 0.6,
});
const deepMat = new THREE.MeshPhysicalMaterial({ color: '#6f6662', roughness: 0.5, sheen: 0.5, sheenColor: '#ffd8c8' });
const boneMat = new THREE.MeshStandardMaterial({ color: '#cfc6b6', roughness: 0.7 });
const glowMat = new THREE.MeshPhysicalMaterial({
  color: '#0aa8ff', emissive: '#0077ff', emissiveIntensity: 0.6, roughness: 0.38, sheen: 0.4, sheenColor: '#7fdcff',
  clearcoat: 0.4, clearcoatRoughness: 0.3,
});
// The anatomy model has neighbouring muscles (e.g. the oblique's top edge) poking a few mm
// through others. Pull the lit muscle's depth 7 mm toward the camera so those slivers can't
// show through it. Screen position is unchanged: only the depth test moves. The lats are the
// exception: the traps lie right on top of them, and any pull makes the lats speckle through.
const GLOW_BIAS = 0.007;
const NO_BIAS = new Set(['Lats']);
const glowBias = { value: GLOW_BIAS };
glowMat.onBeforeCompile = (shader) => {
  shader.uniforms.glowBias = glowBias;
  shader.vertexShader = 'uniform float glowBias;\n' + shader.vertexShader.replace(
    '#include <project_vertex>',
    '#include <project_vertex>\ngl_Position = projectionMatrix * vec4(mvPosition.xyz + normalize(-mvPosition.xyz) * glowBias, 1.0);'
  );
};

export default function BodyViewer({ selected, onSelect, onReady, onError }) {
  const hostRef = useRef(null);
  const apiRef = useRef(null);
  const cb = useRef({ onSelect, onReady, onError });
  cb.current = { onSelect, onReady, onError };

  useEffect(() => {
    const host = hostRef.current;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.3;

    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
    // Lights ride along with the camera, so the body is lit the same from every side.
    scene.add(camera);
    scene.add(new THREE.HemisphereLight('#fff4ee', '#1a1014', 0.45));
    const key = new THREE.DirectionalLight('#fff6f0', 2.6);
    key.position.set(2.5, 3, 1);
    camera.add(key);
    const fill = new THREE.DirectionalLight('#dfe6ff', 0.6);
    fill.position.set(-3, 0.5, 1);
    camera.add(fill);
    // Back lights stay neutral: a tinted rim made plain muscle edges glow orange as they turned,
    // which looked like stray bits lighting up.
    const rim = new THREE.DirectionalLight('#fff1ea', 1.4);
    rim.position.set(-2.5, 1.5, -6);
    camera.add(rim);
    const rim2 = new THREE.DirectionalLight('#eef2ff', 0.8);
    rim2.position.set(2.5, 1, -6);
    camera.add(rim2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.9;
    // On load the body does one smooth turn and stops facing you (skipped with Reduce Motion).
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let intro = null; // { start, dist, y }
    const stopAuto = () => (intro = null);
    controls.addEventListener('start', stopAuto);

    const groups = {}; // group name -> meshes
    const pickables = [];
    let root = null;

    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = w + 'px';
      renderer.domElement.style.height = h + 'px';
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    loadModel()
      .then((gltf) => {
        if (disposed) return;
        root = gltf.scene.clone(true);
        root.traverse((o) => {
          if (!o.isMesh) return;
          const g = groupOf(o.name);
          if (o.name.startsWith('Bones')) o.material = boneMat;
          else if (o.name.startsWith('Under')) o.material = muscleMat; // hidden-ish muscles: never lit or tapped
          else if (g) {
            o.material = muscleMat;
            (groups[g] ||= []).push(o);
            pickables.push(o);
          } else o.material = deepMat;
        });
        // Centre the body and point the camera at it.
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        root.position.sub(center);
        scene.add(root);
        const fit = (size.y / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const dist = fit * 1.12;
        camera.position.set(0, size.y * 0.04, dist);
        camera.near = dist / 100;
        camera.far = dist * 10;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.minDistance = dist * 0.3;
        controls.maxDistance = dist * 1.4;
        controls.update();
        // Spin sideways only: lock the up/down tilt at the starting eye level.
        controls.minPolarAngle = controls.maxPolarAngle = controls.getPolarAngle();
        if (!reduceMotion) intro = { start: performance.now(), dist, y: camera.position.y };
        applySelection(apiRef.current?.selected ?? null);
        // Dev-only hook for visual test scripts (stripped from production builds).
        if (import.meta.env.DEV) window.__body = { glowBias, THREE, root, camera, renderer, scene, controls, dist, groups, applySelection, stopAuto };
        cb.current.onReady && cb.current.onReady();
      })
      .catch((e) => {
        console.error(e);
        cb.current.onError && cb.current.onError(e);
      });

    function applyThemeColour() {
      const c = new THREE.Color(cssVar('--sel') || '#f5b935');
      glowMat.color.copy(c);
      glowMat.emissive.copy(c).multiplyScalar(0.75);
      glowMat.sheenColor.copy(c).lerp(new THREE.Color('#ffffff'), 0.5);
    }
    applyThemeColour();
    window.addEventListener('themechange', applyThemeColour);

    function applySelection(sel) {
      glowBias.value = NO_BIAS.has(sel) ? 0 : GLOW_BIAS;
      for (const [g, meshes] of Object.entries(groups)) {
        meshes.forEach((m) => (m.material = g === sel ? glowMat : muscleMat));
      }
    }

    // A tap (not a drag) picks the muscle under the finger.
    const ray = new THREE.Raycaster();
    let down = null;
    const onDown = (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() });
    const onUp = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const quick = performance.now() - down.t < 500;
      down = null;
      if (moved > 8 || !quick || !root) return;
      stopAuto();
      const r = renderer.domElement.getBoundingClientRect();
      const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(p, camera);
      // Hit everything so bones/deep muscles in front block muscles behind them.
      // Bones block the tap; small non-gym muscles in front don't, so the gym muscle under them is picked.
      const hits = ray.intersectObject(root, true);
      const hit = hits.find((h) => h.object.name.startsWith('Bones') || groupOf(h.object.name));
      const g = hit ? groupOf(hit.object.name) : null;
      const cur = apiRef.current.selected;
      cb.current.onSelect && cb.current.onSelect(g && g !== cur ? g : null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    let raf = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const t = clock.getElapsedTime();
      glowMat.emissiveIntensity = 0.45 + Math.sin(t * 3) * 0.18;
      if (intro) {
        const k = Math.min(1, (performance.now() - intro.start) / 2600);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const a = e * Math.PI * 2;
        camera.position.set(Math.sin(a) * intro.dist, intro.y, Math.cos(a) * intro.dist);
        if (k >= 1) intro = null;
      }
      controls.update();
      // The reflection map would otherwise stay put in the world and slide across the body as
      // it spins. Turn it with the camera so the body looks lit the same from every side.
      scene.environmentRotation.y = controls.getAzimuthalAngle();
      renderer.render(scene, camera);
    };
    loop();

    apiRef.current = {
      selected: apiRef.current?.selected ?? null,
      applySelection,

    };

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      window.removeEventListener('themechange', applyThemeColour);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    if (!apiRef.current) return;
    apiRef.current.selected = selected;
    apiRef.current.applySelection(selected);
  }, [selected]);

  return <div ref={hostRef} className="body-host" />;
}

import * as THREE from 'three';
import { gsap } from 'gsap';
import { demoJourney } from './data/demo.js';

const rad = Math.PI / 180;

// A cool fill and a warm grazing key give the relief the look of a glazed atlas.
function porcelain(map) {
  return new THREE.ShaderMaterial({
    uniforms: { atlas: { value: map } },
    vertexShader: `
      varying vec2 coord;
      varying vec3 n;
      void main(){
        coord = uv;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 coord;
      varying vec3 n;
      void main(){
        vec3 normal = normalize(n);
        vec3 base = texture2D(atlas, coord).rgb;
        float key = dot(normal, normalize(vec3(-.50,.68,.54)));
        vec2 grid = coord * vec2(24.,12.);
        vec2 line = abs(fract(grid-.5)-.5)/max(fwidth(grid),vec2(.0001));
        float ink = (1.-smoothstep(.05,.8,min(line.x,line.y))) * smoothstep(.05,.25,normal.z);
        base *= vec3(1.19,.93,.93);
        vec3 color = base * (.33 + .92*smoothstep(-.5,1.,key));
        color += vec3(.05,.16,.18)*ink;
        color += vec3(.14,.13,.06)*pow(max(0.,key),8.);
        color += vec3(.27,.64,.69)*pow(1.-max(0.,normal.z),4.);
        gl_FragColor = vec4(color,1.);
      }`,
  });
}

function point({ lat, lng }) {
  return new THREE.Vector3().setFromSphericalCoords(1, (90 - lat) * rad, lng * rad);
}

function flight(start, end) {
  const points = [];
  const angle = start.angleTo(end);
  for (let step = 0; step <= 72; step++) {
    const t = step / 72;
    const p = new THREE.Vector3()
      .addScaledVector(start, Math.sin((1 - t) * angle))
      .addScaledVector(end, Math.sin(t * angle));
    points.push(p.setLength(1.01 + 0.2 * Math.sin(Math.PI * t)));
  }
  return new THREE.CatmullRomCurve3(points);
}

function makeScene(map) {
  const scene = new THREE.Scene();
  const world = new THREE.Group();
  scene.add(world);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), porcelain(map));
  // Align the atlas Greenwich meridian with the pins on the positive Z axis.
  earth.rotation.y = -Math.PI / 2;
  world.add(earth);

  const copper = new THREE.MeshBasicMaterial({ color: '#ff9c50' });
  const ivory = new THREE.MeshBasicMaterial({ color: '#fff4cd' });
  const halo = new THREE.MeshBasicMaterial({
    color: '#ff7a32',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const sphere = new THREE.SphereGeometry(1, 20, 12);
  const cities = demoJourney().map(point);
  const routes = [];
  for (let i = 0; i < cities.length - 1; i++) {
    const stop = cities[i];
    const path = flight(stop, cities[i + 1]);
    const route = new THREE.Mesh(new THREE.TubeGeometry(path, 72, 0.005, 6), copper);
    const glow = new THREE.Mesh(new THREE.TubeGeometry(path, 72, 0.013, 6), halo);
    world.add(route, glow);
    routes.push([route, glow]);
    const pin = new THREE.Mesh(sphere, ivory);
    pin.position.copy(stop).multiplyScalar(1.012);
    pin.scale.setScalar(0.019);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.032, 0.039, 36), copper);
    ring.position.copy(stop).multiplyScalar(1.01);
    ring.lookAt(stop.clone().multiplyScalar(2));
    world.add(pin, ring);
  }
  return { scene, world, routes };
}

export function mountGlobe(host) {
  const poster = host.querySelector('.globe-poster');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;margin:auto;pointer-events:none;';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const { signal } = events;
  let observer, resize, renderer, model, texture, timeline, lean;
  let shown = false;

  function dispose() {
    if (signal.aborted) return;
    events.abort();
    observer?.disconnect();
    resize?.disconnect();
    timeline?.kill();
    lean?.kill();
    const owned = new Set();
    model?.scene.traverse((obj) => {
      if (obj.isMesh) owned.add(obj.geometry).add(obj.material);
    });
    for (const resource of owned) resource.dispose();
    texture?.image.close();
    texture?.dispose();
    renderer?.dispose();
    if (renderer && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
    if (poster) poster.hidden = false;
  }

  async function start() {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) return;
    canvas.addEventListener('webglcontextlost', dispose, { signal });
    renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
    // Pre-baked Natural Earth countries, lakes and terrain from /data.
    // Repainting the full atlas during page entry blocks the main thread.
    const response = await fetch('/globe-atlas.webp', { signal });
    const atlas = await createImageBitmap(await response.blob(), {
      imageOrientation: 'flipY',
      resizeWidth: host.clientWidth < 480 ? 1536 : 3072,
    });
    if (signal.aborted) return atlas.close();
    texture = new THREE.Texture(atlas);
    texture.needsUpdate = true;
    texture.anisotropy = 2;
    model = makeScene(texture);
    const { world, scene, routes } = model;
    const camera = new THREE.PerspectiveCamera(14, 1, 0.1, 20);
    await renderer.compileAsync(scene, camera);
    if (signal.aborted) return;
    const pose = { latitude: 68, longitude: 30, distance: 9.1, legs: 3 };
    const offset = { x: 0, y: 0 };
    let size = 0;
    function render() {
      if (!size || !shown || document.hidden) return;
      camera.position.z = pose.distance;
      world.rotation.set(
        (pose.latitude + offset.y) * rad,
        (-pose.longitude + offset.x) * rad,
        -0.19,
        'ZXY',
      );
      routes.forEach((pair, index) => {
        const fraction = THREE.MathUtils.clamp(pose.legs - index, 0, 1);
        for (const { geometry } of pair)
          geometry.setDrawRange(0, Math.round((geometry.index.count * fraction) / 6) * 6);
      });
      renderer.render(scene, camera);
      if (poster) poster.hidden = true;
    }
    function fit() {
      size = Math.min(host.clientWidth, host.clientHeight);
      if (!size) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, 1200 / size));
      renderer.setSize(size, size);
      render();
    }
    function visibility() {
      const active = shown && !document.hidden;
      if (active) render();
      timeline.paused(!active || motion.matches);
      lean?.paused(!active);
    }
    function preference() {
      if (motion.matches) {
        lean?.kill();
        offset.x = offset.y = 0;
        timeline.progress(1).pause();
        render();
      }
    }
    function follow(event) {
      if (motion.matches || !shown || event.pointerType !== 'mouse') return;
      const rect = host.getBoundingClientRect();
      const reset = event.type === 'pointerleave';
      lean?.kill();
      lean = gsap.to(offset, {
        x: reset ? 0 : 14 * ((event.clientX - rect.left) / rect.width - 0.5),
        y: reset ? 0 : 10 * ((event.clientY - rect.top) / rect.height - 0.5),
        duration: 0.6,
        ease: 'power2.out',
        onUpdate: render,
      });
    }
    timeline = gsap
      .timeline({ paused: true, onUpdate: render })
      .from(
        pose,
        { latitude: 51, longitude: -14, distance: 9.7, duration: 2.8, ease: 'power2.out' },
        0,
      )
      .from(pose, { legs: 0, duration: 2.4, ease: 'sine.inOut' }, 0);
    preference();
    host.append(canvas);
    resize = new ResizeObserver(fit);
    resize.observe(host);
    observer = new IntersectionObserver(([entry]) => {
      shown = entry.isIntersecting;
      visibility();
    });
    observer.observe(host);
    document.addEventListener('visibilitychange', visibility, { signal });
    // The local showcase renderer samples this same camera path at exact frame times.
    dispose.seek = (seconds) => {
      timeline.pause().time(seconds);
      render();
      return shown && !!size;
    };
    motion.addEventListener('change', preference, { signal });
    host.addEventListener('pointermove', follow, { signal });
    host.addEventListener('pointerleave', follow, { signal });
    fit();
  }
  dispose.seek = () => false;
  start().catch(dispose);
  return dispose;
}

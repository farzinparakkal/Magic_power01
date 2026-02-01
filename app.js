// Gesture Vortex Builder - Three.js + MediaPipe Hands
// Minimal, runnable. No build step required.

(() => {
  const statusEl = document.getElementById('statusText');
  const canvas = document.getElementById('scene');
  const videoEl = document.getElementById('input_video');
  const overlay = document.getElementById('landmarks');
  const overlayCtx = overlay.getContext('2d');

  // --- Three.js Setup ---
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
  camera.position.set(0, 0, 180);

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    overlay.width = Math.min(500, Math.round(w * 0.35));
    overlay.height = Math.round(overlay.width * 0.75);
  };
  window.addEventListener('resize', resize);
  resize();

  // Ambient backdrop particles
  const PARTICLE_COUNT = 6000;
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const velocities = new Float32Array(PARTICLE_COUNT * 3);
  const bounds = 220;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    positions[i3 + 0] = (Math.random() * 2 - 1) * bounds;
    positions[i3 + 1] = (Math.random() * 2 - 1) * bounds;
    positions[i3 + 2] = (Math.random() * 2 - 1) * bounds;
    velocities[i3 + 0] = (Math.random() * 2 - 1) * 0.05;
    velocities[i3 + 1] = (Math.random() * 2 - 1) * 0.05;
    velocities[i3 + 2] = (Math.random() * 2 - 1) * 0.05;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0x89a3ff,
    size: 1.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.9,
  });
  const points = new THREE.Points(geom, material);
  scene.add(points);

  // Subtle fog effect
  scene.fog = new THREE.FogExp2(0x0b1324, 0.004);

  // Lighting (for potential future meshes)
  const light = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(light);

  // --- Vortex State ---
  const vortex = {
    active: false,
    pos: new THREE.Vector3(0, 0, 0),
    strength: 0,
    targetStrength: 0,
  };

  // --- Blast State ---
  const blast = {
    active: false,
    pos: new THREE.Vector3(0, 0, 0),
    age: 0,
    duration: 0.5, // blast effect duration
    power: 150, // blast force magnitude
  };

  function applyBlast(dt) {
    if (!blast.active) return;

    blast.age += dt;
    const progress = blast.age / blast.duration;

    if (progress >= 1) {
      blast.active = false;
      return;
    }

    // Blast force decreases over time
    const falloff = 1 - progress;
    const blastForce = blast.power * falloff * dt;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const px = positions[i3 + 0];
      const py = positions[i3 + 1];
      const pz = positions[i3 + 2];

      // Vector from blast center to particle
      let dx = px - blast.pos.x;
      let dy = py - blast.pos.y;
      let dz = pz - blast.pos.z;

      const r = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.5;

      // Normalize direction
      dx /= r;
      dy /= r;
      dz /= r;

      // Blast pushes particles outward
      velocities[i3 + 0] += dx * blastForce;
      velocities[i3 + 1] += dy * blastForce;
      velocities[i3 + 2] += dz * blastForce;
    }
  }

  function applyVortex(dt) {
    if (!vortex.active && vortex.strength < 0.001) return;

    // Smooth strength toward target
    vortex.strength += (vortex.targetStrength - vortex.strength) * Math.min(1, dt * 5);

    const baseStrength = vortex.strength; // 0..1.5 typical
    const damping = 0.985;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const px = positions[i3 + 0];
      const py = positions[i3 + 1];
      const pz = positions[i3 + 2];

      // Vector from particle to vortex center
      let dx = vortex.pos.x - px;
      let dy = vortex.pos.y - py;
      let dz = vortex.pos.z - pz;

      const r2 = dx * dx + dy * dy + dz * dz + 1; // avoid singularity
      const r = Math.sqrt(r2);

      // Swirl direction: perpendicular in XY plane + slight helical along Z
      // Tangential component around the axis toward vortex center.
      // Compute a pseudo tangential vector in XY plane
      const tx = -dy / r; // rotate 90° in XY
      const ty = dx / r;
      const tz = 0.15 * (dz / r); // add small helical pull

      // Attraction toward center
      const attraction = Math.min(1.0, 80 / r2);

      const swirl = baseStrength * 40 / r; // stronger nearer the core

      // Update velocity
      velocities[i3 + 0] = (velocities[i3 + 0] + tx * swirl * dt + dx * attraction * dt) * damping;
      velocities[i3 + 1] = (velocities[i3 + 1] + ty * swirl * dt + dy * attraction * dt) * damping;
      velocities[i3 + 2] = (velocities[i3 + 2] + tz * swirl * dt + dz * attraction * dt) * damping;

      // Integrate position
      positions[i3 + 0] += velocities[i3 + 0];
      positions[i3 + 1] += velocities[i3 + 1];
      positions[i3 + 2] += velocities[i3 + 2];

      // Soft bounds: wrap-around
      if (positions[i3 + 0] > bounds) positions[i3 + 0] = -bounds;
      if (positions[i3 + 0] < -bounds) positions[i3 + 0] = bounds;
      if (positions[i3 + 1] > bounds) positions[i3 + 1] = -bounds;
      if (positions[i3 + 1] < -bounds) positions[i3 + 1] = bounds;
      if (positions[i3 + 2] > bounds) positions[i3 + 2] = -bounds;
      if (positions[i3 + 2] < -bounds) positions[i3 + 2] = bounds;
    }

    geom.attributes.position.needsUpdate = true;
  }

  // --- MediaPipe Hands Setup ---
  let hands;
  let cameraFeed;
  let lastGesture = 'none';

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function mapHandToWorld(nx, ny, nz) {
    // nx, ny in [0,1] image coords. Convert to world space around origin within bounds/1.8
    const rangeX = bounds / 1.8;
    const rangeY = bounds / 1.8;
    const x = (nx - 0.5) * 2 * rangeX;
    const y = (0.5 - ny) * 2 * rangeY; // flip Y
    // MediaPipe z: negative values are closer to camera, range approx [-0.1, 0.1]
    const clampedZ = Math.max(-0.15, Math.min(0.15, nz || 0));
    const z = -clampedZ * 900; // map to scene depth
    return new THREE.Vector3(x, y, z);
  }

  function pinchDistance(landmarks) {
    const a = landmarks[4]; // thumb tip
    const b = landmarks[8]; // index tip
    const dx = a.x - b.x, dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  function spreadMeasure(landmarks) {
    // Rough openness based on average dist from wrist to fingertips
    const wrist = landmarks[0];
    const tips = [4, 8, 12, 16, 20];
    let sum = 0;
    for (const t of tips) {
      const p = landmarks[t];
      sum += Math.hypot(p.x - wrist.x, p.y - wrist.y);
    }
    return sum / tips.length; // ~0.15 (fist) to ~0.45 (open)
  }

  function isRockSign(landmarks) {
    // Rock sign: index and pinky extended, middle and ring bent
    const thumb = landmarks[4]; // thumb tip
    const index = landmarks[8]; // index tip
    const middle = landmarks[12]; // middle tip
    const ring = landmarks[16]; // ring tip
    const pinky = landmarks[20]; // pinky tip
    const wrist = landmarks[0];

    // Measure distances
    const indexDist = Math.hypot(index.x - wrist.x, index.y - wrist.y);
    const middleDist = Math.hypot(middle.x - wrist.x, middle.y - wrist.y);
    const ringDist = Math.hypot(ring.x - wrist.x, ring.y - wrist.y);
    const pinkyDist = Math.hypot(pinky.x - wrist.x, pinky.y - wrist.y);

    // Index and pinky should be extended (far from wrist)
    // Middle and ring should be bent (close to wrist)
    const isRock = indexDist > 0.3 && pinkyDist > 0.3 && middleDist < 0.25 && ringDist < 0.25;
    return isRock;
  }

  function detectGesture(landmarks) {
    const pinch = pinchDistance(landmarks);
    const spread = spreadMeasure(landmarks);
    if (isRockSign(landmarks)) return 'rock';
    if (pinch < 0.06) return 'pinch';
    if (spread > 0.38) return 'open';
    if (spread < 0.22) return 'fist';
    return 'neutral';
  }

  function onResults(results) {
    overlayCtx.save();
    overlayCtx.clearRect(0, 0, overlay.width, overlay.height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const lm = results.multiHandLandmarks[0];

      // Draw for feedback
      try {
        drawConnectors(overlayCtx, lm, HAND_CONNECTIONS, { color: '#6aa6ff', lineWidth: 2 });
        drawLandmarks(overlayCtx, lm, { color: '#ffffff', lineWidth: 1, radius: 2 });
      } catch (e) {}

      const gesture = detectGesture(lm);
      lastGesture = gesture;

      // Use index tip as pointer
      const idx = lm[8];
      const depthZ = lm[9]?.z ?? 0; // use mid index joint for depth stability
      const worldPos = mapHandToWorld(idx.x, idx.y, depthZ);

      if (gesture === 'pinch') {
        vortex.active = true;
        vortex.pos.copy(worldPos);
        vortex.targetStrength = 0.8; // base strength while pinching
        setStatus('Pinch: creating/moving vortex');
      } else if (gesture === 'open') {
        // Boost strength if active
        if (vortex.active) {
          vortex.targetStrength = Math.min(1.6, vortex.targetStrength + 0.02);
          setStatus('Open palm: boosting vortex');
        } else {
          setStatus('Open palm detected');
        }
      } else if (gesture === 'fist') {
        // Dissipate
        vortex.targetStrength = Math.max(0, vortex.targetStrength - 0.06);
        if (vortex.targetStrength < 0.05) {
          vortex.active = false;
        }
        setStatus('Fist: dissipating vortex');
      } else if (gesture === 'rock') {
        // Trigger blast
        blast.active = true;
        blast.pos.copy(worldPos);
        blast.age = 0;
        setStatus('Rock sign: BLAST!');
      } else {
        setStatus('Gesture: neutral');
      }
    } else {
      setStatus('Show your hand to the camera');
    }

    overlayCtx.restore();
  }

  async function initHands() {
    setStatus('Requesting camera...');

    hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });
    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });
    hands.onResults(onResults);

    // Use MediaPipe Camera utils
    try {
      cameraFeed = new Camera(videoEl, {
        onFrame: async () => {
          await hands.send({ image: videoEl });
        },
        width: 640,
        height: 480,
      });
      cameraFeed.start();
      setStatus('Camera started. Make a pinch to create a vortex.');
    } catch (err) {
      setStatus('Camera unavailable. Falling back to mouse control.');
      enableMouseFallback();
    }
  }

  // --- Mouse fallback ---
  function enableMouseFallback() {
    const state = { down: false };
    window.addEventListener('pointerdown', (e) => {
      state.down = true;
      const nx = e.clientX / window.innerWidth;
      const ny = e.clientY / window.innerHeight;
      const world = mapHandToWorld(nx, ny, -0.03);
      vortex.active = true;
      vortex.pos.copy(world);
      vortex.targetStrength = 0.8;
      setStatus('Mouse: vortex active');
    });
    window.addEventListener('pointermove', (e) => {
      if (!state.down) return;
      const nx = e.clientX / window.innerWidth;
      const ny = e.clientY / window.innerHeight;
      const world = mapHandToWorld(nx, ny, -0.03);
      vortex.pos.copy(world);
    });
    window.addEventListener('pointerup', () => {
      state.down = false;
      vortex.targetStrength = 0;
      vortex.active = false;
      setStatus('Mouse: vortex released');
    });
  }

  // --- Animation Loop ---
  let lastT = performance.now();
  function tick() {
    const now = performance.now();
    let dt = (now - lastT) / 1000;
    lastT = now;
    dt = Math.min(dt, 0.033); // clamp for stability

    applyBlast(dt);
    applyVortex(dt);

    // Gentle drift when no vortex
    if (!vortex.active && vortex.strength < 0.02) {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        positions[i3 + 0] += velocities[i3 + 0];
        positions[i3 + 1] += velocities[i3 + 1];
        positions[i3 + 2] += velocities[i3 + 2];
        if (positions[i3 + 0] > bounds) positions[i3 + 0] = -bounds;
        if (positions[i3 + 0] < -bounds) positions[i3 + 0] = bounds;
        if (positions[i3 + 1] > bounds) positions[i3 + 1] = -bounds;
        if (positions[i3 + 1] < -bounds) positions[i3 + 1] = bounds;
        if (positions[i3 + 2] > bounds) positions[i3 + 2] = -bounds;
        if (positions[i3 + 2] < -bounds) positions[i3 + 2] = bounds;
      }
      geom.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  // Kickoff
  initHands();
  tick();
})();

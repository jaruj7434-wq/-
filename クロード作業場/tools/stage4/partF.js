  // ---------- 3D 描画 ----------
  const pool = [];
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffd9a0, 0, 10, 2); scene.add(l); pool.push(l); }
  function render3D(t, dt) {
    const p = pathPos(path, s);
    const hy = yawOf(p.dx, p.dz);
    const lookAhead = rawPos(path, s + 4);
    const tyaw = state === 'run' || state === 'ending' ? yawOf(lookAhead.x - p.x, lookAhead.z - p.z) : hy;
    yaw = angLerp(yaw, tyaw + look, 1 - Math.exp(-dt * lookSpeed * 1.4));
    const run = state === 'run' && v > 1;
    const bob = run ? Math.sin(stepPhase * Math.PI) * 0.02 : 0;
    const sway = run ? Math.sin(stepPhase * Math.PI * 0.5) * 0.06 : 0;   // スキーの左右の揺れ
    const rx = -p.dz, rz = p.dx;
    const sh = shake * shake * 0.08;
    camera.position.set(p.x + rx * (lat + sway) + (Math.random() - 0.5) * sh, 1.45 + camY + bob + extraY + (Math.random() - 0.5) * sh, p.z + rz * (lat + sway) + (Math.random() - 0.5) * sh);
    camera.rotation.set(pitch + (run ? bob * 0.3 : 0), yaw + spinYaw, (run ? -sway * 0.35 : 0) + camRoll - lat * 0.06, 'YXZ');
    const fov = 72 + (run ? Math.max(0, v - 6) * 1.6 : 0);   // 速いほど視界が広がって、スピード感が出る
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
    sky.position.x = camera.position.x; sky.position.z = camera.position.z;
    // トンネルの中は暗い。外の明るさを落とす
    const inside = inTunnel(camera.position.x, camera.position.z);
    tunDark += ((inside ? 1 : 0) - tunDark) * Math.min(1, dt * 3);
    hemi.intensity = 1.15 * (1 - tunDark * 0.85); sun.intensity = 0.55 * (1 - tunDark);
    scene.fog.density = 0.018 + tunDark * 0.02;
    const exitK = cur && cur.type === 'tunnel' ? (cur.t > 4.2 ? 1 : 0.15) : 1;
    M.exit.color.setScalar(exitK);
    updateSnow(dt, inside ? 0 : 2.2);
    snowPts.visible = !inside;
    poseAval(t);
    // 近くの灯りに、本物の光を置く(数は固定)
    for (const L of lamps) {
      if (!L.ready) { L.mesh.getWorldPosition(L.pos); L.ready = true; }
      L.d = L.pos.distanceToSquared(camera.position);
      if (tunFlick) {
        const n = Math.sin(t * 13 + L.seed) + Math.sin(t * 31.7 + L.seed * 2.3) + Math.sin(t * 3.1 + L.seed);
        L.mul = n > 0.8 ? 0.04 : n > 0.4 ? 0.45 : 1;
      } else L.mul = 1;
      L.mat.emissiveIntensity = 2.6 * L.mul;
    }
    const near = tunDark > 0.05 ? lamps.slice().sort((a, b) => a.d - b.d).slice(0, pool.length) : [];
    pool.forEach((l, i) => {
      const L = near[i];
      if (!L) { l.intensity = 0; return; }
      l.position.set(L.pos.x + (L.pos.x > TX ? -0.4 : 0.4), L.pos.y - 0.2, L.pos.z);
      l.color.setHex(L.color); l.distance = L.dist;
      l.intensity = L.power * L.mul * tunDark;
    });
    renderer.render(scene, camera);
  }

  // ---------- 2D(文字と合図) ----------

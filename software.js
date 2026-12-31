/* Offline renderer for devices without WebGL. Same 3D mesh, smooth normals and baked
   accessibility as the GPU path. Orthographic projection, back-face culling and a
   per-pixel depth buffer, with supersampling at rest. */
window.laitsSoftware = function laitsSoftware(canvas, mesh) {
  'use strict';
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  const { pos, norm, tri, mat, ao } = mesh;
  const count = pos.length / 3;
  const xs = new Float32Array(count),
    ys = new Float32Array(count),
    ds = new Float32Array(count);
  const red = new Float32Array(count),
    green = new Float32Array(count),
    blue = new Float32Array(count);
  const baseR = [248, 211, 242, 255, 42, 250, 37],
    baseG = [208, 133, 241, 170, 41, 249, 35],
    baseB = [181, 98, 241, 165, 42, 250, 36];
  const fluff = [0.05, 0.067, 0.071, 0.033, 0.014, 0.022, 0.019];
  const shine = [4.2, 5, 3.4, 4, 15, 5, 25];
  const compress = (c) => (c <= 233 ? c : 233 + 22 * (1 - Math.exp((233 - c) / 22)));
  let image,
    depth,
    last = 0,
    settle = 0;
  let yaw = 0,
    pitch = 0,
    zoom = 1,
    offsetX = 0,
    offsetY = 0;
  function draw(rest) {
    const cw = canvas.clientWidth,
      ch = canvas.clientHeight;
    if (!cw || !ch) return;
    const density = rest
      ? Math.min(2.6, Math.max(2, (window.devicePixelRatio || 1) * 1.35), 1080 / ch, 1660 / cw)
      : Math.min(1.2, 440 / ch, 720 / cw);
    const width = Math.max(1, Math.round(cw * density)),
      height = Math.max(1, Math.round(ch * density));
    if (!image || image.width !== width || image.height !== height) {
      canvas.width = width;
      canvas.height = height;
      image = ctx.createImageData(width, height);
      depth = new Float32Array(width * height);
    } else image.data.fill(0);
    depth.fill(-Infinity);
    const pixels = image.data,
      scale = Math.min(width / 790, height / (872 + 108 * Math.abs(Math.sin(pitch)))) * zoom;
    const originX = (1 + offsetX) * width * 0.5 - 0.5,
      originY = (1 - offsetY) * height * 0.5 - 0.5;
    const sy = Math.sin(yaw),
      cy = Math.cos(yaw),
      sp = Math.sin(pitch),
      cp = Math.cos(pitch);
    for (let i = 0, j = 0; i < count; i++, j += 3) {
      const x = pos[j],
        y = pos[j + 1],
        z = pos[j + 2] - 428,
        d = x * sy - y * cy;
      xs[i] = originX + (x * cy + y * sy) * scale;
      ys[i] = originY - (z * cp - d * sp) * scale;
      ds[i] = d * cp + z * sp;
      const a = norm[j],
        b = norm[j + 1],
        c = norm[j + 2],
        v = a * sy - b * cy;
      const nx = a * cy + b * sy,
        ny = c * cp - v * sp,
        nz = v * cp + c * sp;
      if (nz < -0.16) {
        red[i] = green[i] = blue[i] = 0;
        continue;
      }
      const id = mat[i],
        openness = Math.max(0, Math.min(1, ao[i]));
      const key = Math.max(0, 0.82 * (-0.58 * nx + 0.665 * ny + 0.47 * nz) + 0.18);
      const fill = Math.max(0, 0.76 * nx + 0.21 * ny + 0.46 * nz);
      const rim = 1 - Math.min(1, Math.max(0, nz)),
        silk = rim * rim;
      let spec = Math.max(0, -0.383 * nx + 0.447 * ny + 0.808 * nz);
      spec *= spec;
      spec *= spec;
      spec *= spec;
      spec *= spec;
      if (id === 4 || id === 6) spec *= spec;
      const sheen = (spec * shine[id] + silk * fluff[id] * 224) * (0.48 + 0.52 * openness);
      const dark = 0.54 + 0.46 * openness;
      let factor = (0.8 + 0.013 * ny + 0.229 * key + 0.074 * fill + 0.023 * silk) * dark;
      if (id === 2 || id === 5)
        factor =
          (0.816 + 0.009 * ny + 0.175 * key + 0.074 * fill + 0.007 * silk) * (0.57 + 0.43 * openness);
      if (id === 1 && z < -325) factor *= 1 - 0.18 * Math.exp(-Math.max(0, z + 425.5) / 14);
      const warm = (1 - openness) * (id === 2 || id === 5 ? 1.3 : 5.9);
      red[i] = compress(baseR[id] * factor + sheen + warm + 1.1 * key);
      green[i] = compress(baseG[id] * factor + sheen - 0.14 * warm);
      blue[i] = compress(baseB[id] * factor + sheen - 0.62 * warm + (id === 2 || id === 5 ? 2.2 : 0));
    }
    for (let t = 0; t < tri.length; t += 3) {
      const i0 = tri[t],
        i1 = tri[t + 1],
        i2 = tri[t + 2];
      const x0 = xs[i0],
        y0 = ys[i0],
        x1 = xs[i1],
        y1 = ys[i1],
        x2 = xs[i2],
        y2 = ys[i2];
      const ax = x1 - x0,
        ay = y1 - y0,
        bx = x2 - x0,
        by = y2 - y0;
      const det = ay * bx - ax * by;
      if (det <= 0.00001) continue;
      const l = Math.max(0, Math.ceil(Math.min(x0, x1, x2))),
        r = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2)));
      if (l > r) continue;
      const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2))),
        bottom = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2)));
      if (top > bottom) continue;
      const inv = 1 / det,
        du = -by * inv,
        dv = ay * inv,
        uy = bx * inv,
        vy = -ax * inv;
      const d0 = ds[i0],
        da = ds[i1] - d0,
        db = ds[i2] - d0;
      const r0 = red[i0],
        ra = red[i1] - r0,
        rb = red[i2] - r0;
      const g0 = green[i0],
        ga = green[i1] - g0,
        gb = green[i2] - g0;
      const b0 = blue[i0],
        ba = blue[i1] - b0,
        bb = blue[i2] - b0;
      for (let py = top; py <= bottom; py++) {
        let q = py * width + l,
          u = (l - x0) * du + (py - y0) * uy,
          vv = (l - x0) * dv + (py - y0) * vy;
        for (let px = l; px <= r; px++, q++, u += du, vv += dv) {
          if (u < -0.00001 || vv < -0.00001 || u + vv > 1.00001) continue;
          const d = d0 + da * u + db * vv;
          if (d <= depth[q]) continue;
          depth[q] = d;
          const p = q << 2;
          pixels[p] = r0 + ra * u + rb * vv;
          pixels[p + 1] = g0 + ga * u + gb * vv;
          pixels[p + 2] = b0 + ba * u + bb * vv;
          pixels[p + 3] = 255;
        }
      }
    }
    if (rest) {
      // A very fine diffuse texture, below one CSS pixel. Deterministic across redraws.
      let seed = 1647;
      for (let p = 0; p < pixels.length; p += 4) {
        if (!pixels[p + 3]) continue;
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const grain = ((seed & 255) - 127.5) * (pixels[p] < 75 ? 0.014 : 0.049);
        pixels[p] += grain;
        pixels[p + 1] += grain;
        pixels[p + 2] += grain;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return function render(y = 0, p = 0, z = 1, ox = 0, oy = 0) {
    yaw = y;
    pitch = p;
    zoom = z;
    offsetX = ox;
    offsetY = oy;
    const now = performance.now();
    const still = !last || now - last > 220;
    last = now;
    clearTimeout(settle);
    draw(still);
    if (!still)
      settle = setTimeout(() => {
        if (canvas.isConnected) draw(true);
      }, 145);
  };
};

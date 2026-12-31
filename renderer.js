/* Standalone WebGL 2 studio for the actual Blender mesh. No fetch, external
   textures, frame sequences or animation loops are required. */
(() => {
  'use strict';
  let canvas = document.querySelector('#model');
  if (!canvas || !window.laitsMeshData) return;
  function loadMesh([count, parts, encoded]) {
    const bytes = new Uint8Array(Math.floor(encoded.length / 4) * 3);
    let cursor = 0;
    for (let start = 0; start < encoded.length; start += 131072) {
      const section = atob(encoded.slice(start, start + 131072));
      for (let j = 0; j < section.length; ++j) bytes[cursor++] = section.charCodeAt(j);
    }
    const vertices = bytes.subarray(0, count * 14);
    const local = new Uint16Array(bytes.buffer, vertices.byteLength, (cursor - vertices.byteLength) / 2);
    const tri = new Uint32Array(local.length);
    let offset = 0;
    for (const [base, , faces] of parts) {
      const end = offset + 3 * faces;
      for (; offset < end; ++offset) tri[offset] = base + local[offset];
    }
    return { count, vertices, tri };
  }
  const mesh = loadMesh(window.laitsMeshData);
  delete window.laitsMeshData;

  function unpack() {
    const { count, vertices, tri } = mesh;
    const words = new Int16Array(vertices.buffer, 0, count * 7);
    const pos = new Float32Array(count * 3),
      norm = new Float32Array(count * 3);
    const mat = new Uint8Array(count),
      ao = new Float32Array(count);
    for (let i = 0; i < count; ++i) {
      for (let j = 0; j < 3; ++j) {
        pos[3 * i + j] = words[i * 7 + j] / 64 + (j === 2 ? 428 : 0);
        norm[3 * i + j] = words[i * 7 + 3 + j] / 32767;
      }
      mat[i] = vertices[i * 14 + 12];
      ao[i] = vertices[i * 14 + 13] / 255;
    }
    return { pos, norm, mat, ao, tri };
  }
  const vertexSource = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 position;
    layout(location = 1) in vec3 normal;
    layout(location = 2) in float material;
    layout(location = 3) in float occlusion;
    uniform mat3 rotation;
    uniform vec4 projection;
    out vec3 objectPoint;
    out vec3 viewNormal;
    out float openness;
    flat out int id;
    void main() {
      objectPoint = position / 64.;
      viewNormal = rotation * normal;
      openness = occlusion;
      id = int(material);
      vec3 p = rotation * objectPoint;
      gl_Position = vec4(p.xy * projection.xy + projection.zw, -p.z / 1100., 1.);
    }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    precision highp sampler3D;
    in vec3 objectPoint;
    in vec3 viewNormal;
    in float openness;
    flat in int id;
    uniform mat3 rotation;
    uniform sampler3D nap;
    out vec4 color;
    const vec3 pigments[7] = vec3[](
      vec3(248.,208.,181.), vec3(211.,133.,98.), vec3(242.,241.,241.),
      vec3(255.,170.,165.), vec3(42.,41.,42.), vec3(250.,249.,250.), vec3(37.,35.,36.)
    );
    const float sheen[7] = float[](.050,.067,.071,.033,.014,.022,.019);
    const float gloss[7] = float[](4.2,5.,3.4,4.,15.,5.,25.);
    const float textureWeight[7] = float[](.65,1.,.83,.42,.14,.23,.2);
    void main() {
      // The grain lives in the volume of the character and rotates with it.
      // Two scales mimic a fine peached finish over a softer mottled base.
      vec4 fibre = texture(nap, objectPoint * (0.78/64.), -.32) - .5;
      vec4 mottling = texture(nap, objectPoint * (0.19/64.) + .23) - .5;
      float fuzz = textureWeight[id];
      vec3 n = normalize(viewNormal + rotation * (fibre.xyz*.123 + mottling.xyz*.016)*fuzz);
      float ao = clamp(openness,0.,1.);
      float key = max(0.,.82 * dot(n,vec3(-.58,.665,.47)) + .18);
      float fill = max(0., dot(n,vec3(.76,.21,.46)));
      float rim = 1. - clamp(n.z,0.,1.);
      float silk = rim*rim;
      bool white = id == 2 || id == 5;
      bool ink = id == 4 || id == 6;
      float spec = pow(max(0.,dot(n,normalize(vec3(-.46,.44,.79)))),ink ? 21. : 16.);
      float reflection = (spec * gloss[id] + silk*sheen[id]*224.) * (.48+.52*ao);
      float light = (.8 + .013*n.y + .229*key + .074*fill + .023*silk) * (.54 + .46*ao);
      if (white) light = (.816 + .009*n.y + .175*key + .074*fill + .007*silk) * (.57+.43*ao);
      if (id == 1 && objectPoint.z < -325.) light *= 1. - .18*exp(-max(0.,objectPoint.z+425.5)/14.);
      float warmth = (1.-ao) * (white ? 1.3 : 5.9);
      vec3 rgb = pigments[id] * light + reflection;
      rgb += vec3(warmth+1.1*key,-.14*warmth,-.62*warmth+(white ? 2.2 : 0.));
      vec3 delta = max(vec3(0.),rgb-233.);
      rgb = min(rgb,vec3(233.)) + 22.*(1. - exp(-delta/22.));
      rgb += (fibre.w*16. + mottling.w*4.4)*fuzz;
      color = vec4(rgb/255.,1.);
    }`;

  function studio(gl) {
    const program = gl.createProgram();
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    compile(gl.VERTEX_SHADER, vertexSource);
    compile(gl.FRAGMENT_SHADER, fragmentSource);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const rotation = gl.getUniformLocation(program, 'rotation');
    const projection = gl.getUniformLocation(program, 'projection');
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    const attrib = (slot, size, type, normalize, offset) => {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, type, normalize, 14, offset);
    };
    attrib(0, 3, gl.SHORT, false, 0);
    attrib(1, 3, gl.SHORT, true, 6);
    attrib(2, 1, gl.UNSIGNED_BYTE, false, 12);
    attrib(3, 1, gl.UNSIGNED_BYTE, true, 13);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.tri, gl.STATIC_DRAW);
    const fibres = new Uint8Array(64 * 64 * 64 * 4);
    let seed = 162157;
    for (let i = 0; i < fibres.length; ++i) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      fibres[i] = seed & 255;
    }
    gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 64, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, fibres);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_3D);
    gl.uniform1i(gl.getUniformLocation(program, 'nap'), 0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Failed to initialise 3D buffers');
    canvas.dataset.renderer = 'webgl2';
    const basis = new Float32Array(9);
    return (yaw = 0, pitch = 0, zoom = 1, ox = 0, oy = 0) => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h || gl.isContextLost()) return;
      const density = Math.min(2.5, Math.max(1.75, window.devicePixelRatio || 1), 2360 / w, 1860 / h);
      const width = Math.round(w * density),
        height = Math.round(h * density);
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
      }
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const scale = Math.min(width / 790, height / (872 + 108 * Math.abs(sp))) * zoom;
      basis.set([cy, -sy * sp, sy * cp, sy, cy * sp, -cy * cp, 0, cp, sp]);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(rotation, false, basis);
      gl.uniform4f(projection, (2 * scale) / width, (2 * scale) / height, ox, oy);
      gl.drawElements(gl.TRIANGLES, mesh.tri.length, gl.UNSIGNED_INT, 0);
    };
  }
  const options = { alpha: true, antialias: true, depth: true, stencil: false };
  let gl;
  try {
    gl = canvas.getContext('webgl2', options);
    if (gl) window.laitsRender = studio(gl);
  } catch (error) {
    console.warn('Using the CPU mesh renderer', error.message);
  }
  if (!window.laitsRender) {
    if (gl) {
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
    canvas.dataset.renderer = 'software';
    window.laitsRender = window.laitsSoftware(canvas, unpack());
  } else {
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      paint = studio(gl);
    });
  }
  // Fit the whole character between the toolbars. While zooming allow the
  // silhouette to extend all the way to the rounded edges of the stage.
  const frame = document.querySelector('#turntable .turn-art');
  let paint = window.laitsRender;
  window.laitsRender = (yaw = 0, pitch = 0, zoom = 1, x = 0, y = 0) => {
    const full = canvas.getBoundingClientRect(),
      inner = frame.getBoundingClientRect();
    if (!full.width || !full.height) return;
    const fit = (box) => Math.min(box.width / 790, box.height / (872 + 108 * Math.abs(Math.sin(pitch))));
    const sx = inner.width / full.width,
      sy = inner.height / full.height;
    const ox = ((inner.left - full.left) * 2) / full.width + (1 + x) * sx - 1;
    const oy = 1 - ((inner.top - full.top) * 2) / full.height - (1 - y) * sy;
    paint(yaw, pitch, (zoom * fit(inner)) / fit(full), ox, oy);
  };
})();

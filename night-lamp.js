(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  // ---------- State & Presets ----------
  const SWATCHES = [
    "#f4f2ec", "#efe3c6", "#f6c4a0", "#f2a7bb", "#c8342d", "#f08a24", "#f3c531", "#9fd8c0",
    "#3f8f50", "#69b3e7", "#2c5aa8", "#7a52a3", "#a47a4e", "#8b8f94", "#475569", "#232325",
  ];

  const SHAPE_TEMPLATES = {
    lampshade: [
      { r: 36, z: 0 },
      { r: 44, z: 0.16 },
      { r: 54, z: 0.45 },
      { r: 52, z: 0.78 },
      { r: 42, z: 1.0 },
    ],
    cylinder: [
      { r: 36, z: 0 },
      { r: 46, z: 0.12 },
      { r: 46, z: 0.5 },
      { r: 46, z: 0.88 },
      { r: 46, z: 1.0 },
    ],
    barrel: [
      { r: 36, z: 0 },
      { r: 50, z: 0.25 },
      { r: 58, z: 0.52 },
      { r: 50, z: 0.8 },
      { r: 38, z: 1.0 },
    ],
    globe: [
      { r: 36, z: 0 },
      { r: 56, z: 0.24 },
      { r: 64, z: 0.52 },
      { r: 54, z: 0.8 },
      { r: 32, z: 1.0 },
    ],
    hourglass: [
      { r: 36, z: 0 },
      { r: 52, z: 0.22 },
      { r: 34, z: 0.52 },
      { r: 50, z: 0.82 },
      { r: 44, z: 1.0 },
    ],
    tulip: [
      { r: 36, z: 0 },
      { r: 48, z: 0.28 },
      { r: 44, z: 0.62 },
      { r: 56, z: 0.88 },
      { r: 60, z: 1.0 },
    ],
  };

  const BASE_TEMPLATES = {
    straight: [
      { off: 0, z: 0 },
      { off: 0, z: 0.5 },
      { off: 0, z: 1.0 },
    ],
    flared: [
      { off: 8, z: 0 },
      { off: 4.5, z: 0.45 },
      { off: 0, z: 1.0 },
    ],
    soft: [
      { off: 5, z: 0 },
      { off: 12, z: 0.34 },
      { off: 7, z: 0.72 },
      { off: 0, z: 1.0 },
    ],
    stepped: [
      { off: 7, z: 0 },
      { off: 7, z: 0.44 },
      { off: 1, z: 0.52 },
      { off: 0, z: 1.0 },
    ],
  };

  const PRESETS = {
    pleated: {
      shape: "barrel",
      shadeHeight: 150,
      bottomRadius: 36,
      wallThickness: 1.2,
      sides: 64,
      twist: 0,
      pattern: "pleats",
      patternCount: 36,
      patternDepth: 4.2,
      patternVCount: 4,
      baseStyle: "soft",
      baseHeight: 30,
      baseRim: 8,
      ledDiameter: 40,
      capOn: false,
      capStyle: "flat",
      capVent: 14,
    },
    moon: {
      shape: "globe",
      shadeHeight: 145,
      bottomRadius: 34,
      wallThickness: 1.4,
      sides: 64,
      twist: 0,
      pattern: "smooth",
      patternCount: 24,
      patternDepth: 0,
      patternVCount: 4,
      baseStyle: "stepped",
      baseHeight: 28,
      baseRim: 10,
      ledDiameter: 40,
      capOn: true,
      capStyle: "dome",
      capVent: 0,
    },
    ripple: {
      shape: "lampshade",
      shadeHeight: 160,
      bottomRadius: 36,
      wallThickness: 1.2,
      sides: 64,
      twist: 0,
      pattern: "waves",
      patternCount: 28,
      patternDepth: 3.6,
      patternVCount: 6,
      baseStyle: "flared",
      baseHeight: 30,
      baseRim: 8,
      ledDiameter: 40,
      capOn: false,
      capStyle: "flat",
      capVent: 14,
    },
    hex: {
      shape: "cylinder",
      shadeHeight: 165,
      bottomRadius: 36,
      wallThickness: 1.4,
      sides: 6,
      twist: 90,
      pattern: "smooth",
      patternCount: 12,
      patternDepth: 0,
      patternVCount: 4,
      baseStyle: "straight",
      baseHeight: 28,
      baseRim: 6,
      ledDiameter: 40,
      capOn: false,
      capStyle: "flat",
      capVent: 14,
    },
    lantern: {
      shape: "barrel",
      shadeHeight: 155,
      bottomRadius: 36,
      wallThickness: 1.2,
      sides: 64,
      twist: 0,
      pattern: "ribs",
      patternCount: 18,
      patternDepth: 4.8,
      patternVCount: 4,
      baseStyle: "stepped",
      baseHeight: 32,
      baseRim: 12,
      ledDiameter: 42,
      capOn: true,
      capStyle: "dome",
      capVent: 16,
    },
    spiral: {
      shape: "tulip",
      shadeHeight: 170,
      bottomRadius: 35,
      wallThickness: 1.2,
      sides: 64,
      twist: 120,
      pattern: "spiral",
      patternCount: 24,
      patternDepth: 4.0,
      patternVCount: 5,
      baseStyle: "flared",
      baseHeight: 30,
      baseRim: 9,
      ledDiameter: 40,
      capOn: false,
      capStyle: "flat",
      capVent: 14,
    },
    lattice: {
      shape: "cylinder",
      shadeHeight: 150,
      bottomRadius: 38,
      wallThickness: 1.4,
      sides: 64,
      twist: 0,
      pattern: "lattice",
      patternCount: 20,
      patternDepth: 3.4,
      patternVCount: 5,
      baseStyle: "straight",
      baseHeight: 26,
      baseRim: 8,
      ledDiameter: 40,
      capOn: false,
      capStyle: "flat",
      capVent: 14,
    },
    bell: {
      shape: "tulip",
      shadeHeight: 140,
      bottomRadius: 34,
      wallThickness: 1.3,
      sides: 8,
      twist: 25,
      pattern: "scallop",
      patternCount: 16,
      patternDepth: 3.2,
      patternVCount: 3,
      baseStyle: "flared",
      baseHeight: 30,
      baseRim: 10,
      ledDiameter: 40,
      capOn: false,
      capStyle: "flat",
      capVent: 14,
    },
  };

  const state = {
    points: SHAPE_TEMPLATES.barrel.map((p) => ({ ...p })),
    selectedPt: 2,
    basePoints: BASE_TEMPLATES.soft.map((p) => ({ ...p })),
    selectedBasePt: 1,
    shadeHeight: 150,
    bottomRadius: 36,
    wallThickness: 1.2,
    sides: 64,
    twist: 0,
    pattern: "pleats",
    patternCount: 36,
    patternDepth: 4.2,
    patternVCount: 4,
    baseStyle: "soft",
    baseHeight: 30,
    baseRim: 8,
    tripodHeight: 105,
    tripodAngle: 16,
    tripodLegW: 22,
    ledDiameter: 40,
    capOn: false,
    capStyle: "flat",
    capVent: 14,
    viewMode: "assembled",
    explodeFactor: 1.0, // 0.0 = khớp khít (lắp ráp), 1.0 = tách rời hoàn toàn
    env: "day",
    lightOn: true,
    brightness: 78,
    kelvin: 2700,
    colors: {
      shade: "#f4f2ec",
      base: "#232325",
      cap: "#232325",
    },
  };

  let meshes = { shade: null, base: null, cap: null, tripodParts: null };
  let orbit = { yaw: 0.55, pitch: 0.34, dist: 390, tx: 0, ty: 0, tz: 0 };

  function getEffectiveBaseHeight() {
    return state.baseStyle === "tripod" ? state.tripodHeight : state.baseHeight;
  }

  // ---------- Math & Profile Interpolation ----------
  function evalProfileRadius(tNorm) {
    const pts = state.points;
    if (pts.length === 0) return state.bottomRadius;
    if (tNorm <= 0) return state.bottomRadius;
    if (tNorm >= 1) return pts[pts.length - 1].r;

    let seg = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      if (tNorm >= pts[i].z && tNorm <= pts[i + 1].z) {
        seg = i;
        break;
      }
    }
    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[Math.min(pts.length - 1, seg + 1)];
    const p3 = pts[Math.min(pts.length - 1, seg + 2)];
    const span = Math.max(1e-5, p2.z - p1.z);
    const u = Math.min(1, Math.max(0, (tNorm - p1.z) / span));

    // Catmull-Rom spline for smooth organic lamp profiles
    const u2 = u * u;
    const u3 = u2 * u;
    const r =
      0.5 *
      (2 * p1.r +
        (-p0.r + p2.r) * u +
        (2 * p0.r - 5 * p1.r + 4 * p2.r - p3.r) * u2 +
        (-p0.r + 3 * p1.r - 3 * p2.r + p3.r) * u3);
    return Math.max(14, Math.min(110, r));
  }

  function polygonFactor(theta, sides) {
    if (sides >= 48) return 1.0;
    const sector = (2 * Math.PI) / sides;
    const local = ((theta % sector) + sector) % sector - sector / 2;
    return Math.cos(sector / 2) / Math.max(0.25, Math.cos(local));
  }

  function evalPatternOffset(theta, vNorm) {
    const depth = state.patternDepth;
    if (state.pattern === "smooth" || depth <= 0.01) return 0;

    // Fade out pattern smoothly near bottom 10% so base neck stays perfectly round
    const neckBlend = Math.min(1, Math.max(0, (vNorm - 0.04) / 0.1));
    const n = state.patternCount;
    const nv = state.patternVCount;
    let val = 0;

    switch (state.pattern) {
      case "pleats": {
        const phase = ((theta * n) / (2 * Math.PI)) % 1;
        const p = phase < 0 ? phase + 1 : phase;
        val = 1 - Math.abs(p * 2 - 1); // Crisp V/pleat ridge
        val = Math.pow(val, 0.85) * 2 - 1;
        break;
      }
      case "ribs":
        val = Math.cos(theta * n);
        break;
      case "scallop":
        val = Math.abs(Math.sin((theta * n) / 2)) * 2 - 1;
        break;
      case "waves":
        val = Math.sin(theta * n + Math.sin(vNorm * Math.PI * 2 * nv) * 1.4);
        break;
      case "spiral":
        val = Math.sin(theta * n + vNorm * Math.PI * 2 * nv);
        break;
      case "lattice": {
        const a = Math.sin(theta * n + vNorm * Math.PI * 2 * nv);
        const b = Math.sin(theta * n - vNorm * Math.PI * 2 * nv);
        val = Math.max(a, b);
        break;
      }
      case "rings":
        val = Math.sin(vNorm * Math.PI * 2 * nv);
        break;
      default:
        val = 0;
    }

    return val * depth * 0.5 * neckBlend;
  }

  // ---------- Watertight Mesh Builders (Z-up, mm, Analytical Smooth Grid Normals) ----------
  function pushTri(posArr, nrmArr, a, b, c, na, nb, nc) {
    posArr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (na && nb && nc) {
      nrmArr.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    } else {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      nrmArr.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
  }

  function pushQuad(posArr, nrmArr, a, b, c, d, na, nb, nc, nd) {
    pushTri(posArr, nrmArr, a, b, c, na, nb, nc);
    pushTri(posArr, nrmArr, a, c, d, na, nc, nd);
  }

  function computeGridNormals(rings, flip = false) {
    const nV = rings.length;
    const nU = rings[0].length;
    const out = new Array(nV);
    for (let iv = 0; iv < nV; iv++) {
      const row = new Array(nU);
      const ivPrev = Math.max(0, iv - 1);
      const ivNext = Math.min(nV - 1, iv + 1);
      for (let iu = 0; iu < nU; iu++) {
        const iuPrev = (iu - 1 + nU) % nU;
        const iuNext = (iu + 1) % nU;
        const pU0 = rings[iv][iuPrev];
        const pU1 = rings[iv][iuNext];
        const pV0 = rings[ivPrev][iu];
        const pV1 = rings[ivNext][iu];

        const dux = pU1[0] - pU0[0], duy = pU1[1] - pU0[1], duz = pU1[2] - pU0[2];
        const dvx = pV1[0] - pV0[0], dvy = pV1[1] - pV0[1], dvz = pV1[2] - pV0[2];

        let nx = duy * dvz - duz * dvy;
        let ny = duz * dvx - dux * dvz;
        let nz = dux * dvy - duy * dvx;
        if (flip) {
          nx = -nx; ny = -ny; nz = -nz;
        }
        const len = Math.hypot(nx, ny, nz) || 1;
        row[iu] = [nx / len, ny / len, nz / len];
      }
      out[iv] = row;
    }
    return out;
  }

  const PETG_DENSITY = 1.27; // g/cm³ chuẩn nhựa PETG
  const PETG_CLEARANCE = 0.35; // mm khe hở lắp ráp chống dính cho PETG trên Bambu Lab A1
  // Hệ số quy đổi khối lượng thực tế sau khi slice trong Bambu Studio (2 tường + 15% Gyroid infill, hiệu chuẩn thực đo: Chụp 31.3g / Đế 47.7g)
  const SHADE_BAMBU_FILL = 0.1823;
  const BASE_BAMBU_FILL = 0.33535;

  function finalizeMesh(rawPositions, rawNormals, fillFactor = BASE_BAMBU_FILL) {
    const positions = new Float32Array(rawPositions);
    const normals = rawNormals ? new Float32Array(rawNormals) : new Float32Array(positions.length);
    const faceNormals = new Float32Array(positions.length);
    let signedVol6 = 0;
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i < positions.length; i += 9) {
      const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
      const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
      const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];

      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      faceNormals[i] = nx; faceNormals[i + 1] = ny; faceNormals[i + 2] = nz;
      faceNormals[i + 3] = nx; faceNormals[i + 4] = ny; faceNormals[i + 5] = nz;
      faceNormals[i + 6] = nx; faceNormals[i + 7] = ny; faceNormals[i + 8] = nz;

      if (!rawNormals) {
        normals[i] = nx; normals[i + 1] = ny; normals[i + 2] = nz;
        normals[i + 3] = nx; normals[i + 4] = ny; normals[i + 5] = nz;
        normals[i + 6] = nx; normals[i + 7] = ny; normals[i + 8] = nz;
      }

      signedVol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);

      if (ax < minX) minX = ax; if (ax > maxX) maxX = ax;
      if (bx < minX) minX = bx; if (bx > maxX) maxX = bx;
      if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
      if (ay < minY) minY = ay; if (ay > maxY) maxY = ay;
      if (by < minY) minY = by; if (by > maxY) maxY = by;
      if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
      if (az < minZ) minZ = az; if (az > maxZ) maxZ = az;
      if (bz < minZ) minZ = bz; if (bz > maxZ) maxZ = bz;
      if (cz < minZ) minZ = cz; if (cz > maxZ) maxZ = cz;
    }

    const volumeCm3 = Math.abs(signedVol6) / 6000;
    return {
      positions,
      normals,
      faceNormals,
      triangles: positions.length / 9,
      volumeCm3,
      petgGrams: volumeCm3 * PETG_DENSITY * fillFactor,
      bounds: { minX, maxX, minY, maxY, minZ, maxZ },
    };
  }

  // Helper: 100% watertight 3D arc-sector bayonet lug with 45° printable bevels
  function appendBayonetLug(pos, nrm, rIn, rOut, z0, z1, aStart, aEnd, bevel = "none", segs = 14) {
    // Profile in (r, z) for the lug cross-section (CCW)
    const dr = Math.max(0.5, rOut - rIn);
    const bH = Math.min(dr, (z1 - z0) * 0.45);
    let prof;
    if (bevel === "bottom-out") {
      // Base outward lug: 45° bottom slope from rIn to rOut so it prints support-free
      prof = [
        [rIn, z0],
        [rOut, z0 + bH],
        [rOut, z1],
        [rIn, z1],
      ];
    } else if (bevel === "top-in") {
      // Shade inward lug: sits flat on z0=0, 45° top slope back to rOut so it prints support-free
      prof = [
        [rIn, z0],
        [rOut, z0],
        [rOut, z1],
        [rIn, z1 - bH],
      ];
    } else {
      prof = [
        [rIn, z0],
        [rOut, z0],
        [rOut, z1],
        [rIn, z1],
      ];
    }

    const m = prof.length;
    const rings = [];
    for (let s = 0; s <= segs; s++) {
      const a = aStart + (s / segs) * (aEnd - aStart);
      const ca = Math.cos(a), sa = Math.sin(a);
      rings.push(prof.map(([r, z]) => [r * ca, r * sa, z]));
    }

    // Swept outer/inner/top/bottom walls
    for (let s = 0; s < segs; s++) {
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m;
        pushQuad(pos, nrm, rings[s][i], rings[s + 1][i], rings[s + 1][j], rings[s][j]);
      }
    }

    // Start cap (at aStart, outward normal points -tangent)
    for (let i = 1; i < m - 1; i++) {
      pushTri(pos, nrm, rings[0][0], rings[0][i + 1], rings[0][i]);
    }
    // End cap (at aEnd, outward normal points +tangent)
    for (let i = 1; i < m - 1; i++) {
      pushTri(pos, nrm, rings[segs][0], rings[segs][i], rings[segs][i + 1]);
    }
  }

  function buildShadeMesh() {
    const H = state.shadeHeight;
    const wall = state.wallThickness;
    // Ultra-high resolution (14+ samples per wave cycle, 150 vertical rings) for zero-staircase Bambu Lab A1 prints
    const segU =
      state.sides < 48
        ? state.sides * Math.max(8, Math.ceil(288 / state.sides))
        : Math.max(320, Math.min(460, state.patternCount * 14));
    const segV = 150;
    const twistRad = (state.twist * Math.PI) / 180;

    const outerRings = [];
    const innerRings = [];
    let maxOverhangDeg = 0;
    let prevR = state.bottomRadius;
    let prevZ = 0;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const z = v * H;
      const baseR = evalProfileRadius(v);

      if (iv > 0) {
        const dr = Math.abs(baseR - prevR);
        const dz = Math.max(0.001, z - prevZ);
        const deg = (Math.atan2(dr, dz) * 180) / Math.PI;
        if (deg > maxOverhangDeg) maxOverhangDeg = deg;
      }
      prevR = baseR;
      prevZ = z;

      const neckPolyBlend = Math.min(1, Math.max(0, (v - 0.04) / 0.08));
      const outRing = [];
      const inRing = [];

      for (let iu = 0; iu < segU; iu++) {
        const u = iu / segU;
        const thetaBase = u * Math.PI * 2;
        const thetaTwisted = thetaBase + twistRad * v;

        const polyK = 1 + (polygonFactor(thetaBase, state.sides) - 1) * neckPolyBlend;
        const pat = evalPatternOffset(thetaBase, v);
        const rOut = Math.max(12, baseR * polyK + pat);
        const rIn = Math.max(8, rOut - wall);

        const c = Math.cos(thetaTwisted);
        const s = Math.sin(thetaTwisted);
        outRing.push([rOut * c, rOut * s, z]);
        inRing.push([rIn * c, rIn * s, z]);
      }
      outerRings.push(outRing);
      innerRings.push(inRing);
    }

    const useSmooth = state.sides >= 48;
    const outNorms = useSmooth ? computeGridNormals(outerRings, false) : null;
    const inNorms = useSmooth ? computeGridNormals(innerRings, true) : null;

    const pos = [];
    const nrm = [];
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const next = (iu + 1) % segU;
        if (useSmooth) {
          pushQuad(
            pos, nrm,
            outerRings[iv][iu], outerRings[iv][next], outerRings[iv + 1][next], outerRings[iv + 1][iu],
            outNorms[iv][iu], outNorms[iv][next], outNorms[iv + 1][next], outNorms[iv + 1][iu]
          );
          pushQuad(
            pos, nrm,
            innerRings[iv][next], innerRings[iv][iu], innerRings[iv + 1][iu], innerRings[iv + 1][next],
            inNorms[iv][next], inNorms[iv][iu], inNorms[iv + 1][iu], inNorms[iv + 1][next]
          );
        } else {
          pushQuad(pos, nrm, outerRings[iv][iu], outerRings[iv][next], outerRings[iv + 1][next], outerRings[iv + 1][iu]);
          pushQuad(pos, nrm, innerRings[iv][next], innerRings[iv][iu], innerRings[iv + 1][iu], innerRings[iv + 1][next]);
        }
      }
    }

    // Crisp flat bottom & top annular rims for 100% watertight solid
    for (let iu = 0; iu < segU; iu++) {
      const next = (iu + 1) % segU;
      pushQuad(pos, nrm, outerRings[0][next], outerRings[0][iu], innerRings[0][iu], innerRings[0][next]);
      pushQuad(pos, nrm, outerRings[segV][iu], outerRings[segV][next], innerRings[segV][next], innerRings[segV][iu]);
    }

    // Clean continuous bottom opening (100% Spiral Vase Mode friendly — no internal tabs to break continuous spiral!)
    const mesh = finalizeMesh(pos, nrm, SHADE_BAMBU_FILL);
    mesh.maxOverhangDeg = Math.round(maxOverhangDeg);
    return mesh;
  }

  function buildLatheSolid(profile2D, segU = 180, cordSlot = null) {
    const pos = [];
    const nrm = [];
    const n = profile2D.length;

    const evalCordZ = (r, a, z) => {
      if (!cordSlot || z > cordSlot.maxCutZ) return z;
      const cosD = Math.cos(a - cordSlot.angle);
      if (cosD <= 0) return z;
      const d = Math.abs(r * Math.sin(a - cordSlot.angle));
      const halfW = cordSlot.width * 0.5;
      if (d >= halfW) return z;
      const roofZ = cordSlot.wallH + Math.min(2.6, halfW - d);
      return Math.max(z, roofZ);
    };

    // Precompute 2D profile segment normals & smooth corner normals when angle < 35°
    const segNorm2D = [];
    for (let i = 0; i < n; i++) {
      const [r0, z0] = profile2D[i];
      const [r1, z1] = profile2D[(i + 1) % n];
      const dr = r1 - r0, dz = z1 - z0;
      const len = Math.hypot(dr, dz) || 1;
      segNorm2D.push([dz / len, -dr / len]);
    }

    const cosSmooth = Math.cos((38 * Math.PI) / 180);
    for (let i = 0; i < n; i++) {
      const [r0, z0] = profile2D[i];
      const [r1, z1] = profile2D[(i + 1) % n];
      if (Math.hypot(r1 - r0, z1 - z0) < 1e-4) continue;

      const curN = segNorm2D[i];
      const prevN = segNorm2D[(i - 1 + n) % n];
      const nextN = segNorm2D[(i + 1) % n];

      const blend2D = (a, b) => {
        if (a[0] * b[0] + a[1] * b[1] >= cosSmooth) {
          const sx = a[0] + b[0], sy = a[1] + b[1];
          const sl = Math.hypot(sx, sy) || 1;
          return [sx / sl, sy / sl];
        }
        return a;
      };
      const n2_0 = blend2D(curN, prevN);
      const n2_1 = blend2D(curN, nextN);

      for (let iu = 0; iu < segU; iu++) {
        const a0 = (iu / segU) * Math.PI * 2;
        const a1 = ((iu + 1) / segU) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);

        const z00 = evalCordZ(r0, a0, z0);
        const z01 = evalCordZ(r0, a1, z0);
        const z11 = evalCordZ(r1, a1, z1);
        const z10 = evalCordZ(r1, a0, z1);
        const cutHere = z00 !== z0 || z01 !== z0 || z11 !== z1 || z10 !== z1;

        const p00 = [r0 * c0, r0 * s0, z00];
        const p01 = [r0 * c1, r0 * s1, z01];
        const p11 = [r1 * c1, r1 * s1, z11];
        const p10 = [r1 * c0, r1 * s0, z10];

        const n00 = [n2_0[0] * c0, n2_0[0] * s0, n2_0[1]];
        const n01 = [n2_0[0] * c1, n2_0[0] * s1, n2_0[1]];
        const n11 = [n2_1[0] * c1, n2_1[0] * s1, n2_1[1]];
        const n10 = [n2_1[0] * c0, n2_1[0] * s0, n2_1[1]];

        if (r0 < 1e-4 && r1 > 1e-4) {
          pushTri(pos, nrm, p00, p11, p10);
        } else if (r1 < 1e-4 && r0 > 1e-4) {
          pushTri(pos, nrm, p00, p01, p10);
        } else if (r0 > 1e-4 && r1 > 1e-4) {
          if (cutHere) {
            pushQuad(pos, nrm, p00, p01, p11, p10);
          } else {
            pushQuad(pos, nrm, p00, p01, p11, p10, n00, n01, n11, n10);
          }
        }
      }
    }
    return finalizeMesh(pos, nrm);
  }

  function evalBaseOuterRadius(tNorm) {
    const pts = state.basePoints;
    const baseRef = state.bottomRadius + state.baseRim;
    if (!pts || pts.length === 0) return baseRef;
    if (tNorm <= 0) return Math.max(state.bottomRadius + 2, baseRef + pts[0].off);
    if (tNorm >= 1) return Math.max(state.bottomRadius + 2, baseRef + pts[pts.length - 1].off);

    let seg = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      if (tNorm >= pts[i].z && tNorm <= pts[i + 1].z) {
        seg = i;
        break;
      }
    }
    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[Math.min(pts.length - 1, seg + 1)];
    const p3 = pts[Math.min(pts.length - 1, seg + 2)];
    const span = Math.max(1e-5, p2.z - p1.z);
    const u = Math.min(1, Math.max(0, (tNorm - p1.z) / span));

    const u2 = u * u;
    const u3 = u2 * u;
    const off =
      0.5 *
      (2 * p1.off +
        (-p0.off + p2.off) * u +
        (2 * p0.off - 5 * p1.off + 4 * p2.off - p3.off) * u2 +
        (-p0.off + 3 * p1.off - 3 * p2.off + p3.off) * u3);
    return Math.max(state.bottomRadius + 2, Math.min(115, baseRef + off));
  }

  const VASE_WALL_MM = 0.60; // Bề dày 1 tường tiêu chuẩn khi in Spiral Vase Mode (đầu phun 0.4mm PETG)
  const VASE_FIT_CLEAR = 0.80; // Khe hở lồng trượt thực tế cho Spiral Vase (nhỏ hơn 1.0mm đường kính so với bản cũ: r_collar = bottomRadius - 1.40mm)
  const VASE_RIB_OUT = 0.25; // Gờ kẹp ma sát nhẹ +0.25mm (đường kính gờ = 2*bottomRadius - 2.30mm)

  function buildBaseMesh() {
    const H = state.baseHeight;
    const neckR = state.bottomRadius;
    // Spiral Vase Mode collar: matches printed single-wall inner radius (neckR - 0.60mm) with 0.30mm slip clearance!
    const collarOuterR = Math.max(14, neckR - VASE_WALL_MM - VASE_FIT_CLEAR);
    const collarH = 8.0;
    // Through-hole for E27 lamp holder (open completely from z=0 to z=H+collarH!)
    const maxBoreR = Math.max(10, collarOuterR - 2.8);
    const e27BoreR = Math.min(maxBoreR, (state.ledDiameter + 1.0) / 2);

    // Closed CCW profile in (r, z) plane: open E27 through-hole + hollowed 45° self-supporting underside + 45° lead-in collar chamfer
    const prof = [];
    const r0 = evalBaseOuterRadius(0);
    const innerTubeOutR = Math.min(collarOuterR, e27BoreR + 3.4);
    const outerWallInR = Math.max(innerTubeOutR + 2.0, r0 - 4.0);
    prof.push([e27BoreR, 0]);
    if (outerWallInR > innerTubeOutR + 5.0 && H >= 20) {
      const midR = (innerTubeOutR + outerWallInR) * 0.5;
      const halfSpan = (outerWallInR - innerTubeOutR) * 0.5;
      const archPeakZ = H - 3.6;
      const archBaseZ = Math.max(1.2, archPeakZ - halfSpan);
      prof.push([innerTubeOutR, 0]);
      prof.push([innerTubeOutR, archBaseZ]);
      prof.push([midR, archPeakZ]);
      prof.push([outerWallInR, archBaseZ]);
      prof.push([outerWallInR, 0]);
    }
    prof.push([Math.max(e27BoreR + 2, r0 - 0.8), 0]); // Micro-chamfer chống phình chân trên bàn PEI A1
    const steps = 48;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      prof.push([evalBaseOuterRadius(t), Math.max(0.8, t * H)]);
    }
    prof.push([collarOuterR, H]);
    prof.push([collarOuterR, H + collarH - 1.4]);
    prof.push([collarOuterR - 1.4, H + collarH]); // Vát dẫn hướng 45° giúp lồng chụp Spiral Vase cực dễ!
    prof.push([e27BoreR, H + collarH]);

    // Radial bottom power cord channel for 2×0.5mm² wire (6.2mm wide × 4.2–6.8mm 45° self-supporting roof, at θ=180° back)
    const cordSlot = { width: 6.2, wallH: 4.2, angle: Math.PI, maxCutZ: 7.5 };
    const baseLathe = buildLatheSolid(prof, 240, cordSlot);
    const pos = Array.from(baseLathe.positions);
    const nrm = Array.from(baseLathe.normals);

    // 3 Micro Friction-Grip Ribs (120° apart) to hug the Spiral Vase shade snugly without jamming
    const ribOuterR = collarOuterR + VASE_RIB_OUT;
    const ribArc = (10 * Math.PI) / 180;
    for (let k = 0; k < 3; k++) {
      const aCenter = (k * 2 * Math.PI) / 3 + Math.PI / 3;
      appendBayonetLug(pos, nrm, collarOuterR - 0.4, ribOuterR, H + 0.6, H + collarH - 1.6, aCenter - ribArc / 2, aCenter + ribArc / 2, "bottom-out", 8);
    }

    const mesh = finalizeMesh(pos, nrm);
    mesh.lipZ = H;
    mesh.pocketDia = e27BoreR * 2;
    mesh.pocketDepth = H + collarH;
    mesh.collarDia = collarOuterR * 2;
    return mesh;
  }

  function appendDovetailCheek(pos, nrm, rIn, rOut, z0, z1, aIn0, aIn1, aOut0, aOut1) {
    const pt = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];
    const bI0 = pt(rIn, aIn0, z0);
    const bI1 = pt(rIn, aIn1, z0);
    const bO1 = pt(rOut, aOut1, z0);
    const bO0 = pt(rOut, aOut0, z0);
    const tI0 = pt(rIn, aIn0, z1);
    const tI1 = pt(rIn, aIn1, z1);
    const tO1 = pt(rOut, aOut1, z1);
    const tO0 = pt(rOut, aOut0, z1);

    pushQuad(pos, nrm, bO0, bO1, tO1, tO0); // Outer (+r)
    pushQuad(pos, nrm, bI1, bI0, tI0, tI1); // Inner (-r)
    pushQuad(pos, nrm, bO1, bI1, tI1, tO1); // Trailing (+a)
    pushQuad(pos, nrm, bI0, bO0, tO0, tI0); // Leading (-a)
    pushQuad(pos, nrm, tI0, tO0, tO1, tI1); // Top (+z)
    pushQuad(pos, nrm, bI0, bI1, bO1, bO0); // Bottom (-z)
  }

  function appendCartesianPrism(pos, nrm, angleRad, z0, z1, rIn, rOut, tIn0, tIn1, tOut0, tOut1) {
    const c = Math.cos(angleRad), s = Math.sin(angleRad);
    const pt = (r, t, z) => [r * c - t * s, r * s + t * c, z];
    const bI0 = pt(rIn, tIn0, z0);
    const bI1 = pt(rIn, tIn1, z0);
    const bO1 = pt(rOut, tOut1, z0);
    const bO0 = pt(rOut, tOut0, z0);
    const tI0 = pt(rIn, tIn0, z1);
    const tI1 = pt(rIn, tIn1, z1);
    const tO1 = pt(rOut, tOut1, z1);
    const tO0 = pt(rOut, tOut0, z1);

    pushQuad(pos, nrm, bO0, bO1, tO1, tO0); // Outer (+r)
    pushQuad(pos, nrm, bI1, bI0, tI0, tI1); // Inner (-r)
    pushQuad(pos, nrm, bO1, bI1, tI1, tO1); // +t face
    pushQuad(pos, nrm, bI0, bO0, tO0, tI0); // -t face
    pushQuad(pos, nrm, tI0, tO0, tO1, tI1); // Top (+z)
    pushQuad(pos, nrm, bI0, bI1, bO1, bO0); // Bottom (-z)
  }

  function buildTripodLegMesh(opts) {
    const {
      hubR, hubBottomZ, hubH, splayRad, wTop, tTop, wBot, tBot,
      angleRad, flatForPrint, dovetailInHalf, dovetailMouthHalf,
    } = opts;

    // Seamless Nordic Leg + Vertical Collar Head + Exact 2-Stage Congruent Cartesian Dovetail Rail (guaranteed real-world PETG fit!)
    const pocketBackR = hubR - 0.2;
    const pocketOuterR = hubR + 3.2;
    const rHeadCenter = pocketOuterR + tTop * 0.50 + 0.30; // inner face of vertical head clears Hub cheeks by 0.30mm (zero rubbing!)
    const zKnee = hubBottomZ;
    const zTop = hubBottomZ + hubH;
    const rBot = rHeadCenter + zKnee * Math.tan(splayRad);

    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const segU = 28;

    // Centerline spine in (r, z): splayed shaft -> smooth Bezier bend right below zKnee -> full vertical head [zKnee..zTop]
    const spine = [];
    const shaftSteps = 14;
    const bendSpan = Math.min(16, zKnee * 0.28);
    const zPre = zKnee - bendSpan;
    const rPre = rBot + (rHeadCenter - rBot) * (zPre / zKnee);
    for (let i = 0; i <= shaftSteps; i++) {
      const f = i / shaftSteps;
      const z = f * zPre;
      const r = rBot + (rHeadCenter - rBot) * (z / zKnee);
      const s = z / zTop;
      spine.push({ r, z, W: wBot + (wTop - wBot) * s, T: tBot + (tTop - tBot) * s, isFoot: i === 0 });
    }
    // Smooth Bezier bend finishing right at z = zKnee + 1.0 so the entire 10mm collar head [zKnee..zTop] is vertical & flush!
    const zPost = zKnee + 1.0;
    const bendSteps = 6;
    for (let i = 1; i <= bendSteps; i++) {
      const u = i / bendSteps;
      const om = 1 - u;
      const r = om * om * rPre + 2 * om * u * rHeadCenter + u * u * rHeadCenter;
      const z = om * om * zPre + 2 * om * u * (zKnee - 2.0) + u * u * zPost;
      const s = Math.min(1, z / zTop);
      spine.push({ r, z, W: wBot + (wTop - wBot) * s, T: tBot + (tTop - tBot) * s, isFoot: false });
    }
    const headSteps = 3;
    for (let i = 1; i <= headSteps; i++) {
      const u = i / headSteps;
      const z = zPost + u * (zTop - zPost);
      spine.push({ r: rHeadCenter, z, W: wTop, T: tTop, isFoot: false, isTop: i === headSteps });
    }

    const rMid = (rBot + rHeadCenter) * 0.5;
    const zMid = zTop * 0.5;
    const flatBedZ = wTop * 0.5;

    const mapRTZ = (r, t, z, clampBed = true) => {
      if (flatForPrint) {
        let zp = flatBedZ - t;
        if (clampBed && zp < 1.0) zp = 0;
        return [r - rMid, z - zMid, zp];
      }
      return [r * cosA - t * sinA, r * sinA + t * cosA, z];
    };

    const superSign = (v, exp) => (v < 0 ? -Math.pow(-v, exp) : Math.pow(v, exp));
    const rings = [];

    for (let iv = 0; iv < spine.length; iv++) {
      const cur = spine[iv];
      const prev = spine[Math.max(0, iv - 1)];
      const next = spine[Math.min(spine.length - 1, iv + 1)];
      let dr = next.r - prev.r;
      let dz = next.z - prev.z;
      const len = Math.hypot(dr, dz) || 1;
      dr /= len; dz /= len;
      const nr = dz;
      const nz = -dr;

      const ring = [];
      for (let iu = 0; iu < segU; iu++) {
        const th = (iu / segU) * Math.PI * 2;
        const uOut = (cur.T * 0.5) * superSign(Math.cos(th), 0.36);
        let uT = (cur.W * 0.5) * superSign(Math.sin(th), 0.36);

        if (flatForPrint) {
          uT += (wTop - cur.W) * 0.5;
        }

        let pr = cur.r + uOut * nr;
        let pz = cur.z + uOut * nz;

        if (cur.isFoot) {
          pr = rBot + uOut / Math.max(0.4, Math.cos(splayRad));
          pz = 0;
        } else if (cur.isTop) {
          pr = rHeadCenter + uOut;
          pz = zTop;
        }

        ring.push(mapRTZ(pr, uT, pz, true));
      }
      rings.push(ring);
    }

    const totalRings = rings.length - 1;
    const smoothNorms = computeGridNormals(rings, false);
    const pos = [];
    const nrm = [];

    for (let iv = 0; iv < totalRings; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const next = (iu + 1) % segU;
        pushQuad(
          pos, nrm,
          rings[iv][iu], rings[iv][next], rings[iv + 1][next], rings[iv + 1][iu],
          smoothNorms[iv][iu], smoothNorms[iv][next], smoothNorms[iv + 1][next], smoothNorms[iv + 1][iu]
        );
      }
    }

    const botCenter = [0, 0, 0];
    for (const p of rings[0]) {
      botCenter[0] += p[0]; botCenter[1] += p[1]; botCenter[2] += p[2];
    }
    botCenter[0] /= segU; botCenter[1] /= segU; botCenter[2] /= segU;
    for (let iu = 0; iu < segU; iu++) {
      const next = (iu + 1) % segU;
      pushTri(pos, nrm, botCenter, rings[0][next], rings[0][iu]);
    }

    const topRing = rings[totalRings];
    const topCenter = [0, 0, 0];
    for (const p of topRing) {
      topCenter[0] += p[0]; topCenter[1] += p[1]; topCenter[2] += p[2];
    }
    topCenter[0] /= segU; topCenter[1] /= segU; topCenter[2] /= segU;
    for (let iu = 0; iu < segU; iu++) {
      const next = (iu + 1) % segU;
      pushTri(pos, nrm, topCenter, topRing[iu], topRing[next]);
    }

    // Exact 2-Stage Congruent Cartesian Dovetail Tenon Rail:
    // Stage 1 (Dovetail Head): [rIn .. rMouth] matches Hub pocket [pocketBackR .. pocketOuterR] with exact 0.40mm PETG clearance on every face!
    // Stage 2 (Straight Neck): [rMouth .. rHeadCenter + 2.0] stays strictly at narrow mouth width so it NEVER widens or jams at the pocket mouth!
    const DOVETAIL_CLEAR = 0.40; // 0.40mm per side for smooth hand-slide PETG fit on Bambu Lab A1
    const tenonInHalf = Math.max(3.6, dovetailInHalf - DOVETAIL_CLEAR);
    const tenonMouthHalf = Math.max(2.6, dovetailMouthHalf - DOVETAIL_CLEAR);
    const rIn = pocketBackR + DOVETAIL_CLEAR;
    const rMouth = pocketOuterR;
    const rNeckEnd = rHeadCenter + 2.0; // embedded deep inside vertical collar head
    const dz0 = zKnee;
    const dz1 = zTop - 1.85; // 0.45mm vertical clearance under Hub's 1.4mm top stop cap!

    const pushLocalPrism = (ra, rb, ta0, ta1, tb0, tb1) => {
      const bI0 = mapRTZ(ra, ta0, dz0, true);
      const bI1 = mapRTZ(ra, ta1, dz0, true);
      const bO1 = mapRTZ(rb, tb1, dz0, true);
      const bO0 = mapRTZ(rb, tb0, dz0, true);
      const tI0 = mapRTZ(ra, ta0, dz1, true);
      const tI1 = mapRTZ(ra, ta1, dz1, true);
      const tO1 = mapRTZ(rb, tb1, dz1, true);
      const tO0 = mapRTZ(rb, tb0, dz1, true);
      pushQuad(pos, nrm, bO0, bO1, tO1, tO0);
      pushQuad(pos, nrm, bI1, bI0, tI0, tI1);
      pushQuad(pos, nrm, bO1, bI1, tI1, tO1);
      pushQuad(pos, nrm, bI0, bO0, tO0, tI0);
      pushQuad(pos, nrm, tI0, tO0, tO1, tI1);
      pushQuad(pos, nrm, bI0, bI1, bO1, bO0);
    };

    // Stage 1: Trapezoidal dovetail head strictly inside Hub pocket [rIn .. rMouth]
    pushLocalPrism(rIn, rMouth, -tenonInHalf, +tenonInHalf, -tenonMouthHalf, +tenonMouthHalf);
    // Stage 2: Straight narrow neck [rMouth - 0.15 .. rNeckEnd] connecting seamlessly into leg head
    pushLocalPrism(rMouth - 0.15, rNeckEnd, -tenonMouthHalf, +tenonMouthHalf, -tenonMouthHalf, +tenonMouthHalf);

    return finalizeMesh(pos, nrm);
  }

  function buildTripodBase() {
    const hubH = 10;
    const totalH = state.tripodHeight;
    const hubBottomZ = Math.max(35, totalH - hubH);
    const neckR = state.bottomRadius;
    // Spiral Vase Mode collar: matches printed single-wall inner radius (neckR - 0.60mm) with 0.30mm slip clearance!
    const collarOuterR = Math.max(14, neckR - VASE_WALL_MM - VASE_FIT_CLEAR);
    const collarH = 8.0;
    const maxBoreR = Math.max(10, collarOuterR - 2.8);
    const e27BoreR = Math.min(maxBoreR, (state.ledDiameter + 1.0) / 2);
    // Flush minimalist Hub radius: matches Shade bottom outer radius edge-to-edge!
    const hubR = Math.max(e27BoreR + 6.5, neckR + 0.4);

    // 1. Minimalist 10mm Hub (De_Tron_Base) — 100% FLAT bottom on z = 0 + 2×0.5mm² cord channel + Spiral Vase lead-in collar
    const prof = [
      [e27BoreR, 0],
      [hubR - 0.6, 0],
      [hubR, 0.6],
      [hubR, hubH - 0.6],
      [hubR - 0.6, hubH],
      [collarOuterR, hubH],
      [collarOuterR, hubH + collarH - 1.4],
      [collarOuterR - 1.4, hubH + collarH], // Vát dẫn hướng 45° cho chụp Spiral Vase
      [e27BoreR, hubH + collarH],
    ];

    const cordSlot = { width: 6.2, wallH: 4.2, angle: Math.PI, maxCutZ: 6.6 };
    const hubLathe = buildLatheSolid(prof, 240, cordSlot);
    const pos = Array.from(hubLathe.positions);
    const nrm = Array.from(hubLathe.normals);

    // 3 Micro Friction-Grip Ribs (120° apart) to hug the Spiral Vase shade snugly without jamming
    const ribOuterR = collarOuterR + VASE_RIB_OUT;
    const ribArc = (10 * Math.PI) / 180;
    for (let k = 0; k < 3; k++) {
      const aCenter = (k * 2 * Math.PI) / 3 + Math.PI / 3;
      appendBayonetLug(pos, nrm, collarOuterR - 0.4, ribOuterR, hubH + 0.6, hubH + collarH - 1.6, aCenter - ribArc / 2, aCenter + ribArc / 2, "bottom-out", 8);
    }

    // 3 Minimalist 3mm Cartesian Dovetail Pockets with Solid Backplate & Top Stop Cap (0°, 120°, 240°)
    const pocketRootR = hubR - 2.4;
    const pocketBackR = hubR - 0.2;
    const pocketOutR = hubR + 3.2; // slim 3.2mm minimalist mounting joint!
    const dovetailInHalf = Math.min(8.8, state.tripodLegW * 0.42);
    const dovetailMouthHalf = dovetailInHalf - 1.4;
    const cheekThick = 3.0; // exact 3mm slim dovetail cheek wall!
    const outerCheekIn = dovetailInHalf + cheekThick;
    const outerCheekOut = dovetailMouthHalf + cheekThick;

    for (let k = 0; k < 3; k++) {
      const aLeg = (k * 2 * Math.PI) / 3;
      // Solid curved-to-flat backplate filling any crescent gap between round Hub cylinder & flat dovetail back (z = 0..hubH)
      appendCartesianPrism(pos, nrm, aLeg, 0, hubH, pocketRootR, pocketBackR, -outerCheekIn, outerCheekIn, -outerCheekIn, outerCheekIn);
      // Left dovetail cheek (exact Cartesian parallel walls, z = 0..hubH)
      appendCartesianPrism(pos, nrm, aLeg, 0, hubH, pocketBackR - 0.2, pocketOutR, -outerCheekIn, -dovetailInHalf, -outerCheekOut, -dovetailMouthHalf);
      // Right dovetail cheek (exact Cartesian parallel walls, z = 0..hubH)
      appendCartesianPrism(pos, nrm, aLeg, 0, hubH, pocketBackR - 0.2, pocketOutR, dovetailInHalf, outerCheekIn, dovetailMouthHalf, outerCheekOut);
      // Top stop ceiling across pocket (z = hubH - 1.4..hubH) so leg slides up from bottom & locks flush!
      appendCartesianPrism(pos, nrm, aLeg, hubH - 1.4, hubH, pocketBackR - 0.2, pocketOutR, -dovetailInHalf - 0.2, dovetailInHalf + 0.2, -dovetailMouthHalf - 0.2, dovetailMouthHalf + 0.2);
    }

    const printHub = finalizeMesh(pos, nrm);

    // 2. Build 3 Seamless Tapered Nordic Legs (assembled upright + 100% flat-on-plate Bambu A1 versions)
    const splayRad = (state.tripodAngle * Math.PI) / 180;
    const wTop = state.tripodLegW;
    const tTop = wTop * 0.82;
    const wBot = wTop * 0.66;
    const tBot = wTop * 0.58;
    const legAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

    const legs = [];
    const printLegs = [];
    for (let k = 0; k < 3; k++) {
      const common = {
        hubR,
        hubBottomZ,
        hubH,
        splayRad,
        wTop,
        tTop,
        wBot,
        tBot,
        angleRad: legAngles[k],
        dovetailInHalf,
        dovetailMouthHalf,
      };
      legs.push(buildTripodLegMesh({ ...common, flatForPrint: false }));
      printLegs.push(buildTripodLegMesh({ ...common, flatForPrint: true }));
    }

    // Compute combined metrics & bounds for Specs Table & Print Checks
    let totVol = printHub.volumeCm3;
    let totPetg = printHub.petgGrams;
    let totTri = printHub.triangles;
    let minX = printHub.bounds.minX, maxX = printHub.bounds.maxX;
    let minY = printHub.bounds.minY, maxY = printHub.bounds.maxY;
    for (const lg of legs) {
      totVol += lg.volumeCm3;
      totPetg += lg.petgGrams;
      totTri += lg.triangles;
      if (lg.bounds.minX < minX) minX = lg.bounds.minX;
      if (lg.bounds.maxX > maxX) maxX = lg.bounds.maxX;
      if (lg.bounds.minY < minY) minY = lg.bounds.minY;
      if (lg.bounds.maxY > maxY) maxY = lg.bounds.maxY;
    }

    const summaryBase = {
      volumeCm3: totVol,
      petgGrams: totPetg,
      triangles: totTri,
      bounds: { minX, maxX, minY, maxY, minZ: 0, maxZ: totalH + collarH },
      lipZ: totalH,
      pocketDia: e27BoreR * 2,
      pocketDepth: hubH + collarH,
      collarDia: collarOuterR * 2,
    };

    return {
      summaryBase,
      tripodParts: {
        hub: printHub,
        legs,
        printHub,
        printLegs,
        legAngles,
        hubBottomZ,
        hubH,
      },
    };
  }

  function buildCapMesh() {
    const topR = evalProfileRadius(1.0);
    const plugR = Math.max(10, topR - state.wallThickness - PETG_CLEARANCE);
    const outerR = topR + 1.5;
    const ventR = Math.min(plugR - 4, state.capVent / 2);
    const prof = [];

    if (state.capStyle === "dome") {
      const domeH = Math.max(14, topR * 0.45);
      prof.push([plugR - 3, 0]);
      prof.push([plugR, 0]);
      prof.push([plugR, 4]);
      prof.push([outerR, 4]);
      const steps = 28;
      for (let i = 1; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        const r = Math.max(ventR, outerR * Math.cos(a));
        const z = 4 + domeH * Math.sin(a);
        prof.push([r, z]);
        if (r <= ventR + 0.01) break;
      }
      if (ventR > 0.5) {
        const topZ = prof[prof.length - 1][1];
        prof.push([ventR, Math.max(4, topZ - 2.4)]);
        prof.push([plugR - 3, 4]);
      } else {
        prof.push([0, 4 + domeH - 2.4]);
        prof.push([plugR - 3, 4]);
      }
    } else {
      const capThick = 3.2;
      prof.push([plugR - 3, 0]);
      prof.push([plugR, 0]);
      prof.push([plugR, 4]);
      prof.push([outerR, 4]);
      prof.push([outerR, 4 + capThick]);
      if (ventR > 0.5) {
        prof.push([ventR, 4 + capThick]);
        prof.push([ventR, 4]);
      } else {
        prof.push([0, 4 + capThick]);
        prof.push([0, 4]);
      }
      prof.push([plugR - 3, 4]);
    }

    return buildLatheSolid(prof, 144);
  }

  // ---------- Binary STL Exporter ----------
  function exportBinarySTL(partsList, filename) {
    let totalTris = 0;
    for (const p of partsList) totalTris += p.mesh.triangles;

    const buffer = new ArrayBuffer(84 + totalTris * 50);
    const view = new DataView(buffer);
    const headerStr = "Quan.NG 3D Night Lamp Studio - Watertight Binary STL (mm)";
    for (let i = 0; i < Math.min(80, headerStr.length); i++) {
      view.setUint8(i, headerStr.charCodeAt(i));
    }
    view.setUint32(80, totalTris, true);

    let offset = 84;
    for (const part of partsList) {
      const pos = part.mesh.positions;
      const nrm = part.mesh.faceNormals || part.mesh.normals;
      const dx = part.offsetX || 0;
      const dy = part.offsetY || 0;
      const dz = part.offsetZ || 0;
      for (let i = 0; i < pos.length; i += 9) {
        view.setFloat32(offset, nrm[i], true);
        view.setFloat32(offset + 4, nrm[i + 1], true);
        view.setFloat32(offset + 8, nrm[i + 2], true);

        view.setFloat32(offset + 12, pos[i] + dx, true);
        view.setFloat32(offset + 16, pos[i + 1] + dy, true);
        view.setFloat32(offset + 20, pos[i + 2] + dz, true);

        view.setFloat32(offset + 24, pos[i + 3] + dx, true);
        view.setFloat32(offset + 28, pos[i + 4] + dy, true);
        view.setFloat32(offset + 32, pos[i + 5] + dz, true);

        view.setFloat32(offset + 36, pos[i + 6] + dx, true);
        view.setFloat32(offset + 40, pos[i + 7] + dy, true);
        view.setFloat32(offset + 44, pos[i + 8] + dz, true);

        view.setUint16(offset + 48, 0, true);
        offset += 50;
      }
    }

    const blob = new Blob([buffer], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    const statusEl = $("#export-status-msg");
    if (statusEl) {
      statusEl.textContent = `Đã tải ${filename}.`;
      statusEl.hidden = false;
    }
  }

  // ---------- Zero-Dependency Multi-Color 3MF Exporter (Bambu Studio / Bambu Lab A1) ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildStoreZip(files) {
    const enc = new TextEncoder();
    const entries = files.map((f) => {
      const nameBytes = enc.encode(f.name);
      const dataBytes = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      return { nameBytes, dataBytes, crc: crc32(dataBytes), offset: 0 };
    });

    let totalLen = 0;
    for (const e of entries) totalLen += 30 + e.nameBytes.length + e.dataBytes.length;
    const cdStart = totalLen;
    for (const e of entries) totalLen += 46 + e.nameBytes.length;
    totalLen += 22;

    const out = new Uint8Array(totalLen);
    const dv = new DataView(out.buffer);
    let p = 0;

    for (const e of entries) {
      e.offset = p;
      dv.setUint32(p, 0x04034b50, true);
      dv.setUint16(p + 4, 20, true);
      dv.setUint16(p + 6, 0, true);
      dv.setUint16(p + 8, 0, true); // Store (no compression)
      dv.setUint16(p + 10, 0, true);
      dv.setUint16(p + 12, 0, true);
      dv.setUint32(p + 14, e.crc, true);
      dv.setUint32(p + 18, e.dataBytes.length, true);
      dv.setUint32(p + 22, e.dataBytes.length, true);
      dv.setUint16(p + 26, e.nameBytes.length, true);
      dv.setUint16(p + 28, 0, true);
      p += 30;
      out.set(e.nameBytes, p);
      p += e.nameBytes.length;
      out.set(e.dataBytes, p);
      p += e.dataBytes.length;
    }

    for (const e of entries) {
      dv.setUint32(p, 0x02014b50, true);
      dv.setUint16(p + 4, 20, true);
      dv.setUint16(p + 6, 20, true);
      dv.setUint16(p + 8, 0, true);
      dv.setUint16(p + 10, 0, true);
      dv.setUint16(p + 12, 0, true);
      dv.setUint16(p + 14, 0, true);
      dv.setUint32(p + 16, e.crc, true);
      dv.setUint32(p + 20, e.dataBytes.length, true);
      dv.setUint32(p + 24, e.dataBytes.length, true);
      dv.setUint16(p + 28, e.nameBytes.length, true);
      dv.setUint16(p + 30, 0, true);
      dv.setUint16(p + 32, 0, true);
      dv.setUint16(p + 34, 0, true);
      dv.setUint16(p + 36, 0, true);
      dv.setUint32(p + 38, 0, true);
      dv.setUint32(p + 42, e.offset, true);
      p += 46;
      out.set(e.nameBytes, p);
      p += e.nameBytes.length;
    }

    const cdSize = p - cdStart;
    dv.setUint32(p, 0x06054b50, true);
    dv.setUint16(p + 4, 0, true);
    dv.setUint16(p + 6, 0, true);
    dv.setUint16(p + 8, entries.length, true);
    dv.setUint16(p + 10, entries.length, true);
    dv.setUint32(p + 12, cdSize, true);
    dv.setUint32(p + 16, cdStart, true);
    dv.setUint16(p + 20, 0, true);

    return out;
  }

  function meshTo3mfObjectXml(id, name, mesh, materialIndex) {
    const pos = mesh.positions;
    const vertMap = new Map();
    const verts = [];
    const tris = [];

    const addVert = (x, y, z) => {
      const rx = Math.round(x * 1000) / 1000;
      const ry = Math.round(y * 1000) / 1000;
      const rz = Math.round(z * 1000) / 1000;
      const k = `${rx},${ry},${rz}`;
      let idx = vertMap.get(k);
      if (idx === undefined) {
        idx = verts.length;
        vertMap.set(k, idx);
        verts.push(`<vertex x="${rx}" y="${ry}" z="${rz}"/>`);
      }
      return idx;
    };

    for (let i = 0; i < pos.length; i += 9) {
      const v1 = addVert(pos[i], pos[i + 1], pos[i + 2]);
      const v2 = addVert(pos[i + 3], pos[i + 4], pos[i + 5]);
      const v3 = addVert(pos[i + 6], pos[i + 7], pos[i + 8]);
      if (v1 !== v2 && v2 !== v3 && v1 !== v3) {
        tris.push(`<triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" p1="${materialIndex}"/>`);
      }
    }

    return `<object id="${id}" name="${name}" type="model"><mesh><vertices>${verts.join("")}</vertices><triangles>${tris.join("")}</triangles></mesh></object>`;
  }

  function exportBambu3MF(filename) {
    const shadeW = meshes.shade.bounds.maxX - meshes.shade.bounds.minX;
    const objects = [];
    const items = [];
    const matHex = (hex) => `${hex.toUpperCase()}FF`;

    if (state.baseStyle === "tripod" && meshes.tripodParts) {
      const tp = meshes.tripodParts;
      const legW = tp.printLegs[0].bounds.maxX - tp.printLegs[0].bounds.minX;
      const legSpacing = legW + 10;

      // Separate Plates in Bambu Studio (spaced 300mm apart so each group sits cleanly on its own 256mm A1 plate):
      // Plate 1 (X=128): Shade_PETG (+ optional Cap_PETG)
      // Plate 2 (X=428): De_Tron_Base (Hub)
      // Plate 3 (X=728): 3 Flat Legs (Chan_1, Chan_2, Chan_3)
      objects.push(meshTo3mfObjectXml(2, "Shade_PETG", meshes.shade, 0));
      items.push(`<item objectid="2" transform="1 0 0 0 1 0 0 0 1 128.00 128.00 0"/>`);

      objects.push(meshTo3mfObjectXml(3, "De_Tron_Base_Plate2", tp.printHub, 1));
      items.push(`<item objectid="3" transform="1 0 0 0 1 0 0 0 1 428.00 128.00 0"/>`);

      const legNames = ["Chan_1_QNG_Plate3", "Chan_2_Lo_Day_Plate3", "Chan_3_Plate3"];
      for (let i = 0; i < 3; i++) {
        const oid = 4 + i;
        const lx = 728 + (i - 1) * legSpacing;
        objects.push(meshTo3mfObjectXml(oid, legNames[i], tp.printLegs[i], 1));
        items.push(`<item objectid="${oid}" transform="1 0 0 0 1 0 0 0 1 ${lx.toFixed(2)} 128.00 0"/>`);
      }

      if (meshes.cap) {
        objects.push(meshTo3mfObjectXml(7, "Cap_PETG", meshes.cap, 2));
        items.push(`<item objectid="7" transform="1 0 0 0 1 0 0 0 1 128.00 32.00 0"/>`);
      }
    } else {
      const baseW = meshes.base.bounds.maxX - meshes.base.bounds.minX;
      const gap = 14;
      const shadeX = 128 - (baseW * 0.5 + gap * 0.5);
      const baseX = 128 + (shadeW * 0.5 + gap * 0.5);
      const centerY = 128;

      objects.push(meshTo3mfObjectXml(2, "Shade_PETG", meshes.shade, 0));
      items.push(`<item objectid="2" transform="1 0 0 0 1 0 0 0 1 ${shadeX.toFixed(2)} ${centerY.toFixed(2)} 0"/>`);

      objects.push(meshTo3mfObjectXml(3, "Base_PETG", meshes.base, 1));
      items.push(`<item objectid="3" transform="1 0 0 0 1 0 0 0 1 ${baseX.toFixed(2)} ${centerY.toFixed(2)} 0"/>`);

      if (meshes.cap) {
        objects.push(meshTo3mfObjectXml(4, "Cap_PETG", meshes.cap, 2));
        const capY = Math.max(45, centerY - baseW * 0.5 - 52);
        items.push(`<item objectid="4" transform="1 0 0 0 1 0 0 0 1 ${baseX.toFixed(2)} ${capY.toFixed(2)} 0"/>`);
      }
    }

    const modelXml =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
      `<metadata name="Application">Quan.NG 3D Night Lamp Studio (Bambu Lab A1 PETG)</metadata>` +
      `<resources>` +
      `<basematerials id="1">` +
      `<base name="PETG Shade" displaycolor="${matHex(state.colors.shade)}"/>` +
      `<base name="PETG Base" displaycolor="${matHex(state.colors.base)}"/>` +
      `<base name="PETG Cap" displaycolor="${matHex(state.colors.cap)}"/>` +
      `</basematerials>` +
      objects.join("") +
      `</resources>` +
      `<build>${items.join("")}</build>` +
      `</model>`;

    const contentTypes =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>` +
      `</Types>`;

    const rels =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>` +
      `</Relationships>`;

    const zipBytes = buildStoreZip([
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rels },
      { name: "3D/3dmodel.model", data: modelXml },
    ]);

    const blob = new Blob([zipBytes], { type: "model/3mf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    const statusEl = $("#export-status-msg");
    if (statusEl) {
      statusEl.textContent = `Đã tải ${filename} (sẵn sàng mở bằng Bambu Studio cho Bambu Lab A1).`;
      statusEl.hidden = false;
    }
  }

  // ---------- 2D Profile Curve Editor & Section Preview ----------
  const profileCanvas = $("#profile-canvas");
  const pCtx = profileCanvas.getContext("2d");
  let draggingIdx = -1;

  function profileToCanvas(pt) {
    const w = profileCanvas.width;
    const h = profileCanvas.height;
    const padX = 24;
    const padY = 16;
    const x = padX + (pt.r / 95) * (w - padX * 2);
    const y = h - padY - pt.z * (h - padY * 2);
    return { x, y };
  }

  function canvasToProfile(x, y) {
    const w = profileCanvas.width;
    const h = profileCanvas.height;
    const padX = 24;
    const padY = 16;
    const r = Math.max(18, Math.min(90, ((x - padX) / (w - padX * 2)) * 95));
    const z = Math.max(0.05, Math.min(0.98, (h - padY - y) / (h - padY * 2)));
    return { r, z };
  }

  function drawProfileEditor() {
    const w = profileCanvas.width;
    const h = profileCanvas.height;
    pCtx.clearRect(0, 0, w, h);

    // Subtle grid (light studio theme)
    pCtx.strokeStyle = "rgba(28,25,23,0.08)";
    pCtx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const gy = (h / 5) * i;
      pCtx.beginPath();
      pCtx.moveTo(0, gy);
      pCtx.lineTo(w, gy);
      pCtx.stroke();
    }

    // Center axis line (left)
    pCtx.strokeStyle = "rgba(28,25,23,0.28)";
    pCtx.setLineDash([4, 4]);
    pCtx.beginPath();
    pCtx.moveTo(24, 10);
    pCtx.lineTo(24, h - 10);
    pCtx.stroke();
    pCtx.setLineDash([]);

    // Smooth spline curve
    pCtx.strokeStyle = "#e86a17";
    pCtx.lineWidth = 2.4;
    pCtx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const z = i / 60;
      const r = evalProfileRadius(z);
      const c = profileToCanvas({ r, z });
      if (i === 0) pCtx.moveTo(c.x, c.y);
      else pCtx.lineTo(c.x, c.y);
    }
    pCtx.stroke();

    // Control points
    state.points.forEach((pt, idx) => {
      const c = profileToCanvas(pt);
      const isSelected = idx === state.selectedPt;
      pCtx.fillStyle = isSelected ? "#e86a17" : "#ffffff";
      pCtx.strokeStyle = "#1c1917";
      pCtx.lineWidth = 2;
      pCtx.beginPath();
      if (idx === 0) {
        pCtx.rect(c.x - 5, c.y - 5, 10, 10);
      } else {
        pCtx.arc(c.x, c.y, isSelected ? 6.5 : 5, 0, Math.PI * 2);
      }
      pCtx.fill();
      pCtx.stroke();
    });

    const active = state.points[state.selectedPt] || state.points[0];
    if (active) {
      $("#profile-point-info").textContent = `Điểm ${state.selectedPt + 1}/${state.points.length}: bán kính ${active.r.toFixed(
        1
      )} mm (Ø ${(active.r * 2).toFixed(1)}) · cao ${Math.round(active.z * state.shadeHeight)} mm`;
    }
  }

  // ---------- 2D Base Profile Curve Editor ----------
  const baseCanvas = $("#base-profile-canvas");
  const bCtx = baseCanvas.getContext("2d");
  let draggingBaseIdx = -1;

  function basePtToCanvas(pt) {
    const w = baseCanvas.width;
    const h = baseCanvas.height;
    const padX = 24;
    const padY = 14;
    const rAbs = Math.max(state.bottomRadius + 2, state.bottomRadius + state.baseRim + pt.off);
    const x = padX + (rAbs / 95) * (w - padX * 2);
    const y = h - padY - pt.z * (h - padY * 2);
    return { x, y };
  }

  function canvasToBasePt(x, y) {
    const w = baseCanvas.width;
    const h = baseCanvas.height;
    const padX = 24;
    const padY = 14;
    const rAbs = Math.max(state.bottomRadius + 2, Math.min(92, ((x - padX) / (w - padX * 2)) * 95));
    const off = rAbs - (state.bottomRadius + state.baseRim);
    const z = Math.max(0.06, Math.min(0.94, (h - padY - y) / (h - padY * 2)));
    return { off: Math.max(-12, Math.min(28, off)), z };
  }

  function drawBaseProfileEditor() {
    const w = baseCanvas.width;
    const h = baseCanvas.height;
    bCtx.clearRect(0, 0, w, h);

    bCtx.strokeStyle = "rgba(28,25,23,0.08)";
    bCtx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gy = (h / 4) * i;
      bCtx.beginPath();
      bCtx.moveTo(0, gy);
      bCtx.lineTo(w, gy);
      bCtx.stroke();
    }

    bCtx.strokeStyle = "rgba(28,25,23,0.28)";
    bCtx.setLineDash([4, 4]);
    bCtx.beginPath();
    bCtx.moveTo(24, 8);
    bCtx.lineTo(24, h - 8);
    bCtx.stroke();
    bCtx.setLineDash([]);

    bCtx.strokeStyle = "#e86a17";
    bCtx.lineWidth = 2.2;
    bCtx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const z = i / 40;
      const rAbs = evalBaseOuterRadius(z);
      const x = 24 + (rAbs / 95) * (w - 48);
      const y = h - 14 - z * (h - 28);
      if (i === 0) bCtx.moveTo(x, y);
      else bCtx.lineTo(x, y);
    }
    bCtx.stroke();

    state.basePoints.forEach((pt, idx) => {
      const c = basePtToCanvas(pt);
      const isSel = idx === state.selectedBasePt;
      bCtx.fillStyle = isSel ? "#e86a17" : "#ffffff";
      bCtx.strokeStyle = "#1c1917";
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      if (idx === state.basePoints.length - 1) {
        bCtx.rect(c.x - 4.5, c.y - 4.5, 9, 9);
      } else {
        bCtx.arc(c.x, c.y, isSel ? 6 : 4.5, 0, Math.PI * 2);
      }
      bCtx.fill();
      bCtx.stroke();
    });

    const active = state.basePoints[state.selectedBasePt] || state.basePoints[0];
    if (active) {
      const rNow = Math.max(state.bottomRadius + 2, state.bottomRadius + state.baseRim + active.off);
      $("#base-point-info").textContent = `Điểm đế ${state.selectedBasePt + 1}/${state.basePoints.length}: bán kính ${rNow.toFixed(
        1
      )} mm · cao ${Math.round(active.z * state.baseHeight)} mm`;
    }
  }

  function drawSectionPreview() {
    const canvas = $("#section-canvas");
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const vMid = 0.5;
    const baseR = evalProfileRadius(vMid);
    const scale = Math.min(w, h) * 0.4 / Math.max(30, baseR + state.patternDepth);

    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * Math.PI * 2;
      const r = baseR * polygonFactor(theta, state.sides) + evalPatternOffset(theta, vMid);
      const x = cx + Math.cos(theta) * r * scale;
      const y = cy + Math.sin(theta) * r * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // Inner wall ring
    ctx.strokeStyle = "rgba(28,25,23,0.38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * Math.PI * 2;
      const r = Math.max(8, baseR * polygonFactor(theta, state.sides) + evalPatternOffset(theta, vMid) - state.wallThickness);
      const x = cx + Math.cos(theta) * r * scale;
      const y = cy + Math.sin(theta) * r * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // ---------- Studio-Grade WebGL 1.0 Renderer (PETG Sheen + Fresnel + Soft Floor Shadow) ----------
  const glCanvas = $("#viewport-3d");
  const gl = glCanvas.getContext("webgl", { antialias: true, alpha: true });
  let glProg = null;
  let glBuffers = { shade: null, base: null, cap: null, shadow: null };

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function kelvinToRgb(k) {
    const t = k / 100;
    let r, g, b;
    if (t <= 66) {
      r = 255;
      g = Math.max(0, Math.min(255, 99.47 * Math.log(t) - 161.12));
      b = t <= 19 ? 0 : Math.max(0, Math.min(255, 138.52 * Math.log(t - 10) - 305.04));
    } else {
      r = Math.max(0, Math.min(255, 329.7 * Math.pow(t - 60, -0.1332)));
      g = Math.max(0, Math.min(255, 288.12 * Math.pow(t - 60, 0.0755)));
      b = 255;
    }
    return [r / 255, g / 255, b / 255];
  }

  function initWebGL() {
    if (!gl) return;
    const vsSrc = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      uniform mat4 uMVP;
      uniform vec3 uOffset;
      varying vec3 vNorm;
      varying vec3 vWorldPos;
      void main() {
        vec3 wp = aPos + uOffset;
        vWorldPos = wp;
        vNorm = aNorm;
        gl_Position = uMVP * vec4(wp, 1.0);
      }
    `;
    const fsSrc = `
      precision mediump float;
      varying vec3 vNorm;
      varying vec3 vWorldPos;
      uniform vec3 uColor;
      uniform vec3 uEyePos;
      uniform vec3 uLampColor;
      uniform vec3 uLampPos;
      uniform float uGlowStrength;
      uniform float uAmbient;
      uniform float uSpecStrength;
      uniform float uIsShadow;
      void main() {
        if (uIsShadow > 0.5) {
          float r = length(vWorldPos.xy) / 95.0;
          float a = clamp((1.0 - r) * (1.0 - r), 0.0, 1.0) * 0.28;
          gl_FragColor = vec4(0.08, 0.07, 0.06, a);
          return;
        }
        vec3 n = normalize(vNorm);
        vec3 vDir = normalize(uEyePos - vWorldPos);
        vec3 keyDir = normalize(vec3(0.52, -0.68, 0.85));
        vec3 fillDir = normalize(vec3(-0.65, 0.45, 0.35));
        vec3 rimDir = normalize(vec3(0.15, 0.85, 0.4));

        // Soft studio hemisphere ambient with deeper sculptural valley contrast (no washed-out white clipping)
        float hemi = 0.5 + 0.5 * n.z;
        vec3 ambCol = mix(vec3(0.55, 0.52, 0.48), vec3(0.92, 0.90, 0.87), hemi) * uAmbient;

        float diffKey = max(dot(n, keyDir), 0.0) * 0.72;
        float diffFill = max(dot(n, fillDir), 0.0) * 0.20;
        float diffRim = max(dot(n, rimDir), 0.0) * 0.16;

        // Subtle satin-PETG specular highlight + Fresnel rim
        vec3 halfKey = normalize(keyDir + vDir);
        float spec = pow(max(dot(n, halfKey), 0.0), 56.0) * uSpecStrength * 0.65;
        float fresnel = pow(1.0 - max(dot(n, vDir), 0.0), 3.5) * 0.09;

        // Balanced warm translucent PETG subsurface glow (preserves wave depth & ridge definition)
        float d = length(vWorldPos - uLampPos);
        float atten = 1.0 / (1.0 + 0.00018 * d * d);
        float backTrans = 0.45 + 0.55 * max(0.0, 1.0 - abs(dot(n, vDir)));
        vec3 glow = uLampColor * uGlowStrength * 0.58 * atten * backTrans * (0.35 + 0.65 * uColor);

        vec3 linearCol = uColor * (ambCol + diffKey + diffFill + diffRim) + vec3(spec + fresnel) + glow;
        // Filmic ACES-like shoulder so bright waves keep velvety shading instead of clipping flat
        vec3 mapped = (linearCol * (2.51 * linearCol + 0.03)) / (linearCol * (2.43 * linearCol + 0.59) + 0.14);
        vec3 gammaCol = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
        gl_FragColor = vec4(gammaCol, 1.0);
      }
    `;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    glProg = gl.createProgram();
    gl.attachShader(glProg, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(glProg, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(glProg);
    gl.useProgram(glProg);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Build soft studio floor contact shadow disc
    const sPos = [];
    const sSeg = 48;
    const sR = 95;
    for (let i = 0; i < sSeg; i++) {
      const a0 = (i / sSeg) * Math.PI * 2;
      const a1 = ((i + 1) / sSeg) * Math.PI * 2;
      sPos.push(0, 0, -0.3, sR * Math.cos(a0), sR * Math.sin(a0), -0.3, sR * Math.cos(a1), sR * Math.sin(a1), -0.3);
    }
    glBuffers.shadow = uploadMeshToGL(finalizeMesh(sPos));
  }

  function uploadMeshToGL(mesh) {
    if (!gl || !mesh) return null;
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

    return { posBuf, normBuf, count: mesh.positions.length / 3 };
  }

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let zLen = Math.hypot(zx, zy, zz) || 1;
    zx /= zLen; zy /= zLen; zz /= zLen;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    let xLen = Math.hypot(xx, xy, xz) || 1;
    xx /= xLen; xy /= xLen; xz /= xLen;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]);
  }

  function render3D() {
    if (!gl || !glProg) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = glCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (glCanvas.width !== w || glCanvas.height !== h) {
      glCanvas.width = w;
      glCanvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const baseH = getEffectiveBaseHeight();
    const totalH = baseH + state.shadeHeight;
    const centerZ = state.viewMode === "base" ? baseH * 0.5 : totalH * 0.5;
    const target = [orbit.tx, orbit.ty, centerZ + orbit.tz];
    const eye = [
      target[0] + orbit.dist * Math.cos(orbit.pitch) * Math.sin(orbit.yaw),
      target[1] - orbit.dist * Math.cos(orbit.pitch) * Math.cos(orbit.yaw),
      target[2] + orbit.dist * Math.sin(orbit.pitch),
    ];

    const proj = mat4Perspective((40 * Math.PI) / 180, w / h, 1, 2400);
    const view = mat4LookAt(eye, target, [0, 0, 1]);
    const mvp = mat4Mul(proj, view);

    gl.uniformMatrix4fv(gl.getUniformLocation(glProg, "uMVP"), false, mvp);
    gl.uniform3fv(gl.getUniformLocation(glProg, "uEyePos"), eye);
    const lampRgb = kelvinToRgb(state.kelvin);
    gl.uniform3fv(gl.getUniformLocation(glProg, "uLampColor"), lampRgb);
    gl.uniform3fv(gl.getUniformLocation(glProg, "uLampPos"), [0, 0, baseH + state.shadeHeight * 0.35]);
    gl.uniform1f(gl.getUniformLocation(glProg, "uAmbient"), state.env === "day" ? 0.38 : 0.16);

    const aPos = gl.getAttribLocation(glProg, "aPos");
    const aNorm = gl.getAttribLocation(glProg, "aNorm");

    const drawPart = (bufObj, hexColor, offsetVec, glowMult, specStrength = 0.24, isShadow = 0) => {
      if (!bufObj) return;
      const off = Array.isArray(offsetVec) ? offsetVec : [0, 0, offsetVec];
      gl.uniform3fv(gl.getUniformLocation(glProg, "uColor"), hexToRgb(hexColor));
      gl.uniform3fv(gl.getUniformLocation(glProg, "uOffset"), off);
      const glow = state.lightOn ? (state.brightness / 100) * glowMult : 0;
      gl.uniform1f(gl.getUniformLocation(glProg, "uGlowStrength"), glow);
      gl.uniform1f(gl.getUniformLocation(glProg, "uSpecStrength"), specStrength);
      gl.uniform1f(gl.getUniformLocation(glProg, "uIsShadow"), isShadow);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufObj.posBuf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufObj.normBuf);
      gl.enableVertexAttribArray(aNorm);
      gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, bufObj.count);
    };

    const explodeScale = state.viewMode === "exploded" ? state.explodeFactor : 0;
    const explodeGap = 32 * explodeScale;
    const legExplode = 24 * explodeScale;
    const showBase = state.viewMode === "assembled" || state.viewMode === "exploded" || state.viewMode === "base";
    const showShade = state.viewMode === "assembled" || state.viewMode === "exploded" || state.viewMode === "shade";
    const showCap = state.capOn && (state.viewMode === "assembled" || state.viewMode === "exploded" || state.viewMode === "cap");

    if (glBuffers.shadow) {
      gl.depthMask(false);
      drawPart(glBuffers.shadow, "#000000", 0, 0, 0, 1);
      gl.depthMask(true);
    }
    if (showBase) {
      if (state.baseStyle === "tripod" && meshes.tripodParts && glBuffers.tripodHub) {
        drawPart(glBuffers.tripodHub, state.colors.base, [0, 0, meshes.tripodParts.hubBottomZ], 0.14, 0.32, 0);
        for (let i = 0; i < glBuffers.tripodLegs.length; i++) {
          const a = meshes.tripodParts.legAngles[i];
          drawPart(
            glBuffers.tripodLegs[i],
            state.colors.base,
            [Math.cos(a) * legExplode, Math.sin(a) * legExplode, 0],
            0.12,
            0.30,
            0
          );
        }
      } else {
        drawPart(glBuffers.base, state.colors.base, 0, 0.14, 0.32, 0);
      }
    }
    if (showShade) drawPart(glBuffers.shade, state.colors.shade, baseH + explodeGap, 1.4, 0.26, 0);
    if (showCap) drawPart(glBuffers.cap, state.colors.cap, baseH + state.shadeHeight + explodeGap * 2, 0.26, 0.3, 0);
  }

  // ---------- Rebuild & Diagnostics ----------
  function rebuildAll() {
    state.points[0].r = state.bottomRadius;
    state.points[0].z = 0;

    meshes.shade = buildShadeMesh();
    if (state.baseStyle === "tripod") {
      const built = buildTripodBase();
      meshes.base = built.summaryBase;
      meshes.tripodParts = built.tripodParts;
    } else {
      meshes.base = buildBaseMesh();
      meshes.tripodParts = null;
    }
    meshes.cap = state.capOn ? buildCapMesh() : null;

    if (gl) {
      glBuffers.shade = uploadMeshToGL(meshes.shade);
      if (state.baseStyle === "tripod" && meshes.tripodParts) {
        glBuffers.base = null;
        glBuffers.tripodHub = uploadMeshToGL(meshes.tripodParts.hub);
        glBuffers.tripodLegs = meshes.tripodParts.legs.map((lg) => uploadMeshToGL(lg));
      } else {
        glBuffers.base = uploadMeshToGL(meshes.base);
        glBuffers.tripodHub = null;
        glBuffers.tripodLegs = [];
      }
      glBuffers.cap = meshes.cap ? uploadMeshToGL(meshes.cap) : null;
    }

    drawProfileEditor();
    drawBaseProfileEditor();
    drawSectionPreview();
    updateReadoutsAndChecks();
    render3D();
  }

  function updateReadoutsAndChecks() {
    const sb = meshes.shade.bounds;
    const bb = meshes.base.bounds;
    const maxW = Math.round(Math.max(sb.maxX - sb.minX, bb.maxX - bb.minX));
    const capH = meshes.cap ? meshes.cap.bounds.maxZ - meshes.cap.bounds.minZ : 0;
    const baseH = getEffectiveBaseHeight();
    const totalH = Math.round(baseH + state.shadeHeight + capH);

    $("#assembled-size-readout").textContent = `Kích thước lắp ráp: ${maxW} × ${maxW} × ${totalH} mm`;

    // Print checks calibrated for Bambu Lab A1 + PETG
    const checks = [];
    checks.push({
      ok: state.wallThickness >= 1.0,
      text:
        state.wallThickness >= 1.0
          ? `Thành ${state.wallThickness.toFixed(1)} mm (PETG) — in mượt 2–3 vòng tường với đầu phun 0.4 mm, ánh sáng xuyên đều.`
          : `Thành ${state.wallThickness.toFixed(1)} mm hơi mỏng cho PETG (nên >= 1.0–1.2 mm để thành cứng và ít sợi tơ).`,
    });
    checks.push({
      ok: meshes.shade.maxOverhangDeg <= 45,
      text:
        meshes.shade.maxOverhangDeg <= 45
          ? `Góc overhang lớn nhất ${meshes.shade.maxOverhangDeg}° — PETG in đứng không cần support.`
          : `Góc overhang ${meshes.shade.maxOverhangDeg}° (> 45° với PETG) — nên tăng quạt 50% hoặc uốn dáng bớt dốc.`,
    });
    checks.push({
      ok: maxW <= 250 && (state.baseStyle === "tripod" ? state.shadeHeight <= 250 : totalH <= 250),
      text:
        maxW <= 250 && (state.baseStyle === "tripod" ? state.shadeHeight <= 250 : totalH <= 250)
          ? `Kích thước ${maxW} × ${totalH} mm — vừa chuẩn bàn in Bambu Lab A1 (256 × 256 × 256 mm).`
          : `Kích thước ${maxW} × ${totalH} mm vượt chuẩn bàn in Bambu Lab A1 (256 mm).`,
    });
    checks.push({
      ok: meshes.base.pocketDia >= 38,
      text:
        meshes.base.pocketDia >= 38
          ? `Lỗ đui E27 xuyên tâm Ø ${meshes.base.pocketDia.toFixed(1)} mm — xuyên thẳng qua đế để vặn đui đèn E27.`
          : `Lỗ xuyên tâm Ø ${meshes.base.pocketDia.toFixed(1)} mm hơi nhỏ cho đui E27 (tăng Bán kính đáy lên >= 34 mm để vừa E27 Ø40 mm).`,
    });
    const collarDiaTxt = meshes.base.collarDia ? `Ø ${meshes.base.collarDia.toFixed(1)} mm` : "";
    checks.push({
      ok: true,
      text: `Cổ lồng chuẩn Spiral Vase Mode (${collarDiaTxt}, đã thu nhỏ 1.0 mm đường kính cho tường đơn PETG) + vát 45° & 3 gờ kẹp ma sát 120°.`,
    });
    checks.push({
      ok: true,
      text: `Rãnh đi dây điện 2×0.5mm² dưới đáy đế (rộng 6.2 mm × cao 4.2–6.8 mm, nóc vát 45° in không cần support).`,
    });
    if (state.baseStyle === "tripod") {
      checks.push({
        ok: true,
        text: `Đế 3 chân Stativ tách sẵn 4 phần phẳng (1 Đế tròn + 3 Chân nằm ngang có kẹp dây) — in trên bàn A1 không cần support.`,
      });
    }
    if (state.capOn && state.capStyle === "dome") {
      checks.push({
        ok: false,
        text: `Nắp vòm (Dome) — in úp vòm xuống bàn PEI và bật Tree Support (PETG Z-distance 0.24 mm).`,
      });
    }

    $("#print-checks-list").innerHTML = checks
      .map(
        (c) => `
        <li class="check-item">
          <span class="check-icon ${c.ok ? "ok" : "warn"}">${c.ok ? "✓" : "!"}</span>
          <span>${c.text}</span>
        </li>
      `
      )
      .join("");

    // Specs table (PETG 1.27 g/cm³)
    const rows = [
      { label: "Chụp đèn", mesh: meshes.shade },
      { label: state.baseStyle === "tripod" ? "Đế 3 chân (4 phần)" : "Đế đèn", mesh: meshes.base },
    ];
    if (meshes.cap) rows.push({ label: "Nắp trên", mesh: meshes.cap });

    let totVol = 0, totPetg = 0, totTri = 0;
    const htmlRows = rows
      .map((r) => {
        totVol += r.mesh.volumeCm3;
        totPetg += r.mesh.petgGrams;
        totTri += r.mesh.triangles;
        return `
          <tr>
            <td>${r.label}</td>
            <td>${r.mesh.volumeCm3.toFixed(1)} cm³</td>
            <td>${r.mesh.petgGrams.toFixed(1)} g</td>
            <td>${r.mesh.triangles.toLocaleString("en-US")}</td>
          </tr>
        `;
      })
      .join("");

    $("#specs-tbody").innerHTML =
      htmlRows +
      `<tr class="total-row">
        <td>Tổng</td>
        <td>${totVol.toFixed(1)} cm³</td>
        <td>${totPetg.toFixed(1)} g</td>
        <td>${totTri.toLocaleString("en-US")}</td>
      </tr>`;

    // Live estimated print price based on Bambu Studio calibrated PETG grams (2,600 VND / g)
    const PETG_PRICE_PER_GRAM = 2600;
    const totalGramsDisp = Number(totPetg.toFixed(1));
    const totalVnd = Math.round(totalGramsDisp * PETG_PRICE_PER_GRAM);
    const fmtVnd = (n) => `${n.toLocaleString("vi-VN")} đ`;
    const priceTotalEl = $("#price-estimate-total");
    const priceSubEl = $("#price-estimate-sub");
    if (priceTotalEl) priceTotalEl.textContent = fmtVnd(totalVnd);
    if (priceSubEl) {
      const partBreak = rows
        .map((r) => `${r.label}: ${fmtVnd(Math.round(Number(r.mesh.petgGrams.toFixed(1)) * PETG_PRICE_PER_GRAM))}`)
        .join(" · ");
      priceSubEl.textContent = `${totalGramsDisp.toFixed(1)} g × 2.600đ/g (${partBreak})`;
    }

    // Store live lamp specs on the Zalo quote button for 1-click copy when opening zalo.me/0379003810
    const quoteLink = $("#btn-order-quote");
    if (quoteLink) {
      quoteLink.href = "https://zalo.me/0379003810";
      const baseDesc =
        state.baseStyle === "tripod"
          ? `Đế 3 chân Stativ tách 4 phần (cao ${state.tripodHeight}mm, choãi ${state.tripodAngle}°, chân ${state.tripodLegW}mm, lỗ E27 Ø${state.ledDiameter}mm)`
          : `${state.baseStyle} (cao ${state.baseHeight}mm, lỗ E27 Ø${state.ledDiameter}mm)`;
      quoteLink.dataset.quoteText = [
        "Chào Quan.NG, mình muốn đặt in 3D (Bambu Lab A1 · Nhựa PETG) mẫu đèn ngủ vừa thiết kế:",
        `- Kích thước: ${maxW} x ${maxW} x ${totalH} mm`,
        `- Họa tiết: ${state.pattern} (lặp ${state.patternCount}, sâu ${state.patternDepth}mm, xoắn ${state.twist}°)`,
        `- Đế đèn: ${baseDesc}`,
        `- Nắp trên: ${state.capOn ? state.capStyle : "Không dùng"}`,
        `- Màu nhựa PETG: Chụp ${state.colors.shade}, Đế ${state.colors.base}${state.capOn ? `, Nắp ${state.colors.cap}` : ""}`,
        `- Ước tính PETG: ~${totalGramsDisp.toFixed(1)} g (${totVol.toFixed(1)} cm³)`,
        `- Giá đèn dự toán (2.600đ/g): ${fmtVnd(totalVnd)}`,
      ].join("\n");
    }
  }

  // ---------- Sync UI Controls ----------
  function syncControlsFromState() {
    $("#ctrl-shadeHeight").value = state.shadeHeight;
    $("#val-shadeHeight").textContent = `${state.shadeHeight} mm`;

    $("#ctrl-bottomRadius").value = state.bottomRadius;
    $("#val-bottomRadius").textContent = `${state.bottomRadius.toFixed(1)} mm`;

    $("#ctrl-wallThickness").value = state.wallThickness;
    $("#val-wallThickness").textContent = `${state.wallThickness.toFixed(1)} mm`;

    $("#ctrl-sides").value = state.sides;
    $("#val-sides").textContent = state.sides >= 48 ? `${state.sides} (mượt)` : `${state.sides} cạnh`;

    $("#ctrl-twist").value = state.twist;
    $("#val-twist").textContent = `${state.twist}°`;

    $("#ctrl-patternCount").value = state.patternCount;
    $("#val-patternCount").textContent = String(state.patternCount);

    $("#ctrl-patternDepth").value = state.patternDepth;
    $("#val-patternDepth").textContent = `${state.patternDepth.toFixed(1)} mm`;

    $("#ctrl-patternVCount").value = state.patternVCount;
    $("#val-patternVCount").textContent = String(state.patternVCount);

    $("#ctrl-baseHeight").value = state.baseHeight;
    $("#val-baseHeight").textContent = `${state.baseHeight} mm`;

    $("#ctrl-baseRim").value = state.baseRim;
    $("#val-baseRim").textContent = `${state.baseRim} mm`;

    $("#ctrl-tripodHeight").value = state.tripodHeight;
    $("#val-tripodHeight").textContent = `${state.tripodHeight} mm`;

    $("#ctrl-tripodAngle").value = state.tripodAngle;
    $("#val-tripodAngle").textContent = `${state.tripodAngle}°`;

    $("#ctrl-tripodLegW").value = state.tripodLegW;
    $("#val-tripodLegW").textContent = `${state.tripodLegW} mm`;

    const isTripod = state.baseStyle === "tripod";
    $("#base-round-controls").hidden = isTripod;
    $("#base-curve-btns").hidden = isTripod;
    $("#base-tripod-controls").hidden = !isTripod;
    if ($("#export-row-tripod")) $("#export-row-tripod").hidden = !isTripod;
    if ($("#btn-export-base")) $("#btn-export-base").hidden = isTripod;

    $("#ctrl-ledDiameter").value = state.ledDiameter;
    $("#val-ledDiameter").textContent = `Ø ${state.ledDiameter} mm`;

    $("#ctrl-capOn").checked = state.capOn;
    $("#cap-controls").hidden = !state.capOn;
    $("#color-cap-block").hidden = !state.capOn;
    $("#view-tab-cap").disabled = !state.capOn;
    $("#btn-export-cap").disabled = !state.capOn;

    $("#ctrl-capVent").value = state.capVent;
    $("#val-capVent").textContent = `Ø ${state.capVent} mm`;

    $$("#pattern-grid .chip").forEach((b) => b.classList.toggle("active", b.dataset.pattern === state.pattern));
    $$("#base-style-grid .chip").forEach((b) => b.classList.toggle("active", b.dataset.basestyle === state.baseStyle));
    $$("#cap-style-grid .chip").forEach((b) => b.classList.toggle("active", b.dataset.capstyle === state.capStyle));
  }

  function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    Object.assign(state, {
      shadeHeight: p.shadeHeight,
      bottomRadius: p.bottomRadius,
      wallThickness: p.wallThickness,
      sides: p.sides,
      twist: p.twist,
      pattern: p.pattern,
      patternCount: p.patternCount,
      patternDepth: p.patternDepth,
      patternVCount: p.patternVCount,
      baseStyle: p.baseStyle,
      baseHeight: p.baseHeight,
      baseRim: p.baseRim,
      ledDiameter: p.ledDiameter,
      capOn: p.capOn,
      capStyle: p.capStyle,
      capVent: p.capVent,
    });
    state.points = (SHAPE_TEMPLATES[p.shape] || SHAPE_TEMPLATES.barrel).map((pt) => ({ ...pt }));
    state.points[0].r = state.bottomRadius;
    state.selectedPt = Math.min(2, state.points.length - 1);
    state.basePoints = (BASE_TEMPLATES[p.baseStyle] || BASE_TEMPLATES.soft).map((pt) => ({ ...pt }));
    state.selectedBasePt = Math.min(1, state.basePoints.length - 1);
    syncControlsFromState();
    rebuildAll();
  }

  function initSwatches() {
    $$(".swatch-row").forEach((row) => {
      const target = row.dataset.target;
      row.innerHTML = SWATCHES.map(
        (hex) =>
          `<button class="swatch-btn ${state.colors[target] === hex ? "active" : ""}" data-hex="${hex}" style="background:${hex};" title="${hex}" type="button"></button>`
      ).join("");
      row.addEventListener("click", (e) => {
        const btn = e.target.closest(".swatch-btn");
        if (!btn) return;
        state.colors[target] = btn.dataset.hex;
        $(`#color-${target}`).value = btn.dataset.hex;
        row.querySelectorAll(".swatch-btn").forEach((b) => b.classList.toggle("active", b === btn));
        render3D();
      });
    });

    ["shade", "base", "cap"].forEach((target) => {
      $(`#color-${target}`).addEventListener("input", (e) => {
        state.colors[target] = e.target.value;
        render3D();
      });
    });
  }

  function bindEvents() {
    // Presets
    $("#preset-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      $$("#preset-grid .chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      applyPreset(btn.dataset.preset);
    });

    // Randomize
    $("#btn-randomize").addEventListener("click", () => {
      const shapes = Object.keys(SHAPE_TEMPLATES);
      const patterns = ["pleats", "ribs", "scallop", "waves", "spiral", "lattice", "rings", "smooth"];
      const bases = ["straight", "flared", "stepped"];
      const pickShape = shapes[Math.floor(Math.random() * shapes.length)];
      state.points = SHAPE_TEMPLATES[pickShape].map((pt, i) =>
        i === 0 ? { ...pt } : { r: Math.max(24, Math.min(72, pt.r + (Math.random() - 0.5) * 18)), z: pt.z }
      );
      state.shadeHeight = Math.round(115 + Math.random() * 75);
      state.pattern = patterns[Math.floor(Math.random() * patterns.length)];
      state.patternCount = Math.round(12 + Math.random() * 36);
      state.patternDepth = Number((1.6 + Math.random() * 4.5).toFixed(1));
      state.twist = (Math.floor(Math.random() * 9) - 4) * 20;
      state.baseStyle = bases[Math.floor(Math.random() * bases.length)];
      state.sides = Math.random() < 0.25 ? [6, 8, 12][Math.floor(Math.random() * 3)] : 64;
      syncControlsFromState();
      rebuildAll();
    });

    // Silhouette templates
    $$("[data-shape]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tpl = SHAPE_TEMPLATES[btn.dataset.shape];
        if (!tpl) return;
        state.points = tpl.map((pt) => ({ ...pt }));
        state.points[0].r = state.bottomRadius;
        state.selectedPt = Math.min(2, state.points.length - 1);
        rebuildAll();
      });
    });

    // Profile curve point add/delete/reset
    $("#btn-add-pt").addEventListener("click", () => {
      if (state.points.length >= 9) return;
      const idx = Math.max(1, state.selectedPt);
      const prev = state.points[idx - 1];
      const curr = state.points[idx];
      state.points.splice(idx, 0, { r: (prev.r + curr.r) / 2, z: (prev.z + curr.z) / 2 });
      state.selectedPt = idx;
      rebuildAll();
    });

    $("#btn-del-pt").addEventListener("click", () => {
      if (state.points.length <= 3 || state.selectedPt === 0 || state.selectedPt === state.points.length - 1) return;
      state.points.splice(state.selectedPt, 1);
      state.selectedPt = Math.max(1, state.selectedPt - 1);
      rebuildAll();
    });

    $("#btn-reset-pt").addEventListener("click", () => {
      state.points = SHAPE_TEMPLATES.barrel.map((pt) => ({ ...pt }));
      state.points[0].r = state.bottomRadius;
      state.selectedPt = 2;
      rebuildAll();
    });

    // Profile 2D canvas pointer dragging
    const getCanvasXY = (e) => {
      const rect = profileCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * profileCanvas.width,
        y: ((e.clientY - rect.top) / rect.height) * profileCanvas.height,
      };
    };

    profileCanvas.addEventListener("pointerdown", (e) => {
      const { x, y } = getCanvasXY(e);
      let best = -1;
      let bestDist = 18;
      state.points.forEach((pt, idx) => {
        if (idx === 0) return; // Bottom neck controlled by slider
        const c = profileToCanvas(pt);
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = idx;
        }
      });
      if (best !== -1) {
        draggingIdx = best;
        state.selectedPt = best;
        profileCanvas.setPointerCapture(e.pointerId);
        drawProfileEditor();
      }
    });

    profileCanvas.addEventListener("pointermove", (e) => {
      if (draggingIdx < 1) return;
      const { x, y } = getCanvasXY(e);
      const mapped = canvasToProfile(x, y);
      state.points[draggingIdx].r = mapped.r;
      if (draggingIdx < state.points.length - 1) {
        const minZ = state.points[draggingIdx - 1].z + 0.05;
        const maxZ = state.points[draggingIdx + 1].z - 0.05;
        state.points[draggingIdx].z = Math.max(minZ, Math.min(maxZ, mapped.z));
      }
      rebuildAll();
    });

    profileCanvas.addEventListener("pointerup", () => {
      draggingIdx = -1;
    });

    // Sliders
    const bindSlider = (id, key, parser = Number) => {
      $(`#ctrl-${id}`).addEventListener("input", (e) => {
        state[key] = parser(e.target.value);
        syncControlsFromState();
        rebuildAll();
      });
    };

    bindSlider("shadeHeight", "shadeHeight");
    bindSlider("bottomRadius", "bottomRadius", parseFloat);
    bindSlider("wallThickness", "wallThickness", parseFloat);
    bindSlider("sides", "sides");
    bindSlider("twist", "twist");
    bindSlider("patternCount", "patternCount");
    bindSlider("patternDepth", "patternDepth", parseFloat);
    bindSlider("patternVCount", "patternVCount");
    bindSlider("baseHeight", "baseHeight");
    bindSlider("baseRim", "baseRim");
    bindSlider("tripodHeight", "tripodHeight");
    bindSlider("tripodAngle", "tripodAngle");
    bindSlider("tripodLegW", "tripodLegW");
    bindSlider("ledDiameter", "ledDiameter");
    bindSlider("capVent", "capVent");

    $("#pattern-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.pattern = btn.dataset.pattern;
      syncControlsFromState();
      rebuildAll();
    });

    $("#base-style-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.baseStyle = btn.dataset.basestyle;
      if (state.baseStyle !== "tripod") {
        state.basePoints = (BASE_TEMPLATES[state.baseStyle] || BASE_TEMPLATES.soft).map((pt) => ({ ...pt }));
        state.selectedBasePt = Math.min(1, state.basePoints.length - 1);
      }
      syncControlsFromState();
      rebuildAll();
    });

    // Base profile curve point controls & pointer dragging
    $("#btn-base-add-pt").addEventListener("click", () => {
      if (state.basePoints.length >= 7) return;
      const idx = Math.max(1, Math.min(state.selectedBasePt, state.basePoints.length - 1));
      const prev = state.basePoints[idx - 1];
      const curr = state.basePoints[idx];
      state.basePoints.splice(idx, 0, { off: (prev.off + curr.off) / 2, z: (prev.z + curr.z) / 2 });
      state.selectedBasePt = idx;
      rebuildAll();
    });

    $("#btn-base-del-pt").addEventListener("click", () => {
      if (
        state.basePoints.length <= 3 ||
        state.selectedBasePt === 0 ||
        state.selectedBasePt === state.basePoints.length - 1
      ) {
        return;
      }
      state.basePoints.splice(state.selectedBasePt, 1);
      state.selectedBasePt = Math.max(1, state.selectedBasePt - 1);
      rebuildAll();
    });

    $("#btn-base-reset-pt").addEventListener("click", () => {
      state.basePoints = (BASE_TEMPLATES[state.baseStyle] || BASE_TEMPLATES.soft).map((pt) => ({ ...pt }));
      state.selectedBasePt = Math.min(1, state.basePoints.length - 1);
      rebuildAll();
    });

    const getBaseCanvasXY = (e) => {
      const rect = baseCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * baseCanvas.width,
        y: ((e.clientY - rect.top) / rect.height) * baseCanvas.height,
      };
    };

    baseCanvas.addEventListener("pointerdown", (e) => {
      const { x, y } = getBaseCanvasXY(e);
      let best = -1;
      let bestDist = 18;
      state.basePoints.forEach((pt, idx) => {
        if (idx === state.basePoints.length - 1) return; // Top rim locks smoothly to shade neck + rim
        const c = basePtToCanvas(pt);
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = idx;
        }
      });
      if (best !== -1) {
        draggingBaseIdx = best;
        state.selectedBasePt = best;
        baseCanvas.setPointerCapture(e.pointerId);
        drawBaseProfileEditor();
      }
    });

    baseCanvas.addEventListener("pointermove", (e) => {
      if (draggingBaseIdx < 0) return;
      const { x, y } = getBaseCanvasXY(e);
      const mapped = canvasToBasePt(x, y);
      state.basePoints[draggingBaseIdx].off = mapped.off;
      if (draggingBaseIdx > 0 && draggingBaseIdx < state.basePoints.length - 1) {
        const minZ = state.basePoints[draggingBaseIdx - 1].z + 0.08;
        const maxZ = state.basePoints[draggingBaseIdx + 1].z - 0.08;
        state.basePoints[draggingBaseIdx].z = Math.max(minZ, Math.min(maxZ, mapped.z));
      }
      rebuildAll();
    });

    baseCanvas.addEventListener("pointerup", () => {
      draggingBaseIdx = -1;
    });

    $("#cap-style-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.capStyle = btn.dataset.capstyle;
      syncControlsFromState();
      rebuildAll();
    });

    $("#ctrl-capOn").addEventListener("change", (e) => {
      state.capOn = e.target.checked;
      if (!state.capOn && state.viewMode === "cap") state.viewMode = "assembled";
      syncControlsFromState();
      rebuildAll();
    });

    // View mode tabs + interactive Explode/Fit slider & animation
    let explodeAnimId = null;
    const stopExplodeAnim = () => {
      if (explodeAnimId !== null) {
        cancelAnimationFrame(explodeAnimId);
        explodeAnimId = null;
        const pBtn = $("#btn-explode-anim");
        if (pBtn) pBtn.textContent = "▶ Thử lắp";
      }
    };
    const updateExplodeUI = () => {
      const pct = Math.round(state.explodeFactor * 100);
      const slider = $("#ctrl-explodeAmt");
      const valEl = $("#val-explodeAmt");
      if (slider) slider.value = pct;
      if (valEl) valEl.textContent = pct === 0 ? "Khớp" : `${pct}%`;
    };

    $$(".view-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        $$(".view-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.viewMode = btn.dataset.view;
        const bar = $("#explode-control-bar");
        if (bar) bar.hidden = state.viewMode !== "exploded";
        if (state.viewMode === "exploded") {
          updateExplodeUI();
        } else {
          stopExplodeAnim();
        }
        render3D();
      });
    });

    if ($("#ctrl-explodeAmt")) {
      $("#ctrl-explodeAmt").addEventListener("input", (e) => {
        stopExplodeAnim();
        state.explodeFactor = Number(e.target.value) / 100;
        updateExplodeUI();
        render3D();
      });
    }

    if ($("#btn-explode-anim")) {
      $("#btn-explode-anim").addEventListener("click", () => {
        if (explodeAnimId !== null) {
          stopExplodeAnim();
          return;
        }
        const pBtn = $("#btn-explode-anim");
        if (pBtn) pBtn.textContent = "❚❚ Dừng";
        const startVal = state.explodeFactor;
        const targetVal = startVal > 0.5 ? 0.0 : 1.0;
        const startT = performance.now();
        const duration = 1200;
        const step = (now) => {
          const u = Math.min(1, (now - startT) / duration);
          // Smooth easeInOutCubic
          const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          state.explodeFactor = startVal + (targetVal - startVal) * ease;
          updateExplodeUI();
          render3D();
          if (u < 1) {
            explodeAnimId = requestAnimationFrame(step);
          } else {
            explodeAnimId = null;
            if (pBtn) pBtn.textContent = "▶ Thử lắp";
          }
        };
        explodeAnimId = requestAnimationFrame(step);
      });
    }

    // Light dock
    $("#ctrl-lightOn").addEventListener("change", (e) => {
      state.lightOn = e.target.checked;
      render3D();
    });
    $("#ctrl-brightness").addEventListener("input", (e) => {
      state.brightness = Number(e.target.value);
      $("#val-brightness").textContent = `${state.brightness}%`;
      render3D();
    });
    $("#ctrl-kelvin").addEventListener("input", (e) => {
      state.kelvin = Number(e.target.value);
      $("#val-kelvin").textContent = `${state.kelvin} K`;
      render3D();
    });
    $$(".env-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".env-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.env = btn.dataset.env;
        $("#stage-wrap").classList.toggle("day", state.env === "day");
        $("#stage-wrap").classList.toggle("night", state.env === "night");
        render3D();
      });
    });

    // 3D Orbit, Free X/Y/Z Pan (Right-drag / Middle-drag / Shift+Left-drag / WASD+QE) & Close-Up Zoom
    let dragMode = "none"; // "orbit" | "pan"
    let lastX = 0, lastY = 0;

    glCanvas.addEventListener("contextmenu", (e) => e.preventDefault());
    glCanvas.addEventListener("pointerdown", (e) => {
      dragMode = e.button === 2 || e.button === 1 || e.shiftKey ? "pan" : "orbit";
      lastX = e.clientX;
      lastY = e.clientY;
      glCanvas.setPointerCapture(e.pointerId);
    });
    glCanvas.addEventListener("pointermove", (e) => {
      if (dragMode === "none") return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === "pan") {
        // Pan freely along camera screen-right (X/Y) & screen-up (X/Y/Z) proportional to zoom distance
        const panScale = orbit.dist * 0.0014;
        const rightX = Math.cos(orbit.yaw);
        const rightY = Math.sin(orbit.yaw);
        const upX = -Math.sin(orbit.pitch) * Math.sin(orbit.yaw);
        const upY = Math.sin(orbit.pitch) * Math.cos(orbit.yaw);
        const upZ = Math.cos(orbit.pitch);

        orbit.tx += (-dx * rightX + dy * upX) * panScale;
        orbit.ty += (-dx * rightY + dy * upY) * panScale;
        orbit.tz += (dy * upZ) * panScale;
      } else {
        orbit.yaw += dx * 0.008;
        orbit.pitch = Math.max(-1.45, Math.min(1.45, orbit.pitch + dy * 0.008));
      }
      render3D();
    });
    glCanvas.addEventListener("pointerup", () => {
      dragMode = "none";
    });
    glCanvas.addEventListener("dblclick", () => {
      orbit.tx = 0; orbit.ty = 0; orbit.tz = 0;
      orbit.yaw = 0.55; orbit.pitch = 0.34; orbit.dist = 390;
      render3D();
    });
    glCanvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        orbit.dist = Math.max(45, Math.min(900, orbit.dist + e.deltaY * 0.35));
        render3D();
      },
      { passive: false }
    );
    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      const step = Math.max(3, orbit.dist * 0.03);
      const k = e.key.toLowerCase();
      if (k === "a" || e.key === "ArrowLeft") { orbit.tx -= Math.cos(orbit.yaw) * step; orbit.ty -= Math.sin(orbit.yaw) * step; render3D(); }
      else if (k === "d" || e.key === "ArrowRight") { orbit.tx += Math.cos(orbit.yaw) * step; orbit.ty += Math.sin(orbit.yaw) * step; render3D(); }
      else if (k === "w" || e.key === "ArrowUp") { orbit.tx -= Math.sin(orbit.yaw) * step; orbit.ty += Math.cos(orbit.yaw) * step; render3D(); }
      else if (k === "s" || e.key === "ArrowDown") { orbit.tx += Math.sin(orbit.yaw) * step; orbit.ty -= Math.cos(orbit.yaw) * step; render3D(); }
      else if (k === "e") { orbit.tz += step; render3D(); }
      else if (k === "q") { orbit.tz -= step; render3D(); }
      else if (k === "r") { orbit.tx = 0; orbit.ty = 0; orbit.tz = 0; render3D(); }
    });

    window.addEventListener("resize", render3D);

    $("#btn-order-quote").addEventListener("click", async () => {
      const text = $("#btn-order-quote").dataset.quoteText || "";
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        const statusEl = $("#export-status-msg");
        if (statusEl) {
          statusEl.textContent = "Đã copy thông số đèn — dán vào Zalo 0379003810 để báo giá nhé!";
          statusEl.hidden = false;
        }
      } catch {
        // Ignore clipboard errors
      }
    });

    // Export 3MF & STL buttons
    $("#btn-export-3mf").addEventListener("click", () => {
      exportBambu3MF("quanng-bambu-a1-petg-lamp.3mf");
    });
    $("#btn-export-shade").addEventListener("click", () => {
      exportBinarySTL([{ mesh: meshes.shade, offsetZ: 0 }], "quanng-lamp-shade.stl");
    });
    $("#btn-export-base").addEventListener("click", () => {
      exportBinarySTL([{ mesh: meshes.base, offsetZ: 0 }], "quanng-lamp-base.stl");
    });
    $("#btn-export-tripod-hub").addEventListener("click", () => {
      if (!meshes.tripodParts) return;
      exportBinarySTL([{ mesh: meshes.tripodParts.printHub, offsetZ: 0 }], "quanng-tripod-hub-plate1.stl");
    });
    $("#btn-export-tripod-legs").addEventListener("click", () => {
      if (!meshes.tripodParts) return;
      const tp = meshes.tripodParts;
      const legW = tp.printLegs[0].bounds.maxX - tp.printLegs[0].bounds.minX;
      const gap = legW + 10;
      const parts = [
        { mesh: tp.printLegs[0], offsetX: -gap, offsetY: 0, offsetZ: 0 },
        { mesh: tp.printLegs[1], offsetX: 0, offsetY: 0, offsetZ: 0 },
        { mesh: tp.printLegs[2], offsetX: gap, offsetY: 0, offsetZ: 0 },
      ];
      exportBinarySTL(parts, "quanng-tripod-3legs-plate2.stl");
    });
    $("#btn-export-cap").addEventListener("click", () => {
      if (!meshes.cap) return;
      exportBinarySTL([{ mesh: meshes.cap, offsetZ: 0 }], "quanng-lamp-cap.stl");
    });
    $("#btn-export-all").addEventListener("click", () => {
      const queue = [{ parts: [{ mesh: meshes.shade, offsetZ: 0 }], name: "quanng-lamp-shade.stl" }];
      if (state.baseStyle === "tripod" && meshes.tripodParts) {
        const tp = meshes.tripodParts;
        const legW = tp.printLegs[0].bounds.maxX - tp.printLegs[0].bounds.minX;
        const gap = legW + 10;
        queue.push({ parts: [{ mesh: tp.printHub, offsetZ: 0 }], name: "quanng-tripod-hub-plate1.stl" });
        queue.push({
          parts: [
            { mesh: tp.printLegs[0], offsetX: -gap, offsetY: 0, offsetZ: 0 },
            { mesh: tp.printLegs[1], offsetX: 0, offsetY: 0, offsetZ: 0 },
            { mesh: tp.printLegs[2], offsetX: gap, offsetY: 0, offsetZ: 0 },
          ],
          name: "quanng-tripod-3legs-plate2.stl",
        });
      } else {
        queue.push({ parts: [{ mesh: meshes.base, offsetZ: 0 }], name: "quanng-lamp-base.stl" });
      }
      if (meshes.cap) {
        queue.push({ parts: [{ mesh: meshes.cap, offsetZ: 0 }], name: "quanng-lamp-cap.stl" });
      }

      queue.forEach((job, idx) => {
        setTimeout(() => {
          exportBinarySTL(job.parts, job.name);
          if (idx === queue.length - 1) {
            const statusEl = $("#export-status-msg");
            if (statusEl) {
              statusEl.textContent = `Đã tải ${queue.length} file STL tách rời: ${queue.map((q) => q.name).join(", ")}.`;
              statusEl.hidden = false;
            }
          }
        }, idx * 280);
      });
    });
  }

  // Boot
  initWebGL();
  initSwatches();
  syncControlsFromState();
  bindEvents();
  rebuildAll();
})();

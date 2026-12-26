(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const MAX_BED_MM = 250;
  const PETG_DENSITY = 1.27;
  const BAMBU_FILL = 0.33535; // Hiệu chuẩn thực đo Bambu Studio (3 tường + 15% Gyroid infill)
  const PETG_PRICE_PER_GRAM = 2600;

  const SWATCHES = [
    "#f4f2ec", "#efe3c6", "#f6c4a0", "#f2a7bb", "#c8342d", "#e86a17", "#f3c531", "#9fd8c0",
    "#3f8f50", "#69b3e7", "#2c5aa8", "#7a52a3", "#a47a4e", "#8b8f94", "#475569", "#232325",
  ];

  const state = {
    sourceName: "thu-phap-tam",
    mode: "auto",
    threshold: 50,
    smooth: 1.2,
    lockAspect: true,
    aspect: 1.0,
    widthMm: 100,
    heightMm: 100,
    extrudeMm: 5.0,
    plateMode: "rect", // none | rect | circle | bridge
    plateThick: 2.4,
    platePad: 6.0,
    keychainHole: false,
    magnetPocket: false,
    viewMode: "assembled", // assembled | top | exploded
    showBed: true,
    env: "day",
    colors: {
      art: "#e86a17",
      base: "#232325",
    },
  };

  let sourceCanvas = document.createElement("canvas");
  let extractedShapes = []; // [{ outer: [[x,y]...], holes: [[[x,y]...]] }] in normalized [-0.5..0.5] coords
  let scaledShapes = []; // in mm centered at (0,0)
  let meshes = { art: null, base: null };
  let orbit = { yaw: 0.38, pitch: 0.72, dist: 270, tx: 0, ty: 0, tz: 0 };

  // ---------- Built-in Sample Artwork Generators ----------
  function drawSampleToSource(kind) {
    const S = 320;
    sourceCanvas.width = S;
    sourceCanvas.height = S;
    const ctx = sourceCanvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = "#111111";
    ctx.strokeStyle = "#111111";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (kind === "calligraphy") {
      state.sourceName = "thu-phap-tam";
      // Brushstroke calligraphy "Tâm" (with disconnected accent dots to demonstrate island bridging!)
      ctx.fillStyle = "#b91c1c";
      ctx.strokeStyle = "#b91c1c";
      // Main sweeping lower hook
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(92, 130);
      ctx.bezierCurveTo(85, 225, 118, 255, 196, 252);
      ctx.bezierCurveTo(238, 250, 252, 232, 244, 198);
      ctx.stroke();
      // Left dot (disconnected island)
      ctx.beginPath();
      ctx.ellipse(58, 198, 17, 29, 0.38, 0, Math.PI * 2);
      ctx.fill();
      // Center-top brushstroke dot (disconnected island)
      ctx.beginPath();
      ctx.ellipse(158, 112, 18, 30, -0.45, 0, Math.PI * 2);
      ctx.fill();
      // Right-top dot (disconnected island)
      ctx.beginPath();
      ctx.ellipse(252, 136, 19, 28, -0.55, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "quanng") {
      state.sourceName = "logo-quanng";
      // Bold geometric camera aperture + QNG monogram
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(160, 148, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(205, 192);
      ctx.lineTo(256, 244);
      ctx.stroke();
      ctx.font = "900 72px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("NG", 158, 152);
    } else if (kind === "heart") {
      state.sourceName = "trai-tim-3d";
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(160, 266);
      ctx.bezierCurveTo(40, 192, 34, 96, 98, 66);
      ctx.bezierCurveTo(132, 50, 154, 76, 160, 96);
      ctx.bezierCurveTo(166, 76, 188, 50, 222, 66);
      ctx.bezierCurveTo(286, 96, 280, 192, 160, 266);
      ctx.closePath();
      ctx.fill();
      // Inner cutout heart to show nested hole support!
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(160, 212);
      ctx.bezierCurveTo(106, 174, 102, 126, 132, 110);
      ctx.bezierCurveTo(148, 102, 157, 116, 160, 126);
      ctx.bezierCurveTo(163, 116, 172, 102, 188, 110);
      ctx.bezierCurveTo(218, 126, 214, 174, 160, 212);
      ctx.closePath();
      ctx.fill();
    } else {
      state.sourceName = "meo-toi-gian";
      // Minimalist sitting cat silhouette
      ctx.beginPath();
      ctx.ellipse(160, 214, 72, 62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(160, 122, 54, 0, Math.PI * 2);
      ctx.fill();
      // Ears
      ctx.beginPath();
      ctx.moveTo(114, 106); ctx.lineTo(104, 46); ctx.lineTo(150, 82); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(206, 106); ctx.lineTo(216, 46); ctx.lineTo(170, 82); ctx.closePath(); ctx.fill();
      // Tail
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(218, 250);
      ctx.bezierCurveTo(280, 250, 286, 182, 248, 164);
      ctx.stroke();
      // Eyes cutout
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(140, 120, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(180, 120, 9, 0, Math.PI * 2); ctx.fill();
    }

    state.aspect = 1.0;
    if (state.lockAspect) {
      state.heightMm = Math.min(MAX_BED_MM, Math.round(state.widthMm / state.aspect));
    }
    extractAndRebuild();
  }

  function loadUploadedFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 360;
        const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);
        const w = Math.max(32, Math.round(img.width * scale));
        const h = Math.max(32, Math.round(img.height * scale));
        sourceCanvas.width = w;
        sourceCanvas.height = h;
        const ctx = sourceCanvas.getContext("2d");
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        state.sourceName = (file.name || "custom-image").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
        state.aspect = w / h;
        if (state.lockAspect) {
          if (state.aspect >= 1) {
            state.widthMm = Math.min(MAX_BED_MM, Math.max(20, state.widthMm));
            state.heightMm = Math.max(15, Math.min(MAX_BED_MM, Math.round(state.widthMm / state.aspect)));
          } else {
            state.heightMm = Math.min(MAX_BED_MM, Math.max(20, state.heightMm));
            state.widthMm = Math.max(15, Math.min(MAX_BED_MM, Math.round(state.heightMm * state.aspect)));
          }
        }
        $$("#sample-grid .chip").forEach((b) => b.classList.remove("active"));
        syncControlsFromState();
        extractAndRebuild();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // ---------- Image-to-Contour Vectorization (Gaussian + Marching Squares + Chaikin + Even-Odd) ----------
  function buildScalarField() {
    const maxGrid = 148;
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    const scale = Math.min(maxGrid / sw, maxGrid / sh);
    const gw = Math.max(24, Math.round(sw * scale));
    const gh = Math.max(24, Math.round(sh * scale));

    const pad = 3;
    const W = gw + pad * 2;
    const H = gh + pad * 2;

    const tmp = document.createElement("canvas");
    tmp.width = gw;
    tmp.height = gh;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(sourceCanvas, 0, 0, gw, gh);
    const imgData = tctx.getImageData(0, 0, gw, gh).data;

    // Detect mode when auto
    let mode = state.mode;
    if (mode === "auto") {
      let transparentCount = 0;
      let cornerLum = 0;
      let cornerN = 0;
      let colorHits = 0;
      const sampleCorners = [
        0, gw - 1, (gh - 1) * gw, gh * gw - 1,
        Math.floor(gw / 2), (gh - 1) * gw + Math.floor(gw / 2),
      ];
      for (const idx of sampleCorners) {
        const k = idx * 4;
        if (imgData[k + 3] < 40) transparentCount++;
        else {
          cornerLum += (0.299 * imgData[k] + 0.587 * imgData[k + 1] + 0.114 * imgData[k + 2]) / 255;
          cornerN++;
        }
      }
      for (let i = 0; i < imgData.length; i += 16) {
        if (imgData[i + 3] < 100) continue;
        const mx = Math.max(imgData[i], imgData[i + 1], imgData[i + 2]);
        const mn = Math.min(imgData[i], imgData[i + 1], imgData[i + 2]);
        if (mx - mn > 55) colorHits++;
      }
      if (transparentCount >= 4) {
        mode = "alpha";
      } else if (colorHits > (gw * gh) * 0.012 && cornerN > 0 && cornerLum / cornerN > 0.7) {
        mode = "color";
      } else if (cornerN > 0 && cornerLum / cornerN < 0.4) {
        mode = "bright";
      } else {
        mode = "dark";
      }
    }

    const field = new Float32Array(W * H);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const k = (y * gw + x) * 4;
        const r = imgData[k] / 255;
        const g = imgData[k + 1] / 255;
        const b = imgData[k + 2] / 255;
        const a = imgData[k + 3] / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        let val = 0;
        if (mode === "alpha") {
          val = a;
        } else if (mode === "dark") {
          val = (1 - lum) * a;
        } else if (mode === "bright") {
          val = lum * a;
        } else if (mode === "color") {
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          val = Math.min(1, ((mx - mn) * 1.45 + (1 - lum) * 0.35) * a);
        }
        field[(y + pad) * W + (x + pad)] = val;
      }
    }

    // Separable Gaussian blur (sigma = state.smooth)
    const sigma = state.smooth;
    if (sigma >= 0.25) {
      const rad = Math.min(6, Math.ceil(sigma * 2.5));
      const kernel = [];
      let ksum = 0;
      for (let i = -rad; i <= rad; i++) {
        const w = Math.exp(-(i * i) / (2 * sigma * sigma));
        kernel.push(w);
        ksum += w;
      }
      for (let i = 0; i < kernel.length; i++) kernel[i] /= ksum;

      const tmpF = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let acc = 0;
          for (let i = -rad; i <= rad; i++) {
            const xx = Math.max(0, Math.min(W - 1, x + i));
            acc += field[y * W + xx] * kernel[i + rad];
          }
          tmpF[y * W + x] = acc;
        }
      }
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let acc = 0;
          for (let i = -rad; i <= rad; i++) {
            const yy = Math.max(0, Math.min(H - 1, y + i));
            acc += tmpF[yy * W + x] * kernel[i + rad];
          }
          field[y * W + x] = acc;
        }
      }
    }

    return { field, W, H, pad, gw, gh };
  }

  function marchingSquaresContours(field, W, H, iso) {
    const segs = [];
    const interp = (v0, v1) => {
      const d = v1 - v0;
      if (Math.abs(d) < 1e-6) return 0.5;
      return Math.max(0.01, Math.min(0.99, (iso - v0) / d));
    };

    for (let y = 0; y < H - 1; y++) {
      for (let x = 0; x < W - 1; x++) {
        const v0 = field[y * W + x]; // TL
        const v1 = field[y * W + x + 1]; // TR
        const v2 = field[(y + 1) * W + x + 1]; // BR
        const v3 = field[(y + 1) * W + x]; // BL

        let mask = 0;
        if (v0 >= iso) mask |= 8;
        if (v1 >= iso) mask |= 4;
        if (v2 >= iso) mask |= 2;
        if (v3 >= iso) mask |= 1;
        if (mask === 0 || mask === 15) continue;

        const pTop = [x + interp(v0, v1), y];
        const pRight = [x + 1, y + interp(v1, v2)];
        const pBot = [x + interp(v3, v2), y + 1];
        const pLeft = [x, y + interp(v0, v3)];

        const center = (v0 + v1 + v2 + v3) * 0.25;
        switch (mask) {
          case 1: segs.push([pLeft, pBot]); break;
          case 2: segs.push([pBot, pRight]); break;
          case 3: segs.push([pLeft, pRight]); break;
          case 4: segs.push([pRight, pTop]); break;
          case 5:
            if (center >= iso) { segs.push([pLeft, pTop]); segs.push([pBot, pRight]); }
            else { segs.push([pLeft, pBot]); segs.push([pRight, pTop]); }
            break;
          case 6: segs.push([pBot, pTop]); break;
          case 7: segs.push([pLeft, pTop]); break;
          case 8: segs.push([pTop, pLeft]); break;
          case 9: segs.push([pTop, pBot]); break;
          case 10:
            if (center >= iso) { segs.push([pTop, pRight]); segs.push([pLeft, pBot]); }
            else { segs.push([pTop, pLeft]); segs.push([pBot, pRight]); }
            break;
          case 11: segs.push([pTop, pRight]); break;
          case 12: segs.push([pRight, pLeft]); break;
          case 13: segs.push([pRight, pBot]); break;
          case 14: segs.push([pBot, pLeft]); break;
        }
      }
    }

    // Stitch segments into closed loops
    const keyOf = (p) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
    const nextMap = new Map();
    for (let i = 0; i < segs.length; i++) {
      const k = keyOf(segs[i][0]);
      if (!nextMap.has(k)) nextMap.set(k, []);
      nextMap.get(k).push(i);
    }

    const used = new Uint8Array(segs.length);
    const loops = [];
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const loop = [segs[i][0], segs[i][1]];
      let curKey = keyOf(segs[i][1]);
      const startKey = keyOf(segs[i][0]);
      let guard = 0;
      while (curKey !== startKey && guard++ < segs.length + 5) {
        const cands = nextMap.get(curKey);
        if (!cands) break;
        let found = -1;
        for (const idx of cands) {
          if (!used[idx]) { found = idx; break; }
        }
        if (found === -1) break;
        used[found] = 1;
        const pt = segs[found][1];
        curKey = keyOf(pt);
        if (curKey !== startKey) loop.push(pt);
      }
      if (loop.length >= 6) loops.push(loop);
    }
    return loops;
  }

  function chaikinSmooth(loop, iterations = 2) {
    let pts = loop;
    for (let it = 0; it < iterations; it++) {
      const out = [];
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
        out.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
      }
      pts = out;
    }
    return pts;
  }

  function simplifyClosedLoop(pts, eps) {
    if (pts.length <= 6) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = out[out.length - 1];
      const curr = pts[i];
      if (Math.hypot(curr[0] - prev[0], curr[1] - prev[1]) >= eps) {
        out.push(curr);
      }
    }
    if (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < eps * 0.6) {
      out.pop();
    }
    return out;
  }

  function polySignedArea(pts) {
    let a = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a * 0.5;
  }

  function pointInPoly(pt, poly) {
    let inside = false;
    const x = pt[0], y = pt[1];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function extractNormalizedShapes() {
    const { field, W, H, pad, gw, gh } = buildScalarField();
    const iso = state.threshold / 100;
    const rawLoops = marchingSquaresContours(field, W, H, iso);

    // Smooth & filter tiny noise specks
    const cleanLoops = [];
    for (const lp of rawLoops) {
      const sm = simplifyClosedLoop(chaikinSmooth(lp, 2), 0.45);
      if (sm.length < 4) continue;
      // Flip Y so +Y is UP in 3D CAD coordinates (never mirrored!)
      const flipped = sm.map(([x, y]) => [x - pad, gh - (y - pad)]);
      const area = Math.abs(polySignedArea(flipped));
      if (area < 6.0) continue; // ignore noise specks
      cleanLoops.push({ pts: flipped, absArea: area });
    }

    if (cleanLoops.length === 0) return [];

    // Normalize bounding box to [-0.5 .. 0.5]
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const item of cleanLoops) {
      for (const [x, y] of item.pts) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    const spanX = Math.max(1e-4, maxX - minX);
    const spanY = Math.max(1e-4, maxY - minY);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;

    const normLoops = cleanLoops.map((item) => {
      const pts = item.pts.map(([x, y]) => [(x - cx) / spanX, (y - cy) / spanY]);
      return { pts, absArea: Math.abs(polySignedArea(pts)) };
    });

    // Even-Odd nesting rule (exact equivalent of Shapely symmetric_difference)
    const depths = normLoops.map((item, i) => {
      let d = 0;
      const testPt = item.pts[0];
      for (let j = 0; j < normLoops.length; j++) {
        if (i === j) continue;
        if (normLoops[j].absArea > item.absArea && pointInPoly(testPt, normLoops[j].pts)) d++;
      }
      return d;
    });

    const shapes = [];
    const outerIndices = [];
    for (let i = 0; i < normLoops.length; i++) {
      if (depths[i] % 2 === 0) {
        let pts = normLoops[i].pts.slice();
        if (polySignedArea(pts) < 0) pts.reverse(); // outer = CCW
        shapes.push({ outer: pts, holes: [], absArea: normLoops[i].absArea });
        outerIndices.push(i);
      }
    }

    // Attach holes (odd depth) to their smallest enclosing outer polygon
    for (let i = 0; i < normLoops.length; i++) {
      if (depths[i] % 2 === 1) {
        let bestS = -1;
        let bestArea = Infinity;
        const testPt = normLoops[i].pts[0];
        for (let s = 0; s < shapes.length; s++) {
          if (shapes[s].absArea > normLoops[i].absArea && shapes[s].absArea < bestArea && pointInPoly(testPt, shapes[s].outer)) {
            bestArea = shapes[s].absArea;
            bestS = s;
          }
        }
        if (bestS !== -1) {
          let hPts = normLoops[i].pts.slice();
          if (polySignedArea(hPts) > 0) hPts.reverse(); // hole = CW
          shapes[bestS].holes.push(hPts);
        }
      }
    }
    return shapes;
  }

  // ---------- Hole-Aware Ear-Clipping Triangulation & Watertight Extrusion ----------
  function cross2(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }

  function pointInTri2D(p, a, b, c) {
    const d1 = cross2(a, b, p);
    const d2 = cross2(b, c, p);
    const d3 = cross2(c, a, p);
    return d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9;
  }

  function mergeHolesIntoOuter(outer, holes) {
    let poly = outer.slice();
    if (!holes || holes.length === 0) return poly;

    // Sort holes from rightmost vertex descending
    const sorted = holes
      .map((h) => {
        let maxIdx = 0;
        for (let i = 1; i < h.length; i++) if (h[i][0] > h[maxIdx][0]) maxIdx = i;
        return { h, maxIdx, maxX: h[maxIdx][0] };
      })
      .sort((a, b) => b.maxX - a.maxX);

    for (const { h, maxIdx } of sorted) {
      const M = h[maxIdx];
      // Find closest vertex on poly to the right (or nearest overall) to bridge cleanly
      let bestIdx = 0;
      let bestScore = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const P = poly[i];
        const dist = Math.hypot(P[0] - M[0], P[1] - M[1]);
        const bias = P[0] >= M[0] - 1e-4 ? dist : dist * 3.5 + 100;
        if (bias < bestScore) {
          bestScore = bias;
          bestIdx = i;
        }
      }

      const rotatedHole = [];
      for (let k = 0; k < h.length; k++) rotatedHole.push(h[(maxIdx + k) % h.length]);
      poly = [
        ...poly.slice(0, bestIdx + 1),
        ...rotatedHole,
        rotatedHole[0],
        poly[bestIdx],
        ...poly.slice(bestIdx + 1),
      ];
    }
    return poly;
  }

  function earClipTriangulate(outer, holes) {
    const poly = mergeHolesIntoOuter(outer, holes);
    const indices = poly.map((_, i) => i);
    const tris = [];
    let guard = indices.length * indices.length + 200;

    while (indices.length > 3 && guard-- > 0) {
      let earFound = false;
      const n = indices.length;
      for (let i = 0; i < n; i++) {
        const iPrev = indices[(i - 1 + n) % n];
        const iCurr = indices[i];
        const iNext = indices[(i + 1) % n];
        const a = poly[iPrev], b = poly[iCurr], c = poly[iNext];
        if (cross2(a, b, c) <= 1e-8) continue;

        let contains = false;
        for (let j = 0; j < n; j++) {
          const idx = indices[j];
          if (idx === iPrev || idx === iCurr || idx === iNext) continue;
          const p = poly[idx];
          if (
            (Math.abs(p[0] - a[0]) < 1e-7 && Math.abs(p[1] - a[1]) < 1e-7) ||
            (Math.abs(p[0] - b[0]) < 1e-7 && Math.abs(p[1] - b[1]) < 1e-7) ||
            (Math.abs(p[0] - c[0]) < 1e-7 && Math.abs(p[1] - c[1]) < 1e-7)
          ) continue;
          if (pointInTri2D(p, a, b, c)) {
            contains = true;
            break;
          }
        }
        if (!contains) {
          tris.push([a, b, c]);
          indices.splice(i, 1);
          earFound = true;
          break;
        }
      }
      if (!earFound) {
        // Fallback: remove sharpest remaining triangle so triangulation always terminates cleanly
        const a = poly[indices[0]], b = poly[indices[1]], c = poly[indices[2]];
        if (Math.abs(cross2(a, b, c)) > 1e-9) tris.push(cross2(a, b, c) > 0 ? [a, b, c] : [a, c, b]);
        indices.splice(1, 1);
      }
    }
    if (indices.length === 3) {
      const a = poly[indices[0]], b = poly[indices[1]], c = poly[indices[2]];
      if (Math.abs(cross2(a, b, c)) > 1e-9) tris.push(cross2(a, b, c) > 0 ? [a, b, c] : [a, c, b]);
    }
    return tris;
  }

  function pushTri(pos, nrm, a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  }

  function extrudeShapesToArrays(shapes, z0, z1, pos, nrm) {
    for (const sh of shapes) {
      const tris2D = earClipTriangulate(sh.outer, sh.holes);
      // Top (+Z) & Bottom (-Z) caps
      for (const [a, b, c] of tris2D) {
        pushTri(pos, nrm, [a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1]);
        pushTri(pos, nrm, [a[0], a[1], z0], [c[0], c[1], z0], [b[0], b[1], z0]);
      }
      // Side walls for outer (CCW -> outward) and holes (CW -> inward into hole = outward from solid!)
      const allLoops = [sh.outer, ...sh.holes];
      for (const loop of allLoops) {
        for (let i = 0; i < loop.length; i++) {
          const p0 = loop[i];
          const p1 = loop[(i + 1) % loop.length];
          const b0 = [p0[0], p0[1], z0];
          const b1 = [p1[0], p1[1], z0];
          const t1 = [p1[0], p1[1], z1];
          const t0 = [p0[0], p0[1], z1];
          pushTri(pos, nrm, b0, b1, t1);
          pushTri(pos, nrm, b0, t1, t0);
        }
      }
    }
  }

  function finalizeMesh(rawPos, rawNrm) {
    const positions = new Float32Array(rawPos);
    const normals = new Float32Array(rawNrm);
    let signedVol6 = 0;
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i < positions.length; i += 9) {
      const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
      const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
      const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
      signedVol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      minX = Math.min(minX, ax, bx, cx); maxX = Math.max(maxX, ax, bx, cx);
      minY = Math.min(minY, ay, by, cy); maxY = Math.max(maxY, ay, by, cy);
      minZ = Math.min(minZ, az, bz, cz); maxZ = Math.max(maxZ, az, bz, cz);
    }

    const volumeCm3 = Math.abs(signedVol6) / 6000;
    return {
      positions,
      normals,
      triangles: positions.length / 9,
      volumeCm3,
      petgGrams: volumeCm3 * PETG_DENSITY * BAMBU_FILL,
      bounds: { minX, maxX, minY, maxY, minZ, maxZ },
    };
  }

  function makeCircleLoop(cx, cy, r, segs = 48, cw = false) {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 * (cw ? -1 : 1);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }

  function makeRoundedRectLoop(w, h, rad, segPerCorner = 8) {
    const hw = w * 0.5, hh = h * 0.5;
    const r = Math.min(rad, hw * 0.45, hh * 0.45);
    const corners = [
      { cx: hw - r, cy: hh - r, a0: 0, a1: Math.PI * 0.5 },
      { cx: -hw + r, cy: hh - r, a0: Math.PI * 0.5, a1: Math.PI },
      { cx: -hw + r, cy: -hh + r, a0: Math.PI, a1: Math.PI * 1.5 },
      { cx: hw - r, cy: -hh + r, a0: Math.PI * 1.5, a1: Math.PI * 2 },
    ];
    const pts = [];
    for (const c of corners) {
      for (let i = 0; i <= segPerCorner; i++) {
        const a = c.a0 + (i / segPerCorner) * (c.a1 - c.a0);
        pts.push([c.cx + Math.cos(a) * r, c.cy + Math.sin(a) * r]);
      }
    }
    return pts;
  }

  function build3DMeshes() {
    // Clamp artwork so total footprint including base plate padding never exceeds 250 mm!
    const pad = state.plateMode === "rect" || state.plateMode === "circle" ? state.platePad : 0;
    const maxArtW = Math.max(12, MAX_BED_MM - pad * 2);
    const maxArtH = Math.max(12, MAX_BED_MM - pad * 2);
    const artW = Math.min(state.widthMm, maxArtW);
    const artH = Math.min(state.heightMm, maxArtH);

    scaledShapes = extractedShapes.map((sh) => ({
      outer: sh.outer.map(([x, y]) => [x * artW, y * artH]),
      holes: sh.holes.map((h) => h.map(([x, y]) => [x * artW, y * artH])),
    }));

    const hasBase = state.plateMode !== "none";
    const baseZ = state.plateMode === "bridge" ? 1.2 : hasBase ? state.plateThick : 0;

    // 1. Extrude Artwork (sits cleanly on top of base plate, or z=0 when no base)
    const artPos = [], artNrm = [];
    const artZ0 = hasBase ? Math.max(0, baseZ - 0.15) : 0; // 0.15mm overlap for watertight union in slicer
    extrudeShapesToArrays(scaledShapes, artZ0, baseZ + state.extrudeMm, artPos, artNrm);
    meshes.art = finalizeMesh(artPos, artNrm);

    // 2. Build Base Plate / Bridge (flush at z = 0)
    if (!hasBase) {
      meshes.base = null;
      return;
    }

    const basePos = [], baseNrm = [];
    if (state.plateMode === "bridge") {
      // Subtle recessed 1.2mm rear bridge connecting disconnected calligraphy islands (per /image-to-3d-cad Rule 2)
      const bW = Math.max(10, artW * 0.78);
      const bH = Math.max(10, artH * 0.78);
      const barT = Math.max(3.5, Math.min(6.0, Math.min(artW, artH) * 0.08));
      const hBar = { outer: makeRoundedRectLoop(bW, barT, barT * 0.4, 4), holes: [] };
      const vBar = { outer: makeRoundedRectLoop(barT, bH, barT * 0.4, 4), holes: [] };
      extrudeShapesToArrays([hBar, vBar], 0, 1.2, basePos, baseNrm);
    } else {
      const holes = [];
      let outerLoop;
      let plateTopY = 0;

      if (state.plateMode === "circle") {
        const rad = Math.min(MAX_BED_MM * 0.5, Math.hypot(artW * 0.5, artH * 0.5) + pad);
        outerLoop = makeCircleLoop(0, 0, rad, 72, false);
        plateTopY = rad;
      } else {
        const pw = Math.min(MAX_BED_MM, artW + pad * 2);
        const ph = Math.min(MAX_BED_MM, artH + pad * 2);
        outerLoop = makeRoundedRectLoop(pw, ph, Math.min(12, Math.min(pw, ph) * 0.14), 8);
        plateTopY = ph * 0.5;
      }

      if (state.keychainHole) {
        const holeY = Math.max(0, plateTopY - 4.8);
        holes.push(makeCircleLoop(0, holeY, 2.25, 28, true)); // Ø 4.5 mm keychain hole
      }

      if (state.magnetPocket && baseZ >= 2.6) {
        // Rear magnet pocket Ø 10.2 mm × 2.2 mm deep (per /image-to-3d-cad +0.2mm clearance for Ø10mm magnet!)
        const pocketDepth = Math.min(2.2, baseZ - 0.8);
        const bottomHoles = [...holes, makeCircleLoop(0, 0, 5.1, 36, true)];
        extrudeShapesToArrays([{ outer: outerLoop, holes: bottomHoles }], 0, pocketDepth, basePos, baseNrm);
        extrudeShapesToArrays([{ outer: outerLoop, holes }], pocketDepth, baseZ, basePos, baseNrm);
      } else {
        extrudeShapesToArrays([{ outer: outerLoop, holes }], 0, baseZ, basePos, baseNrm);
      }
    }

    meshes.base = finalizeMesh(basePos, baseNrm);
  }

  // ---------- Exporters: Binary STL, Multi-Color 3MF, and 2D DXF ----------
  function exportBinarySTL(partsList, filename) {
    let totalTris = 0;
    for (const p of partsList) totalTris += p.mesh.triangles;
    const buffer = new ArrayBuffer(84 + totalTris * 50);
    const view = new DataView(buffer);
    const hdr = "Quan.NG Image-to-3D Studio - Watertight Binary STL (mm)";
    for (let i = 0; i < Math.min(80, hdr.length); i++) view.setUint8(i, hdr.charCodeAt(i));
    view.setUint32(80, totalTris, true);

    let off = 84;
    for (const part of partsList) {
      const pos = part.mesh.positions;
      const nrm = part.mesh.normals;
      const dz = part.offsetZ || 0;
      for (let i = 0; i < pos.length; i += 9) {
        view.setFloat32(off, nrm[i], true);
        view.setFloat32(off + 4, nrm[i + 1], true);
        view.setFloat32(off + 8, nrm[i + 2], true);
        view.setFloat32(off + 12, pos[i], true);
        view.setFloat32(off + 16, pos[i + 1], true);
        view.setFloat32(off + 20, pos[i + 2] + dz, true);
        view.setFloat32(off + 24, pos[i + 3], true);
        view.setFloat32(off + 28, pos[i + 4], true);
        view.setFloat32(off + 32, pos[i + 5] + dz, true);
        view.setFloat32(off + 36, pos[i + 6], true);
        view.setFloat32(off + 40, pos[i + 7], true);
        view.setFloat32(off + 44, pos[i + 8] + dz, true);
        view.setUint16(off + 48, 0, true);
        off += 50;
      }
    }
    triggerDownload(new Blob([buffer], { type: "application/octet-stream" }), filename);
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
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
    const entries = [];
    let offset = 0;
    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const dataBytes = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      entries.push({ nameBytes, dataBytes, crc: crc32(dataBytes), offset });
      offset += 30 + nameBytes.length + dataBytes.length;
    }
    const cdStart = offset;
    let cdLen = 0;
    for (const e of entries) cdLen += 46 + e.nameBytes.length;
    const out = new Uint8Array(cdStart + cdLen + 22);
    const dv = new DataView(out.buffer);
    let p = 0;
    for (const e of entries) {
      dv.setUint32(p, 0x04034b50, true); dv.setUint16(p + 4, 20, true);
      dv.setUint32(p + 14, e.crc, true); dv.setUint32(p + 18, e.dataBytes.length, true);
      dv.setUint32(p + 22, e.dataBytes.length, true); dv.setUint16(p + 26, e.nameBytes.length, true);
      p += 30; out.set(e.nameBytes, p); p += e.nameBytes.length;
      out.set(e.dataBytes, p); p += e.dataBytes.length;
    }
    for (const e of entries) {
      dv.setUint32(p, 0x02014b50, true); dv.setUint16(p + 4, 20, true); dv.setUint16(p + 6, 20, true);
      dv.setUint32(p + 16, e.crc, true); dv.setUint32(p + 20, e.dataBytes.length, true);
      dv.setUint32(p + 24, e.dataBytes.length, true); dv.setUint16(p + 28, e.nameBytes.length, true);
      dv.setUint32(p + 42, e.offset, true);
      p += 46; out.set(e.nameBytes, p); p += e.nameBytes.length;
    }
    dv.setUint32(p, 0x06054b50, true); dv.setUint16(p + 8, entries.length, true);
    dv.setUint16(p + 10, entries.length, true); dv.setUint32(p + 12, p - cdStart, true);
    dv.setUint32(p + 16, cdStart, true);
    return out;
  }

  function meshTo3mfXml(id, name, mesh, matIdx) {
    const pos = mesh.positions;
    const vMap = new Map();
    const verts = [];
    const tris = [];
    const addV = (x, y, z) => {
      const rx = Math.round(x * 1000) / 1000;
      const ry = Math.round(y * 1000) / 1000;
      const rz = Math.round(z * 1000) / 1000;
      const k = `${rx},${ry},${rz}`;
      let idx = vMap.get(k);
      if (idx === undefined) {
        idx = verts.length;
        vMap.set(k, idx);
        verts.push(`<vertex x="${rx}" y="${ry}" z="${rz}"/>`);
      }
      return idx;
    };
    for (let i = 0; i < pos.length; i += 9) {
      const v1 = addV(pos[i], pos[i + 1], pos[i + 2]);
      const v2 = addV(pos[i + 3], pos[i + 4], pos[i + 5]);
      const v3 = addV(pos[i + 6], pos[i + 7], pos[i + 8]);
      if (v1 !== v2 && v2 !== v3 && v1 !== v3) {
        tris.push(`<triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" p1="${matIdx}"/>`);
      }
    }
    return `<object id="${id}" name="${name}" type="model"><mesh><vertices>${verts.join("")}</vertices><triangles>${tris.join("")}</triangles></mesh></object>`;
  }

  function exportBambu3MF() {
    const objects = [];
    const items = [];
    const matHex = (hex) => `${hex.toUpperCase()}FF`;
    if (meshes.base) {
      objects.push(meshTo3mfXml(2, "Base_Plate_PETG", meshes.base, 0));
      items.push(`<item objectid="2" transform="1 0 0 0 1 0 0 0 1 128.00 128.00 0"/>`);
    }
    if (meshes.art) {
      objects.push(meshTo3mfXml(3, "Artwork_3D_PETG", meshes.art, 1));
      items.push(`<item objectid="3" transform="1 0 0 0 1 0 0 0 1 128.00 128.00 0"/>`);
    }
    const modelXml =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
      `<metadata name="Application">Quan.NG Image to 3D Print Studio (Bambu Lab A1 PETG)</metadata>` +
      `<resources><basematerials id="1">` +
      `<base name="PETG Base" displaycolor="${matHex(state.colors.base)}"/>` +
      `<base name="PETG Artwork" displaycolor="${matHex(state.colors.art)}"/>` +
      `</basematerials>${objects.join("")}</resources><build>${items.join("")}</build></model>`;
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
    const filename = `quanng-${state.sourceName}-a1.3mf`;
    triggerDownload(new Blob([zipBytes], { type: "model/3mf" }), filename);
  }

  function exportDXF() {
    const lines = [
      "0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC",
      "0", "SECTION", "2", "ENTITIES",
    ];
    for (const sh of scaledShapes) {
      for (const lp of [sh.outer, ...sh.holes]) {
        lines.push("0", "LWPOLYLINE", "8", "CONTOUR", "90", String(lp.length), "70", "1");
        for (const [x, y] of lp) {
          lines.push("10", x.toFixed(4), "20", y.toFixed(4));
        }
      }
    }
    lines.push("0", "ENDSEC", "0", "EOF");
    const filename = `quanng-${state.sourceName}-2d.dxf`;
    triggerDownload(new Blob([lines.join("\n")], { type: "application/dxf" }), filename);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    const statusEl = $("#export-status-msg");
    if (statusEl) {
      statusEl.textContent = `Đã tải ${filename}.`;
      statusEl.hidden = false;
    }
  }

  // ---------- 2D Contour Preview Canvas ----------
  function drawContourPreview() {
    const cv = $("#contour-preview");
    const ctx = cv.getContext("2d");
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f7f4ee";
    ctx.fillRect(0, 0, w, h);

    if (scaledShapes.length === 0) {
      $("#contour-caption").textContent = "Không tìm thấy nét — thử đổi Chế độ tách nét hoặc Ngưỡng!";
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const sh of scaledShapes) {
      for (const [x, y] of sh.outer) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    const pad = 14;
    const scale = Math.min((w - pad * 2) / Math.max(1, maxX - minX), (h - pad * 2) / Math.max(1, maxY - minY));
    const cx = w * 0.5, cy = h * 0.5;
    const mx = (minX + maxX) * 0.5, my = (minY + maxY) * 0.5;

    ctx.fillStyle = "rgba(232, 106, 23, 0.22)";
    ctx.strokeStyle = "#e86a17";
    ctx.lineWidth = 1.6;

    let holeCount = 0;
    for (const sh of scaledShapes) {
      ctx.beginPath();
      sh.outer.forEach(([x, y], idx) => {
        const px = cx + (x - mx) * scale;
        const py = cy - (y - my) * scale;
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath();
      for (const hole of sh.holes) {
        holeCount++;
        hole.forEach(([x, y], idx) => {
          const px = cx + (x - mx) * scale;
          const py = cy - (y - my) * scale;
          if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.closePath();
      }
      ctx.fill("evenodd");
      ctx.stroke();
    }

    $("#contour-caption").textContent = `Đã tách ${scaledShapes.length} khối chính & ${holeCount} lỗ rỗng (vector kín khít).`;
  }

  // ---------- WebGL 3D Viewport + 250×250mm Bambu Lab A1 Bed Grid ----------
  const glCanvas = $("#viewport-3d");
  const gl = glCanvas.getContext("webgl", { antialias: true, alpha: true });
  let glProg = null;
  let glBuffers = { art: null, base: null, bedLines: null, bedPlate: null };

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function uploadMesh(mesh) {
    if (!gl || !mesh || mesh.triangles === 0) return null;
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
    return { posBuf, normBuf, count: mesh.positions.length / 3 };
  }

  function initWebGL() {
    if (!gl) return;
    const vs = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      uniform mat4 uMVP;
      uniform vec3 uOffset;
      varying vec3 vNorm;
      varying vec3 vPos;
      void main() {
        vec3 wp = aPos + uOffset;
        vPos = wp;
        vNorm = aNorm;
        gl_Position = uMVP * vec4(wp, 1.0);
      }
    `;
    const fs = `
      precision mediump float;
      varying vec3 vNorm;
      varying vec3 vPos;
      uniform vec3 uColor;
      uniform vec3 uEyePos;
      uniform float uAmbient;
      uniform float uFlat;
      uniform float uAlpha;
      void main() {
        if (uFlat > 0.5) {
          gl_FragColor = vec4(uColor, uAlpha);
          return;
        }
        vec3 n = normalize(vNorm);
        vec3 v = normalize(uEyePos - vPos);
        vec3 kDir = normalize(vec3(0.45, -0.55, 0.85));
        vec3 fDir = normalize(vec3(-0.6, 0.45, 0.4));
        float diff = max(dot(n, kDir), 0.0) * 0.72 + max(dot(n, fDir), 0.0) * 0.22;
        vec3 h = normalize(kDir + v);
        float spec = pow(max(dot(n, h), 0.0), 42.0) * 0.22;
        vec3 col = uColor * (uAmbient + diff) + vec3(spec);
        vec3 mapped = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
        gl_FragColor = vec4(pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2)), uAlpha);
      }
    `;
    const comp = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
    glProg = gl.createProgram();
    gl.attachShader(glProg, comp(gl.VERTEX_SHADER, vs));
    gl.attachShader(glProg, comp(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(glProg);
    gl.useProgram(glProg);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Build 250 × 250 mm Bambu Lab A1 build plate grid (10 mm grid spacing)
    const half = MAX_BED_MM * 0.5;
    const gridPos = [], gridNrm = [];
    for (let v = -half; v <= half; v += 25) {
      gridPos.push(-half, v, -0.15, half, v, -0.15);
      gridPos.push(v, -half, -0.15, v, half, -0.15);
      gridNrm.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    }
    const lineBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gridPos), gl.STATIC_DRAW);
    const lineNrm = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineNrm);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gridNrm), gl.STATIC_DRAW);
    glBuffers.bedLines = { posBuf: lineBuf, normBuf: lineNrm, count: gridPos.length / 3 };

    const platePos = new Float32Array([
      -half, -half, -0.35, half, -half, -0.35, half, half, -0.35,
      -half, -half, -0.35, half, half, -0.35, -half, half, -0.35,
    ]);
    const plateNrm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const pBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
    gl.bufferData(gl.ARRAY_BUFFER, platePos, gl.STATIC_DRAW);
    const pnBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pnBuf);
    gl.bufferData(gl.ARRAY_BUFFER, plateNrm, gl.STATIC_DRAW);
    glBuffers.bedPlate = { posBuf: pBuf, normBuf: pnBuf, count: 6 };
  }

  function mat4Mul(a, b) {
    const o = new Float32Array(16);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  function mat4Perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    const xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
    ]);
  }

  function render3D() {
    if (!gl || !glProg) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = glCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (glCanvas.width !== w || glCanvas.height !== h) { glCanvas.width = w; glCanvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const pitch = state.viewMode === "top" ? 1.52 : orbit.pitch;
    const yaw = state.viewMode === "top" ? 0 : orbit.yaw;
    const target = [orbit.tx, orbit.ty, 2 + orbit.tz];
    const eye = [
      target[0] + orbit.dist * Math.cos(pitch) * Math.sin(yaw),
      target[1] - orbit.dist * Math.cos(pitch) * Math.cos(yaw),
      target[2] + orbit.dist * Math.sin(pitch),
    ];
    const proj = mat4Perspective((40 * Math.PI) / 180, w / h, 1, 2400);
    const view = mat4LookAt(eye, target, [0, 0, 1]);
    gl.uniformMatrix4fv(gl.getUniformLocation(glProg, "uMVP"), false, mat4Mul(proj, view));
    gl.uniform3fv(gl.getUniformLocation(glProg, "uEyePos"), eye);
    gl.uniform1f(gl.getUniformLocation(glProg, "uAmbient"), state.env === "day" ? 0.42 : 0.22);

    const aPos = gl.getAttribLocation(glProg, "aPos");
    const aNorm = gl.getAttribLocation(glProg, "aNorm");

    const draw = (buf, colorRgb, offZ, flat = 0, alpha = 1.0, prim = gl.TRIANGLES) => {
      if (!buf) return;
      gl.uniform3fv(gl.getUniformLocation(glProg, "uColor"), colorRgb);
      gl.uniform3fv(gl.getUniformLocation(glProg, "uOffset"), [0, 0, offZ]);
      gl.uniform1f(gl.getUniformLocation(glProg, "uFlat"), flat);
      gl.uniform1f(gl.getUniformLocation(glProg, "uAlpha"), alpha);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.posBuf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.normBuf);
      gl.enableVertexAttribArray(aNorm);
      gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(prim, 0, buf.count);
    };

    if (state.showBed) {
      draw(glBuffers.bedPlate, state.env === "day" ? [0.22, 0.22, 0.24] : [0.14, 0.14, 0.16], 0, 1, 0.14, gl.TRIANGLES);
      draw(glBuffers.bedLines, state.env === "day" ? [0.35, 0.33, 0.30] : [0.55, 0.55, 0.60], 0, 1, 0.38, gl.LINES);
    }

    const explode = state.viewMode === "exploded" ? 14 : 0;
    if (glBuffers.base) draw(glBuffers.base, hexToRgb(state.colors.base), 0, 0, 1.0);
    if (glBuffers.art) draw(glBuffers.art, hexToRgb(state.colors.art), explode, 0, 1.0);
  }

  // ---------- Diagnostics, Specs & Price ----------
  function updateDiagnostics() {
    const parts = [];
    if (meshes.base) parts.push({ label: state.plateMode === "bridge" ? "Cầu nối ẩn" : "Đế lót", mesh: meshes.base });
    if (meshes.art) parts.push({ label: "Họa tiết 3D", mesh: meshes.art });

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;
    let totVol = 0, totG = 0, totTri = 0;
    for (const p of parts) {
      const b = p.mesh.bounds;
      if (isFinite(b.minX)) {
        minX = Math.min(minX, b.minX); maxX = Math.max(maxX, b.maxX);
        minY = Math.min(minY, b.minY); maxY = Math.max(maxY, b.maxY);
        maxZ = Math.max(maxZ, b.maxZ);
      }
      totVol += p.mesh.volumeCm3;
      totG += p.mesh.petgGrams;
      totTri += p.mesh.triangles;
    }

    const dimX = isFinite(minX) ? Math.round(maxX - minX) : 0;
    const dimY = isFinite(minY) ? Math.round(maxY - minY) : 0;
    const dimZ = maxZ.toFixed(1);
    const fitsBed = dimX <= MAX_BED_MM && dimY <= MAX_BED_MM && maxZ <= MAX_BED_MM;

    $("#assembled-size-readout").textContent = `Kích thước in: ${dimX} × ${dimY} × ${dimZ} mm (Bàn A1: 250 × 250 mm)`;
    const badge = $("#header-bed-badge");
    badge.textContent = fitsBed ? `Bambu Lab A1 · ${dimX}×${dimY} mm ✓` : `Vượt 250 mm!`;
    badge.classList.toggle("warn", !fitsBed);

    const checks = [
      {
        ok: fitsBed && dimX > 0,
        text: fitsBed
          ? `Kích thước ${dimX} × ${dimY} × ${dimZ} mm — vừa chuẩn khuôn khổ 250 × 250 mm của Bambu Lab A1.`
          : `Kích thước vượt giới hạn 250 mm.`,
      },
      {
        ok: true,
        text: `Mặt đáy phẳng tuyệt đối Z = 0, không bị ngược chữ, in PETG 0% support.`,
      },
      {
        ok: state.plateMode !== "none" || scaledShapes.length <= 1,
        text:
          state.plateMode !== "none" || scaledShapes.length <= 1
            ? `Các nét đã liên kết thành 1 khối vững chắc (tổng ${scaledShapes.length} khối nét).`
            : `Ảnh có ${scaledShapes.length} nét rời — nên bật Đế bo góc / Đế tròn hoặc Cầu nối ẩn 1.2mm để in liền 1 khối.`,
      },
    ];
    if (state.magnetPocket) {
      checks.push({
        ok: state.plateThick >= 2.6,
        text:
          state.plateThick >= 2.6
            ? `Hốc nam châm mặt sau Ø 10.2 × 2.2 mm (đã cộng dung sai +0.2 mm cho nam châm Ø 10 mm).`
            : `Độ dày đế ${state.plateThick.toFixed(1)} mm hơi mỏng cho hốc nam châm (tăng Đế lót >= 2.6 mm).`,
      });
    }

    $("#print-checks-list").innerHTML = checks
      .map((c) => `<li class="check-item"><span class="check-icon ${c.ok ? "ok" : "warn"}">${c.ok ? "✓" : "!"}</span><span>${c.text}</span></li>`)
      .join("");

    $("#specs-tbody").innerHTML =
      parts
        .map(
          (p) => `<tr><td>${p.label}</td><td>${p.mesh.volumeCm3.toFixed(1)} cm³</td><td>${p.mesh.petgGrams.toFixed(1)} g</td><td>${p.mesh.triangles.toLocaleString("en-US")}</td></tr>`
        )
        .join("") +
      `<tr class="total-row"><td>Tổng</td><td>${totVol.toFixed(1)} cm³</td><td>${totG.toFixed(1)} g</td><td>${totTri.toLocaleString("en-US")}</td></tr>`;

    const gDisp = Number(totG.toFixed(1));
    const vnd = Math.round(gDisp * PETG_PRICE_PER_GRAM);
    const fmt = (n) => `${n.toLocaleString("vi-VN")} đ`;
    $("#price-estimate-total").textContent = fmt(vnd);
    $("#price-estimate-sub").textContent = `${gDisp.toFixed(1)} g × 2.600đ/g (${parts
      .map((p) => `${p.label}: ${fmt(Math.round(Number(p.mesh.petgGrams.toFixed(1)) * PETG_PRICE_PER_GRAM))}`)
      .join(" · ")})`;

    const quoteLink = $("#btn-order-quote");
    if (quoteLink) {
      quoteLink.dataset.quoteText = [
        "Chào Quan.NG, mình muốn đặt in 3D từ ảnh (Image to 3D · Bambu Lab A1 · PETG):",
        `- Mẫu: ${state.sourceName}`,
        `- Kích thước: ${dimX} x ${dimY} x ${dimZ} mm`,
        `- Kiểu đế: ${state.plateMode} (dày ${state.plateThick}mm)${state.keychainHole ? " · Có lỗ móc khóa" : ""}${state.magnetPocket ? " · Có hốc nam châm Ø10.2mm" : ""}`,
        `- Màu nhựa PETG: Họa tiết ${state.colors.art}, Đế ${state.colors.base}`,
        `- Ước tính PETG: ~${gDisp.toFixed(1)} g · Giá dự toán (2.600đ/g): ${fmt(vnd)}`,
      ].join("\n");
    }
  }

  function rebuild3DOnly() {
    build3DMeshes();
    if (gl) {
      glBuffers.art = uploadMesh(meshes.art);
      glBuffers.base = uploadMesh(meshes.base);
    }
    drawContourPreview();
    updateDiagnostics();
    render3D();
  }

  function extractAndRebuild() {
    extractedShapes = extractNormalizedShapes();
    rebuild3DOnly();
  }

  function syncControlsFromState() {
    $("#ctrl-threshold").value = state.threshold;
    $("#val-threshold").textContent = `${state.threshold}%`;
    $("#ctrl-smooth").value = state.smooth;
    $("#val-smooth").textContent = state.smooth.toFixed(1);
    $("#ctrl-lockAspect").checked = state.lockAspect;
    $("#ctrl-widthMm").value = state.widthMm;
    $("#val-widthMm").textContent = `${state.widthMm} mm`;
    $("#ctrl-heightMm").value = state.heightMm;
    $("#val-heightMm").textContent = `${state.heightMm} mm`;
    $("#ctrl-extrudeMm").value = state.extrudeMm;
    $("#val-extrudeMm").textContent = `${state.extrudeMm.toFixed(1)} mm`;
    $("#ctrl-plateThick").value = state.plateThick;
    $("#val-plateThick").textContent = `${state.plateThick.toFixed(1)} mm`;
    $("#ctrl-platePad").value = state.platePad;
    $("#val-platePad").textContent = `${state.platePad.toFixed(1)} mm`;
    $("#plate-sliders").hidden = state.plateMode === "none" || state.plateMode === "bridge";
    $("#ctrl-keychainHole").checked = state.keychainHole;
    $("#ctrl-magnetPocket").checked = state.magnetPocket;
    $$("#mode-grid .chip").forEach((b) => b.classList.toggle("active", b.dataset.mode === state.mode));
    $$("#plate-mode-grid .chip").forEach((b) => b.classList.toggle("active", b.dataset.plate === state.plateMode));
  }

  function initSwatches() {
    $$(".swatch-row").forEach((row) => {
      const target = row.dataset.target;
      row.innerHTML = SWATCHES.map(
        (hex) => `<button class="swatch-btn ${state.colors[target] === hex ? "active" : ""}" data-hex="${hex}" style="background:${hex};" type="button"></button>`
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
    ["art", "base"].forEach((t) => {
      $(`#color-${t}`).addEventListener("input", (e) => { state.colors[t] = e.target.value; render3D(); });
    });
  }

  function bindEvents() {
    const drop = $("#upload-dropzone");
    const fileInput = $("#file-input");
    drop.addEventListener("click", () => fileInput.click());
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") fileInput.click(); });
    fileInput.addEventListener("change", (e) => { if (e.target.files[0]) loadUploadedFile(e.target.files[0]); });
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("dragover"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("dragover"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("dragover");
      if (e.dataTransfer.files[0]) loadUploadedFile(e.dataTransfer.files[0]);
    });

    $("#sample-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      $$("#sample-grid .chip").forEach((b) => b.classList.toggle("active", b === btn));
      drawSampleToSource(btn.dataset.sample);
    });

    $("#mode-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.mode = btn.dataset.mode;
      syncControlsFromState();
      extractAndRebuild();
    });

    $("#ctrl-threshold").addEventListener("input", (e) => {
      state.threshold = Number(e.target.value);
      syncControlsFromState();
      extractAndRebuild();
    });
    $("#ctrl-smooth").addEventListener("input", (e) => {
      state.smooth = parseFloat(e.target.value);
      syncControlsFromState();
      extractAndRebuild();
    });

    $("#ctrl-lockAspect").addEventListener("change", (e) => {
      state.lockAspect = e.target.checked;
      if (state.lockAspect) {
        state.heightMm = Math.max(15, Math.min(MAX_BED_MM, Math.round(state.widthMm / state.aspect)));
        syncControlsFromState();
        rebuild3DOnly();
      }
    });

    $("#ctrl-widthMm").addEventListener("input", (e) => {
      state.widthMm = Math.min(MAX_BED_MM, Math.max(15, Number(e.target.value)));
      if (state.lockAspect) {
        const h = Math.round(state.widthMm / state.aspect);
        if (h > MAX_BED_MM) {
          state.heightMm = MAX_BED_MM;
          state.widthMm = Math.max(15, Math.round(MAX_BED_MM * state.aspect));
        } else {
          state.heightMm = Math.max(15, h);
        }
      }
      syncControlsFromState();
      rebuild3DOnly();
    });

    $("#ctrl-heightMm").addEventListener("input", (e) => {
      state.heightMm = Math.min(MAX_BED_MM, Math.max(15, Number(e.target.value)));
      if (state.lockAspect) {
        const w = Math.round(state.heightMm * state.aspect);
        if (w > MAX_BED_MM) {
          state.widthMm = MAX_BED_MM;
          state.heightMm = Math.max(15, Math.round(MAX_BED_MM / state.aspect));
        } else {
          state.widthMm = Math.max(15, w);
        }
      }
      syncControlsFromState();
      rebuild3DOnly();
    });

    const bind3D = (id, key, parse = parseFloat) => {
      $(`#ctrl-${id}`).addEventListener("input", (e) => {
        state[key] = parse(e.target.value);
        syncControlsFromState();
        rebuild3DOnly();
      });
    };
    bind3D("extrudeMm", "extrudeMm");
    bind3D("plateThick", "plateThick");
    bind3D("platePad", "platePad");

    $("#plate-mode-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.plateMode = btn.dataset.plate;
      syncControlsFromState();
      rebuild3DOnly();
    });

    $("#ctrl-keychainHole").addEventListener("change", (e) => { state.keychainHole = e.target.checked; rebuild3DOnly(); });
    $("#ctrl-magnetPocket").addEventListener("change", (e) => { state.magnetPocket = e.target.checked; rebuild3DOnly(); });

    $$(".view-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".view-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.viewMode = btn.dataset.view;
        render3D();
      });
    });

    $("#ctrl-showBed").addEventListener("change", (e) => { state.showBed = e.target.checked; render3D(); });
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

    // Orbit, Free X/Y/Z Pan (Right-drag / Middle-drag / Shift+Left-drag / WASD+QE) & Close-Up Zoom
    let dragMode = "none", lx = 0, ly = 0;
    glCanvas.addEventListener("contextmenu", (e) => e.preventDefault());
    glCanvas.addEventListener("pointerdown", (e) => {
      dragMode = e.button === 2 || e.button === 1 || e.shiftKey ? "pan" : "orbit";
      lx = e.clientX; ly = e.clientY;
      glCanvas.setPointerCapture(e.pointerId);
    });
    glCanvas.addEventListener("pointermove", (e) => {
      if (dragMode === "none") return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      if (dragMode === "pan") {
        const panScale = orbit.dist * 0.0014;
        const rightX = Math.cos(orbit.yaw), rightY = Math.sin(orbit.yaw);
        const upX = -Math.sin(orbit.pitch) * Math.sin(orbit.yaw);
        const upY = Math.sin(orbit.pitch) * Math.cos(orbit.yaw);
        const upZ = Math.cos(orbit.pitch);
        orbit.tx += (-dx * rightX + dy * upX) * panScale;
        orbit.ty += (-dx * rightY + dy * upY) * panScale;
        orbit.tz += (dy * upZ) * panScale;
      } else {
        orbit.yaw += dx * 0.008;
        orbit.pitch = Math.max(-1.45, Math.min(1.52, orbit.pitch + dy * 0.008));
        if (state.viewMode === "top") state.viewMode = "assembled";
      }
      render3D();
    });
    glCanvas.addEventListener("pointerup", () => { dragMode = "none"; });
    glCanvas.addEventListener("dblclick", () => {
      orbit.tx = 0; orbit.ty = 0; orbit.tz = 0;
      orbit.yaw = 0.38; orbit.pitch = 0.72; orbit.dist = 270;
      render3D();
    });
    glCanvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      orbit.dist = Math.max(40, Math.min(900, orbit.dist + e.deltaY * 0.35));
      render3D();
    }, { passive: false });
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

    // Export buttons
    $("#btn-export-3mf").addEventListener("click", () => exportBambu3MF());
    $("#btn-export-stl").addEventListener("click", () => {
      const parts = [];
      if (meshes.base) parts.push({ mesh: meshes.base, offsetZ: 0 });
      if (meshes.art) parts.push({ mesh: meshes.art, offsetZ: 0 });
      exportBinarySTL(parts, `quanng-${state.sourceName}-a1.stl`);
    });
    $("#btn-export-stl-split").addEventListener("click", () => {
      const jobs = [];
      if (meshes.base) jobs.push({ parts: [{ mesh: meshes.base, offsetZ: 0 }], name: `quanng-${state.sourceName}-base.stl` });
      if (meshes.art) jobs.push({ parts: [{ mesh: meshes.art, offsetZ: 0 }], name: `quanng-${state.sourceName}-art.stl` });
      jobs.forEach((j, i) => setTimeout(() => exportBinarySTL(j.parts, j.name), i * 280));
    });
    $("#btn-export-dxf").addEventListener("click", () => exportDXF());

    $("#btn-order-quote").addEventListener("click", async () => {
      const text = $("#btn-order-quote").dataset.quoteText || "";
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        const s = $("#export-status-msg");
        s.textContent = "Đã copy thông số — dán vào Zalo 0379003810 để nhận báo giá nhé!";
        s.hidden = false;
      } catch {
        // Ignore clipboard errors
      }
    });
  }

  // Boot
  initWebGL();
  initSwatches();
  syncControlsFromState();
  bindEvents();
  drawSampleToSource("calligraphy");
})();

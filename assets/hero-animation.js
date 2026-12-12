/*!
       * Supervity AI Office hero (v5). three.js r170.
       * Scroll walks you down the aisle of a manufacturer's finance office. Empty chairs are AI Employees:
       * the AI line lights them bench by bench, people approve the exceptions, and the headline lands on the
       * navy brand wall where the line runs into the call to action.
       */
      import * as THREE from "three";
      import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
      import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
      import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
      import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
      import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
      import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
      import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
      import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

      (function boot() {
        const root = document.getElementById("sv-office");
        const host = document.getElementById("sv-canvas");
        if (!root || !host) return;

        /* ---------- brand palette ---------- */
        const C = {
          navy: 0x141a42,
          blue: 0x5567e5,
          arch: 0x344da8,
          terra: 0xbe7650,
          green: 0x779d72,
          ivory: 0xf1ede5,
          wall: 0xf5f1e9,
          surface: 0xdddcd7,
          mat: 0xdce3f8,
          grey: 0x9a9890,
        };
        const qs = new URLSearchParams(location.search);
        const small =
          matchMedia("(max-width: 820px)").matches ||
          /Mobi|Android/i.test(navigator.userAgent);
        const HQ = qs.get("q") ? qs.get("q") !== "low" : !small;
        const reduceMotion = matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        const DEBUG_P = qs.has("svp") ? parseFloat(qs.get("svp")) : null;

        /* camera: [progress, position, look target] */
        const KEYS = [
          [0.0, [0, 1.62, 5.6], [0, 1.0, -11]], // inside, head of the aisle
          [0.1, [0, 1.6, 3.8], [-0.8, 0.95, -8]],
          [0.2, [-0.4, 1.6, 1.4], [-4.4, 0.9, -3.0]], // turn to the left bench
          [0.33, [-0.5, 1.64, 0.9], [-4.6, 0.88, -3.3]], // stop: read the left AI Employees
          [0.47, [-0.55, 1.58, 0.8], [-5.2, 0.95, -2.0]], // AP lead approves the exception
          [0.58, [0.4, 1.6, 1.4], [4.4, 0.9, -3.0]], // turn to the right bench
          [0.69, [0.5, 1.64, 0.9], [4.6, 0.88, -3.3]], // stop: read the right AI Employees
          [0.82, [0.55, 1.58, 0.8], [5.2, 0.95, -2.0]], // controller signs off
          [0.92, [0, 1.58, -0.6], [0, 1.5, -11.4]],
          [1.0, [0, 1.6, -3.4], [0, 1.72, -11.4]], // finale: the brand wall
        ];
        const KEYS_MOB = [
          [0.0, [0, 1.94, 5.85], [0, 0.84, -5.8]], // wide angled view showing both benches on portrait
          [0.1, [0, 1.84, 3.9], [-0.4, 0.85, -4.6]],
          [0.2, [0.25, 1.78, 1.6], [-3.9, 0.86, -2.8]], // turn across aisle to left bench
          [0.33, [0.25, 1.76, 1.1], [-3.95, 0.85, -3.2]],
          [0.47, [0.15, 1.7, 0.85], [-4.8, 0.92, -1.9]],
          [0.58, [-0.25, 1.78, 1.6], [3.9, 0.86, -2.8]], // turn across aisle to right bench
          [0.69, [-0.25, 1.76, 1.1], [3.95, 0.85, -3.2]],
          [0.82, [-0.15, 1.7, 0.85], [4.8, 0.92, -1.9]],
          [0.92, [0, 1.66, -0.3], [0, 1.45, -11.4]],
          [1.0, [0, 1.65, -2.2], [0, 1.65, -11.4]], // finale: full brand wall in portrait
        ];
        const HOLDS = [0, 0.33, 0.47, 0.69, 0.82, 1];
        const LENS_SHIFT = 0.19;

        /* ---------- renderer ---------- */
        let renderer;
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: !HQ,
            powerPreference: "high-performance",
            stencil: false,
          });
        } catch (e) {
          root.classList.add("sv-nogl");
          return;
        }
        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, HQ ? 1.5 : 1.25),
        );
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.NeutralToneMapping;
        renderer.toneMappingExposure = 0.9;
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(C.ivory);
        scene.fog = new THREE.Fog(0xede7dc, 26, 95);
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(
          new RoomEnvironment(),
          0.04,
        ).texture;
        scene.environmentIntensity = 0.36;
        const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 140);

        /* ---------- helpers ---------- */
        const anis = renderer.capabilities.getMaxAnisotropy();
        const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
        const smooth = (a, b, x) => {
          const t = clamp((x - a) / (b - a), 0, 1);
          return t * t * (3 - 2 * t);
        };
        const ease = (t) =>
          t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const rnd = (seed) => {
          let s = seed;
          return () => (s = (s * 16807) % 2147483647) / 2147483647;
        };
        function canvasTex(w, h, draw, srgb = true, repeat) {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          draw(c.getContext("2d"), w, h);
          const t = new THREE.CanvasTexture(c);
          if (srgb) t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = anis;
          if (repeat) {
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(repeat[0], repeat[1]);
          }
          t.userData.canvas = c;
          return t;
        }
        const M4 = new THREE.Matrix4(),
          Q = new THREE.Quaternion(),
          E = new THREE.Euler(),
          V = new THREE.Vector3(),
          ONE = new THREE.Vector3(1, 1, 1);
        function part(geo, x, y, z, rx = 0, ry = 0, rz = 0) {
          E.set(rx, ry, rz);
          Q.setFromEuler(E);
          V.set(x, y, z);
          M4.compose(V, Q, ONE);
          const g = geo.clone();
          g.applyMatrix4(M4);
          return g.index ? g.toNonIndexed() : g;
        }
        const merge = (parts) => mergeGeometries(parts, false);
        const rbox = (w, h, d, r = 0.012, s = 2) =>
          new RoundedBoxGeometry(
            w,
            h,
            d,
            s,
            Math.min(r, w / 2, h / 2, d / 2) * 0.999,
          );
        const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        function add(
          geo,
          mat,
          x = 0,
          y = 0,
          z = 0,
          ry = 0,
          cast = true,
          receive = true,
          parent = scene,
        ) {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x, y, z);
          m.rotation.y = ry;
          m.castShadow = cast;
          m.receiveShadow = receive;
          parent.add(m);
          return m;
        }
        function rod(a, b, r, mat, parent = scene, seg = 10) {
          const A = new THREE.Vector3(...a),
            B = new THREE.Vector3(...b);
          const m = new THREE.Mesh(
            new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg),
            mat,
          );
          m.position.copy(A).add(B).multiplyScalar(0.5);
          m.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            B.clone().sub(A).normalize(),
          );
          m.castShadow = true;
          parent.add(m);
          return m;
        }
        const radial = (rgba) =>
          canvasTex(128, 128, (g, w) => {
            const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
            gr.addColorStop(0, rgba);
            gr.addColorStop(1, rgba.replace(/[\d.]+\)$/, "0)"));
            g.fillStyle = gr;
            g.fillRect(0, 0, w, w);
          });
        const blobTex = radial("rgba(40,36,48,0.5)"),
          warmTex = radial("rgba(255,214,150,0.9)"),
          glowTex = radial("rgba(85,103,229,0.9)");
        const blobMat = new THREE.MeshBasicMaterial({
          map: blobTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        function blob(x, z, w, d, parent = scene) {
          const m = new THREE.Mesh(blobGeo, blobMat);
          m.position.set(x, 0.003, z);
          m.scale.set(w, 1, d);
          parent.add(m);
          return m;
        }

        /* ---------- materials ---------- */
        const std = (color, roughness = 0.6, o = {}) =>
          new THREE.MeshStandardMaterial(
            Object.assign({ color, roughness }, o),
          );
        const floorMap = canvasTex(
          512,
          512,
          (g, w) => {
            const r = rnd(7),
              s = w / 4;
            for (let i = 0; i < 4; i++)
              for (let j = 0; j < 4; j++) {
                const v = 233 + Math.floor(r() * 4);
                g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
                g.fillRect(i * s, j * s, s, s);
              }
            g.strokeStyle = "rgba(170,160,145,0.35)";
            g.lineWidth = 1.5;
            for (let i = 0; i <= 4; i++) {
              g.beginPath();
              g.moveTo(i * s, 0);
              g.lineTo(i * s, w);
              g.stroke();
              g.beginPath();
              g.moveTo(0, i * s);
              g.lineTo(w, i * s);
              g.stroke();
            }
          },
          true,
          [12, 12],
        );
        const MAT = {
          floor: std(0xffffff, 0.45, { map: floorMap }),
          wall: std(C.wall, 0.92),
          ceiling: std(0xf7f4ee, 0.95),
          white: std(0xf7f5f0, 0.42),
          surface: std(C.surface, 0.7),
          plinth: std(0x3a3e49, 0.55),
          frame: std(C.arch, 0.4, { metalness: 0.35 }),
          glass: new THREE.MeshPhysicalMaterial({
            color: 0xeef2fa,
            roughness: 0.04,
            transparent: true,
            opacity: 0.14,
            envMapIntensity: 1.5,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
          chrome: std(0x2c2f37, 0.3, { metalness: 0.75 }),
          device: std(0x23262e, 0.38, { metalness: 0.35 }),
          alu: std(0xc3c6cd, 0.3, { metalness: 0.85 }),
          keys: std(0xdcdde1, 0.6),
          leaf: std(C.green, 0.8, { flatShading: true }),
          leaf2: std(0x8dae87, 0.8, { flatShading: true }),
          pot: std(0xd8d2c6, 0.6),
          navy: std(C.navy, 0.5),
          wood: std(0xc9b79c, 0.6),
          lamp: std(0xffffff, 0.5, {
            emissive: 0xfff3df,
            emissiveIntensity: 2.2,
          }),
        };
        const screenMat = (tex) =>
          std(0x090b11, 0.12, {
            metalness: 0.2,
            emissive: 0xffffff,
            emissiveMap: tex,
            emissiveIntensity: 0,
          });
        const fades = [];
        function fadeMat(base, from, to) {
          const m = base.clone();
          m.color.set(from);
          const f = { m, a: new THREE.Color(from), b: new THREE.Color(to) };
          fades.push(f);
          return f;
        }
        const setFade = (f, v) => f.m.color.lerpColors(f.a, f.b, v);

        /* ---------- room ---------- */
        const X0 = -10,
          X1 = 10,
          Z0 = -11.5,
          Z1 = 6,
          H = 3.4;
        const floor = add(
          new THREE.PlaneGeometry(20.6, 22),
          MAT.floor,
          0,
          0,
          -0.6,
          0,
          false,
          true,
        );
        floor.rotation.x = -Math.PI / 2;
        floorMap.repeat.set(20.6 / 2.4, 22 / 2.4);
        const ceil = add(
          new THREE.PlaneGeometry(X1 - X0, Z1 - Z0 + 4),
          MAT.ceiling,
          0,
          H,
          (Z0 + Z1 + 4) / 2,
          0,
          true,
          false,
        );
        ceil.rotation.x = Math.PI / 2;
        {
          // recessed ceiling lights
          const pos = [];
          for (let x = -7.5; x <= 7.5; x += 3)
            for (let z = -9.5; z <= 7; z += 2.6) pos.push([x, z]);
          const im = new THREE.InstancedMesh(
            new THREE.PlaneGeometry(1.25, 0.22).rotateX(Math.PI / 2),
            MAT.lamp,
            pos.length,
          );
          pos.forEach((p, i) => {
            M4.makeTranslation(p[0], H - 0.004, p[1]);
            im.setMatrixAt(i, M4);
          });
          scene.add(im);
        }
        // side walls are glazed, looking out over the city
        function glazed(x, inward) {
          const T = 0.3,
            len = Z1 - Z0;
          add(
            box(T, 0.42, len),
            MAT.wall,
            x - (inward * T) / 2,
            0.21,
            (Z0 + Z1) / 2,
          );
          add(
            box(T, 0.34, len),
            MAT.wall,
            x - (inward * T) / 2,
            H - 0.17,
            (Z0 + Z1) / 2,
          );
          const gl = add(
            new THREE.PlaneGeometry(len, 2.64),
            MAT.glass,
            x - inward * 0.12,
            1.74,
            (Z0 + Z1) / 2,
            Math.PI / 2,
            false,
            false,
          );
          gl.renderOrder = 2;
          const fr = [];
          const n = Math.round(len / 1.45);
          for (let k = 0; k <= n; k++) {
            const z = Z0 + (len * k) / n;
            fr.push(
              part(
                box(0.09, 2.64, k % 3 === 0 ? 0.22 : 0.06),
                x - inward * 0.12,
                1.74,
                z,
              ),
            );
          }
          for (const y of [0.44, 2.35, 3.05])
            fr.push(
              part(box(0.09, 0.05, len), x - inward * 0.12, y, (Z0 + Z1) / 2),
            );
          add(merge(fr), MAT.frame, 0, 0, 0, 0, true, false);
        }
        glazed(X0, 1);
        glazed(X1, -1);
        // end wall with the LED screen
        add(box(X1 - X0 + 0.6, H, 0.3), MAT.wall, 0, H / 2, Z0 - 0.15);
        // entrance: glass front with open double doors (behind the camera)
        {
          const fz = Z1,
            gap = 1.3;
          for (const s of [-1, 1]) {
            const xa = s * gap,
              xb = s * (X1 + 0.15),
              mid = (xa + xb) / 2,
              len = Math.abs(xb - xa);
            const gl = add(
              new THREE.PlaneGeometry(len, 3.0),
              MAT.glass,
              mid,
              1.5,
              fz,
              0,
              false,
              false,
            );
            gl.renderOrder = 2;
            const fr = [
              part(box(len, 0.08, 0.1), mid, 0.04, fz),
              part(box(len, 0.1, 0.1), mid, 3.0, fz),
            ];
            for (let k = 0; k <= Math.round(len / 3); k++)
              fr.push(
                part(
                  box(0.03, 3.0, 0.05),
                  xa + (s * (len * k)) / Math.round(len / 3),
                  1.5,
                  fz,
                ),
              );
            add(merge(fr), MAT.frame, 0, 0, 0, 0, true, false);
            const leaf = new THREE.Group();
            leaf.position.set(s * gap, 0, fz);
            leaf.rotation.y = s * -1.48;
            scene.add(leaf);
            add(
              box(1.2, 2.55, 0.04),
              MAT.glass,
              -s * 0.6,
              1.3,
              0,
              0,
              false,
              false,
              leaf,
            ).renderOrder = 2;
            add(
              merge([
                part(box(1.2, 0.04, 0.04), -s * 0.6, 0.06, 0),
                part(box(1.2, 0.04, 0.04), -s * 0.6, 2.57, 0),
                part(box(0.035, 2.55, 0.04), 0, 1.3, 0),
                part(box(0.035, 2.55, 0.04), -s * 1.2, 1.3, 0),
              ]),
              MAT.frame,
              0,
              0,
              0,
              0,
              true,
              false,
              leaf,
            );
            rod(
              [-s * 1.05, 0.9, 0.05],
              [-s * 1.05, 1.3, 0.05],
              0.014,
              MAT.alu,
              leaf,
            );
          }
          add(box(2 * gap + 0.2, 0.08, 0.08), MAT.frame, 0, 2.62, fz);
          add(box(2 * (X1 + 0.15), 0.4, 0.3), MAT.wall, 0, H - 0.2, fz);
        }
        // light blue mats under both benches
        for (const s of [-1, 1])
          add(
            rbox(7.2, 0.012, 7.4, 0.004),
            std(C.mat, 1),
            s * 4.6,
            0.006,
            -3.2,
            0,
            false,
            true,
          );

        /* ---------- the city outside (light: a few instanced draws) ---------- */
        {
          const ground = add(
            new THREE.PlaneGeometry(260, 260),
            std(0x8e8c88, 0.95),
            0,
            -14,
            -10,
            0,
            false,
            false,
          );
          ground.rotation.x = -Math.PI / 2;
          const facade = canvasTex(
            64,
            128,
            (g, w, h) => {
              g.fillStyle = "#E6DCC9";
              g.fillRect(0, 0, w, h);
              for (let y = 6; y < h - 4; y += 16)
                for (let x = 5; x < w - 4; x += 15) {
                  g.fillStyle = (x * y) % 7 < 4 ? "#F3C982" : "#55607A";
                  g.fillRect(x, y, 10, 9);
                }
            },
            true,
          );
          facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
          const mats = [
            std(0xffffff, 0.8, { map: facade }),
            std(0xffffff, 0.8, { map: facade }),
            std(0xe3dacb, 0.9),
            std(0xe3dacb, 0.9),
            std(0xffffff, 0.8, { map: facade }),
            std(0xffffff, 0.8, { map: facade }),
          ];
          const tints = [
            0xffffff, 0xffffff, 0xf1d9c9, 0xe0e8d9, 0xdce1f2, 0xffffff,
          ];
          const r = rnd(42),
            spots = [];
          for (let gx = -6; gx <= 6; gx++)
            for (let gz = -6; gz <= 4; gz++) {
              const x = gx * 13 + (r() - 0.5) * 2,
                z = gz * 13 - 8 + (r() - 0.5) * 2;
              if (Math.abs(x) < 17 && z > -24 && z < 14) continue; // our own building
              if (small && r() < 0.45) continue;
              spots.push([x, z]);
            }
          const im = new THREE.InstancedMesh(
            new THREE.BoxGeometry(1, 1, 1),
            mats,
            spots.length,
          );
          const col = new THREE.Color();
          spots.forEach(([x, z], i) => {
            const h = 6 + r() * 16,
              w = 7 + r() * 3,
              d = 7 + r() * 3;
            M4.compose(
              V.set(x, -14 + h / 2, z),
              Q.identity(),
              new THREE.Vector3(w, h, d),
            );
            im.setMatrixAt(i, M4);
            im.setColorAt(i, col.set(tints[Math.floor(r() * tints.length)]));
          });
          scene.add(im);
          const trees = new THREE.InstancedMesh(
            new THREE.IcosahedronGeometry(1, 1),
            MAT.leaf,
            small ? 40 : 110,
          );
          for (let i = 0; i < trees.count; i++) {
            const s = 1.2 + r() * 0.8;
            let x, z;
            do {
              x = (r() - 0.5) * 150;
              z = (r() - 0.5) * 130 - 10;
            } while (Math.abs(x) < 15 && z > -26 && z < 16);
            x = Math.round(x / 13) * 13 + 6.5; // trees line the streets
            M4.compose(
              V.set(x, -14 + s * 1.6, z),
              Q.identity(),
              new THREE.Vector3(s, s * 1.15, s),
            );
            trees.setMatrixAt(i, M4);
          }
          scene.add(trees);
          // manufacturing district beyond the city: sawtooth-roof plants, a warehouse, trucks
          const fac = std(0xe2dbcd, 0.85),
            roof = std(0xcfc8ba, 0.8),
            dark = std(0x5e6472, 0.7);
          const prism = new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(
            Math.PI / 2,
          );
          for (const [fx, fz, n] of [
            [-46, -44, 6],
            [-70, -26, 5],
            [52, -52, 5],
          ]) {
            add(box(n * 6, 7, 26), fac, fx, -14 + 3.5, fz, 0, false, false);
            const tooth = new THREE.InstancedMesh(prism, roof, n);
            for (let k = 0; k < n; k++) {
              M4.compose(
                V.set(fx - n * 3 + 3 + k * 6, -14 + 8.2, fz),
                Q.identity(),
                new THREE.Vector3(3.2, 2.4, 26),
              );
              tooth.setMatrixAt(k, M4);
            }
            scene.add(tooth);
            add(
              new THREE.CylinderGeometry(0.9, 1.1, 16, 16),
              fac,
              fx + n * 3 - 2,
              -14 + 8,
              fz - 9,
              0,
              false,
              false,
            );
          }
          add(
            box(34, 9, 18),
            std(0xd9d2c3, 0.85),
            -38,
            -14 + 4.5,
            -78,
            0,
            false,
            false,
          );
          for (let k = 0; k < 4; k++) {
            add(
              box(2.4, 2.6, 7),
              std([0xffffff, 0xbe7650, 0x344da8, 0xffffff][k], 0.6),
              -48 + k * 6,
              -14 + 1.6,
              -66,
              0,
              false,
              false,
            );
            add(
              box(2.4, 2.2, 2),
              dark,
              -48 + k * 6,
              -14 + 1.4,
              -61.8,
              0,
              false,
              false,
            );
          }
        }

        /* ---------- furniture geometry ---------- */
        const GEO = {};
        {
          const metal = [],
            fab = [];
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2;
            metal.push(
              part(
                rbox(0.32, 0.035, 0.05, 0.012),
                Math.cos(a) * 0.16,
                0.08,
                Math.sin(a) * 0.16,
                0,
                -a,
                0,
              ),
            );
            metal.push(
              part(
                new THREE.SphereGeometry(0.028, 12, 8),
                Math.cos(a) * 0.31,
                0.03,
                Math.sin(a) * 0.31,
              ),
            );
          }
          metal.push(
            part(new THREE.CylinderGeometry(0.05, 0.06, 0.07, 20), 0, 0.09, 0),
            part(
              new THREE.CylinderGeometry(0.024, 0.024, 0.32, 16),
              0,
              0.27,
              0,
            ),
            part(box(0.3, 0.03, 0.3), 0, 0.43, 0),
            part(box(0.05, 0.42, 0.03), 0, 0.64, 0.25, -0.1, 0, 0),
          );
          for (const s of [-1, 1]) {
            metal.push(part(box(0.03, 0.22, 0.04), s * 0.265, 0.56, 0.02));
            fab.push(part(rbox(0.06, 0.035, 0.25, 0.015), s * 0.265, 0.685, 0));
          }
          fab.push(
            part(rbox(0.5, 0.08, 0.48, 0.035, 3), 0, 0.48, 0),
            part(rbox(0.48, 0.56, 0.06, 0.03, 3), 0, 0.88, 0.28, 0.12, 0, 0),
          );
          GEO.chairMetal = merge(metal);
          GEO.chairFab = merge(fab);
          GEO.desk = merge([
            part(rbox(1.6, 0.035, 0.8, 0.008), 0, 0.735, 0),
            part(box(0.035, 0.72, 0.72), -0.76, 0.36, 0),
            part(box(0.035, 0.72, 0.72), 0.76, 0.36, 0),
          ]);
          GEO.lapBase = merge([
            part(rbox(0.34, 0.016, 0.24, 0.007), 0, 0.76, 0),
            part(box(0.27, 0.002, 0.1), 0, 0.769, -0.035),
          ]);
          GEO.lapLid = rbox(0.34, 0.23, 0.008, 0.005).translate(0, 0.115, 0);
          GEO.lapScreen = new THREE.PlaneGeometry(0.31, 0.196).translate(
            0,
            0.117,
            0.0045,
          );
          GEO.sheet = box(0.21, 0.0025, 0.297);
        }
        function chair(x, z, ry, fab) {
          const g = new THREE.Group();
          g.position.set(x, 0, z);
          g.rotation.y = ry;
          scene.add(g);
          blob(0, 0, 0.95, 0.95, g);
          add(GEO.chairMetal, MAT.chrome, 0, 0, 0, 0, true, true, g);
          add(GEO.chairFab, fab, 0, 0, 0, 0, true, true, g);
        }
        const lapUI = canvasTex(512, 320, (g, w) => {
          g.fillStyle = "#F7F5F0";
          g.fillRect(0, 0, w, 320);
          g.fillStyle = "#141A42";
          g.fillRect(0, 0, w, 34);
          g.fillStyle = "rgba(255,255,255,.8)";
          g.font = "600 15px sans-serif";
          g.fillText("Invoices", 16, 22);
          for (let i = 0; i < 6; i++) {
            const y = 48 + i * 44;
            g.fillStyle = "#FFFFFF";
            g.fillRect(14, y, w - 28, 36);
            g.fillStyle = "#CFCBC2";
            g.fillRect(26, y + 11, 120 + ((i * 41) % 80), 6);
            g.fillStyle = "#E4E0D8";
            g.fillRect(26, y + 22, 80, 5);
            g.fillStyle = ["#779D72", "#5567E5", "#BE7650"][i % 3];
            g.beginPath();
            g.roundRect(w - 110, y + 10, 84, 16, 8);
            g.fill();
          }
        });
        const paperTex = canvasTex(128, 180, (g, w, h) => {
          g.fillStyle = "#FBFAF7";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#141A42";
          g.fillRect(12, 12, 40, 8);
          g.fillStyle = "#C9C6BE";
          for (let i = 0; i < 9; i++)
            g.fillRect(12, 34 + i * 13, i % 3 === 2 ? 60 : 100, 4);
        });
        const paperMat = std(0xffffff, 0.9, { map: paperTex }),
          paperEdge = std(0xf4f2ec, 0.9);
        const sheetMats = [
          paperEdge,
          paperEdge,
          paperMat,
          paperEdge,
          paperEdge,
          paperEdge,
        ];

        /* ---------- desks: both benches ---------- */
        const ACC = [
          C.blue,
          C.terra,
          C.green,
          C.arch,
          C.navy,
          C.terra,
          C.blue,
          C.green,
          C.arch,
          C.terra,
          C.green,
          C.blue,
        ];
        const TINT = {
          [C.blue]: 0xd6dcf9,
          [C.terra]: 0xf1dccd,
          [C.green]: 0xdce7d8,
          [C.arch]: 0xd3daf0,
          [C.navy]: 0xd6d8e2,
        };
        const desks = [];
        const ROWS = [-1.6, -5.0],
          XS = [2.3, 3.95, 5.6],
          FRONT = 2.0;
        function workDesk(x, z, i) {
          const g = new THREE.Group();
          g.position.set(x, 0, z);
          scene.add(g);
          add(GEO.desk, MAT.white, 0, 0, 0, 0, true, true, g);
          blob(0, 0, 2.0, 1.15, g);
          const acc = ACC[i % ACC.length];
          const divider = fadeMat(MAT.surface, C.surface, TINT[acc]);
          add(
            rbox(1.56, 0.34, 0.03, 0.012),
            divider.m,
            0,
            0.92,
            -0.385,
            0,
            true,
            true,
            g,
          );
          add(
            box(1.48, 0.34, 0.018),
            MAT.surface,
            0,
            0.52,
            -0.37,
            0,
            true,
            true,
            g,
          );
          const lap = new THREE.Group();
          lap.position.set(0, 0, -0.06);
          g.add(lap);
          add(GEO.lapBase, MAT.alu, 0, 0, 0, 0, true, true, lap);
          const hinge = new THREE.Group();
          hinge.position.set(0, 0.768, -0.118);
          hinge.rotation.x = -0.28;
          lap.add(hinge);
          add(GEO.lapLid, MAT.alu, 0, 0, 0, 0, true, true, hinge);
          const scrM = screenMat(lapUI);
          add(GEO.lapScreen, scrM, 0, 0, 0, 0, false, false, hinge);
          const ripM = new THREE.MeshBasicMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          add(
            new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2),
            ripM,
            0,
            0.756,
            -0.02,
            0,
            false,
            false,
            g,
          );
          // lamp
          const lampM = std(0xedeae4, 0.4, {
            emissive: 0xffd9a0,
            emissiveIntensity: 0,
            side: THREE.DoubleSide,
          });
          add(
            new THREE.CylinderGeometry(0.07, 0.075, 0.02, 28),
            MAT.device,
            -0.62,
            0.762,
            -0.25,
            0,
            true,
            true,
            g,
          );
          rod([-0.62, 0.77, -0.25], [-0.6, 1.12, -0.16], 0.008, MAT.device, g);
          rod([-0.6, 1.12, -0.16], [-0.45, 1.16, -0.02], 0.008, MAT.device, g);
          add(
            new THREE.CylinderGeometry(0.03, 0.065, 0.1, 24, 1, true),
            lampM,
            -0.42,
            1.12,
            0,
            0,
            true,
            false,
            g,
          ).rotation.z = -0.5;
          const poolM = new THREE.MeshBasicMaterial({
            map: warmTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          add(
            new THREE.PlaneGeometry(1.1, 0.75).rotateX(-Math.PI / 2),
            poolM,
            -0.25,
            0.7535,
            0.08,
            0,
            false,
            false,
            g,
          );
          // props
          add(
            rbox(0.2, 0.05, 0.18, 0.015),
            MAT.device,
            0.68,
            0.78,
            -0.12,
            -0.25,
            true,
            true,
            g,
          );
          add(
            new THREE.CapsuleGeometry(0.022, 0.13, 4, 10).rotateZ(Math.PI / 2),
            MAT.device,
            0.68,
            0.815,
            -0.17,
            -0.25,
            true,
            true,
            g,
          );
          add(
            new THREE.CylinderGeometry(0.035, 0.035, 0.1, 18),
            MAT.device,
            -0.35,
            0.805,
            -0.3,
            0,
            true,
            true,
            g,
          );
          const mug = fadeMat(MAT.white, 0xedeae4, acc);
          add(
            new THREE.CylinderGeometry(0.042, 0.038, 0.1, 22),
            mug.m,
            -0.5,
            0.805,
            0.18,
            0,
            true,
            true,
            g,
          );
          if (i % 3 === 1) {
            // headset
            const hs = add(
              new THREE.TorusGeometry(0.08, 0.012, 8, 20, Math.PI),
              MAT.device,
              -0.05,
              0.77,
              0.24,
              0,
              true,
              true,
              g,
            );
            hs.rotation.x = -Math.PI / 2;
          }
          if (i % 4 === 2) {
            // small succulent
            add(
              new THREE.CylinderGeometry(0.05, 0.04, 0.08, 18),
              MAT.pot,
              -0.15,
              0.795,
              -0.3,
              0,
              true,
              true,
              g,
            );
            for (let k = 0; k < 5; k++) {
              const l = add(
                new THREE.IcosahedronGeometry(0.035, 0),
                MAT.leaf,
                -0.15 + Math.cos(k * 1.3) * 0.025,
                0.86,
                -0.3 + Math.sin(k * 1.3) * 0.025,
                0,
                true,
                false,
                g,
              );
              l.scale.y = 1.6;
            }
          }
          if (i % 3 === 2)
            add(
              rbox(0.26, 0.06, 0.33, 0.006),
              MAT.surface,
              -0.08,
              0.785,
              0.22,
              0.2,
              true,
              true,
              g,
            ); // letter tray
          const folder = fadeMat(MAT.surface, C.surface, C.navy);
          const fold = add(
            rbox(0.25, 0.03, 0.33, 0.006),
            folder.m,
            0.45,
            0.768,
            -0.2,
            0.08,
            true,
            true,
            g,
          );
          const sheets = [],
            r = rnd(i * 7 + 3);
          for (let k = 0; k < 8; k++) {
            const sm = new THREE.Mesh(GEO.sheet, sheetMats);
            sm.castShadow = sm.receiveShadow = true;
            const p0 = new THREE.Vector3(
                0.42 + (r() - 0.5) * 0.02,
                0.756 + k * 0.006,
                0.14 + (r() - 0.5) * 0.02,
              ),
              r0 = (r() - 0.5) * 0.25;
            sm.position.copy(p0);
            sm.rotation.y = r0;
            g.add(sm);
            sheets.push({ m: sm, p0, r0 });
          }
          const chairF = fadeMat(std(0, 0.95), C.grey, acc);
          chair(x, z + 0.62, Math.sin(x * 3.1 + z * 1.7) * 0.16, chairF.m);
          const front = z === FRONT,
            human = !front && Math.abs(x) === XS[2] && z === ROWS[0];
          // an empty seat is an AI Employee: a soft blue presence pools under its chair when it starts work
          const presM = new THREE.MeshBasicMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          if (!human && !front)
            add(
              new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2),
              presM,
              x,
              0.012,
              z + 0.62,
              0,
              false,
              false,
            );
          const d = {
            x,
            z,
            human,
            front,
            scrM,
            lampM,
            poolM,
            ripM,
            presM,
            sheets,
            fold,
            fades: [divider, mug, folder, chairF],
            v: 0,
          };
          desks.push(d);
          return d;
        }
        let di = 0;
        ROWS.forEach((z) =>
          XS.forEach((ax) => {
            workDesk(-ax, z, di++);
            workDesk(ax, z, di++);
          }),
        );
        // front row: people already at work, so AI Employees and humans visibly share the office
        XS.forEach((ax) => {
          [-ax, ax].forEach((x) => {
            const d = workDesk(x, FRONT, di++);
            d.scrM.emissiveIntensity = 1;
            d.lampM.emissiveIntensity = 1.6;
            d.poolM.opacity = 0.5;
            d.fades.forEach((fd) => setFade(fd, 0.55));
          });
        });

        /* ---------- people: only at the approval desks, seen from behind ---------- */
        {
          const Yv = new THREE.Vector3(0, 1, 0);
          const limb = (p, a, b, r, m) => {
            const A = new THREE.Vector3(...a),
              B = new THREE.Vector3(...b);
            const k = new THREE.Mesh(
              new THREE.CapsuleGeometry(r, A.distanceTo(B), 6, 14),
              m,
            );
            k.position.copy(A).add(B).multiplyScalar(0.5);
            k.quaternion.setFromUnitVectors(Yv, B.clone().sub(A).normalize());
            k.castShadow = true;
            p.add(k);
          };
          const ball = (p, pos, sc, m) => {
            const k = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), m);
            k.position.set(...pos);
            k.scale.set(...sc);
            k.castShadow = true;
            p.add(k);
          };
          const torso = new THREE.LatheGeometry(
            [
              [0.001, -0.02],
              [0.16, -0.01],
              [0.18, 0.05],
              [0.165, 0.22],
              [0.172, 0.3],
              [0.21, 0.4],
              [0.215, 0.45],
              [0.18, 0.505],
              [0.06, 0.53],
            ].map((q) => new THREE.Vector2(q[0], q[1])),
            30,
          );
          function seated(x, z, cfg) {
            const g = new THREE.Group();
            g.position.set(x, 0, z);
            scene.add(g);
            const skin = std(cfg.skin, 0.6),
              hair = std(cfg.hair, 0.7),
              top = std(cfg.top, 0.85),
              pants = std(cfg.pants, 0.85),
              shoe = std(0x23262e, 0.5);
            const hipY = 0.56,
              shY = 1.06,
              hy = shY + 0.19;
            const t = new THREE.Mesh(torso, top);
            t.position.y = hipY;
            t.scale.z = 0.66;
            t.castShadow = true;
            g.add(t);
            ball(g, [0, hipY + 0.01, 0], [0.185, 0.115, 0.135], pants);
            limb(g, [0, shY, 0], [0, shY + 0.07, -0.01], 0.05, skin);
            ball(g, [0, hy, -0.015], [0.09, 0.112, 0.102], skin);
            ball(g, [0, hy + 0.025, 0.012], [0.098, 0.102, 0.106], hair);
            if (cfg.long)
              limb(g, [0, hy, 0.07], [0, hy - 0.24, 0.085], 0.08, hair);
            if (cfg.bun) ball(g, [0, hy + 0.06, 0.1], [0.05, 0.05, 0.05], hair);
            for (const s of [-1, 1]) {
              const hx = s * 0.095;
              limb(
                g,
                [hx, hipY, 0],
                [hx * 1.05, hipY + 0.01, -0.42],
                0.084,
                pants,
              );
              limb(
                g,
                [hx * 1.05, hipY, -0.43],
                [hx * 1.1, 0.1, -0.47],
                0.064,
                pants,
              );
              const sh = new THREE.Mesh(rbox(0.1, 0.07, 0.25, 0.03), shoe);
              sh.position.set(hx * 1.1, 0.04, -0.53);
              g.add(sh);
              const el = [s * 0.235, shY - 0.27, -0.12],
                wr = [s * 0.13, 0.8, -0.5];
              limb(g, [s * 0.19, shY - 0.07, 0], el, 0.058, top);
              limb(g, el, wr, 0.048, top);
              ball(
                g,
                [wr[0], wr[1] - 0.02, wr[2] - 0.03],
                [0.04, 0.03, 0.06],
                skin,
              );
            }
          }
          const P = [
            // the AP lead (left) and the controller (right) approve; the front row works alongside
            [
              -XS[2],
              ROWS[0],
              {
                skin: 0xc9a58a,
                hair: 0x2e2420,
                top: 0xf1eee8,
                pants: 0x2e3343,
                long: true,
              },
            ],
            [
              XS[2],
              ROWS[0],
              {
                skin: 0xa87a5c,
                hair: 0x15110f,
                top: 0x344da8,
                pants: 0x4a4f5e,
              },
            ],
            [
              -XS[0],
              FRONT,
              {
                skin: 0xb98b6c,
                hair: 0x1b1716,
                top: 0x5e6f8f,
                pants: 0xbfb29c,
              },
            ],
            [
              -XS[2],
              FRONT,
              {
                skin: 0xd2ae92,
                hair: 0x4a3324,
                top: 0xbe7650,
                pants: 0x3a3f4e,
                bun: true,
              },
            ],
            [
              XS[0],
              FRONT,
              {
                skin: 0xd9b79c,
                hair: 0x3a2a20,
                top: 0xe9e4da,
                pants: 0x2e3343,
                long: true,
              },
            ],
            [
              XS[1],
              FRONT,
              {
                skin: 0xcfa98c,
                hair: 0x2a211c,
                top: 0x779d72,
                pants: 0xbfb29c,
              },
            ],
          ];
          P.forEach(([x, z, cfg]) => seated(x, z + 0.62, cfg));
        }

        /* ---------- room props ---------- */
        {
          // printer cabinets with small printers, along both glazed walls
          for (const [x, z] of [
            [X0 + 0.45, -3.2],
            [X1 - 0.45, -7.4],
          ]) {
            add(rbox(0.7, 0.74, 1.2, 0.012), MAT.white, x, 0.37, z);
            blob(x, z, 1.1, 1.6);
            add(rbox(0.48, 0.24, 0.52, 0.03), MAT.keys, x, 0.86, z - 0.25);
            add(rbox(0.36, 0.03, 0.4, 0.01), MAT.device, x, 0.995, z - 0.25);
            add(box(0.24, 0.012, 0.3), paperEdge, x + 0.06, 0.8, z - 0.25);
            add(rbox(0.26, 0.06, 0.33, 0.006), MAT.surface, x, 0.77, z + 0.3); // letter tray
            add(box(0.21, 0.03, 0.29), paperMat, x, 0.81, z + 0.3);
          }
          // water cooler
          {
            const x = X1 - 0.5,
              z = 1.6;
            add(rbox(0.34, 1.0, 0.34, 0.03), MAT.white, x, 0.5, z);
            blob(x, z, 0.8, 0.8);
            add(
              new THREE.CylinderGeometry(0.14, 0.14, 0.42, 24),
              std(0xbfd6ee, 0.1, { transparent: true, opacity: 0.6 }),
              x,
              1.22,
              z,
              0,
              false,
              false,
            );
            add(box(0.05, 0.05, 0.05), MAT.navy, x - 0.17, 0.82, z);
          }
          // lockers near the end wall (right) and a pinboard (left)
          for (let k = 0; k < 4; k++) {
            const x = 7.0 + k * 0.52;
            add(
              rbox(0.5, 1.9, 0.5, 0.01),
              std([C.surface, 0xd3daf0, C.surface, 0xf1dccd][k], 0.6),
              x,
              0.95,
              Z0 + 0.26,
            );
            add(box(0.02, 0.18, 0.02), MAT.alu, x + 0.18, 1.05, Z0 + 0.52);
          }
          add(
            rbox(2.0, 1.2, 0.04, 0.01),
            std(0xd7c3a6, 0.95),
            -8.0,
            1.6,
            Z0 + 0.03,
          );
          const nc = [
            0xbe7650, 0x779d72, 0x5567e5, 0xf1dccd, 0xd6dcf9, 0xdce7d8,
          ];
          for (let k = 0; k < 9; k++)
            add(
              box(0.16, 0.16, 0.01),
              std(nc[k % 6], 0.9),
              -8.7 + (k % 3) * 0.65 + (k % 2) * 0.08,
              1.95 - Math.floor(k / 3) * 0.33,
              Z0 + 0.06,
              0,
              false,
              false,
            );
          // a few plants, corners only
          const leafG = new THREE.SphereGeometry(1, 14, 8);
          function plant(x, z, s) {
            blob(x, z, s, s);
            add(
              new THREE.CylinderGeometry(0.24 * s, 0.2 * s, 0.5 * s, 28),
              MAT.pot,
              x,
              0.25 * s,
              z,
            );
            const r = rnd(Math.floor(x * 31 + z * 11 + 3));
            for (let i = 0; i < 16; i++) {
              const a = r() * 6.28,
                h = (0.45 + r() * 0.5) * s,
                m = new THREE.Mesh(leafG, i % 3 ? MAT.leaf : MAT.leaf2);
              m.scale.set(0.04 * s, h, 0.014 * s);
              m.position.set(
                x + Math.cos(a) * 0.08,
                0.5 * s + h * 0.9,
                z + Math.sin(a) * 0.08,
              );
              m.rotation.set((r() - 0.5) * 0.45, a, (r() - 0.5) * 0.45);
              m.castShadow = true;
              scene.add(m);
            }
          }
          plant(X0 + 0.7, Z0 + 0.8, 1.1);
          plant(X1 - 0.75, 4.9, 1.0);
        }

        /* ---------- the finale wall: the AI line's light fills the end wall ---------- */
        const OUTRO = "wash"; // 'wash': blue light rises up the wall from the floor | 'glow': a soft blue glow blooms behind the headline
        const WALL = { y: 1.8 };
        const washTex =
          OUTRO === "wash"
            ? canvasTex(8, 256, (g, w, h) => {
                const gr = g.createLinearGradient(0, h, 0, 0);
                gr.addColorStop(0, "rgba(85,103,229,0.85)");
                gr.addColorStop(0.32, "rgba(85,103,229,0.35)");
                gr.addColorStop(0.62, "rgba(85,103,229,0)");
                g.fillStyle = gr;
                g.fillRect(0, 0, w, h);
              })
            : radial("rgba(85,103,229,0.55)");
        const washM = new THREE.MeshBasicMaterial({
          map: washTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        OUTRO === "wash"
          ? add(
              new THREE.PlaneGeometry(X1 - X0 + 0.4, H),
              washM,
              0,
              H / 2,
              Z0 + 0.02,
              0,
              false,
              false,
            )
          : add(
              new THREE.PlaneGeometry(16, 5.5),
              washM,
              0,
              WALL.y + 0.1,
              Z0 + 0.02,
              0,
              false,
              false,
            );

        /* ---------- lighting ---------- */
        scene.add(new THREE.HemisphereLight(0xfff8ee, 0xd6ccbc, 0.55));
        const sun = new THREE.DirectionalLight(0xffd9a8, 3.4);
        sun.position.set(-26, 11, -6);
        sun.target.position.set(0, 0, -2.5);
        sun.castShadow = true;
        sun.shadow.mapSize.set(HQ ? 4096 : 2048, HQ ? 4096 : 2048);
        Object.assign(sun.shadow.camera, {
          left: -16,
          right: 16,
          top: 14,
          bottom: -14,
          near: 1,
          far: 60,
        });
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.03;
        sun.shadow.radius = 4;
        scene.add(sun, sun.target);
        const fill = new THREE.DirectionalLight(0xeef0ff, 0.45);
        fill.position.set(14, 10, 8);
        scene.add(fill);

        /* ---------- the AI line ---------- */
        // trunk: straight down the aisle, from the floor outside the door to the screen wall, then up into the screen
        const TR = [
          new THREE.Vector3(0, 0.02, 5.4),
          new THREE.Vector3(0, 0.02, Z0 + 0.32),
        ];
        const TL_LEN = TR[0].distanceTo(TR[1]);
        function ribbon(width, y) {
          const n = 220,
            pos = [],
            uv = [],
            idx = [];
          for (let i = 0; i <= n; i++) {
            const t = i / n,
              z = TR[0].z + (TR[1].z - TR[0].z) * t;
            pos.push(-width / 2, y, z, width / 2, y, z);
            uv.push(0, t * TL_LEN, 1, t * TL_LEN);
            if (i < n) {
              const k = i * 2;
              idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
            }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(idx);
          g.computeVertexNormals();
          g.userData.n = n;
          return g;
        }
        const glowU = {
          uTime: { value: 0 },
          uCol: { value: new THREE.Color(0x7f92f0) },
        };
        const glowMat = new THREE.ShaderMaterial({
          uniforms: glowU,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          vertexShader:
            "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
          fragmentShader:
            "uniform float uTime; uniform vec3 uCol; varying vec2 vUv; void main(){ float x = abs(vUv.x*2.-1.); float c = smoothstep(.17,.0,x); float soft = pow(clamp(1.-x,0.,1.),2.2); float p = 1. - smoothstep(0., .9, abs(fract((vUv.y + uTime*2.2)/6.) - .5)*6.); vec3 col = mix(uCol, vec3(.93,.95,1.), c*.7); gl_FragColor = vec4(col, clamp(c + soft*(.34 + .32*p), 0., 1.)); }",
        });
        const core = add(
          ribbon(0.06, 0.016),
          std(C.navy, 0.35, {
            emissive: C.navy,
            emissiveIntensity: 0.3,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -4,
          }),
          0,
          0,
          0,
          0,
          false,
          true,
        );
        const halo = add(ribbon(0.6, 0.014), glowMat, 0, 0, 0, 0, false, false);
        core.renderOrder = 3;
        halo.renderOrder = 2;
        core.visible = false;
        halo.scale.x = 0.55;
        function trunkTo(f) {
          const n = Math.floor(core.geometry.userData.n * f) * 6;
          core.geometry.setDrawRange(0, n);
          halo.geometry.setDrawRange(0, n);
          return TR[0].clone().lerp(TR[1], f);
        }

        const headMat = new THREE.MeshBasicMaterial({
          color: 0xe4e9ff,
          toneMapped: false,
        });
        const headGlowM = new THREE.MeshBasicMaterial({
          map: glowTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        function makeHead(s) {
          const h = add(
            new THREE.SphereGeometry(0.045 * s, 20, 14),
            headMat,
            0,
            0,
            0,
            0,
            false,
            false,
          );
          const gl = add(
            new THREE.PlaneGeometry(1.0 * s, 1.0 * s),
            headGlowM,
            0,
            0,
            0,
            0,
            false,
            false,
          );
          return {
            set(p, vis) {
              h.visible = gl.visible = vis;
              if (!vis) return;
              h.position.copy(p);
              gl.position.copy(p);
              gl.quaternion.copy(camera.quaternion);
            },
          };
        }
        const trunkHead = makeHead(1.3);

        // smooth path through points with rounded corners
        function smoothPath(P, r = 0.16) {
          const path = new THREE.CurvePath();
          let cur = P[0].clone();
          for (let i = 1; i < P.length; i++) {
            const p = P[i];
            if (i < P.length - 1) {
              const n = P[i + 1],
                a = p.clone().sub(cur),
                b = n.clone().sub(p);
              const rr = Math.min(r, a.length() / 2, b.length() / 2);
              const s = p.clone().addScaledVector(a.normalize(), -rr),
                e = p.clone().addScaledVector(b.normalize(), rr);
              if (cur.distanceTo(s) > 1e-4)
                path.add(new THREE.LineCurve3(cur, s));
              path.add(new THREE.QuadraticBezierCurve3(s, p.clone(), e));
              cur = e;
            } else path.add(new THREE.LineCurve3(cur, p.clone()));
          }
          return path;
        }
        const branchCore = std(0xdce3ff, 0.35, {
          emissive: 0x8c9cf4,
          emissiveIntensity: 1.5,
        });
        const branchGlow = new THREE.MeshBasicMaterial({
          color: 0x8c9cf4,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const branches = [];
        desks
          .filter((d) => !d.front)
          .forEach((d) => {
            const s = Math.sign(d.x),
              lane = d.z + 1.18,
              YT = 0.76;
            const px = d.x - s * 0.72,
              fz = d.z + 0.43;
            const P = [
              [0, 0.02, lane + 0.5],
              [s * 0.6, 0.02, lane],
              [px, 0.02, lane],
              [px, 0.02, fz],
              [px, YT, fz],
              [px, YT, d.z + 0.37],
              [d.x - s * 0.2, YT, d.z + 0.37],
              [d.x - s * 0.2, YT, d.z + 0.04],
            ].map((q) => new THREE.Vector3(...q));
            const path = smoothPath(P);
            const len = path.getLength(),
              T = Math.ceil(len / 0.025),
              RS = 8;
            const g1 = new THREE.TubeGeometry(path, T, 0.012, RS, false),
              g2 = new THREE.TubeGeometry(path, T, 0.04, RS, false);
            add(g1, branchCore, 0, 0, 0, 0, false, false).renderOrder = 3;
            add(g2, branchGlow, 0, 0, 0, 0, false, false).renderOrder = 2;
            g1.setDrawRange(0, 0);
            g2.setDrawRange(0, 0);
            branches.push({
              d,
              path,
              len,
              T,
              RS,
              g1,
              g2,
              start: TR[0].z - (lane + 0.5),
              head: makeHead(0.5),
            });
          });
        // the last climb: from the end of the aisle up onto the brand wall
        const CLIMB_TOP = new THREE.Vector3(0, 0.9, Z0 + 0.1);
        const climbPath = smoothPath(
          [
            TR[1].clone(),
            new THREE.Vector3(0, 0.02, Z0 + 0.1),
            CLIMB_TOP.clone(),
          ],
          0.12,
        );
        const climbT = 60,
          cg1 = new THREE.TubeGeometry(climbPath, climbT, 0.02, 10, false),
          cg2 = new THREE.TubeGeometry(climbPath, climbT, 0.07, 10, false);
        add(cg1, branchCore, 0, 0, 0, 0, false, false);
        add(cg2, branchGlow, 0, 0, 0, 0, false, false);
        const climbHead = makeHead(1.0);
        const origin = add(
          new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            map: glowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.8,
          }),
          TR[0].x,
          0.01,
          TR[0].z,
          0,
          false,
          false,
        );

        /* ---------- timeline over scroll progress p ---------- */
        const T1 = [0.04, 0.17],
          T2 = [0.84, 0.9]; // trunk: aisle -> both junctions, later on to the wall
        const TC = [0.9, 0.935]; // climb onto the wall
        const WIPE = [0.915, 0.955]; // the line's light fills the wall
        const GLIDE = [0.93, 0.98]; // then the headline glides down onto it
        const CTA = [0.97, 0.993]; // and the line runs into the call to action
        const fJ = Math.max(...branches.map((b) => b.start)) / TL_LEN + 0.01;
        const trunkF = (p) =>
          p < T2[0]
            ? fJ * smooth(T1[0], T1[1], p)
            : fJ + (1 - fJ) * smooth(T2[0], T2[1], p);
        // each side: AI Employees come online one after another, then the line reaches the human
        [-1, 1].forEach((side) => {
          const base = side < 0 ? 0.16 : 0.52;
          branches
            .filter((b) => Math.sign(b.d.x) === side && !b.d.human)
            .sort((a, b) => a.len - b.len)
            .forEach((b, k) => {
              b.p0 = base + k * 0.02;
              b.p1 = b.p0 + 0.06;
            });
          const h = branches.find(
            (b) => Math.sign(b.d.x) === side && b.d.human,
          );
          h.p0 = base + 0.22;
          h.p1 = h.p0 + 0.05;
        });

        /* ---------- camera rig ---------- */
        const posCD = new THREE.CatmullRomCurve3(
          KEYS.map((k) => new THREE.Vector3(...k[1])),
        );
        const lookCD = new THREE.CatmullRomCurve3(
          KEYS.map((k) => new THREE.Vector3(...k[2])),
        );
        const posCM = new THREE.CatmullRomCurve3(
          KEYS_MOB.map((k) => new THREE.Vector3(...k[1])),
        );
        const lookCM = new THREE.CatmullRomCurve3(
          KEYS_MOB.map((k) => new THREE.Vector3(...k[2])),
        );
        let posC = posCD,
          lookC = lookCD;
        const KP = KEYS.map((k) => k[0]);
        function camU(p) {
          let i = 0;
          while (i < KP.length - 2 && p > KP[i + 1]) i++;
          return (
            (i + ease(clamp((p - KP[i]) / (KP[i + 1] - KP[i]), 0, 1))) /
            (KP.length - 1)
          );
        }

        /* ---------- post ---------- */
        let composer,
          gtao = null,
          bloom;
        function buildComposer(w, h) {
          composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, camera));
          if (HQ) {
            try {
              gtao = new GTAOPass(scene, camera, w, h);
              gtao.updateGtaoMaterial({
                radius: 0.45,
                distanceExponent: 1.4,
                thickness: 1.0,
                scale: 1.2,
                samples: 12,
              });
              gtao.updatePdMaterial({
                lumaPhi: 10,
                depthPhi: 2,
                normalPhi: 3,
                radius: 6,
                rings: 2,
                samples: 12,
              });
              gtao.blendIntensity = 0.85;
              composer.addPass(gtao);
              const ov = gtao.overrideVisibility.bind(gtao); // glows and glass stay out of the AO pass
              gtao.overrideVisibility = () => {
                ov();
                scene.traverse((o) => {
                  if (o.material && o.material.transparent) o.visible = false;
                });
              };
            } catch (e) {
              gtao = null;
            }
          }
          bloom = new UnrealBloomPass(
            new THREE.Vector2(w, h),
            0.28,
            0.55,
            0.88,
          );
          composer.addPass(bloom);
          composer.addPass(new OutputPass());
        }

        /* ---------- DOM: copy, cards, approvals, chair tags, CTA line ---------- */
        const stage = root.querySelector(".sv-stage");
        const copy = root.querySelector(".sv-copy"),
          veil = root.querySelector(".sv-veil"),
          hint = root.querySelector(".sv-hint");
        const layer = root.querySelector(".sv-cards");
        const cards = [...root.querySelectorAll("[data-sv-card]")];
        const tethers = [...root.querySelectorAll("[data-sv-tether]")];
        const apprs = [...root.querySelectorAll("[data-sv-appr]")];
        const ctaLine = root.querySelector("[data-sv-cta-line]");
        const ctaBtn = root.querySelector(".sv-btn--primary");
        const TAGS = {
          "-1": [
            "Invoice intake",
            "3-way match",
            "Vendor queries",
            "Payment runs",
            "Exceptions",
          ],
          1: [
            "Bank reconciliation",
            "Intercompany",
            "Accruals",
            "Close checklist",
            "Variance analysis",
          ],
        };
        const tags = [];
        [-1, 1].forEach((side) =>
          branches
            .filter((b) => Math.sign(b.d.x) === side && !b.d.human)
            .sort((a, b) => a.p0 - b.p0)
            .forEach((b, k) => {
              const el = document.createElement("div");
              el.className = "sv-tag";
              el.innerHTML =
                '<i><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z"/></svg></i><b></b><small>AI Employee</small>';
              el.querySelector("b").textContent = TAGS[side][k];
              if (layer) layer.appendChild(el);
              tags.push({
                el,
                b,
                at: [b.d.x, 1.36, b.d.z + 0.92],
                until: side < 0 ? 0.43 : 0.79,
              });
            }),
        );
        const humanB = {
          "-1": branches.find((b) => b.d.x < 0 && b.d.human),
          1: branches.find((b) => b.d.x > 0 && b.d.human),
        };
        const CARD = [
          { at: [-2.4, 0.95, ROWS[0] - 0.05], show: [0.28, 0.43], side: -1 },
          { at: [2.4, 0.95, ROWS[0] - 0.05], show: [0.64, 0.79], side: 1 },
        ];
        const APPR = [
          { b: humanB["-1"], show: [0.43, 0.54], side: 1 },
          { b: humanB["1"], show: [0.79, 0.9], side: -1 },
        ].map((a, i) =>
          Object.assign(a, {
            el: apprs[i],
            t0: -1,
            at: [a.b.d.x, 1.5, a.b.d.z + 0.62],
          }),
        );

        let targetP = 0,
          p = DEBUG_P ?? (reduceMotion ? 1 : 0);
        const navEl = document.querySelector(".sv-unq-header-wrapper");
        const navH = () => (navEl ? navEl.getBoundingClientRect().height : 0);
        const stageH = () =>
          stage ? stage.offsetHeight : Math.max(1, window.innerHeight - navH());
        const span = () => Math.max(1, root.offsetHeight - stageH());
        const top0 = () => root.getBoundingClientRect().top + window.scrollY;
        const readScroll = () => {
          targetP = reduceMotion
            ? 1
            : clamp((window.scrollY - (top0() - navH())) / span(), 0, 1);
        };
        // soft magnet: when scrolling stops between two moments, settle on the nearest one
        let idle;
        window.addEventListener(
          "scroll",
          () => {
            readScroll();
            clearTimeout(idle);
            idle = setTimeout(() => {
              if (reduceMotion || targetP <= 0.005 || targetP >= 0.995) return;
              const h = HOLDS.reduce((a, b) =>
                Math.abs(b - targetP) < Math.abs(a - targetP) ? b : a,
              );
              const d = Math.abs(h - targetP);
              if (d > 0.012 && d < 0.09)
                window.scrollTo({
                  top: top0() - navH() + h * span(),
                  behavior: "smooth",
                });
            }, 220);
          },
          { passive: true },
        );
        const look = { x: 0, y: 0, tx: 0, ty: 0 };
        window.addEventListener(
          "pointermove",
          (e) => {
            if (e.pointerType !== "mouse") return;
            look.tx = e.clientX / innerWidth - 0.5;
            look.ty = e.clientY / innerHeight - 0.5;
          },
          { passive: true },
        );
        // analytics: one event per moment reached, and CTA clicks (GA4 via gtag or GTM dataLayer)
        const sent = {};
        function track(name, params) {
          try {
            if (window.gtag) window.gtag("event", name, params);
            (window.dataLayer = window.dataLayer || []).push(
              Object.assign({ event: name }, params),
            );
          } catch (e) {}
        }
        root
          .querySelectorAll(".sv-btn")
          .forEach((a) =>
            a.addEventListener("click", () =>
              track("sv_hero_cta", {
                label: a.textContent.trim(),
                progress: +p.toFixed(2),
              }),
            ),
          );

        let VW = 1,
          VH = 1,
          PR = renderer.getPixelRatio();
        function resize() {
          const w = host.clientWidth || innerWidth,
            h = host.clientHeight || innerHeight;
          VW = w;
          VH = h;
          const portrait = w / h < 0.9;
          posC = portrait ? posCM : posCD;
          lookC = portrait ? lookCM : lookCD;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.fov = w / h < 0.75 ? 76 : portrait ? 70 : w / h < 1.3 ? 58 : 50;
          camera.setViewOffset(
            w,
            h,
            0,
            -h * (portrait ? 0.15 : LENS_SHIFT),
            w,
            h,
          );
          camera.updateProjectionMatrix();
          if (!composer) buildComposer(w, h);
          else {
            composer.setPixelRatio(PR);
            composer.setSize(w, h);
          }
          if (gtao) gtao.setSize(w, h);
          readScroll();
        }
        window.addEventListener("resize", resize);
        resize();

        /* ---------- loop ---------- */
        let visible = true,
          last = performance.now(),
          clock = 0,
          dbg = 0,
          fpsAcc = 0,
          fpsN = 0;
        new IntersectionObserver(
          (en) => {
            visible = en[0].isIntersecting;
            if (visible) {
              last = performance.now();
              requestAnimationFrame(frame);
            }
          },
          { rootMargin: "120px" },
        ).observe(root);
        const tl = new THREE.Vector3(),
          tp = new THREE.Vector3();
        const damp = (c, t, r, dt) => c + (t - c) * (1 - Math.exp(-dt * r));
        const toScreen = (v3) => {
          tp.set(...v3).project(camera);
          return [(tp.x * 0.5 + 0.5) * VW, (-tp.y * 0.5 + 0.5) * VH];
        };
        lapUI.wrapT = THREE.RepeatWrapping;
        readScroll();

        function frame(now) {
          if (!visible) return;
          const rawDt = (now - last) / 1000,
            dt = Math.min(0.05, rawDt);
          last = now;
          clock += dt;
          const snap = DEBUG_P !== null;
          p = snap ? DEBUG_P : damp(p, targetP, 3.4, dt);
          if (!snap && Math.abs(targetP - p) < 0.0008) p = targetP;

          // keep motion smooth on slower machines: step resolution down if frames run long
          if (!snap) {
            fpsAcc += rawDt;
            if (++fpsN === 90) {
              if (fpsAcc / fpsN > 1 / 42 && PR > 0.75) {
                PR = Math.max(0.75, PR - 0.25);
                renderer.setPixelRatio(PR);
                resize();
              }
              fpsAcc = 0;
              fpsN = 0;
            }
          }

          // camera walk
          const u = camU(p);
          posC.getPoint(u, camera.position);
          lookC.getPoint(u, tl);
          look.x = damp(look.x, look.tx, 2, dt);
          look.y = damp(look.y, look.ty, 2, dt);
          if (!reduceMotion) {
            camera.position.y += Math.sin(clock * 0.7) * 0.004;
            tl.x += look.x * 0.6;
            tl.y -= look.y * 0.3;
          }
          camera.lookAt(tl);

          // trunk
          glowU.uTime.value = clock;
          const f = trunkF(p),
            hp = trunkTo(f);
          trunkHead.set(hp.setY(0.05), f > 0.002 && f < 0.999);
          origin.material.opacity = 0.55 + Math.sin(clock * 2.4) * 0.25;
          lapUI.offset.y = (clock * 0.04) % 1; // active screens keep ticking

          // branches: AI Employees come online one after another
          branches.forEach((b) => {
            const fr = clamp((p - b.p0) / (b.p1 - b.p0), 0, 1);
            const n = Math.floor(fr * b.T) * b.RS * 6;
            b.g1.setDrawRange(0, n);
            b.g2.setDrawRange(0, n);
            b.path.getPointAt(Math.max(1e-4, fr), tp);
            b.head.set(tp, fr > 0.002 && fr < 0.999);
            const d = b.d;
            d.v = snap
              ? fr >= 0.999
                ? 1
                : 0
              : damp(d.v, fr >= 0.999 ? 1 : 0, 3.4, dt);
            const v = smooth(0, 1, d.v);
            d.scrM.emissiveIntensity = v * 1.05;
            d.lampM.emissiveIntensity = smooth(0.15, 0.6, d.v) * 2.4;
            d.poolM.opacity = smooth(0.15, 0.8, d.v) * 0.75;
            d.presM.opacity = v * (0.42 + Math.sin(clock * 1.6 + d.x) * 0.08);
            d.ripM.opacity =
              d.v > 0.01 && d.v < 0.98 ? Math.sin(d.v * Math.PI) * 0.9 : 0;
            d.fades.forEach((fd) => setFade(fd, smooth(0.2, 1, d.v)));
            d.sheets.forEach((s, k) => {
              const t = smooth(0, 1, clamp(d.v * 1.7 - (7 - k) * 0.08, 0, 1)),
                sc = 1 - smooth(0.75, 1, t) * 0.999;
              s.m.position.set(
                s.p0.x + (0.45 - s.p0.x) * t,
                s.p0.y + Math.sin(t * Math.PI) * 0.09 + (0.786 - s.p0.y) * t,
                s.p0.z + (-0.2 - s.p0.z) * t,
              );
              s.m.rotation.y = s.r0 + (0.08 - s.r0) * t;
              s.m.scale.set(sc, 1, sc);
              s.m.visible = sc > 0.01;
            });
            d.fold.scale.y = 1 + v * 0.6;
          });

          // climb onto the brand wall; the wall lights up
          const cf = smooth(TC[0], TC[1], p),
            cn = Math.floor(cf * climbT) * 10 * 6;
          cg1.setDrawRange(0, cn);
          cg2.setDrawRange(0, cn);
          climbPath.getPointAt(Math.max(1e-4, cf), tp);
          climbHead.set(tp, cf > 0.002 && cf < 0.999);
          const wl = smooth(WIPE[0], WIPE[1], p);
          washM.opacity = wl * (OUTRO === "wash" ? 1 : 0.95);

          // the headline glides down and settles on the wall
          const g = smooth(GLIDE[0], GLIDE[1], p);
          if (copy) {
            const [, wy] = toScreen([0, WALL.y + 0.05, Z0]);
            const cc = copy.offsetTop + copy.offsetHeight / 2;
            const maxDy = Math.max(
              0,
              VH - copy.offsetTop - copy.offsetHeight - 24,
            );
            const dy = clamp((wy - cc) * g, -copy.offsetTop + 12, maxDy);
            copy.style.transform = `translate3d(0,${dy.toFixed(1)}px,0)`;
          }

          // the line runs into the call to action
          if (ctaLine && ctaBtn) {
            const c = smooth(CTA[0], CTA[1], p);
            const [x1, y1] = toScreen([CLIMB_TOP.x, CLIMB_TOP.y, CLIMB_TOP.z]);
            const sr = stage.getBoundingClientRect(),
              br = ctaBtn.getBoundingClientRect();
            const x2 = br.left + br.width / 2 - sr.left,
              y2 = br.bottom - sr.top + 2;
            const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${x1.toFixed(1)} ${((y1 + y2) / 2).toFixed(1)} ${x2.toFixed(1)} ${((y1 + y2) / 2).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
            ctaLine.setAttribute("d", d);
            const L = ctaLine.getTotalLength() || 1;
            ctaLine.style.strokeDasharray = `${L}`;
            ctaLine.style.strokeDashoffset = `${(L * (1 - c)).toFixed(1)}`;
            ctaLine.style.opacity = c > 0.001 && g > 0.9 ? "1" : "0";
            ctaBtn.classList.toggle("is-lit", c > 0.98);
          }

          // AI Employee cards (one at a time, lower zone)
          const mobView = VW <= 820;
          CARD.forEach((c, i) => {
            const el = cards[i],
              th = tethers[i];
            if (!el) return;
            const o =
              smooth(c.show[0], c.show[0] + 0.04, p) *
              (1 - smooth(c.show[1] - 0.04, c.show[1], p));
            const [ax, ay] = toScreen(c.at);
            const cw = el.offsetWidth,
              ch = el.offsetHeight;
            const cx = mobView
                ? (VW - cw) / 2
                : c.side < 0
                  ? 24
                  : VW - cw - 24,
              cy = VH - ch - (mobView ? 20 : 28);
            el.style.opacity = o.toFixed(3);
            el.style.transform = `translate3d(${cx.toFixed(1)}px,${(cy + (1 - o) * 14).toFixed(1)}px,0) scale(${(0.94 + 0.06 * o).toFixed(3)})`;
            el.classList.toggle("is-done", p > c.show[0] + 0.07);
            if (th) {
              const ex = mobView ? cx + cw / 2 : c.side < 0 ? cx + cw : cx,
                ey = mobView ? cy : cy + ch / 2;
              th.setAttribute("x1", ax.toFixed(1));
              th.setAttribute("y1", ay.toFixed(1));
              th.setAttribute("x2", ex.toFixed(1));
              th.setAttribute("y2", ey.toFixed(1));
              th.style.opacity = (o * 0.9).toFixed(3);
            }
          });

          // chair tags light up in series and stay readable together, nudged apart so none overlap
          const placed = [];
          tags
            .map((t) => {
              const on = t.b.d.v > 0.5 && p < t.until ? 1 : 0;
              t.o = snap ? on : damp(t.o || 0, on, 6, dt);
              const [x, y] = toScreen(t.at);
              t.ax = x;
              t.ay = y;
              return t;
            })
            .sort((a, b) => b.ay - a.ay)
            .forEach((t) => {
              const w = t.el.offsetWidth,
                h = t.el.offsetHeight;
              let left = clamp(t.ax - w / 2, 12, VW - w - 12),
                top = t.ay - h - 26;
              if (t.o > 0.02) {
                for (let guard = 0; guard < 8; guard++) {
                  const hit = placed.find(
                    (r) =>
                      left < r.l + r.w + 8 &&
                      left + w + 8 > r.l &&
                      top < r.t + r.h + 6 &&
                      top + h + 6 > r.t,
                  );
                  if (!hit) break;
                  top = hit.t - h - 8;
                }
                placed.push({ l: left, t: top, w, h });
              }
              t.el.style.setProperty(
                "--stem",
                Math.max(12, t.ay - top - h).toFixed(0) + "px",
              );
              t.el.style.opacity = t.o.toFixed(3);
              t.el.style.transform = `translate3d(${left.toFixed(1)}px,${(top + (1 - t.o) * 8).toFixed(1)}px,0)`;
            });

          // human approval: a ring circles once, then "Human approved"
          APPR.forEach((a) => {
            const el = a.el;
            if (!el) return;
            const o =
              smooth(a.show[0], a.show[0] + 0.02, p) *
              (1 - smooth(a.show[1] - 0.03, a.show[1], p));
            if (o > 0.5 && a.t0 < 0) a.t0 = clock;
            if (o < 0.05) a.t0 = -1;
            const k = snap
              ? p > a.show[0] + 0.03
                ? 1
                : 0
              : a.t0 < 0
                ? 0
                : clamp((clock - a.t0 - 0.5) / 1.4, 0, 1);
            el.style.setProperty("--k", k.toFixed(3));
            el.classList.toggle("is-done", k >= 1);
            const [x, y] = toScreen(a.at);
            const w = el.offsetWidth,
              h = el.offsetHeight;
            const cx = mobView
                ? clamp((VW - w) / 2, 16, VW - w - 16)
                : clamp(a.side > 0 ? x + 40 : x - w - 40, 16, VW - w - 16),
              cy = mobView
                ? VH - h - 22
                : clamp(y - h - 30, VH * 0.48, VH - h - 20);
            el.style.opacity = o.toFixed(3);
            el.style.transform = `translate3d(${cx.toFixed(1)}px,${(cy + (1 - o) * 12).toFixed(1)}px,0)`;
          });

          if (hint) hint.style.opacity = (1 - smooth(0, 0.04, p)).toFixed(3);
          if (!snap)
            [
              ["left", 0.3],
              ["right", 0.6],
              ["finale", 0.97],
            ].forEach(([n, at]) => {
              if (p >= at && !sent[n]) {
                sent[n] = 1;
                track("sv_hero_moment", { moment: n });
              }
            });
          composer.render(dt);
          if (snap && ++dbg > 6) {
            window.__svDone = true;
            return;
          }
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
        root.classList.add("sv-ready");
      })();

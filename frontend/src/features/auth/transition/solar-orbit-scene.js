/** Graphics extracted from the user's uef_web_solar_orbit_transition.tsx.
 * This module owns only the interstitial scene, never authentication or routing.
 * Typed React integration is declared in solar-orbit-scene.d.ts.
 */
import * as THREE from 'three';
const SATELLITE_SOURCES = {
  day: [new URL('./assets/earth-blue-marble.jpg', import.meta.url).href],
  bump: [new URL('./assets/earth-topology.png', import.meta.url).href],
  water: [new URL('./assets/earth-water.png', import.meta.url).href],
  night: [new URL('./assets/earth-night.jpg', import.meta.url).href],
  clouds: [],
};
const SOLAR_PLANETS = [
  {
    id: 'mercury',
    label: 'Sao Thủy',
    enName: 'Mercury',
    period: '88 ngày',
    diameter: '4,879 km',
    distance: '57.9 triệu km',
    temp: '-180°C ~ 430°C',
    type: 'Hành tinh đá',
    desc: 'Hành tinh nhỏ nhất và gần Mặt Trời nhất, bề mặt đá xám tương phản cao chằng chịt hố thiên thạch, vùng biển bazan tối màu và các tia sáng bắn ra từ va chạm.',
    radius: 0.50,
    rx: 6.0,
    rz: 5.2,
    angleOffset: -0.35,
    speed: 0.145,
    color: '#b8b2a9',
    tiltDeg: 0.03,
    hasRing: false,
    order: 1,
    moons: [],
  },
  {
    id: 'venus',
    label: 'Sao Kim',
    enName: 'Venus',
    period: '225 ngày',
    diameter: '12,104 km',
    distance: '108.2 triệu km',
    temp: '465°C',
    type: 'Hành tinh đá',
    desc: 'Nóng nhất Hệ Mặt Trời do hiệu ứng nhà kính cực mạnh; bao phủ bởi lớp mây axit sulfuric vàng cam xoáy dày đặc và mảng núi lửa rực sáng.',
    radius: 0.78,
    rx: 8.8,
    rz: 7.6,
    angleOffset: 3.48,
    speed: 0.105,
    color: '#e6b262',
    tiltDeg: 177.4,
    hasRing: false,
    order: 2,
    moons: [],
  },
  {
    id: 'earth',
    label: 'Trái Đất · UEF',
    enName: 'Earth',
    period: '365 ngày',
    diameter: '12,742 km',
    distance: '149.6 triệu km',
    temp: '15°C (TB)',
    type: 'Hành tinh đại dương',
    desc: 'Hành tinh xanh duy nhất được biết đến có sự sống, đại dương bao phủ 71%, khí quyển Rayleigh mỏng bảo vệ cùng Mặt Trăng quay quanh.',
    radius: 1.18,
    rx: 12.4,
    rz: 10.6,
    angleOffset: -0.10,
    speed: 0.072,
    color: '#38bdf8',
    tiltDeg: 23.4,
    hasRing: false,
    order: 3,
    isHero: true,
    moons: [{ id: 'moon', name: 'Mặt Trăng', radius: 0.30, orbitR: 2.02, speed: 0.55, incl: 0.14 }],
  },
  {
    id: 'mars',
    label: 'Sao Hỏa',
    enName: 'Mars',
    period: '687 ngày',
    diameter: '6,779 km',
    distance: '227.9 triệu km',
    temp: '-63°C (TB)',
    type: 'Hành tinh đá',
    desc: 'Hành tinh Đỏ với bụi oxit sắt rực màu, hẻm núi bazan tối Valles Marineris dài 4,000 km, hàng loạt hố va chạm sắc nét, chỏm băng cực và cặp vệ tinh Phobos – Deimos.',
    radius: 0.72,
    rx: 16.0,
    rz: 13.8,
    angleOffset: 3.04,
    speed: 0.056,
    color: '#dc5b2b',
    tiltDeg: 25.2,
    hasRing: false,
    order: 4,
    moons: [
      { id: 'phobos', name: 'Phobos', radius: 0.08, orbitR: 1.12, speed: 1.35, incl: 0.08, irregular: true },
      { id: 'deimos', name: 'Deimos', radius: 0.06, orbitR: 1.48, speed: 0.85, incl: -0.14, irregular: true },
    ],
  },
  {
    id: 'jupiter',
    label: 'Sao Mộc',
    enName: 'Jupiter',
    period: '12 năm',
    diameter: '139,820 km',
    distance: '778.5 triệu km',
    temp: '-110°C',
    type: 'Hành tinh khí khổng lồ',
    desc: 'Hành tinh lớn nhất Hệ Mặt Trời, nổi bật với các dải mây xoáy nâu cam – kem trắng tương phản cao, Vết Đỏ Lớn khổng lồ và 4 mặt trăng Galilean.',
    radius: 2.15,
    rx: 22.4,
    rz: 19.2,
    angleOffset: -2.38,
    speed: 0.032,
    color: '#dfb792',
    tiltDeg: 3.1,
    hasRing: false,
    order: 5,
    moons: [
      { id: 'io', name: 'Io', radius: 0.16, orbitR: 2.95, speed: 1.25, incl: 0.03 },
      { id: 'europa', name: 'Europa', radius: 0.14, orbitR: 3.48, speed: 0.92, incl: -0.04 },
      { id: 'ganymede', name: 'Ganymede', radius: 0.21, orbitR: 4.10, speed: 0.65, incl: 0.06 },
      { id: 'callisto', name: 'Callisto', radius: 0.18, orbitR: 4.78, speed: 0.44, incl: -0.05 },
    ],
  },
  {
    id: 'saturn',
    label: 'Sao Thổ',
    enName: 'Saturn',
    period: '29.5 năm',
    diameter: '116,460 km',
    distance: '1.43 tỷ km',
    temp: '-140°C',
    type: 'Hành tinh khí khổng lồ',
    desc: 'Viên ngọc của Hệ Mặt Trời với hệ thống vành đai băng đa tầng (C, B, khe Cassini sắc nét, A, Encke, F), cơn bão lục giác cực Bắc và vệ tinh Titan.',
    radius: 1.72,
    rx: 28.2,
    rz: 23.6,
    angleOffset: -0.92,
    speed: 0.022,
    color: '#ead3a0',
    tiltDeg: 26.7,
    hasRing: true,
    ringInner: 2.24,
    ringOuter: 4.02,
    order: 6,
    moons: [
      { id: 'enceladus', name: 'Enceladus', radius: 0.10, orbitR: 4.55, speed: 0.98, incl: 0.04 },
      { id: 'titan', name: 'Titan', radius: 0.24, orbitR: 5.35, speed: 0.48, incl: -0.06, hasHaze: true },
    ],
  },
  {
    id: 'uranus',
    label: 'Sao Thiên Vương',
    enName: 'Uranus',
    period: '84 năm',
    diameter: '50,724 km',
    distance: '2.87 tỷ km',
    temp: '-195°C',
    type: 'Hành tinh băng khổng lồ',
    desc: 'Có sắc xanh ngọc băng giá do khí metan, trục tự quay nghiêng tới 97.8° khiến cả hành tinh và hệ thống vành đai mỏng xoay nằm ngang.',
    radius: 1.12,
    rx: 33.0,
    rz: 27.6,
    angleOffset: -1.82,
    speed: 0.016,
    color: '#91e3eb',
    tiltDeg: 97.8,
    hasRing: true,
    ringInner: 1.54,
    ringOuter: 2.08,
    order: 7,
    moons: [
      { id: 'miranda', name: 'Miranda', radius: 0.075, orbitR: 2.40, speed: 1.15, incl: 0.05 },
      { id: 'titania', name: 'Titania', radius: 0.125, orbitR: 2.86, speed: 0.72, incl: -0.04 },
    ],
  },
  {
    id: 'neptune',
    label: 'Sao Hải Vương',
    enName: 'Neptune',
    period: '165 năm',
    diameter: '49,244 km',
    distance: '4.50 tỷ km',
    temp: '-200°C',
    type: 'Hành tinh băng khổng lồ',
    desc: 'Hành tinh xa Mặt Trời nhất với sắc xanh dương cobalt đậm sâu, những vệt mây băng metan trắng tốc độ siêu thanh và Vết Tối Lớn.',
    radius: 1.08,
    rx: 37.0,
    rz: 30.8,
    angleOffset: -0.62,
    speed: 0.012,
    color: '#3b82f6',
    tiltDeg: 28.3,
    hasRing: false,
    order: 8,
    moons: [{ id: 'triton', name: 'Triton', radius: 0.15, orbitR: 1.98, speed: -0.78, incl: 0.32 }],
  },
  {
    id: 'pluto',
    label: 'Sao Diêm Vương',
    enName: 'Pluto',
    period: '248 năm',
    diameter: '2,377 km',
    distance: '5.91 tỷ km',
    temp: '-229°C',
    type: 'Hành tinh lùn (Vành đai Kuiper)',
    desc: 'Thế giới băng giá trên quỹ đạo nghiêng độc đáo, nổi bật với đồng bằng băng nitơ hình trái tim Tombaugh Regio (màu kem đào) và vùng đỏ nâu sẫm Cthulhu Macula.',
    radius: 0.62,
    rx: 40.0,
    rz: 33.2,
    angleOffset: -2.10,
    speed: 0.0085,
    orbitTiltX: 0.14,
    orbitTiltZ: 0.05,
    color: '#d9c6b4',
    tiltDeg: 119.6,
    hasRing: false,
    order: 9,
    moons: [{ id: 'charon', name: 'Charon', radius: 0.24, orbitR: 1.24, speed: 0.68, incl: 0.04 }],
  },
];

// Đa giác lục địa thực tế (bản đồ Trái Đất dự phòng sắc nét trước khi NASA texture tải xong)
const CONTINENT_POLYGONS = [
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58], [5, 61], [15, 69],
    [28, 71], [42, 68], [60, 70], [82, 72], [110, 74], [140, 72], [175, 66], [168, 60],
    [152, 58], [141, 52], [135, 43], [129, 38], [126, 35], [121, 31], [120, 25], [114, 22],
    [108, 21.5], [106, 20.5], [106.5, 18], [109, 15.5], [109.2, 12], [106.5, 9.5], [104.5, 10.2],
    [102.5, 13], [100.5, 13.5], [101, 7], [103.5, 1.5], [100, 3], [98.5, 9], [97, 16],
    [92, 21], [87, 21], [80, 14], [77, 8], [73, 15], [68, 23], [60, 25], [52, 27],
    [43, 13], [36, 27], [35, 36], [26, 38], [22, 37], [16, 40], [10, 44], [3, 42], [-5, 36],
  ],
  [
    [-17, 15], [-16, 21], [-10, 31], [-5, 36], [10, 37], [15, 32], [25, 32], [32, 31],
    [35, 22], [41, 13], [51, 11], [44, 1], [40, -10], [35, -24], [28, -33], [18, -34],
    [13, -18], [10, -2], [6, 4], [-5, 5], [-13, 10],
  ],
  [[44, -25], [47, -25], [50, -13], [46, -15]],
  [
    [-168, 66], [-160, 70], [-140, 70], [-115, 69], [-95, 69], [-82, 63], [-78, 52],
    [-64, 59], [-55, 52], [-66, 44], [-71, 41], [-76, 35], [-81, 25], [-83, 30],
    [-95, 29], [-97, 22], [-90, 21], [-87, 18], [-83, 10], [-78, 8], [-84, 9],
    [-92, 15], [-105, 20], [-110, 26], [-115, 32], [-122, 38], [-125, 49], [-135, 56],
    [-150, 61], [-162, 58],
  ],
  [
    [-78, 9], [-72, 11], [-61, 10], [-51, 2], [-39, -3], [-35, -8], [-39, -18],
    [-43, -23], [-52, -33], [-62, -41], [-68, -54], [-73, -50], [-72, -33], [-70, -18],
    [-81, -5], [-79, 2],
  ],
  [
    [114, -22], [122, -18], [131, -12], [136, -12], [142, -11], [146, -18],
    [153, -26], [150, -37], [141, -38], [130, -32], [116, -34], [113, -26],
  ],
  [[-52, 60], [-42, 61], [-22, 70], [-18, 81], [-38, 83], [-58, 80], [-65, 75], [-56, 67]],
  [[130, 31], [135, 34], [140, 36], [142, 41], [145, 44], [141, 45], [138, 39], [132, 35]],
  [[120, 18], [122, 18], [126, 7], [123, 6], [121, 13]],
  [[95, 5], [99, 2], [105, -6], [102, -5], [96, 2]],
  [[106, -6], [114, -8], [114, -9], [106, -7]],
  [[109, 1], [115, 5], [118, 1], [116, -3], [111, -3]],
  [[-10, 50], [-4, 58], [2, 53], [-2, 50]],
  [[-180, -72], [-120, -73], [-60, -68], [0, -70], [60, -68], [120, -67], [180, -72], [180, -90], [-180, -90]],
];

const CITY_CORRIDORS = [
  { lon: 106.7, lat: 10.8, spread: 4.0, count: 48 },
  { lon: 105.8, lat: 21.0, spread: 3.6, count: 36 },
  { lon: 108.2, lat: 16.0, spread: 2.8, count: 16 },
  { lon: 100.5, lat: 13.8, spread: 4.2, count: 26 },
  { lon: 103.8, lat: 1.3, spread: 3.2, count: 22 },
  { lon: 114.2, lat: 22.3, spread: 6.0, count: 50 },
  { lon: 121.4, lat: 31.2, spread: 7.5, count: 60 },
  { lon: 116.4, lat: 39.9, spread: 6.8, count: 48 },
  { lon: 139.7, lat: 35.7, spread: 4.8, count: 50 },
  { lon: 127.0, lat: 37.5, spread: 3.0, count: 26 },
  { lon: 77.2, lat: 28.6, spread: 8.5, count: 56 },
  { lon: 72.8, lat: 19.0, spread: 7.0, count: 38 },
  { lon: 55.3, lat: 25.2, spread: 4.2, count: 22 },
  { lon: 31.2, lat: 30.0, spread: 3.8, count: 30 },
  { lon: 12.5, lat: 46.0, spread: 12.5, count: 72 },
  { lon: -74.0, lat: 40.7, spread: 9.5, count: 60 },
  { lon: -118.2, lat: 34.0, spread: 6.8, count: 40 },
  { lon: -46.6, lat: -23.5, spread: 6.0, count: 30 },
  { lon: 151.2, lat: -33.9, spread: 4.2, count: 20 },
];

// ============================================================
// NOISE & TIỆN ÍCH TEXTURE 3D KHÔNG ĐƯỜNG NỐI
// ============================================================
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3JS(x, y, z, octaves = 4) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    v += a * noise3(x * f, y * f, z * f);
    f *= 2.04;
    a *= 0.5;
  }
  return v;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function smoothstepJS(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Chuẩn hóa lọc texture sắc nét từ xa đến gần (mipmaps + anisotropy)
function configureSharpTexture(tex, isSRGB, maxAniso = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tạo texture sắc nét không đường nối cho từng mặt trăng tiêu biểu
function createMoonTexture(moonId, maxAniso = 4) {
  const w = 128;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const clampB = (v) => Math.max(0, Math.min(255, Math.floor(v)));
  const mixC = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

  for (let y = 0; y < h; y++) {
    const lat = (0.5 - y / h) * Math.PI;
    const cosL = Math.cos(lat);
    const sinL = Math.sin(lat);
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const sx = cosL * Math.cos(lon);
      const sy = sinL;
      const sz = cosL * Math.sin(lon);
      const n = fbm3JS(sx * 3.8 + 1.1, sy * 3.8 + 2.3, sz * 3.8, 3);
      const d = fbm3JS(sx * 9.2 + 4.2, sy * 9.2, sz * 9.2 + 1.7, 2);

      let r = 160;
      let g = 160;
      let b = 160;

      if (moonId === 'io') {
        r = mixC(175, 245, n);
        g = mixC(118, 224, n * 0.8 + d * 0.2);
        b = mixC(28, 86, d);
        if (d > 0.72) {
          r = 46;
          g = 34;
          b = 26;
        }
      } else if (moonId === 'europa') {
        const crack = 1 - Math.abs(Math.sin((sx * 6 + sy * 5 + n * 3.2) * Math.PI));
        const isCrack = Math.pow(Math.max(0, crack), 8.0);
        r = mixC(208, 138, isCrack * 0.78);
        g = mixC(218, 110, isCrack * 0.78);
        b = mixC(228, 96, isCrack * 0.78);
      } else if (moonId === 'ganymede') {
        r = mixC(96, 188, n * 0.65 + d * 0.35);
        g = mixC(88, 178, n * 0.65 + d * 0.35);
        b = mixC(82, 166, n * 0.65 + d * 0.35);
      } else if (moonId === 'callisto') {
        const spec = d > 0.72 ? 1.0 : 0.0;
        r = mixC(62, 198, spec * 0.72 + n * 0.24);
        g = mixC(56, 188, spec * 0.72 + n * 0.24);
        b = mixC(52, 178, spec * 0.72 + n * 0.24);
      } else if (moonId === 'titan') {
        const band = 0.5 + 0.5 * Math.sin(sy * 12 + n * 1.4);
        r = mixC(186, 236, band);
        g = mixC(132, 182, band);
        b = mixC(42, 92, band);
      } else if (moonId === 'enceladus') {
        r = mixC(212, 248, n);
        g = mixC(224, 252, n);
        b = mixC(238, 255, n);
      } else if (moonId === 'triton') {
        r = mixC(172, 224, n);
        g = mixC(152, 206, n);
        b = mixC(154, 214, d);
      } else if (moonId === 'charon') {
        const northCap = Math.max(0, sy - 0.54) * 2.2;
        r = mixC(mixC(106, 178, n), 112, northCap);
        g = mixC(mixC(104, 174, n), 58, northCap);
        b = mixC(mixC(108, 178, n), 48, northCap);
      } else {
        r = mixC(76, 152, n * 0.6 + d * 0.4);
        g = mixC(70, 140, n * 0.6 + d * 0.4);
        b = mixC(64, 128, n * 0.6 + d * 0.4);
      }

      const p = (y * w + x) * 4;
      img.data[p] = clampB(r);
      img.data[p + 1] = clampB(g);
      img.data[p + 2] = clampB(b);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureSharpTexture(new THREE.CanvasTexture(c), true, maxAniso);
}

// Tạo texture sắc nét & tương phản cao cho từng hành tinh + Mặt Trăng + Sao Diêm Vương
function createPlanetTextureSet(planetId, maxAniso = 4) {
  const w = 256;
  const h = w / 2;
  const albedoC = document.createElement('canvas');
  albedoC.width = w;
  albedoC.height = h;
  const aCtx = albedoC.getContext('2d');
  const aImg = aCtx.createImageData(w, h);

  const needsBump =
    planetId === 'mercury' ||
    planetId === 'mars' ||
    planetId === 'moon' ||
    planetId === 'venus' ||
    planetId === 'pluto';
  let bumpC = null;
  let bCtx = null;
  let bImg = null;
  if (needsBump) {
    bumpC = document.createElement('canvas');
    bumpC.width = w;
    bumpC.height = h;
    bCtx = bumpC.getContext('2d');
    bImg = bCtx.createImageData(w, h);
  }

  let emissiveC = null;
  let eCtx = null;
  let eImg = null;
  if (planetId === 'venus') {
    emissiveC = document.createElement('canvas');
    emissiveC.width = w;
    emissiveC.height = h;
    eCtx = emissiveC.getContext('2d');
    eImg = eCtx.createImageData(w, h);
  }

  const clampByte = (v) => Math.max(0, Math.min(255, Math.floor(v)));
  const mixC = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const absLat = Math.abs(sinLat);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const lon = u * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      let r = 128;
      let g = 128;
      let b = 128;
      let bump = 128;
      let emR = 0;
      let emG = 0;
      let emB = 0;

      if (planetId === 'mercury') {
        const base = fbm3JS(sx * 3.2 + 1.2, sy * 3.2, sz * 3.2 + 2.4, 4);
        const maria = fbm3JS(sx * 2.4 + 6.1, sy * 2.4 + 1.1, sz * 2.4, 3);
        const fine = fbm3JS(sx * 12.5 + 4.1, sy * 12.5, sz * 12.5 + 1.2, 3);
        const micro = noise3(sx * 28.0, sy * 28.0, sz * 28.0);
        const isDarkBasin = smoothstepJS(0.51, 0.36, maria);
        const cdx = sx - 0.55;
        const cdy = sy - 0.28;
        const cdz = sz - 0.78;
        const caloris = Math.max(0, 1 - Math.sqrt(cdx * cdx + cdy * cdy + cdz * cdz) * 2.7);
        const highland = 0.44 * base + 0.36 * fine + 0.20 * micro;
        const val = mixC(78, 212, highland) * (1 - isDarkBasin * 0.48) + caloris * 26;
        r = val * 1.02;
        g = val * 0.99;
        b = val * 0.95;
        bump = mixC(18, 245, highland * 0.85 - isDarkBasin * 0.14);
      } else if (planetId === 'moon') {
        const base = fbm3JS(sx * 3.4 + 7.1, sy * 3.4 + 2.2, sz * 3.4, 4);
        const mariaField = fbm3JS(sx * 2.2 + 0.8, sy * 2.2 + 3.1, sz * 2.2 + 5.7, 4);
        const detail = fbm3JS(sx * 13.5, sy * 13.5, sz * 13.5, 3);
        const micro = noise3(sx * 30.0, sy * 30.0, sz * 30.0);
        const mareMask = smoothstepJS(0.505, 0.435, mariaField + (detail - 0.5) * 0.16);
        const northBias = smoothstepJS(-0.28, 0.42, sy);
        const combinedMare = Math.min(1, mareMask * (0.65 + northBias * 0.52));

        const brightHighland = mixC(156, 238, base * 0.55 + detail * 0.30 + micro * 0.15);
        const darkMare = mixC(38, 86, detail * 0.65 + micro * 0.35);
        const val = mixC(brightHighland, darkMare, combinedMare);
        r = val;
        g = val * 1.005;
        b = val * 1.022;
        bump = mixC(16, 248, (base * 0.55 + detail * 0.35 + micro * 0.1) * (1 - combinedMare * 0.25));
      } else if (planetId === 'venus') {
        const warp = fbm3JS(sx * 2.8 + 3.0, sy * 4.0, sz * 2.8 + 1.4, 3);
        const lava = fbm3JS(sx * 4.5 + warp * 1.4, sy * 4.8 + warp * 0.8, sz * 4.5 - warp * 1.2, 4);
        const swirl = fbm3JS(sx * 2.2 + warp * 2.0, sy * 8.4 + warp * 0.9, sz * 2.2 - warp * 1.6, 3);
        const vein = Math.pow(Math.max(0, 1 - Math.abs(lava - 0.50) * 7.2), 2.8);
        const t = swirl * 0.52 + lava * 0.48;
        r = mixC(110, 242, t) + vein * 42;
        g = mixC(52, 174, t) + vein * 34;
        b = mixC(14, 66, t) + vein * 10;
        bump = mixC(42, 224, lava * 0.65 + vein * 0.35);
        emR = clampByte(vein * 125 + Math.max(0, t - 0.68) * 90);
        emG = clampByte(vein * 68 + Math.max(0, t - 0.68) * 45);
        emB = clampByte(vein * 12);
      } else if (planetId === 'mars') {
        const n1 = fbm3JS(sx * 2.9 + 2.1, sy * 2.9 + 1.3, sz * 2.9 + 4.7, 4);
        const n2 = fbm3JS(sx * 8.4 + 6.4, sy * 8.4, sz * 8.4 + 2.9, 3);
        const fine = fbm3JS(sx * 18.0, sy * 18.0 + 1.2, sz * 18.0, 2);

        const southCapEdge = -0.865 + (n2 - 0.5) * 0.065;
        const northCapEdge = 0.905 + (n2 - 0.5) * 0.05;
        if (sy < southCapEdge || sy > northCapEdge) {
          const iceSharp =
            sy < southCapEdge
              ? smoothstepJS(southCapEdge + 0.015, southCapEdge - 0.025, sy)
              : smoothstepJS(northCapEdge - 0.015, northCapEdge + 0.025, sy);
          r = mixC(218, 248, iceSharp * 0.8 + fine * 0.2);
          g = mixC(196, 244, iceSharp * 0.8 + fine * 0.2);
          b = mixC(186, 242, iceSharp * 0.8 + fine * 0.2);
          bump = 216;
        } else {
          const beltMask = Math.exp(-Math.pow((sy + 0.10 + (n1 - 0.5) * 0.26) / 0.21, 2.0));
          const lonFocus = Math.exp(-Math.pow((u - 0.28) / 0.26, 2.0));
          const darkRegion = Math.min(
            1,
            Math.max(0, (beltMask * (0.45 + lonFocus * 0.72) + (0.48 - n1) * 1.15) * (0.72 + n2 * 0.45))
          );
          const basalt = smoothstepJS(0.32, 0.74, darkRegion);

          const rustR = mixC(198, 242, n2 * 0.55 + fine * 0.45);
          const rustG = mixC(76, 128, n2 * 0.55 + fine * 0.45);
          const rustB = mixC(28, 56, n2 * 0.55 + fine * 0.45);

          const darkR = mixC(46, 86, fine);
          const darkG = mixC(22, 38, fine);
          const darkB = mixC(14, 24, fine);

          r = mixC(rustR, darkR, basalt * 0.90);
          g = mixC(rustG, darkG, basalt * 0.92);
          b = mixC(rustB, darkB, basalt * 0.90);
          bump = mixC(18, 242, n1 * 0.4 + n2 * 0.35 + fine * 0.25 - basalt * 0.28);
        }
      } else if (planetId === 'jupiter') {
        const turb = fbm3JS(sx * 4.6 + 1.5, sy * 12.5, sz * 4.6 + 3.2, 4);
        const fine = fbm3JS(sx * 11.2 + turb * 1.8, sy * 26.0, sz * 11.2 - turb * 1.4, 3);
        const bandY = sy + (turb - 0.5) * 0.056 + (fine - 0.5) * 0.022;

        const bEZ = Math.exp(-Math.pow(bandY / 0.13, 2.0));
        const bNEB = Math.exp(-Math.pow((bandY - 0.24) / 0.082, 2.0));
        const bSEB = Math.exp(-Math.pow((bandY + 0.27) / 0.092, 2.0));
        const bNTB = Math.exp(-Math.pow((bandY - 0.44) / 0.058, 2.0));
        const bSTB = Math.exp(-Math.pow((bandY + 0.48) / 0.062, 2.0));
        const microWave = 0.5 + 0.5 * Math.sin(bandY * 58.0 + fine * 3.2);

        r = mixC(194, 244, microWave);
        g = mixC(166, 224, microWave);
        b = mixC(132, 194, microWave);

        r = mixC(r, 248, bEZ * 0.72);
        g = mixC(g, 234, bEZ * 0.72);
        b = mixC(b, 206, bEZ * 0.72);

        const beltMix = Math.min(1, (bNEB + bSEB) * 1.05);
        r = mixC(r, mixC(152, 194, fine), beltMix);
        g = mixC(g, mixC(72, 108, fine), beltMix);
        b = mixC(b, mixC(42, 68, fine), beltMix);

        const tempMix = Math.min(1, (bNTB + bSTB) * 0.78);
        r = mixC(r, 138, tempMix);
        g = mixC(g, 108, tempMix);
        b = mixC(b, 86, tempMix);

        const festoonZone = Math.exp(-Math.pow((bandY - 0.12) / 0.032, 2.0));
        const festoonW = Math.max(0, Math.sin(lon * 9 + turb * 5.0));
        r = mixC(r, 98, festoonZone * festoonW * 0.72);
        g = mixC(g, 118, festoonZone * festoonW * 0.72);
        b = mixC(b, 138, festoonZone * festoonW * 0.72);

        for (let oi = 0; oi < 5; oi++) {
          const olon = (oi * 0.19 + 0.12) % 1;
          const odx = (u - olon) * 32.0;
          const ody = (sy + 0.44 + (oi % 2) * 0.05) * 28.0;
          const od = Math.sqrt(odx * odx + ody * ody);
          if (od < 1.0) {
            const wt = Math.cos(od * Math.PI * 0.5) * 0.88;
            r = mixC(r, 248, wt);
            g = mixC(g, 240, wt);
            b = mixC(b, 226, wt);
          }
        }

        const gdx = (u - 0.30) * 11.2;
        const gdy = (sy + 0.33) * 10.6;
        const spotDist = Math.sqrt(gdx * gdx + gdy * gdy);
        if (spotDist < 1.25) {
          if (spotDist >= 0.92) {
            const hollow = Math.cos(((spotDist - 0.92) / 0.33) * Math.PI * 0.5) * 0.72;
            r = mixC(r, 246, hollow);
            g = mixC(g, 228, hollow);
            b = mixC(b, 198, hollow);
          } else {
            const sAng = Math.atan2(gdy, gdx);
            const swirlT = Math.cos((spotDist / 0.92) * Math.PI * 0.5);
            const rings = 0.5 + 0.5 * Math.sin(spotDist * 18.0 + sAng * 2.0 + fine * 2.2);
            r = mixC(r, mixC(180, 232, rings), Math.min(1, swirlT * 1.18));
            g = mixC(g, mixC(50, 98, rings), Math.min(1, swirlT * 1.18));
            b = mixC(b, mixC(28, 60, rings), Math.min(1, swirlT * 0.65));
          }
        }

        const polarDark = Math.pow(absLat, 2.7) * 0.45;
        r *= 1 - polarDark * 0.95;
        g *= 1 - polarDark * 0.90;
        b *= 1 - polarDark * 0.72;
      } else if (planetId === 'saturn') {
        const turb = fbm3JS(sx * 3.0 + 5.1, sy * 16.0, sz * 3.0 + 2.3, 3);
        const fine = fbm3JS(sx * 8.2, sy * 36.0, sz * 8.2 + 1.1, 2);
        const by = sy + (turb - 0.5) * 0.024;
        const band1 = 0.5 + 0.5 * Math.sin(by * 38.0);
        const band2 = 0.5 + 0.5 * Math.cos(by * 16.0 + 0.8);
        const eqBright = Math.exp(-Math.pow(by / 0.22, 2.0));
        const t = band1 * 0.46 + band2 * 0.34 + fine * 0.20;
        r = mixC(174, 240, t) + eqBright * 14;
        g = mixC(148, 218, t) + eqBright * 12;
        b = mixC(104, 166, t) + eqBright * 8;
        if (sy > 0.78) {
          const hexT = Math.min(1, (sy - 0.78) / 0.18 + Math.cos(lon * 6.0) * 0.08);
          r = mixC(r, 92, hexT * 0.75);
          g = mixC(g, 110, hexT * 0.75);
          b = mixC(b, 104, hexT * 0.75);
        } else if (sy < -0.78) {
          const spT = Math.min(1, (-sy - 0.78) / 0.20);
          r = mixC(r, 120, spT * 0.58);
          g = mixC(g, 112, spT * 0.58);
          b = mixC(b, 86, spT * 0.58);
        }
      } else if (planetId === 'uranus') {
        const haze = fbm3JS(sx * 2.4, sy * 6.5, sz * 2.4, 2);
        const band = 0.5 + 0.5 * Math.sin(sy * 14.0 + haze * 0.45);
        const polarHood = Math.max(0, sy - 0.40) * 0.85;
        r = mixC(108, 178, band * 0.45 + polarHood * 0.55);
        g = mixC(204, 242, band * 0.45 + polarHood * 0.55);
        b = mixC(218, 250, band * 0.45 + polarHood * 0.55);
      } else if (planetId === 'neptune') {
        const n = fbm3JS(sx * 4.4 + 1.9, sy * 12.0, sz * 4.4 + 4.4, 3);
        const band = 0.5 + 0.5 * Math.sin(sy * 20.0 + n * 1.4);
        const eqBand = Math.exp(-Math.pow((sy - 0.08) / 0.16, 2.0));
        r = mixC(18, 62, band * 0.75 + eqBand * 0.25);
        g = mixC(58, 138, band * 0.75 + eqBand * 0.25);
        b = mixC(176, 248, band * 0.7 + eqBand * 0.3);
        const streakMask = Math.sin(sy * 28.0 + n * 2.6) > 0.76 && n > 0.54 ? (n - 0.54) * 3.0 : 0;
        const cirrus = Math.min(1, streakMask * (1 - absLat * 0.35));
        r = mixC(r, 238, cirrus);
        g = mixC(g, 248, cirrus);
        b = mixC(b, 255, cirrus);
        const dx = (u - 0.34) * 13.5;
        const dy = (sy + 0.26) * 12.2;
        const sd = Math.sqrt(dx * dx + dy * dy);
        if (sd < 1.15) {
          if (sd < 0.92) {
            const dt = Math.cos((sd / 0.92) * Math.PI * 0.5) * 0.66;
            r *= 1 - dt;
            g *= 1 - dt;
            b *= 1 - dt * 0.55;
          } else if (dy < 0) {
            const ct = Math.cos(((sd - 0.92) / 0.23) * Math.PI * 0.5) * 0.82;
            r = mixC(r, 228, ct);
            g = mixC(g, 244, ct);
            b = mixC(b, 255, ct);
          }
        }
      } else if (planetId === 'pluto') {
        const n = fbm3JS(sx * 4.0 + 1.2, sy * 4.0 + 2.1, sz * 4.0, 4);
        const fine = fbm3JS(sx * 12.5 + 3.4, sy * 12.5, sz * 12.5 + 1.8, 3);
        const cells = noise3(sx * 24.0, sy * 24.0, sz * 24.0);

        const northWarm = smoothstepJS(0.18, 0.82, sy);
        r = mixC(186, 228, n * 0.55 + fine * 0.45 + northWarm * 0.14);
        g = mixC(182, 214, n * 0.55 + fine * 0.45 + northWarm * 0.06);
        b = mixC(184, 198, n * 0.55 + fine * 0.45 - northWarm * 0.06);

        const cthulhuBand = Math.exp(-Math.pow((sy + 0.34 - (u - 0.18) * 0.38 + (n - 0.5) * 0.18) / 0.25, 2.0));
        const cthulhuLon = smoothstepJS(0.46, 0.24, u) * smoothstepJS(0.02, 0.14, u);
        const macula = Math.min(1, cthulhuBand * cthulhuLon * (0.85 + fine * 0.35));
        const macMask = smoothstepJS(0.24, 0.58, macula);
        r = mixC(r, mixC(66, 114, fine), macMask * 0.94);
        g = mixC(g, mixC(34, 54, fine), macMask * 0.94);
        b = mixC(b, mixC(24, 38, fine), macMask * 0.94);

        const fissure =
          macMask > 0.45 && Math.abs(Math.sin((sx * 16 + sy * 11 + n * 4.5) * Math.PI)) > 0.96 ? 0.55 : 0;
        r = mixC(r, 212, fissure);
        g = mixC(g, 198, fissure);
        b = mixC(b, 182, fissure);

        const hx1 = (u - 0.295) * 11.2;
        const hy1 = (sy - 0.04) * 5.2;
        const hx2 = (u - 0.355) * 11.2;
        const hy2 = (sy + 0.06) * 5.6;
        const heart = Math.min(Math.sqrt(hx1 * hx1 + hy1 * hy1), Math.sqrt(hx2 * hx2 + hy2 * hy2));
        if (heart < 1.0) {
          const ht = smoothstepJS(0.98, 0.72, heart);
          const cellShade = 0.94 + 0.06 * cells;
          r = mixC(r, 238 * cellShade, ht * 0.95);
          g = mixC(g, 224 * cellShade, ht * 0.95);
          b = mixC(b, 198 * cellShade, ht * 0.95);
          bump = mixC(bump, 145 + cells * 18, ht * 0.85);
        } else {
          bump = mixC(20, 246, n * 0.45 + fine * 0.40 + cells * 0.15 - macMask * 0.28);
        }
      }

      const p = (y * w + x) * 4;
      aImg.data[p] = clampByte(r);
      aImg.data[p + 1] = clampByte(g);
      aImg.data[p + 2] = clampByte(b);
      aImg.data[p + 3] = 255;

      if (bImg) {
        const bv = clampByte(bump);
        bImg.data[p] = bv;
        bImg.data[p + 1] = bv;
        bImg.data[p + 2] = bv;
        bImg.data[p + 3] = 255;
      }
      if (eImg) {
        eImg.data[p] = emR;
        eImg.data[p + 1] = emG;
        eImg.data[p + 2] = emB;
        eImg.data[p + 3] = 255;
      }
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  if (bCtx && bImg) bCtx.putImageData(bImg, 0, 0);
  if (eCtx && eImg) eCtx.putImageData(eImg, 0, 0);

  // Vẽ hố thiên thạch & tia sáng ejecta rays (Tycho & Copernicus trên Mặt Trăng)
  if (planetId === 'mercury' || planetId === 'moon' || planetId === 'mars' || planetId === 'pluto') {
    const drawCrater = (cx, cy, rad, withRays = false, rayCount = 12, rayPower = 0.55) => {
      if (withRays) {
        aCtx.save();
        aCtx.translate(cx, cy);
        for (let ray = 0; ray < rayCount; ray++) {
          const rAng = (ray / rayCount) * Math.PI * 2 + hash3(cx | 0, ray, 9) * 0.28;
          const rLen = rad * (3.8 + hash3(ray, cy | 0, 5) * 4.2);
          const rg = aCtx.createLinearGradient(0, 0, Math.cos(rAng) * rLen, Math.sin(rAng) * rLen);
          rg.addColorStop(0.0, `rgba(255,255,255,${(rayPower * 0.92).toFixed(2)})`);
          rg.addColorStop(0.35, `rgba(242,240,236,${(rayPower * 0.45).toFixed(2)})`);
          rg.addColorStop(1.0, 'rgba(242,240,236,0)');
          aCtx.strokeStyle = rg;
          aCtx.lineWidth = Math.max(1.2, rad * (0.10 + (ray % 3) * 0.04));
          aCtx.beginPath();
          aCtx.moveTo(0, 0);
          aCtx.lineTo(Math.cos(rAng) * rLen, Math.sin(rAng) * rLen);
          aCtx.stroke();
        }
        aCtx.restore();
      }

      const cg = aCtx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
      cg.addColorStop(0.0, 'rgba(14,12,12,0.52)');
      cg.addColorStop(0.68, 'rgba(24,20,18,0.34)');
      cg.addColorStop(0.86, 'rgba(250,244,236,0.48)');
      cg.addColorStop(1.0, 'rgba(0,0,0,0)');
      aCtx.fillStyle = cg;
      aCtx.beginPath();
      aCtx.arc(cx, cy, rad, 0, Math.PI * 2);
      aCtx.fill();

      if (bCtx) {
        const bg = bCtx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
        bg.addColorStop(0.0, 'rgba(8,8,8,0.88)');
        bg.addColorStop(0.70, 'rgba(30,30,30,0.58)');
        bg.addColorStop(0.90, 'rgba(252,252,252,0.86)');
        bg.addColorStop(1.0, 'rgba(128,128,128,0)');
        bCtx.fillStyle = bg;
        bCtx.beginPath();
        bCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        bCtx.fill();
      }
    };

    if (planetId === 'moon') {
      drawCrater(w * 0.28, h * 0.76, w * 0.018, true, 16, 0.72);
      drawCrater(w * 0.22, h * 0.44, w * 0.014, true, 11, 0.50);
    }

    const craterCount = planetId === 'moon' ? 110 : planetId === 'mercury' ? 102 : planetId === 'mars' ? 68 : 42;
    for (let i = 0; i < craterCount; i++) {
      const cx = hash3(i * 17, planetId.length * 31, 3) * w;
      const cy = (0.08 + hash3(13, i * 29, 7) * 0.84) * h;
      const rad = (planetId === 'mars' ? 2.2 : 2.8) + Math.pow(hash3(i, i * 7, 11), 2.3) * (w * 0.028);
      drawCrater(cx, cy, rad, (planetId === 'moon' || planetId === 'mercury') && i % 14 === 0, 9, 0.36);
    }
  }

  return {
    albedo: configureSharpTexture(new THREE.CanvasTexture(albedoC), true, maxAniso),
    bump: bumpC ? configureSharpTexture(new THREE.CanvasTexture(bumpC), false, maxAniso) : null,
    emissive: emissiveC ? configureSharpTexture(new THREE.CanvasTexture(emissiveC), true, maxAniso) : null,
  };
}

// Tạo lớp mây khí quyển vàng kem riêng cho Sao Kim
function createVenusCloudLayerTexture(maxAniso = 4) {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const lat = (0.5 - y / h) * Math.PI;
    const cosL = Math.cos(lat);
    const sinL = Math.sin(lat);
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const sx = cosL * Math.cos(lon);
      const sy = sinL;
      const sz = cosL * Math.sin(lon);
      const warp = fbm3JS(sx * 2.2, sy * 4.5, sz * 2.2, 3);
      const band = fbm3JS(sx * 2.4 + warp * 1.4, sy * 10.5, sz * 2.4 - warp * 1.4, 3);
      const alpha = Math.max(0, Math.min(255, Math.floor((band - 0.34) * 320)));
      const p = (y * w + x) * 4;
      img.data[p] = 246;
      img.data[p + 1] = 204;
      img.data[p + 2] = 122;
      img.data[p + 3] = alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureSharpTexture(new THREE.CanvasTexture(c), true, maxAniso);
}

// Tạo texture vành đai Sao Thổ (D, C, B, khe Cassini, A, Encke, F)
function createSaturnRingTexture() {
  const w = 512;
  const h = 16;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);

  for (let x = 0; x < w; x++) {
    const t = x / (w - 1);
    let r = 212;
    let g = 190;
    let b = 152;
    let a = 0;

    if (t < 0.06) {
      a = 0.0;
    } else if (t < 0.14) {
      // Ring C (crepe, mờ trong suốt)
      a = 0.16 + 0.10 * Math.sin(t * 180);
      r = 158;
      g = 142;
      b = 118;
    } else if (t < 0.56) {
      // Ring B (sáng & dày đặc nhất)
      const ripple = 0.5 + 0.5 * Math.sin(t * 220) * Math.cos(t * 75);
      a = 0.72 + ripple * 0.24;
      r = 212 + ripple * 34;
      g = 186 + ripple * 30;
      b = 142 + ripple * 26;
    } else if (t < 0.635) {
      // Khe Cassini tối sắc nét
      a = 0.04;
    } else if (t < 0.90) {
      // Ring A + khe Encke hẹp
      const encke = t > 0.835 && t < 0.85 ? 0.05 : 1.0;
      const ripple = 0.5 + 0.5 * Math.sin(t * 190);
      a = (0.50 + ripple * 0.20) * encke;
      r = 194 + ripple * 24;
      g = 176 + ripple * 22;
      b = 144 + ripple * 18;
    } else if (t > 0.94 && t < 0.962) {
      // Ring F mảnh
      a = 0.34;
      r = 218;
      g = 204;
      b = 178;
    }

    for (let y = 0; y < h; y++) {
      const p = (y * w + x) * 4;
      img.data[p] = Math.min(255, Math.floor(r));
      img.data[p + 1] = Math.min(255, Math.floor(g));
      img.data[p + 2] = Math.min(255, Math.floor(b));
      img.data[p + 3] = Math.min(255, Math.floor(a * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tạo texture vành đai băng mảnh cho Sao Thiên Vương
function createUranusRingTexture() {
  const w = 256;
  const h = 8;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const bands = [
    { pos: 0.18, width: 3, alpha: 0.18 },
    { pos: 0.34, width: 2, alpha: 0.22 },
    { pos: 0.52, width: 4, alpha: 0.28 },
    { pos: 0.72, width: 2, alpha: 0.24 },
    { pos: 0.88, width: 5, alpha: 0.40 },
  ];
  bands.forEach((b) => {
    ctx.fillStyle = `rgba(186, 238, 250, ${b.alpha})`;
    ctx.fillRect(b.pos * w, 0, b.width, h);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tạo bộ bản đồ Trái Đất dự phòng (lục địa thật từ CONTINENT_POLYGONS)
function createProceduralEarthTextures(maxAniso = 4) {
  const w = 256;
  const h = w / 2;
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const maskC = makeCanvas();
  const mCtx = maskC.getContext('2d');
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, w, h);
  mCtx.fillStyle = '#ffffff';
  mCtx.filter = 'blur(2px)';
  CONTINENT_POLYGONS.forEach((poly) => {
    mCtx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const x = ((lon + 180) / 360) * w;
      const y = ((90 - lat) / 180) * h;
      if (i === 0) mCtx.moveTo(x, y);
      else mCtx.lineTo(x, y);
    });
    mCtx.closePath();
    mCtx.fill();
  });
  mCtx.filter = 'none';
  const maskData = mCtx.getImageData(0, 0, w, h).data;

  const dayC = makeCanvas();
  const bumpC = makeCanvas();
  const waterC = makeCanvas();
  const nightC = makeCanvas();
  const cloudC = makeCanvas();

  const dCtx = dayC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const wCtx = waterC.getContext('2d');
  const nCtx = nightC.getContext('2d');
  const cCtx = cloudC.getContext('2d');

  const dImg = dCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const wImg = wCtx.createImageData(w, h);
  const cImg = cCtx.createImageData(w, h);

  const clampByte = (v) => Math.max(0, Math.min(255, Math.floor(v)));

  for (let y = 0; y < h; y++) {
    const latDeg = 90 - (y / h) * 180;
    const lat = (latDeg * Math.PI) / 180;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const absLatDeg = Math.abs(latDeg);

    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      const p = (y * w + x) * 4;
      const baseMask = maskData[p] / 255;
      const coastNoise = fbm3JS(sx * 4.5 + 1.4, sy * 4.5 + 0.7, sz * 4.5 + 2.3, 4);
      const ridgeNoise = fbm3JS(sx * 10.5 + 4.1, sy * 10.5 + 2.9, sz * 10.5 + 1.1, 3);
      const landVal = baseMask + (coastNoise - 0.5) * 0.28;
      const isPolar = absLatDeg > 71 + (coastNoise - 0.5) * 8;

      let r;
      let g;
      let b;
      let bump;
      let water;
      if (landVal < 0.48 && !isPolar) {
        const shelf = Math.max(0, (landVal - 0.26) / 0.22);
        r = 6 + shelf * 28;
        g = 36 + shelf * 92;
        b = 104 + shelf * 92;
        bump = 0;
        water = 255;
      } else {
        const elev = Math.max(0, Math.min(1, (landVal - 0.48) * 2.1 + (ridgeNoise - 0.45) * 0.5));
        bump = 65 + elev * 190;
        water = isPolar ? 70 : 0;

        if (isPolar || elev > 0.84) {
          r = 232;
          g = 240;
          b = 248;
        } else if (absLatDeg > 16 && absLatDeg < 34 && coastNoise > 0.36 && coastNoise < 0.74) {
          r = 178 + ridgeNoise * 36;
          g = 146 + ridgeNoise * 26;
          b = 92 + ridgeNoise * 16;
        } else if (elev > 0.62) {
          r = 112 + ridgeNoise * 28;
          g = 98 + ridgeNoise * 22;
          b = 82 + ridgeNoise * 16;
        } else if (absLatDeg < 26) {
          r = 24 + ridgeNoise * 24;
          g = 86 + ridgeNoise * 44;
          b = 38 + ridgeNoise * 16;
        } else {
          r = 46 + ridgeNoise * 34;
          g = 96 + ridgeNoise * 38;
          b = 46 + ridgeNoise * 18;
        }
      }

      const warp = fbm3JS(sx * 2.5 + 3.1, sy * 2.5 + 1.5, sz * 2.5 + 6.4, 2);
      const cloudN = fbm3JS(sx * 4.2 + warp * 1.2, sy * 4.8 - warp * 0.6, sz * 4.2 + warp * 0.9, 3);
      const cloudAlpha = clampByte((cloudN - 0.55) * 520);

      dImg.data[p] = clampByte(r);
      dImg.data[p + 1] = clampByte(g);
      dImg.data[p + 2] = clampByte(b);
      dImg.data[p + 3] = 255;

      const bv = clampByte(bump);
      bImg.data[p] = bv;
      bImg.data[p + 1] = bv;
      bImg.data[p + 2] = bv;
      bImg.data[p + 3] = 255;

      const wv = clampByte(water);
      wImg.data[p] = wv;
      wImg.data[p + 1] = wv;
      wImg.data[p + 2] = wv;
      wImg.data[p + 3] = 255;

      cImg.data[p] = 255;
      cImg.data[p + 1] = 255;
      cImg.data[p + 2] = 255;
      cImg.data[p + 3] = cloudAlpha;
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  wCtx.putImageData(wImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  nCtx.fillStyle = '#000000';
  nCtx.fillRect(0, 0, w, h);
  CITY_CORRIDORS.forEach((city, cIdx) => {
    for (let i = 0; i < city.count; i++) {
      const rx = (hash2(cIdx * 31 + i, i * 17) - 0.5) * 2 * city.spread;
      const ry = (hash2(i * 23, cIdx * 43 + i) - 0.5) * 2 * city.spread * 0.65;
      const px = ((city.lon + rx + 180) / 360) * w;
      const py = ((90 - (city.lat + ry)) / 180) * h;
      const ix = Math.max(0, Math.min(w - 1, Math.floor(px)));
      const iy = Math.max(0, Math.min(h - 1, Math.floor(py)));
      if (maskData[(iy * w + ix) * 4] > 90) {
        const rad = 0.9 + hash2(i, cIdx) * 1.9;
        const grad = nCtx.createRadialGradient(px, py, 0.1, px, py, rad * 2.0);
        grad.addColorStop(0, 'rgba(255, 224, 130, 0.95)');
        grad.addColorStop(0.5, 'rgba(251, 146, 60, 0.52)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        nCtx.fillStyle = grad;
        nCtx.beginPath();
        nCtx.arc(px, py, rad * 2.0, 0, Math.PI * 2);
        nCtx.fill();
      }
    }
  });

  return {
    day: configureSharpTexture(new THREE.CanvasTexture(dayC), true, maxAniso),
    bump: configureSharpTexture(new THREE.CanvasTexture(bumpC), false, maxAniso),
    water: configureSharpTexture(new THREE.CanvasTexture(waterC), false, maxAniso),
    night: configureSharpTexture(new THREE.CanvasTexture(nightC), true, maxAniso),
    clouds: configureSharpTexture(new THREE.CanvasTexture(cloudC), false, maxAniso),
  };
}

// Quầng sáng quang học cho lõi Mặt Trời, flare & hào quang chữ UEF
function createOpticalSunTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.14, 'rgba(255,244,210,0.85)');
  g.addColorStop(0.38, 'rgba(255,165,64,0.30)');
  g.addColorStop(0.72, 'rgba(235,88,24,0.06)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Starburst bình minh trắng-xanh trên đỉnh đường chân trời Trái Đất
function createSunriseStarburstTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;

  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.10, 'rgba(224,242,254,0.92)');
  g.addColorStop(0.28, 'rgba(125,211,252,0.42)');
  g.addColorStop(0.65, 'rgba(56,189,248,0.08)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cx);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 8);
    const len = i % 2 === 0 ? cx * 0.96 : cx * 0.58;
    const w = i % 2 === 0 ? 5.5 : 3.0;
    const sg = ctx.createLinearGradient(-len, 0, len, 0);
    sg.addColorStop(0, 'rgba(186,230,253,0)');
    sg.addColorStop(0.46, 'rgba(240,249,255,0.65)');
    sg.addColorStop(0.5, 'rgba(255,255,255,1)');
    sg.addColorStop(0.54, 'rgba(240,249,255,0.65)');
    sg.addColorStop(1, 'rgba(186,230,253,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-len, -w / 2, len * 2, w);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Vệt lóa anamorphic ngang
function createAnamorphicFlareTexture() {
  const w = 512;
  const h = 48;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, h / 2, w, h / 2);
  g.addColorStop(0.0, 'rgba(56, 189, 248, 0)');
  g.addColorStop(0.28, 'rgba(56, 189, 248, 0.22)');
  g.addColorStop(0.46, 'rgba(224, 242, 254, 0.85)');
  g.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.54, 'rgba(224, 242, 254, 0.85)');
  g.addColorStop(0.72, 'rgba(56, 189, 248, 0.22)');
  g.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, h / 2 - 3, w, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Gai nhiễu xạ X-class Flare trên bề mặt Mặt Trời NASA SDO
function createDiffractionSpikeTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;

  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx * 0.65);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,240,180,0.92)');
  g.addColorStop(0.45, 'rgba(255,140,40,0.35)');
  g.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cx);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? cx : cx * 0.68;
    const sg = ctx.createLinearGradient(-len, 0, len, 0);
    sg.addColorStop(0, 'rgba(255,170,50,0)');
    sg.addColorStop(0.45, 'rgba(255,245,200,0.82)');
    sg.addColorStop(0.5, 'rgba(255,255,255,1)');
    sg.addColorStop(0.55, 'rgba(255,245,200,0.82)');
    sg.addColorStop(1, 'rgba(255,170,50,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-len, -2.5, len * 2, 5);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Cột bão hòa cảm biến CCD dọc đặc trưng của kính thiên văn NASA SDO
function createCCDBleedTexture() {
  const w = 64;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const vg = ctx.createLinearGradient(0, 0, 0, h);
  vg.addColorStop(0.0, 'rgba(255, 65, 20, 0)');
  vg.addColorStop(0.18, 'rgba(255, 110, 30, 0.55)');
  vg.addColorStop(0.48, 'rgba(255, 250, 225, 0.98)');
  vg.addColorStop(0.52, 'rgba(255, 250, 225, 0.98)');
  vg.addColorStop(0.82, 'rgba(255, 110, 30, 0.55)');
  vg.addColorStop(1.0, 'rgba(255, 65, 20, 0)');
  ctx.fillStyle = vg;
  ctx.fillRect(w * 0.41, 0, w * 0.18, h);

  const hg = ctx.createLinearGradient(0, 0, w, 0);
  hg.addColorStop(0.0, 'rgba(255, 100, 30, 0)');
  hg.addColorStop(0.35, 'rgba(255, 130, 40, 0.25)');
  hg.addColorStop(0.5, 'rgba(255, 255, 255, 0.65)');
  hg.addColorStop(0.65, 'rgba(255, 130, 40, 0.25)');
  hg.addColorStop(1.0, 'rgba(255, 100, 30, 0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = hg;
  ctx.fillRect(0, h * 0.12, w, h * 0.76);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Sprite đốm sao mịn nền vũ trụ
function createStarSpriteTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(224,242,254,0.68)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Sprite sao 4 cánh sắc nét cho các vì sao bay quanh chữ UEF
function createBrightOrbitStarTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;

  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx * 0.65);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.16, 'rgba(255,252,235,0.95)');
  g.addColorStop(0.36, 'rgba(186,230,253,0.48)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cx);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    const sg = ctx.createLinearGradient(0, 0, cx * 0.94, 0);
    sg.addColorStop(0.0, 'rgba(255,255,255,0.98)');
    sg.addColorStop(0.42, 'rgba(224,242,254,0.62)');
    sg.addColorStop(1.0, 'rgba(224,242,254,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(cx * 0.94, 0);
    ctx.lineTo(0, 4.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Tinh vân vũ trụ đỏ ấm & xanh thẫm cực dịu (giữ độ tương phản nền đen sâu)
function createCrimsonNebulaTexture() {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const g1 = ctx.createRadialGradient(w * 0.42, h * 0.52, 20, w * 0.42, h * 0.52, 390);
  g1.addColorStop(0, 'rgba(180, 68, 22, 0.34)');
  g1.addColorStop(0.55, 'rgba(120, 32, 16, 0.14)');
  g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(w * 0.72, h * 0.40, 10, w * 0.72, h * 0.40, 330);
  g2.addColorStop(0, 'rgba(30, 84, 168, 0.28)');
  g2.addColorStop(0.6, 'rgba(18, 42, 98, 0.12)');
  g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tạo lõi chữ "UEF" phát sáng sắc nét khớp 100% vị trí từng chữ với hạt 3D
function createUEFCoreWordmarkTexture(maxAniso = 4) {
  const w = 1536;
  const h = 480;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = '900 396px "Orbitron", "Space Grotesk", "Arial Black", system-ui, sans-serif';

  const centers = [
    { ch: 'U', x: 315 },
    { ch: 'E', x: 768 },
    { ch: 'F', x: 1221 },
  ];

  // Viền tối dày và bóng sâu tách nền giúp chữ đọc cực rõ trên tia sáng bình minh
  ctx.shadowColor = 'rgba(2, 6, 23, 0.98)';
  ctx.shadowBlur = 34;
  ctx.lineWidth = 24;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.96)';
  centers.forEach(({ ch, x }) => ctx.strokeText(ch, x, 248));

  ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
  centers.forEach(({ ch, x }) => ctx.fillText(ch, x, 248));

  // Lớp chữ chính nổi bật sắc nét với hào quang vàng - xanh vừa phải
  ctx.shadowColor = 'rgba(56, 189, 248, 0.72)';
  ctx.shadowBlur = 26;
  const grad = ctx.createLinearGradient(0, 92, 0, 404);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.45, '#fef9c3');
  grad.addColorStop(0.78, '#fde047');
  grad.addColorStop(1.0, '#bae6fd');
  ctx.fillStyle = grad;
  centers.forEach(({ ch, x }) => ctx.fillText(ch, x, 248));

  // Viền sáng sắc cạnh bên trong
  ctx.shadowBlur = 0;
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  centers.forEach(({ ch, x }) => ctx.strokeText(ch, x, 248));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

// Lấy mẫu tọa độ 3D từ đúng chữ "U", "E", "F" để các phần tử bay hội tụ từng chữ
function sampleUEFParticles(planeW, planeH, maxPoints = 3000, maxCrystals = 540) {
  const w = 1536;
  const h = 480;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 396px "Orbitron", "Space Grotesk", "Arial Black", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('U', 315, 248);
  ctx.fillText('E', 768, 248);
  ctx.fillText('F', 1221, 248);

  const data = ctx.getImageData(0, 0, w, h).data;
  const candidates = [];
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 140) {
        const u = x / w;
        const v = y / h;
        const tx = (u - 0.5) * planeW;
        const ty = (0.5 - v) * planeH;
        const tz = (Math.random() - 0.5) * 0.08;
        const letterIdx = u < 0.35 ? 0 : u < 0.65 ? 1 : 2;
        candidates.push({ tx, ty, tz, letterIdx, u });
      }
    }
  }

  // Trộn ngẫu nhiên mảng ứng viên (Fisher-Yates)
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  const count = Math.min(maxPoints, candidates.length);
  const startPos = new Float32Array(count * 3);
  const targetPos = new Float32Array(count * 3);
  const letterArr = new Float32Array(count);
  const seedArr = new Float32Array(count);
  const colorArr = new Float32Array(count * 3);
  const sizeArr = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const pt = candidates[i];
    targetPos[i * 3] = pt.tx;
    targetPos[i * 3 + 1] = pt.ty;
    targetPos[i * 3 + 2] = pt.tz;

    const r = 1.6 + Math.random() * 2.8;
    const ang = Math.random() * Math.PI * 2;
    startPos[i * 3] = pt.tx * 2.2 + Math.cos(ang) * r;
    startPos[i * 3 + 1] = pt.ty * 2.4 + Math.sin(ang) * r * 0.72;
    startPos[i * 3 + 2] = (Math.random() - 0.35) * 3.8;

    letterArr[i] = pt.letterIdx;
    seedArr[i] = Math.random();
    sizeArr[i] = 1.25 + Math.random() * 1.9;

    const t = Math.random();
    const col =
      t > 0.65
        ? new THREE.Color('#ffffff')
        : t > 0.32
          ? new THREE.Color('#fde047')
          : new THREE.Color('#7dd3fc');
    colorArr[i * 3] = col.r;
    colorArr[i * 3 + 1] = col.g;
    colorArr[i * 3 + 2] = col.b;
  }

  const crystalCount = Math.min(maxCrystals, Math.floor(candidates.length * 0.4));
  const crystals = [];
  for (let i = 0; i < crystalCount; i++) {
    const pt = candidates[(i * 3) % candidates.length];
    const r = 1.4 + Math.random() * 2.6;
    const ang = Math.random() * Math.PI * 2;
    crystals.push({
      tx: pt.tx,
      ty: pt.ty,
      tz: pt.tz + (Math.random() - 0.5) * 0.05,
      sx: pt.tx * 2.1 + Math.cos(ang) * r,
      sy: pt.ty * 2.2 + Math.sin(ang) * r * 0.68,
      sz: (Math.random() - 0.35) * 3.4,
      letterIdx: pt.letterIdx,
      seed: Math.random(),
      scale: 0.008 + Math.random() * 0.011,
    });
  }

  return { count, startPos, targetPos, letterArr, seedArr, colorArr, sizeArr, crystals };
}

// ============================================================
// STAGE 2: VŨ TRỤ HỆ MẶT TRỜI 3D -> BÌNH MINH BÁN CẦU -> HỘI TỤ UEF
// ============================================================
/** Starts the extracted scene. The public options contract lives in the adjacent declaration. */
export function mountSolarOrbit(container, options) {
  const read = key => ({ get current() { return options.controls.current[key]; } });
  const viewModeRef = read('view'), focusPlanetRef = read('planet'), isPausedRef = read('paused');
  const sdoOpticsRef = read('optics'), flareRef = read('flare'), plasmaSpeedRef = read('plasma'), nebulaRef = read('nebula');
  const earthMatRef = { current: null }, cloudMatRef = { current: null };
  const elapsedRef = { current: 0 }, assembledRef = { current: false };
  const yawOffsetRef = { current: 0 }, pitchOffsetRef = { current: 0 }, zoomOffsetRef = { current: 0 };
  const setWebglError = options.onError;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError('Trình duyệt hiện tại không hỗ trợ WebGL 3D. Vui lòng bật tăng tốc phần cứng.');
      return;
    }

    const smallScreen = container.clientWidth <= 600;
    const dpr = Math.min(window.devicePixelRatio || 1, smallScreen ? 1.35 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    // Keep third-party notices with production assets without changing any application screen.
    renderer.domElement.dataset.threeLicense = new URL('./assets/three-LICENSE.txt', import.meta.url).href;
    renderer.domElement.dataset.textureLicense = new URL('./assets/three-globe-LICENSE.txt', import.meta.url).href;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#010205');

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.08,
      600
    );
    camera.position.set(0.0, 13.5, 44.0);

    let isDisposed = false;
    let rafId = 0, renderFrame = null, lastFrameTime = performance.now();
    let painted = false, settleFrames = 0;
    const wake = () => {
      if (!isDisposed && !document.hidden && !rafId && renderFrame) rafId = requestAnimationFrame(renderFrame);
    };
    const visibility = () => {
      cancelAnimationFrame(rafId); rafId = 0; lastFrameTime = performance.now();
      if (!document.hidden) wake();
    };
    const contextLost = event => { event.preventDefault(); cancelAnimationFrame(rafId); rafId = 0; setWebglError('Cảnh 3D đã dừng. Đang mở không gian làm việc của bạn.'); };
    document.addEventListener('visibilitychange', visibility);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);

    const disposableGeos = [];
    const disposableMats = [];
    const disposableTexs = [];
    const trackGeo = (g) => { disposableGeos.push(g); return g; };
    const trackMat = (m) => { disposableMats.push(m); return m; };
    const trackTex = (t) => { if (t) disposableTexs.push(t); return t; };

    let onResize;
    let onPointerDown;
    let onPointerMove;
    let onPointerUp;
    let onWheel;

    try {
      const procTex = createProceduralEarthTextures(maxAniso);
      Object.values(procTex).forEach(trackTex);
      const nebulaTex = trackTex(createCrimsonNebulaTexture());
      const starSpriteTex = trackTex(createStarSpriteTexture());
      const sunDiscTex = trackTex(createOpticalSunTexture());
      const sunriseStarburstTex = trackTex(createSunriseStarburstTexture());
      const flareTex = trackTex(createAnamorphicFlareTexture());
      const spikeTex = trackTex(createDiffractionSpikeTexture());
      const ccdTex = trackTex(createCCDBleedTexture());
      const uefCoreTex = trackTex(createUEFCoreWordmarkTexture(maxAniso));
      const orbitStarTex = trackTex(createBrightOrbitStarTexture());

      // ------------------------------------------------------------
      // 1. NỀN VŨ TRỤ ĐEN SÂU & ÁNH SÁNG TƯƠNG PHẢN CAO TỪ MẶT TRỜI
      // ------------------------------------------------------------
      const sunWorldPos = new THREE.Vector3(0, 0, 0);
      const ambientLight = new THREE.AmbientLight('#1e293b', 0.14);
      scene.add(ambientLight);
      const hemiLight = new THREE.HemisphereLight('#64748b', '#000000', 0.08);
      scene.add(hemiLight);

      const sunLight = new THREE.PointLight('#fff6e5', 3.45, 0, 0);
      sunLight.position.copy(sunWorldPos);
      scene.add(sunLight);

      const starCount = smallScreen ? 1800 : 3200;
      const starPos = new Float32Array(starCount * 3);
      const starCol = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const r = 130 + Math.random() * 220;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        starPos[i * 3 + 1] = r * Math.cos(phi);
        starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

        const t = Math.random();
        const col =
          t > 0.85
            ? new THREE.Color('#fde68a')
            : t > 0.56
              ? new THREE.Color('#bae6fd')
              : new THREE.Color('#ffffff');
        starCol[i * 3] = col.r;
        starCol[i * 3 + 1] = col.g;
        starCol[i * 3 + 2] = col.b;
      }

      const starGeo = trackGeo(new THREE.BufferGeometry());
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
      const starMat = trackMat(new THREE.PointsMaterial({
        size: 0.44,
        map: starSpriteTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      const bgStars = new THREE.Points(starGeo, starMat);
      scene.add(bgStars);

      const nebulaGeo = trackGeo(new THREE.PlaneGeometry(180, 92));
      const nebulaMat = trackMat(new THREE.MeshBasicMaterial({
        map: nebulaTex,
        transparent: true,
        opacity: nebulaRef.current,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      const nebulaMesh = new THREE.Mesh(nebulaGeo, nebulaMat);
      nebulaMesh.position.set(16, 4, -76);
      nebulaMesh.rotation.z = -0.14;
      scene.add(nebulaMesh);

      // ------------------------------------------------------------
      // 2. MẶT TRỜI NASA SDO EUV ĐA LỚP TẠI TÂM (0, 0, 0)
      // ------------------------------------------------------------
      const SUN_RADIUS = 3.1;
      const sunGroup = new THREE.Group();
      sunGroup.position.copy(sunWorldPos);
      scene.add(sunGroup);

      const snoiseGLSL = /* glsl */ `
        vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
        vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
        float snoise(vec3 v) {
          const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
          const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
          vec3 i = floor(v + dot(v, C.yyy));
          vec3 x0 = v - i + dot(i, C.xxx);
          vec3 g = step(x0.yzx, x0.xyz);
          vec3 l = 1.0 - g;
          vec3 i1 = min(g.xyz, l.zxy);
          vec3 i2 = max(g.xyz, l.zxy);
          vec3 x1 = x0 - i1 + C.xxx;
          vec3 x2 = x0 - i2 + C.yyy;
          vec3 x3 = x0 - D.yyy;
          i = mod289(i);
          vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
          float n_ = 0.142857142857;
          vec3 ns = n_ * D.wyz - D.xzx;
          vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
          vec4 x_ = floor(j * ns.z);
          vec4 y_ = floor(j - 7.0 * x_);
          vec4 x = x_ * ns.x + ns.yyyy;
          vec4 y = y_ * ns.x + ns.yyyy;
          vec4 h = 1.0 - abs(x) - abs(y);
          vec4 b0 = vec4(x.xy, y.xy);
          vec4 b1 = vec4(x.zw, y.zw);
          vec4 s0 = floor(b0) * 2.0 + 1.0;
          vec4 s1 = floor(b1) * 2.0 + 1.0;
          vec4 sh = -step(h, vec4(0.0));
          vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
          vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
          vec3 p0 = vec3(a0.xy, h.x);
          vec3 p1 = vec3(a0.zw, h.y);
          vec3 p2 = vec3(a1.xy, h.z);
          vec3 p3 = vec3(a1.zw, h.w);
          vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
          p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
          vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
          m = m * m;
          return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
        }
        float fbmS(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * snoise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }
      `;

      // Lớp A: Quả cầu plasma quang cầu EUV 304Å sôi sục không đường nối
      const sunCoreGeo = trackGeo(new THREE.SphereGeometry(SUN_RADIUS, 96, 72));
      const sunCoreMat = trackMat(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
        vertexShader: /* glsl */ `
          varying vec3 vObjPos;
          varying vec3 vNormalWorld;
          varying vec3 vPosWorld;
          void main() {
            vObjPos = normalize(position);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vPosWorld = wp.xyz;
            vNormalWorld = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform float uTime;
          uniform float uIntensity;
          varying vec3 vObjPos;
          varying vec3 vNormalWorld;
          varying vec3 vPosWorld;
          ${snoiseGLSL}
          void main() {
            vec3 p = vObjPos * 2.4;
            float t = uTime * 0.14;
            vec3 q = vec3(fbmS(p + vec3(0.0, t, 0.0)), fbmS(p + vec3(5.2, 1.3, -t)), fbmS(p + vec3(1.7, 9.2, t * 0.6)));
            vec3 r = vec3(fbmS(p + 2.4 * q + vec3(1.7, 9.2, t * 0.5)), fbmS(p + 2.4 * q + vec3(8.3, 2.8, -t * 0.4)), 0.0);
            float n = fbmS(p + 2.1 * r);
            float fine = snoise(vObjPos * 14.0 + vec3(t * 1.4, -t * 1.1, t * 0.8));

            float euv = clamp(0.46 + n * 0.52 + fine * 0.16, 0.0, 1.0);
            float activeLat = exp(-pow((abs(vObjPos.y) - 0.28) * 5.0, 2.0));
            float plage = smoothstep(0.60, 0.88, euv) * (0.4 + activeLat * 0.85);
            euv = clamp(euv + plage * 0.24, 0.0, 1.0);

            // Bảng màu NASA SDO EUV (nâu đen -> đỏ than -> đồng -> cam rực -> vàng -> trắng)
            vec3 col = mix(vec3(0.14, 0.02, 0.005), vec3(0.55, 0.08, 0.01), smoothstep(0.0, 0.30, euv));
            col = mix(col, vec3(0.92, 0.30, 0.02), smoothstep(0.28, 0.55, euv));
            col = mix(col, vec3(1.0, 0.72, 0.12), smoothstep(0.52, 0.78, euv));
            col = mix(col, vec3(1.0, 0.98, 0.86), smoothstep(0.76, 0.96, euv));

            vec3 V = normalize(cameraPosition - vPosWorld);
            float rim = pow(1.0 - max(dot(normalize(vNormalWorld), V), 0.0), 2.8);
            col += vec3(1.0, 0.55, 0.10) * rim * 0.75;
            gl_FragColor = vec4(col * (0.9 + uIntensity * 0.32), 1.0);
          }
        `,
      }));
      const sunCoreMesh = new THREE.Mesh(sunCoreGeo, sunCoreMat);
      sunGroup.add(sunCoreMesh);

      // Lớp B: Viền gai spicule sắc ký quyển
      const spiculeGeo = trackGeo(new THREE.SphereGeometry(SUN_RADIUS * 1.055, 64, 48));
      const spiculeMat = trackMat(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        vertexShader: /* glsl */ `
          varying vec3 vObjPos; varying vec3 vNormalWorld; varying vec3 vPosWorld;
          void main() {
            vObjPos = normalize(position);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vPosWorld = wp.xyz;
            vNormalWorld = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform float uTime;
          varying vec3 vObjPos; varying vec3 vNormalWorld; varying vec3 vPosWorld;
          ${snoiseGLSL}
          void main() {
            vec3 V = normalize(cameraPosition - vPosWorld);
            float rim = pow(clamp(0.76 - dot(normalize(vNormalWorld), V), 0.0, 1.0), 3.2);
            float spikes = 0.5 + 0.5 * snoise(vObjPos * 18.0 + vec3(uTime * 0.6, -uTime * 0.4, 0.0));
            vec3 col = mix(vec3(0.96, 0.32, 0.04), vec3(1.0, 0.82, 0.24), spikes);
            gl_FragColor = vec4(col, rim * (0.42 + spikes * 0.48));
          }
        `,
      }));
      sunGroup.add(new THREE.Mesh(spiculeGeo, spiculeMat));

      // Lớp C: 18 vòng từ trường plasma 3D uốn cong (Coronal Loops)
      const loopMatSharedList = [];
      for (let i = 0; i < 18; i++) {
        const lat = (hash3(i, 1, 7) - 0.5) * 1.45;
        const lon = (i / 18) * Math.PI * 2 + hash3(i, 5, 2) * 0.4;
        const baseDir = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).normalize();
        const tangent = new THREE.Vector3(-Math.sin(lon), 0.15 * Math.cos(i), Math.cos(lon)).normalize();
        const span = 0.34 + hash3(i, 9, 3) * 0.38;
        const archH = 0.28 + hash3(i, 3, 8) * 0.56;

        const p0 = baseDir.clone().addScaledVector(tangent, -span).normalize().multiplyScalar(SUN_RADIUS * 0.99);
        const p3 = baseDir.clone().addScaledVector(tangent, span).normalize().multiplyScalar(SUN_RADIUS * 0.99);
        const p1 = baseDir.clone().addScaledVector(tangent, -span * 0.42).normalize().multiplyScalar(SUN_RADIUS + archH);
        const p2 = baseDir.clone().addScaledVector(tangent, span * 0.42).normalize().multiplyScalar(SUN_RADIUS + archH);

        const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
        const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.032 + (i % 3) * 0.012, 6, false));
        const loopMat = trackMat(new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uSeed: { value: i * 1.37 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
          `,
          fragmentShader: /* glsl */ `
            precision highp float;
            uniform float uTime;
            uniform float uSeed;
            varying vec2 vUv;
            void main() {
              float archFade = sin(vUv.x * 3.14159265);
              float packet = 0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 2.2 + uSeed);
              vec3 col = mix(vec3(1.0, 0.36, 0.04), vec3(1.0, 0.92, 0.52), packet * archFade);
              gl_FragColor = vec4(col, archFade * (0.28 + packet * 0.52));
            }
          `,
        }));
        sunGroup.add(new THREE.Mesh(tubeGeo, loopMat));
        loopMatSharedList.push(loopMat);
      }

      // Lớp D: Quầng nhật hoa lửa bất đối xứng (Corona billboard)
      const coronaGeo = trackGeo(new THREE.PlaneGeometry(SUN_RADIUS * 4.4, SUN_RADIUS * 4.4));
      const coronaMat = trackMat(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 1.0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform float uTime;
          uniform float uIntensity;
          varying vec2 vUv;
          ${snoiseGLSL}
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;
            float ang = atan(p.y, p.x);
            vec3 dir = vec3(cos(ang) * 2.2, sin(ang) * 2.2, uTime * 0.16);
            float stream = 0.5 + 0.5 * fbmS(dir * 1.8);
            float streak = 0.5 + 0.5 * snoise(vec3(cos(ang) * 6.5, sin(ang) * 6.5, r * 2.2 - uTime * 0.35));
            float radial = smoothstep(1.0, 0.36, r) * smoothstep(0.28, 0.44, r);
            float corona = radial * (0.35 + stream * 0.45 + streak * 0.32);
            vec3 col = mix(vec3(0.85, 0.18, 0.02), vec3(1.0, 0.68, 0.16), stream * 0.65 + (1.0 - r) * 0.35);
            gl_FragColor = vec4(col, corona * 0.62 * clamp(uIntensity, 0.3, 1.6));
          }
        `,
      }));
      const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
      sunGroup.add(coronaMesh);

      const hazeMat = trackMat(new THREE.SpriteMaterial({
        map: sunDiscTex,
        color: '#ff9d3b',
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      const hazeSprite = new THREE.Sprite(hazeMat);
      hazeSprite.scale.set(SUN_RADIUS * 4.5, SUN_RADIUS * 4.5, 1);
      sunGroup.add(hazeSprite);

      // Lớp E: X-Class Solar Flare + Gai nhiễu xạ + Cột bão hòa CCD
      const flareDirLocal = new THREE.Vector3(-0.18, -0.52, 0.83).normalize();
      const flareAnchor = new THREE.Group();
      flareAnchor.position.copy(flareDirLocal).multiplyScalar(SUN_RADIUS * 1.015);
      sunGroup.add(flareAnchor);

      const spikeMat = trackMat(new THREE.SpriteMaterial({
        map: spikeTex,
        color: '#fff6d6',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      }));
      const spikeSprite = new THREE.Sprite(spikeMat);
      spikeSprite.scale.set(2.4, 2.4, 1);
      flareAnchor.add(spikeSprite);

      const ccdMat = trackMat(new THREE.SpriteMaterial({
        map: ccdTex,
        color: '#ff8a3d',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.72,
      }));
      const ccdSprite = new THREE.Sprite(ccdMat);
      ccdSprite.scale.set(0.55, 3.8, 1);
      flareAnchor.add(ccdSprite);

      // ------------------------------------------------------------
      // 3. TÁM HÀNH TINH + SAO DIÊM VƯƠNG + VỆ TINH + ĐƯỜNG QUỸ ĐẠO MẢNH
      // ------------------------------------------------------------
      const planetObjects = {};
      const planetHitMeshes = [];
      const orbitLines = [];
      const moonTexCache = {};

      let earthGroup = null;
      let earthMesh = null;
      let earthMat = null;
      let cloudMesh = null;
      let cloudMat = null;
      let atmoMat = null;
      let moonOrbitGroup = null;
      let saturnRingMat = null;

      SOLAR_PLANETS.forEach((cfg) => {
        const orbitTiltEuler = new THREE.Euler(cfg.orbitTiltX || 0, 0, cfg.orbitTiltZ || 0);
        const pts = [];
        for (let i = 0; i <= 192; i++) {
          const a = (i / 192) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * cfg.rx, 0, Math.sin(a) * cfg.rz).applyEuler(orbitTiltEuler));
        }
        const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
        const baseOp = cfg.isHero ? 0.28 : cfg.id === 'pluto' ? 0.12 : 0.16;
        const lineMat = trackMat(new THREE.LineBasicMaterial({
          color: cfg.isHero ? '#7dd3fc' : '#94a3b8',
          transparent: true,
          opacity: baseOp,
          blending: THREE.AdditiveBlending,
        }));
        scene.add(new THREE.Line(lineGeo, lineMat));
        orbitLines.push({ lineMat, baseOp });

        const grp = new THREE.Group();
        grp.rotation.z = THREE.MathUtils.degToRad(cfg.tiltDeg);
        scene.add(grp);

        let spinMesh = null;
        let venusCloudMesh = null;
        const moonsList = [];

        if (cfg.id === 'earth') {
          earthGroup = grp;
          const earthGeo = trackGeo(new THREE.SphereGeometry(cfg.radius, 128, 96));
          earthMat = trackMat(new THREE.ShaderMaterial({
            uniforms: {
              uDayMap: { value: procTex.day },
              uBumpMap: { value: procTex.bump },
              uWaterMap: { value: procTex.water },
              uNightMap: { value: procTex.night },
              uCloudMap: { value: procTex.clouds },
              uSunDir: { value: new THREE.Vector3(-1, 0, 0) },
              uCloudOffset: { value: 0 },
              uTime: { value: 0 },
              uNightBoost: { value: 1.55 },
            },
            vertexShader: /* glsl */ `
              varying vec2 vUv;
              varying vec3 vNormalWorld;
              varying vec3 vPosWorld;
              void main() {
                vUv = uv;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vPosWorld = wp.xyz;
                vNormalWorld = normalize(mat3(modelMatrix) * normal);
                gl_Position = projectionMatrix * viewMatrix * wp;
              }
            `,
            fragmentShader: /* glsl */ `
              precision highp float;
              uniform sampler2D uDayMap;
              uniform sampler2D uBumpMap;
              uniform sampler2D uWaterMap;
              uniform sampler2D uNightMap;
              uniform sampler2D uCloudMap;
              uniform vec3 uSunDir;
              uniform float uCloudOffset;
              uniform float uTime;
              uniform float uNightBoost;

              varying vec2 vUv;
              varying vec3 vNormalWorld;
              varying vec3 vPosWorld;

              void main() {
                vec3 N = normalize(vNormalWorld);
                vec3 L = normalize(uSunDir);
                vec3 V = normalize(cameraPosition - vPosWorld);

                float ndotl = dot(N, L);
                float h = texture2D(uBumpMap, vUv).r;
                float hx = texture2D(uBumpMap, vUv + vec2(0.0008, 0.0)).r;
                float hy = texture2D(uBumpMap, vUv + vec2(0.0, 0.0014)).r;
                float relief = clamp((h - hx) * 18.0 + (h - hy) * 13.0, -0.35, 0.35);

                float daylight = smoothstep(-0.14, 0.28, ndotl + relief * 0.16);
                vec3 dayColor = texture2D(uDayMap, vUv).rgb;
                float waterMask = texture2D(uWaterMap, vUv).r;
                vec3 nightColor = texture2D(uNightMap, vUv).rgb;

                vec2 cloudUv = vUv + vec2(uCloudOffset, 0.0);
                float cloudAlpha = texture2D(uCloudMap, cloudUv + vec2(0.0025, 0.0015)).a;
                float shadow = 1.0 - cloudAlpha * 0.34;

                vec3 lit = dayColor * (0.024 + daylight * shadow * 1.42);
                float twilight = exp(-pow((ndotl + 0.015) * 11.0, 2.0));
                lit += vec3(0.95, 0.48, 0.18) * twilight * 0.22 * shadow;

                vec3 H = normalize(L + V);
                float specBroad = pow(max(dot(N, H), 0.0), 22.0) * 0.22;
                float specTight = pow(max(dot(N, H), 0.0), 76.0) * 1.15;
                lit += vec3(1.0, 0.95, 0.86) * (specBroad + specTight) * waterMask * daylight * shadow;

                float nightMask = smoothstep(0.08, -0.18, ndotl);
                float flicker = 0.92 + 0.08 * sin(uTime * 3.0 + vUv.x * 80.0);
                lit += nightColor * vec3(1.0, 0.82, 0.50) * nightMask * uNightBoost * flicker;

                float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.6);
                vec3 rimCol = mix(vec3(0.08, 0.44, 0.98), vec3(0.45, 0.84, 1.0), max(0.0, daylight + 0.2));
                lit += rimCol * fresnel * (0.28 + daylight * 0.52);

                gl_FragColor = vec4(lit, 1.0);
              }
            `,
          }));
          earthMatRef.current = earthMat;

          earthMesh = new THREE.Mesh(earthGeo, earthMat);
          earthMesh.rotation.y = THREE.MathUtils.degToRad(-180);
          earthMesh.userData.planetId = cfg.id;
          grp.add(earthMesh);
          planetHitMeshes.push(earthMesh);
          spinMesh = earthMesh;

          const cloudGeo = trackGeo(new THREE.SphereGeometry(cfg.radius * 1.007, 96, 72));
          cloudMat = trackMat(new THREE.ShaderMaterial({
            uniforms: { uCloudMap: { value: procTex.clouds }, uSunDir: { value: new THREE.Vector3(-1, 0, 0) } },
            transparent: true,
            depthWrite: false,
            vertexShader: /* glsl */ `
              varying vec2 vUv; varying vec3 vNormalWorld;
              void main(){ vUv=uv; vNormalWorld=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
            `,
            fragmentShader: /* glsl */ `
              precision highp float;
              uniform sampler2D uCloudMap; uniform vec3 uSunDir;
              varying vec2 vUv; varying vec3 vNormalWorld;
              void main() {
                float a = texture2D(uCloudMap, vUv).a;
                float ndl = dot(normalize(vNormalWorld), normalize(uSunDir));
                float light = smoothstep(-0.18, 0.32, ndl);
                float dawn = exp(-pow(ndl * 7.0, 2.0));
                vec3 col = mix(vec3(0.03, 0.08, 0.18), vec3(1.0, 0.99, 0.98), light);
                col = mix(col, vec3(1.0, 0.72, 0.42), dawn * 0.40);
                gl_FragColor = vec4(col, a * (0.12 + light * 0.74));
              }
            `,
          }));
          cloudMatRef.current = cloudMat;
          cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
          cloudMesh.rotation.y = earthMesh.rotation.y;
          grp.add(cloudMesh);

          const atmoGeo = trackGeo(new THREE.SphereGeometry(cfg.radius * 1.032, 72, 72));
          atmoMat = trackMat(new THREE.ShaderMaterial({
            uniforms: { uSunDir: { value: new THREE.Vector3(-1, 0, 0) } },
            side: THREE.BackSide,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            vertexShader: /* glsl */ `
              varying vec3 vNormalWorld; varying vec3 vPosWorld;
              void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vPosWorld=wp.xyz; vNormalWorld=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }
            `,
            fragmentShader: /* glsl */ `
              precision highp float;
              uniform vec3 uSunDir;
              varying vec3 vNormalWorld; varying vec3 vPosWorld;
              void main() {
                vec3 N = normalize(vNormalWorld);
                vec3 V = normalize(cameraPosition - vPosWorld);
                vec3 L = normalize(uSunDir);
                float limb = pow(clamp(0.64 - dot(N, V), 0.0, 1.0), 5.2);
                float ndl = smoothstep(-0.30, 0.36, dot(N, L));
                float mie = pow(max(dot(-V, L), 0.0), 8.0);
                vec3 col = mix(vec3(0.12, 0.52, 1.0), vec3(0.80, 0.94, 1.0), mie * 0.65);
                col = mix(col, vec3(1.0, 0.72, 0.38), mie * 0.22);
                gl_FragColor = vec4(col, limb * (0.28 + ndl * 0.78));
              }
            `,
          }));
          grp.add(new THREE.Mesh(atmoGeo, atmoMat));

          // Mặt Trăng sắc nét chuẩn ảnh thật
          moonOrbitGroup = new THREE.Group();
          moonOrbitGroup.rotation.x = 0.14;
          grp.add(moonOrbitGroup);
          const moonTex = createPlanetTextureSet('moon', maxAniso);
          trackTex(moonTex.albedo);
          trackTex(moonTex.bump);
          const moonGeo = trackGeo(new THREE.SphereGeometry(0.30, 64, 48));
          const moonMat = trackMat(new THREE.MeshStandardMaterial({
            map: moonTex.albedo,
            bumpMap: moonTex.bump,
            bumpScale: 0.055,
            roughness: 0.96,
            metalness: 0.0,
          }));
          const moonMesh = new THREE.Mesh(moonGeo, moonMat);
          moonMesh.position.set(-2.02, 0.24, 0.85);
          moonMesh.rotation.y = THREE.MathUtils.degToRad(-12);
          moonOrbitGroup.add(moonMesh);

          // Tải dần bản đồ vệ tinh NASA độ phân giải cao
          const texLoader = new THREE.TextureLoader();
          texLoader.setCrossOrigin('anonymous');
          const loadSat = (urls, isColor, onReady) => {
            let i = 0;
            const attempt = () => {
              if (isDisposed || i >= urls.length) return;
              texLoader.load(
                urls[i++],
                (tex) => {
                  if (isDisposed) {
                    tex.dispose();
                    return;
                  }
                  configureSharpTexture(tex, isColor, maxAniso);
                  trackTex(tex);
                  onReady(tex);
                },
                undefined,
                () => attempt()
              );
            };
            attempt();
          };
          loadSat(SATELLITE_SOURCES.day, true, (tex) => {
            earthMat.uniforms.uDayMap.value = tex;
          });
          loadSat(SATELLITE_SOURCES.bump, false, (tex) => {
            earthMat.uniforms.uBumpMap.value = tex;
          });
          loadSat(SATELLITE_SOURCES.water, false, (tex) => {
            earthMat.uniforms.uWaterMap.value = tex;
          });
          loadSat(SATELLITE_SOURCES.night, true, (tex) => {
            earthMat.uniforms.uNightMap.value = tex;
          });
          loadSat(SATELLITE_SOURCES.clouds, false, (tex) => {
            earthMat.uniforms.uCloudMap.value = tex;
            cloudMat.uniforms.uCloudMap.value = tex;
          });
        } else {
          const pTex = createPlanetTextureSet(cfg.id, maxAniso);
          trackTex(pTex.albedo);
          trackTex(pTex.bump);
          trackTex(pTex.emissive);

          const pGeo = trackGeo(new THREE.SphereGeometry(cfg.radius, 96, 72));
          const pMat = trackMat(new THREE.MeshStandardMaterial({
            map: pTex.albedo,
            bumpMap: pTex.bump,
            bumpScale: cfg.id === 'mercury' ? 0.085 : cfg.id === 'mars' ? 0.078 : cfg.id === 'pluto' ? 0.068 : pTex.bump ? 0.048 : 0,
            roughness: cfg.id === 'mercury' || cfg.id === 'mars' || cfg.id === 'pluto' ? 0.94 : 0.72,
            metalness: 0.02,
            emissive: pTex.emissive ? new THREE.Color('#ff8c1a') : new THREE.Color('#000000'),
            emissiveMap: pTex.emissive,
            emissiveIntensity: pTex.emissive ? 0.36 : 0.0,
          }));
          const mesh = new THREE.Mesh(pGeo, pMat);
          mesh.userData.planetId = cfg.id;
          grp.add(mesh);
          planetHitMeshes.push(mesh);
          spinMesh = mesh;

          if (cfg.id === 'venus') {
            const vCloudTex = trackTex(createVenusCloudLayerTexture(maxAniso));
            const vCloudGeo = trackGeo(new THREE.SphereGeometry(cfg.radius * 1.016, 72, 54));
            const vCloudMat = trackMat(new THREE.MeshStandardMaterial({
              map: vCloudTex,
              transparent: true,
              opacity: 0.58,
              roughness: 0.85,
              depthWrite: false,
            }));
            venusCloudMesh = new THREE.Mesh(vCloudGeo, vCloudMat);
            grp.add(venusCloudMesh);
          }

          if (cfg.id !== 'mercury') {
            const atmoColorMap = {
              venus: '#fbbf24',
              mars: '#fb923c',
              jupiter: '#fde68a',
              saturn: '#fef3c7',
              uranus: '#67e8f9',
              neptune: '#38bdf8',
              pluto: '#d8b496',
            };
            const atmoScale = cfg.id === 'mars' || cfg.id === 'pluto' ? 1.022 : 1.028;
            const atmoAlpha = cfg.id === 'mars' || cfg.id === 'pluto' ? 0.24 : 0.32;
            const pAtmoGeo = trackGeo(new THREE.SphereGeometry(cfg.radius * atmoScale, 64, 48));
            const pAtmoMat = trackMat(new THREE.ShaderMaterial({
              uniforms: {
                uColor: { value: new THREE.Color(atmoColorMap[cfg.id] || cfg.color) },
                uPower: { value: 5.5 },
                uAlpha: { value: atmoAlpha },
              },
              side: THREE.BackSide,
              blending: THREE.AdditiveBlending,
              transparent: true,
              depthWrite: false,
              vertexShader: /* glsl */ `
                varying vec3 vN; varying vec3 vP;
                void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vP=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }
              `,
              fragmentShader: /* glsl */ `
                precision highp float;
                uniform vec3 uColor; uniform float uPower; uniform float uAlpha;
                varying vec3 vN; varying vec3 vP;
                void main(){
                  vec3 V = normalize(cameraPosition - vP);
                  float rim = pow(clamp(0.62 - dot(normalize(vN), V), 0.0, 1.0), uPower);
                  gl_FragColor = vec4(uColor, rim * uAlpha);
                }
              `,
            }));
            grp.add(new THREE.Mesh(pAtmoGeo, pAtmoMat));
          }

          // Vành đai Sao Thổ (có bóng đổ vật lý từ thân hành tinh) & vành đai mỏng Sao Thiên Vương
          if (cfg.hasRing) {
            const ringGeo = trackGeo(new THREE.RingGeometry(cfg.ringInner, cfg.ringOuter, 128, 1));
            const posAttr = ringGeo.attributes.position;
            const uvAttr = ringGeo.attributes.uv;
            for (let vi = 0; vi < posAttr.count; vi++) {
              const rx = posAttr.getX(vi);
              const ry = posAttr.getY(vi);
              const dist = Math.sqrt(rx * rx + ry * ry);
              const u = (dist - cfg.ringInner) / (cfg.ringOuter - cfg.ringInner);
              uvAttr.setXY(vi, Math.max(0, Math.min(1, u)), 0.5);
            }
            uvAttr.needsUpdate = true;

            if (cfg.id === 'saturn') {
              const ringTex = trackTex(createSaturnRingTexture());
              saturnRingMat = trackMat(new THREE.ShaderMaterial({
                uniforms: {
                  uRingMap: { value: ringTex },
                  uPlanetPos: { value: new THREE.Vector3() },
                  uPlanetRadius: { value: cfg.radius },
                  uSunDir: { value: new THREE.Vector3(1, 0, 0) },
                },
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                  varying vec2 vUv;
                  varying vec3 vWorldPos;
                  void main() {
                    vUv = uv;
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                  }
                `,
                fragmentShader: /* glsl */ `
                  precision highp float;
                  uniform sampler2D uRingMap;
                  uniform vec3 uPlanetPos;
                  uniform float uPlanetRadius;
                  uniform vec3 uSunDir;
                  varying vec2 vUv;
                  varying vec3 vWorldPos;
                  void main() {
                    vec4 tc = texture2D(uRingMap, vUv);
                    if (tc.a < 0.02) discard;
                    vec3 rel = vWorldPos - uPlanetPos;
                    vec3 L = normalize(uSunDir);
                    float proj = dot(rel, L);
                    float shadow = 1.0;
                    if (proj < 0.0) {
                      vec3 perp = rel - L * proj;
                      float d = length(perp);
                      shadow = smoothstep(uPlanetRadius * 0.90, uPlanetRadius * 1.04, d);
                    }
                    gl_FragColor = vec4(tc.rgb * (0.14 + shadow * 0.92), tc.a);
                  }
                `,
              }));
              const ringMesh = new THREE.Mesh(ringGeo, saturnRingMat);
              ringMesh.rotation.x = Math.PI / 2;
              grp.add(ringMesh);
            } else {
              const uRingTex = trackTex(createUranusRingTexture());
              const uRingMat = trackMat(new THREE.MeshBasicMaterial({
                map: uRingTex,
                transparent: true,
                opacity: 0.72,
                side: THREE.DoubleSide,
                depthWrite: false,
              }));
              const ringMesh = new THREE.Mesh(ringGeo, uRingMat);
              ringMesh.rotation.x = Math.PI / 2;
              grp.add(ringMesh);
            }
          }

          // Vệ tinh tiêu biểu của từng hành tinh
          (cfg.moons || []).forEach((m, mIdx) => {
            const mPivot = new THREE.Group();
            mPivot.rotation.x = m.incl || 0;
            grp.add(mPivot);

            if (!moonTexCache[m.id]) {
              moonTexCache[m.id] = trackTex(createMoonTexture(m.id, maxAniso));
            }
            const mGeo = trackGeo(m.irregular ? new THREE.DodecahedronGeometry(m.radius, 1) : new THREE.SphereGeometry(m.radius, 24, 18));
            const mMat = trackMat(new THREE.MeshStandardMaterial({
              map: moonTexCache[m.id],
              roughness: 0.9,
              metalness: 0.02,
            }));
            const mMesh = new THREE.Mesh(mGeo, mMat);
            const initAng = mIdx * 1.9 + 0.4;
            mMesh.position.set(Math.cos(initAng) * m.orbitR, 0, Math.sin(initAng) * m.orbitR);
            mPivot.add(mMesh);

            if (m.hasHaze) {
              const hGeo = trackGeo(new THREE.SphereGeometry(m.radius * 1.18, 20, 16));
              const hMat = trackMat(new THREE.MeshBasicMaterial({
                color: '#fbbf24',
                transparent: true,
                opacity: 0.22,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }));
              mMesh.add(new THREE.Mesh(hGeo, hMat));
            }

            moonsList.push({ mesh: mMesh, orbitR: m.orbitR, speed: m.speed, angle: initAng });
          });
        }

        planetObjects[cfg.id] = { cfg, grp, orbitTiltEuler, spinMesh, venusCloudMesh, moonsList };
      });

      // Vành đai tiểu hành tinh giữa Sao Hỏa và Sao Mộc
      const asteroidCount = 380;
      const asteroidGeo = trackGeo(new THREE.DodecahedronGeometry(0.065, 0));
      const asteroidMat = trackMat(new THREE.MeshStandardMaterial({
        color: '#8f867b',
        roughness: 0.96,
        metalness: 0.04,
      }));
      const asteroidBelt = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
      const asteroidData = [];
      for (let i = 0; i < asteroidCount; i++) {
        asteroidData.push({
          angle: Math.random() * Math.PI * 2,
          rx: 18.0 + Math.random() * 2.1,
          rz: (18.0 + Math.random() * 2.1) * 0.86,
          y: (Math.random() - 0.5) * 0.65,
          scale: 0.40 + Math.random() * 1.1,
          speed: 0.030 + Math.random() * 0.015,
          rotSeed: Math.random() * Math.PI * 2,
        });
      }
      scene.add(asteroidBelt);

      // ------------------------------------------------------------
      // 4. TIA BÌNH MINH TRÊN ĐỈNH ĐƯỜNG CHÂN TRỜI TRÁI ĐẤT
      // ------------------------------------------------------------
      const horizonSunriseGroup = new THREE.Group();
      scene.add(horizonSunriseGroup);

      const horizonStarMat = trackMat(new THREE.SpriteMaterial({
        map: sunriseStarburstTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      const horizonStarSprite = new THREE.Sprite(horizonStarMat);
      horizonStarSprite.renderOrder = 14;
      horizonSunriseGroup.add(horizonStarSprite);

      const horizonFlareMat = trackMat(new THREE.SpriteMaterial({
        map: flareTex,
        color: '#bae6fd',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      const horizonFlareSprite = new THREE.Sprite(horizonFlareMat);
      horizonFlareSprite.renderOrder = 14;
      horizonSunriseGroup.add(horizonFlareSprite);

      // ------------------------------------------------------------
      // 5. CỤM CHỮ "UEF" TỪ 3,000 HẠT & 540 TINH THỂ + 3 QUỸ ĐẠO SAO SÁNG
      // ------------------------------------------------------------
      const uefGroup = new THREE.Group();
      scene.add(uefGroup);

      const UEF_W = 2.75;
      const UEF_H = 0.86;

      const uefCoreGeo = trackGeo(new THREE.PlaneGeometry(UEF_W, UEF_H));
      const uefCoreMat = trackMat(new THREE.MeshBasicMaterial({
        map: uefCoreTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      }));
      const uefCoreMesh = new THREE.Mesh(uefCoreGeo, uefCoreMat);
      // Đặt renderOrder cao hơn lớp hạt/tinh thể để chữ sắc nét, không bị lóa trắng
      uefCoreMesh.renderOrder = 19;
      uefGroup.add(uefCoreMesh);

      const sampled = sampleUEFParticles(UEF_W, UEF_H, 3000, 540);
      const uefPtsGeo = trackGeo(new THREE.BufferGeometry());
      uefPtsGeo.setAttribute('position', new THREE.BufferAttribute(sampled.targetPos, 3));
      uefPtsGeo.setAttribute('aStartPos', new THREE.BufferAttribute(sampled.startPos, 3));
      uefPtsGeo.setAttribute('aLetterIdx', new THREE.BufferAttribute(sampled.letterArr, 1));
      uefPtsGeo.setAttribute('aSeed', new THREE.BufferAttribute(sampled.seedArr, 1));
      uefPtsGeo.setAttribute('aColor', new THREE.BufferAttribute(sampled.colorArr, 3));
      uefPtsGeo.setAttribute('aSize', new THREE.BufferAttribute(sampled.sizeArr, 1));

      const uefPtsMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uAssemble: { value: 0 },
          uCoreFade: { value: 0 },
          uTime: { value: 0 },
          uPixelRatio: { value: dpr },
          uSprite: { value: starSpriteTex },
        },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec3 aStartPos;
          attribute float aLetterIdx;
          attribute float aSeed;
          attribute vec3 aColor;
          attribute float aSize;

          uniform float uAssemble;
          uniform float uCoreFade;
          uniform float uTime;
          uniform float uPixelRatio;

          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            // Hội tụ nối tiếp từng chữ: U -> E -> F
            float delay = aLetterIdx * 0.20 + aSeed * 0.08;
            float localT = clamp((uAssemble - delay) / 0.38, 0.0, 1.0);
            float ease = 1.0 - pow(1.0 - localT, 3.0);

            vec3 pos = mix(aStartPos, position, ease);
            float swirl = (1.0 - ease) * 3.8;
            float ca = cos(swirl + aSeed * 6.2831);
            float sa = sin(swirl + aSeed * 6.2831);
            pos.xy += vec2(ca, sa) * (1.0 - ease) * 0.42;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mv;
            float distScale = 1.0 / max(-mv.z, 0.8);
            gl_PointSize = clamp(aSize * (16.0 + (1.0 - ease) * 14.0) * uPixelRatio * distScale, 1.5, 22.0);

            float twinkle = 0.82 + 0.18 * sin(uTime * 5.0 + aSeed * 40.0);
            vColor = aColor;
            // Dịu hạt lại khi lõi chữ rõ nét để tránh làm mờ nét chữ UEF
            vAlpha = smoothstep(0.0, 0.18, localT) * (0.45 + 0.55 * twinkle) * (1.0 - uCoreFade * 0.72);
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform sampler2D uSprite;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vec4 tex = texture2D(uSprite, gl_PointCoord);
            gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
          }
        `,
      }));
      const uefParticles = new THREE.Points(uefPtsGeo, uefPtsMat);
      uefParticles.renderOrder = 17;
      uefGroup.add(uefParticles);

      // 540 tinh thể bát diện 3D xoay bay hội tụ vào khung chữ UEF
      const crystalGeo = trackGeo(new THREE.OctahedronGeometry(1.0, 0));
      const crystalMat = trackMat(new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }));
      const crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, sampled.crystals.length);
      crystalMesh.renderOrder = 18;
      uefGroup.add(crystalMesh);

      // 3 vòng quỹ đạo elip 3D tách rõ nửa sau (renderOrder 11) & nửa trước (renderOrder 22)
      const uefOrbitSpecs = [
        { rx: 1.80, ry: 0.44, tiltZ: -0.17, tiltX: 0.24, speed: 1.15, color: '#38bdf8', starCount: 24 },
        { rx: 1.98, ry: 0.52, tiltZ: 0.14, tiltX: -0.19, speed: -0.92, color: '#fde047', starCount: 24 },
        { rx: 1.62, ry: 0.36, tiltZ: 0.04, tiltX: 0.14, speed: 1.40, color: '#e0f2fe', starCount: 18 },
      ];
      const uefOrbitRingMats = [];
      const uefOrbitStars = [];
      const uefComets = [];

      uefOrbitSpecs.forEach((spec, idx) => {
        const ringEuler = new THREE.Euler(spec.tiltX, 0, spec.tiltZ);
        const buildArcTube = (startAng, endAng, order) => {
          const arcPts = [];
          for (let s = 0; s <= 40; s++) {
            const a = startAng + (s / 40) * (endAng - startAng);
            arcPts.push(new THREE.Vector3(Math.cos(a) * spec.rx, Math.sin(a) * 0.08, Math.sin(a) * spec.ry).applyEuler(ringEuler));
          }
          const curve = new THREE.CatmullRomCurve3(arcPts);
          const geo = trackGeo(new THREE.TubeGeometry(curve, 36, 0.011, 6, false));
          const mat = trackMat(new THREE.MeshBasicMaterial({
            color: spec.color,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false,
          }));
          const mesh = new THREE.Mesh(geo, mat);
          mesh.renderOrder = order;
          uefGroup.add(mesh);
          uefOrbitRingMats.push({ mat, isFront: order > 18 });
        };

        // Nửa sau (z < 0) và nửa trước (z >= 0) quấn quanh chữ UEF
        buildArcTube(Math.PI, Math.PI * 2, 11);
        buildArcTube(0, Math.PI, 22);

        // Các ngôi sao 4 cánh sắc nét bay quanh
        for (let i = 0; i < spec.starCount; i++) {
          const spMat = trackMat(new THREE.SpriteMaterial({
            map: orbitStarTex,
            color: i % 3 === 0 ? '#ffffff' : spec.color,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false,
          }));
          const sp = new THREE.Sprite(spMat);
          sp.renderOrder = 23;
          uefGroup.add(sp);
          uefOrbitStars.push({
            sprite: sp,
            mat: spMat,
            rx: spec.rx * (0.94 + Math.random() * 0.12),
            ry: spec.ry * (0.94 + Math.random() * 0.12),
            ringEuler,
            speed: spec.speed,
            angle: (i / spec.starCount) * Math.PI * 2 + Math.random() * 0.25,
            baseSize: 0.10 + Math.random() * 0.085,
            seed: Math.random() * 100,
          });
        }

        // Sao chổi đuôi dài 16 hạt cho mỗi vòng quỹ đạo
        const tailLen = 16;
        const tailSprites = [];
        for (let t = 0; t < tailLen; t++) {
          const cMat = trackMat(new THREE.SpriteMaterial({
            map: t === 0 ? orbitStarTex : starSpriteTex,
            color: t === 0 ? '#ffffff' : spec.color,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false,
          }));
          const cSp = new THREE.Sprite(cMat);
          uefGroup.add(cSp);
          tailSprites.push({ sprite: cSp, mat: cMat, tFrac: t / (tailLen - 1) });
        }
        uefComets.push({
          rx: spec.rx,
          ry: spec.ry,
          ringEuler,
          speed: spec.speed * 1.15,
          phaseOffset: idx * 2.1,
          tailSprites,
        });
      });

      // ------------------------------------------------------------
      // 6. TƯƠNG TÁC CHUỘT / CẢM ỨNG, RAYCASTER CLICK HÀNH TINH & RESIZE
      // ------------------------------------------------------------
      onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        wake();
      };
      window.addEventListener('resize', onResize);

      // ------------------------------------------------------------
      // 7. VÒNG LẶP RENDER 60FPS
      // ------------------------------------------------------------
      const dummy = new THREE.Object3D();
      const tmpVec = new THREE.Vector3();
      const worldUp = new THREE.Vector3(0, 1, 0);
      const camPos = new THREE.Vector3(0.0, 13.5, 44.0);
      const camLook = new THREE.Vector3(0.0, -0.5, -2.0);
      const camForward = new THREE.Vector3();
      const camRight = new THREE.Vector3();
      const camUp = new THREE.Vector3();
      const EARTH_R = SOLAR_PLANETS[2].radius;

      let orbitPhaseTime = 0;
      let prevElapsed = 0;

      const animate = (now) => {
        rafId = 0;
        if (isDisposed || document.hidden) return;
        const durationSec = options.controls.current.duration;
        const elapsedDelta = isPausedRef.current ? 0 : Math.max(0,(now - lastFrameTime) / 1000);
        const dt = Math.min(elapsedDelta, 0.05);
        lastFrameTime = now;

        if (!isPausedRef.current) {
          elapsedRef.current += elapsedDelta;
        }
        const elapsed = elapsedRef.current;
        if (elapsed < prevElapsed) orbitPhaseTime = 0;
        prevElapsed = elapsed;
        const normT = Math.min(elapsed / Math.max(durationSec, 1), 1);
        const currentMode = viewModeRef.current;

        // Cập nhật Mặt Trời NASA SDO EUV
        const sTime = elapsed * plasmaSpeedRef.current;
        sunCoreMat.uniforms.uTime.value = sTime;
        sunCoreMat.uniforms.uIntensity.value = flareRef.current;
        sunCoreMesh.rotation.y = sTime * 0.035;
        spiculeMat.uniforms.uTime.value = sTime;
        coronaMat.uniforms.uTime.value = sTime;
        coronaMat.uniforms.uIntensity.value = flareRef.current;
        coronaMesh.quaternion.copy(camera.quaternion);
        loopMatSharedList.forEach((m) => { m.uniforms.uTime.value = sTime; });

        const flareWorldDir = flareDirLocal.clone().applyQuaternion(sunGroup.quaternion).normalize();
        const dirToCam = camera.position.clone().sub(sunWorldPos).normalize();
        const flareVis = smoothstepJS(-0.08, 0.35, flareWorldDir.dot(dirToCam));
        spikeMat.opacity = 0.85 * flareVis * Math.min(1.2, flareRef.current);
        ccdMat.opacity = sdoOpticsRef.current ? 0.68 * flareVis * Math.min(1.2, flareRef.current) : 0;

        nebulaMat.opacity = nebulaRef.current;
        bgStars.rotation.y += dt * 0.0025;

        // Di chuyển toàn bộ 8 hành tinh + Sao Diêm Vương & vệ tinh: tua nhanh mượt đoạn đầu, chậm dần khi áp sát Trái Đất
        const orbitSlow =
          currentMode === 'horizon'
            ? 0.22
            : currentMode === 'orbit'
              ? 2.6 - 2.38 * smoothstepJS(0.14, 0.36, normT)
              : 1.0;
        if (!isPausedRef.current) {
          orbitPhaseTime += dt * orbitSlow;
        }
        SOLAR_PLANETS.forEach((cfg) => {
          const obj = planetObjects[cfg.id];
          const a = cfg.angleOffset + orbitPhaseTime * cfg.speed * 0.42;
          tmpVec.set(Math.cos(a) * cfg.rx, 0, Math.sin(a) * cfg.rz).applyEuler(obj.orbitTiltEuler);
          obj.grp.position.copy(tmpVec);

          if (obj.spinMesh && cfg.id !== 'earth') {
            obj.spinMesh.rotation.y += dt * 0.14;
          }
          if (obj.venusCloudMesh) {
            obj.venusCloudMesh.rotation.y -= dt * 0.09;
          }
          obj.moonsList.forEach((m) => {
            const ma = m.angle + orbitPhaseTime * m.speed * 0.45;
            m.mesh.position.set(Math.cos(ma) * m.orbitR, 0, Math.sin(ma) * m.orbitR);
          });
        });

        // Cập nhật bóng đổ vật lý trên vành đai Sao Thổ
        if (saturnRingMat) {
          const satPos = planetObjects.saturn.grp.position;
          saturnRingMat.uniforms.uPlanetPos.value.copy(satPos);
          saturnRingMat.uniforms.uSunDir.value.copy(sunWorldPos).sub(satPos).normalize();
        }

        // Cập nhật vành đai tiểu hành tinh đồng bộ tốc độ tua nhanh đoạn đầu
        for (let i = 0; i < asteroidData.length; i++) {
          const ad = asteroidData[i];
          const ang = ad.angle + orbitPhaseTime * ad.speed;
          dummy.position.set(Math.cos(ang) * ad.rx, ad.y, Math.sin(ang) * ad.rz);
          dummy.rotation.set(ad.rotSeed + elapsed * 0.25, ad.rotSeed + elapsed * 0.18, 0);
          dummy.scale.setScalar(ad.scale);
          dummy.updateMatrix();
          asteroidBelt.setMatrixAt(i, dummy.matrix);
        }
        asteroidBelt.instanceMatrix.needsUpdate = true;

        // Cập nhật hướng ánh sáng & mây trên Trái Đất
        const ePos = planetObjects.earth.grp.position;
        const dirToSun = sunWorldPos.clone().sub(ePos).normalize();
        const dirNight = dirToSun.clone().negate();
        const sideAxis = new THREE.Vector3().crossVectors(worldUp, dirToSun).normalize();

        earthMesh.rotation.y += dt * 0.025;
        cloudMesh.rotation.y += dt * 0.036;
        earthMat.uniforms.uCloudOffset.value += dt * 0.0022;
        earthMat.uniforms.uTime.value = elapsed;
        earthMat.uniforms.uSunDir.value.copy(dirToSun);
        cloudMat.uniforms.uSunDir.value.copy(dirToSun);
        atmoMat.uniforms.uSunDir.value.copy(dirToSun);
        if (moonOrbitGroup) {
          moonOrbitGroup.rotation.y = orbitPhaseTime * 0.14;
        }

        // Blend tiến trình chuyển cảnh nhanh hơn ở đoạn đầu vào bình minh bán cầu Trái Đất
        let horizonBlend = 0;
        let assembleVal = 0;
        if (currentMode === 'horizon') {
          horizonBlend = 1;
          assembleVal = 1;
        } else if (currentMode === 'orbit') {
          horizonBlend = easeInOutCubic(Math.max(0, Math.min(1, (normT - 0.18) / 0.18)));
          assembleVal = Math.max(0, Math.min(1, (normT - 0.28) / 0.28));
        }

        // Làm dịu đường quỹ đạo khi tiến sát Trái Đất
        const orbitDim = 1 - horizonBlend * 0.88;
        orbitLines.forEach(({ lineMat, baseOp }) => {
          lineMat.opacity = baseOp * orbitDim;
        });

        // Vị trí các góc nhìn camera (đa góc độ sắc nét)
        const responsivePull = camera.aspect < 1 ? (1 - camera.aspect) * 18.0 : 0;
        const openingCam = new THREE.Vector3(
          Math.sin(yawOffsetRef.current) * 10,
          13.5 + pitchOffsetRef.current * 14,
          44.0 + responsivePull + zoomOffsetRef.current
        );
        const openingLook = new THREE.Vector3(0.0, -0.5, -3.5);

        const midEarthCam = ePos
          .clone()
          .addScaledVector(dirNight, EARTH_R * 2.68)
          .addScaledVector(sideAxis, EARTH_R * 3.22)
          .addScaledVector(worldUp, EARTH_R * 0.86);
        const midEarthLook = ePos.clone();

        const horizonCam = ePos
          .clone()
          .addScaledVector(dirNight, EARTH_R * 1.95 + zoomOffsetRef.current * 0.1)
          .addScaledVector(worldUp, EARTH_R * 1.19 + pitchOffsetRef.current * 0.52)
          .addScaledVector(sideAxis, Math.sin(yawOffsetRef.current) * 0.78);
        const horizonLook = ePos
          .clone()
          .addScaledVector(dirToSun, EARTH_R * 2.45)
          .addScaledVector(worldUp, EARTH_R * 1.22);

        let targetCamPos = openingCam;
        let targetLookAt = openingLook;

        if (currentMode === 'horizon') {
          targetCamPos = horizonCam;
          targetLookAt = horizonLook;
        } else if (currentMode === 'top') {
          const dist = Math.max(24, 54 + zoomOffsetRef.current);
          targetLookAt = new THREE.Vector3(2, 0, -4);
          targetCamPos = new THREE.Vector3(
            2 + Math.sin(yawOffsetRef.current) * dist * 0.55,
            dist * 0.72 + pitchOffsetRef.current * 18,
            dist * 0.62
          );
        } else if (currentMode === 'sun') {
          const dist = Math.max(6.2, 10.2 + zoomOffsetRef.current * 0.4);
          targetLookAt = sunWorldPos.clone();
          targetCamPos = new THREE.Vector3(
            Math.sin(yawOffsetRef.current) * dist,
            Math.sin(pitchOffsetRef.current) * dist * 0.7,
            Math.cos(yawOffsetRef.current) * dist
          );
        } else if (currentMode === 'earth') {
          const dist = Math.max(EARTH_R * 2.35, EARTH_R * 3.8 + zoomOffsetRef.current * 0.18);
          targetLookAt = ePos.clone();
          targetCamPos = ePos
            .clone()
            .addScaledVector(dirNight, dist * 0.46)
            .addScaledVector(sideAxis, dist * Math.cos(yawOffsetRef.current + 0.55))
            .addScaledVector(worldUp, dist * (0.22 + pitchOffsetRef.current * 0.4));
        } else if (currentMode === 'saturn') {
          const sat = planetObjects.saturn;
          const dist = Math.max(5.4, 9.2 + zoomOffsetRef.current * 0.25);
          targetLookAt = sat.grp.position.clone();
          targetCamPos = sat.grp.position
            .clone()
            .add(new THREE.Vector3(Math.sin(yawOffsetRef.current - 0.6) * dist, dist * (0.34 + pitchOffsetRef.current * 0.35), Math.cos(yawOffsetRef.current - 0.6) * dist));
        } else if (currentMode === 'planet') {
          const pObj = planetObjects[focusPlanetRef.current] || planetObjects.jupiter;
          const dist = Math.max(pObj.cfg.radius * 2.4, pObj.cfg.radius * 3.7 + zoomOffsetRef.current * 0.18);
          targetLookAt = pObj.grp.position.clone();
          targetCamPos = pObj.grp.position
            .clone()
            .add(new THREE.Vector3(Math.sin(yawOffsetRef.current - 0.5) * dist, dist * (0.22 + pitchOffsetRef.current * 0.4), Math.cos(yawOffsetRef.current - 0.5) * dist));
        } else {
          if (normT < 0.14) {
            targetCamPos = openingCam.clone().add(new THREE.Vector3(Math.sin(elapsed * 0.65) * 1.4, 0, -normT * 28));
            targetLookAt = openingLook;
          } else if (normT < 0.26) {
            const t = easeInOutCubic((normT - 0.14) / 0.12);
            targetCamPos = openingCam.clone().lerp(midEarthCam, t);
            targetLookAt = openingLook.clone().lerp(midEarthLook, t);
          } else if (normT < 0.36) {
            const t = easeInOutCubic((normT - 0.26) / 0.10);
            targetCamPos = midEarthCam.clone().lerp(horizonCam, t);
            targetLookAt = midEarthLook.clone().lerp(horizonLook, t);
          } else {
            const subtleDrift = Math.sin(elapsed * 0.25) * 0.08;
            targetCamPos = horizonCam.clone().addScaledVector(sideAxis, subtleDrift);
            targetLookAt = horizonLook;
          }
        }

        const camLerp = currentMode === 'orbit' && normT < 0.40 ? 0.12 : 0.085;
        camPos.lerp(targetCamPos, camLerp);
        camLook.lerp(targetLookAt, camLerp);
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        // Tia bình minh trắng-xanh & vệt anamorphic trên đỉnh đường chân trời bán cầu
        camera.getWorldDirection(camForward);
        camRight.crossVectors(camForward, camera.up).normalize();
        camUp.crossVectors(camRight, camForward).normalize();

        const crestWorldPos = ePos
          .clone()
          .addScaledVector(worldUp, EARTH_R * 1.006)
          .addScaledVector(dirToSun, EARTH_R * 0.055);
        horizonSunriseGroup.position.copy(crestWorldPos);
        const coreAlpha = smoothstepJS(0.46, 0.84, assembleVal);
        const pulseStar = 0.94 + Math.sin(elapsed * 3.4) * 0.06;
        const clampedFlare = Math.min(1, Math.max(0.2, flareRef.current));
        const flareDimForText = 1 - coreAlpha * 0.30;
        horizonStarMat.opacity = horizonBlend * 0.96 * pulseStar * clampedFlare * flareDimForText;
        horizonStarSprite.scale.setScalar(1.65 * (0.85 + flareRef.current * 0.22) * pulseStar);
        horizonFlareMat.opacity = horizonBlend * 0.86 * pulseStar * clampedFlare * flareDimForText;
        horizonFlareSprite.scale.set(5.2 * (0.85 + flareRef.current * 0.2), 0.36, 1);

        // Định vị cụm chữ "UEF" trên đường chân trời khi vào Pha 3 / 4 hoặc chế độ 'horizon'
        const showUEF = currentMode === 'horizon' || (currentMode === 'orbit' && normT >= 0.26);
        uefGroup.visible = showUEF;
        if (showUEF) {
          const uefAnchor = camera.position
            .clone()
            .addScaledVector(camForward, 3.45)
            .addScaledVector(camUp, 0.36 + Math.sin(elapsed * 1.3) * 0.014);
          uefGroup.position.copy(uefAnchor);
          uefGroup.quaternion.copy(camera.quaternion);
          const uefRespScale = Math.min(1.0, Math.max(0.32, camera.aspect / 1.18));
          uefGroup.scale.setScalar(uefRespScale);

          uefPtsMat.uniforms.uAssemble.value = assembleVal;
          uefPtsMat.uniforms.uCoreFade.value = coreAlpha;
          uefPtsMat.uniforms.uTime.value = elapsed;

          // Hiển thị lõi chữ UEF sắc nét, nổi bật rõ ràng khi hạt đang khóa chặt
          uefCoreMat.opacity = coreAlpha;

          // 540 tinh thể bát diện xoay bay vào chữ U -> E -> F
          for (let i = 0; i < sampled.crystals.length; i++) {
            const c = sampled.crystals[i];
            const delay = c.letterIdx * 0.20 + c.seed * 0.08;
            const lt = Math.max(0, Math.min(1, (assembleVal - delay) / 0.38));
            const ease = 1 - Math.pow(1 - lt, 3);
            const swirl = (1 - ease) * 3.4 + c.seed * 6.2831;
            const radDrift = (1 - ease) * 0.36;
            dummy.position.set(
              c.sx + (c.tx - c.sx) * ease + Math.cos(swirl) * radDrift,
              c.sy + (c.ty - c.sy) * ease + Math.sin(swirl) * radDrift,
              c.sz + (c.tz - c.sz) * ease
            );
            dummy.rotation.set(elapsed * 1.8 + c.seed * 5, elapsed * 2.1 + c.seed * 3, 0);
            dummy.scale.setScalar(c.scale * (0.35 + (1 - ease) * 0.9));
            dummy.updateMatrix();
            crystalMesh.setMatrixAt(i, dummy.matrix);
          }
          crystalMesh.instanceMatrix.needsUpdate = true;
          crystalMat.opacity = smoothstepJS(0.04, 0.20, assembleVal) * (1 - coreAlpha * 0.82);

          // 3 vòng quỹ đạo 3D, sao 4 cánh và sao chổi quấn trước & sau chữ UEF
          const orbitVis = currentMode === 'horizon' ? 1.0 : smoothstepJS(0.56, 0.86, assembleVal);
          uefOrbitRingMats.forEach(({ mat, isFront }) => {
            mat.opacity = orbitVis * (isFront ? 0.56 : 0.34);
          });

          uefOrbitStars.forEach((st) => {
            const a = st.angle + elapsed * st.speed;
            const p = tmpVec.set(Math.cos(a) * st.rx, Math.sin(a) * 0.08, Math.sin(a) * st.ry).applyEuler(st.ringEuler);
            st.sprite.position.copy(p);
            const isFront = p.z >= 0;
            st.sprite.renderOrder = isFront ? 23 : 12;
            const twinkle = 0.78 + 0.22 * Math.sin(elapsed * 5.2 + st.seed);
            const sc = st.baseSize * twinkle * (isFront ? 1.15 : 0.88);
            st.sprite.scale.set(sc, sc, 1);
            st.mat.opacity = orbitVis * (isFront ? 0.98 : 0.72) * twinkle;
          });

          uefComets.forEach((cm) => {
            const headAng = cm.phaseOffset + elapsed * cm.speed;
            cm.tailSprites.forEach((ts) => {
              const ang = headAng - ts.tFrac * 0.68 * Math.sign(cm.speed);
              const p = tmpVec.set(Math.cos(ang) * cm.rx, Math.sin(ang) * 0.08, Math.sin(ang) * cm.ry).applyEuler(cm.ringEuler);
              ts.sprite.position.copy(p);
              const isFront = p.z >= 0;
              ts.sprite.renderOrder = isFront ? 24 : 13;
              const sz = ts.tFrac === 0 ? 0.21 : (1 - ts.tFrac * 0.78) * 0.095;
              ts.sprite.scale.set(sz, sz, 1);
              ts.mat.opacity = orbitVis * (1 - ts.tFrac) * (isFront ? 0.95 : 0.68);
            });
          });
        }

        renderer.render(scene, camera);
        if (!painted) { painted = true; elapsedRef.current = 0; lastFrameTime = performance.now(); options.onReady(); }
        // Report only after the fully assembled letters have actually been painted.
        if (assembleVal >= 1 && !assembledRef.current) { assembledRef.current = true; options.onAssembled(); }
        if (!isPausedRef.current) wake();
        else if (settleFrames > 0) { settleFrames--; wake(); }
      };

      renderFrame = now => {
        try { animate(now); }
        catch (error) { rafId = 0; setWebglError(error instanceof Error ? error.message : 'Không thể hiển thị cảnh 3D.'); }
      };
      lastFrameTime = performance.now();
      wake();
    } catch (err) {
      setWebglError(`Không thể khởi tạo cảnh 3D WebGL: ${err?.message || 'Lỗi không xác định'}`);
    }

    return { wake: () => { lastFrameTime = performance.now(); settleFrames = 15; wake(); }, dispose: () => {
      isDisposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (onResize) window.removeEventListener('resize', onResize);
      if (onPointerDown) renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      if (onPointerMove) window.removeEventListener('pointermove', onPointerMove);
      if (onPointerUp) window.removeEventListener('pointerup', onPointerUp);
      if (onWheel) renderer.domElement.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', visibility);
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);

      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    } };
}

export const solarPlanets = SOLAR_PLANETS.map(({ id, label, order, color, radius, desc }) => ({ id, label, order, color, radius, description: desc }));

// 匯入 three.js 核心模組
import * as THREE from 'three';

// 集中定義低多邊形島嶼小鎮調色盤
const C = {
  water: 0x8fd3e0, // 淡藍水面底色
  waterLine: 0xbfe8f2, // 水面波紋線色
  tile: 0xe8e2d5, // 灰米色地磚底色
  tileLine: 0xd0c8b6, // 地磚格線色
  grass: 0x9cc77a, // 公園草地底色
  grassDark: 0x7cb05c, // 足球場深綠草色
  sand: 0xf0dfb6, // 校園沙地底色
  deck: 0xc9966b, // 水岸木棧板底色
  orange: 0xe8743b, // 橘色重點色（巴士、屋頂、遮陽棚、題目圓圈、標籤）
  green: 0x2ea44f, // 答對綠色
  red: 0xd9383a, // 答錯紅色
  yellow: 0xf2c230, // 黃色（欄杆、安全帽、警示條、提示問號）
  dark: 0x2b2d30, // 深色（警示條黑條、輪胎、區名牌、按鈕）
  white: 0xffffff, // 白色（標線、標籤、卡片、雲朵）
  skin: 0xf7cfa8, // 公仔膚色
  trunk: 0x8c5a3c, // 樹幹咖啡色
  sakura: 0xf4a7b9, // 櫻花粉色樹冠
  leaves: [0x9cc77a, 0x86b86a, 0xb3d68f], // 三種綠樹葉色
  pine: [0x4f8a5b, 0x3f7349, 0x669e70], // 水岸常綠松樹色
};

// 建立 three.js 3D 場景
const scene = new THREE.Scene();
// 設定淡藍水面背景色
scene.background = new THREE.Color(C.water);
// 設定遠景霧氣
scene.fog = new THREE.Fog(C.water, 85, 180);

// 正交攝影機可視高度單位數（滾輪或 +/- 可調整）
let viewSize = 32;
// 建立正交攝影機（遠近物體等比例縮放）
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 450);
// 攝影機水平旋轉角度（可由左鍵拖曳或 Q / E 鍵調整，R 鍵重設）
let camYaw = Math.PI * 0.25;
// 攝影機俯仰距離與高度
const CAM_DIST = 38;
const CAM_HEIGHT = 33;

// 建立 WebGL 渲染器並開啟抗鋸齒與陰影
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// 加入天空半球光
scene.add(new THREE.HemisphereLight(0xffffff, 0x9fbfa0, 1.55));

// 建立固定覆蓋整座小鎮的太陽光平行光（避免移動時陰影抖動造成橋面閃爍）
const sun = new THREE.DirectionalLight(0xfff2dd, 1.75);
sun.position.set(32, 52, 26);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 160;
sun.shadow.camera.left = -50;
sun.shadow.camera.right = 50;
sun.shadow.camera.top = 50;
sun.shadow.camera.bottom = -50;
sun.shadow.bias = -0.0005;
scene.add(sun);

// 場景與遊戲狀態陣列
const walkRects = []; // 可走平台與橋樑範圍
const blockRects = []; // 矩形障礙物
const blockCircles = []; // 圓形障礙物
const stations = []; // 六個地點與六個小島題目點
const hints = []; // 頭上有黃色「?」的提示角色
const placeBadges = []; // 平台角落深色區名牌（如 03 交通）
const circleTags = []; // 平台內側編號標籤（如 ① 通學區）
const hintTags = []; // 提示角色頭頂標籤（如 ? 小島嚮導）
const walkers = []; // 巡邏路人清單
const floatingBoats = []; // 海面漂浮小船清單

// 地面平面與 Raycasting 射線投射器（點地面走過去）
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();

// 玩家狀態變數
const playerPos = new THREE.Vector3(0, 0, 0);
let playerYaw = Math.PI * 0.25;
let targetPos = null;

// 測驗與介面狀態變數
let gameState = 'intro'; // 'intro' 開始畫面 | 'playing' 測驗中 | 'finished' 全部答對完成
let activeStation = null; // 目前開啟作答的題目地點
let currentHint = null; // 目前靠近的提示角色
let showHelp = false; // 按右上角 HELP 或 H 鍵切換帶路卡
let firstTryCorrect = 0; // 第一次就答對的題數（計分以第一次作答為準）
let feedbackMsg = ''; // 作答回饋訊息

// 六個地點的小島主題複習題庫（輕鬆好懂、與小島生活與自然有關）
const QUIZ_DATA = [
  {
    no: '①',
    tagName: '通學區',
    place: '中央交通島',
    title: '小島通行安全',
    question: '在島嶼小鎮的通學區過馬路時，最安全的做法是什麼？',
    options: [
      '左右看清來車，走斑馬線慢慢通過',
      '背對馬路邊走邊滑手機',
      '突然從停放的車子中間衝出來',
      '在車道中間停下來聊天',
    ],
    answer: 0,
    tip: '通學區提示：過馬路要走斑馬線，先看左再看右，確認安全再通過喔！',
  },
  {
    no: '②',
    tagName: '單車驛站',
    place: '單車碼頭',
    title: '海風騎行準備',
    question: '在海邊騎單車逛小島之前，哪一件事最重要？',
    options: [
      '把單車鈴鐺拆掉',
      '檢查煞車與輪胎，並戴好安全帽',
      '把車停在橋中央擋住路',
      '放開雙手假裝在飛',
    ],
    answer: 1,
    tip: '單車驛站提示：出門騎車前先檢查煞車與胎壓，戴好安全帽最安心。',
  },
  {
    no: '③',
    tagName: '公園球場',
    place: '綠地公園島',
    title: '海島大樹與綠地',
    question: '公園裡種了許多大樹與草地，對小島有什麼好處？',
    options: [
      '讓空氣更清新，還能提供涼爽樹蔭',
      '把整座小島的陽光全部擋光',
      '讓草地變得不能踢球',
      '讓海浪變高淹沒小島',
    ],
    answer: 0,
    tip: '公園提示：大樹和草地能遮陽降溫，還能讓小島空氣更舒服！',
  },
  {
    no: '④',
    tagName: '河濱步道',
    place: '木棧水岸島',
    title: '水岸與海洋保護',
    question: '在海邊或木棧道散步時，看到零食包裝袋應該怎麼做？',
    options: [
      '丟進海裡讓魚吃',
      '塞在木板縫隙裡',
      '隨手帶走並丟進垃圾桶或回收',
      '留在長椅上吹海風',
    ],
    answer: 2,
    tip: '水岸提示：自己的垃圾自己帶走，保護海洋與小島環境！',
  },
  {
    no: '⑤',
    tagName: '校門口',
    place: '海風小學島',
    title: '小島的木橋連接',
    question: '小島上的每塊平台都用木橋或跨海橋連起來，這樣設計的好處是？',
    options: [
      '不用搭船也能在不同區域之間走動',
      '讓橋面變成不能走的裝飾品',
      '把每個區域完全隔開不能見面',
      '讓海浪直接沖上屋頂',
    ],
    answer: 0,
    tip: '校門口提示：橋把一座座小島連在一起，走路就能串聯整座小鎮！',
  },
  {
    no: '⑥',
    tagName: '市場攤位',
    place: '海產市集島',
    title: '小島市集與生活',
    question: '小島市集裡有新鮮蔬果與漁獲，逛市集時適合怎麼做？',
    options: [
      '亂摸攤位上的商品又不放好',
      '有禮貌地詢問，依需要挑選並愛惜食物',
      '把攤位遮陽棚拉下來玩',
      '在攤位之間奔跑推擠',
    ],
    answer: 1,
    tip: '市場提示：逛市集要有禮貌，挑選需要的食材，珍惜每一份食物。',
  },
];

// 用小畫布產生花紋貼圖
function canvasTex(drawFn, repX = 1, repY = 1) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  drawFn(ctx, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 平台側面黃黑斜條紋警示貼圖
function hazardTex(repX = 8) {
  return canvasTex((ctx, w, h) => {
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b2d30';
    for (let x = -h; x < w + h; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x - h + 16, h);
      ctx.lineTo(x - h, h);
      ctx.closePath();
      ctx.fill();
    }
  }, repX, 1);
}

// 平台頂面花紋貼圖（地磚 / 草地 / 沙地 / 木板）
function surfaceTex(type, w, d) {
  if (type === 'tile') {
    return canvasTex((ctx, cw, ch) => {
      ctx.fillStyle = '#e8e2d5';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#d0c8b6';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, cw - 6, ch - 6);
      ctx.beginPath();
      ctx.moveTo(cw / 2, 0);
      ctx.lineTo(cw / 2, ch);
      ctx.moveTo(0, ch / 2);
      ctx.lineTo(cw, ch / 2);
      ctx.stroke();
    }, w / 2, d / 2);
  }
  if (type === 'grass') {
    return canvasTex((ctx, cw, ch) => {
      ctx.fillStyle = '#9cc77a';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#86b86a';
      ctx.fillRect(16, 20, 18, 12);
      ctx.fillRect(74, 48, 22, 14);
      ctx.fillRect(38, 90, 16, 14);
    }, w / 3, d / 3);
  }
  if (type === 'sand') {
    return canvasTex((ctx, cw, ch) => {
      ctx.fillStyle = '#f0dfb6';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#e0cb9a';
      ctx.fillRect(22, 28, 14, 14);
      ctx.fillRect(82, 24, 16, 12);
      ctx.fillRect(56, 82, 18, 12);
    }, w / 3, d / 3);
  }
  return canvasTex((ctx, cw, ch) => {
    ctx.fillStyle = '#c9966b';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#a67449';
    for (let y = 0; y < ch; y += 32) {
      ctx.fillRect(0, y, cw, 5);
    }
  }, w / 2, d / 2);
}

// 基本形狀工具 1：方塊
function box(w, h, d, color, x, y, z, parent = scene) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// 基本形狀工具 2：圓柱
function cyl(rt, rb, h, color, x, y, z, parent = scene, segs = 12) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, segs),
    new THREE.MeshLambertMaterial({ color })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// 基本形狀工具 3：低多邊形球
function ball(r, color, x, y, z, parent = scene, detail = 1) {
  const m = new THREE.Mesh(
    new THREE.IcosahedronGeometry(r, detail),
    new THREE.MeshLambertMaterial({ color, flatShading: true })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// 膠囊工具（用於大頭公仔身體與手腳）
function capsule(r, len, color, x, y, z, parent = scene) {
  const m = new THREE.Mesh(
    new THREE.CapsuleGeometry(r, len, 6, 12),
    new THREE.MeshLambertMaterial({ color })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// 道具：低多邊形樹木（支援綠樹、櫻花粉樹、常綠松樹）
function tree(x, z, scale = 1, kind = 'green') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  cyl(0.16, 0.22, 1.3, C.trunk, 0, 0.65, 0, g, 8);

  if (kind === 'sakura') {
    ball(0.85, C.sakura, 0, 1.65, 0, g, 1);
    ball(0.58, 0xf7bfd0, 0.45, 1.45, 0.25, g, 1);
    ball(0.52, 0xe88ea6, -0.4, 1.5, -0.2, g, 1);
  } else if (kind === 'pine') {
    cyl(0.08, 0.9, 1.1, C.pine[0], 0, 1.45, 0, g, 7);
    cyl(0.06, 0.72, 1.0, C.pine[1], 0, 2.15, 0, g, 7);
    cyl(0.04, 0.52, 0.85, C.pine[2], 0, 2.75, 0, g, 7);
  } else {
    ball(0.85, C.leaves[0], 0, 1.65, 0, g, 1);
    ball(0.6, C.leaves[1], 0.45, 1.45, 0.25, g, 1);
    ball(0.52, C.leaves[2], -0.4, 1.5, -0.2, g, 1);
  }
  scene.add(g);
  blockCircles.push({ x, z, r: 0.45 * scale });
  return g;
}

// 道具：長椅
function bench(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  box(1.6, 0.1, 0.5, 0xb07d52, 0, 0.45, 0, g);
  box(1.6, 0.4, 0.08, 0xb07d52, 0, 0.75, -0.22, g);
  for (const s of [-0.65, 0.65]) {
    box(0.08, 0.45, 0.45, C.dark, s, 0.22, 0, g);
  }
  scene.add(g);
  const hw = Math.abs(Math.cos(rotY)) * 0.8 + Math.abs(Math.sin(rotY)) * 0.3;
  const hd = Math.abs(Math.sin(rotY)) * 0.8 + Math.abs(Math.cos(rotY)) * 0.3;
  blockRects.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  return g;
}

// 道具：單車
function bike(x, z, rotY = 0, color = C.orange) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const wheelGeo = new THREE.TorusGeometry(0.3, 0.05, 8, 14);
  const wheelMat = new THREE.MeshLambertMaterial({ color: C.dark });
  const w1 = new THREE.Mesh(wheelGeo, wheelMat);
  w1.position.set(0, 0.3, -0.46);
  w1.rotation.y = Math.PI / 2;
  w1.castShadow = true;
  g.add(w1);
  const w2 = new THREE.Mesh(wheelGeo, wheelMat);
  w2.position.set(0, 0.3, 0.46);
  w2.rotation.y = Math.PI / 2;
  w2.castShadow = true;
  g.add(w2);
  box(0.06, 0.06, 0.92, color, 0, 0.45, 0, g);
  box(0.05, 0.3, 0.05, C.dark, 0, 0.6, -0.2, g);
  box(0.15, 0.06, 0.22, C.dark, 0, 0.77, -0.2, g);
  box(0.05, 0.42, 0.05, C.dark, 0, 0.68, 0.38, g);
  box(0.48, 0.05, 0.05, C.dark, 0, 0.88, 0.38, g);
  scene.add(g);
  return g;
}

// 道具：單車停放架
function bikeRack(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  box(2.4, 0.08, 0.7, 0x8d96a5, 0, 0.04, 0, g);
  for (let i = -0.9; i <= 0.9; i += 0.45) {
    box(0.06, 0.45, 0.55, C.dark, i, 0.25, 0, g);
  }
  scene.add(g);
  blockRects.push({ minX: x - 1.25, maxX: x + 1.25, minZ: z - 0.4, maxZ: z + 0.4 });
}

// 道具：巴士
function bus(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  box(2.1, 1.6, 4.2, C.orange, 0, 1.12, 0, g);
  box(1.9, 0.12, 3.9, C.white, 0, 1.98, 0, g);
  box(1.65, 0.62, 0.08, 0xbfe8f5, 0, 1.42, 2.11, g);
  box(1.65, 0.62, 0.08, 0xbfe8f5, 0, 1.42, -2.11, g);
  for (const side of [-1.06, 1.06]) {
    for (const wz of [-1.15, -0.15, 0.85]) {
      box(0.08, 0.55, 0.62, 0xbfe8f5, side, 1.45, wz, g);
    }
  }
  for (const wx of [-0.95, 0.95]) {
    for (const wz of [-1.25, 1.25]) {
      const w = cyl(0.35, 0.35, 0.26, C.dark, wx, 0.35, wz, g, 12);
      w.rotation.z = Math.PI / 2;
    }
  }
  scene.add(g);
  const hw = Math.abs(Math.cos(rotY)) * 1.15 + Math.abs(Math.sin(rotY)) * 2.2;
  const hd = Math.abs(Math.sin(rotY)) * 1.15 + Math.abs(Math.cos(rotY)) * 2.2;
  blockRects.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
}

// 道具：斑馬線
function crosswalk(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0.015, z);
  g.rotation.y = rotY;
  for (let i = -1.2; i <= 1.2; i += 0.48) {
    box(1.8, 0.02, 0.24, C.white, 0, 0, i, g);
  }
  scene.add(g);
}

// 道具：公園足球場草皮與白線
function soccerField(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0.015, z);
  box(6.8, 0.03, 4.6, C.grassDark, 0, 0, 0, g);
  box(6.2, 0.04, 0.08, C.white, 0, 0.01, -2.0, g);
  box(6.2, 0.04, 0.08, C.white, 0, 0.01, 2.0, g);
  box(0.08, 0.04, 4.0, C.white, -3.1, 0.01, 0, g);
  box(0.08, 0.04, 4.0, C.white, 3.1, 0.01, 0, g);
  box(0.08, 0.04, 4.0, C.white, 0, 0.01, 0, g);
  box(0.45, 0.75, 0.08, C.white, -3.2, 0.38, -0.7, g);
  box(0.45, 0.75, 0.08, C.white, -3.2, 0.38, 0.7, g);
  box(0.45, 0.08, 1.48, C.white, -3.2, 0.75, 0, g);
  box(0.45, 0.75, 0.08, C.white, 3.2, 0.38, -0.7, g);
  box(0.45, 0.75, 0.08, C.white, 3.2, 0.38, 0.7, g);
  box(0.45, 0.08, 1.48, C.white, 3.2, 0.75, 0, g);
  scene.add(g);
}

// 道具：市集小屋與紅白遮陽棚攤位
function marketStalls(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  box(2.8, 1.8, 2.4, 0xf5efe2, -2.3, 0.9, -1.2, g);
  box(3.0, 0.35, 2.6, C.orange, -2.3, 1.95, -1.2, g);

  for (const sx of [0.6, 2.9]) {
    for (const px of [-0.95, 0.95]) {
      for (const pz of [-0.7, 0.7]) {
        cyl(0.04, 0.04, 1.4, C.trunk, sx + px, 0.7, 0.8 + pz, g, 6);
      }
    }
    for (let s = -4; s <= 4; s++) {
      const stripeCol = Math.abs(s) % 2 === 0 ? C.orange : C.white;
      box(0.24, 0.1, 1.65, stripeCol, sx + s * 0.24, 1.45, 0.8, g);
    }
    box(2.0, 0.55, 1.2, 0xd8b48c, sx, 0.28, 0.8, g);
  }
  scene.add(g);
  blockRects.push({ minX: x - 3.8, maxX: x - 0.8, minZ: z - 2.5, maxZ: z + 0.1 });
  blockRects.push({ minX: x - 0.5, maxX: x + 4.0, minZ: z + 0.1, maxZ: z + 1.5 });
}

// 道具：校舍建築
function school(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  box(5.4, 2.4, 3.0, 0xf7f3ea, 0, 1.2, 0, g);
  box(5.7, 0.4, 3.3, C.orange, 0, 2.6, 0, g);
  box(1.15, 1.5, 0.16, C.yellow, 0, 0.75, 1.52, g);
  for (const wx of [-1.7, 1.7]) {
    box(1.05, 0.75, 0.12, 0x8cc8dc, wx, 1.45, 1.52, g);
  }
  scene.add(g);
  blockRects.push({ minX: x - 2.8, maxX: x + 2.8, minZ: z - 1.6, maxZ: z + 1.6 });
}

// 道具：水岸木棧道護欄
function boardwalkRail(x, z, len = 6.5, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  box(len, 0.07, 0.08, C.white, 0, 0.58, 0, g);
  const posts = Math.floor(len / 1.1) + 1;
  for (let i = 0; i < posts; i++) {
    const px = -len / 2 + (len / (posts - 1)) * i;
    box(0.08, 0.58, 0.08, C.white, px, 0.29, 0, g);
  }
  scene.add(g);
}

// 道具：海面漂浮小船
function seaBoat(x, z) {
  const g = new THREE.Group();
  g.position.set(x, -0.75, z);
  box(1.8, 0.45, 0.9, C.white, 0, 0.2, 0, g);
  box(1.1, 0.35, 0.65, C.orange, 0, 0.55, 0, g);
  scene.add(g);
  floatingBoats.push({ mesh: g, baseX: x, baseZ: z, phase: x * 0.3 + z * 0.2 });
}

// 道具：連接兩座島嶼平台的橋樑（頂面微高於平台 y=0.012，防止共面 Z-fighting 閃爍）
function bridge(x1, z1, x2, z2, width = 3.2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const mx = (x1 + x2) / 2;
  const mz = (z1 + z2) / 2;
  const ang = Math.atan2(dx, dz);

  const g = new THREE.Group();
  g.position.set(mx, 0.012, mz);
  g.rotation.y = ang;

  box(width, 0.4, len, 0x5c636e, 0, -0.2, 0, g);
  for (const side of [-width / 2 + 0.14, width / 2 - 0.14]) {
    box(0.12, 0.08, len, C.yellow, side, 0.65, 0, g);
    const posts = Math.max(2, Math.floor(len / 1.8) + 1);
    for (let i = 0; i < posts; i++) {
      const pz = -len / 2 + (len / (posts - 1 || 1)) * i;
      box(0.12, 0.65, 0.12, C.yellow, side, 0.325, pz, g);
    }
  }
  scene.add(g);

  const bw = Math.abs(Math.cos(ang)) * width + Math.abs(Math.sin(ang)) * len;
  const bd = Math.abs(Math.sin(ang)) * width + Math.abs(Math.cos(ang)) * len;
  walkRects.push({
    minX: mx - bw / 2 - 0.3,
    maxX: mx + bw / 2 + 0.3,
    minZ: mz - bd / 2 - 0.3,
    maxZ: mz + bd / 2 + 0.3,
  });
}

// 建立大頭公仔：球（頭）＋膠囊（身體、手腳），手腳掛在關節上擺動
function makeChibi(opts = {}) {
  const shirt = opts.shirt ?? C.orange;
  const hair = opts.hair ?? 0x2b1d14;
  const pants = opts.pants ?? 0x3b4d6b;
  const helmet = opts.helmet ?? null;
  const bag = opts.bag ?? null;

  const root = new THREE.Group();
  capsule(0.21, 0.16, shirt, 0, 0.94, 0, root);
  if (bag) {
    box(0.3, 0.32, 0.15, bag, 0, 0.96, -0.25, root);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.42, 0);
  root.add(headGroup);
  ball(0.38, C.skin, 0, 0, 0, headGroup, 2);

  if (helmet) {
    const cap = ball(0.41, helmet, 0, 0.05, 0, headGroup, 2);
    cap.scale.set(1, 0.85, 1.05);
  } else {
    const hairMesh = ball(0.4, hair, 0, 0.06, -0.02, headGroup, 2);
    hairMesh.scale.set(1.03, 0.92, 1.05);
  }

  ball(0.042, C.dark, -0.13, -0.02, 0.35, headGroup, 1);
  ball(0.042, C.dark, 0.13, -0.02, 0.35, headGroup, 1);

  function makeJoint(x, y, r, len, color) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = capsule(r, len, color, 0, -len / 2 - r * 0.5, 0, pivot);
    m.castShadow = true;
    root.add(pivot);
    return pivot;
  }

  const armL = makeJoint(-0.3, 1.08, 0.065, 0.2, shirt);
  const armR = makeJoint(0.3, 1.08, 0.065, 0.2, shirt);
  const legL = makeJoint(-0.12, 0.74, 0.075, 0.2, pants);
  const legR = makeJoint(0.12, 0.74, 0.075, 0.2, pants);

  scene.add(root);
  return { root, armL, armR, legL, legR, phase: Math.random() * Math.PI * 2 };
}

// 走路擺動動畫
function animateWalk(ch, amount, dt) {
  if (amount > 0.01) {
    ch.phase += dt * 10 * amount;
    const sw = Math.sin(ch.phase) * 0.7 * amount;
    ch.legL.rotation.x = sw;
    ch.legR.rotation.x = -sw;
    ch.armL.rotation.x = -sw;
    ch.armR.rotation.x = sw;
  } else {
    ch.legL.rotation.x *= 0.8;
    ch.legR.rotation.x *= 0.8;
    ch.armL.rotation.x *= 0.8;
    ch.armR.rotation.x *= 0.8;
  }
}

// 新增沿巡邏路徑走動的路人
function addWalker(opts, points, speed = 2.0) {
  const ch = makeChibi(opts);
  const path = points.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
  ch.root.position.copy(path[0]);
  walkers.push({ ch, path, step: 1, speed });
}

// 建立頭上有黃色「?」的提示角色
function createHintNPC(x, z, shirtColor, labelText, hintText) {
  const ch = makeChibi({ shirt: shirtColor, hair: 0x2f3542 });
  ch.root.position.set(x, 0, z);
  blockCircles.push({ x, z, r: 0.45 });

  const badge = new THREE.Group();
  badge.position.set(x, 2.25, z);
  box(0.34, 0.34, 0.14, C.yellow, 0, 0.24, 0, badge);
  box(0.24, 0.24, 0.14, C.yellow, 0, -0.18, 0, badge);
  scene.add(badge);

  hints.push({ x, z, ch, badge, text: hintText });
  hintTags.push({ text: labelText, x, y: 2.85, z });
}

// 建立地面圓圈題目點（高度 y = 0.045，高於斑馬線與地磚，避免重疊閃爍）
function createQuizCircle(quizItem, x, z, tagX, tagZ) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.12, 28),
    new THREE.MeshBasicMaterial({ color: C.orange, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.045, z);
  scene.add(ring);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.8, 28),
    new THREE.MeshBasicMaterial({
      color: C.orange,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(x, 0.04, z);
  scene.add(disc);

  stations.push({
    ...quizItem,
    x,
    z,
    status: 'unanswered',
    firstAttemptDone: false,
    ring,
    disc,
    cooldown: 0,
  });

  circleTags.push({
    no: quizItem.no,
    name: quizItem.tagName,
    x: tagX,
    y: 1.6,
    z: tagZ,
  });
}

// 建構六座島嶼平台、橋樑、豐富場景道具、巡邏路人與六個題目點
function buildWorld() {
  const platforms = [
    { code: '03', badgeName: '交通', x: 0, z: 0, w: 15, d: 13, top: 'tile' },
    { code: '08', badgeName: '公園', x: -19, z: 0, w: 13, d: 13, top: 'grass' },
    { code: '05', badgeName: '學校', x: 18, z: -15, w: 14, d: 12, top: 'sand' },
    { code: '15', badgeName: '水岸', x: 16, z: 15, w: 14, d: 13, top: 'deck' },
    { code: '06', badgeName: '市場', x: -16, z: 16, w: 13, d: 12, top: 'tile' },
    { code: '09', badgeName: '海灣', x: 0, z: -17, w: 12, d: 10, top: 'grass' },
  ];

  for (const pf of platforms) {
    const sideMat = new THREE.MeshLambertMaterial({
      map: hazardTex(Math.max(4, Math.round((pf.w + pf.d) / 3))),
    });
    const topMat = new THREE.MeshLambertMaterial({
      map: surfaceTex(pf.top, pf.w, pf.d),
    });
    const bottomMat = new THREE.MeshLambertMaterial({ color: 0x5c636e });

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(pf.w, 1.2, pf.d), [
      sideMat,
      sideMat,
      topMat,
      bottomMat,
      sideMat,
      sideMat,
    ]);
    mesh.position.set(pf.x, -0.6, pf.z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);

    walkRects.push({
      minX: pf.x - pf.w / 2,
      maxX: pf.x + pf.w / 2,
      minZ: pf.z - pf.d / 2,
      maxZ: pf.z + pf.d / 2,
    });

    placeBadges.push({
      code: pf.code,
      name: pf.badgeName,
      x: pf.x - pf.w / 2 + 2.2,
      y: 0.4,
      z: pf.z + pf.d / 2 - 1.2,
    });
  }

  // 用橋連接六座島嶼平台
  bridge(-7.5, 0, -12.5, 0, 3.0);
  bridge(0, -6.5, 0, -12, 3.0);
  bridge(6, -15, 11, -15, 3.0);
  bridge(5.5, 6.5, 10.5, 11.5, 3.0);
  bridge(-6.5, 6.5, -10.5, 11.5, 3.0);

  // 1. 中央交通區（03）：巴士、斑馬線（移至 -4.8, 2.2，與 ① 圓圈錯開）、單車架與單車、路樹
  bus(2.2, -3.2, Math.PI / 2);
  crosswalk(-4.8, 2.2, 0);
  bikeRack(4.2, 2.5, Math.PI / 2);
  bike(3.3, 1.8, 0.3, C.orange);
  bike(3.3, 3.2, -0.2, 0x4ea8de);
  tree(-5.8, -4.5, 0.95, 'green');
  tree(5.8, 4.6, 0.9, 'green');

  // 2. 公園區（08）：足球場、櫻花樹與綠樹、長椅
  soccerField(-19.0, -1.8);
  tree(-24.2, -4.6, 1.05, 'sakura');
  tree(-13.8, -4.6, 0.95, 'sakura');
  tree(-24.2, 4.5, 1.0, 'sakura');
  tree(-14.2, 4.6, 0.95, 'green');
  bench(-22.5, 2.2, 0.5);
  bench(-15.5, -1.5, -0.6);

  // 3. 學校區（05）：校舍與綠樹
  school(18.5, -18.2);
  tree(13.2, -19.5, 1.0, 'green');
  tree(23.5, -11.2, 0.95, 'green');

  // 4. 水岸區（15）：木棧道護欄、常綠松樹、長椅與海面漂浮小船
  boardwalkRail(16.0, 20.6, 8.5, 0);
  tree(11.5, 11.2, 1.05, 'pine');
  tree(13.2, 11.8, 0.85, 'pine');
  bench(18.5, 17.5, -0.4);
  seaBoat(24.5, 21.5);
  seaBoat(-26.5, 14.0);

  // 5. 市場區（06）：小屋、紅白遮陽棚攤位與櫻花樹
  marketStalls(-16.2, 15.5);
  tree(-20.8, 11.8, 0.95, 'sakura');

  // 6. 海灣區（09）：海邊綠樹與櫻花樹
  tree(-4.2, -19.8, 0.95, 'green');
  tree(4.2, -19.8, 0.9, 'sakura');

  // 六個地點的橘色圓圈題目點（① 放在 (-2.0, 3.6)，與斑馬線完全分開）
  const circleSpecs = [
    { q: QUIZ_DATA[0], x: -2.0, z: 3.6, tx: -2.0, tz: 2.2 }, // ① 通學區
    { q: QUIZ_DATA[1], x: 3.8, z: 4.2, tx: 3.8, tz: 2.8 }, // ② 單車驛站
    { q: QUIZ_DATA[2], x: -19.0, z: 2.4, tx: -19.0, tz: 1.0 }, // ③ 公園球場
    { q: QUIZ_DATA[3], x: 16.0, z: 15.2, tx: 16.0, tz: 13.8 }, // ④ 河濱步道
    { q: QUIZ_DATA[4], x: 17.5, z: -13.2, tx: 17.5, tz: -14.6 }, // ⑤ 校門口
    { q: QUIZ_DATA[5], x: -15.5, z: 18.2, tx: -15.5, tz: 16.8 }, // ⑥ 市場攤位
  ];
  for (const spec of circleSpecs) {
    createQuizCircle(spec.q, spec.x, spec.z, spec.tx, spec.tz);
  }

  // 頭上有黃色「?」的提示角色
  createHintNPC(-0.5, 1.5, 0x5b8def, '小島嚮導', QUIZ_DATA[0].tip);
  createHintNPC(1.5, 3.8, 0xe07a5f, '單車教練', QUIZ_DATA[1].tip);
  createHintNPC(-16.8, -4.2, 0x3d9970, '園藝老師', QUIZ_DATA[2].tip);
  createHintNPC(13.2, 16.5, 0x9b72cf, '水岸志工', QUIZ_DATA[3].tip);
  createHintNPC(14.8, -13.2, 0xf2a6b8, '海風老師', QUIZ_DATA[4].tip);
  createHintNPC(-13.2, 15.8, 0x4ea8de, '市集老闆', QUIZ_DATA[5].tip);

  // 多位會走動的巡邏路人（公園、中央交通、水岸木棧道、市場）
  addWalker(
    { shirt: 0xf2a6b8, helmet: C.yellow },
    [
      [-21, -2],
      [-16, -2],
      [-16, 2],
      [-21, 2],
    ],
    2.2
  );
  addWalker(
    { shirt: 0x4ea8de, pants: 0x2b2d30 },
    [
      [-4.5, -2.5],
      [1.2, -2.5],
      [1.2, 0.5],
      [-4.5, 0.5],
    ],
    1.9
  );
  addWalker(
    { shirt: 0x3d9970, helmet: C.yellow },
    [
      [12.5, 18.5],
      [19.5, 18.5],
      [19.5, 13.5],
      [12.5, 13.5],
    ],
    1.8
  );
  addWalker(
    { shirt: 0xe07a5f, pants: 0x3b4d6b },
    [
      [-18.5, 13.5],
      [-12.5, 13.5],
      [-12.5, 17.0],
      [-18.5, 17.0],
    ],
    1.7
  );

  // 玩家大頭公仔
  const player = makeChibi({ shirt: C.orange, hair: 0x2b1d14, bag: 0x5b8def });
  player.root.position.copy(playerPos);
  return player;
}

// 檢查座標是否在可行走平台或橋樑上
function canWalkAt(x, z) {
  for (const r of walkRects) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return true;
    }
  }
  return false;
}

// 檢查座標是否撞到障礙物
function hitObstacle(x, z, r = 0.4) {
  for (const b of blockRects) {
    const cx = Math.max(b.minX, Math.min(x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  for (const c of blockCircles) {
    const dx = x - c.x;
    const dz = z - c.z;
    const rr = r + c.r;
    if (dx * dx + dz * dz < rr * rr) return true;
  }
  return false;
}

// 嘗試移動角色（遇障礙或邊界時拆軸滑行）
function tryMove(dx, dz) {
  const nx = playerPos.x + dx;
  const nz = playerPos.z + dz;
  if (canWalkAt(nx, nz) && !hitObstacle(nx, nz)) {
    playerPos.x = nx;
    playerPos.z = nz;
    return true;
  }
  if (canWalkAt(nx, playerPos.z) && !hitObstacle(nx, playerPos.z)) {
    playerPos.x = nx;
    return true;
  }
  if (canWalkAt(playerPos.x, nz) && !hitObstacle(playerPos.x, nz)) {
    playerPos.z = nz;
    return true;
  }
  return false;
}

// 更新正交攝影機投影邊界
function resizeCamera(w, h) {
  const aspect = w / Math.max(h, 1);
  camera.left = (-viewSize * aspect) / 2;
  camera.right = (viewSize * aspect) / 2;
  camera.top = viewSize / 2;
  camera.bottom = -viewSize / 2;
  camera.updateProjectionMatrix();
}

// 處理作答（計分以第一次作答為準；答對變綠色、答錯變紅色）
function submitAnswer(optIdx) {
  if (!activeStation) return;
  if (optIdx < 0 || optIdx >= activeStation.options.length) return;

  if (!activeStation.firstAttemptDone) {
    activeStation.firstAttemptDone = true;
    if (optIdx === activeStation.answer) {
      firstTryCorrect += 1;
    }
  }

  if (optIdx === activeStation.answer) {
    activeStation.status = 'correct';
    activeStation.ring.material.color.setHex(C.green);
    activeStation.disc.material.color.setHex(C.green);
    activeStation.cooldown = 1.2;
    feedbackMsg = '答對了！圓圈已變成綠色。';
    activeStation = null;

    if (stations.every((s) => s.status === 'correct')) {
      gameState = 'finished';
    }
  } else {
    activeStation.status = 'wrong';
    activeStation.ring.material.color.setHex(C.red);
    activeStation.disc.material.color.setHex(C.red);
    activeStation.cooldown = 1.2;
    feedbackMsg = '答錯了（紅色）！離開圓圈後可以再去試一次。';
    activeStation = null;
  }
}

// 重新開始整趟測驗
function resetQuiz() {
  playerPos.set(0, 0, 0);
  targetPos = null;
  camYaw = Math.PI * 0.25;
  viewSize = 32;
  resizeCamera(window.innerWidth, window.innerHeight);
  activeStation = null;
  firstTryCorrect = 0;
  feedbackMsg = '';
  for (const s of stations) {
    s.status = 'unanswered';
    s.firstAttemptDone = false;
    s.cooldown = 0;
    s.ring.material.color.setHex(C.orange);
    s.disc.material.color.setHex(C.orange);
  }
  gameState = 'playing';
}

const player = buildWorld();
resizeCamera(window.innerWidth, window.innerHeight);

// 建立 p5.js 實例模式主程式
new p5((p) => {
  let prevMs = 0;
  let dragging = false;
  let lastDragX = 0;
  let movedWhileDrag = false;

  let startBtnRect = null;
  let helpBtnRect = null;
  let restartBtnRect = null;
  let optionRects = [];

  // 文字自動換行工具：避免題目或選項超出卡片框框
  function wrapLines(text, maxWidth) {
    const chars = Array.from(text);
    const lines = [];
    let line = '';
    for (const ch of chars) {
      const testLine = line + ch;
      if (p.textWidth(testLine) > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line = testLine;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  p.setup = () => {
    const cnv = p.createCanvas(window.innerWidth, window.innerHeight);
    cnv.position(0, 0);
    cnv.style('position', 'fixed');
    cnv.style('top', '0');
    cnv.style('left', '0');
    prevMs = p.millis();
  };

  p.windowResized = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizeCamera(window.innerWidth, window.innerHeight);
    p.resizeCanvas(window.innerWidth, window.innerHeight);
  };

  p.mouseWheel = (e) => {
    viewSize = p.constrain(viewSize + e.delta * 0.015, 16, 54);
    resizeCamera(window.innerWidth, window.innerHeight);
  };

  p.mousePressed = () => {
    const mx = p.mouseX;
    const my = p.mouseY;

    if (gameState === 'intro') {
      if (
        startBtnRect &&
        mx >= startBtnRect.x &&
        mx <= startBtnRect.x + startBtnRect.w &&
        my >= startBtnRect.y &&
        my <= startBtnRect.y + startBtnRect.h
      ) {
        gameState = 'playing';
      }
      return;
    }

    if (gameState === 'finished') {
      if (
        restartBtnRect &&
        mx >= restartBtnRect.x &&
        mx <= restartBtnRect.x + restartBtnRect.w &&
        my >= restartBtnRect.y &&
        my <= restartBtnRect.y + restartBtnRect.h
      ) {
        resetQuiz();
      }
      return;
    }

    if (activeStation) {
      for (let i = 0; i < optionRects.length; i++) {
        const r = optionRects[i];
        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
          submitAnswer(i);
          return;
        }
      }
      return;
    }

    if (
      helpBtnRect &&
      mx >= helpBtnRect.x &&
      mx <= helpBtnRect.x + helpBtnRect.w &&
      my >= helpBtnRect.y &&
      my <= helpBtnRect.y + helpBtnRect.h
    ) {
      showHelp = !showHelp;
      return;
    }

    dragging = true;
    lastDragX = mx;
    movedWhileDrag = false;
  };

  p.mouseDragged = () => {
    if (!dragging || gameState !== 'playing' || activeStation) return;
    const dx = p.mouseX - lastDragX;
    if (Math.abs(dx) > 2) movedWhileDrag = true;
    camYaw -= dx * 0.008;
    lastDragX = p.mouseX;
  };

  p.mouseReleased = () => {
    if (!dragging) return;
    dragging = false;
    if (gameState !== 'playing' || activeStation || movedWhileDrag) return;

    mouseNDC.x = (p.mouseX / p.width) * 2 - 1;
    mouseNDC.y = -(p.mouseY / p.height) * 2 + 1;
    raycaster.setFromCamera(mouseNDC, camera);
    const pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, pt) && canWalkAt(pt.x, pt.z)) {
      targetPos = new THREE.Vector3(pt.x, 0, pt.z);
    }
  };

  p.keyPressed = () => {
    if (gameState === 'playing' && activeStation) {
      if (p.key === '1') submitAnswer(0);
      else if (p.key === '2') submitAnswer(1);
      else if (p.key === '3') submitAnswer(2);
      else if (p.key === '4') submitAnswer(3);
      return;
    }

    if (p.key === 'h' || p.key === 'H') {
      showHelp = !showHelp;
    } else if (p.key === 'q' || p.key === 'Q') {
      camYaw += 0.22;
    } else if (p.key === 'e' || p.key === 'E') {
      camYaw -= 0.22;
    } else if (p.key === 'r' || p.key === 'R') {
      camYaw = Math.PI * 0.25;
      viewSize = 32;
      resizeCamera(window.innerWidth, window.innerHeight);
    } else if (p.key === '+' || p.key === '=') {
      viewSize = p.constrain(viewSize - 2, 16, 54);
      resizeCamera(window.innerWidth, window.innerHeight);
    } else if (p.key === '-' || p.key === '_') {
      viewSize = p.constrain(viewSize + 2, 16, 54);
      resizeCamera(window.innerWidth, window.innerHeight);
    }
  };

  // 步驟 1：更新玩家、提示角色、多位巡邏路人、小船與攝影機
  function update(dt, t) {
    for (const s of stations) {
      if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
    }

    let moveAmt = 0;
    if (gameState === 'playing' && !activeStation) {
      let kx = 0;
      let ky = 0;
      if (p.keyIsDown(p.RIGHT_ARROW) || p.keyIsDown(68)) kx += 1;
      if (p.keyIsDown(p.LEFT_ARROW) || p.keyIsDown(65)) kx -= 1;
      if (p.keyIsDown(p.UP_ARROW) || p.keyIsDown(87)) ky += 1;
      if (p.keyIsDown(p.DOWN_ARROW) || p.keyIsDown(83)) ky -= 1;

      const rightVec = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw)).normalize();
      const upVec = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw)).normalize();

      if (kx !== 0 || ky !== 0) {
        targetPos = null;
        const len = Math.hypot(kx, ky);
        kx /= len;
        ky /= len;
        const mx = rightVec.x * kx + upVec.x * ky;
        const mz = rightVec.z * kx + upVec.z * ky;
        if (tryMove(mx * 6.5 * dt, mz * 6.5 * dt)) {
          moveAmt = 1;
          playerYaw = Math.atan2(mx, mz);
        }
      } else if (targetPos) {
        const dx = targetPos.x - playerPos.x;
        const dz = targetPos.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.16) {
          const vx = dx / dist;
          const vz = dz / dist;
          const step = Math.min(6.5 * dt, dist);
          if (tryMove(vx * step, vz * step)) {
            moveAmt = 1;
            playerYaw = Math.atan2(vx, vz);
          } else {
            targetPos = null;
          }
        } else {
          targetPos = null;
        }
      }
    }

    player.root.position.copy(playerPos);
    player.root.rotation.y = playerYaw;
    animateWalk(player, moveAmt, dt);

    if (gameState === 'playing' && !activeStation) {
      for (const s of stations) {
        const d = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
        if (d < 1.3 && s.status !== 'correct' && s.cooldown <= 0) {
          activeStation = s;
          targetPos = null;
          break;
        }
      }
    }

    currentHint = null;
    for (const h of hints) {
      h.badge.position.y = 2.25 + Math.sin(t * 3 + h.x) * 0.1;
      if (Math.hypot(playerPos.x - h.x, playerPos.z - h.z) < 2.3) {
        currentHint = h;
      }
    }

    for (const w of walkers) {
      const dest = w.path[w.step];
      const dx = dest.x - w.ch.root.position.x;
      const dz = dest.z - w.ch.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.15) {
        w.step = (w.step + 1) % w.path.length;
      } else {
        w.ch.root.position.x += (dx / dist) * w.speed * dt;
        w.ch.root.position.z += (dz / dist) * w.speed * dt;
        w.ch.root.rotation.y = Math.atan2(dx, dz);
        animateWalk(w.ch, 0.85, dt);
      }
    }

    for (const b of floatingBoats) {
      b.mesh.position.y = -0.75 + Math.sin(t * 2.0 + b.phase) * 0.06;
      b.mesh.rotation.z = Math.sin(t * 1.5 + b.phase) * 0.03;
    }

    camera.position.set(
      playerPos.x + Math.sin(camYaw) * CAM_DIST,
      CAM_HEIGHT,
      playerPos.z + Math.cos(camYaw) * CAM_DIST
    );
    camera.lookAt(playerPos);
  }

  // 步驟 3：p5.js 繪製標籤、說明、不溢出題目框與開始／完成畫面
  function drawHUD(t) {
    p.clear();
    optionRects = [];

    if (gameState === 'intro') {
      p.fill(245, 242, 235, 248);
      p.rect(0, 0, p.width, p.height);

      const boxW = Math.min(640, p.width - 40);
      const bx = (p.width - boxW) / 2;
      const by = Math.max(24, (p.height - 430) / 2);

      p.noStroke();
      p.fill(232, 116, 59);
      p.rect(bx, by, 230, 30, 15);
      p.fill(255);
      p.textAlign(p.CENTER, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(13);
      p.text('AI 指令改作品｜複習測驗', bx + 115, by + 15);

      p.fill(35, 38, 42);
      p.textAlign(p.LEFT, p.TOP);
      p.textSize(28);
      p.text('歡迎來到島嶼小鎮！', bx, by + 44);
      p.textSize(22);
      p.text('走遍六個地點，回答六個題目。', bx, by + 82);

      const rules = [
        { dot: '#e8743b', txt: '走進橘色圓圈就會出現一題（綠色＝答對、紅色＝再去試一次）' },
        { dot: '#f2c230', txt: '頭上有黃色「?」的人是提示角色，靠近他們就會說重點' },
        { dot: '#4ea8de', txt: '不知道去哪裡？按右上角 HELP 或 H 鍵，可以請他們帶路' },
        { dot: '#2ea44f', txt: '全部答對就完成，計分以第一次作答為準' },
      ];
      p.textStyle(p.NORMAL);
      p.textSize(14);
      rules.forEach((item, idx) => {
        const ry = by + 128 + idx * 32;
        p.fill(item.dot);
        p.ellipse(bx + 10, ry + 8, 12, 12);
        p.fill(45, 48, 54);
        p.textAlign(p.LEFT, p.TOP);
        p.text(item.txt, bx + 28, ry);
      });

      const ctrlY = by + 266;
      const ctrlH = 66;
      p.fill(234, 229, 218);
      p.rect(bx, ctrlY, boxW, ctrlH, 10);

      p.fill(95, 92, 86);
      p.textAlign(p.LEFT, p.TOP);
      p.textStyle(p.NORMAL);
      p.textSize(13);
      p.text('方向鍵 / WASD 移動   點地面走過去   左鍵拖曳旋轉', bx + 18, ctrlY + 13);
      p.text('滾輪或 + - 縮放   Q / E 轉場景   R 重設角度   選項也可以按 1～4', bx + 18, ctrlY + 37);

      const btnW = 148;
      const btnH = 48;
      const btnX = bx;
      const btnY = ctrlY + ctrlH + 18;
      startBtnRect = { x: btnX, y: btnY, w: btnW, h: btnH };

      p.fill(38, 40, 44);
      p.rect(btnX, btnY, btnW, btnH, 10);
      p.fill(255);
      p.textAlign(p.CENTER, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(16);
      p.text('開始測驗', btnX + btnW / 2, btnY + btnH / 2);
      return;
    }

    for (const pb of placeBadges) {
      const v = new THREE.Vector3(pb.x, pb.y, pb.z).project(camera);
      const sx = ((v.x + 1) / 2) * p.width;
      const sy = ((1 - v.y) / 2) * p.height;

      p.push();
      p.translate(sx, sy);
      p.noStroke();
      p.fill(43, 45, 48, 225);
      p.rectMode(p.CENTER);
      p.rect(0, 0, 56, 18, 4);
      p.fill(232, 116, 59);
      p.textAlign(p.LEFT, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(9.5);
      p.text(pb.code, -23, 0);
      p.fill(255);
      p.text(pb.name, -6, 0);
      p.pop();
    }

    for (const ct of circleTags) {
      const v = new THREE.Vector3(ct.x, ct.y + Math.sin(t * 2.2 + ct.x) * 0.06, ct.z).project(camera);
      const sx = ((v.x + 1) / 2) * p.width;
      const sy = ((1 - v.y) / 2) * p.height;

      p.push();
      p.translate(sx, sy);
      p.noStroke();
      p.fill(255, 255, 255, 240);
      p.rectMode(p.CENTER);
      p.rect(0, 0, 76, 20, 10);
      p.fill(232, 116, 59);
      p.ellipse(-28, 0, 14, 14);
      p.fill(255);
      p.textAlign(p.CENTER, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(10);
      p.text(ct.no, -28, 0);
      p.fill(43, 45, 48);
      p.textSize(10.5);
      p.text(ct.name, 7, 0);
      p.pop();
    }

    for (const ht of hintTags) {
      const v = new THREE.Vector3(ht.x, ht.y + Math.sin(t * 2.8 + ht.z) * 0.07, ht.z).project(camera);
      const sx = ((v.x + 1) / 2) * p.width;
      const sy = ((1 - v.y) / 2) * p.height;

      p.push();
      p.translate(sx, sy);
      p.noStroke();
      p.fill(255, 252, 238, 240);
      p.rectMode(p.CENTER);
      p.rect(0, 0, 74, 18, 9);
      p.fill(242, 194, 48);
      p.ellipse(-27, 0, 13, 13);
      p.fill(43, 45, 48);
      p.textAlign(p.CENTER, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(9.5);
      p.text('?', -27, 0);
      p.textSize(10);
      p.text(ht.text, 6, 0);
      p.pop();
    }

    const solvedCount = stations.filter((s) => s.status === 'correct').length;
    p.push();
    p.noStroke();
    p.fill(255, 255, 255, 242);
    p.rect(14, 14, 210, 68, 8);
    p.fill(43, 45, 48);
    p.textAlign(p.LEFT, p.TOP);
    p.textStyle(p.BOLD);
    p.textSize(13.5);
    p.text('島嶼小鎮測驗', 24, 22);
    p.fill(105, 110, 118);
    p.textStyle(p.NORMAL);
    p.textSize(10.5);
    p.text(`答對 ${solvedCount}/${stations.length}   第一次就答對 ${firstTryCorrect} 題`, 24, 42);

    stations.forEach((s, idx) => {
      const bx = 24 + idx * 24;
      const by = 60;
      p.fill(s.status === 'correct' ? '#2ea44f' : s.status === 'wrong' ? '#d9383a' : '#f1f3f5');
      p.ellipse(bx + 7, by + 6, 15, 15);
      p.fill(s.status === 'unanswered' ? '#555' : '#fff');
      p.textAlign(p.CENTER, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(10);
      p.text(idx + 1, bx + 7, by + 6);
    });
    p.pop();

    const hw = 112;
    const hh = 34;
    const hx = p.width - hw - 14;
    const hy = 14;
    helpBtnRect = { x: hx, y: hy, w: hw, h: hh };

    p.push();
    p.noStroke();
    p.fill(showHelp ? '#e8743b' : '#f2c230');
    p.rect(hx, hy, hw, hh, 17);
    p.fill(showHelp ? '#ffffff' : '#2b2d30');
    p.textAlign(p.CENTER, p.CENTER);
    p.textStyle(p.BOLD);
    p.textSize(12);
    p.text('HELP 提示角色', hx + hw / 2, hy + hh / 2);
    p.pop();

    if (showHelp) {
      const nextSt = stations.find((s) => s.status !== 'correct');
      const cardW = 280;
      const cardH = 116;
      const cx = p.width - cardW - 14;
      const cy = 56;

      p.push();
      p.noStroke();
      p.fill(255, 255, 255, 246);
      p.rect(cx, cy, cardW, cardH, 10);
      p.fill(43, 45, 48);
      p.textAlign(p.LEFT, p.TOP);
      p.textStyle(p.BOLD);
      p.textSize(12.5);
      p.text('小島帶路提示', cx + 14, cy + 12);
      p.textStyle(p.NORMAL);
      p.textSize(11);
      p.fill(80, 86, 95);
      if (nextSt) {
        p.text(
          `前往 ${nextSt.no} ${nextSt.tagName}（${nextSt.place}）\n座標約 (${nextSt.x}, ${nextSt.z})，走進橘色圓圈作答\n靠近黃色「?」公仔可聽重點提示`,
          cx + 14,
          cy + 32
        );
      } else {
        p.text('六個小島地點都答對完成囉！', cx + 14, cy + 34);
      }
      p.pop();
    }

    p.push();
    p.noStroke();
    p.fill(255, 255, 255, 195);
    p.rectMode(p.CENTER);
    p.rect(p.width / 2, p.height - 16, Math.min(620, p.width - 28), 24, 12);
    p.fill(75, 80, 88);
    p.textAlign(p.CENTER, p.CENTER);
    p.textStyle(p.NORMAL);
    p.textSize(10.5);
    p.text(
      '走進橘色圓圈就會出題  靠近頭上有「?」的人可以拿提示  H：提示角色  拖曳：滑鼠旋轉  QE：轉場景',
      p.width / 2,
      p.height - 16
    );
    p.pop();

    if (currentHint && !activeStation && gameState === 'playing') {
      const dw = Math.min(540, p.width - 36);
      const dx = (p.width - dw) / 2;
      const dy = p.height - 92;

      p.push();
      p.noStroke();
      p.fill(255, 251, 232, 250);
      p.rect(dx, dy, dw, 54, 10);
      p.fill(165, 115, 8);
      p.textAlign(p.LEFT, p.CENTER);
      p.textStyle(p.BOLD);
      p.textSize(12.5);
      p.text(currentHint.text, dx + 16, dy + 27);
      p.pop();
    }

    if (feedbackMsg && !activeStation && gameState === 'playing') {
      p.push();
      p.noStroke();
      p.fill(38, 40, 44, 225);
      p.rect(14, 90, 315, 28, 8);
      p.fill(255);
      p.textAlign(p.LEFT, p.CENTER);
      p.textSize(11.5);
      p.text(feedbackMsg, 24, 104);
      p.pop();
    }

    if (activeStation && gameState === 'playing') {
      const mw = Math.min(540, p.width - 36);
      const innerW = mw - 44;
      const mx = (p.width - mw) / 2;

      p.textStyle(p.BOLD);
      p.textSize(16);
      const qLines = wrapLines(activeStation.question, innerW);

      p.textStyle(p.NORMAL);
      p.textSize(13.5);
      const wrappedOpts = activeStation.options.map((opt, idx) =>
        wrapLines(`${idx + 1}. ${opt}`, innerW - 24)
      );

      const qStartY = 44;
      const qHeight = qLines.length * 22;
      const optStartY = qStartY + qHeight + 16;
      const optHeights = wrappedOpts.map((lines) => Math.max(40, lines.length * 20 + 14));
      const totalOptHeight = optHeights.reduce((acc, h) => acc + h + 10, 0);
      const mh = Math.min(p.height - 32, optStartY + totalOptHeight + 14);
      const my = (p.height - mh) / 2;

      p.push();
      p.fill(0, 0, 0, 120);
      p.rect(0, 0, p.width, p.height);

      p.noStroke();
      p.fill(255);
      p.rect(mx, my, mw, mh, 16);

      p.fill(232, 116, 59);
      p.textAlign(p.LEFT, p.TOP);
      p.textStyle(p.BOLD);
      p.textSize(12.5);
      p.text(
        `地點 ${activeStation.no} ${activeStation.tagName}・${activeStation.place}｜${activeStation.title}`,
        mx + 22,
        my + 18
      );

      p.fill(38, 40, 44);
      p.textSize(16);
      qLines.forEach((ql, i) => {
        p.text(ql, mx + 22, my + qStartY + i * 22);
      });

      let curOptY = my + optStartY;
      wrappedOpts.forEach((lines, idx) => {
        const oh = optHeights[idx];
        const ox = mx + 22;
        optionRects.push({ x: ox, y: curOptY, w: innerW, h: oh });

        p.fill(244, 246, 249);
        p.rect(ox, curOptY, innerW, oh, 10);

        p.fill(38, 40, 44);
        p.textStyle(p.NORMAL);
        p.textSize(13.5);
        lines.forEach((ol, li) => {
          p.text(ol, ox + 14, curOptY + 8 + li * 20);
        });
        curOptY += oh + 10;
      });
      p.pop();
    }

    if (gameState === 'finished') {
      const fw = Math.min(480, p.width - 40);
      const fh = 235;
      const fx = (p.width - fw) / 2;
      const fy = (p.height - fh) / 2;

      p.push();
      p.fill(0, 0, 0, 130);
      p.rect(0, 0, p.width, p.height);

      p.noStroke();
      p.fill(255);
      p.rect(fx, fy, fw, fh, 16);

      p.fill(46, 164, 79);
      p.textAlign(p.CENTER, p.TOP);
      p.textStyle(p.BOLD);
      p.textSize(22);
      p.text('恭喜完成六個小島地點測驗！', fx + fw / 2, fy + 26);

      p.fill(43, 45, 48);
      p.textSize(15);
      p.text(
        `第一次作答就答對：${firstTryCorrect} / ${stations.length} 題\n（計分以第一次作答為準）`,
        fx + fw / 2,
        fy + 74
      );

      const rw = 140;
      const rh = 42;
      const rx = fx + (fw - rw) / 2;
      const ry = fy + 154;
      restartBtnRect = { x: rx, y: ry, w: rw, h: rh };

      p.fill(38, 40, 44);
      p.rect(rx, ry, rw, rh, 10);
      p.fill(255);
      p.textSize(14);
      p.text('再玩一次', rx + rw / 2, ry + 13);
      p.pop();
    }
  }

  // p5.js 主迴圈：1. 更新 -> 2. 渲染 3D -> 3. 繪製 2D 介面
  p.draw = () => {
    const now = p.millis();
    const dt = Math.min((now - prevMs) / 1000, 0.05);
    prevMs = now;
    const t = now / 1000;

    update(dt, t);
    renderer.render(scene, camera);
    drawHUD(t);
  };
});
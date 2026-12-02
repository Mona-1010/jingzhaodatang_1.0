/* Generated from the editable modules by tools/build-local.mjs. */
(()=>{
const modules={
"src/main.js":function(require){
const { mountTangScene } = require("src/components/tangDressingScene.js");

/**
 * 入口：仅挂载唐代场景（纯静态 ES Module，无构建步骤）。
 * 样式在 index.html 中通过 <link> 引入，便于直接部署到 GitHub Pages。
 * 未来四朝站点可在此处改为场景切换/路由，唐代本身保持为可独立嵌入的组件。
 */
function boot() {
  mountTangScene(document.body);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

return {};
},
"src/components/tangDressingScene.js":function(require){
const { SCENE } = require("src/data/tangSceneLayout.js");
const { makeupById, makeupGroups, resolveLayers, tangMakeups } = require("src/data/tangMakeups.js");
const {
  closeDrawer,
  getState,
  goStage,
  isPristine,
  openMakeupIntro,
  openTool,
  resetMakeup,
  selectMakeup,
  setActiveGroup,
  subscribe,
} = require("src/store/tangStore.js");
const { createArchiveDrawer } = require("src/components/archiveDrawer.js");
const { createMirrorPortrait, preloadLayers } = require("src/components/mirrorPortrait.js");
const { createToolHotspots } = require("src/components/toolHotspots.js");
const { el } = require("src/utils/dom.js");

/**
 * 唐代梳妆场景：背景 + 镜中人物 + 透明热区 + 右侧抽屉。
 * 只组装，不持有业务状态；状态全部来自 store，便于后续朝代复用。
 */
function mountTangScene(root = document.body) {
  const stage = el('div', { class: 'stage', 'aria-label': '唐代梳妆台场景' });

  const bg = el('img', {
    class: 'stage__bg',
    src: SCENE.background,
    alt: '唐代室内妆台：铜花镜、漆奁与十式妆具',
    draggable: 'false',
    fetchpriority: 'high',
  });
  stage.append(bg);

  const portrait = createMirrorPortrait();
  stage.append(portrait.el);

  const hotspots = createToolHotspots({
    onSelect: (toolId) => openTool(toolId),
  });
  stage.append(hotspots.el);

  const masthead = el('div', { class: 'masthead' }, [
    el('div', { class: 'masthead__brand' }, [
      el('p', { class: 'masthead__title', text: '镜照大唐' }),
      el('p', { class: 'masthead__sub', text: '唐 · 梳妆' }),
    ]),
    el('div', { class: 'masthead__aside' }, [
      el('button', {
        class: 'text-btn',
        type: 'button',
        'data-action': 'reset',
        text: '卸妆',
        title: '恢复素颜初始状态',
        onclick: () => resetMakeup(),
      }),
    ]),
  ]);

  const stateStrip = el('div', { class: 'state-strip', 'aria-live': 'polite' });

  const drawer = createArchiveDrawer();

  root.append(stage, masthead, stateStrip, drawer.el);

  /* ---------------- 场景等比缩放：背景、人物、热区共用同一变换 ---------------- */
  function fitScene() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const narrow = vw <= 760;
    // 窄屏：抽屉改成下方抽屉，场景整体缩到上半屏，画面与镜中人物仍完整可见
    const k = narrow
      ? Math.min(vw / SCENE.width, (vh * 0.52) / SCENE.height)
      : Math.min(vw / SCENE.width, vh / SCENE.height);
    const x = (vw - SCENE.width * k) / 2;
    const y = narrow
      ? Math.max(72, vh * 0.075)
      : (vh - SCENE.height * k) / 2;
    stage.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  }
  window.addEventListener('resize', fitScene);
  fitScene();

  /* ---------------- 渲染 ---------------- */
  const ORDER = [
    'base',
    'blush',
    'foreheadYellow',
    'eyebrow',
    'eye',
    'lip',
    'huadian',
    'mianye',
    'xiehong',
    'buyao',
    'hairpin',
    'hair',
    'flower',
    'comb',
  ];

  function renderStateStrip(makeup) {
    stateStrip.replaceChildren();
    const items = [];
    for (const key of ORDER) {
      const group = makeupGroups[key];
      if (!group) continue;
      const value = makeup[group.stateKey];
      if (!value) continue;
      if (key === 'base') {
        if (value !== 'powder') continue;
        items.push({ label: '底妆', name: '白妆' });
        continue;
      }
      const option = makeupById.get(value);
      if (option) {
        const short = option.name;
        // 名称里已含分类词时不再重复前缀（如「点状面靥」）
        const tab = short.includes(group.tab) ? '' : group.tab;
        items.push({ label: tab, name: short });
      }
    }
    stateStrip.classList.toggle('is-empty', items.length === 0);
    items.forEach((item, index) => {
      stateStrip.append(
        el('span', { class: 'state-strip__item' }, [
          index ? el('span', { class: 'state-strip__dot' }) : null,
          el('span', {
            text: item.label ? `${item.label} · ${item.name}` : item.name,
          }),
        ])
      );
    });
  }

  function render(state) {
    portrait.update(state.makeup);
    drawer.update(state);
    renderStateStrip(state.makeup);
    const resetBtn = masthead.querySelector('[data-action="reset"]');
    if (resetBtn) resetBtn.disabled = isPristine(state.makeup);
    document.body.dataset.drawerOpen = state.drawer.isOpen ? 'true' : 'false';
  }

  subscribe(render);
  render(getState());

  /* ---------------- 预载：让换妆即时生效 ---------------- */
  const paths = new Set();
  for (const m of tangMakeups) { paths.add(m.assetPath); for (const src of Object.values(m.variants || {})) paths.add(src); }
  for (const layer of resolveLayers(getState().makeup)) paths.add(layer.src);
  preloadLayers([...paths]);

  /* ---------------- 调试模式 ?debug=1 ---------------- */
  const params = new URLSearchParams(window.location.search);
  if (params.get('debug') === '1') {
    document.body.classList.add('debug');
    hotspots.showDebugLabels(true);
    root.append(
      el('div', {
        class: 'debug-hint',
        text: `debug · 场景 ${SCENE.width}×${SCENE.height} · 视口 ${window.innerWidth}×${window.innerHeight}`,
      })
    );

    // 调试辅助：?debug=1&seed=TANG_M002,TANG_M023,TANG_M028&tool=TANG_T002&stage=makeup-select
    const seed = params.get('seed');
    if (seed) {
      for (const id of seed.split(',')) {
        if (id.trim()) selectMakeup(id.trim());
      }
    }
    const toolId = params.get('tool');
    if (toolId) {
      openTool(toolId);
      const stage = params.get('stage');
      if (stage === 'makeup-select' || stage === 'makeup-intro') {
        goStage(stage);
        const introId = params.get('intro');
        if (stage === 'makeup-intro' && introId) openMakeupIntro(introId);
      }
      const group = params.get('group');
      if (group) setActiveGroup(group);
    }
  }

  /* ---------------- 键盘 ---------------- */
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && getState().drawer.isOpen) closeDrawer();
  });

  return { stage, drawer };
}

return {mountTangScene};
},
"src/data/tangSceneLayout.js":function(require){
const { mirrorMask, mirrorMaskPolygonCss } = require("src/data/mirrorMask.js");

/**
 * 唐代场景布局配置（集中管理，便于后续宋/明/清沿用同一套机制）。
 * 坐标系：1672 × 941，原点在左上角，X 向右，Y 向下。
 */
const SCENE = {
  dynasty: '唐',
  width: 1672,
  height: 941,
  background: 'assets/tang/scene/study.png',
  /** 留边颜色取自背景上缘 / 下缘，避免出现白色网页背景 */
  edgeTop: '#eec9ad',
  edgeBottom: '#a5694d',
};

/** 人物画布：所有妆容、发髻、发饰图层共用的 1199×1312 坐标系 */
const PORTRAIT_CANVAS = { width: 1199, height: 1312 };

/**
 * 整个人物容器在场景中的统一放置参数。
 * 只允许通过这里调整：所有妆容状态共用同一组数值，绝不单独缩放某一图层。
 * 亲测取值：scale 0.50 时，最高发髻与簪花恰好落在镜面内部；
 * 眉线约在镜面 y≈338，肩线自然被镜面下缘裁切。
 */
const PORTRAIT_PLACEMENT = {
  scale: 0.5,
  /** 缩放后人物容器左上角在场景坐标系中的位置 */
  x: 572,
  y: 114,
};

/** 镜面遮罩：由 tools/sync-assets.mjs 从正式背景图检测得到 */
const MIRROR = {
  box: mirrorMask.box,
  polygon: mirrorMask.polygon,
  clipPath: `polygon(${mirrorMaskPolygonCss})`,
  /** 镜框细窄介绍热区（环形） */
  ring: { cx: 883, cy: 350, r: 296, strokeWidth: 44 },
};

/**
 * 图层顺序（数值越大越靠上）。
 * 步摇、簪钗位于发髻之下，使簪杆自然被头发遮住；
 * 簪花、梳背位于发髻表面。
 */
const LAYER_ORDER = {
  base: 10,
  blush: 20,
  foreheadYellow: 30,
  eyebrow: 40,
  eye: 45,
  lip: 50,
  huadian: 60,
  mianye: 62,
  xiehong: 64,
  buyao: 70,
  hairpin: 72,
  hair: 80,
  flower: 90,
  comb: 92,
};

/** 妆具热区在场景坐标系中的位置（形状：rect / ellipse / ring） */
const HOTSPOT_SHAPES = { rect: 'rect', ellipse: 'ellipse', ring: 'ring' };

return {SCENE,PORTRAIT_CANVAS,PORTRAIT_PLACEMENT,MIRROR,LAYER_ORDER,HOTSPOT_SHAPES};
},
"src/data/mirrorMask.js":function(require){
/* 由 tools/sync-assets.mjs 自动生成，请勿手改。
 * 铜镜内缘遮罩：从正式背景图中检测得到，避免人物覆盖外部金色镜框。
 * box 为遮罩在 1672×941 场景坐标系中的外接矩形；
 * polygon 为百分比坐标（相对 box），可直接用于 CSS clip-path。
 */
const mirrorMask = {
  "box": {
    "x": 614,
    "y": 87.79,
    "width": 537,
    "height": 523.21
  },
  "polygon": [
    [
      100,
      50.116
    ],
    [
      99.916,
      53.094
    ],
    [
      99.663,
      56.062
    ],
    [
      99.242,
      59.01
    ],
    [
      98.655,
      61.928
    ],
    [
      97.903,
      64.806
    ],
    [
      96.99,
      67.635
    ],
    [
      95.918,
      70.404
    ],
    [
      94.525,
      73.018
    ],
    [
      93.314,
      75.727
    ],
    [
      91.79,
      78.263
    ],
    [
      90.125,
      80.703
    ],
    [
      88.324,
      83.041
    ],
    [
      86.259,
      85.135
    ],
    [
      84.214,
      87.234
    ],
    [
      82.173,
      89.354
    ],
    [
      79.784,
      91.049
    ],
    [
      77.415,
      92.752
    ],
    [
      74.953,
      94.31
    ],
    [
      72.408,
      95.719
    ],
    [
      69.713,
      96.798
    ],
    [
      67.035,
      97.89
    ],
    [
      64.3,
      98.82
    ],
    [
      61.474,
      99.399
    ],
    [
      58.565,
      99.43
    ],
    [
      55.714,
      99.473
    ],
    [
      52.887,
      99.343
    ],
    [
      50.093,
      100
    ],
    [
      47.278,
      99.725
    ],
    [
      44.494,
      99.283
    ],
    [
      41.75,
      98.677
    ],
    [
      39.056,
      97.911
    ],
    [
      36.367,
      97.172
    ],
    [
      33.788,
      96.094
    ],
    [
      31.211,
      95.043
    ],
    [
      28.698,
      93.84
    ],
    [
      26.257,
      92.489
    ],
    [
      23.897,
      90.995
    ],
    [
      21.625,
      89.363
    ],
    [
      19.57,
      87.451
    ],
    [
      17.378,
      85.705
    ],
    [
      15.553,
      83.561
    ],
    [
      13.574,
      81.566
    ],
    [
      11.705,
      79.448
    ],
    [
      10.108,
      77.107
    ],
    [
      8.485,
      74.771
    ],
    [
      6.992,
      72.332
    ],
    [
      5.636,
      69.798
    ],
    [
      4.421,
      67.177
    ],
    [
      3.353,
      64.477
    ],
    [
      2.256,
      61.752
    ],
    [
      1.495,
      58.911
    ],
    [
      0.894,
      56.018
    ],
    [
      0.457,
      53.083
    ],
    [
      0,
      50.116
    ],
    [
      0.085,
      47.126
    ],
    [
      0.154,
      44.125
    ],
    [
      0.578,
      41.155
    ],
    [
      0.988,
      38.171
    ],
    [
      1.569,
      35.206
    ],
    [
      2.496,
      32.335
    ],
    [
      3.584,
      29.525
    ],
    [
      4.829,
      26.784
    ],
    [
      6.389,
      24.218
    ],
    [
      7.774,
      21.548
    ],
    [
      9.464,
      19.071
    ],
    [
      11.292,
      16.699
    ],
    [
      13.25,
      14.44
    ],
    [
      15.589,
      12.58
    ],
    [
      17.894,
      10.731
    ],
    [
      20.291,
      9.029
    ],
    [
      22.669,
      7.32
    ],
    [
      25.14,
      5.756
    ],
    [
      27.779,
      4.513
    ],
    [
      30.474,
      3.434
    ],
    [
      33.215,
      2.521
    ],
    [
      35.94,
      1.595
    ],
    [
      38.756,
      1.018
    ],
    [
      41.556,
      0.424
    ],
    [
      44.386,
      -0.001
    ],
    [
      47.256,
      0.125
    ],
    [
      50.093,
      0.04
    ],
    [
      52.919,
      0.316
    ],
    [
      55.736,
      0.569
    ],
    [
      58.501,
      1.177
    ],
    [
      61.216,
      1.948
    ],
    [
      63.872,
      2.876
    ],
    [
      66.525,
      3.778
    ],
    [
      69.123,
      4.837
    ],
    [
      71.572,
      6.221
    ],
    [
      74.022,
      7.577
    ],
    [
      76.392,
      9.077
    ],
    [
      78.672,
      10.715
    ],
    [
      80.976,
      12.341
    ],
    [
      83.063,
      14.248
    ],
    [
      85.175,
      16.145
    ],
    [
      87.04,
      18.296
    ],
    [
      88.78,
      20.555
    ],
    [
      90.545,
      22.809
    ],
    [
      92.185,
      25.173
    ],
    [
      93.527,
      27.728
    ],
    [
      94.721,
      30.357
    ],
    [
      95.94,
      32.989
    ],
    [
      97.011,
      35.699
    ],
    [
      97.749,
      38.523
    ],
    [
      98.508,
      41.354
    ],
    [
      99.293,
      44.213
    ],
    [
      99.544,
      47.16
    ]
  ]
};

const mirrorMaskPolygonCss = mirrorMask.polygon
  .map(([x, y]) => `${x}% ${y}%`)
  .join(', ');

return {mirrorMask,mirrorMaskPolygonCss};
},
"src/data/tangMakeups.js":function(require){
const { tangAssetMeta } = require("src/data/tangAssetMeta.js");
const { hairPlacement, accessoryPlacement, accessoryMeta } = require("src/data/tangPlacement.js");

const makeupGroups = {
  base: {
    key: 'base',
    stateKey: 'base',
    mode: 'exclusive',
    archiveLabel: '唐 · 底妆',
    tab: '底妆',
    heading: '敷粉',
    lead: '素颜与白粉，二者择一，其余妆容皆不动。',
    thumb: { w: 46, h: 46 },
    layout: 'list',
  },
  eyebrow: {
    key: 'eyebrow',
    stateKey: 'eyebrow',
    mode: 'exclusive',
    archiveLabel: '唐 · 眉式',
    tab: '眉妆',
    heading: '择眉',
    lead: '择一眉式，为镜中人妆点。',
    thumb: { w: 78, h: 34 },
    layout: 'list',
  },
  blush: {
    key: 'blush',
    stateKey: 'blush',
    mode: 'exclusive',
    archiveLabel: '唐 · 颊妆',
    tab: '胭脂',
    heading: '匀面',
    lead: '八种胭脂，浓淡各别，一次只施一种。',
    thumb: { w: 62, h: 46 },
    layout: 'list',
  },
  eye: {
    key: 'eye', stateKey: 'eye', mode: 'exclusive', archiveLabel: '唐 · 眼妆',
    tab: '眼妆', heading: '绘眼', lead: '择一眼妆，可与眉妆同时施用。',
    thumb: { w: 78, h: 40 }, layout: 'list',
  },
  lip: {
    key: 'lip',
    stateKey: 'lip',
    mode: 'exclusive',
    archiveLabel: '唐 · 唇式',
    tab: '唇妆',
    heading: '点唇',
    lead: '择一唇色，朱唇之上只留一种。',
    thumb: { w: 50, h: 36 },
    layout: 'list',
  },
  foreheadYellow: {
    key: 'foreheadYellow',
    stateKey: 'foreheadYellow',
    mode: 'toggle',
    archiveLabel: '唐 · 额妆',
    tab: '额黄',
    heading: '涂黄',
    lead: '额黄可与花钿同时施用，可开可关。',
    thumb: { w: 70, h: 40 },
    layout: 'list',
  },
  huadian: {
    key: 'huadian',
    stateKey: 'huadian',
    mode: 'exclusive',
    archiveLabel: '唐 · 花钿',
    tab: '花钿',
    heading: '花钿',
    lead: '十一种额间纹样，一次择一。',
    thumb: { w: 36, h: 36 },
    layout: 'grid',
  },
  mianye: {
    key: 'mianye',
    stateKey: 'mianye',
    mode: 'toggle',
    archiveLabel: '唐 · 面靥',
    tab: '面靥',
    heading: '点靥',
    lead: '两颊点饰，可独立开关。',
    thumb: { w: 58, h: 30 },
    layout: 'list',
  },
  xiehong: {
    key: 'xiehong',
    stateKey: 'xiehong',
    mode: 'exclusive',
    archiveLabel: '唐 · 斜红',
    tab: '斜红',
    heading: '斜红',
    lead: '面侧红饰，可与花钿、面靥并用。',
    thumb: { w: 58, h: 30 },
    layout: 'list',
  },
  hair: {
    key: 'hair',
    stateKey: 'hair',
    mode: 'exclusive',
    archiveLabel: '唐 · 发髻',
    tab: '发髻',
    heading: '绾髻',
    lead: '七款完整髻式，一次只挽一种。',
    thumb: { w: 54, h: 58 },
    layout: 'list',
  },
  flower: {
    key: 'flower',
    stateKey: 'flower',
    mode: 'exclusive',
    archiveLabel: '唐 · 簪花',
    tab: '簪花',
    heading: '簪花',
    lead: '花饰簪于髻上，一次择一，可与簪钗同用。',
    thumb: { w: 44, h: 34 },
    layout: 'grid',
  },
  comb: {
    key: 'comb',
    stateKey: 'comb',
    mode: 'exclusive',
    archiveLabel: '唐 · 梳背',
    tab: '梳背',
    heading: '插梳',
    lead: '梳背插于髻前，一次择一。',
    thumb: { w: 56, h: 36 },
    layout: 'list',
  },
  buyao: {
    key: 'buyao',
    stateKey: 'buyao',
    mode: 'exclusive',
    archiveLabel: '唐 · 步摇',
    tab: '步摇',
    heading: '步摇',
    lead: '步摇垂珠随步而动，一次择一。',
    thumb: { w: 56, h: 44 },
    layout: 'list',
  },
  hairpin: {
    key: 'hairpin',
    stateKey: 'hairpin',
    mode: 'exclusive',
    archiveLabel: '唐 · 簪钗',
    tab: '簪钗',
    heading: '簪钗',
    lead: '七款簪钗，一次择一，佩戴于髻上。',
    thumb: { w: 44, h: 32 },
    layout: 'grid',
  },
};

const tangMakeups = [
  {
    "id": "TANG_M007",
    "name": "素颜",
    "category": "base",
    "assetPath": "assets/tang/portrait/bare.png",
    "archiveId": "A_TANG_M007",
    "layerOrder": 10,
    "exclusiveGroup": "base",
    "value": "bare",
    "intro": "未叠加粉妆的初始人物底图。"
  },
  {
    "id": "TANG_M006",
    "databaseId": "TANG_V2_M001",
    "name": "白妆",
    "category": "base",
    "assetPath": "assets/tang/portrait/powder.png",
    "archiveId": "A_TANG_V2_M001",
    "layerOrder": 10,
    "exclusiveGroup": "base",
    "value": "powder",
    "intro": "薄施白粉，保留自然面部轮廓"
  },
  {
    "id": "TANG_V2_M002",
    "databaseId": "TANG_V2_M002",
    "name": "桃花妆",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_桃花妆.png",
    "archiveId": "A_TANG_V2_M002",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "两颊浅红，柔和晕染"
  },
  {
    "id": "TANG_V2_M003",
    "databaseId": "TANG_V2_M003",
    "name": "飞霞妆",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_飞霞妆.png",
    "archiveId": "A_TANG_V2_M003",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "薄施朱色后覆粉，白里透红"
  },
  {
    "id": "TANG_V2_M004",
    "databaseId": "TANG_V2_M004",
    "name": "圆形红晕妆",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_圆形红晕妆.png",
    "archiveId": "A_TANG_V2_M004",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "双颊圆形红晕，边缘较明确"
  },
  {
    "id": "TANG_V2_M005",
    "databaseId": "TANG_V2_M005",
    "name": "红妆1",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_红妆1.png",
    "archiveId": "A_TANG_V2_M005",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "额际、眼睑、双颊、下颌施红"
  },
  {
    "id": "TANG_V2_M006",
    "databaseId": "TANG_V2_M006",
    "name": "红妆2",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_红妆2.png",
    "archiveId": "A_TANG_V2_M005",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "眼睑、脸颊与下颌局部点染"
  },
  {
    "id": "TANG_V2_M007",
    "databaseId": "TANG_V2_M007",
    "name": "红妆3",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_红妆3.png",
    "archiveId": "A_TANG_V2_M005",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "脸颊与眼睑浅施红色"
  },
  {
    "id": "TANG_V2_M025",
    "databaseId": "TANG_V2_M025",
    "name": "红妆4",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_红妆4.png",
    "archiveId": "A_TANG_V2_M005",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "红晕扩展至鼻翼与眼眶"
  },
  {
    "id": "TANG_V2_M027",
    "databaseId": "TANG_V2_M027",
    "name": "酒晕妆",
    "category": "blush",
    "assetPath": "assets/tang/makeup/胭脂/唐代_酒晕妆.png",
    "archiveId": "A_TANG_V2_M027",
    "layerOrder": 20,
    "exclusiveGroup": "blush",
    "intro": "大片浓红晕染，似酒后泛红"
  },
  {
    "id": "TANG_V2_M062",
    "databaseId": "TANG_V2_M062",
    "name": "额黄1",
    "category": "foreheadYellow",
    "assetPath": "assets/tang/makeup/额黄/额黄1.png",
    "archiveId": "A_TANG_V2_M062",
    "layerOrder": 30,
    "exclusiveGroup": "foreheadYellow",
    "intro": "额部涂黄的数字示意，沿用已确认的额黄造型。论文第67页还讨论额部与两颊施黄粉；此互动只表示额部涂黄，非两颊黄妆的复原。"
  },
  {
    "id": "TANG_V2_M008",
    "databaseId": "TANG_V2_M008",
    "name": "初唐 · 柳叶眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/初唐_柳叶眉.png",
    "archiveId": "A_TANG_V2_M008",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "细长、两端渐尖",
    "period": "初唐"
  },
  {
    "id": "TANG_V2_M009",
    "databaseId": "TANG_V2_M009",
    "name": "初唐 · 月眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/初唐_月眉.png",
    "archiveId": "A_TANG_V2_M009",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "弯如月形，较柳叶眉宽",
    "period": "初唐"
  },
  {
    "id": "TANG_V2_M010",
    "databaseId": "TANG_V2_M010",
    "name": "短细平眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/初唐_短细平眉.png",
    "archiveId": "A_TANG_V2_M010",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "短细且平直",
    "period": "初唐"
  },
  {
    "id": "TANG_V2_M011",
    "databaseId": "TANG_V2_M011",
    "name": "倒八字眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/初唐_倒八字眉.png",
    "archiveId": "A_TANG_V2_M011",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "眉尾上斜，区别于低颦八字眉",
    "period": "初唐"
  },
  {
    "id": "TANG_V2_M012",
    "databaseId": "TANG_V2_M012",
    "name": "粗弯眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/初唐_粗弯眉.png",
    "archiveId": "A_TANG_V2_M012",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "宽而弯曲",
    "period": "初唐"
  },
  {
    "id": "TANG_V2_M013",
    "databaseId": "TANG_V2_M013",
    "name": "翘尾细眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/初唐_翘尾细眉.png",
    "archiveId": "A_TANG_V2_M013",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "细眉尾端上翘",
    "period": "初唐"
  },
  {
    "id": "TANG_V2_M028",
    "databaseId": "TANG_V2_M028",
    "name": "近心眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_近心眉.png",
    "archiveId": "A_TANG_V2_M028",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "浓密粗阔、眉头靠近",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M029",
    "databaseId": "TANG_V2_M029",
    "name": "远心眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_远心眉.png",
    "archiveId": "A_TANG_V2_M029",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "中段宽厚、眉梢渐尖",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M030",
    "databaseId": "TANG_V2_M030",
    "name": "上挑阔眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_上挑阔眉.png",
    "archiveId": "A_TANG_V2_M030",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "眉头尖、眉梢宽而上挑",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M031",
    "databaseId": "TANG_V2_M031",
    "name": "分梢上翘眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_分梢上翘眉.png",
    "archiveId": "A_TANG_V2_M031",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "眉梢上挑且分梢",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M032",
    "databaseId": "TANG_V2_M032",
    "name": "勾头翘尾眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_勾头翘尾眉.png",
    "archiveId": "A_TANG_V2_M032",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "眉头圆而下勾，眉尾向上",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M033",
    "databaseId": "TANG_V2_M033",
    "name": "双尖阔眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_双尖阔眉.png",
    "archiveId": "A_TANG_V2_M033",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "两端尖、中段浓阔",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M034",
    "databaseId": "TANG_V2_M034",
    "name": "头尾分梢眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/武周前后_头尾分梢眉.png",
    "archiveId": "A_TANG_V2_M034",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "两端较宽并分梢",
    "period": "武周前后"
  },
  {
    "id": "TANG_V2_M008__2",
    "databaseId": "TANG_V2_M008",
    "name": "盛唐 · 柳叶眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/盛唐_柳叶眉.png",
    "archiveId": "A_TANG_V2_M008",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "细长、两端渐尖",
    "period": "盛唐"
  },
  {
    "id": "TANG_V2_M009__2",
    "databaseId": "TANG_V2_M009",
    "name": "盛唐 · 月眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/盛唐_月眉.png",
    "archiveId": "A_TANG_V2_M009",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "弯如月形，较柳叶眉宽",
    "period": "盛唐"
  },
  {
    "id": "TANG_V2_M046",
    "databaseId": "TANG_V2_M046",
    "name": "桂叶眉1",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/盛唐_桂叶眉1.png",
    "archiveId": "A_TANG_V2_M046",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "短阔浓厚，近叶形，中唐可作圆厚变体",
    "period": "盛唐"
  },
  {
    "id": "TANG_V2_M047",
    "databaseId": "TANG_V2_M047",
    "name": "细长蛾眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/盛唐_细长蛾眉.png",
    "archiveId": "A_TANG_V2_M047",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "细长弯曲，形似蛾须",
    "period": "盛唐"
  },
  {
    "id": "TANG_V2_M048",
    "databaseId": "TANG_V2_M048",
    "name": "远山眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/盛唐_远山眉.png",
    "archiveId": "A_TANG_V2_M048",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "淡色平缓、如远山横卧",
    "period": "盛唐"
  },
  {
    "id": "TANG_V2_M008__3",
    "databaseId": "TANG_V2_M008",
    "name": "中唐 · 柳叶眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/中唐_柳叶眉.png",
    "archiveId": "A_TANG_V2_M008",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "细长、两端渐尖",
    "period": "中唐"
  },
  {
    "id": "TANG_V2_M058",
    "databaseId": "TANG_V2_M058",
    "name": "桂叶眉2",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/中唐_桂叶眉2.png",
    "archiveId": "A_TANG_V2_M046",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "短阔圆润，有浓淡层次",
    "period": "中唐"
  },
  {
    "id": "TANG_V2_M059",
    "databaseId": "TANG_V2_M059",
    "name": "中唐 · 八字低眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/中唐_八字低眉.png",
    "archiveId": "A_TANG_V2_M059",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "眉头高、眉尾下倾，晚唐更近八字",
    "period": "中唐"
  },
  {
    "id": "TANG_V2_M008__4",
    "databaseId": "TANG_V2_M008",
    "name": "晚唐 · 柳叶眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/晚唐_柳叶眉.png",
    "archiveId": "A_TANG_V2_M008",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "细长、两端渐尖",
    "period": "晚唐"
  },
  {
    "id": "TANG_V2_M059__2",
    "databaseId": "TANG_V2_M059",
    "name": "晚唐 · 八字低眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/晚唐_八字低眉.png",
    "archiveId": "A_TANG_V2_M059",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "眉头高、眉尾下倾，晚唐更近八字",
    "period": "晚唐"
  },
  {
    "id": "TANG_V2_M067",
    "databaseId": "TANG_V2_M067",
    "name": "粗阔长眉",
    "category": "eyebrow",
    "assetPath": "assets/tang/makeup/眉妆/晚唐_粗阔长眉.png",
    "archiveId": "A_TANG_V2_M067",
    "layerOrder": 40,
    "exclusiveGroup": "eyebrow",
    "intro": "宽且长的眉形",
    "period": "晚唐"
  },
  {
    "id": "TANG_V2_M014",
    "databaseId": "TANG_V2_M014",
    "name": "凤梢1",
    "category": "eye",
    "assetPath": "assets/tang/makeup/眼妆/凤梢1.png",
    "archiveId": "A_TANG_V2_M014",
    "layerOrder": 45,
    "exclusiveGroup": "eye",
    "intro": "黑色上眼线向外上方延长"
  },
  {
    "id": "TANG_V2_M015",
    "databaseId": "TANG_V2_M015",
    "name": "凤梢2",
    "category": "eye",
    "assetPath": "assets/tang/makeup/眼妆/凤梢2.png",
    "archiveId": "A_TANG_V2_M014",
    "layerOrder": 45,
    "exclusiveGroup": "eye",
    "intro": "眼尾弯曲微翘"
  },
  {
    "id": "TANG_V2_M016",
    "databaseId": "TANG_V2_M016",
    "name": "眼妆1",
    "category": "eye",
    "assetPath": "assets/tang/makeup/眼妆/眼妆1.png",
    "archiveId": "A_TANG_V2_M016",
    "layerOrder": 45,
    "exclusiveGroup": "eye",
    "intro": "眼睛上下染绯红"
  },
  {
    "id": "TANG_V2_M035",
    "databaseId": "TANG_V2_M035",
    "name": "凤梢3",
    "category": "eye",
    "assetPath": "assets/tang/makeup/眼妆/凤梢3.png",
    "archiveId": "A_TANG_V2_M014",
    "layerOrder": 45,
    "exclusiveGroup": "eye",
    "intro": "眉下白线与深色眼线对比，眼皮淡红渐白"
  },
  {
    "id": "TANG_V2_M050",
    "databaseId": "TANG_V2_M050",
    "name": "眼妆2",
    "category": "eye",
    "assetPath": "assets/tang/makeup/眼妆/眼妆2.png",
    "archiveId": "A_TANG_V2_M016",
    "layerOrder": 45,
    "exclusiveGroup": "eye",
    "intro": "眼周大面积淡紫或红色"
  },
  {
    "id": "TANG_V2_M018",
    "databaseId": "TANG_V2_M018",
    "name": "初唐 · 唇妆1",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/初唐_唇妆1.png",
    "archiveId": "A_TANG_V2_M017",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "执失奉节墓（658年）壁画女子在唇部只点一个红色圆点，不画满原唇。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/初唐_唇妆1.png",
      "powder": "assets/tang/makeup/唇妆/白粉/初唐_唇妆1.png"
    }
  },
  {
    "id": "TANG_V2_M036",
    "databaseId": "TANG_V2_M036",
    "name": "武周 · 唇妆1",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/武周_唇妆1.png",
    "archiveId": "A_TANG_V2_M017",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "图3-38《舞乐屏风图》：上唇两个小峰，下唇为圆弧，两侧略描红角，整体如花朵。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/武周_唇妆1.png",
      "powder": "assets/tang/makeup/唇妆/白粉/武周_唇妆1.png"
    }
  },
  {
    "id": "TANG_V2_M037",
    "databaseId": "TANG_V2_M037",
    "name": "武周 · 唇妆2",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/武周_唇妆2.png",
    "archiveId": "A_TANG_V2_M017",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "图3-39《弈棋仕女图》：上下两唇呈娇小花瓣形；孟可第14页亦称类似造型为蝴蝶唇。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/武周_唇妆2.png",
      "powder": "assets/tang/makeup/唇妆/白粉/武周_唇妆2.png"
    }
  },
  {
    "id": "TANG_V2_M051",
    "databaseId": "TANG_V2_M051",
    "name": "盛唐 · 唇妆1",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆1.png",
    "archiveId": "A_TANG_V2_M051",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "朱圆圆论文第60页图3-61从左至右第1个手绘典型唇形。按图形重新绘制；编号仅用于互动识别，原论文未逐个命名。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆1.png",
      "powder": "assets/tang/makeup/唇妆/白粉/盛唐_唇妆1.png"
    }
  },
  {
    "id": "TANG_V2_M052",
    "databaseId": "TANG_V2_M052",
    "name": "盛唐 · 唇妆2",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆2.png",
    "archiveId": "A_TANG_V2_M051",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "朱圆圆论文第60页图3-61从左至右第2个手绘典型唇形。按图形重新绘制；编号仅用于互动识别，原论文未逐个命名。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆2.png",
      "powder": "assets/tang/makeup/唇妆/白粉/盛唐_唇妆2.png"
    }
  },
  {
    "id": "TANG_V2_M053",
    "databaseId": "TANG_V2_M053",
    "name": "盛唐 · 唇妆3",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆3.png",
    "archiveId": "A_TANG_V2_M051",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "朱圆圆论文第60页图3-61从左至右第3个手绘典型唇形。按图形重新绘制；编号仅用于互动识别，原论文未逐个命名。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆3.png",
      "powder": "assets/tang/makeup/唇妆/白粉/盛唐_唇妆3.png"
    }
  },
  {
    "id": "TANG_V2_M054",
    "databaseId": "TANG_V2_M054",
    "name": "盛唐 · 唇妆4",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆4.png",
    "archiveId": "A_TANG_V2_M051",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "朱圆圆论文第60页图3-61从左至右第4个手绘典型唇形。按图形重新绘制；编号仅用于互动识别，原论文未逐个命名。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/盛唐_唇妆4.png",
      "powder": "assets/tang/makeup/唇妆/白粉/盛唐_唇妆4.png"
    }
  },
  {
    "id": "TANG_V2_M060",
    "databaseId": "TANG_V2_M060",
    "name": "乌膏唇",
    "category": "lip",
    "assetPath": "assets/tang/makeup/唇妆/素颜/中晚唐_乌膏唇.png",
    "archiveId": "A_TANG_V2_M060",
    "layerOrder": 50,
    "exclusiveGroup": "lip",
    "intro": "白居易《时世妆》记乌膏注唇唇似泥。乌膏唇为深暗近黑的唇色，非固定唇形；互动仅复用已验收唇形作色彩示意，不能声称为某件史料的准确色相或轮廓。",
    "variants": {
      "bare": "assets/tang/makeup/唇妆/素颜/中晚唐_乌膏唇.png",
      "powder": "assets/tang/makeup/唇妆/白粉/中晚唐_乌膏唇.png"
    }
  },
  {
    "id": "TANG_V2_M019",
    "databaseId": "TANG_V2_M019",
    "name": "花钿1",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿1.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "眉间单一小圆点"
  },
  {
    "id": "TANG_V2_M020",
    "databaseId": "TANG_V2_M020",
    "name": "花钿2",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿2.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "额间水滴状图案"
  },
  {
    "id": "TANG_V2_M021",
    "databaseId": "TANG_V2_M021",
    "name": "花钿3",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿3.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "扇面形纹样"
  },
  {
    "id": "TANG_V2_M022",
    "databaseId": "TANG_V2_M022",
    "name": "花钿4",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿4.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "盛开花朵状纹样"
  },
  {
    "id": "TANG_V2_M038",
    "databaseId": "TANG_V2_M038",
    "name": "花钿5",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿5.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "蓝色桃形内饰黄心红瓣小花"
  },
  {
    "id": "TANG_V2_M039",
    "databaseId": "TANG_V2_M039",
    "name": "花钿6",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿6.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "三瓣式黄红渐染花钿，中央与两侧花瓣相连；为定稿数字设计，不是原史料同心圆的精确复原。"
  },
  {
    "id": "TANG_V2_M040",
    "databaseId": "TANG_V2_M040",
    "name": "花钿7",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿7.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "褐红双凤相对的简化形"
  },
  {
    "id": "TANG_V2_M041",
    "databaseId": "TANG_V2_M041",
    "name": "花钿8",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿8.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "类似羽毛的细长纹样"
  },
  {
    "id": "TANG_V2_M056",
    "databaseId": "TANG_V2_M056",
    "name": "花钿9",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿9.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "花瓣形小额饰"
  },
  {
    "id": "TANG_V2_M064",
    "databaseId": "TANG_V2_M064",
    "name": "花钿10",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿10.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "金黄色额间花饰"
  },
  {
    "id": "TANG_V2_M073",
    "databaseId": "TANG_V2_M073",
    "name": "花钿11",
    "category": "huadian",
    "assetPath": "assets/tang/makeup/花钿/花钿11.png",
    "archiveId": "A_TANG_V2_M019",
    "layerOrder": 60,
    "exclusiveGroup": "huadian",
    "intro": "四瓣花形"
  },
  {
    "id": "TANG_V2_M023",
    "databaseId": "TANG_V2_M023",
    "name": "面靥1",
    "category": "mianye",
    "assetPath": "assets/tang/makeup/面靥/面靥1.png",
    "archiveId": "A_TANG_V2_M023",
    "layerOrder": 62,
    "exclusiveGroup": "mianye",
    "intro": "两颊各点小圆"
  },
  {
    "id": "TANG_V2_M024",
    "databaseId": "TANG_V2_M024",
    "name": "斜红1",
    "category": "xiehong",
    "assetPath": "assets/tang/makeup/斜红/斜红1.png",
    "archiveId": "A_TANG_V2_M024",
    "layerOrder": 64,
    "exclusiveGroup": "xiehong",
    "intro": "眼角外侧各绘月牙形红纹"
  },
  {
    "id": "TANG_V2_M043",
    "databaseId": "TANG_V2_M043",
    "name": "斜红2",
    "category": "xiehong",
    "assetPath": "assets/tang/makeup/斜红/斜红2.png",
    "archiveId": "A_TANG_V2_M024",
    "layerOrder": 64,
    "exclusiveGroup": "xiehong",
    "intro": "眼角外侧竖直胭脂红卷云纹。《伏羲女娲图》为神话图像；论文正文称卷云状斜红，图注称花钿。现有竖直双侧卷云纹为参考性数字设计，不等同原图精确复原，世俗应用未证实。"
  },
  {
    "id": "TANG_V2_M088",
    "databaseId": "TANG_V2_M088",
    "name": "步摇01",
    "category": "buyao",
    "assetPath": "assets/tang/makeup/发饰/步摇01.png",
    "archiveId": "A_TANG_V2_M088",
    "layerOrder": 70,
    "exclusiveGroup": "buyao",
    "intro": "参考唐代同类器物形制的数字设计；具体实物对应待核。",
    "positionKey": "步摇01"
  },
  {
    "id": "TANG_V2_M103",
    "databaseId": "TANG_V2_M103",
    "name": "步摇02",
    "category": "buyao",
    "assetPath": "assets/tang/makeup/发饰/步摇02.png",
    "archiveId": "A_TANG_V2_M088",
    "layerOrder": 70,
    "exclusiveGroup": "buyao",
    "intro": "参考唐代同类器物形制的数字设计；具体实物对应待核。",
    "positionKey": "步摇02"
  },
  {
    "id": "TANG_V2_M095",
    "databaseId": "TANG_V2_M095",
    "name": "玉簪",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/玉簪.png",
    "archiveId": "A_TANG_V2_M087",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考玉镂雕丹凤纹簪等资料的数字设计；簪身为解释性复原。",
    "positionKey": "玉簪"
  },
  {
    "id": "TANG_V2_M106",
    "databaseId": "TANG_V2_M106",
    "name": "簪钗01",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/簪钗01.png",
    "archiveId": "A_TANG_V2_M087",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考同类唐代簪钗形制的数字设计；非特定器物复制。",
    "positionKey": "簪钗01"
  },
  {
    "id": "TANG_V2_M093",
    "databaseId": "TANG_V2_M093",
    "name": "簪钗02",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/簪钗02.png",
    "archiveId": "A_TANG_V2_M093",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考同类唐代簪钗形制的数字设计；非特定器物复制。",
    "positionKey": "簪钗02"
  },
  {
    "id": "TANG_V2_M107",
    "databaseId": "TANG_V2_M107",
    "name": "簪钗03",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/簪钗03.png",
    "archiveId": "A_TANG_V2_M093",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考同类唐代簪钗形制的数字设计；非特定器物复制。",
    "positionKey": "簪钗03"
  },
  {
    "id": "TANG_V2_M108",
    "databaseId": "TANG_V2_M108",
    "name": "簪钗04",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/簪钗04.png",
    "archiveId": "A_TANG_V2_M087",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考同类唐代簪钗形制的数字设计；非特定器物复制。",
    "positionKey": "簪钗04"
  },
  {
    "id": "TANG_V2_M109",
    "databaseId": "TANG_V2_M109",
    "name": "簪钗05",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/簪钗05.png",
    "archiveId": "A_TANG_V2_M087",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考同类唐代簪钗形制的数字设计；非特定器物复制。",
    "positionKey": "簪钗05"
  },
  {
    "id": "TANG_V2_M110",
    "databaseId": "TANG_V2_M110",
    "name": "簪钗06",
    "category": "hairpin",
    "assetPath": "assets/tang/makeup/发饰/簪钗06.png",
    "archiveId": "A_TANG_V2_M093",
    "layerOrder": 72,
    "exclusiveGroup": "hairpin",
    "intro": "参考同类唐代簪钗形制的数字设计；非特定器物复制。",
    "positionKey": "簪钗06"
  },
  {
    "id": "TANG_V2_M077",
    "databaseId": "TANG_V2_M077",
    "name": "半翻髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/半翻髻.png",
    "archiveId": "A_TANG_V2_M077",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "发束顶部向下半翻",
    "positionKey": "半翻髻"
  },
  {
    "id": "TANG_V2_M080",
    "databaseId": "TANG_V2_M080",
    "name": "惊鸿髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/惊鸿髻.png",
    "archiveId": "A_TANG_V2_M080",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "两股发绾如飞鸟展翅",
    "positionKey": "惊鸿髻"
  },
  {
    "id": "TANG_V2_M083",
    "databaseId": "TANG_V2_M083",
    "name": "双鬟望仙髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/双鬟望仙髻.png",
    "archiveId": "A_TANG_V2_M083",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "左右分股，系于头顶后分别结鬟",
    "positionKey": "双鬟望仙髻"
  },
  {
    "id": "TANG_V2_M084",
    "databaseId": "TANG_V2_M084",
    "name": "堕马髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/堕马髻.png",
    "archiveId": "A_TANG_V2_M084",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "髻向一侧倾斜",
    "positionKey": "堕马髻"
  },
  {
    "id": "TANG_V2_M097",
    "databaseId": "TANG_V2_M097",
    "name": "宝髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/宝髻.png",
    "archiveId": "A_TANG_V2_M097",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "发盘成元宝形，常配饰物",
    "positionKey": "宝髻"
  },
  {
    "id": "TANG_V2_M096",
    "databaseId": "TANG_V2_M096",
    "name": "峨髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/峨髻.png",
    "archiveId": "A_TANG_V2_M096",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "发髻高耸，参考画中高髻轮廓",
    "positionKey": "峨髻"
  },
  {
    "id": "TANG_V2_M085",
    "databaseId": "TANG_V2_M085",
    "name": "抛家髻",
    "category": "hair",
    "assetPath": "assets/tang/makeup/发髻/抛家髻.png",
    "archiveId": "A_TANG_V2_M085",
    "layerOrder": 80,
    "exclusiveGroup": "hair",
    "intro": "《新唐书·五行志》记唐末妇人梳发两鬓抱面，状如椎髻，谓抛家髻；《宫乐图》为孟可图像参考。中唐椎髻不直接等同抛家髻。",
    "positionKey": "抛家髻"
  },
  {
    "id": "TANG_V2_M092",
    "databaseId": "TANG_V2_M092",
    "name": "簪花01",
    "category": "flower",
    "assetPath": "assets/tang/makeup/发饰/簪花01.png",
    "archiveId": "A_TANG_V2_M092",
    "layerOrder": 90,
    "exclusiveGroup": "flower",
    "intro": "造型取自《簪花仕女图》全卷从左至右第1位较大仕女的头顶花饰。以图像形态为参考进行数字复原；花种及画作断代不作定论。",
    "positionKey": "簪花01"
  },
  {
    "id": "TANG_V2_M100",
    "databaseId": "TANG_V2_M100",
    "name": "簪花02",
    "category": "flower",
    "assetPath": "assets/tang/makeup/发饰/簪花02.png",
    "archiveId": "A_TANG_V2_M092",
    "layerOrder": 90,
    "exclusiveGroup": "flower",
    "intro": "造型取自《簪花仕女图》全卷从左至右第3位较大仕女的头顶花饰。以图像形态为参考进行数字复原；花种及画作断代不作定论。",
    "positionKey": "簪花02"
  },
  {
    "id": "TANG_V2_M101",
    "databaseId": "TANG_V2_M101",
    "name": "簪花03",
    "category": "flower",
    "assetPath": "assets/tang/makeup/发饰/簪花03.png",
    "archiveId": "A_TANG_V2_M092",
    "layerOrder": 90,
    "exclusiveGroup": "flower",
    "intro": "造型取自《簪花仕女图》全卷从左至右第5位较大仕女的头顶花饰。以图像形态为参考进行数字复原；花种及画作断代不作定论。",
    "positionKey": "簪花03"
  },
  {
    "id": "TANG_V2_M102",
    "databaseId": "TANG_V2_M102",
    "name": "簪花04",
    "category": "flower",
    "assetPath": "assets/tang/makeup/发饰/簪花04.png",
    "archiveId": "A_TANG_V2_M092",
    "layerOrder": 90,
    "exclusiveGroup": "flower",
    "intro": "造型取自《簪花仕女图》全卷从左至右第6位较大仕女的头顶花饰。以图像形态为参考进行数字复原；花种及画作断代不作定论。",
    "positionKey": "簪花04"
  },
  {
    "id": "TANG_V2_M094",
    "databaseId": "TANG_V2_M094",
    "name": "玉背角篦·正插",
    "category": "comb",
    "assetPath": "assets/tang/makeup/发饰/玉背角篦·正插.png",
    "archiveId": "A_TANG_V2_M089",
    "layerOrder": 92,
    "exclusiveGroup": "comb",
    "intro": "参考水邱氏墓玉背角篦的数字设计；正插佩戴。",
    "positionKey": "玉背角篦·正插"
  },
  {
    "id": "TANG_V2_M105",
    "databaseId": "TANG_V2_M105",
    "name": "玉背角篦·倒插",
    "category": "comb",
    "assetPath": "assets/tang/makeup/发饰/玉背角篦·倒插.png",
    "archiveId": "A_TANG_V2_M089",
    "layerOrder": 92,
    "exclusiveGroup": "comb",
    "intro": "同一玉背角篦素材倒插；佩戴参数独立。",
    "positionKey": "玉背角篦·倒插"
  },
  {
    "id": "TANG_V2_M089",
    "databaseId": "TANG_V2_M089",
    "name": "梳背01",
    "category": "comb",
    "assetPath": "assets/tang/makeup/发饰/梳背01.png",
    "archiveId": "A_TANG_V2_M089",
    "layerOrder": 92,
    "exclusiveGroup": "comb",
    "intro": "参考唐代同类器物形制的数字设计；具体实物对应待核。",
    "positionKey": "梳背01"
  },
  {
    "id": "TANG_V2_M104",
    "databaseId": "TANG_V2_M104",
    "name": "梳背02",
    "category": "comb",
    "assetPath": "assets/tang/makeup/发饰/梳背02.png",
    "archiveId": "A_TANG_V2_M089",
    "layerOrder": 92,
    "exclusiveGroup": "comb",
    "intro": "参考唐代同类器物形制的数字设计；具体实物对应待核。",
    "positionKey": "梳背02"
  }
];

const makeupById = new Map(tangMakeups.map((m) => [m.id, m]));

const makeupByCategory = tangMakeups.reduce((acc, m) => {
  (acc[m.category] ||= []).push(m);
  return acc;
}, {});

/** 某一分组当前选中的妆容对象（含 toggle 型分组） */
function selectedOfCategory(state, category) {
  const group = makeupGroups[category];
  if (!group) return null;
  const v = state[group.stateKey];
  if (!v || v === true || v === 'bare') return null;
  return makeupById.get(v) || null;
}

/** 所有坐标均为原人物像素。发髻尺寸已烘焙；发饰使用用户确认的中心点及遮挡。 */
function resolveLayers(state) {
  const base = makeupById.get(state.base === 'powder' ? 'TANG_M006' : 'TANG_M007');
  const layers = [{key:'base',src:base.assetPath,z:10}];
  const hair = makeupById.get(state.hair);
  for (const key of ['blush','foreheadYellow','eyebrow','eye','lip','huadian','mianye','xiehong','hair','flower','comb','buyao','hairpin']) {
    const option = makeupById.get(state[key]);
    if (!option) continue;
    const layer={key,src:option.variants?.[state.base] || option.assetPath,z:option.layerOrder};
    if (key==='hair') {
      const p=hairPlacement[option.positionKey];
      Object.assign(layer,{x:p.x,y:p.y,w:p.width,h:p.height});
    } else if (['flower','comb','buyao','hairpin'].includes(key)) {
      if (!hair) continue;
      const n=option.positionKey,p=accessoryPlacement[hair.positionKey+' / '+n],m=accessoryMeta[n];
      if (!p || p.hide) continue;
      // CSS clip-path cuts the same original-source side as the adjustment panel, before rotation.
      const right=key==='hairpin'||key==='buyao';
      Object.assign(layer,{x:p.x-m.width/2,y:p.y-m.height/2,w:m.width,h:m.height,
        transform:`rotate(${p.rotation}deg) scale(${p.scale})`,
        clipPath:right?`inset(0 ${p.crop}% 0 0)`:`inset(0 0 ${p.crop}% 0)`,
        opacity:p.opacity/100,z:p.behind?(key==='buyao'?70:key==='hairpin'?72:key==='flower'?74:76):(key==='buyao'?86:key==='hairpin'?88:key==='flower'?90:92)});
    }
    layers.push(layer);
  }
  return layers.sort((a,b)=>a.z-b.z);
}

/** 缩略图裁切参数：把 1199×1312 图层中真正有内容的部分放进小预览框 */
function thumbTransform(assetPath, box) {
  // tangAssetMeta 的键相对 assets/tang/，这里做一次归一化，兼容带前缀的路径
  const key = String(assetPath)
    .replace(/^\.?\//, '')
    .replace(/^assets\/tang\//, '');
  const meta = tangAssetMeta[key];
  if (!meta || !meta.bbox) return null;
  const { bbox } = meta;
  const k = Math.min(box.w / bbox.w, box.h / bbox.h);
  const tx = (box.w - bbox.w * k) / 2 - bbox.x0 * k;
  const ty = (box.h - bbox.h * k) / 2 - bbox.y0 * k;
  return { k, tx, ty, meta };
}

return {makeupGroups,tangMakeups,makeupById,makeupByCategory,selectedOfCategory,resolveLayers,thumbTransform};
},
"src/data/tangAssetMeta.js":function(require){
const tangAssetMeta = {
  "portrait/bare.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 0,
      "y0": 196,
      "x1": 1198,
      "y1": 1311,
      "w": 1199,
      "h": 1116
    }
  },
  "portrait/powder.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 0,
      "y0": 196,
      "x1": 1198,
      "y1": 1311,
      "w": 1199,
      "h": 1116
    }
  },
  "makeup/花钿/花钿4.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 587,
      "y0": 375,
      "x1": 654,
      "y1": 426,
      "w": 68,
      "h": 52
    }
  },
  "makeup/花钿/花钿2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 606,
      "y0": 374,
      "x1": 636,
      "y1": 428,
      "w": 31,
      "h": 55
    }
  },
  "makeup/花钿/花钿11.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 588,
      "y0": 370,
      "x1": 652,
      "y1": 430,
      "w": 65,
      "h": 61
    }
  },
  "makeup/花钿/花钿10.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 585,
      "y0": 368,
      "x1": 655,
      "y1": 432,
      "w": 71,
      "h": 65
    }
  },
  "makeup/花钿/花钿7.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 567,
      "y0": 373,
      "x1": 674,
      "y1": 428,
      "w": 108,
      "h": 56
    }
  },
  "makeup/花钿/花钿3.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 584,
      "y0": 376,
      "x1": 658,
      "y1": 424,
      "w": 75,
      "h": 49
    }
  },
  "makeup/花钿/花钿5.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 578,
      "y0": 375,
      "x1": 663,
      "y1": 427,
      "w": 86,
      "h": 53
    }
  },
  "makeup/花钿/花钿9.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 588,
      "y0": 372,
      "x1": 652,
      "y1": 430,
      "w": 65,
      "h": 59
    }
  },
  "makeup/花钿/花钿6.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 584,
      "y0": 379,
      "x1": 658,
      "y1": 422,
      "w": 75,
      "h": 44
    }
  },
  "makeup/花钿/花钿8.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 585,
      "y0": 376,
      "x1": 656,
      "y1": 425,
      "w": 72,
      "h": 50
    }
  },
  "makeup/花钿/花钿1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 610,
      "y0": 390,
      "x1": 632,
      "y1": 411,
      "w": 23,
      "h": 22
    }
  },
  "makeup/发髻/峨髻.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 365,
      "y0": 29,
      "x1": 861,
      "y1": 509,
      "w": 497,
      "h": 481
    }
  },
  "makeup/发髻/堕马髻.png": {
    "w": 1199,
    "h": 1427,
    "bbox": {
      "x0": 328,
      "y0": 66,
      "x1": 1003,
      "y1": 750,
      "w": 676,
      "h": 685
    }
  },
  "makeup/发髻/抛家髻.png": {
    "w": 1199,
    "h": 1422,
    "bbox": {
      "x0": 329,
      "y0": 91,
      "x1": 972,
      "y1": 788,
      "w": 644,
      "h": 698
    }
  },
  "makeup/发髻/半翻髻.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 363,
      "y0": 25,
      "x1": 865,
      "y1": 513,
      "w": 503,
      "h": 489
    }
  },
  "makeup/发髻/双鬟望仙髻.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 270,
      "y0": 69,
      "x1": 954,
      "y1": 536,
      "w": 685,
      "h": 468
    }
  },
  "makeup/发髻/惊鸿髻.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 385,
      "y0": 53,
      "x1": 828,
      "y1": 643,
      "w": 444,
      "h": 591
    }
  },
  "makeup/发髻/宝髻.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 385,
      "y0": 82,
      "x1": 828,
      "y1": 643,
      "w": 444,
      "h": 562
    }
  },
  "makeup/眉妆/中唐_柳叶眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 491,
      "y0": 446,
      "x1": 751,
      "y1": 473,
      "w": 261,
      "h": 28
    }
  },
  "makeup/眉妆/武周前后_头尾分梢眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 485,
      "y0": 442,
      "x1": 757,
      "y1": 460,
      "w": 273,
      "h": 19
    }
  },
  "makeup/眉妆/武周前后_勾头翘尾眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 491,
      "y0": 434,
      "x1": 751,
      "y1": 468,
      "w": 261,
      "h": 35
    }
  },
  "makeup/眉妆/初唐_翘尾细眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 488,
      "y0": 440,
      "x1": 754,
      "y1": 461,
      "w": 267,
      "h": 22
    }
  },
  "makeup/眉妆/盛唐_月眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 480,
      "y0": 438,
      "x1": 757,
      "y1": 464,
      "w": 278,
      "h": 27
    }
  },
  "makeup/眉妆/初唐_短细平眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 499,
      "y0": 447,
      "x1": 743,
      "y1": 453,
      "w": 245,
      "h": 7
    }
  },
  "makeup/眉妆/初唐_粗弯眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 487,
      "y0": 436,
      "x1": 755,
      "y1": 467,
      "w": 269,
      "h": 32
    }
  },
  "makeup/眉妆/盛唐_远山眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 478,
      "y0": 441,
      "x1": 763,
      "y1": 461,
      "w": 286,
      "h": 21
    }
  },
  "makeup/眉妆/晚唐_柳叶眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 487,
      "y0": 434,
      "x1": 755,
      "y1": 466,
      "w": 269,
      "h": 33
    }
  },
  "makeup/眉妆/武周前后_分梢上翘眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 486,
      "y0": 428,
      "x1": 756,
      "y1": 472,
      "w": 271,
      "h": 45
    }
  },
  "makeup/眉妆/初唐_倒八字眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 486,
      "y0": 430,
      "x1": 756,
      "y1": 472,
      "w": 271,
      "h": 43
    }
  },
  "makeup/眉妆/中唐_八字低眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 486,
      "y0": 418,
      "x1": 756,
      "y1": 472,
      "w": 271,
      "h": 55
    }
  },
  "makeup/眉妆/晚唐_粗阔长眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 487,
      "y0": 438,
      "x1": 755,
      "y1": 468,
      "w": 269,
      "h": 31
    }
  },
  "makeup/眉妆/晚唐_八字低眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 491,
      "y0": 431,
      "x1": 751,
      "y1": 456,
      "w": 261,
      "h": 26
    }
  },
  "makeup/眉妆/盛唐_柳叶眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 483,
      "y0": 441,
      "x1": 758,
      "y1": 460,
      "w": 276,
      "h": 20
    }
  },
  "makeup/眉妆/中唐_桂叶眉2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 541,
      "y0": 426,
      "x1": 701,
      "y1": 467,
      "w": 161,
      "h": 42
    }
  },
  "makeup/眉妆/初唐_柳叶眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 489,
      "y0": 441,
      "x1": 753,
      "y1": 460,
      "w": 265,
      "h": 20
    }
  },
  "makeup/眉妆/盛唐_细长蛾眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 479,
      "y0": 443,
      "x1": 762,
      "y1": 458,
      "w": 284,
      "h": 16
    }
  },
  "makeup/眉妆/盛唐_桂叶眉1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 520,
      "y0": 436,
      "x1": 721,
      "y1": 461,
      "w": 202,
      "h": 26
    }
  },
  "makeup/眉妆/武周前后_远心眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 485,
      "y0": 435,
      "x1": 757,
      "y1": 467,
      "w": 273,
      "h": 33
    }
  },
  "makeup/眉妆/武周前后_双尖阔眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 485,
      "y0": 438,
      "x1": 757,
      "y1": 464,
      "w": 273,
      "h": 27
    }
  },
  "makeup/眉妆/武周前后_上挑阔眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 485,
      "y0": 435,
      "x1": 757,
      "y1": 466,
      "w": 273,
      "h": 32
    }
  },
  "makeup/眉妆/武周前后_近心眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 490,
      "y0": 434,
      "x1": 752,
      "y1": 467,
      "w": 263,
      "h": 34
    }
  },
  "makeup/眉妆/初唐_月眉.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 491,
      "y0": 434,
      "x1": 751,
      "y1": 465,
      "w": 261,
      "h": 32
    }
  },
  "makeup/额黄/额黄1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 455,
      "y0": 335,
      "x1": 766,
      "y1": 445,
      "w": 312,
      "h": 111
    }
  },
  "makeup/眼妆/眼妆2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 460,
      "y0": 459,
      "x1": 767,
      "y1": 539,
      "w": 308,
      "h": 81
    }
  },
  "makeup/眼妆/凤梢1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 483,
      "y0": 488,
      "x1": 753,
      "y1": 512,
      "w": 271,
      "h": 25
    }
  },
  "makeup/眼妆/凤梢2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 489,
      "y0": 488,
      "x1": 747,
      "y1": 512,
      "w": 259,
      "h": 25
    }
  },
  "makeup/眼妆/眼妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 477,
      "y0": 469,
      "x1": 753,
      "y1": 535,
      "w": 277,
      "h": 67
    }
  },
  "makeup/眼妆/凤梢3.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 474,
      "y0": 468,
      "x1": 756,
      "y1": 512,
      "w": 283,
      "h": 45
    }
  },
  "makeup/斜红/斜红1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 466,
      "y0": 500,
      "x1": 768,
      "y1": 570,
      "w": 303,
      "h": 71
    }
  },
  "makeup/斜红/斜红2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 463,
      "y0": 519,
      "x1": 769,
      "y1": 590,
      "w": 307,
      "h": 72
    }
  },
  "makeup/胭脂/唐代_红妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 456,
      "y0": 333,
      "x1": 785,
      "y1": 715,
      "w": 330,
      "h": 383
    }
  },
  "makeup/胭脂/唐代_圆形红晕妆.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 468,
      "y0": 512,
      "x1": 774,
      "y1": 620,
      "w": 307,
      "h": 109
    }
  },
  "makeup/胭脂/唐代_酒晕妆.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 464,
      "y0": 468,
      "x1": 777,
      "y1": 676,
      "w": 314,
      "h": 209
    }
  },
  "makeup/胭脂/唐代_红妆3.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 467,
      "y0": 460,
      "x1": 776,
      "y1": 665,
      "w": 310,
      "h": 206
    }
  },
  "makeup/胭脂/唐代_红妆4.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 461,
      "y0": 453,
      "x1": 779,
      "y1": 670,
      "w": 319,
      "h": 218
    }
  },
  "makeup/胭脂/唐代_红妆2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 460,
      "y0": 444,
      "x1": 782,
      "y1": 703,
      "w": 323,
      "h": 260
    }
  },
  "makeup/胭脂/唐代_桃花妆.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 475,
      "y0": 516,
      "x1": 766,
      "y1": 614,
      "w": 292,
      "h": 99
    }
  },
  "makeup/胭脂/唐代_飞霞妆.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 482,
      "y0": 525,
      "x1": 758,
      "y1": 597,
      "w": 277,
      "h": 73
    }
  },
  "makeup/发饰/玉背角篦·倒插.png": {
    "w": 1254,
    "h": 1245,
    "bbox": {
      "x0": 50,
      "y0": 258,
      "x1": 1184,
      "y1": 975,
      "w": 1135,
      "h": 718
    }
  },
  "makeup/发饰/簪钗02.png": {
    "w": 445,
    "h": 78,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 442,
      "y1": 75,
      "w": 441,
      "h": 74
    }
  },
  "makeup/发饰/梳背01.png": {
    "w": 235,
    "h": 119,
    "bbox": {
      "x0": 0,
      "y0": 0,
      "x1": 234,
      "y1": 118,
      "w": 235,
      "h": 119
    }
  },
  "makeup/发饰/玉背角篦·正插.png": {
    "w": 1254,
    "h": 1245,
    "bbox": {
      "x0": 50,
      "y0": 258,
      "x1": 1184,
      "y1": 975,
      "w": 1135,
      "h": 718
    }
  },
  "makeup/发饰/簪钗04.png": {
    "w": 445,
    "h": 65,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 442,
      "y1": 62,
      "w": 441,
      "h": 61
    }
  },
  "makeup/发饰/簪钗01.png": {
    "w": 445,
    "h": 80,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 442,
      "y1": 77,
      "w": 441,
      "h": 76
    }
  },
  "makeup/发饰/簪钗05.png": {
    "w": 445,
    "h": 85,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 442,
      "y1": 82,
      "w": 441,
      "h": 81
    }
  },
  "makeup/发饰/簪钗03.png": {
    "w": 445,
    "h": 117,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 442,
      "y1": 114,
      "w": 441,
      "h": 113
    }
  },
  "makeup/发饰/簪花04.png": {
    "w": 400,
    "h": 192,
    "bbox": {
      "x0": 1,
      "y0": 2,
      "x1": 397,
      "y1": 189,
      "w": 397,
      "h": 188
    }
  },
  "makeup/发饰/玉簪.png": {
    "w": 1223,
    "h": 1181,
    "bbox": {
      "x0": 28,
      "y0": 411,
      "x1": 1220,
      "y1": 743,
      "w": 1193,
      "h": 333
    }
  },
  "makeup/发饰/簪花02.png": {
    "w": 347,
    "h": 209,
    "bbox": {
      "x0": 3,
      "y0": 3,
      "x1": 343,
      "y1": 205,
      "w": 341,
      "h": 203
    }
  },
  "makeup/发饰/簪钗06.png": {
    "w": 445,
    "h": 97,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 442,
      "y1": 94,
      "w": 441,
      "h": 93
    }
  },
  "makeup/发饰/梳背02.png": {
    "w": 230,
    "h": 114,
    "bbox": {
      "x0": 0,
      "y0": 0,
      "x1": 229,
      "y1": 113,
      "w": 230,
      "h": 114
    }
  },
  "makeup/发饰/簪花01.png": {
    "w": 395,
    "h": 213,
    "bbox": {
      "x0": 3,
      "y0": 2,
      "x1": 392,
      "y1": 210,
      "w": 390,
      "h": 209
    }
  },
  "makeup/发饰/步摇02.png": {
    "w": 400,
    "h": 235,
    "bbox": {
      "x0": 3,
      "y0": 3,
      "x1": 397,
      "y1": 231,
      "w": 395,
      "h": 229
    }
  },
  "makeup/发饰/簪花03.png": {
    "w": 365,
    "h": 206,
    "bbox": {
      "x0": 2,
      "y0": 2,
      "x1": 362,
      "y1": 203,
      "w": 361,
      "h": 202
    }
  },
  "makeup/发饰/步摇01.png": {
    "w": 427,
    "h": 191,
    "bbox": {
      "x0": 3,
      "y0": 4,
      "x1": 423,
      "y1": 187,
      "w": 421,
      "h": 184
    }
  },
  "makeup/面靥/面靥1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 546,
      "y0": 644,
      "x1": 692,
      "y1": 654,
      "w": 147,
      "h": 11
    }
  },
  "makeup/唇妆/白粉/盛唐_唇妆4.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/白粉/盛唐_唇妆2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/白粉/武周_唇妆2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/白粉/中晚唐_乌膏唇.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/白粉/盛唐_唇妆3.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/白粉/盛唐_唇妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/白粉/初唐_唇妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 622,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 76
    }
  },
  "makeup/唇妆/白粉/武周_唇妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 622,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 76
    }
  },
  "makeup/唇妆/素颜/盛唐_唇妆4.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/素颜/盛唐_唇妆2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/素颜/武周_唇妆2.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/素颜/中晚唐_乌膏唇.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/素颜/盛唐_唇妆3.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/素颜/盛唐_唇妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 621,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 77
    }
  },
  "makeup/唇妆/素颜/初唐_唇妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 622,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 76
    }
  },
  "makeup/唇妆/素颜/武周_唇妆1.png": {
    "w": 1199,
    "h": 1312,
    "bbox": {
      "x0": 556,
      "y0": 622,
      "x1": 686,
      "y1": 697,
      "w": 131,
      "h": 76
    }
  }
};

return {tangAssetMeta};
},
"src/data/tangPlacement.js":function(require){
const hairPlacement = {
  "半翻髻": {
    "x": 0,
    "y": 0,
    "width": 1199,
    "height": 1312
  },
  "峨髻": {
    "x": 0,
    "y": 0,
    "width": 1199,
    "height": 1312
  },
  "双鬟望仙髻": {
    "x": 0,
    "y": 0,
    "width": 1199,
    "height": 1312,
    "source_scale": 1.072,
    "source_translation": [
      -50,
      -11
    ],
    "baked_into_export": true
  },
  "惊鸿髻": {
    "x": 0,
    "y": 0,
    "width": 1199,
    "height": 1312
  },
  "宝髻": {
    "x": 0,
    "y": 0,
    "width": 1199,
    "height": 1312
  },
  "堕马髻": {
    "x": 0,
    "y": -115,
    "width": 1199,
    "height": 1427,
    "source_scale": 0.636,
    "source_translation": [
      236.856,
      -114.82800000000003
    ]
  },
  "抛家髻": {
    "x": 0,
    "y": -110,
    "width": 1199,
    "height": 1422,
    "source_scale": 0.728,
    "source_translation": [
      159.92000000000002,
      -110.0
    ]
  }
};
const accessoryPlacement = {
  "半翻髻 / 梳背01": {
    "x": 620.5,
    "y": 220.5,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 梳背02": {
    "x": 620,
    "y": 220,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 步摇01": {
    "x": 418,
    "y": 272,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 28,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 步摇02": {
    "x": 440,
    "y": 274,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 44,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 簪花01": {
    "x": 605,
    "y": 188,
    "scale": 0.711,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 簪花02": {
    "x": 614,
    "y": 175,
    "scale": 0.731,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 簪花03": {
    "x": 615,
    "y": 180,
    "scale": 0.756,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 簪花04": {
    "x": 615,
    "y": 191,
    "scale": 0.744,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 簪钗01": {
    "x": 451,
    "y": 224,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "半翻髻 / 簪钗02": {
    "x": 455,
    "y": 228,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "半翻髻 / 簪钗03": {
    "x": 493,
    "y": 224,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "半翻髻 / 簪钗04": {
    "x": 490,
    "y": 222,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "半翻髻 / 簪钗05": {
    "x": 514,
    "y": 230,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "半翻髻 / 簪钗06": {
    "x": 433,
    "y": 216,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "峨髻 / 梳背01": {
    "x": 622.5,
    "y": 206.5,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "峨髻 / 梳背02": {
    "x": 622,
    "y": 206,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "峨髻 / 步摇01": {
    "x": 412,
    "y": 296,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 27,
    "behind": false,
    "hide": false
  },
  "峨髻 / 步摇02": {
    "x": 445,
    "y": 303,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 46,
    "behind": false,
    "hide": false
  },
  "峨髻 / 簪花01": {
    "x": 610,
    "y": 176,
    "scale": 0.679,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "峨髻 / 簪花02": {
    "x": 607,
    "y": 179,
    "scale": 0.782,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "峨髻 / 簪花03": {
    "x": 611,
    "y": 173,
    "scale": 0.769,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "峨髻 / 簪花04": {
    "x": 608,
    "y": 178,
    "scale": 0.724,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "峨髻 / 簪钗01": {
    "x": 431,
    "y": 268,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "峨髻 / 簪钗02": {
    "x": 486,
    "y": 248,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 53,
    "behind": false,
    "hide": false
  },
  "峨髻 / 簪钗03": {
    "x": 445,
    "y": 272,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "峨髻 / 簪钗04": {
    "x": 450,
    "y": 265,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "峨髻 / 簪钗05": {
    "x": 475,
    "y": 274,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "峨髻 / 簪钗06": {
    "x": 469,
    "y": 233,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 49,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 梳背01": {
    "x": 617.856,
    "y": 250.568,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 梳背02": {
    "x": 612.496,
    "y": 263.432,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 步摇01": {
    "x": 359.504,
    "y": 309.528,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 26,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 步摇02": {
    "x": 458.128,
    "y": 313.816,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 49,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪花01": {
    "x": 606.064,
    "y": 234.488,
    "scale": 0.609968,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪花02": {
    "x": 614.64,
    "y": 233.416,
    "scale": 0.73432,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪花03": {
    "x": 611.424,
    "y": 228.056,
    "scale": 0.706448,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪花04": {
    "x": 609.28,
    "y": 220.552,
    "scale": 0.804,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪钗01": {
    "x": 453.84,
    "y": 279.512,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 52,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪钗02": {
    "x": 475.28,
    "y": 255.928,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 52,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪钗03": {
    "x": 493.504,
    "y": 280.584,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 58,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪钗04": {
    "x": 463.488,
    "y": 281.656,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 56,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪钗05": {
    "x": 525.664,
    "y": 269.864,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 63,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 簪钗06": {
    "x": 454.912,
    "y": 258.072,
    "scale": 1.072,
    "rotation": 0,
    "opacity": 100,
    "crop": 47,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 梳背01": {
    "x": 618,
    "y": 264,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 梳背02": {
    "x": 617,
    "y": 279,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 步摇01": {
    "x": 418,
    "y": 260,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 25,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 步摇02": {
    "x": 460,
    "y": 283,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "惊鸿髻 / 簪花01": {
    "x": 616,
    "y": 203,
    "scale": 0.666,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 簪花02": {
    "x": 613,
    "y": 197,
    "scale": 0.679,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 簪花03": {
    "x": 611,
    "y": 214,
    "scale": 0.75,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 簪花04": {
    "x": 610,
    "y": 218,
    "scale": 0.653,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 簪钗01": {
    "x": 476,
    "y": 253,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "惊鸿髻 / 簪钗02": {
    "x": 493,
    "y": 235,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "惊鸿髻 / 簪钗03": {
    "x": 507,
    "y": 252,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "惊鸿髻 / 簪钗04": {
    "x": 507,
    "y": 244,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "惊鸿髻 / 簪钗05": {
    "x": 523,
    "y": 259,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "惊鸿髻 / 簪钗06": {
    "x": 464,
    "y": 240,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "宝髻 / 梳背01": {
    "x": 620.5,
    "y": 276.5,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "宝髻 / 梳背02": {
    "x": 620,
    "y": 276,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "宝髻 / 步摇01": {
    "x": 403,
    "y": 266,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 26,
    "behind": false,
    "hide": false
  },
  "宝髻 / 步摇02": {
    "x": 472,
    "y": 267,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "宝髻 / 簪花01": {
    "x": 603,
    "y": 214,
    "scale": 0.659,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "宝髻 / 簪花02": {
    "x": 614,
    "y": 210,
    "scale": 0.724,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "宝髻 / 簪花03": {
    "x": 614,
    "y": 217,
    "scale": 0.711,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "宝髻 / 簪花04": {
    "x": 615,
    "y": 212,
    "scale": 0.698,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "宝髻 / 簪钗01": {
    "x": 509,
    "y": 224,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "宝髻 / 簪钗02": {
    "x": 506,
    "y": 231,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "宝髻 / 簪钗03": {
    "x": 503,
    "y": 243,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "宝髻 / 簪钗04": {
    "x": 513,
    "y": 240,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "宝髻 / 簪钗05": {
    "x": 567,
    "y": 223,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 39,
    "behind": true,
    "hide": false
  },
  "宝髻 / 簪钗06": {
    "x": 495,
    "y": 216,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 梳背01": {
    "x": 625,
    "y": 239,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 梳背02": {
    "x": 624,
    "y": 240,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 步摇01": {
    "x": 401,
    "y": 265,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 步摇02": {
    "x": 414,
    "y": 262,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 47,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 簪花01": {
    "x": 609,
    "y": 187,
    "scale": 0.88,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 簪花02": {
    "x": 619,
    "y": 175,
    "scale": 0.886,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 簪花03": {
    "x": 620,
    "y": 195,
    "scale": 0.944,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 簪花04": {
    "x": 616,
    "y": 195,
    "scale": 0.782,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 簪钗01": {
    "x": 434,
    "y": 209,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 簪钗02": {
    "x": 431,
    "y": 206,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 簪钗03": {
    "x": 451,
    "y": 219,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 簪钗04": {
    "x": 456,
    "y": 210,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 簪钗05": {
    "x": 480,
    "y": 218,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "堕马髻 / 簪钗06": {
    "x": 416,
    "y": 205,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 梳背01": {
    "x": 622.5,
    "y": 203.5,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 梳背02": {
    "x": 622,
    "y": 203,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 步摇01": {
    "x": 416,
    "y": 229,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 步摇02": {
    "x": 440,
    "y": 229,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 簪花01": {
    "x": 613,
    "y": 181,
    "scale": 0.815,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 簪花02": {
    "x": 615,
    "y": 175,
    "scale": 0.815,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 簪花03": {
    "x": 612,
    "y": 168,
    "scale": 0.821,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 簪花04": {
    "x": 612,
    "y": 173,
    "scale": 0.776,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 簪钗01": {
    "x": 477,
    "y": 176,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 簪钗02": {
    "x": 467,
    "y": 179,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 簪钗03": {
    "x": 485,
    "y": 183,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 簪钗04": {
    "x": 497,
    "y": 175,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 簪钗05": {
    "x": 514,
    "y": 181,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "抛家髻 / 簪钗06": {
    "x": 463,
    "y": 156,
    "scale": 1,
    "rotation": 0,
    "opacity": 100,
    "crop": 0,
    "behind": true,
    "hide": false
  },
  "半翻髻 / 玉簪": {
    "x": 454,
    "y": 223,
    "scale": 0.27,
    "rotation": -12,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 玉背角篦·正插": {
    "x": 619,
    "y": 211,
    "scale": 0.22,
    "rotation": 0,
    "opacity": 100,
    "crop": 38,
    "behind": false,
    "hide": false
  },
  "半翻髻 / 玉背角篦·倒插": {
    "x": 620,
    "y": 311,
    "scale": 0.22,
    "rotation": 180,
    "opacity": 100,
    "crop": 39,
    "behind": false,
    "hide": false
  },
  "峨髻 / 玉簪": {
    "x": 426,
    "y": 252,
    "scale": 0.27,
    "rotation": -5,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "峨髻 / 玉背角篦·正插": {
    "x": 621,
    "y": 197.35,
    "scale": 0.22,
    "rotation": 0,
    "opacity": 100,
    "crop": 35,
    "behind": false,
    "hide": false
  },
  "峨髻 / 玉背角篦·倒插": {
    "x": 617,
    "y": 328,
    "scale": 0.22,
    "rotation": 180,
    "opacity": 100,
    "crop": 39,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 玉簪": {
    "x": 382.016,
    "y": 327.752,
    "scale": 0.28944,
    "rotation": -12,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 玉背角篦·正插": {
    "x": 617.856,
    "y": 291.304,
    "scale": 0.23584,
    "rotation": 0,
    "opacity": 100,
    "crop": 43,
    "behind": false,
    "hide": false
  },
  "双鬟望仙髻 / 玉背角篦·倒插": {
    "x": 613.568,
    "y": 352.408,
    "scale": 0.23584,
    "rotation": 180,
    "opacity": 100,
    "crop": 40,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 玉簪": {
    "x": 510,
    "y": 209,
    "scale": 0.27,
    "rotation": -5,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 玉背角篦·正插": {
    "x": 616,
    "y": 270,
    "scale": 0.22,
    "rotation": 0,
    "opacity": 100,
    "crop": 43,
    "behind": false,
    "hide": false
  },
  "惊鸿髻 / 玉背角篦·倒插": {
    "x": 611,
    "y": 304,
    "scale": 0.22,
    "rotation": 180,
    "opacity": 100,
    "crop": 41,
    "behind": false,
    "hide": false
  },
  "宝髻 / 玉簪": {
    "x": 493,
    "y": 216,
    "scale": 0.27,
    "rotation": -12,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "宝髻 / 玉背角篦·正插": {
    "x": 619,
    "y": 267,
    "scale": 0.22,
    "rotation": 0,
    "opacity": 100,
    "crop": 43,
    "behind": false,
    "hide": false
  },
  "宝髻 / 玉背角篦·倒插": {
    "x": 616,
    "y": 295,
    "scale": 0.22,
    "rotation": 180,
    "opacity": 100,
    "crop": 41,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 玉簪": {
    "x": 413,
    "y": 214,
    "scale": 0.27,
    "rotation": -4,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 玉背角篦·正插": {
    "x": 624,
    "y": 209,
    "scale": 0.22,
    "rotation": 0,
    "opacity": 100,
    "crop": 41,
    "behind": false,
    "hide": false
  },
  "堕马髻 / 玉背角篦·倒插": {
    "x": 617,
    "y": 315,
    "scale": 0.22,
    "rotation": 180,
    "opacity": 100,
    "crop": 38,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 玉簪": {
    "x": 444,
    "y": 181,
    "scale": 0.27,
    "rotation": 1,
    "opacity": 100,
    "crop": 45,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 玉背角篦·正插": {
    "x": 621,
    "y": 194,
    "scale": 0.22,
    "rotation": 0,
    "opacity": 100,
    "crop": 40,
    "behind": false,
    "hide": false
  },
  "抛家髻 / 玉背角篦·倒插": {
    "x": 617,
    "y": 304,
    "scale": 0.22,
    "rotation": 180,
    "opacity": 100,
    "crop": 40,
    "behind": false,
    "hide": false
  }
};
const accessoryMeta = {
  "梳背01": {
    "width": 235,
    "height": 119
  },
  "梳背02": {
    "width": 230,
    "height": 114
  },
  "步摇01": {
    "width": 427,
    "height": 191
  },
  "步摇02": {
    "width": 400,
    "height": 235
  },
  "簪花01": {
    "width": 395,
    "height": 213
  },
  "簪花02": {
    "width": 347,
    "height": 209
  },
  "簪花03": {
    "width": 365,
    "height": 206
  },
  "簪花04": {
    "width": 400,
    "height": 192
  },
  "簪钗01": {
    "width": 445,
    "height": 80
  },
  "簪钗02": {
    "width": 445,
    "height": 78
  },
  "簪钗03": {
    "width": 445,
    "height": 117
  },
  "簪钗04": {
    "width": 445,
    "height": 65
  },
  "簪钗05": {
    "width": 445,
    "height": 85
  },
  "簪钗06": {
    "width": 445,
    "height": 97
  },
  "玉簪": {
    "width": 1223,
    "height": 1181
  },
  "玉背角篦·正插": {
    "width": 1254,
    "height": 1245
  },
  "玉背角篦·倒插": {
    "width": 1254,
    "height": 1245
  }
};

return {hairPlacement,accessoryPlacement,accessoryMeta};
},
"src/store/tangStore.js":function(require){
const { makeupGroups, makeupById } = require("src/data/tangMakeups.js");
const { toolById } = require("src/data/tangTools.js");

/**
 * 页面状态：人物换妆状态与抽屉打开状态彼此独立。
 *   makeup   —— 镜中人物当前穿戴
 *   drawer   —— 右侧抽屉三层导航
 */
function createInitialMakeupState() {
  return {
    base: 'bare', // 'bare' | 'powder'
    eyebrow: null,
    eye: null,
    blush: null,
    lip: null,
    foreheadYellow: false,
    huadian: null,
    mianye: false,
    xiehong: false,
    hair: null,
    flower: null,
    comb: null,
    buyao: null,
    hairpin: null,
  };
}

const store = {
  makeup: createInitialMakeupState(),
  drawer: {
    isOpen: false,
    toolId: null,
    activeMakeupId: null,
    activeGroup: null,
    stage: 'tool-intro', // tool-intro | makeup-select | makeup-intro
  },
};

const listeners = new Set();

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(store);
}

function getState() {
  return store;
}

/** 当前分组里选中的值（用于选中态渲染） */
function isSelected(groupKey, option, makeup) {
  const group = makeupGroups[groupKey] || makeupGroups[option.category];
  if (!group) return false;
  const value = makeup[group.stateKey];
  if (option.category === 'base') return value === option.value;
  if (group.mode === 'toggle') return value === option.id;
  return value === option.id;
}

/* ------------------------------ 动作 ------------------------------ */

function selectMakeup(makeupId) {
  const option = makeupById.get(makeupId);
  if (!option) return;
  const group = makeupGroups[option.category];
  const key = group.stateKey;

  if (option.category === 'base') {
    store.makeup.base = option.value;
    store.drawer.activeMakeupId = option.id;
  } else if (group.mode === 'toggle') {
    store.makeup[key] = store.makeup[key] === option.id ? false : option.id;
    store.drawer.activeMakeupId = store.makeup[key] ? option.id : null;
  } else {
    store.makeup[key] = store.makeup[key] === option.id ? null : option.id;
    store.drawer.activeMakeupId = store.makeup[key] ? option.id : null;
  }
  emit();
}

/** 直接切换某个分组的选中项（供「取消」等操作使用） */
function clearCategory(category) {
  const group = makeupGroups[category];
  if (!group) return;
  if (category === 'base') return; // 底妆始终二选一
  store.makeup[group.stateKey] = group.mode === 'toggle' ? false : null;
  if (store.drawer.activeMakeupId && makeupById.get(store.drawer.activeMakeupId)?.category === category) {
    store.drawer.activeMakeupId = null;
  }
  emit();
}

function openTool(toolId) {
  const tool = toolById.get(toolId);
  if (!tool) return;
  store.drawer.isOpen = true;
  store.drawer.toolId = toolId;
  store.drawer.stage = 'tool-intro';
  const groups = tool.groups || [];
  store.drawer.activeGroup = groups[0] || null;
  const group = groups[0] ? makeupGroups[groups[0]] : null;
  store.drawer.activeMakeupId = group ? pickSelectedInGroup(group) : null;
  emit();
}

function pickSelectedInGroup(group) {
  const value = store.makeup[group.stateKey];
  if (!value || value === true) return null;
  if (group.stateKey === 'base') return value === 'powder' ? 'TANG_M006' : 'TANG_M007';
  return value;
}

function setActiveGroup(groupKey) {
  store.drawer.activeGroup = groupKey;
  const group = makeupGroups[groupKey];
  store.drawer.activeMakeupId = group ? pickSelectedInGroup(group) : null;
  emit();
}

function goStage(stage) {
  store.drawer.stage = stage;
  emit();
}

function openMakeupIntro(makeupId) {
  if (!makeupId) return;
  store.drawer.activeMakeupId = makeupId;
  store.drawer.stage = 'makeup-intro';
  emit();
}

function closeDrawer() {
  store.drawer.isOpen = false;
  emit();
}

/** 卸妆 / 恢复素颜：一次性回到初始人物状态 */
function resetMakeup() {
  store.makeup = createInitialMakeupState();
  store.drawer.activeMakeupId = store.drawer.activeGroup
    ? pickSelectedInGroup(makeupGroups[store.drawer.activeGroup])
    : null;
  emit();
}

function isPristine(makeup = store.makeup) {
  const init = createInitialMakeupState();
  return Object.keys(init).every((k) => makeup[k] === init[k]);
}

return {createInitialMakeupState,subscribe,getState,isSelected,selectMakeup,clearCategory,openTool,setActiveGroup,goStage,openMakeupIntro,closeDrawer,resetMakeup,isPristine};
},
"src/data/tangTools.js":function(require){
/**
 * 唐代妆具数据（对应数据库「妆具表」TANG_T001–TANG_T010）。
 * hotspot 坐标为 1672×941 场景坐标系，直接取自正式背景图中的实物位置。
 * 热区完全透明，仅在悬停/键盘聚焦时出现暗金色细轮廓与小型名称提示。
 */
const tangTools = [
  {
    id: 'TANG_T001',
    name: '铜镜',
    fullName: '铜镜',
    category: '照容器具',
    archiveId: 'A_TANG_MIRROR',
    hasMakeup: false,
    intro: '唐代铜镜既是照容梳妆的实用器具，也是纹饰与工艺的载体。',
    introNote: '镜中换妆为本页的主要互动，铜镜本身仅保留器物介绍。',
    hotspots: [{ shape: 'ring', label: '铜镜' }],
  },
  {
    id: 'TANG_T010',
    name: '妆奁',
    fullName: '妆奁（综合收纳）',
    category: '综合梳妆容器',
    archiveId: 'A_TANG_CASE',
    hasMakeup: false,
    intro: '集中收纳梳妆器物的漆奁，此处为观察与介绍入口。',
    introNote: '妆奁不直接切换妆容，仅展示器物介绍。',
    hotspots: [{ shape: 'rect', x: 10, y: 330, w: 470, h: 465, label: '妆奁' }],
  },
  {
    id: 'TANG_T003',
    name: '粉盒',
    fullName: '粉盒（妆粉）',
    category: '底妆用品',
    archiveId: 'A_TANG_POWDER',
    hasMakeup: true,
    intro: '盛放或取用妆粉的容器。互动在素颜与白粉妆之间切换，后者为数字提亮示意。',
    groups: ['base'],
    hotspots: [{ shape: 'ellipse', x: 264, y: 700, w: 186, h: 154, label: '粉盒' }],
  },
  {
    id: 'TANG_T004',
    name: '胭脂盒',
    fullName: '胭脂盒',
    category: '面颊妆用品',
    archiveId: 'A_TANG_ROUGE',
    hasMakeup: true,
    intro: '存放胭脂等红色妆料的盒类；在此可选择八种面颊红晕。',
    groups: ['blush'],
    hotspots: [{ shape: 'ellipse', x: 481, y: 690, w: 168, h: 118, label: '胭脂盒' }],
  },
  {
    id: 'TANG_T005',
    name: '唇脂盒',
    fullName: '唇脂盒（口脂容器）',
    category: '唇妆用品',
    archiveId: 'A_TANG_LIP',
    hasMakeup: true,
    intro: '用于收纳唇脂／口脂一类脂膏的容器。',
    groups: ['lip'],
    hotspots: [{ shape: 'ellipse', x: 693, y: 713, w: 119, h: 84, label: '唇脂盒' }],
  },
  {
    id: 'TANG_T007',
    name: '额黄粉盒',
    fullName: '额黄妆料（黄粉盒）',
    category: '额部妆饰用品',
    archiveId: 'A_TANG_FOREHEAD',
    hasMakeup: true,
    intro: '盛放黄色妆料的粉盒，用于演示额黄（涂黄），可与花钿同时施用。',
    groups: ['foreheadYellow'],
    hotspots: [{ shape: 'ellipse', x: 846, y: 698, w: 145, h: 91, label: '额黄' }],
  },
  {
    id: 'TANG_T002',
    name: '眉妆用品',
    fullName: '眉黛（画眉用品）',
    category: '眉妆用品',
    archiveId: 'A_TANG_BROWS',
    hasMakeup: true,
    intro: '画眉所用的黛料与笔具；在此可择二十四种眉式与五款眼妆。',
    groups: ['eyebrow', 'eye'],
    hotspots: [{ shape: 'rect', x: 536, y: 800, w: 336, h: 62, label: '画眉用品' }],
  },
  {
    id: 'TANG_T006',
    name: '花钿面饰匣',
    fullName: '面饰匣（花钿、面靥与斜红）',
    category: '面饰收纳器具',
    archiveId: 'A_TANG_FACE',
    hasMakeup: true,
    intro: '收纳花钿、面靥、斜红一类面饰的匣盒；三类面饰可分别选用。',
    groups: ['huadian', 'mianye', 'xiehong'],
    hotspots: [{ shape: 'rect', x: 1047, y: 595, w: 169, h: 183, label: '面饰匣' }],
  },
  {
    id: 'TANG_T008',
    name: '梳篦',
    fullName: '梳篦与发髻用品',
    category: '梳发用品',
    archiveId: 'A_TANG_HAIR',
    hasMakeup: true,
    intro: '梳理头发、制作髻式的器具；在此可挽七款完整髻式。',
    groups: ['hair'],
    hotspots: [{ shape: 'rect', x: 900, y: 756, w: 288, h: 104, label: '梳篦' }],
  },
  {
    id: 'TANG_T009',
    name: '发饰盒',
    fullName: '发饰匣（簪花、梳背、步摇与簪钗）',
    category: '发饰收纳用品',
    archiveId: 'A_TANG_HAIRPIN',
    hasMakeup: true,
    intro: '唐代发饰互动入口，分为簪花、梳背、步摇、簪钗四类，分别择选。',
    groups: ['flower', 'comb', 'buyao', 'hairpin'],
    hotspots: [
      { shape: 'rect', x: 1250, y: 599, w: 374, h: 188, label: '发饰盒' },
      { shape: 'rect', x: 1180, y: 744, w: 269, h: 98, label: '发饰盒' },
    ],
  },
];

const toolById = new Map(tangTools.map((t) => [t.id, t]));

return {tangTools,toolById};
},
"src/components/archiveDrawer.js":function(require){
const { makeupById, makeupGroups } = require("src/data/tangMakeups.js");
const { getArchive } = require("src/data/tangArchives.js");
const { toolById } = require("src/data/tangTools.js");
const { isSelected, openMakeupIntro, goStage, setActiveGroup, selectMakeup, closeDrawer } = require("src/store/tangStore.js");
const { renderToolIntro } = require("src/components/toolIntro.js");
const { renderMakeupSelector } = require("src/components/makeupSelector.js");
const { renderMakeupIntro } = require("src/components/makeupIntro.js");
const { clear, el } = require("src/utils/dom.js");

/**
 * 右侧抽屉：同一容器内切换三层（器物介绍 / 妆容选择 / 妆容介绍）。
 * 抽屉覆盖在场景之上，背景与人物都不重新排版。
 */
function createArchiveDrawer() {
  const panel = el('aside', {
    class: 'drawer',
    'aria-label': '梳妆器物与妆容档案',
    'aria-hidden': 'true',
  });

  const actions = {
    close: closeDrawer,
    goStage,
    setActiveGroup,
    selectMakeup,
    openMakeupIntro,
    openSelector: () => goStage('makeup-select'),
  };

  let lastKey = '';
  let lastView = ''; 

  function update(state) {
    const { drawer, makeup } = state;
    panel.classList.toggle('is-open', drawer.isOpen);
    panel.setAttribute('aria-hidden', drawer.isOpen ? 'false' : 'true');

    if (!drawer.isOpen || !drawer.toolId) return;

    const tool = toolById.get(drawer.toolId);
    if (!tool) return;

    const stage = drawer.stage;
    const activeMakeup =
      drawer.activeMakeupId && makeupById.get(drawer.activeMakeupId)
        ? makeupById.get(drawer.activeMakeupId)
        : null;

    // 仅在与内容相关的状态变化时重建，避免同一内容反复重绘
    const key = JSON.stringify({
      tool: drawer.toolId,
      stage,
      group: drawer.activeGroup,
      active: drawer.activeMakeupId,
      makeup,
    });
    if (key === lastKey) return;
    lastKey = key;

    let content;
    if (stage === 'makeup-intro' && activeMakeup) {
      content = renderMakeupIntro({
        makeup: activeMakeup,
        archive: getArchive(activeMakeup.archiveId),
        actions,
      });
    } else if (stage === 'makeup-select' && tool.hasMakeup) {
      content = renderMakeupSelector({
        tool,
        makeup,
        activeGroup: drawer.activeGroup,
        isSelected: (groupKey, option) => isSelected(groupKey, option, makeup),
        actions,
      });
    } else {
      content = renderToolIntro({
        tool,
        archive: getArchive(tool.archiveId),
        actions,
      });
    }

    const view = `${drawer.toolId}/${stage}/${drawer.activeGroup}`;
    const scrollTop = view === lastView ? (panel.querySelector('.drawer__scroll')?.scrollTop || 0) : 0;
    clear(panel);
    panel.append(content);
    const scroll = panel.querySelector('.drawer__scroll');
    if (scroll) scroll.scrollTop = scrollTop;
    lastView = view;
    if (drawer.isOpen) panel.classList.add('is-open');
  }

  return { el: panel, update };
}

/** 供外部查看当前分组标题（调试/扩展用） */
function groupLabel(groupKey) {
  return makeupGroups[groupKey]?.tab || groupKey;
}

return {createArchiveDrawer,groupLabel};
},
"src/data/tangArchives.js":function(require){
/**
 * 历史档案扩展接口（对应数据库「展开档案」表）。
 *
 * 本阶段只建立结构，不写入完整历史正文，也不虚构内容。
 * 未来接入四表 Excel（妆具表 / 妆容表 / 关联表 / 展开档案）时：
 *   1. 由 tools/sync-assets.mjs 或新的导入脚本把「展开档案」按 archiveId 生成 chapters；
 *   2. 页面无需改动，ArchiveDrawer 会按 chapters 逐章渲染正文、图片与来源；
 *   3. makeupId / toolId 的关联关系已在 tangMakeups.js、tangTools.js 中通过 archiveId 建立。
 *
 * 章节结构：
 *   {
 *     title: '章节标题',
 *     content: '正文（可直接多段，用 \n 分段）',
 *     images: [{ src, caption, credit }],
 *     sources: [{ label, url }]
 *   }
 */

/** 档案索引：archiveId → 标题与所属类型 */
const tangArchiveIndex = {
  ...{
  "A_TANG_MIRROR": {
    "title": "唐代铜镜：方寸之间，映见万象",
    "kind": "makeup"
  },
  "A_TANG_BROWS": {
    "title": "唐代画眉：眉间风尚",
    "kind": "makeup"
  },
  "A_TANG_POWDER": {
    "title": "唐代粉妆：粉白之间",
    "kind": "makeup"
  },
  "A_TANG_ROUGE": {
    "title": "唐代胭脂：颊上红云",
    "kind": "makeup"
  },
  "A_TANG_LIP": {
    "title": "唐代唇脂：朱唇与润泽",
    "kind": "makeup"
  },
  "A_TANG_FACE": {
    "title": "唐代面饰：花钿、面靥与斜红",
    "kind": "makeup"
  },
  "A_TANG_FOREHEAD": {
    "title": "唐代额黄妆料（黄粉盒）：文化档案",
    "kind": "makeup"
  },
  "A_TANG_HAIR": {
    "title": "唐代梳篦与发髻用品：文化档案",
    "kind": "makeup"
  },
  "A_TANG_HAIRPIN": {
    "title": "唐代发饰匣（簪钗饰物）：文化档案",
    "kind": "makeup"
  },
  "A_TANG_CASE": {
    "title": "唐代妆奁（综合收纳）：文化档案",
    "kind": "makeup"
  },
  "A_TANG_V2_M001": {
    "title": "白妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M002": {
    "title": "桃花妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M003": {
    "title": "飞霞妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M004": {
    "title": "圆形红晕妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M005": {
    "title": "红妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M008": {
    "title": "柳叶眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M009": {
    "title": "月眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M010": {
    "title": "短细平眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M011": {
    "title": "倒八字眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M012": {
    "title": "粗弯眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M013": {
    "title": "翘尾细眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M014": {
    "title": "凤梢",
    "kind": "makeup"
  },
  "A_TANG_V2_M016": {
    "title": "眼妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M017": {
    "title": "唇妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M019": {
    "title": "花钿",
    "kind": "makeup"
  },
  "A_TANG_V2_M023": {
    "title": "面靥",
    "kind": "makeup"
  },
  "A_TANG_V2_M024": {
    "title": "斜红",
    "kind": "makeup"
  },
  "A_TANG_V2_M026": {
    "title": "颈部红妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M027": {
    "title": "酒晕妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M028": {
    "title": "近心眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M029": {
    "title": "远心眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M030": {
    "title": "上挑阔眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M031": {
    "title": "分梢上翘眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M032": {
    "title": "勾头翘尾眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M033": {
    "title": "双尖阔眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M034": {
    "title": "头尾分梢眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M044": {
    "title": "三白妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M045": {
    "title": "檀晕妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M046": {
    "title": "桂叶眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M047": {
    "title": "细长蛾眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M048": {
    "title": "远山眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M049": {
    "title": "翠色长眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M051": {
    "title": "樱桃小口",
    "kind": "makeup"
  },
  "A_TANG_V2_M057": {
    "title": "薄妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M059": {
    "title": "八字低眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M060": {
    "title": "乌膏唇",
    "kind": "makeup"
  },
  "A_TANG_V2_M062": {
    "title": "额黄",
    "kind": "makeup"
  },
  "A_TANG_V2_M065": {
    "title": "血晕妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M066": {
    "title": "元和时世妆",
    "kind": "makeup"
  },
  "A_TANG_V2_M067": {
    "title": "粗阔长眉",
    "kind": "makeup"
  },
  "A_TANG_V2_M070": {
    "title": "檀唇",
    "kind": "makeup"
  },
  "A_TANG_V2_M071": {
    "title": "紫唇",
    "kind": "makeup"
  },
  "A_TANG_V2_M077": {
    "title": "半翻髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M078": {
    "title": "反绾髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M079": {
    "title": "乐游髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M080": {
    "title": "惊鸿髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M081": {
    "title": "螺髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M082": {
    "title": "回鹘髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M083": {
    "title": "双鬟望仙髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M084": {
    "title": "堕马髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M085": {
    "title": "抛家髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M086": {
    "title": "闹扫髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M087": {
    "title": "发簪",
    "kind": "makeup"
  },
  "A_TANG_V2_M088": {
    "title": "步摇",
    "kind": "makeup"
  },
  "A_TANG_V2_M089": {
    "title": "插梳",
    "kind": "makeup"
  },
  "A_TANG_V2_M092": {
    "title": "簪花",
    "kind": "makeup"
  },
  "A_TANG_V2_M093": {
    "title": "发钗",
    "kind": "makeup"
  },
  "A_TANG_V2_M096": {
    "title": "峨髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M097": {
    "title": "宝髻",
    "kind": "makeup"
  },
  "A_TANG_V2_M098": {
    "title": "发钿",
    "kind": "makeup"
  },
  "A_TANG_V2_M099": {
    "title": "义髻",
    "kind": "makeup"
  },
  "A_TANG_M007": {
    "title": "素颜",
    "kind": "makeup"
  }
},
  A_TANG_MIRROR: { title: '唐代铜镜：方寸之间，映见万象', kind: 'tool' },
  A_TANG_BROWS: { title: '唐代画眉：眉间风尚', kind: 'tool' },
  A_TANG_POWDER: { title: '唐代粉妆：粉白之间', kind: 'tool' },
  A_TANG_ROUGE: { title: '唐代胭脂：颊上红云', kind: 'tool' },
  A_TANG_LIP: { title: '唐代唇脂：朱唇与润泽', kind: 'tool' },
  A_TANG_FACE: { title: '唐代面饰：花钿、面靥与斜红', kind: 'tool' },
  A_TANG_FOREHEAD: { title: '唐代额黄妆料（黄粉盒）：文化档案', kind: 'tool' },
  A_TANG_HAIR: { title: '唐代梳篦与发髻用品：文化档案', kind: 'tool' },
  A_TANG_HAIRPIN: { title: '唐代发饰匣（簪钗饰物）：文化档案', kind: 'tool' },
  A_TANG_CASE: { title: '唐代妆奁（综合收纳）：文化档案', kind: 'tool' },

  A_TANG_M001: { title: '柳叶眉：眉形介绍与史料依据', kind: 'makeup' },
  A_TANG_M002: { title: '桂叶眉（短阔眉）：眉形介绍与史料依据', kind: 'makeup' },
  A_TANG_M003: { title: '八字眉（鸳鸯眉）：眉形介绍与史料依据', kind: 'makeup' },
  A_TANG_M004: { title: '远山眉（小山眉）：眉形介绍与史料依据', kind: 'makeup' },
  A_TANG_M005: { title: '却月眉（月棱眉）：眉形介绍与史料依据', kind: 'makeup' },
  A_TANG_M006: { title: '白粉妆：档案', kind: 'makeup' },
  A_TANG_M007: { title: '素颜：档案', kind: 'makeup' },
  A_TANG_M012: { title: '唐代花钿：文化总介绍', kind: 'makeup' },
  A_TANG_M013: { title: '唐代面靥：文化总介绍', kind: 'makeup' },
  A_TANG_M014: { title: '唐代斜红：文化总介绍', kind: 'makeup' },
  A_TANG_M020: { title: '额黄（涂黄）：妆容独立档案', kind: 'makeup' },
  A_TANG_M022: { title: '桃花妆（粉与胭脂结合）：妆容独立档案', kind: 'makeup' },
  A_TANG_M023: { title: '酒晕妆（浓红晕染）：妆容独立档案', kind: 'makeup' },
  A_TANG_M024: { title: '樱桃小口（点唇）：妆容独立档案', kind: 'makeup' },
  A_TANG_M025: { title: '檀口（浅色唇脂）：妆容独立档案', kind: 'makeup' },
  A_TANG_M026: { title: '乌膏唇（元和时世妆）：妆容独立档案', kind: 'makeup' },
  A_TANG_M033: { title: '飞霞妆：妆容独立档案', kind: 'makeup' },
  A_TANG_M027: { title: '双刀半翻髻：发式档案', kind: 'makeup' },
  A_TANG_M028: { title: '反绾髻：发式档案', kind: 'makeup' },
  A_TANG_M029: { title: '倭堕髻：发式档案', kind: 'makeup' },
  A_TANG_M030: { title: '单刀半翻髻：发式档案', kind: 'makeup' },
  A_TANG_M038: { title: '双环望仙髻：发式档案', kind: 'makeup' },
  A_TANG_FLOWERS: { title: '唐代簪花：文化总介绍', kind: 'makeup' },
  A_TANG_COMBS: { title: '唐代梳背：文化总介绍', kind: 'makeup' },
  A_TANG_BUYAO: { title: '唐代步摇：文化总介绍', kind: 'makeup' },
  A_TANG_PINS: { title: '唐代簪钗：文化总介绍', kind: 'makeup' },
};

/**
 * 档案正文：结构已就绪，正文待接入数据库。
 * 接入后形如：
 *   A_TANG_M002: { chapters: [{ title:'一、眉式由来', content:'…', images:[…], sources:[…] }] }
 */
const tangArchives = {};

/** 尚未建立独立档案的妆容（记录缺项，便于以后补录） */
const missingArchiveRecord = {
  TANG_M034: '花钿·三叶形',
  TANG_M035: '花钿·火焰形',
  TANG_M036: '花钿·宝相花形',
  TANG_M037: '花钿·桃形',
};

function getArchive(archiveId) {
  if (!archiveId) return null;
  const index = tangArchiveIndex[archiveId] || null;
  const data = tangArchives[archiveId] || null;
  if (!index && !data) return null;
  return {
    archiveId,
    title: data?.title || index?.title || archiveId,
    kind: index?.kind || data?.kind || 'makeup',
    chapters: data?.chapters || [],
  };
}

return {tangArchiveIndex,tangArchives,missingArchiveRecord,getArchive};
},
"src/components/toolIntro.js":function(require){
const { archiveChapters, drawerHead } = require("src/components/drawerParts.js");
const { el } = require("src/utils/dom.js");

/** 第一层：妆具介绍 */
function renderToolIntro({ tool, archive, actions }) {
  const head = drawerHead({
    kicker: '唐 · 梳妆器物',
    onClose: actions.close,
  });

  const body = el('div', { class: 'drawer__body' }, [
    el('div', { class: 'drawer__scroll' }, [
      el('h2', { class: 'title-lg tool-intro__name', text: tool.name }),
      el('p', { class: 'tool-intro__cat', text: tool.category }),
      el('div', { class: 'rule' }),
      el('p', { class: 'lede', text: tool.intro }),
      el('div', { class: 'archive-slot' }, [
        el('p', { class: 'archive-slot__title', text: archive?.title || `档案 ${tool.archiveId}` }),
        el('div', { class: 'archive-slot__body' }, [archiveChapters(archive)]),
      ]),
      tool.introNote
        ? el('p', { class: 'selector__note', style: { marginTop: '22px' }, text: tool.introNote })
        : null,
    ]),
  ]);

  if (tool.hasMakeup) {
    body.append(
      el('div', { class: 'drawer__foot' }, [
        el('div', { class: 'tool-intro__foot' }, [
          el(
            'button',
            {
              class: 'btn-primary',
              type: 'button',
              onclick: () => actions.openSelector(tool.id),
            },
            [el('span', { text: '打开妆具' }), el('span', { class: 'arrow', text: '→' })]
          ),
          el('span', { class: 'hint', text: '镜中即时生效' })
        ]),
      ])
    );
  } else {
    body.append(
      el('div', { class: 'drawer__foot' }, [
        el('p', {
          class: 'placeholder-note',
          text: '此器物仅作介绍，不提供换妆选项。',
        }),
      ])
    );
  }

  return el('div', { style: { display: 'contents' } }, [head, body]);
}

return {renderToolIntro};
},
"src/components/drawerParts.js":function(require){
const { el, closeIcon } = require("src/utils/dom.js");

/** 抽屉顶部：小标题 / 返回 / 关闭 */
function drawerHead({ kicker, onBack, backLabel, onClose }) {
  const left = el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '14px' } }, [
    onBack
      ? el(
          'button',
          { class: 'back-link', type: 'button', 'aria-label': `返回${backLabel || '上一页'}`, onclick: onBack },
          [el('span', { class: 'arrow', text: '←' }), el('span', { text: backLabel || '返回' })]
        )
      : el('p', { class: 'drawer__kicker', text: kicker }),
  ]);

  const right = el('button', {
    class: 'icon-btn',
    type: 'button',
    'aria-label': '关闭',
    onclick: onClose,
  });
  right.append(closeIcon());

  return el('header', { class: 'drawer__head' }, [left, right]);
}

/** 档案章节渲染：有数据则逐章展开，无数据则保留占位结构 */
function archiveChapters(archive) {
  const chapters = archive?.chapters || [];
  if (!chapters.length) {
    return el('div', {}, [
      el('p', {
        class: 'placeholder-note',
        text: '本章正文、文物图片、图注与来源引用将以结构化字段接入数据库后显示，此处仅保留排版位置。',
      }),
    ]);
  }
  return el(
    'div',
    { class: 'archive-chapters' },
    chapters.map((chapter) =>
      el('section', { class: 'doc-block' }, [
        el('div', { class: 'doc-block__head' }, [
          el('h4', { class: 'doc-block__title', text: chapter.title || '' }),
          chapter.tag ? el('span', { class: 'doc-block__tag', text: chapter.tag }) : null,
        ]),
        el('div', { class: 'doc-block__body', text: chapter.content || '' }),
        ...(chapter.images || []).map((image) =>
          el('figure', { class: 'doc-figure' }, [image.src ? el('img', { src: image.src, alt: image.caption || '' }) : el('span', { text: image.caption || '图片' })])
        ),
        ...(chapter.sources || []).length
          ? [
              el(
                'ul',
                { class: 'doc-sources' },
                chapter.sources.map((s) =>
                  el('li', {}, [
                    s.url
                      ? el('a', { href: s.url, target: '_blank', rel: 'noreferrer', text: s.label || s.url })
                      : el('span', { text: s.label || '' }),
                  ])
                )
              ),
            ]
          : [],
      ])
    )
  );
}

/** 预留容器：图片 / 来源 */
function reservedBlocks() {
  return [
    el('section', { class: 'doc-block' }, [
      el('div', { class: 'doc-block__head' }, [
        el('h4', { class: 'doc-block__title', text: '图像与图注' }),
        el('span', { class: 'doc-block__tag', text: '待接入' }),
      ]),
      el('div', { class: 'doc-figure', text: '文物图片与图注位置' }),
    ]),
    el('section', { class: 'doc-block' }, [
      el('div', { class: 'doc-block__head' }, [
        el('h4', { class: 'doc-block__title', text: '来源引用' }),
        el('span', { class: 'doc-block__tag', text: '待接入' }),
      ]),
      el('div', { class: 'doc-block__body' }, [
        el('p', {
          class: 'placeholder-note',
          text: '数据库「展开档案」中的原始链接、馆藏机构与许可说明将在此逐条列出。',
        }),
      ]),
    ]),
  ];
}

return {drawerHead,archiveChapters,reservedBlocks};
},
"src/utils/dom.js":function(require){
/**
 * 极简 DOM 辅助：无框架、无构建步骤，直接产出 DOM 节点。
 * 后续若要迁移到 Vue/React，只需按同名组件替换渲染层，数据与状态逻辑可原样复用。
 */
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'dataset') {
      Object.assign(node.dataset, value);
    } else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

/** 关闭图标（线性） */
function closeIcon() {
  const svg = svgEl('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, [
    svgEl('path', { d: 'M3.2 3.2 12.8 12.8M12.8 3.2 3.2 12.8' }),
  ]);
  return svg;
}

return {el,clear,svgEl,closeIcon};
},
"src/components/makeupSelector.js":function(require){
const {
  makeupByCategory,
  makeupGroups,
  thumbTransform,
} = require("src/data/tangMakeups.js");
const { drawerHead } = require("src/components/drawerParts.js");
const { el } = require("src/utils/dom.js");

function thumb(option, box) {
  const t = thumbTransform(option.assetPath, box);
  const wrap = el('span', {
    class: 'opt__thumb',
    style: { width: `${box.w}px`, height: `${box.h}px` },
  });
  if (!t) {
    wrap.append(el('span', { style: { display: 'block', width: '100%', height: '100%' } }));
    return wrap;
  }
  const img = el('img', {
    src: option.assetPath,
    alt: '',
    draggable: 'false',
    loading: 'eager',
    decoding: 'async',
  });
  img.style.width = `${t.meta.w}px`;
  img.style.height = `${t.meta.h}px`;
  img.style.transform = `translate(${t.tx.toFixed(2)}px, ${t.ty.toFixed(2)}px) scale(${t.k.toFixed(4)})`;
  wrap.append(img);
  return wrap;
}

const HAIR_ACCESSORY_GROUPS = ['flower', 'comb', 'buyao', 'hairpin'];

/** 第二层：打开妆具，选择妆容 */
function renderMakeupSelector({ tool, makeup, activeGroup, isSelected, actions }) {
  const groupKey = activeGroup || (tool.groups || [])[0];
  const group = makeupGroups[groupKey];
  const options = makeupByCategory[groupKey] || [];
  const current = options.find((option) => isSelected(groupKey, option));

  const head = drawerHead({
    backLabel: '器物介绍',
    onBack: () => actions.goStage('tool-intro'),
    onClose: actions.close,
  });

  const tabs =
    (tool.groups || []).length > 1
      ? el(
          'div',
          { class: 'subgroup-tabs', role: 'tablist' },
          tool.groups.map((key) => {
            const g = makeupGroups[key];
            const selectedCount = (makeupByCategory[key] || []).filter((o) => isSelected(key, o)).length;
            return el(
              'button',
              {
                class: `subgroup-tab${key === groupKey ? ' is-on' : ''}`,
                type: 'button',
                role: 'tab',
                'aria-selected': key === groupKey ? 'true' : 'false',
                onclick: () => actions.setActiveGroup(key),
              },
              [
                el('span', { text: g.tab }),
                selectedCount ? el('span', { class: 'subgroup-tab__count', text: '·' }) : null,
              ]
            );
          })
        )
      : null;

  const rows = options.map((option) => {
    const on = Boolean(isSelected(groupKey, option));
    // 双列图谱式排版空间有限：去掉「簪钗·」这样的分组前缀，由分类标签承担
    const label = option.name;
    return el(
      'button',
      {
        class: `opt${on ? ' is-on' : ''}`,
        type: 'button',
        role: 'option',
        'aria-selected': on ? 'true' : 'false',
        'data-makeup': option.id,
        title: option.name,
        onclick: () => actions.selectMakeup(option.id),
      },
      [
        thumb(option, group.thumb),
        el('span', { class: 'opt__name', text: label }),
        el('span', { class: 'opt__mark' }),
      ]
    );
  });

  const list = el(
    'div',
    {
      class: `opt-list${group.layout === 'grid' ? ' opt-list--grid' : ''}`,
      role: 'listbox',
      'aria-label': `${group.heading}选项`,
    },
    rows
  );

  const needsHairHint = HAIR_ACCESSORY_GROUPS.includes(groupKey) && !makeup.hair;

  const currentBlock = el(
    'div',
    { class: `selector__current${current ? '' : ' is-empty'}` },
    [
      current
        ? el('span', { class: 'selector__current-name', text: current.name })
        : el('span', { class: 'selector__current-name', text: '尚未选择' }),
      current
        ? el(
            'button',
            {
              class: 'link-more',
              type: 'button',
              onclick: () => actions.openMakeupIntro(current.id),
            },
            [el('span', { text: '了解此妆' }), el('span', { text: '→' })]
          )
        : null,
    ]
  );

  const notes = [];
  if (needsHairHint) {
    notes.push(
      el('p', {
        class: 'selector__note',
        text: '尚未绾髻：请先在「梳篦」中择一款发髻，已选发饰将在绾髻后显示。',
      })
    );
  }
  if (group.mode === 'toggle') {
    notes.push(
      el('p', {
        class: 'selector__note',
        text: '此类面饰可与花钿、面靥同时施用，再点一次即可取消。',
      })
    );
  }
  if (current?.assetNote) {
    notes.push(el('p', { class: 'selector__note', text: current.assetNote }));
  }

  const body = el('div', { class: 'drawer__body' }, [
    el('div', { class: 'drawer__scroll' }, [
      el('div', { class: 'selector__head' }, [
        el('p', { class: 'drawer__kicker', text: `${tool.name} · ${group.tab}` }),
        el('h2', { class: 'title-md', style: { marginTop: '8px' }, text: group.heading }),
        el('p', { class: 'selector__lead', text: group.lead }),
      ]),
      tabs,
      list,
      currentBlock,
      ...notes,
    ]),
  ]);

  return el('div', { style: { display: 'contents' } }, [head, body]);
}

return {renderMakeupSelector};
},
"src/components/makeupIntro.js":function(require){
const { makeupGroups } = require("src/data/tangMakeups.js");
const { archiveChapters, drawerHead, reservedBlocks } = require("src/components/drawerParts.js");
const { el } = require("src/utils/dom.js");

/** 第三层：所选妆容介绍（历史正文、图像、来源均为结构化预留位） */
function renderMakeupIntro({ makeup, archive, actions }) {
  const group = makeupGroups[makeup.category];

  const head = drawerHead({
    backLabel: '妆容选择',
    onBack: () => actions.goStage('makeup-select'),
    onClose: actions.close,
  });

  const body = el('div', { class: 'drawer__body' }, [
    el('div', { class: 'drawer__scroll' }, [
      el('p', { class: 'drawer__kicker', style: { marginTop: '20px' }, text: group.archiveLabel }),
      el('h2', { class: 'title-lg makeup-intro__title', text: makeup.name }),
      el('div', { class: 'makeup-intro__ids' }, [
        el('span', { text: `妆容 ID · ${makeup.id}` }),
        el('span', { text: archive ? `档案 ID · ${archive.archiveId}` : '档案 ID · 未关联' }),
      ]),
      el('div', { class: 'rule' }),
      el('p', { class: 'lede', text: makeup.intro }),

      el('section', { class: 'doc-block' }, [
        el('div', { class: 'doc-block__head' }, [
          el('h4', { class: 'doc-block__title', text: '历史正文' }),
          el('span', { class: 'doc-block__tag', text: archive?.chapters?.length ? '已接入' : '待接入' }),
        ]),
        el('div', { class: 'doc-block__body' }, [archiveChapters(archive)]),
      ]),

      ...reservedBlocks(),

      makeup.archiveNote
        ? el('p', { class: 'selector__note', style: { marginTop: '24px' }, text: makeup.archiveNote })
        : null,
    ]),
  ]);

  return el('div', { style: { display: 'contents' } }, [head, body]);
}

return {renderMakeupIntro};
},
"src/components/mirrorPortrait.js":function(require){
const { MIRROR, PORTRAIT_CANVAS, PORTRAIT_PLACEMENT } = require("src/data/tangSceneLayout.js");
const { resolveLayers } = require("src/data/tangMakeups.js");
const { el } = require("src/utils/dom.js");

/**
 * 镜中人物：整幅 1199×1312 人物容器统一缩放后放入铜镜，
 * 再用从背景图检测出的镜面多边形遮罩限制可见范围。
 * 所有妆容、发髻、发饰图层共用同一原点，只调整整体 transform。
 */
function createMirrorPortrait() {
  const layerEls = new Map();

  const portrait = el('div', {
    class: 'portrait',
    style: {
      transform: `translate(${PORTRAIT_PLACEMENT.x - MIRROR.box.x}px, ${
        PORTRAIT_PLACEMENT.y - MIRROR.box.y
      }px) scale(${PORTRAIT_PLACEMENT.scale})`,
    },
  });

  const el_ = el(
    'div',
    {
      class: 'mirror',
      style: {
        left: `${MIRROR.box.x}px`,
        top: `${MIRROR.box.y}px`,
        width: `${MIRROR.box.width}px`,
        height: `${MIRROR.box.height}px`,
        clipPath: MIRROR.clipPath,
        webkitClipPath: MIRROR.clipPath,
      },
      'data-canvas': `${PORTRAIT_CANVAS.width}x${PORTRAIT_CANVAS.height}`,
    },
    [
      portrait,
      el('div', { class: 'mirror__sheen' }),
      el('div', { class: 'mirror__vignette' }),
    ]
  );

  function update(makeup) {
    const layers = resolveLayers(makeup);
    const seen = new Set();

    for (const layer of layers) {
      seen.add(layer.key);
      let img = layerEls.get(layer.key);
      if (!img) {
        img = el('img', {
          class: 'portrait__layer',
          alt: '',
          draggable: 'false',
          decoding: 'async',
        });
        layerEls.set(layer.key, img);
        portrait.append(img);
      }
      if (img.getAttribute('src') !== layer.src) img.setAttribute('src', layer.src);
      img.style.zIndex = String(layer.z);
      img.style.left = `${layer.x ?? 0}px`;
      img.style.top = `${layer.y ?? 0}px`;
      img.style.width = `${layer.w ?? PORTRAIT_CANVAS.width}px`;
      img.style.height = `${layer.h ?? PORTRAIT_CANVAS.height}px`;
      img.style.transformOrigin = 'center center';
      img.style.transform = layer.transform || 'none';
      img.style.clipPath = layer.clipPath || 'none';
      img.style.opacity = String(layer.opacity ?? 1);
      img.dataset.layer = layer.key;
    }

    for (const [key, img] of layerEls) {
      if (!seen.has(key)) {
        img.remove();
        layerEls.delete(key);
      }
    }
  }

  return { el: el_, update };
}

/** 预载全部人物图层，保证换妆即时、无闪白 */
function preloadLayers(paths) {
  const run = () => {
    for (const src of paths) {
      const img = new Image();
      img.src = src;
    }
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 1800 });
  else setTimeout(run, 600);
}

return {createMirrorPortrait,preloadLayers};
},
"src/components/toolHotspots.js":function(require){
const { MIRROR, SCENE } = require("src/data/tangSceneLayout.js");
const { tangTools } = require("src/data/tangTools.js");
const { el, svgEl } = require("src/utils/dom.js");

/**
 * 透明妆具热区：直接覆盖在背景实物上的 SVG 形状，
 * 默认完全透明，悬停/键盘聚焦时出现暗金色细轮廓与小型名称提示。
 */
function createToolHotspots({ onSelect, onHover }) {
  const label = el('div', { class: 'hotspot-label' });

  const svg = svgEl('svg', {
    class: 'hotspots',
    width: SCENE.width,
    height: SCENE.height,
    viewBox: `0 0 ${SCENE.width} ${SCENE.height}`,
    'aria-label': '梳妆台上的妆具',
    role: 'group',
  });

  const labels = [];

  for (const tool of tangTools) {
    tool.hotspots.forEach((hotspot, index) => {
      const common = {
        class: hotspot.shape === 'ring' ? 'hotspot hotspot--ring' : 'hotspot',
        tabindex: '0',
        role: 'button',
        'aria-label': `${tool.fullName}，打开器物介绍`,
        'data-tool': tool.id,
      };
      let shape;
      let anchor;

      if (hotspot.shape === 'ring') {
        shape = svgEl('circle', {
          ...common,
          cx: MIRROR.ring.cx,
          cy: MIRROR.ring.cy,
          r: MIRROR.ring.r,
          'stroke-width': MIRROR.ring.strokeWidth,
        });
        anchor = { x: MIRROR.ring.cx, y: MIRROR.ring.cy - MIRROR.ring.r - 16 };
      } else if (hotspot.shape === 'ellipse') {
        shape = svgEl('ellipse', {
          ...common,
          cx: hotspot.x + hotspot.w / 2,
          cy: hotspot.y + hotspot.h / 2,
          rx: hotspot.w / 2,
          ry: hotspot.h / 2,
        });
        anchor = { x: hotspot.x + hotspot.w / 2, y: hotspot.y - 10 };
      } else {
        shape = svgEl('rect', {
          ...common,
          x: hotspot.x,
          y: hotspot.y,
          width: hotspot.w,
          height: hotspot.h,
          rx: Math.min(10, hotspot.h * 0.18),
        });
        anchor = { x: hotspot.x + hotspot.w / 2, y: hotspot.y - 10 };
      }

      const showLabel = () => {
        label.textContent = hotspot.label || tool.name;
        label.style.left = `${anchor.x}px`;
        label.style.top = `${anchor.y}px`;
        label.classList.add('is-on');
        label.dataset.tool = tool.id;
        onHover?.(tool.id);
      };
      const hideLabel = () => {
        label.classList.remove('is-on');
        onHover?.(null);
      };

      shape.addEventListener('pointerenter', showLabel);
      shape.addEventListener('pointerleave', hideLabel);
      shape.addEventListener('focus', showLabel);
      shape.addEventListener('blur', hideLabel);
      shape.addEventListener('click', () => onSelect(tool.id));
      shape.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(tool.id);
          shape.blur();
        }
      });

      svg.append(shape);

      if (hotspot.shape === 'ring') {
        labels.push({ x: MIRROR.ring.cx, y: MIRROR.ring.cy + MIRROR.ring.r + 28, text: tool.name });
      } else {
        labels.push({
          x: hotspot.x + hotspot.w / 2,
          y: hotspot.y + hotspot.h / 2,
          text: tool.name,
          small: true,
        });
      }
    });
  }

  const wrap = el('div', { class: 'hotspot-layer' }, [svg, label]);
  wrap.style.position = 'absolute';
  wrap.style.inset = '0';
  wrap.style.pointerEvents = 'none';
  svg.style.pointerEvents = 'none';
  // 形状本身仍可交互
  for (const shape of svg.querySelectorAll('.hotspot')) shape.style.pointerEvents = 'all';
  for (const shape of svg.querySelectorAll('.hotspot--ring')) shape.style.pointerEvents = 'stroke';
  label.style.pointerEvents = 'none';

  /** 调试模式：显示热区名称，便于人工核对定位 */
  function showDebugLabels(on) {
    for (const node of wrap.querySelectorAll('.debug-label')) node.remove();
    if (!on) return;
    for (const item of labels) {
      wrap.append(
        el('div', {
          class: 'debug-label',
          style: { left: `${item.x}px`, top: `${item.y}px` },
          text: item.text,
        })
      );
    }
    wrap.append(
      el('div', {
        class: 'debug-label',
        style: {
          left: `${MIRROR.box.x + MIRROR.box.width / 2}px`,
          top: `${MIRROR.box.y - 18}px`,
          color: '#c22',
        },
        text: '镜面遮罩',
      })
    );
  }

  return { el: wrap, showDebugLabels };
}

return {createToolHotspots};
}
};
const cache={}; function require(id){return cache[id]||(cache[id]=modules[id](require));}
require("src/main.js");
})();

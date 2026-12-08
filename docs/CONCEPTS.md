# 概念笔记

这份笔记写给会一点 HTML/CSS 的设计师，解释本工具用到的网页概念。每条都有四部分：

- **是什么**：用大白话讲清楚，能类比 After Effects（AE）的地方就类比。
- **为什么这样做**：本工具为什么选这种做法，以及放弃了哪种做法。
- **最小示例**：一段不超过 15 行的代码，可以粘进一个空白 HTML 文件里试。
- **在本项目哪里**：对应的文件和函数。

每个里程碑结束时，新条目会追加在末尾。按步骤动手做一遍示例页面，见 [USER_GUIDE.md](USER_GUIDE.md)。

---

## S2

### 1. 分区就是一个 `<section>` 容器

**是什么**
网页从上往下由一块块"分区"拼成，每块是一个 `<section>` 标签，像 AE 里一个个首尾相接的预合成（precomp）。分区里的元素（圆、文字、图片）都放在分区自己的坐标系里，所以整块上下移动时，里面的东西一起走。

**为什么这样做**
- **好处：** 每个分区可以单独设置高度、背景，以及要不要"固定"。调整分区顺序也只是换一下标签的先后。
- **放弃的做法：** 把所有元素都放进一张无限长的画布、用整页坐标定位。那样插入一个分区，下面所有元素的坐标都得跟着改。

**最小示例**
```html
<section style="height:100vh; background:#F4F1EA; position:relative">
  <div style="position:absolute; left:100px; top:200px">第一屏</div>
</section>
<section style="height:200vh; background:#D9D4C7; position:relative">
  <div style="position:absolute; left:100px; top:200px">第二块，两屏高</div>
</section>
```

**在本项目哪里**
- `packages/engine/src/render/pageView.ts`：`createPageView` 里的 `sectionFor()` 创建 `<section class="mg-section">`，`renderSection()` 设置高度和背景。
- `packages/schema/src/section.ts`：`SectionSchema` 定义分区的数据。

---

### 2. 一屏 = 一个视口高度（vh），舞台等比缩放

**是什么**
- `100vh` 等于浏览器窗口的高度。本工具把"一屏"定义成 1440 × 900 的设计稿，显示时整体等比缩放，塞进窗口（类似 AE 里把合成"适合窗口"）。
- 分区的高度以"屏"为单位，比如 2 屏就是 `2 × 100vh`。

**为什么这样做**
- **好处：** 页面上所有高度都是"屏"的整数倍，所以"滚到第几屏"这个位置在任何窗口大小下都成立。按 Tab 在编辑和预览之间切换时，画布大小会变，但停在第几屏不会变。
- **放弃的做法：** 用固定像素的页面高度。窗口一变，滚动位置就对不上了。

**最小示例**
```html
<section style="height:100vh; overflow:hidden">
  <div id="stage" style="width:1440px; height:900px; transform-origin:0 0">
    设计稿永远按 1440×900 来摆
  </div>
</section>
<script>
  // 宽和高哪个先碰到窗口边就按哪个缩（"contain"）
  const fit = () => stage.style.transform = `scale(${Math.min(innerWidth / 1440, innerHeight / 900)})`;
  fit(); addEventListener('resize', fit);
</script>
```
（本项目把算出的缩放比写进 CSS 变量 `--mg-s`，并让舞台在窗口里居中。）

**在本项目哪里**
- `packages/engine/src/render/layout.ts`：`computeLayout()` 算缩放比和一屏的像素高度。
- `packages/engine/src/render/pageView.ts`：`setViewport()` 写入 `--mg-vh` 和 `--mg-s`。
- `apps/editor/src/components/Canvas/canvasGeom.ts`：`setMode()` 和 `restorePendingScroll()` 按"屏"保存、恢复滚动位置。

---

### 3. 用 `position: sticky` 固定（外层包裹 + 内层舞台）

**是什么**
- "固定"（pin）指的是：页面继续往下滚，这个分区却停在窗口里不动，像被钉住了。
- 做法是两层结构：
  - **外层** `<section>` 很高，等于 1 屏加上要固定的屏数。比如固定 2 屏，外层就是 3 屏高。
  - **内层** 舞台只有 1 屏高，设成 `position: sticky; top: 0`。外层还没滚完时，内层就贴在窗口顶部不走。
- AE 类比：外层的高度相当于这一段的时长，内层舞台是一个固定在画面里的合成。

**为什么这样做**
- **好处：** sticky 是浏览器自带的 CSS，不用 JavaScript，滚动非常稳。编辑模式和预览模式的排版完全一样，所以按 Tab 切换时，固定段里的位置也不会跳。
- **放弃的做法：** 用 GSAP ScrollTrigger 自带的 pin。它会在运行时插入占位元素、改元素的 `position`，编辑器的选框和吸附就得追着这些变化跑。

**最小示例**
```html
<section style="height:300vh; background:#F4F1EA">          <!-- 外层：1 + 2 屏 -->
  <div style="position:sticky; top:0; height:100vh">           <!-- 内层：1 屏 -->
    <h1>我会停在这里 2 屏那么久</h1>
  </div>
</section>
<section style="height:100vh; background:#111; color:#fff">下一块</section>
```
注意：外层和窗口之间的父元素不能有 `overflow: hidden`，否则 sticky 会失效。

**在本项目哪里**
- `packages/engine/src/render/pageView.ts`：`renderSection()` 设外层高度（`sectionScreens`）和内层高度（`stageScreens`），并切换 `mg-frame--pinned` 类。
- `packages/engine/src/render/layout.ts`：`PAGE_CSS` 里的 `.mg-frame--pinned { position: sticky; top: 0; }`。
- `packages/schema/src/page.ts`：`stageScreens()`、`sectionScreens()`。

---

### 4. "滚动距离就是时间线"，以及固定时长

**是什么**
- 在 AE 里，动画沿着时间走。在滚动网页里，动画沿着滚动距离走：往下滚 1 屏，相当于时间线往前走了 1 格。往上滚，就是倒放。
- 所以"固定 2 屏"就相当于给这一段 2 屏长的时长，里面的动画都在这 2 屏的滚动里播完。
- 本工具里，一个移动的起点和终点（`from` / `to`）都用"屏"做单位。0 指的是"分区顶部碰到窗口顶部"的那一刻，负数是分区还在往上滚进来的时候。

**为什么这样做**
- **好处：** 访客自己控制节奏，滚得快动画就快，停下来动画也停。右侧的滚动标尺（scroll ruler）就是这条时间线，长条就是 AE 里的图层时长条。
- **放弃的做法：** 用秒做单位的时间线。访客往回滚的时候，秒数没有意义。

**最小示例**
```html
<div style="height:300vh"><div id="dot" style="position:sticky; top:40vh">●</div></div>
<script>
  addEventListener('scroll', () => {
    const t = Math.min(1, scrollY / (2 * innerHeight)); // 0 → 1，滚 2 屏走完
    dot.style.transform = `translateX(${t * 600}px)`;     // 进度直接变成位置
  });
</script>
```

**在本项目哪里**
- `packages/schema/src/page.ts`：`pageMap()` 算出每个分区从第几屏开始、整页共几屏。
- `packages/schema/src/behavior.ts`：`MoveSchema` 的 `from` / `to`。
- `apps/editor/src/components/Ruler/ScrollRuler.tsx`：`ScrollRuler` 把整页画成一条竖向时间线。

---

### 5. Scrub（拖动播放头）

**是什么**
- scrub 指动画的进度直接跟着滚动条走，就像在 AE 里拖播放头：往前拖往前播，往回拖往回播，不拖就停。
- 和它相对的是"触发后自己播完"的动画（见第 7 条"进入时出现"）。
- GSAP 里，给动画加上 `scrollTrigger: { scrub: true }` 就是 scrub。`scrub: 0.4` 表示进度会用 0.4 秒追上滚动条，滚动显得更柔和。

**为什么这样做**
- **好处：** 往上滚时自动倒放，不用另外写"倒回去"的逻辑。三个橙球往回滚会重新散开，就是因为这一点。
- **放弃的做法：** 自己监听 `scroll` 事件算进度。缓动、追赶、窗口尺寸变化后重算，这些都得自己写。

**最小示例**
```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>
<div style="height:300vh"><div id="ball" style="position:sticky; top:40vh; width:80px; height:80px; border-radius:50%; background:#FF5A1F"></div></div>
<script>
  gsap.registerPlugin(ScrollTrigger);
  gsap.to('#ball', { x: 600, ease: 'none',
    scrollTrigger: { start: 0, end: () => innerHeight * 2, scrub: 0.4 } });
</script>
```

**在本项目哪里**
- `packages/engine/src/player/scrollPlayer.ts`：`createScrollPlayer()` 里"Move while scrolling"那一段，`gsap.to(proxy, { t: 1, scrollTrigger: { start, end, scrub } })`。追赶时间是手感时长 × `SCRUB_LAG`（0.5）。

---

### 6. 为什么用 `transform` 而不是 `left` / `top`

**是什么**
- 两种方式都能挪动元素：
  - 改 `left` / `top`：浏览器要重新排版（layout），算一遍"谁挤到谁"，再重画。
  - 改 `transform: translate() scale() rotate()`：只是把已经画好的图层挪一挪、缩一缩，交给显卡合成，不需要重新排版。
- AE 类比：`transform` 就像改图层的变换属性，`left` / `top` 像改了合成本身的布局。

**为什么这样做**
- **好处：** 滚动时每秒要更新约 60 次，用 `transform` 才流畅。
- **规则：** 元素平时摆在哪（终点姿态）用 `left` / `top`，这个位置不会随滚动变。所有动画（出现、移动、视差）都只改 `transform`。
- **同一个元素叠多种效果：** 本项目先把三种效果的数值合成一个 `transform`，再一次性写进去，所以它们不会互相覆盖。
- **放弃的做法：** 动画直接改 `left` / `top`。会卡顿，而且会和编辑器里保存的位置混在一起。

**最小示例**
```html
<div id="a" style="position:absolute; left:100px; top:100px; width:80px; height:80px; background:#FF5A1F"></div>
<script>
  let t = 0;
  (function loop() {
    t += 0.02;
    a.style.transform = `translate(${Math.sin(t) * 200}px, 0) rotate(${t * 40}deg)`; // 不改 left/top
    requestAnimationFrame(loop);
  })();
</script>
```

**在本项目哪里**
- `packages/engine/src/motion/compose.ts`：`composeVisual()` 把"移动进度、出现进度、视差偏移"合成一个 transform 字符串，`applyMotion()` 写进元素。
- `packages/engine/src/render/styles.ts`：`applyBox()` 用 `left` / `top` 写静态位置。

---

### 7. 进入视口时出现（appear on enter）

**是什么**
- 元素滚进窗口的那一刻，播放一段短动画，比如淡入、上浮、弹出、放大。和 scrub 不同，它一旦触发就按秒自己播完，不受滚动速度影响。像 AE 里给图层加一个入场预设，开始的时刻由滚动决定。
- 本工具的规则：
  - 元素顶边越过窗口 90% 高度的位置时开始播。
  - 元素重新滚回窗口下方后会重置，下次进来再播一遍。

**为什么这样做**
- **好处：** 入场动画的节奏应该稳定，不该因为访客滚得快就被"拖"完。
- **放弃的做法：** 把入场也做成 scrub。滚得慢时，元素会半透明地停在那里，看起来像坏了。

**最小示例**
```html
<style>.card { opacity:0; transform:translateY(80px); transition:all .8s ease-out; }
       .card.in { opacity:1; transform:none; }</style>
<div style="height:120vh"></div>
<div class="card">我滚进来时会浮上来</div>
<script>
  new IntersectionObserver(([e]) => e.isIntersecting && e.target.classList.add('in'))
    .observe(document.querySelector('.card'));
</script>
```
（本项目用的是 ScrollTrigger 的 `onEnter` / `onLeaveBack`，道理一样。）

**在本项目哪里**
- `packages/engine/src/player/scrollPlayer.ts`：
  - `appearStart()` 算出开始播放的滚动位置，`APPEAR_LINE = 0.9`（定义在 `player/positions.ts`）。
  - `play()` 和 `reset()` 负责播放和重置。
- `packages/engine/src/motion/compose.ts`：`composeVisual()` 里的 `fade` / `rise` / `pop` / `scale` 四种出现方式。

---

### 8. 错开（stagger）

**是什么**
同一时刻进入窗口的一组元素，不是同时出现，而是一个接一个，每个比前一个晚一点点（本工具是 0.12 秒）。这就像 AE 里把一排图层按顺序往后错开几帧（Sequence Layers）。

**为什么这样做**
- **好处：** 六张卡片同时弹出会显得生硬，错开以后就有了节奏。
- **怎么排顺序：** ScrollTrigger 的 `batch()` 会把"差不多同时进入"的元素收成一批，本项目再按从上到下、从左到右排好顺序依次播放。
- **放弃的做法：** 给每个元素手动设延迟。挪动卡片、加删卡片之后，延迟都得重新调。

**最小示例**
```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>
<div style="height:110vh"></div>
<div class="c">1</div><div class="c">2</div><div class="c">3</div>
<script>
  gsap.registerPlugin(ScrollTrigger);
  gsap.set('.c', { opacity: 0, scale: 0.3 });
  ScrollTrigger.batch('.c', { onEnter: (els) =>
    gsap.to(els, { opacity: 1, scale: 1, stagger: 0.12, ease: 'back.out(1.7)' }) });
</script>
```

**在本项目哪里**
- `packages/engine/src/player/scrollPlayer.ts`：`createScrollPlayer()` 里对每个分区调用 `ScrollTrigger.batch(...)`，每个元素的延迟是 `k * STAGGER`。
- 面板上的 "Stagger with others" 勾选框在 `apps/editor/src/components/Panel/ScrollFields.tsx` 里。

---

### 9. 视差（parallax）

**是什么**
- 不同元素以不同速度跟着页面走，制造前后景的纵深感。
  - 速度 1×：和页面一起走。
  - 小于 1×：慢一点，显得远。
  - 大于 1×：快一点，显得近。
- 像 AE 里 3D 摄像机平移时，远处图层移动得少、近处图层移动得多。
- 本工具的算法：元素偏移 =（速度 − 1）×（元素离窗口中线的距离）。元素在窗口正中时偏移为 0，所以编辑时摆的位置就是它经过屏幕中央时的位置。

**为什么这样做**
- **好处：** 以窗口中线为基准，设计稿上看到的构图在页面中段一定成立，不会因为视差跑偏。
- **放弃的做法：** 以页面顶部为基准。越往下的元素累积的偏移越大，最后会跑出它所在的分区。

**最小示例**
```html
<div style="height:300vh; position:relative">
  <div id="far" style="position:sticky; top:50vh">远处（0.5×）</div>
</div>
<script>
  addEventListener('scroll', () => {
    const y = far.getBoundingClientRect().top + far.offsetHeight / 2;  // 离窗口顶部
    far.style.transform = `translateY(${(0.5 - 1) * (y - innerHeight / 2)}px)`;
  });
</script>
```
（示例只为说明公式。本项目用的是"不含视差时"的位置，所以不会越算越偏。）

**在本项目哪里**
- `packages/engine/src/player/scrollPlayer.ts`：`createScrollPlayer()` 里 "Parallax" 那段的 `update()`。
- 面板上的 Speed 滑块在 `apps/editor/src/components/Panel/ScrollFields.tsx` 里。

---

### 10. 缓动（easing）和手感预设（Feel）

**是什么**
- 缓动决定动画"怎么快、怎么慢"，就是 AE 图表编辑器里的速度曲线：
  - `linear`：匀速。
  - `power2.out`：开头快、结尾慢慢停，类似 Easy Ease In。
  - `back.out`：冲过头再弹回来。
  - `power3.inOut`：两头慢中间快，显得沉。
- 本工具把"时长 + 缓动"打包成四种手感：

  | 手感 | 时长 | 缓动 |
  |------|------|------|
  | Smooth（顺滑） | 0.8s | `power2.out` |
  | Snappy（干脆） | 0.4s | `power4.out` |
  | Bouncy（弹） | 0.9s | `back.out(1.7)` |
  | Heavy（沉） | 1.4s | `power3.inOut` |

- 打开 Advanced 可以手调时长和缓动，调过以后手感会变成 Custom。

**为什么这样做**
- **好处：** 大多数时候设计师想的是"要弹一点"，而不是"三次贝塞尔 0.34, 1.56…"。预设在前，数字藏在后面。
- **对出现动画：** 时长就是播放时长，缓动就是播放曲线。
- **对滚动移动（scrub）：** 缓动作用在滚动进度上，时长的一半变成"追赶滚动条"的时间，所以 Heavy 会拖得更久、显得更沉。

**最小示例**
```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<div id="a" style="width:60px;height:60px;background:#FF5A1F;border-radius:50%"></div>
<div id="b" style="width:60px;height:60px;background:#111;border-radius:50%"></div>
<script>
  gsap.to('#a', { x: 400, duration: 0.8, ease: 'power2.out' });   // Smooth
  gsap.to('#b', { x: 400, duration: 0.9, ease: 'back.out(1.7)' }); // Bouncy：冲过头再回来
</script>
```

**在本项目哪里**
- `packages/schema/src/motion.ts`：`FEEL_PRESETS`（四种手感）、`EASES`（Advanced 里可选的缓动）。`behavior.ts`：`FeelSchema`。
- `apps/editor/src/components/Panel/ScrollFields.tsx`：Feel 下拉框和 Advanced。
- `packages/engine/src/player/scrollPlayer.ts`：`play()` 用手感播出现动画；移动段用 `ease` 和 `SCRUB_LAG`。

---

### 11. 减少动态效果（prefers-reduced-motion）

**是什么**
有些人看到大幅度的移动、缩放会头晕，他们会在系统设置里打开"减少动态效果"。网页可以用 CSS 或 JS 读到这个设置，然后收敛动画。

**为什么这样做**
- **本工具的规则：**
  - 出现动画一律改成淡入。
  - 滚动移动只保留透明度和颜色的变化，不再位移、缩放、旋转。
  - 视差关闭。
  - 固定（sticky）照常，因为它不是动画。
- **好处：** 内容和信息层次都还在，只是不晃。
- **放弃的做法：** 直接关掉所有效果。那样"标题切换"这种靠淡入淡出表达的内容就丢了。

**最小示例**
```html
<style>
  .rise { animation: rise .8s ease-out both; }
  @keyframes rise { from { opacity:0; transform:translateY(80px) } }
  @media (prefers-reduced-motion: reduce) {
    .rise { animation-name: fade; }
    @keyframes fade { from { opacity:0 } }
  }
</style>
<h1 class="rise">Hello</h1>
```

**在本项目哪里**
- `packages/engine/src/player/scrollPlayer.ts`：`prefersReducedMotion()` 读取系统设置。
- `packages/engine/src/motion/compose.ts`：`composeVisual(el, state, reduced)` 里 `reduced` 为真时的分支。

---

## S3

### 12. 单文件导出：把一切塞进一个 HTML

**是什么**
导出的页面只有一个 `.html` 文件，里面装着三样东西：页面的样式（`<style>`）、页面数据（一段 JSON），和让它动起来的程序（引擎 + GSAP）。图片在数据里已经是 data URL（把图片本身编码成一长串文字），所以也在文件里。就像 AE 里"收集文件"之后再把整个文件夹压成一个文件：拿到哪台电脑、断不断网、双击打开都一样。

**为什么这样做**
- **好处：**
  - 发给别人只需要一个文件，不会出现"图片丢了""脚本没加载"的情况。
  - 双击用 `file://` 打开也能跑。浏览器不允许 `file://` 页面去加载旁边的脚本模块，内联就没有这个问题。
  - 编辑器的预览和导出文件用的是同一套引擎代码，所以滚起来一模一样。
- **放弃的做法：**
  - 从 CDN 引用 GSAP：断网就坏，而且依赖别人的服务器一直在。
  - 导出成"HTML + js 文件夹 + 图片文件夹"：容易漏传，双击打开时模块脚本还会被浏览器拦下。
- **数据为什么放在 `<script type="application/json">` 里：** 浏览器不会执行它，程序用 `JSON.parse` 读出来。里面所有的 `<` 都写成 `<`，这样文字内容里就算有 `</script>`，也不会提前把标签关掉。

**最小示例**
```html
<!doctype html>
<style>.ball { width:100px; height:100px; border-radius:50%; background:#FF5A1F; }</style>
<body>
<script type="application/json" id="data">{"balls":3}</script>
<script>
  // 读数据，再用数据画页面（导出文件里这一步由引擎完成）
  const data = JSON.parse(document.getElementById('data').textContent);
  for (let i = 0; i < data.balls; i++) {
    document.body.appendChild(Object.assign(document.createElement('div'), { className: 'ball' }));
  }
</script>
</body>
```

**在本项目哪里**
- `packages/engine/src/export/html.ts`：`buildExportHtml()` 拼出整个文件；`jsonForScript()` 处理 `<`。
- `packages/engine/src/export/runtime.ts`：导出文件里的程序入口：读数据、画页面、启动滚动播放器、窗口大小变化时重新适配。
- `apps/editor/build/pageRuntime.ts`：用 Vite 把引擎和 GSAP 打包成一段压缩过的普通脚本（IIFE 格式），交给编辑器。
- `apps/editor/src/lib/exportPage.ts`：Export 按钮，生成文件并下载。
- `apps/editor/scripts/export-sample.mjs`：用同一条路径生成 `samples/three-orange-balls.html`。

---

### 13. 打包与"摇树"：为什么导出文件里没有校验代码

**是什么**
打包工具（这里是 Vite）从入口文件出发，顺着 `import` 把用到的代码收集成一个文件。"摇树"（tree-shaking）是指把没用到的代码摇掉，像整理 AE 工程时"删除未使用的素材"。

**为什么这样做**
- **问题：** 编辑器打开项目时要用 zod 校验数据，zod 不小。导出的页面只需要播放，不需要校验。
- **做法：**
  - 播放要用的常量和小函数（页面尺寸、`pageMap`、缓动名称）放进不依赖 zod 的文件：`page.ts`、`motion.ts`。
  - `packages/schema/package.json` 写上 `"sideEffects": false`，告诉打包工具"这个包里的文件，没被用到就可以整个丢掉"。
- **结果：** 导出文件从 213 KB 降到 130 KB（gzip 后约 49 KB），其中绝大部分是 GSAP。
- **放弃的做法：** 为导出单独再写一份播放器。两份代码迟早会不一致，"导出和预览一模一样"就保证不了。

**最小示例**
```js
// shapes.js
export const area = (r) => Math.PI * r * r;   // 被用到 → 留下
export const huge = buildBigTable();          // 没人用，但它在模块顶层"做了事"，
                                              // 打包工具不敢删，除非声明 sideEffects: false
// main.js
import { area } from './shapes.js';
console.log(area(2));
```

**在本项目哪里**
- `packages/schema/src/page.ts`、`packages/schema/src/motion.ts`：不依赖 zod 的部分。
- `packages/schema/package.json`：`"sideEffects": false`。

---

### 14. 触发点与反向：Fade out after

**是什么**
"Fade out after"在滚动的某一点放一个"开关"：页面往下滚过这一点，元素淡出；往回滚到这一点上方，元素淡入回来。ScrollTrigger 给每个触发点四个回调：`onEnter`（往下经过起点）、`onLeave`（往下经过终点）、`onEnterBack`（往上回到终点）、`onLeaveBack`（往上回到起点之上）。我们只用第一个和最后一个。
它和"Move while scrolling"不一样：移动是 scrub，滚多少走多少；淡出是到点触发，按手感（Feel）的时长自己播完，像 AE 里在某一帧放一个"播放一段预设动画"的标记。

**为什么这样做**
- **好处：** 标题切换时，旧标题在编辑模式里还是正常可见的，可以直接选中、改字。
- **放弃的做法：** 用"Move while scrolling"把旧标题的结束姿态设成透明度 0。那样它在编辑模式里看不见（编辑模式显示的是结束姿态），没法改。
- **位置怎么量：** 和移动的 From / To 一样，单位是屏，0 是分区顶部碰到窗口顶部的时刻。所以在"固定 2 屏"的分区里写 1，就是固定段正中间。

**最小示例**
```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>
<div style="height:300vh"><h2 id="t" style="position:sticky;top:40vh">Three on their own.</h2></div>
<script>
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.create({
    start: () => innerHeight,          // 往下滚过一屏
    onEnter:     () => gsap.to('#t', { opacity: 0, duration: 0.8 }),
    onLeaveBack: () => gsap.to('#t', { opacity: 1, duration: 0.8 }),
  });
</script>
```

**在本项目哪里**
- `packages/schema/src/behavior.ts`：`AppearSchema` 的 `fadeOut`。
- `packages/engine/src/player/scrollPlayer.ts`：`fadeTo()` 和对应的 `ScrollTrigger.create`。打开时如果已经滚过了这一点，元素直接就是淡出后的样子，不会先显示再淡出。
- `packages/engine/src/motion/compose.ts`：`MotionState.out`，在最后乘到透明度上。
- `apps/editor/src/model/behavior.ts`：`defaultFadeOut()` 给出默认位置（固定分区取一半）。

---

### 15. 为什么滚动移动不提供 Bouncy

**是什么**
Bouncy 用的缓动是 `back.out`：先冲过头，再弹回终点，像 AE 里把贝塞尔手柄拉出 100% 以外。

**为什么这样做**
- **出现动画是按时间播的：** 冲过头再弹回来，一眨眼就结束，很自然。
- **滚动移动是 scrub：** 位置完全跟着滚动条。如果缓动冲过头，元素会停在"冲过头"的位置，直到用户继续滚才弹回来；停在两者之间时，它就卡在一个错的位置上。
- **所以：**
  - 元素开了"Move while scrolling"，Feel 里就不提供 Bouncy，Advanced 里也不提供会冲过头的缓动。
  - 打开 Move 时如果原来是 Bouncy，会自动换成 Smooth。
  - 万一数据里还是这类缓动（比如手改过文件），播放器也会换成 `power2.out`。

**最小示例**
```js
// 0 → 1 的进度，用 back.out 映射后会超过 1：
const ease = gsap.parseEase('back.out(1.7)');
console.log(ease(0.6).toFixed(2));   // 1.10：已经越过终点
console.log(ease(1));                // 1：最后才回到终点
// 按时间播：这一段转瞬即逝。跟着滚动走：用户停在 60% 时，元素就停在终点之外。
```

**在本项目哪里**
- `packages/schema/src/motion.ts`：`OVERSHOOT_EASES`、`MOVE_FEELS`、`scrubEase()`。
- `apps/editor/src/components/Panel/ScrollFields.tsx`：按是否在移动来决定提供哪些 Feel 和缓动。
- `apps/editor/src/store/actions.ts`：`setMoving()` 把 Bouncy 换成 Smooth。

---

### 16. 运动路径：半透明的起始姿态 + 虚线箭头

**是什么**
选中一个会移动的元素时，画布上同时画出：
- 它的起始姿态：一个半透明的"幽灵"，外面一圈虚线框；
- 它的结束姿态：元素本身；
- 两者中心之间的一条虚线，箭头指向结束姿态。

这就是 AE 的运动路径：一眼看出"从哪来、到哪去"。点一下幽灵，就进入"设置起始姿态"，直接拖它、缩放它、转它。

**为什么这样做**
- **幽灵由引擎画**（页面里一个真正的元素副本），所以颜色、圆角、文字和真实效果完全一样。它不带元素 id，也不响应鼠标，不会被误选。
- **虚线框和箭头由编辑器的覆盖层画**，可以点击，也不会被导出。
- **幽灵的透明度固定 35%：** 起始透明度是 0 的元素（比如淡入的标题）也看得见。
- **放弃的做法：** 只在"设置起始姿态"模式里才显示起点。那样不点进去就不知道元素会怎么动。

**最小示例**
```html
<svg width="400" height="200">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill="#ffb020"/>
    </marker>
  </defs>
  <circle cx="60" cy="140" r="40" fill="#FF5A1F" opacity="0.35"/>   <!-- 起点幽灵 -->
  <circle cx="320" cy="60" r="40" fill="#FF5A1F"/>                  <!-- 终点 -->
  <line x1="60" y1="140" x2="320" y2="60" stroke="#ffb020" stroke-dasharray="5 4" marker-end="url(#arrow)"/>
</svg>
```

**在本项目哪里**
- `packages/engine/src/render/pageView.ts`：`RenderOptions.ghostIds`、`ghostFor()`、`GHOST_OPACITY`。
- `apps/editor/src/components/Canvas/Overlay.tsx`：`MotionPaths`（虚线框、SVG 箭头、点击幽灵进入起始姿态）。
- `apps/editor/src/components/Canvas/Canvas.tsx`：编辑模式下把选中的元素传给 `ghostIds`。

---

### 17. 调试标记（G：参考线）

**是什么**
GSAP 的 ScrollTrigger 有一个 `markers: true` 选项，会在页面上画出"从这里开始""到这里结束"的线，方便看清动画在哪段滚动里发生。本工具在预览里按 G 得到类似的东西：
- 每个分区开始的位置画一条绿线，写着它从第几屏开始、固定几屏；
- 固定的分区在"松开"的位置再画一条红色虚线；
- 右侧浮出滚动标尺（只读，点一下仍然可以跳过去）。

线跟着页面一起滚，碰到窗口顶部的那一刻，就是那段滚动开始的时刻。

**为什么这样做**
- **默认隐藏：** 预览就是访客看到的样子，参考线只在你需要时出现。
- **标尺浮在页面上，不挤占宽度：** 页面不会因为打开参考线而重新缩放、跳位置。
- **放弃的做法：** 直接打开 ScrollTrigger 自带的 markers。它画的是每个触发器的线，一个复杂页面会有几十条，而且是给开发者看的术语。

**最小示例**
```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>
<div style="height:100vh"></div>
<div id="box" style="height:100vh;background:#FF5A1F"></div>
<div style="height:100vh"></div>
<script>
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.create({ trigger: '#box', start: 'top top', end: 'bottom top', markers: true });
</script>
```

**在本项目哪里**
- `apps/editor/src/components/Canvas/PreviewGuides.tsx`：分区线和"松开"线。
- `apps/editor/src/components/Ruler/ScrollRuler.tsx`：`readOnly` 模式。
- `apps/editor/src/hooks/useShortcuts.ts`：预览里的 G 键；`uiStore.previewGuides`。

---

### 18. 页面顺序就是数据顺序：拖动标尺重排分区

**是什么**
页面上分区从上到下的顺序，就是数据里 `sections` 数组的顺序，也是 HTML 里 `<section>` 标签的先后。在滚动标尺上拖动分区名字，就是把它从数组里拿出来、插到别的位置，像在 AE 或 Figma 的图层面板里拖动图层。

**为什么这样做**
- **移动的时间不用跟着改：** 每个移动的 From / To 都是相对自己分区的（"分区顶部到达窗口顶部"算 0），分区挪到哪里，它的动画就跟到哪里。
- **一次拖动就是一步撤销。**
- **页面元素不用重建：** 引擎对已有的 `<section>` 调用 `appendChild` 只是换位置，里面的内容原样保留。
- **放弃的做法：** 只保留面板里的 ↑ ↓ 按钮（现在仍然可以用）。分区一多，一格一格挪太慢，也看不出它会落在哪。

**最小示例**
```html
<section id="a">A</section><section id="b">B</section><section id="c">C</section>
<script>
  // 把 A 挪到最后：appendChild 一个已经在页面里的节点 = 移动它，不是复制
  document.body.appendChild(document.getElementById('a'));
  // 现在的顺序：B, C, A
</script>
```

**在本项目哪里**
- `apps/editor/src/components/Ruler/ScrollRuler.tsx`：`onNameDown()` 根据鼠标位置算出插入点，拖动时画一条插入线。
- `apps/editor/src/store/actions.ts`：`reorderSection()`。
- `packages/engine/src/render/pageView.ts`：`reorder()` 按新顺序摆放 `<section>`。

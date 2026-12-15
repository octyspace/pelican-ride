<div align="center">
  <img src="assets/banner.webp" alt="PELICAN//RIDER 2077 — 鹈鹕超频 · 3D 鹈鹕骑自行车未来科技版" width="100%" />

  # PELICAN//RIDER 2077 · 鹈鹕超频

  **3D 鹈鹕骑自行车 · 未来科技版**<br/>
  一只拒绝迁徙的鹈鹕，把喉囊接上聚变核心，骑着光轮穿过 2077 年的赤道环线。

  [![Live Demo](https://img.shields.io/badge/LIVE_DEMO-octyspace.github.io%2Fpelican--ride-ff6a1f?style=for-the-badge&labelColor=0b1118)](https://octyspace.github.io/pelican-ride/)
  [![Built with ZCode](https://img.shields.io/badge/BUILT_WITH-ZCODE-ff6a1f?style=for-the-badge&labelColor=0b1118)](#开发阵容--built-with)
  [![Model](https://img.shields.io/badge/MODEL-DeepSeek--V4.1--Flash--1214-5ff2d6?style=for-the-badge&labelColor=0b1118)](#开发阵容--built-with)
  [![Three.js](https://img.shields.io/badge/THREE.JS-r187-0b1118?style=for-the-badge&labelColor=0b1118)](#它是怎么跑起来的)
  [![Single File](https://img.shields.io/badge/SINGLE_FILE-733_KB-0b1118?style=for-the-badge&labelColor=0b1118)](#它是怎么跑起来的)

  **纯 Three.js 程序化建模 · 零外部模型 / 贴图 / 字体 · 单文件离线运行 · 实时辉光与反射路面 · 完整 HUD 遥测与氮气循环**

  [在线体验](https://octyspace.github.io/pelican-ride/) · [高能动图](#高能动图) · [画面截图](#画面截图) · [操作方式](#操作方式) · [开发阵容](#开发阵容--built-with) · [技术实现](#它是怎么跑起来的)
</div>

---

## 高能动图

![氮气加速 HYPERDRIVE — 速度 111 → 269 km/h，HUD 切换到 HYPER 状态](assets/boost.gif)

`assets/boost.gif` — 轻点氮气：聚变核心从 100% 掉到 60% 左右，速度 111 → 269 km/h，HUD 切到 `HYPER`，运动残影、速度线、FOV 推进和喉囊开合同时发生。

![自由环绕、侧掠、追尾、主视角四机位巡游（动态 WebP）](assets/orbit.webp)

`assets/orbit.webp` — 7.5 秒动态图：自由环绕 → 侧掠 → 追尾 → 主视角。若你的客户端不播放动态 WebP，可以看 [orbit.mp4](assets/orbit.mp4)（3.0 MB）；[boost.mp4](assets/boost.mp4)（1.7 MB）是单独的氮气片段。

> 以上动图由页面内置的确定性逐帧捕获接口渲染（20 / 16 fps），不是屏幕录制，每一帧的相机、粒子、氮气曲线和 HUD 数值都精确可控。

## 画面截图

| 侧掠机位 | 追尾机位 |
| --- | --- |
| ![侧掠机位](assets/side.webp) | ![追尾机位](assets/chase.webp) |
| **自由视角 · 后侧 3/4** | **氮气加速 · HYPER** |
| ![自由视角](assets/orbit-still.webp) | ![氮气加速](assets/boost-still.webp) |

<p align="center">
  <img src="assets/mobile.webp" alt="手机竖屏 390×844" width="300" />
  <br/>
  <sub>移动端 390×844：机位切换、速度滑块与氮气按钮全部可触控</sub>
</p>

## 核心特性

- **程序化鹈鹕** — 巨型橙色喙与钩状喙尖、半透明聚变喉囊（内含发光核心，会随踏频呼吸、在氮气时张开）、AR 单目镜与传感臂、后掠冠羽与天线、白色覆羽 / 深色飞羽分层排列并随风扇动；双腿使用两段骨骼 IK 紧跟曲柄做真实踩踏。
- **光轮自行车** — 发光轮圈、轮毂与胎纹、破风车架、聚变电池组、能量管线、矢量尾焰喷口与 `07` 号牌。
- **霓虹环线世界** — 实时镜面反射路面与动态网格 / 车道线 / 加速波、全息环门隧道（靠近镜头时整座环门平滑溶解，不会穿帮遮挡）、程序化天际线与全息广告牌、路灯、速度线、尘埃与环状行星。
- **HUD 驾驶舱** — 速度、踏频、功率、档位、聚变核心电量、扭矩曲线和里程全部由实时状态推导；档位与功率随氮气联动，不是静态贴图。
- **氮气循环** — 按住按钮或 `空格` 持续喷射；轻点触发 1.5 秒爆发。聚变核心消耗后自动回充，空核心进入冷却。
- **完整交互** — 4 个机位、拖拽环绕（带惯性）、滚轮 / 双指缩放、双击复位、巡航速度滑块、暂停、程序化引擎声场（纯 Web Audio）、全屏、隐藏 HUD。
- **单文件 & 自适应画质** — 交付物是一个 `index.html`（约 733 KB，JS / CSS / 着色器全部内联），零外部请求；检测到核显自动切换低功耗路径（0.9 DPR + FXAA + 半分辨率 Bloom + 512×288 反射），独立显卡 / Apple Silicon 自动使用 2× DPR + 4× MSAA + 高分辨率 Bloom。

## 操作方式

| 操作 | 作用 |
| --- | --- |
| 拖拽画布 / 单指拖动 | 进入自由环绕视角（带惯性） |
| 滚轮 / 双指捏合 | 缩放镜头 |
| 双击画布 | 一键回到主视角 |
| `1` `2` `3` `4` | 主视角 / 追尾 / 侧掠 / 自由 |
| 按住 `空格` 或「氮气」按钮 | 持续氮气加速 |
| 轻点「氮气」按钮或 `空格` | 触发 1.5 秒氮气爆发 |
| 拖动滑块 | 调节巡航速度（0–100%） |
| `P` | 暂停 / 继续动态（暂停时仍可自由观察） |
| `S` | 开关程序化引擎声场 |
| `F` | 全屏 |
| `H` | 隐藏 / 恢复 HUD，方便干净截图 |

## 开发阵容 / Built with

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>ZCode</h3>
      <p><b>AI 原生开发环境 / Agent Harness</b></p>
      <p>项目从 0 到 1 在单次 ZCode 会话内完成：工程搭建、源码组织、esbuild 打包、内置浏览器真实渲染检查、交互回归、性能剖析、逐帧素材生产与 GitHub 发布。</p>
    </td>
    <td width="50%" valign="top">
      <h3>DeepSeek-V4.1-Flash-1214</h3>
      <p><b>驱动本次开发的模型</b></p>
      <p>负责程序化建模、材质与灯光、GLSL 着色器、HUD 视觉与交互逻辑、性能优化；通过 ZCode 的工具链直接读图、改代码、跑浏览器验证，再根据截图反复调优。</p>
    </td>
  </tr>
</table>

> **ZCode × DeepSeek-V4.1-Flash-1214** — 建模、着色器、HUD、交互、性能调优、截图 / 动图制作以及仓库发布，全部在一次连续会话中协作完成。页面启动画面、遥测面板底部和 `index.html` 的 meta 信息里也保留了这行署名。

## 它是怎么跑起来的

| 文件 | 职责 |
| --- | --- |
| `index.html` | 构建产物：单文件约 733 KB，双击即可离线打开 |
| `src/model.js` | 程序化建模：鹈鹕（喙 / 喉囊 / 单目镜 / 冠羽 / 羽翼 / 腿部 IK）+ 自行车（车架 / 光轮 / 曲柄 / 尾焰 / 号牌） |
| `src/world.js` | 场景：PMREM 环境光照、天空与行星、反射路面着色器、环门、天际线、广告牌、粒子与灯光 |
| `src/main.js` | 渲染器与后期（Bloom / Afterimage / Output / 调色）、相机、HUD、交互、自适应画质与逐帧捕获接口 |
| `src/util.js` | 几何与曲线工具：锥形管、挤出羽片、两段骨骼 IK 等 |
| `src/audio.js` | 纯 Web Audio 程序化引擎声 |
| `src/template.html` | 内联 HTML + CSS 模板（HUD、启动动画、响应式与低功耗降级样式） |
| `build.mjs` | esbuild 打包并将 JS 注入模板，输出根目录 `index.html` |

### 直接体验

- 在线版：<https://octyspace.github.io/pelican-ride/>
- 离线版：下载根目录的 [`index.html`](index.html) 双击打开（需要支持 WebGL 2 的 Chrome / Edge / Safari / Firefox）。

### 本地构建

需要 Node.js 20 或更新版本：

```sh
pnpm install
pnpm build
# 或者：npm install && node build.mjs
```

构建脚本会重新生成根目录的 `index.html`。

### 实测记录

- **自包含**：单文件 733 KB，页面运行时外部请求数 `0`；字体使用系统字体栈（Bahnschrift / Microsoft YaHei / Cascadia Code），模型与贴图全部程序化生成。
- **性能**：1440×900 在 Intel Iris Xe 核显（低功耗路径）实测约 45–57 FPS；独立显卡 / Apple Silicon 自动启用 2× DPR + 4× MSAA 高质量路径。
- **响应式**：1440×900、1024×768、768×1024、390×844、844×390 五档视口实测，无横向滚动、无 HUD 重叠。
- **可访问性**：`prefers-reduced-motion` 下关闭镜头抖动并缩短启动动画；提供暂停、键盘操作与可见焦点样式。

## 前代版本与许可

- 2026-09 的初版 SVG 动画与 2026-11 的「海岸骑行」Three.js 版本仍保留在 Git 历史中（提交 `8a34ec4`、`f5d96f8`）。
- 代码沿用本仓库原有的 [MIT License](LICENSE)（© 2026 CHNAICORP）。

<div align="center">
  <sub>PELICAN//RIDER 2077 — Built with ZCode × DeepSeek-V4.1-Flash-1214 · 2026</sub>
</div>

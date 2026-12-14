# 微光同行 · 胶质瘤护理台 —— 项目接管文档

> 接管日期：2026-09-23 ｜ 工作区：`D:\WorkBuddy\胶友互助\06_互动工具\胶友护理台`
> 迁入来源：`D:\Zcode\YoungChin\glioma-care`（**原目录保留，未修改**）

---

## 0. ⚠️ 先读这一节：数据存在哪里

这个应用的数据**全部存在浏览器本地**（IndexedDB + localStorage 降级），不上传任何服务器。
但「打开方式」决定了数据落在哪个存储空间，**这是本项目最容易踩的坑**：

| 打开方式 | 数据的存储空间（origin） |
|---|---|
| 双击单文件 HTML | `file://` —— **所有本地 HTML 共享这一份**（已实测确认） |
| 双击 `启动护理台.bat` | `http://localhost:8765` —— 另一份，与上面**不互通** |
| 手机连 WiFi 访问 | `http://192.168.x.x:8765` —— 又是一份，按设备分开 |

**混用就会出现「数据不见了」。** 两条硬规则：

1. **认准一个入口，长期不换。** 现在推荐：双击 `dist/微光同行-胶友护理台(单文件版).html`。
2. **换设备/换浏览器/换方式之前，先「我的 → 导出全部数据」备份。**

实测确认：因为是 `file://` 统一 origin，把 HTML 文件**换个目录放，双击后仍能看到原数据**（前提是同一个浏览器）。
但换浏览器（Edge ↔ Chrome）就是两套存储，必须靠导入备份。

## 1. 项目定位

面向**胶质瘤患者及家属**的免费全周期护理管理台，品牌「微光同行 · 胶友互助」。
核心价值：把散落在化验单、微信群、记忆里的就诊信息，收敛成一台手机可查的结构化台账，并把化验结果「翻译」成家属能看懂的提示。

**定位红线**：记录与提醒工具，**不做诊疗建议**。所有异常提示只引导「联系医生」，一切调整由主治医生决定。

## 2. 技术栈与架构

| 项 | 内容 |
|---|---|
| 形态 | 纯前端单页应用，Vanilla JS，**零运行时依赖、零上传** |
| 源码 | `js/`（core/native/brand/clinical/lab-parser/data-guides/data-presets/charts/ocr/app）+ `js/modules/`（17 个业务模块）+ `css/style.css` |
| 构建 | `node build.mjs` → 把 CSS/JS 27 个脚本内联进单文件，产出 `dist/微光同行-胶友护理台(单文件版).html`（`build.mjs` 口径 `492 KB` / 磁盘 `604,888` 字节）；另配 `android-app/`（Capacitor 7，已开启 `adjustMarginsForEdgeToEdge: "force"`、`allowBackup="false"` 与浅色主题锁死）云端打包 signed Release APK |
| 存储 | IndexedDB 库 `weiguang-care`，store `kv`（`version: 2` 状态，支持 `migrateV1ToV2` 无损升级）+ `snaps`（存档快照）；失败自动降级 localStorage |
| 本地服务 | `server.js`（Node，默认 8765，严格路径穿越校验；`/__save` 测试上传端点默认禁用 403，仅 `--dev` 或 `ALLOW_DEV_SAVE=1` 开启） |
| OCR | 双引擎：PaddleOCR 主 + Tesseract.js 备；首次需联网下载 20~40 MB 模型，之后可离线 |
| 代码风格 | `'use strict'`、箭头函数、模板字符串、`data-act` 事件委托、`esc()` 转义 |

**与老版本的区别（重要）**：工作区上一轮曾误迁一个 8 月 21 日的旧原型（库名 `glioma_care_v1`、8 个 Tab、无构建流程）。那是**另一个应用**，与本项目数据互不相通，已移除。

## 3. 目录结构

```
06_互动工具/胶友护理台/
├─ index.html                    # 开发版入口（引用外链 css/js）
├─ build.mjs                     # 构建脚本 → 产出 dist 单文件版；--check 做防漂移校验
├─ server.js                     # 本地静态服务（8765）
├─ 启动护理台.bat                # 双击启动：优先 node，回退 python
├─ css/style.css
├─ js/
│  ├─ core.js  native.js  brand.js  clinical.js  lab-parser.js  data-guides.js  data-presets.js  charts.js  ocr.js  app.js   ← core.js 顶部是版本号唯一来源；native.js 为原生桥接与35天排程；brand.js 为「胶友互助·微光同行」徽标与双二维码官方社群弹窗
│  └─ modules/  today records pathway treatments briefing labs meds symptoms timeline costs files memos dates patient knowledge settings tags
├─ android-app/                  # Capacitor 7 Android 工程（含 NativePrintPlugin.java、品牌图标与启动屏、prepare-www.mjs；www/ 与 node_modules/ 已 gitignore）
├─ .github/workflows/build-android-apk.yml  # 私有仓库 YoungChin8577/weiguang-care 云端签包工作流（输出 ASCII 资产 WeiGuang-Care-${VER}.apk）
├─ dist/                         # ★ 当前 Web 交付物（发病友群用）
│  └─ 微光同行-胶友护理台(单文件版).html     ← 构建产物，文件名固定，版本号在应用内（V2.2）
├─ releases/                     # 历史发布版归档（V1.4–V2.2 HTML 与本地 V2.1/V2.2 APK），配 README 说明版本差异；*.apk 已 gitignore
├─ docs/产品设计文档-微光同行胶质瘤护理台.md
├─ tools/
│  ├─ ocr-test/                  # OCR 准确率回归（仿真化验单 16 项）
│  ├─ test-clinical.mjs          # 临床规则 / 解析器 / 导航引擎 / 原生提醒 / 品牌单测（22 项）
│  └─ verify-e2e.py              # 端到端验收脚本（含 V2.0 / V2.1 / V2.2 全特性与多视口回归）
├─ backups/                      # 数据备份与本地 Android 签名密钥 android-signing/（含隐私/密钥，已 gitignore，严禁入 Git）
└─ .workbuddy/memory/            # 项目记忆
```

## 4. 常用命令

```bash
# 改完源码后重建交付物（必做，否则 dist 是旧的）
node build.mjs

# 校验 dist 交付物是否与源码同步（不写盘，退出码 1 = 已过期）
node build.mjs --check

# 局域网服务（手机同 WiFi 访问）
node server.js            # 或双击 启动护理台.bat

# 端到端与临床回归验收
node tools/test-clinical.mjs        # 临床规则 / 解析器 / 周期余量 / 迁移单测
python tools/verify-e2e.py          # 测源码版，需先起 server.js
python tools/verify-e2e.py --file   # 测单文件版（file://）

# OCR 准确率回归（需先补依赖，见下）
cd tools/ocr-test && npm install && node test.mjs

# 提交
git add -A && git commit -m "说明改动"
```

### 发版流程（Web 单文件 + Android APK）

版本号唯一来源是 `js/core.js` 的 `APP_VERSION`，改一处即可（同步发 Android 版时同步更新 `android-app/android/app/build.gradle` 的 `versionCode` / `versionName`）。

```bash
# 1. 改 js/ 源码（切勿直接改 dist 里的单文件）
# 2. 改 APP_VERSION，如 V2.2
node build.mjs && node build.mjs --check
node tools/test-clinical.mjs
python tools/verify-e2e.py --file
cp "dist/微光同行-胶友护理台(单文件版).html" "releases/微光同行-胶友护理台-V2.2.html"
git add -A && git commit -m "V2.2: ..."
git push origin main   # 自动触发私有仓库 YoungChin8577/weiguang-care 的云端 APK 签名打包
```

> ⚠️ **安全与密钥边界（必守）**：Android 签名密钥 `backups/android-signing/weiguang-release.p12` 仅保存在本地 `backups/`（已 `.gitignore`）及私有 GitHub 仓库 Secrets（`ANDROID_KEYSTORE_B64` / `KEY_ALIAS` / `KEYSTORE_PASSWORD` / `KEY_PASSWORD`）中；严禁把 `backups/`、`*.p12`、`*.apk`、`android-app/node_modules/`、`android-app/www/` 纳入 Git。后续覆盖升级安装 App 时必须保持同一份 `.p12` 签名证书。

> ⚠️ **单文件版是构建产物，不是源码。** 直接编辑 `dist/` 里的 HTML 会在下次 `node build.mjs` 时被覆盖，
> 且 `js/` 源码会与其失同步。任何修改都请改 `js/` 或 `css/`，再重建。`--check` 可随时发现漂移。

## 5. 数据模型（IndexedDB `weiguang-care` → `kv` → key `state`）

| 字段 | 说明 |
|---|---|
| `patient` | 姓名/性别/出生/诊断/分子简述/手术日期/过敏史 + **`profile` 结构化专病档案**（WHO分级/分型/IDH/MGMT/1p19q/TERT/H3K27M/功能区/切除程度/KPS） |
| `treatments` | **放疗进度（`rt`）、肿瘤电场每日佩戴（`ttf.logs`）、激素递减计划（`steroids.steps`）** |
| `phases` | 治疗阶段（名称/起止/颜色/周期天数） |
| `labs` | 检查记录（含数值、参考区间、图片、OCR 原文） |
| `meds` / `medLogs` | 药品（规格/0.25步进剂量/频次/自费/服用时点/周期/库存/`createdAt`）与服药打卡 |
| `symptoms` | 症状记录（20类预设+其他 + 严重度 + 触发三向红旗预警 + 恢复记录） |
| `timeline` | 诊疗与 MRI 时间线（门诊/住院/手术/放疗/化疗/复查/**结构化 MRI 序列与结论**） |
| `costs` | 花费台账（14 类 + 子费用 + 发票图，**完整保留在二级入口**） |
| `memos` / `dates` | 备忘（含复诊问诊模板，日历月边界钳制）、倒数日（支持循环） |
| `files` | 资料库（病历/报告/影像/发票） |
| `schedule` | 患者端每日日程（吃饭/吃药/睡觉/活动，支持删改停用） |
| `soothing` | 单状态机 4s 吸气 / 6s 呼气安抚呼吸模式内容 |
| `memory` | 记忆守护（防走失应急卡 + 重要物品登记，**打印严格拆分**） |
| `knowledge` | 知识库自定义条目 |
| `checkins` | 每日患者日程打卡记录（按日期） |
| `pathwayChecks` / `careChecks` | **V2.1 路线站必带资料打包勾选状态、6 大康复护理包落实打卡状态** |
| `settings` | `bigFont`（`html.big` + `rem`）、`lastBackupAt` |

另：`snaps` store 存「存档快照」，是应用内的回滚保险。

## 6. 功能地图（5 个主 Tab / 17 个业务模块）

| Tab | 模块 |
|---|---|
| 🏠 今日 | 备份提醒条、6 类突发急救速查、活跃健康预警（仅近 30 天最新值+发热↔NEUT 联动）、**关键时间窗自动提醒**、今日用药打卡、专病执行快捷卡、今日日程、护理贴士、快速记录 |
| 📋 病程 | **站内全局搜索 + 一键生成「复诊问诊小抄」（支持匿名）**；含治疗阶段、**专病治疗追踪**、检查记录（OCR + 趋势 + 对比 + CSV）、药品管理（`ANC≥1.5 && PLT≥100` 统一阈值；周期药休药期余量推算；交互警示）、20 类症状分级分诊、诊疗与 MRI 时间线、花费台账（二级入口）、资料库、备忘、倒数日 |
| 🧭 指南 | **4 段知识与导航引擎**：分型匹配的 8 站治疗路线（**时间窗自动雷达 + 分型决策分支 + 必带资料打包勾选**）；20 类症状速查；**36 词个体化禁忌速查 + 6 大可打卡康复包（可加今日日程）+ 假性进展/坏死交互鉴别向导 & MRI 对照表**；14 篇专题库 + WPS 导入 |
| 💛 患者端 | 大字每日提示卡（可勾选）、单状态机 4s/6s 安抚呼吸、记忆守护（随身防走失卡与家中贵重物品分开打印） |
| ⚙️ 我的 | 结构化患者档案、标签管理、导出/导入 JSON（轻量备份保留同机附件）、存档快照、CSV 导出、全站大字模式、使用指南与免责声明 |

顶栏：`‹` 返回、页面标题、「胶友互助 · 病友群工具」标识。

## 7. 版本谱系（避免再次拿错文件）

```
护理台框架模板.html                                  （最早模板）
微光同行-胶质瘤护理台(单文件版).html  → V1.1         （9月初，微信分发）
微光同行-胶友护理台V1.2（增加周期备忘提醒）
微光同行-胶友护理台V1.3（增加指标检测就医提示）
微光同行-胶友护理台-V1.4.html                        （9/10，已发病友群）
微光同行-胶友护理台-V1.6~V2.0.html                  （9/23~12/14，全周期专病重构与缺陷清零）
dist/微光同行-胶友护理台(单文件版).html               ← V2.1（12/14），第三阶段知识与导航引擎当前基线
```

⚠️ 早期还有一个**同时期但独立**的原型 `胶友互助/胶质瘤患者护理台.html`（8/21，库名 `glioma_care_v1`），
与本系列**不同源、数据不通**。已从工作区移除，勿再混用。

## 8. 本次迁移做了什么

| 动作 | 说明 |
|---|---|
| 完整迁入 | `D:\Zcode\YoungChin\glioma-care` → 本工作区；排除 `node_modules`(101M) 与 `server.log` |
| **修复构建 bug** | `build.mjs` 原用 `new URL().pathname` 取路径**未解码**，在中文路径下变成 `%E8%83%B6...` 导致构建失败；改用 Node 官方 `fileURLToPath`。**这是迁到中文目录才暴露的问题** |
| 建立基线 | git init；新增 `.gitattributes` 固定换行符规则 |
| 新增验收脚本 | `tools/verify-e2e.py`：端到端验证渲染 + 导入 + 落库 + 版本号 + 截图 |
| 数据保护 | 你的备份 `backups/微光同行备份-2026-09-23.json` 全程指纹未变（`8dfe5851…`） |
| 清理错误产出 | 移除上轮误迁的 8/21 旧原型及其文档、脚本 |

## 8.5 基线版本 V1.5（本次确立）

用户指定以**单文件版**为基准版本长期迭代，本次据此规范化：

| 变更 | 说明 |
|---|---|
| 交付物命名 | 固定为 `微光同行-胶友护理台(单文件版).html`（原构建输出名为「胶质瘤护理台」，且 dist 里还并存一个 V1.4，易混淆） |
| **版本号唯一来源** | 原「关于」页版本号硬编码 `v1.0` 从未更新；现收敛到 `js/core.js` 的 `APP_VERSION`，发版只改一处 |
| 品牌统一 | 原「关于」页仍写「微光同行 · 胶质瘤患者护理台」，与文件名/产品线不一致；统一为「微光同行 · 胶友护理台」 |
| 防漂移校验 | `build.mjs --check`：比对 dist 交付物与源码是否一致，防止「直接改了单文件导致源码失同步」 |
| 构建防线 | 内联后若残留外链 `<script src>` / `stylesheet` 则直接中止构建，保证单文件离线可用 |
| 内联图标 | 新增 data-URI favicon，手机「添加到主屏幕」有正经图标，并消除 favicon 404 |
| 历史归档 | V1.4 移入 `releases/`（附带版本差异说明），`dist/` 只保留当前交付物 |

V1.5 的功能内容与 9/13 构建产物一致 —— 相对 V1.4 **唯一功能变更**是「用药余量预警阈值由硬编码 5 天改为可自定义」。

### 实测结论（全部通过）

- 源码版（`http://127.0.0.1:8765`）与单文件版（`file://`）**均正常渲染、零 JS 错误**
- **备份导入功能正常**：文件选择器唤起 → 覆盖确认 → 数据落库，链路完整
- **你的备份数据完好**：33 条用药 / 6 条时间线 / 8 笔花费 / 13 条日程 / 患者档案全部一致
- 交付物与源码**字节一致**（`build.mjs --check` 通过）
- 「我的 → 关于」正确显示 `V1.5` 与统一后的品牌名

## 9. 已知问题

| 级别 | 问题 | 说明 |
|---|---|---|
| P1 | `file://` 多 origin 陷阱 | 换浏览器/换打开方式即「数据不见了」，见第 0 节（V2.0 已在首页与设置页增加常态化备份提醒） |
| ~~P1~~ | ~~导入用动态 `input` 触发~~ | **V2.0 已修复**：改为通过 `#file-picker-host` 挂载真实 DOM 节点触发，兼容 iOS Safari |
| P2 | 数据明文存储 | 患者身份、病理、分子分型明文存 IndexedDB，无加密；`backups/` 已 gitignore，勿外传 |
| P2 | OCR 首次需联网 | 需下载 20~40 MB 模型；离线环境首次不可用（V2.0 已加 30s 超时提示与直接粘贴兜底） |
| P3 | 图片以 base64 入库 | 大量照片会撑大 IndexedDB 并拖慢启动 |
| P3 | 设计文档命名未跟进 | `docs/产品设计文档-微光同行胶质瘤护理台.md` 仍用旧品牌名，内容含 PRD v1.0，属历史文档未改 |

## 10. 维护约定

- **以 `dist/微光同行-胶友护理台(单文件版).html` 为交付基准**；版本号在「我的 → 关于」可见
- **改源码后必须 `node build.mjs`**（并跑一次 `--check`），否则 `dist/` 里还是旧版；然后把新单文件版重新分发给病友群
- **切勿直接编辑 `dist/` 里的单文件**——会被重建覆盖且导致源码失同步
- **改完必须实跑**：`python tools/verify-e2e.py`（及 `--file`）应全绿
- **不要动医学阈值与提示文案**（替莫唑胺减量/停药标准、发热性中性粒细胞减少警报等），要改须有指南依据并在提交信息写明
- **提交即留痕**，提交信息说清改了哪个模块
- 单文件版是刻意设计（便于发手机、离线可用），**不要拆成多文件**
- `tools/ocr-test/node_modules` 未迁入，需用 OCR 回归时先 `npm install`

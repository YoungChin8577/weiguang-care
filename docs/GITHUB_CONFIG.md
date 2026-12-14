# GitHub 上传、配置与自编译部署指南

本文档完整说明如何将「**微光同行 · 胶友护理台**」安全上传到 GitHub（支持**私有仓仅自编译/内测**与**公开仓向病友免费开放下载**），并配置 **Android 云端签名构建** 与 **GitHub Pages 免安装在线版**。

---

## 一、上传与公开前隐私 / 安全自检清单

将仓库推送到 GitHub（特别是将私有仓库转为 **Public**）之前，请逐项核对：

1. **严禁入库的高危目录与文件**（均已在 [`.gitignore`](../.gitignore) 中屏蔽）：
   - `backups/`、`test-data/`（任何真实患者备份 JSON、端到端验证截图）
   - `*.p12`、`*.jks`、`*.keystore`、`SIGNING_INFO*`（Android 签名私钥及密码记录）
   - `*.apk`、`*.aab`（二进制安装包改由 GitHub Releases 分发，不占用 Git 历史体积）
   - `.workbuddy/`、`.env`、`.env.*`、`node_modules/`、`android-app/node_modules/`、`android-app/www/`
2. **本地一键脱敏与历史核对命令**：

```bash
# 1. 确认暂存区与历史中没有任何备份、密钥或 APK
git log --all --stat --name-only -- "backups/*" "*.p12" "*.jks" "*.keystore" "*.apk" ".workbuddy/*" "*SIGNING*"

# 2. 扫描当前工作区是否残留本机绝对路径、邮箱或手机号等个人字段
git grep -n -E "C:\\\\Users|D:\\\\|/Users/|/home/|backups/|\\.p12|1[3-9][0-9]{9}|sk-|ghp_|gho_" -- ":!tools/ocr-test/*.traineddata"

# 3. 检查仓库包体积（健康状态约 8–10 MB；若异常膨大请排查是否误提交二进制）
git count-objects -vH
```

---

## 二、GitHub 仓库基础配置（Settings）

### 1. 私有仓库 vs 公开仓库对比

| 维度 | 私有仓库（Private） | 公开仓库（Public，推荐免费公益开源） |
|---|---|---|
| GitHub Actions 云端打包 | 免费每月 **2,000 分钟** | 公开仓完全**无限免费** |
| GitHub Pages 在线网页版 | 免费账号**不支持** | 免费开放（支持单链接直接打开网页版） |
| Releases APK 下载 | 仅仓库所有者可见/下载 | 所有病友与家属可直接免登录下载 APK |
| 合规与历史要求 | 仅内部协作者可见 | 全网公开，需确保当前文件与历史 commit 均无患者隐私 |

### 2. 建议填写的仓库信息（About & Topics）

在仓库主页右上角 **About ⚙** 填写：

- **Description**：`微光同行 · 胶友护理台 —— 面向胶质瘤患者与家属的免费全周期本地护理管理台（纯前端离线版 + Android App）`
- **Topics**：`glioma` `caregiving` `offline-first` `single-file-html` `capacitor` `android` `patient-care`

### 3. 必开的 GitHub Actions 写入权限（用于自动发布 Release）

工作流 [`.github/workflows/build-android-apk.yml`](../.github/workflows/build-android-apk.yml) 在编译签名成功后，会通过 `gh release create/upload` 自动把 APK 上传到 **GitHub Releases**。必须开启写入权限：

1. 进入仓库 **Settings → Actions → General**；
2. 下拉到 **Workflow permissions**；
3. 选择 **Read and write permissions** → 点击 **Save**。

---

## 三、Android 自动签名打包配置（GitHub Actions + Secrets）

仓库已内置 Capacitor 7 Android 工程（`android-app/`）与工作流 [`.github/workflows/build-android-apk.yml`](../.github/workflows/build-android-apk.yml)：

- **已配置 4 个签名 Secret 时**：自动编译、使用 PKCS12 私钥签名、`apksigner` 验签，并发布 `WeiGuang-Care-<版本号>.apk` 到 **GitHub Releases**；
- **未配置 Secrets 时（如他人 Fork 本仓库测试）**：自动降级构建未发布到 Release 的测试版 `WeiGuang-Care-<版本号>-debug.apk` 并上传为 Actions Artifact，保证 CI 首次运行即可全绿。

### 1. 首次生成 Android PKCS12 签名证书（仅需一次）

需要本机已安装 JDK（`keytool` 命令）。在**不会提交到 Git 的目录**（如 `backups/android-signing/`）执行：

```bash
keytool -genkeypair -v \
  -keystore weiguang-release.p12 \
  -storetype PKCS12 \
  -keyalg RSA -keysize 2048 \
  -validity 10000 \
  -alias weiguang
```

> ⚠️ **密钥铁律（请务必离线冷备）**：
> 1. **同签名覆盖升级**：Android 系统只允许使用**同一张证书**签名的 APK 直接覆盖安装更新；一旦丢失 `.p12` 证书或更换别名/密钥，老用户将无法直接覆盖升级（必须卸载重装，会清空原 App 本地数据，只能先手动导出 JSON 恢复）。
> 2. 请将 `weiguang-release.p12` 与密码记录单独备份到加密网盘/U 盘，**切勿提交进 Git**。

### 2. 将 `.p12` 证书转换为单行 Base64 字符串

- **Windows PowerShell**：

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes(".\backups\android-signing\weiguang-release.p12")) | Set-Clipboard
```

- **macOS / Linux**：

```bash
# Linux
base64 -w 0 ./backups/android-signing/weiguang-release.p12
# macOS
base64 -i ./backups/android-signing/weiguang-release.p12 | tr -d '\n'
```

### 3. 在 GitHub 配置 4 个 Repository Secrets

进入仓库 **Settings → Secrets and variables → Actions → New repository secret**，逐项添加：

| Secret 名称 | 填写内容 | 示例 / 注意事项 |
|---|---|---|
| `ANDROID_KEYSTORE_B64` | 上一步生成的单行 Base64 字符串 | 建议不要带换行或空格（工作流也会自动 `tr -d '\r\n '` 兜底清理） |
| `KEY_ALIAS` | 生成证书时 `-alias` 指定的值 | 如 `weiguang` |
| `KEYSTORE_PASSWORD` | 证书库密码（storepass） | 区分大小写 |
| `KEY_PASSWORD` | 私钥条目密码（keypass） | PKCS12 通常与 `KEYSTORE_PASSWORD` 相同 |

> 若希望更换 Android 应用包名（默认 `com.jiaoyou.care`）以作为独立分支分发，可同步修改 [`android-app/capacitor.config.json`](../android-app/capacitor.config.json) 中的 `appId` 与 [`android-app/android/app/build.gradle`](../android-app/android/app/build.gradle) 中的 `applicationId` / `namespace`。

### 4. 构建触发规则与省额度技巧

- **自动触发**：向 `main` 分支推送代码时触发；
- **纯文档自动跳过**：修改 `README.md`、`HANDOVER.md`、`LICENSE`、`SECURITY.md`、`docs/**` 时由 `paths-ignore` 自动跳过；
- **提交信息跳过**：若当次仅调整非打包文件，在 commit message 中带上 `[skip ci]` 可跳过本次构建；
- **手动触发**：进入仓库 **Actions → Build Android Release APK → Run workflow** 随时手动触发一次完整打包。

---

## 四、GitHub Pages 免安装在线版部署配置（公开仓库推荐）

公开仓库可免费通过 [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) 将网页版发布到 `https://<你的用户名>.github.io/<仓库名>/`，病友无需下载安装文件即可直接在手机浏览器打开，或使用「添加到主屏幕」。

### 开启步骤

1. 确认仓库可见性为 **Public**；
2. 进入 **Settings → Pages → Build and deployment → Source**，将其切换为 **GitHub Actions**；
3. 进入 **Actions → Deploy Web to GitHub Pages → Run workflow** 手动触发首轮部署；
4. 部署成功后即可获取公开访问链接；页面同时托管了 `index.html` 与单文件离线版下载路径 `dist/%E5%BE%AE%E5%85%89%E5%90%8C%E8%A1%8C-%E8%83%B6%E5%8F%8B%E6%8A%A4%E7%90%86%E5%8F%B0(%E5%8D%95%E6%96%87%E4%BB%B6%E7%89%88).html`；
5. 若希望今后每次推送前端代码时自动更新 Pages，取消 `.github/workflows/deploy-pages.yml` 中 `push:` 段落注释即可。

> **重要提醒**：
> - 在线域名（`github.io`）、本地单文件（`file://`）与 Android APK 三端**浏览器/沙盒存储互相独立**。每个访问者的数据都只存在她自己手机本地，相互完全不可见；更换入口前请务必先「我的 → 导出全部数据(JSON)」。
> - 如部分地区访问 `github.io` 较慢，建议仍以 **GitHub Releases APK** 或**单文件 HTML** 发微信/网盘为主，GitHub Pages 作为在线预览与应急备用入口。

---

## 五、本地开发、验收与发版规范

### 1. 本地依赖要求

- **Node.js 22+**：用于运行 `build.mjs`、临床单测 `tools/test-clinical.mjs`、本地静态服务 `server.js` 与 Capacitor 同步；
- **Python 3.10+ & Playwright**（可选，端到端浏览器验收需要）：

```bash
pip install playwright
playwright install chromium
```

### 2. 版本同步与发版检查流水线

- Web 端唯一版本号入口：[`js/core.js`](../js/core.js) 顶部的 `APP_VERSION`（例如 `'V2.2'`）；
- Android 端同步版本号：[`android-app/android/app/build.gradle`](../android-app/android/app/build.gradle) 的 `versionCode` / `versionName` 与 [`android-app/package.json`](../android-app/package.json) 的 `version`。

```bash
# 1. 修改 js/ 或 css/ 源码后，重新构建单文件（切勿直接手工改 dist/ HTML）
node build.mjs

# 2. 校验 dist 单文件是否与源码严格同步（CI 必检）
node build.mjs --check

# 3. 运行临床规则、OCR解析、周期推算、时间窗雷达与品牌单测（22项）
node tools/test-clinical.mjs

# 4. 运行 Playwright 全链路 E2E 验收（开源克隆后零配置，自动使用内置合成夹具）
python tools/verify-e2e.py --file
# 如需针对自备备份 JSON 做回归，可追加 --backup：
# python tools/verify-e2e.py --file --backup backups/你的备份.json
```

---

## 六、私有仓库转公开 vs 新建纯净公开仓

当您确认上述自检项全部满足后，可按需选择以下任一种公开策略：

### 方式 A：直接将现有仓库转为 Public（保留完整 Star / Release / 版本历史）

适合已经确认全部历史 commit 无隐私、希望直接沿用已有 Release 与地址的场景：

- **网页操作**：`Settings → General → Danger Zone → Change repository visibility → Make public`；
- **命令行操作**：

```bash
gh repo edit YoungChin8577/weiguang-care --visibility public --accept-visibility-change-consequences
```

> 说明：现有历史提交中均无任何患者备份或私钥文件；仅最早一条迁移 commit `32a1053` 的提交日志（commit message）曾记录过一条历史本地路径字符串，不含患者隐私。若介意任意旧提交日志，可改用「方式 B」。

### 方式 B：新建纯净单提交公开仓（零历史负担）

适合希望从干净的单一基线提交对外开源，同时保留原有私有仓库继续个人保管历史的场景：

```bash
# 在干净的工作区中新建 orphan 基线分支或复制去 .git 后的目录到新公开仓
git checkout --orphan public-v2.2
git commit -m "chore: 微光同行·胶友护理台 V2.2 开源发布"
# 推送到新的公开仓库（需同步在新仓配置 Settings → Actions → Secrets）
git remote add public https://github.com/<用户名>/<新公开仓名>.git
git push public public-v2.2:main
```

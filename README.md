# AntigravityWallpaper

为桌面版 Google Antigravity（支持 Windows、macOS、Linux）设置本地壁纸。侧栏、会话和右侧分屏共享整张图片，标题栏、输入框和消息气泡使用半透明毛玻璃，自适应浅色与深色主题。

独立安装和运行，无需其他插件或 npm 依赖。插件由 AGY 管理，使用单独的启动入口，不改写 AGY 安装文件或原有快捷方式。

## 安装和更新

需要已安装的 Antigravity 桌面版、可用的 `agy` 命令和 Node.js 22.13 或更高版本。启动器会自动查找各平台标准安装路径、PATH 中的 `agy` / `antigravity`（以及 Windows 注册表），也支持通过环境变量自定义路径。

1. 下载并解压源码，或克隆仓库。
2. 安装或更新：
   - **Windows**：双击 `install.cmd`，或在项目根目录运行 `node setup.mjs install`。
   - **macOS / Linux**：运行 `sh install.sh` 或 `node setup.mjs install`。
   安装程序先校验插件，再安装到用户插件目录并创建独立启动入口（Windows 开始菜单快捷方式、macOS `~/Applications/AntigravityWallpaper.command`、Linux `~/.local/share/applications/antigravity-wallpaper.desktop`）。更新时重复这一步即可，个人设置独立保存。
3. 从新创建的 **AntigravityWallpaper** 入口打开。如果 AGY 正在运行且本机接口尚未开启，请保存工作，从托盘/菜单栏完全退出 AGY，再用新入口打开。启动器不会强制关闭会话。

如需排查环境路径，可在项目根目录运行 `node setup.mjs check`。

此后请使用新入口启动（支持透传命令行参数，如直接打开指定目录）。原快捷方式仍按原有参数运行。已有可用接口时插件会自动连接。首次启动可能需要等待几秒。

## 使用

1. 点击左上角的山景图标打开背景图设置面板。
2. 点击「选择图片」或将图片拖入设置面板。支持 PNG、JPEG、WebP、AVIF、BMP 和 GIF，动图取静态帧，文件上限 32 MB。
3. 调整不透明度（0–100%）、模糊、缩放和 9 宫格位置。点击「保存」应用到所有已连接窗口，按 Esc 取消预览。
4. 关闭开关并保存，或点击「清除图片」并保存，均可恢复原生外观并移除自定义图片副本。

## 自定义环境变量（可选）

对于便携版、自定义安装目录或固定调试端口等特殊场景，可按需设置以下环境变量：

- `ANTIGRAVITY_EXE`：手动指定 Antigravity 可执行文件完整路径。
- `ANTIGRAVITY_DEVTOOLS_PORT_FILE`：手动指定 `DevToolsActivePort` 文件路径。
- `ANTIGRAVITY_USER_DATA_DIR`：手动指定自定义 AGY 用户数据目录（自动读取其中的 `DevToolsActivePort`）。
- `ANTIGRAVITY_DEBUG_PORT`：连接手动指定的本机固定调试端口号（如 `9222`）。

## 工作方式与隐私

- `sidecars/wallpaper/main.mjs` 自动查找当前平台最新写入的 `DevToolsActivePort`，通过本机回环地址连接已有的调试接口，并发同步多个窗口，实时检测窗口重载和新增窗口。独立启动器 `launch.mjs` 在冷启动时请求 AGY 在 `127.0.0.1` 上开启随机调试端口。调试接口允许本机进程访问页面，请仅在可信设备上使用，不要对外转发。图片和设置不上传。
- `sidecars/wallpaper/view.mjs` 在独立的 JavaScript 环境内加载背景层和设置面板，结合 `MutationObserver` 与 `ResizeObserver` 实时适配视图切换、分屏缩放与浅/深色主题变化。图片在本机转为 WebP，最长边 3840 像素。原图不变。
- 个人图片副本及设置保存在 `~/.gemini/antigravity/plugin_data/antigravity-wallpaper/settings.json`（Windows 为 `%USERPROFILE%\.gemini\antigravity\plugin_data\antigravity-wallpaper\settings.json`）。请勿将该文件上传至 GitHub。

## 兼容性与卸载

支持 Windows、macOS 与 Linux，兼容现代 CSS 色彩空间（含 Tailwind v4 `oklch`/`color()`）及多窗口/多页面路由。AGY 更新通常会保留用户插件目录。未出现背景时，可用 `node setup.mjs check` 和 `agy plugin list` 检查状态，并确认从独立入口启动。

停用可运行 `agy plugin disable antigravity-wallpaper`，重新启用可运行 `agy plugin enable antigravity-wallpaper`。
**完整卸载会永久删除本插件的个人设置、壁纸副本和启动入口。** 原始图片和其他插件的数据不受影响。安装更新或临时停用会保留个人设置。

在源码根目录运行以下命令：

```powershell
node setup.mjs uninstall
```

如果已经通过 AGY 的插件管理器或 `agy plugin uninstall` 移除了插件，仍可运行上述命令清理残留数据。直接通过 AGY 卸载不会调用本项目的清理脚本。

卸载后请完全退出 AGY，使用原快捷方式重新打开以结束本次启动器开启的调试会话。

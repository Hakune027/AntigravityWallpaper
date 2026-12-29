# AntigravityWallpaper

为 Windows 桌面版 Google Antigravity 设置本地壁纸。侧栏、会话和右侧分屏共享整张图片，标题栏、输入框和消息气泡使用半透明毛玻璃。

独立安装和运行，无需其他插件或 npm 依赖。插件由 AGY 管理，使用单独的启动入口，不改写 AGY 安装文件或原有快捷方式。

## 安装和更新

需要 Windows、已安装的 Antigravity 桌面版、可用的 `agy` 命令和 Node.js 22.13 或更高版本。启动器自动查找当前用户和 Program Files 下的标准安装路径。

1. 下载并解压源码，或克隆仓库。
2. 双击 `install.cmd`，也可以在项目根目录运行 `node setup.mjs install`。安装程序先校验插件，再安装到用户插件目录并创建开始菜单入口。更新时重复这一步即可，个人设置独立保存。
3. 从 Windows 开始菜单打开 **AntigravityWallpaper**。如果 AGY 正在运行且本机接口尚未开启，请保存工作，从托盘完全退出 AGY，再用新入口打开。启动器不会强制关闭会话。

此后请使用新入口启动。原快捷方式仍按原有参数运行。已有可用接口时插件会自动连接。首次启动可能需要等待几秒。

## 使用

1. 按 **Ctrl + Alt + B**，或点击左上角的山景图标。
2. 点击「选择图片」或将图片拖入设置面板。支持 PNG、JPEG、WebP、AVIF、BMP 和 GIF，动图取静态帧，文件上限 32 MB。
3. 调整不透明度、模糊、缩放和位置。点击「保存」应用到已连接窗口，按 Esc 取消预览。
4. 关闭开关并保存可恢复原生外观。选择「使用默认山景」并保存可移除自定义图片副本。

## 工作方式与隐私

- `sidecars/wallpaper/main.mjs` 读取 `%APPDATA%\Antigravity\DevToolsActivePort`，通过本机回环地址连接已有的调试接口，检测窗口重载和新增窗口。独立启动器 launch.mjs 在冷启动时请求 AGY 在 127.0.0.1 上开启随机调试端口。调试接口允许本机进程访问页面，请仅在可信设备上使用，不要对外转发。图片和设置不上传。
- `sidecars/wallpaper/view.mjs` 在独立的 JavaScript 环境内加载背景层和设置面板。图片在本机转为 WebP，最长边 3840 像素。原图不变。
- 个人图片副本及设置保存在 `%USERPROFILE%\.gemini\antigravity\plugin_data\antigravity-wallpaper\settings.json`。请勿将该文件上传至 GitHub。

## 兼容性与卸载

开发环境为 Antigravity 2.43.1 和 Node.js 24。AGY 更新通常会保留用户插件目录。若界面结构或调试接口变化，可能需要适配。未出现背景时，用 `agy plugin list` 检查启用状态，确认从独立入口启动。

停用可运行 `agy plugin disable antigravity-wallpaper`，重新启用可运行 `agy plugin enable antigravity-wallpaper`。
**完整卸载会永久删除本插件的个人设置、壁纸副本和开始菜单快捷方式。** 原始图片和其他插件的数据不受影响。安装更新或临时停用会保留个人设置。

在源码根目录运行以下命令。

```powershell
node setup.mjs uninstall
```

如果已经通过 AGY 的插件管理器或 `agy plugin uninstall` 移除了插件，仍可运行上述命令清理残留数据。直接通过 AGY 卸载不会调用本项目的清理脚本。

卸载后请完全退出 AGY，使用原快捷方式重新打开以结束本次启动器开启的调试会话。


# AgentSoulSideCard · 岁月有痕右侧栏心境名牌

VCPChat 原生 `renderer` 前端伴侣插件，配合 `VCPToolBox` 的 **AgentSoul 8.0** 使用，**零修改 VCPChat 核心源码**。

## 功能

- 在右侧工作区侧栏「首页 → 工具」区上方挂载实时心境名牌与内联全息心域星盘。
- 随当前聊天成员自动切换，支持 `[此刻]`、`[+6h]`、`[+12h]`、`[+24h]` 星轨余韵预览。
- 点击左上角光球或星盘右下角「星舱」，可在窗内展开双栏全息星舱（支持切换成员与一键跳转管理端）。
- 向官方 `window.VCPContributions.commands` 注册命令 `agentsoul.open-cockpit`（卸载时自动注销）。
- 当后端未启用 AgentSoul 8.0 或接口不可达时自动隐藏，零后台干扰。
- 可在 **VCP 插件管理器 → Renderer 渲染层插件** 中统一开关；禁用后（`plugin-manifest.json.block`）下次启动不会加载该插件的 CSS/JS。

## 启停方式

默认随包提供 `plugin-manifest.json`（与本机运行态一致，未连接 AgentSoul 后端时自动静默隐藏）。如需停用，可在 **VCP 插件管理器 → Renderer 渲染层插件** 中一键关闭（会自动重命名为 `plugin-manifest.json.block`），刷新或重启 VCPChat 即可生效。若合入 VCPChat 主仓库且上游要求默认关闭，在对应 PR 中将清单改名为 `plugin-manifest.json.block` 即可。

## 作者

慈珩 & 冬竹子

# AgentSoul 8.0 · 配套集成说明

本目录收录了 **AgentSoul 8.0 · 岁月有痕** 的两项可选配套组件，帮助你在不同宿主环境中按需启用可视化管理面板与侧栏心境伴侣。

> 若仅需核心人格连续性、心境衰减与成长记录能力，只需安装仓库根目录的核心插件即可，本目录内容均为**可选**。

---

## 1. 核心插件安装（VCPToolBox）

1. 将本仓库根目录的核心插件文件复制到：

   ```text
   VCPToolBox/Plugin/AgentSoulV8/
   ```

   （不需要复制 `integrations/` 与 `.git/`；请勿覆盖已有的 `config.env` 与 `data/`。）

2. 复制 `config.env.example` 为 `config.env`，按需配置启用名单与后台开关（后台反刍、闲暇时光、主动节律默认均为关闭）。
3. 在需要接入的成员人设文件中添加独立一行：

   ```text
   {{AgentSoul::成员名}}
   ```

4. 重启或重载 `VCPToolBox`。

---

## 2. VCPChat 右侧栏心境伴侣（推荐，零核心文件改动）

`vcpchat-plugin/AgentSoulSideCard/` 为原生 `renderer` 前端插件，直接挂载在 VCPChat 右侧栏首页「工具」区上方，**无需修改 VCPChat 核心源码**。

### 安装步骤

1. 将目录复制到 VCPChat 插件目录：

   ```text
   integrations/vcpchat-plugin/AgentSoulSideCard/
     → VCPChat/VCPDistributedServer/Plugin/AgentSoulSideCard/
   ```

2. 重启或刷新 VCPChat 客户端。
3. 确认 VCPChat 设置中的服务端地址（`vcpServerUrl`）与 API Key（`vcpApiKey`）指向已启用 AgentSoul 8.0 的 VCPToolBox；插件会优先通过只读接口 `GET /v1/agentsoul/status` 拉取状态，并在不可用时自动隐藏。

### 功能亮点

- 右侧栏内联全息心域星盘，支持 `[此刻]`、`[+6h]`、`[+12h]`、`[+24h]` 快捷预览。
- 点击左上角光球或星盘右下角「星舱」可在窗内展开双栏全息星舱，支持切换成员与一键跳转管理端。

---

## 3. VCPToolBox 管理面板（AdminPanel-Vue）

若你希望在 VCPToolBox 后端控制中心使用完整的 8 页签可视化管理端与 24 小时星轨推演，可按以下步骤集成 `vcptoolbox-admin/`。

### 3.1 复制文件

```text
integrations/vcptoolbox-admin/routes/admin/agentSoulV8.js
  → VCPToolBox/routes/admin/agentSoulV8.js

integrations/vcptoolbox-admin/AdminPanel-Vue/src/api/agentSoulV8.ts
  → VCPToolBox/AdminPanel-Vue/src/api/agentSoulV8.ts

integrations/vcptoolbox-admin/AdminPanel-Vue/src/views/AgentSoulManager.vue
  → VCPToolBox/AdminPanel-Vue/src/views/AgentSoulManager.vue

integrations/vcptoolbox-admin/AdminPanel-Vue/src/components/dashboard/contrib/AgentSoulCard.vue
  → VCPToolBox/AdminPanel-Vue/src/components/dashboard/contrib/AgentSoulCard.vue
```

### 3.2 注册路由入口

1. 在 `VCPToolBox/routes/adminPanelRoutes.js` 中挂载后端路由：

   ```js
   mount("/", "agentSoulV8"); // Handles /agent-soul-v8/*
   ```

2. 在 `VCPToolBox/AdminPanel-Vue/src/app/routes/components.ts` 中注册异步组件：

   ```ts
   "agent-soul-manager": () => import("@/views/AgentSoulManager.vue"),
   ```

3. 在 `VCPToolBox/AdminPanel-Vue/src/app/routes/manifest.ts` 的 `agentContent` 分组中添加侧栏菜单项（仅在启用 `AgentSoul` 插件时显示）：

   ```ts
   {
     id: "agent-soul-manager",
     routeName: "AgentSoulManager",
     path: "/agent-soul-manager",
     title: "AgentSoul 管理",
     icon: "auto_stories",
     requiresAuth: true,
     requiresPlugin: "AgentSoul",
     navGroup: "agentContent",
     showInSidebar: true,
   },
   ```

4. （可选）若启用仪表盘概览卡片 `AgentSoulCard.vue`，在 `AdminPanel-Vue/src/components/dashboard/contrib/_sdk.ts` 中导出 `agentSoulV8Api.getOverview` 供卡片只读调用。

### 3.3 重新构建前端

```bash
cd VCPToolBox/AdminPanel-Vue
npm run build
```

完成后重启 `VCPToolBox`，启用 `AgentSoul` 插件即可在左侧菜单看到 **AgentSoul 管理**。

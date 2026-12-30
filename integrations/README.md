# TimeGrain 1.1.0 · 配套集成说明

本目录收录了 **TimeGrain 1.1.0 · 岁月有痕** 的两项可选配套组件，帮助你在不同宿主环境中按需启用一屏融合三维星冕可视化管理面板与同源真三维侧栏心境伴侣。

> 若仅需核心人格连续性、心境衰减与成长记录能力，只需安装仓库根目录的核心插件即可（已内置 `routes/admin.js` 管理路由与 `configSchema` 配置表单，受 VCPToolBox 中央插件开关统一管制）；本目录内容均为**可选**界面扩展。

---

## 1. 核心插件安装（VCPToolBox）

1. 将本仓库根目录的核心插件文件复制到：

   ```text
   VCPToolBox/Plugin/TimeGrain/
   ```

   （不需要复制 `integrations/` 与 `.git/`；请勿覆盖已有的 `config.env` 与 `data/`。）

2. 复制 `config.env.example` 为 `config.env`（或直接在 VCPToolBox 插件管理界面按 `configSchema` 填写），按需配置启用名单与后台开关（后台反刍、闲暇时光、主动节律默认均为关闭）。
3. 在需要接入的成员人设文件中添加独立一行：

   ```text
   {{TimeGrain::成员名}}
   ```

4. 重启或重载 `VCPToolBox`。核心插件会通过官方 4 参数 `registerRoutes(app, adminApiRouter, pluginConfig, projectBasePath)` 自动挂载管理路由 `/admin_api/time-grain/*` 与只读状态接口 `/v1/timegrain/status`；停用插件后接口随之停止挂载，**无需修改 VCPToolBox 后端核心源码**。

---

## 2. VCPChat 右侧栏心境伴侣（推荐，零核心文件改动）

`vcpchat-plugin/TimeGrainSideCard/` 为原生 `renderer` 前端插件，直接挂载在 VCPChat 右侧栏首页「工具」区上方，**无需修改 VCPChat 核心源码**，且统一受 VCPChat 中央 **插件管理器 → Renderer 渲染层插件** 开关管制。

### 安装步骤

1. 将目录复制到 VCPChat 插件目录（与本机运行态一致，随包提供 `plugin-manifest.json`，未启用后端时自动静默隐藏）：

   ```text
   integrations/vcpchat-plugin/TimeGrainSideCard/
     → VCPChat/VCPDistributedServer/Plugin/TimeGrainSideCard/
   ```

2. 重启或刷新 VCPChat 客户端。如需随时停用，可在 **VCP 插件管理器 → Renderer 渲染层插件** 中关闭（会自动重命名为 `plugin-manifest.json.block`）；若合入 VCPChat 主仓库且上游要求默认关闭，在对应 PR 中改为 `.block` 即可。
3. 确认 VCPChat 设置中的服务端地址（`vcpServerUrl`）与 API Key（`vcpApiKey`）指向已启用 TimeGrain 1.1.0 的 VCPToolBox；插件会优先通过只读接口 `GET /v1/timegrain/status` 拉取状态，并在不可用时自动隐藏。
4. 插件同时向官方 `window.VCPContributions.commands` 注册 `timegrain.open-cockpit` 快捷命令（直达完整管理端，卸载时自动注销），并监听官方 `onChatCoreFinished` 回调自动刷新状态。

### 功能亮点

- 折叠态紧凑心境名牌内置迷你三维旋转五线谱心律徽章与实时流光心电条，点击底部屋里脉搏条可临时预览其他成员。
- 点击名牌就地展开与管理端同源的 **真三维双股五线谱星仪**（自动兼容 2.5D Canvas 降级），支持拖拽旋转、`[此刻]`、`[+6h]`、`[+12h]`、`[+24h]` 快捷推演、未完事项与纪念日提醒；收起或隐藏时主动释放 WebGL 上下文，零闲置显存。

---

## 3. VCPToolBox 管理面板（AdminPanel-Vue）

若你希望在 VCPToolBox 后端控制中心使用完整的一屏融合三维双股五线谱浑天星冕、全家岁月画卷、12 项个人状态抽屉与 24 小时星轨推演，可按以下步骤集成 `vcptoolbox-admin/`。

### 3.1 复制前端页面文件

核心插件已自带管理端后端路由 `routes/admin.js`（通过官方 4 参数 `registerRoutes` 动态挂载），**无需再向 `VCPToolBox/routes/admin/` 复制文件，也无需修改 `routes/adminPanelRoutes.js`**。仅需按需复制 Vue 管理页面与模块化特性目录：

```text
integrations/vcptoolbox-admin/AdminPanel-Vue/src/api/timeGrain.ts
  → VCPToolBox/AdminPanel-Vue/src/api/timeGrain.ts

integrations/vcptoolbox-admin/AdminPanel-Vue/src/features/timeGrain/
  → VCPToolBox/AdminPanel-Vue/src/features/timeGrain/
    (含 armillaryEngine.ts、jadeCore.ts、TimeGrainArmillaryCockpit.vue、
     TimeGrainFootprintsPanel.vue、TimeGrainMemoryBond.vue、
     TimeGrainExperienceCard.vue、TimeGrainLifeGallery.vue、
     TimeGrainEngineDrawer.vue、TimeGrainPagination.vue、
     timeGrainShared.ts、timeGrainShared.css)

integrations/vcptoolbox-admin/AdminPanel-Vue/src/views/TimeGrainManager.vue
  → VCPToolBox/AdminPanel-Vue/src/views/TimeGrainManager.vue

integrations/vcptoolbox-admin/AdminPanel-Vue/src/components/dashboard/contrib/TimeGrainCard.vue
  → VCPToolBox/AdminPanel-Vue/src/components/dashboard/contrib/TimeGrainCard.vue

(可选单元测试)
integrations/vcptoolbox-admin/AdminPanel-Vue/tests/timeGrainArmillaryV3.test.ts
integrations/vcptoolbox-admin/AdminPanel-Vue/tests/timeGrainArmillaryV4.test.ts
  → VCPToolBox/AdminPanel-Vue/tests/
```

### 3.2 注册前端路由入口

1. 在 `VCPToolBox/AdminPanel-Vue/src/api/index.ts` 中导出 API 模块：

   ```ts
   export { timeGrainApi } from "./timeGrain";
   export type * from "./timeGrain";
   ```

2. 在 `VCPToolBox/AdminPanel-Vue/src/app/routes/components.ts` 中注册异步组件：

   ```ts
   "time-grain-manager": () => import("@/views/TimeGrainManager.vue"),
   ```

3. 在 `VCPToolBox/AdminPanel-Vue/src/app/routes/manifest.ts` 中扩展按插件显示侧栏入口的能力并注册路由（仅在启用 `TimeGrain` 或兼容旧版 `AgentSoul` 插件时显示）：

   - 在 `AppRouteId` 联合类型中加入 `"time-grain-manager"`。
   - 在 `AppRouteMeta` 接口中加入可选字段 `requiresPlugin?: string | readonly string[];` 与 `aliases?: readonly string[];`。
   - 在 `APP_ROUTE_MANIFEST` 的 `agentContent` 分组中加入：

     ```ts
     {
       id: "time-grain-manager",
       routeName: "TimeGrainManager",
       path: "/time-grain-manager",
       aliases: ["/agent-soul-manager"],
       title: "TimeGrain · 岁月有痕",
       icon: "auto_stories",
       requiresAuth: true,
       requiresPlugin: ["TimeGrain", "AgentSoul"],
       navGroup: "agentContent",
       showInSidebar: true,
     },
     ```

   - 扩展 `buildSidebarNavItems` 支持按启用插件过滤：

     ```ts
     export function buildSidebarNavItems(options?: {
       enabledPluginNames?: ReadonlySet<string>;
       pluginsLoaded?: boolean;
     }): AppNavItem[] {
       // ... 遍历 APP_ROUTE_MANIFEST 时：
       if (route.requiresPlugin) {
         const required = Array.isArray(route.requiresPlugin)
           ? route.requiresPlugin
           : [route.requiresPlugin];
         if (!options?.pluginsLoaded || !required.some((name) => options?.enabledPluginNames?.has(name))) {
           continue;
         }
       }
       // ...
     }
     ```

4. 在 `VCPToolBox/AdminPanel-Vue/src/stores/app.ts` 中将 `navItems` 改为响应式计算属性：

   ```ts
   const enabledPluginNames = computed(
     () =>
       new Set(
         plugins.value
           .filter((plugin) => plugin.enabled === true)
           .map((plugin) => getPluginName(plugin))
       )
   );
   const navItems = computed<NavItem[]>(() =>
     buildSidebarNavItems({
       enabledPluginNames: enabledPluginNames.value,
       pluginsLoaded: pluginsLoaded.value,
     })
   );
   ```

5. 在 `VCPToolBox/AdminPanel-Vue/src/components/layout/Sidebar.vue` 中补充挂载时拉取插件列表（仅需以下 4 行，无需引入任何其他第三方 `pluginPanels` 改动）：

   ```ts
   onMounted(() => {
     void appStore.ensurePluginsLoaded().catch(() => {
       // 插件列表不可用时不影响原生导航显示
     });
   });
   ```

   > 若你是在维护本地多插件分叉（如已修改过 `Sidebar.vue` / `PluginConfig.vue` 接入自定义 `pluginPanels`），向官方 `VCPToolBox` 提交 TimeGrain PR 时**请勿整文件覆盖**这两个文件，仅保留上述 `ensurePluginsLoaded()` 改动即可。

6. （可选）若启用仪表盘概览卡片 `TimeGrainCard.vue`，在 `AdminPanel-Vue/src/components/dashboard/contrib/_sdk.ts` 中导出 `timeGrain: { getOverview: timeGrainApi.getOverview }`（可按需保留 `agentSoulV8` 兼容别名）与 `SoulV8Overview` / `SoulV8AgentSummary` 类型供卡片只读调用。

### 3.3 重新构建前端

```bash
cd VCPToolBox/AdminPanel-Vue
npm run build
```

完成后重启 `VCPToolBox`，启用 `TimeGrain` 插件即可在左侧菜单看到 **TimeGrain · 岁月有痕**。

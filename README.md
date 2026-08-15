# dsh-deepseek-quota — 插件文档（报告）

> DeepSeek 余额插件 · 本地定制版
> 本文档依据工作区规则 `RULES.md` 维护，每次插件更新必须同步更新本文档。

## 插件信息

| 项 | 值 |
|---|---|
| 插件名 | `dsh-deepseek-quota` |
| 当前本地版本 | **`0.4.0-local.4`** |
| npm 基线版本 | `0.4.0`（官方 registry 包） |
| 协议 | MIT |
| 状态 | ✅ 已安装并生效（web profile） |
| 归档路径（真源） | `plugins\dsh-deepseek-quota\src\package\` |
| 运行路径 | `C:\Users\Tmdytnl\.dsh\profiles\web\node_modules\dsh-deepseek-quota\` |
| 最近更新日期 | 2026-08-15 16:25（`0.4.0-local.4`） |
| 文档修订日期 | 2026-08-15 16:37 |
| 详细变更日志 | 见 `plugins\dsh-deepseek-quota\CHANGELOG.md` |

---

## 1. 概述

`dsh-deepseek-quota` 是 DeepSeek Harness（DSH）**网页界面**的官方额度插件：
在页面**右下角**以悬浮卡片形式实时显示你的 **DeepSeek API 余额**、**当前对话费用**、
**今日已消费**、**赠送余额**与**充值余额**。

本工作区在官方 0.4.0 基础上对浏览器端（`lib/client.js`）做了**本地 UI 定制**，
形成了"三形态自适应"的轻量胶囊 UI（详见第 3 节），数据与刷新逻辑保持官方原版。

> ⚠️ 安全提示：插件 = 在你机器上运行第三方代码。本插件设计上 API Key 只留在服务端、
> 不进浏览器；安装任何插件前建议先阅读 `plugins\<名称>\src\` 下的源码。

## 2. 功能特性

- 右下角悬浮卡片，注册在框架级 `shell.overlay` 槽位（纯叠加、不遮挡应用）。
- 显示**总余额**、可用状态、**当前对话费用**、**今日已消费**、**赠送余额**与**充值余额**。
- **当前对话费用**：宿主侧对每条 `assistant/message` 按官方价格表计价
  （含 2026-08-17 起峰谷定价；定价引擎移植自 [dsh-web-billing](https://github.com/bpc-oss/dsh-web-billing)，MIT），
  通过 `GET /api/deepseek-session-cost?sessionId=<id>` 返回当前会话累计费用——
  按持久化日志全量回放，包含安装前（重启前）的历史。悬停费用后的 **ⓘ** 可查看
  代入真实数值的计算公式（输入/缓存命中/输出 tokens × 单价 = 小计，单价为加权有效价 ¥/M）。
- 余额每 60 秒自动刷新、对话费用每 5 秒刷新，另提供手动刷新按钮。
- 自动跟随应用浅色/深色主题（使用 `--dsw-*` 设计变量）。
- 明确的错误状态：未配置 Key、网络失败、接口报错等。
- API Key 不出本机：浏览器只访问本地路由（由宿主侧注册）。
- **三形态自适应 UI（本地定制）**：常态胶囊 / 展开详情 / 余额徽标（见下节）。

## 3. 三形态自适应 UI（本地定制核心）

本地定制将浏览器端重设计为「白/浅蓝轻量胶囊 + 鲸鱼/海浪品牌元素」，
并实现**三种形态**（数据与刷新逻辑未改动）：

| 形态 | 触发条件 | 表现 |
|---|---|---|
| **常态（collapsed）** | 默认 | 264×84 胶囊：`● DeepSeek` + 余额 + `本次 ¥0.044` + 展开按钮 |
| **展开态（expanded）** | 点击展开 | 向下展开约 314px：会话费用 / 今日消费 / 赠送 / 充值总额 / 更新时间 / 刷新（含 ⓘ 公式 Tooltip） |
| **余额徽标态（balanceBadge）** | 窗口缩小、常态胶囊预测会侵入输入栏（`[data-composer-card]`）或明显小窗口布局 | **84×38** 徽标：只显示余额，完全不可交互（`pointer-events:none`），渲染树中无 Chevron/标题/状态点等其它元素；定位在**输入栏右侧 gutter**（右对齐、垂直居中、顶部不高于输入栏顶）；gutter 放不下 → 直接隐藏 |

关键实现：

- 形态判定为**预测布局**（含 24px 回差防抖），`window resize` + `visualViewport.resize` +
  `ResizeObserver`（根元素/`#root`/输入卡）经 rAF 节流实时驱动，拖动窗口近乎实时响应；
  5s 轮询仅作兜底；未使用 `transform: scale()`。
- 降级路径只有「正常 → 更小 → 隐藏」，**绝不上浮避让**。

## 4. 安装 / 升级 / 卸载

需要 DSH CLI 与 [pnpm](https://pnpm.io/installation)。

```cmd
:: 安装 / 升级（cmd 中运行；@latest 为升级）
dsh plugin --profile web add dsh-deepseek-quota
dsh plugin --profile web add dsh-deepseek-quota@latest

:: 卸载
dsh plugin --profile web remove dsh-deepseek-quota

:: 查看插件归属
dsh plugin --profile web why dsh-deepseek-quota
```

该包声明了 `dsh.bundle`，`dsh plugin` 会自动把它加进 profile 的 bundle 层
（无需手动改配置）。安装后：

1. 重启网页应用：`dsh web`（bundle 层在启动时读取）；
2. 打开 http://127.0.0.1:3080 并刷新页面；
3. 右下角即出现额度卡片。

> ⚠️ 升级覆盖风险：执行 `add dsh-deepseek-quota@latest` 会用官方包覆盖运行副本，
> **丢失本地 UI 定制**。升级后必须按 `CHANGELOG.md`「回滚与升级」一节，
> 将归档的 `lib\client.js` 重新同步到运行副本，并按 `RULES.md` 第 5 节更新文档。

## 5. 配置

插件读取的正是 harness 自己在用的那个 Key：`DEEPSEEK_API_KEY`
（通过凭证服务解析；在 **设置 → 模型** 页面填写，存于 `~/.dsh/.credentials.yaml`，
或在启动环境中导出）。无需其它强制配置。

### 5.1 今日消费（`今日已消费`）

DeepSeek 官方 API 没有开放用量查询接口，插件按优先级使用两种来源：

1. **官方数据（优先）**——与平台控制台相同的可按日期筛选数据。需配置可选的平台会话令牌：

   ```cmd
   :: 获取令牌：登录 https://platform.deepseek.com，打开 DevTools → Console，执行：
   ::   JSON.parse(localStorage.getItem('userToken')).value
   :: 然后写入凭证（例如追加到 ~/.dsh/.credentials.yaml）：
   ::   DEEPSEEK_PLATFORM_TOKEN: <令牌>
   ```

   配置后，宿主侧调用 `platform.deepseek.com/api/v0/usage/cost?month=&year=` 并取"今天"那一行。
   卡片显示 `今日已消费 ¥X.XX`。

2. **估算（兜底）**——未配置令牌时，宿主侧按余额差值估算
   （`max(0, 当天期初余额 − 当前余额)`，状态存于 `~/.dsh/storages/deepseek-quota-day.json`）。
   卡片显示 `今日约消费 ≈¥X.XX`，避免被误认为官方数字。

## 6. 工作原理

| 部分 | 文件 | 作用 |
|---|---|---|
| 宿主侧 | `lib/index.js` | Cordis 插件（`inject: credentials, webServer`），注册 `GET /api/deepseek-balance`（余额+今日消费）与 `GET /api/deepseek-session-cost?sessionId=<id>`（当前对话费用）；订阅 `session/event` 对每条 `assistant/message` 计价 |
| 定价 | `lib/pricing.js` | DeepSeek 官方价格引擎（政策时间表 + 峰谷定价），移植自 [dsh-web-billing](https://github.com/bpc-oss/dsh-web-billing)（MIT） |
| 浏览器侧 | `lib/client.js` | `dsh.client` 网页包，把组件注册进 `shell.overlay`；余额每 60 秒轮询、会话费用每 5 秒轮询；**本地定制所在文件** |
| 组合层 | `cordis.patch.yml` | `dsh.bundle` 补丁层，插入加载项 |

## 7. 版本历史

### 7.1 版本历史总表

| 版本 | 日期 | 类型 | 摘要 | 状态 |
|---|---|---|---|---|
| `0.4.0-local.4` | 2026-08-15 16:25 | 功能修复 | 第三态改为「余额徽标态 balanceBadge」+ 实时响应 + gutter 定位 | ✅ 当前 |
| `0.4.0-local.3` | 2026-08-15 16:10 | UI 重构 | 三形态重构：常态 / 展开态 / 碰撞态（仅余额） | 已被 local.4 取代 |
| `0.4.0-local.2` | 2026-08-15 15:28~15:49 | UI 重构 | 窗口缩放跟随（多轮迭代，`transform: scale()`） | 已被 local.3 取代 |
| `0.4.0-local.1` | 2026-08-15 15:24 | UI 重构 | 方案 A：轻盈胶囊式 UI 重设计 | 已被 local.2 取代 |
| `0.4.0` | npm 官方 | 基线 | 官方 registry 版本（发布源码归档于 `src\package\`） | 基线 |

### 7.2 各版本详细变更

#### v0.4.0-local.4（2026-08-15 16:25，当前版本）

**定向修复：第三态改为「余额徽标态（balanceBadge）」+ 实时响应 + gutter 定位**

背景：local.3 的第三态仍是 128×52 的"迷你悬浮窗"，且窗口拖动时形态切换依赖
5s 轮询/上浮避让，不符合预期。本次不重做整体 UI，仅定向修复第三态与布局响应。

1. **第三态重新定义**：状态名由 `collide`（碰撞态）改为 **`balanceBadge`（余额徽标态）**，
   三态明确为 `collapsed / expanded / balanceBadge`；徽标尺寸 128×52 → **84×38**
   （余额变长时横向自适应增宽，上限 160px，不换行）；徽标只显示余额，**独立渲染分支**
   （渲染树中无 Chevron/标题/状态点等其它元素，非 visibility/opacity 隐藏）；
   **完全不可交互**（`pointer-events: none`，不抢鼠标事件）。
2. **定位：右侧 gutter**：删除全部"上浮/局部上移/动态 bottom/发送按钮避让"逻辑；
   徽标放在输入栏右侧可用空间（`gutterW = viewportRight − composerRect.right`），
   右对齐（距右 12px）、与输入栏垂直居中、硬约束顶部不高于输入栏顶；
   **空间不足直接隐藏**，降级路径只有 `正常 → 更小 → 隐藏`。
3. **形态判定（预测布局 + 回差防抖）**：常态胶囊（264×84）是否会侵入输入栏
   （`hitsWithMargin` 相交检测）为核心判定；860×580 阈值降级为辅助保险条件；
   **24px 回差（hysteresis）** 防止临界尺寸反复拖动抖动；展开态缩小 → 直接收起；
   恢复大窗口 → 自动回 `collapsed`（不回到 expanded）。
4. **实时响应**：`window resize` + `visualViewport.resize` + `ResizeObserver`
   （根元素 / `#root` / `[data-composer-card]`）经 rAF 节流实时驱动，
   形态判定在渲染时直读真实布局——**不依赖 5s 轮询**（轮询仅作异常兜底）。
5. **wrapper 真实尺寸同步**：徽标根元素显式 `width: badgeW / height: 38`，
   不做"视觉 84×38、实际 264×84"的隐藏式结构。

改动文件：`lib/client.js`（形态判定、徽标渲染、gutter 定位、实时监听、移除上浮逻辑）
状态：✅ 已同步运行副本（SHA256 一致）

#### v0.4.0-local.3（2026-08-15 16:10，已被 local.4 取代）

**三形态重构：常态 / 展开态 / 碰撞态（仅余额）**

核心改动：**取消「上浮避让」策略**。1. 常态（收起）264×84 胶囊；2. 展开态（详情）
向下展开至约 314px；3. 碰撞态（仅余额）128×52 迷你胶囊，只显示余额、只读、
固定停靠右下角（right:16 / bottom:16）。形态判定在渲染时直读 webview 尺寸与
输入栏位置实时重算；优先级：碰撞检测 → 小窗口阈值（<860×580）→ 恢复检测
（自动回常态收起，不回到展开态）；碰撞态避让发送按钮时仅做最小局部上移；
窗口 < 460×340 时完全隐藏。

改动文件：`lib/client.js`；状态：✅ 已同步运行副本（SHA256 一致）

#### v0.4.0-local.2（2026-08-15 15:28~15:49，已被 local.3 取代）

**窗口缩放跟随（多轮迭代）**：`resize` 监听 + `transform: scale()` 等比缩小
（基准 880×620 → 1050×680 → 1250×800，锚定右下角），缩至 50% 以下隐藏；
补 `pointerEvents: "auto"`；渲染时直读尺寸自愈；`ResizeObserver` 观察根元素与
输入卡片；小窗口自动收起详情；碰撞输入栏时**上浮避让**（后由 local.3 取消）。

已知问题（local.3 已解决）：上浮避让破坏右下角稳定定位、视觉突兀、占用正文阅读空间。
改动文件：`lib/client.js`

#### v0.4.0-local.1（2026-08-15 15:24，已被 local.2 取代）

**方案 A：轻盈胶囊式 UI 重设计**：默认折叠为小型横向胶囊（264×80，白/浅蓝、
1px 浅蓝灰边框、20px 圆角、轻悬浮阴影、极淡白→浅蓝渐变），显示品牌状态点 +
`DeepSeek` + 余额 + `本次 ¥0.044`；点击卡片或右上角圆形 Chevron → 向下自然展开
（220ms 缓动），显示完整明细（四行 42px）+ 底部更新时间/刷新；品牌元素复用 DSH
官方鲸鱼 glyph + 双层低透明海浪曲线；字体四层层级；金额变长自动缩字不换行；
状态处理：加载中 `--`、失败保留上次数据仅状态点转红；**顺带修复**：旧代码引用的
未定义 `dsh-quota-spin` 关键帧（刷新旋转从未生效），现由组件自注入
（`dsh-quota-spin` / `dsh-quota-num-in`）。

改动文件：`lib/client.js`（整体重写浏览器端 UI，数据/轮询/格式化/公式 Tooltip 逻辑未动）

#### v0.4.0（npm 官方基线）

官方 registry 版本，发布源码归档于 `plugins\dsh-deepseek-quota\src\package\`。
`package.json` 的 `version` 保持 `0.4.0` 不变。

## 8. 当前状态快照（校验）

| 项 | 值 |
|---|---|
| 当前本地版本 | `0.4.0-local.4` |
| npm 基线版本 | `0.4.0` |
| `lib\client.js` SHA256（归档 = 运行副本） | `7F5EBE12C8C3616697D129871FE749A92D062C7B9234D3A2F058A20C717D7F83` |
| 归档文件 | `plugins\dsh-deepseek-quota\src\package\lib\client.js` |
| 运行副本 | `C:\Users\Tmdytnl\.dsh\profiles\web\node_modules\dsh-deepseek-quota\lib\client.js` |
| 校验方法 | `Get-FileHash` 对比两文件 SHA256 一致（校验于 2026-08-15 16:37，✅ 一致） |

> 每次同步后请重新记录上方哈希与校验时间。

## 9. 维护与更新流程

按工作区规则 `RULES.md` 第 5 节执行：

1. 修改归档真源 `src\package\lib\client.js`（或 `index.js` / `pricing.js`）；
2. 同步运行副本 `C:\Users\Tmdytnl\.dsh\profiles\web\node_modules\dsh-deepseek-quota\lib\` 对应文件，
   并校验 SHA256 一致；
3. 本地版本 bump 为 `0.4.0-local.(N+1)`；
4. 更新本文档（信息表 / 版本历史总表 / 详细变更 / 状态快照）；
5. 更新 `CHANGELOG.md`；
6. 更新顶层 `README.md`「已安装插件」表格；
7. 重启 `dsh web`（修改 `lib\client.js` 后需重新生成客户端 bundle 哈希）并硬刷新页面验证。

> 💡 官方包升级/卸载的**事实记录**由 `scripts\sync-plugin-docs.mjs` 自动完成
> （通过 `install-plugin.cmd` / `uninstall-plugin.cmd` 或手动运行 `sync-plugin-docs.cmd`）。

## 10. 相关文件索引

| 文件 | 说明 |
|---|---|
| `plugins\dsh-deepseek-quota\README.md` | 本文档（插件主文档） |
| `plugins\dsh-deepseek-quota\CHANGELOG.md` | 详细变更日志 |
| `plugins\dsh-deepseek-quota\src\package\lib\client.js` | 浏览器侧（本地定制真源） |
| `plugins\dsh-deepseek-quota\src\package\lib\index.js` | 宿主侧 |
| `plugins\dsh-deepseek-quota\src\package\lib\pricing.js` | 定价引擎 |
| `plugins\dsh-deepseek-quota\src\package\cordis.patch.yml` | bundle 补丁层 |
| `plugins\dsh-deepseek-quota\src\package\README.md` | 官方原版 README（中英双语） |
| `plugins\.plugin-registry.json` | 插件版本注册表（由同步脚本维护） |
| `scripts\sync-plugin-docs.mjs` | 文档自动同步脚本 |
| `RULES.md` | 工作区插件文档规则 |
| `README.md` | 工作区顶层说明（含「已安装插件」表格） |

---

*本文档依据 `RULES.md` 维护。版本历史与 `CHANGELOG.md` 保持一致。*

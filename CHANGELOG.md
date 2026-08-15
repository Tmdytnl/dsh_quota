# dsh-deepseek-quota 变更记录（本地定制版）

> 本文档记录 `dsh-deepseek-quota` 在官方 npm 包基础上的**本地定制变更**，用于插件管理的
> 版本追溯与回滚。归档目录：`plugins\dsh-deepseek-quota\`。

## 版本方案

| 版本 | 含义 |
|---|---|
| `0.4.0` | npm 官方版本（registry 包），发布源码归档于 `plugins\dsh-deepseek-quota\src\package\` |
| `0.4.0-local.N` | 本地定制版本：在官方 0.4.0 基础上修改浏览器端 `lib/client.js` 得到 |

**版本约定**：

- 包内 `package.json` 的 `version` 字段**保持 0.4.0 不变**，避免影响 web profile 的依赖
  解析（`"dsh-deepseek-quota": "^0.4.0"`）；本地定制版本号仅在本文件与顶层 `README.md` 记录。
- 每次定制同时修改两处文件并保持字节一致（SHA256 校验）：
  1. 归档（真源）：`plugins\dsh-deepseek-quota\src\package\lib\client.js`
  2. 运行副本：`C:\Users\Tmdytnl\.dsh\profiles\web\node_modules\dsh-deepseek-quota\lib\client.js`
- 修改 `lib/client.js` 后需**重启 dsh web**（启动时重新生成客户端 bundle 哈希）并硬刷新页面才生效。

---

## v0.4.0-local.4（2026-08-15 16:25，当前版本）

### 定向修复：第三态改为「余额徽标态（balanceBadge）」+ 实时响应 + gutter 定位

**背景**：local.3 的第三态仍是 128×52 的"迷你悬浮窗"，且窗口拖动时形态切换依赖
5s 轮询/上浮避让，不符合预期。本次不重做整体 UI，仅定向修复第三态与布局响应。

**1. 第三态重新定义（命名 + 语义）**

- 状态名由 `collide`（碰撞态）改为 **`balanceBadge`（余额徽标态）**，三态明确为
  `collapsed / expanded / balanceBadge`（`hidden` 为内部渲染结果，不计入用户概念形态）；
- 徽标尺寸 **128×52 → 84×38**（余额变长时横向自适应增宽，上限 160px，不换行）；
- 徽标只显示余额，**独立渲染分支**：DOM/React 渲染树中**不存在** Chevron/标题/状态点/
  "本次"/刷新/详情等任何其它元素（非 visibility/opacity 隐藏）；
- **完全不可交互**：`pointer-events: none`，不抢鼠标事件、不挡输入、不挡发送按钮。

**2. 定位：右侧 gutter（彻底取消上浮避让）**

- 删除全部"上浮/局部上移/动态 bottom/发送按钮避让"逻辑（含 `sendRect`、`miniBottom`、
  `bottomOffset` 等）；
- 徽标放在**输入栏右侧可用空间**：`gutterW = viewportRight - composerRect.right`，
  徽标右对齐（距右 12px）、与输入栏**垂直居中**（badgeCenterY ≈ composerCenterY），
  硬约束顶部不高于输入栏顶 —— 绝不悬浮到正文区域；
- **空间不足直接隐藏**：gutter 放不下或垂直放不下 → `hidden`，降级路径只有
  `正常 → 更小 → 隐藏`，没有"上移"。

**3. 形态判定（预测布局 + 回差防抖）**

- 核心判定改为**预测布局**：常态胶囊（264×84）放在右下角是否会侵入输入栏
  （`hitsWithMargin` 相交检测），不等真正压住才切换；
- 固定 860×580 阈值降级为**辅助保险条件**（仅兜底"明显小窗口布局"），不再是核心；
- **回差（hysteresis）**：进入徽标态按真实相交判定；退出需额外 24px 余量 +
  辅助阈值恢复 30px，防止临界尺寸反复拖动时 collapsed ↔ balanceBadge 抖动；
- 展开态缩小 → 直接 `setOpen(false)` → 按剩余空间进徽标态或隐藏，不移动详情卡片；
- 恢复大窗口 → 自动回 `collapsed`（不回到 expanded）。

**4. 实时响应（窗口拖动近乎实时）**

- `window resize` + **`visualViewport.resize`**（桌面 WebView 双保险）+
  `ResizeObserver`（观察根元素 / `#root` 内容根 / `[data-composer-card]`）；
- 事件经 `requestAnimationFrame` 节流后触发重渲染，形态判定在渲染时直读真实布局
  实时重算 —— **不依赖 5s 轮询**；5s 轮询仅作为异常兜底；
- 未使用 `transform: scale()`（离散三态响应式布局）。

**5. wrapper 真实尺寸随状态同步**

- 徽标根元素显式 `width: badgeW / height: 38`，真实 wrapper 即 84×38，不做
  "视觉 84×38、实际 264×84" 的隐藏式结构。

**改动文件**：`lib/client.js`（形态判定、徽标渲染、gutter 定位、实时监听、移除上浮逻辑）
**状态**：✅ 已同步运行副本（SHA256 一致）

---

## v0.4.0-local.3（2026-08-15 16:10，已被 local.4 取代）

### 三形态重构：常态 / 展开态 / 碰撞态（仅余额）

**核心改动：取消「上浮避让」策略。** 此前窗口缩小时卡片会整体上浮到输入栏上方避让，
观感突兀且占用正文阅读空间。现改为：

1. **常态（收起）**：264×84 胶囊 —— `● DeepSeek` + 余额 + `本次 ¥0.044` + 展开按钮；
2. **展开态（详情）**：向下展开至约 314px，显示会话费用 / 今日消费 / 赠送 / 充值总额 /
   更新时间 / 刷新按钮（含 ⓘ 费用公式 Tooltip）；
3. **碰撞态（仅余额）**：窗口缩小、卡片与输入栏本体（`[data-composer-card]`）实际相交，
   或窗口 < 860×580（右下角安全空间不足）时自动切换 —— 128×52 迷你胶囊，**只显示余额**，
   只读、不可展开、点击无操作、固定停靠右下角（right:16 / bottom:16）。

**关键实现**：

- 形态判定在**渲染时直读** webview 尺寸与输入栏位置实时重算（5s 轮询重渲染自愈），
  `window resize` 监听 + `ResizeObserver`（观察根元素与输入卡片）双保险触发重渲染；
- 优先级：① 碰撞检测（常态矩形 vs 输入卡矩形相交）→ ② 小窗口阈值（<860×580）→
  ③ 恢复检测（碰撞消失且空间足够 → 自动回常态收起，**不回到展开态**）；
- 展开态发生碰撞时先强制收起（`setOpen(false)`），再按上述规则判定形态；
- 碰撞态避让**发送按钮**（输入卡内最靠右的可见 `<button>`）时仅做最小局部上移，
  不整卡上浮；窗口 < 460×340 时完全隐藏；
- 视觉沿用方案 A：白/浅蓝、18px 圆角、轻阴影、极淡海浪 + 官方鲸鱼 glyph（22px/透明度 0.22）。

**改动文件**：`lib/client.js`（形态判定、碰撞态渲染、移除缩放/上浮逻辑）
**状态**：✅ 已同步运行副本（SHA256 一致）

---

## v0.4.0-local.2（2026-08-15 15:28 ~ 15:49，已被 local.3 取代）

### 窗口缩放跟随（多轮迭代）

| 迭代 | 时间 | 内容 |
|---|---|---|
| 初版 | 15:28 | `resize` 监听 + `transform: scale()` 等比缩小（基准 880×620，锚定右下角），缩至 50% 以下隐藏 |
| 迭代1 | 15:34 | 补 `pointerEvents: "auto"`（shell.overlay 默认点击穿透，此前该属性被遗漏） |
| 迭代2 | 15:40 | 基准改为 1050×680；渲染时直读尺寸自愈；`ResizeObserver` 观察根元素；小窗口自动收起详情 |
| 迭代3 | 15:49 | 基准 1250×800；`ResizeObserver` 增加观察输入卡片；碰撞输入栏时**上浮避让**（后由 local.3 取消） |

**已知问题（local.3 已解决）**：上浮避让破坏右下角稳定定位、视觉突兀、占用正文阅读空间。

**改动文件**：`lib/client.js`

---

## v0.4.0-local.1（2026-08-15 15:24）

### 方案 A：轻盈胶囊式 UI 重设计

- 默认折叠为**小型横向胶囊**（264×80，白/浅蓝、1px 浅蓝灰边框、20px 圆角、轻悬浮阴影、
  极淡白→浅蓝渐变），仅显示高频信息：品牌状态点 + `DeepSeek` + 余额 + `本次 ¥0.044`；
- 点击卡片或右上角圆形 Chevron → **向下自然展开**（220ms 缓动：maxHeight/opacity/位移 +
  Chevron 旋转），显示完整明细（四行 42px，图标 + 标签 + 右对齐金额）+ 底部更新时间/刷新；
- 品牌元素：复用 DSH 官方 wordmark 鲸鱼 glyph（`dsh-client-ui-primitives` 的
  `dsh-wordmark-whale-clip`）+ 双层低透明海浪曲线，折叠态 24px/展开态 40px，透明度 ≤0.36；
- 字体四层层级（深蓝黑主数字 / 深灰蓝 / 中灰蓝 / 浅灰蓝）；金额变长自动缩字不换行；
- 状态处理：加载中 `--`；失败保留上次数据、仅状态点转红 + `更新失败` Tooltip；
  数字变化轻微淡入（`dsh-quota-num-in`）；
- **顺带修复**：旧代码引用了未定义的 `dsh-quota-spin` 关键帧（刷新旋转从未真正生效），
  现由组件自注入 `@keyframes`（`dsh-quota-spin` / `dsh-quota-num-in`）。

**改动文件**：`lib/client.js`（整体重写浏览器端 UI，数据/轮询/格式化/公式 Tooltip 逻辑未动）

---

## 回滚与升级

- **回滚到官方版**：`dsh plugin --profile web remove dsh-deepseek-quota` 后重新
  `dsh plugin --profile web add dsh-deepseek-quota`（或 `add dsh-deepseek-quota@0.4.0`）。
- **升级覆盖风险**：执行 `add dsh-deepseek-quota@latest` 会覆盖运行副本、丢失本地定制；
  升级后需将归档的 `lib/client.js` 重新同步到运行副本（顶层 README 备注②）。
- **恢复本地定制**：归档 `plugins\dsh-deepseek-quota\src\package\lib\client.js` 即当前定制
  真源，拷贝覆盖运行副本即可。

---

## 当前状态（校验快照）

| 项 | 值 |
|---|---|
| 当前本地版本 | `0.4.0-local.4` |
| npm 基线版本 | `0.4.0` |
| `lib/client.js` SHA256（归档 = 运行副本） | `7F5EBE12C8C3616697D129871FE749A92D062C7B9234D3A2F058A20C717D7F83` |
| 归档文件 | `plugins\dsh-deepseek-quota\src\package\lib\client.js` |
| 运行副本 | `C:\Users\Tmdytnl\.dsh\profiles\web\node_modules\dsh-deepseek-quota\lib\client.js` |
| 校验方法 | `Get-FileHash` 对比两文件 SHA256 一致 |

> 校验时间：2026-08-15 16:25 之后。每次同步后请重新记录上方哈希。

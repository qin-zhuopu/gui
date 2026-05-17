# 月结 DAG — 聊天交互时序

> 三个角色：**用户**（发起操作、点击按钮）、**AI**（SSE token 流响应）、**通知**（SSE 长连接异步推送）。
>
> 场景：C001 杰瑞集团总部，基于当前 mock executor（Z11 固定异常，其余 check-retry 自动通过）。
>
> 所有 AI 回复都是纯 Markdown，通过 `streamMarkdown` 按 token 颗粒度 SSE 输出，前端渐进式渲染。
> 操作卡片通过 `show-widget` 围栏嵌入，前端用 iframe 沙箱渲染。

## 生成式 UI 卡片结构

每个需要人工决策的通知，渲染为一个结构化卡片（`show-widget`）：

```
┌─────────────────────────────────────────────┐
│ 上部分：任务数据区                            │
│ ┌─────────────────────────────────────────┐ │
│ │ 节点标识 + 名称 + 状态标签               │ │
│ │ 任务描述 / 异常详情 / 数据表格           │ │
│ └─────────────────────────────────────────┘ │
├─────────────────────────────────────────────┤
│ 下部分：决策输入区                            │
│ ┌─────────────────────────────────────────┐ │
│ │ [备注] ____________________________     │ │
│ │                                         │ │
│ │ [确认完成]  [强制跳过]                   │ │
│ └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

### 上部分：任务数据区

根据节点的 `taskType` 和当前 `data` 渲染不同内容：

| 任务类型 | 数据区内容 |
|---------|-----------|
| `manual-confirm` | 节点名称 + 操作指引文本（如"请确认本月所有记账凭证是否已录入完毕"） |
| `check-retry`（首次异常） | 节点名称 + 异常摘要 + 异常数据表格（如凭证号/金额/问题） |
| `check-retry`（retry 后仍异常） | 节点名称 + "第 N 次重试" + 剩余异常详情 |

### 下部分：决策输入区

所有卡片统一包含：

1. **备注输入框**（单行 input）— 用户可选填决策理由/备注
2. **操作按钮**（按任务类型不同）

| 任务类型 | 按钮 | actionId 格式 | 样式 |
|---------|------|--------------|------|
| `manual-confirm` | 确认完成 | `approve:{companyCode}:{nodeId}` | 主色（橙） |
| `manual-confirm` | 强制跳过 | `skip:{companyCode}:{nodeId}` | 危险（红边） |
| `check-retry` | 同意 | `approve:{companyCode}:{nodeId}` | 主色（橙） |
| `check-retry` | 已修复请重试 | `retry:{companyCode}:{nodeId}` | 默认（灰边） |
| `check-retry` | 跳过 | `skip:{companyCode}:{nodeId}` | 危险（红边） |

按钮点击时，将备注框的值一并提交：`postMessage({type:'action', actionId:'...', remark:'用户填写的备注'})`

## 完整时序

| # | 角色 | 内容 | 生成式 UI |
|---|------|------|-----------|
| 1 | 用户 | 待办 | — |
| 2 | AI | 月结任务已初始化。当前 4 家公司待处理：（Markdown 表格） | **表格**：公司/编码/状态 |
| 3 | 用户 | C001 | — |
| 4 | AI | 好的，正在启动 **杰瑞集团总部** 的月结流程。 | 无 |
| 5 | 通知 | Z10 决策卡片 | **卡片 widget**：数据区（操作指引）+ 决策区（备注 + 确认/跳过） |
| 6 | 用户 | 点击 **[确认完成]** | — |
| 7 | AI | ✅ [Z10] 确认完成 | 无 |
| 8 | 通知 | Z11 决策卡片（异常） | **卡片 widget**：数据区（异常表格）+ 决策区（备注 + 同意/重试/跳过） |
| 9 | 用户 | 点击 **[已修复请重试]** | — |
| 10 | AI | ✅ [Z11] 重试中 | 无 |
| 11 | 通知 | Z11 决策卡片（第 2 次异常） | **卡片 widget**：数据区（剩余异常）+ 决策区（备注 + 同意/重试/跳过） |

> **Z11 首次执行 bug 修复**：Z11 首次执行时使用 `mockExecutor` 返回 3 条异常（#1042 借贷不平、#1078 缺少附件、#1103 科目使用错误），retry 后使用 `mockRetryExecutor` 返回剩余异常。此前首次执行时 executor 选择错误导致无异常数据。
| 12 | 用户 | 点击 **[跳过]**，备注"尾差后续追溯" | — |
| 13 | AI | ✅ [Z11] 已跳过（备注：尾差后续追溯） | 无 |
| 14 | 通知 | Z12 决策卡片 | **卡片 widget**：数据区（操作指引）+ 决策区（备注 + 确认/跳过） |
| 15 | 用户 | 点击 **[确认完成]** | — |
| 16 | AI | ✅ [Z12] 确认完成 | 无 |
| 17 | 通知 | Z13 决策卡片 | **卡片 widget**：数据区（操作指引）+ 决策区（备注 + 确认/跳过） |
| 18 | 用户 | 点击 **[确认完成]** | — |
| 19 | AI | ✅ [Z13] 确认完成 | 无 |
| 20 | 系统 | ✅ **[Z14]** 自动结转损益 已完成 | — |
| 21 | 系统 | ✅ **[Z15]** 自动汇兑损益 已完成 | — |
| 22 | 通知 | Z16 决策卡片 | **卡片 widget**：数据区（操作指引）+ 决策区（备注 + 确认/跳过） |
| 23 | 用户 | 点击 **[确认完成]** | — |
| 24 | AI | ✅ [Z16] 确认完成 | 无 |
| 25-33 | 系统 | ✅ Z17-Z25 各节点自动完成 | — |
| 34 | 通知 | 🎉 **杰瑞集团总部 (C001) 月结流程已全部完成**，共 16 个节点，其中 1 个跳过。 | 无 |

## 生成式 UI 清单

| 出现位置 | Widget 类型 | 数据区 | 决策区 | 触发条件 |
|---------|------------|--------|--------|---------|
| #2 | Markdown 表格 | 公司列表 | — | 初始化 |
| #5 | 决策卡片 | 操作指引："请确认本月所有记账凭证…" | 备注 + `[确认完成]` `[强制跳过]` | Z10 pending_human |
| #8 | 决策卡片 | 异常摘要 + 表格："凭证 #1042 借贷不平…" | 备注 + `[同意]` `[已修复请重试]` `[跳过]` | Z11 pending_human（异常） |
| #11 | 决策卡片 | "第 2 次重试，凭证 #1042 仍不平" | 备注 + `[同意]` `[已修复请重试]` `[跳过]` | Z11 retry 后再次异常 |
| #14 | 决策卡片 | 操作指引："请确认本月各项费用…" | 备注 + `[确认完成]` `[强制跳过]` | Z12 pending_human |
| #17 | 决策卡片 | 操作指引："系统已自动生成折旧…" | 备注 + `[确认完成]` `[强制跳过]` | Z13 pending_human |
| #22 | 决策卡片 | 操作指引："损益结转和汇兑损益已完成…" | 备注 + `[确认完成]` `[强制跳过]` | Z16 pending_human |
| 未初始化 | 按钮 | — | `[初始化月结任务]` | 用户输入无法识别 |

## 决策卡片 HTML 结构

每个节点的卡片内容由 mock executor 返回的 `data.widgetHtml` 决定——**不是固定模板，而是根据节点数据动态渲染**。

```
mock-executor.ts
  → 返回 { widgetHtml: "节点特有的 HTML 片段", error?, instruction? }

chat-renderer.ts → buildDecisionCard()
  → 组装：Header（节点标识）+ Body（widgetHtml）+ Footer（备注+按钮）
```

### 各节点的卡片数据区内容

| 节点 | 数据区渲染 |
|------|-----------|
| Z10 记账凭证录入 | 检查要点清单（4项）+ 统计摘要（156张/¥12,450,000） |
| Z11 凭证审核（首次） | 异常凭证表格（3行：凭证号/问题/金额）+ AI 建议 |
| Z11 凭证审核（重试） | 剩余异常表格（1行）+ 跳过建议 |
| Z12 费用计提 | 计提明细表格（4行：科目/金额/状态）+ 合计 |
| Z13 折旧摊销 | 双列数字卡片（固定资产¥125,000 / 无形资产¥38,000）+ 凭证号 |
| Z16 期末调整 | 已完成项清单 + 待确认提示 |

### 卡片整体结构

```html
<div class="decision-card">
  <!-- Header：节点标识 + 名称 + 状态标签 -->
  <div class="card-header">
    <span class="node-badge">Z11</span>
    <span class="node-name">凭证审核</span>
    <span class="status-tag error">异常</span>
  </div>

  <!-- Body：数据区（由 widgetHtml 动态渲染，每个节点不同） -->
  <div class="card-body">
    <!-- Z11 示例：异常凭证表格 + AI 建议 -->
    <table>凭证号 | 问题 | 金额</table>
    <div class="ai-tip">💡 建议：#1042 差额通常为尾差...</div>
  </div>

  <!-- Footer：决策输入区（统一结构） -->
  <div class="card-footer">
    <input placeholder="备注（选填）" />
    <div class="buttons">
      <button onclick="submitDecision('approve')">同意</button>
      <button onclick="submitDecision('retry')">已修复请重试</button>
      <button onclick="submitDecision('skip')">跳过</button>
    </div>
  </div>
</div>
```

### 设计原则

1. **数据区动态渲染** — 每个节点的 `widgetHtml` 不同，由 mock executor（或真实业务逻辑）生成
2. **决策区统一结构** — 备注输入框 + 按钮组，所有节点一致
3. **高密度信息** — 卡片内用表格、数字卡片、清单等紧凑布局，一屏说清问题
4. **全部是 show-widget 围栏** — 前端不写死任何 UI，所有卡片都是后端生成的 HTML

## 渲染机制

```
后端 chat-renderer.ts
  → renderNotify(notify) 生成决策卡片 Markdown（含 show-widget 围栏）
  → streamMarkdown(res, markdown) 按 token SSE 输出

前端 StreamingMessage.vue
  → 逐 token 拼接 → 检测 show-widget 围栏
  → WidgetRenderer.vue iframe 沙箱渲染 widget_code
    - sandbox="allow-scripts allow-same-origin"
    - 消息监听在 setup 阶段注册（不等 onMounted，避免错过 iframe 的 widget:ready）
    - iframe 内 ResizeObserver 监听高度变化 → postMessage → 父窗口同步高度
  → 用户填写备注 + 点击按钮
  → parent.postMessage({type:'action', actionId, remark})
  → 前端监听 → 提交决策到后端

前端 MonthlyCloseDag.vue
  → MutationObserver 监听消息区 DOM 变化（含 widget resize 导致的 style 属性变化）
  → 自动 scrollToBottom()
```

## data-testid 清单（E2E 断言用）

### 页面级

| testid | 元素 | 用途 |
|--------|------|------|
| `mc-dag-page` | 根容器 | 页面渲染验证 |
| `dag-header` | 头部 | — |
| `dag-title` | 标题 | 断言 = "财务月结" |
| `dag-reset-btn` | 重置按钮 | 调试操作 |
| `dag-messages` | 消息列表区 | 文本断言 |
| `dag-welcome` | 欢迎消息 | 初始状态 |
| `dag-input-area` | 输入区 | — |
| `dag-input` | 输入框 | 用户输入 |
| `dag-send-btn` | 发送按钮 | — |
| `dag-suggestion-init` | 初始化建议按钮 | 首次操作 |

### 决策按钮（DAG 版直接渲染）

| testid 格式 | 示例 | 用途 |
|------------|------|------|
| `action-{decision}:{companyCode}:{nodeId}` | `action-approve:C001:Z10` | 点击提交决策 |

### Widget 渲染（SSE 流版）

| testid | 元素 | 用途 |
|--------|------|------|
| `streaming-message-container` | StreamingMessage 根 | 流式消息渲染 |
| `text-segment-{index}` | 文本段 | 纯文本内容 |
| `widget-renderer-{title}` | WidgetRenderer 容器 | widget 渲染 |
| `widget-iframe` | iframe | 沙箱容器 |
| `streaming-dots-indicator` | 流式加载指示器 | 加载中状态 |

### iframe 内部（通过 frame.locator 定位）

| 选择器 | 元素 | 用途 |
|--------|------|------|
| `#__root` | widget 根容器 | 内容渲染验证 |
| `#remark-{nodeId}` | 备注输入框 | 用户输入备注 |
| `button` | 操作按钮 | 点击提交决策 |
| `[data-testid="widget-root"]` | widget 根 | — |
| `[data-testid="widget-content"]` | finalize 后的内容容器 | — |

### 决策卡片 DOM（iframe 内 data-testid，通过 frame.locator 定位）

| testid 格式 | 元素 | 用途 |
|------------|------|------|
| `card-{nodeId}` | 卡片根容器 | 整体可见性断言 |
| `card-header-{nodeId}` | 卡片头部 | Header 区域 |
| `card-badge-{nodeId}` | 节点编号标签（如 Z10） | 标识节点 |
| `card-name-{nodeId}` | 节点名称 | 显示任务名 |
| `card-status-{nodeId}` | 状态标签（待确认/异常） | 状态断言 |
| `card-body-{nodeId}` | 数据区 | 业务数据内容 |
| `card-footer-{nodeId}` | 决策输入区 | 备注 + 按钮容器 |
| `card-remark-{nodeId}` | 备注输入框 | toBeEditable 断言 |
| `card-actions-{nodeId}` | 按钮组容器 | 操作区域 |
| `card-btn-approve-{nodeId}` | 确认/同意按钮 | toBeEnabled + 点击 |
| `card-btn-retry-{nodeId}` | 重试按钮（仅 check-retry） | toBeEnabled + 点击 |
| `card-btn-skip-{nodeId}` | 跳过按钮 | toBeEnabled + 点击 |

## 设计原则总结

1. **数据结构先行** — 先定义 `NodeSchema`（dataFields + decisionForm），再写 mock 和渲染
2. **数据与渲染分离** — `node-schemas.ts`（数据）、`widget-builder.ts`（HTML）、`chat-renderer.ts`（组装）各司其职
3. **通用接口暴露** — `/api/mc/schema`、`/api/mc/mock-data`、`/api/mc/widget-preview` 与业务无关
4. **Mock 即契约** — mock 数据必须符合 schema 字段定义，单元测试验证
5. **Widget 全部是 show-widget 围栏** — 前端不写死业务 UI，所有卡片由后端根据数据动态生成
6. **高密度信息** — 卡片用表格/数字卡片/清单紧凑布局，一屏说清问题和决策
7. **备注统一** — 所有决策卡片都有备注输入框，用户可选填理由
8. **iframe 沙箱隔离** — WidgetRenderer 使用 `sandbox="allow-scripts allow-same-origin"`，消息监听在 setup 阶段注册（不等 onMounted，避免错过 widget:ready）
9. **DOM 可测试性** — 决策卡片内所有关键 DOM 都有 `data-testid`（card-{nodeId} 系列），E2E 可逐个断言可见性、可交互性
10. **自动滚动** — MonthlyCloseDag.vue 用 MutationObserver 监听 widget resize 引起的 DOM 变化，自动滚动聊天窗口到底部

## 通道说明

| 通道 | 方向 | 用途 |
|------|------|------|
| `GET /api/mc/chat/send?message=` | 前端→后端 | 用户文本输入，返回 SSE token 流 |
| `GET /api/mc/chat/action?actionId=&remark=` | 前端→后端 | 按钮点击（含备注），返回 SSE token 流 |
| `GET /api/mc/events` | 后端→前端 | SSE 长连接，推送 notify/node_done/task_complete |
| `POST /api/mc/init` | 前端→后端 | 初始化任务 |
| `POST /api/mc/start` | 前端→后端 | 启动公司月结 |
| `POST /api/mc/submit` | 前端→后端 | 提交决策（含 remark） |
| `POST /api/mc/reset` | 前端→后端 | 重置任务 |

## 与 E2E 测试的对应关系

| 时序步骤 | E2E 测试覆盖 |
|---------|-------------|
| #1-#2 初始化 | `monthly-close-dag.spec.ts` → "点击初始化按钮" |
| #3-#5 启动+Z10 | `monthly-close-dag.spec.ts` → "输入公司编码" |
| #5 Z10 卡片 DOM 完整性 | `monthly-close-dag-widget.spec.ts` → "Z10 卡片数据区包含凭证统计信息"（card-* testid 逐个断言） |
| #6-#13 Z10确认→Z11跳过 | `monthly-close-dag.spec.ts` → "确认 Z10 → Z11" |
| #8 Z11 异常卡片 DOM 完整性 | `monthly-close-dag-widget.spec.ts` → "Z11 异常卡片所有 DOM 元素可见、可交互、无滚动条" |
| #1-#34 完整流程 | `happy-monthly-close-dag.spec.ts` → "C001 从初始化到流程完成" |

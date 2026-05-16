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

```html
<!-- show-widget 围栏内的 widget_code -->
<div class="decision-card">
  <!-- 数据区 -->
  <div class="card-header">
    <span class="node-badge">Z11</span>
    <span class="node-name">凭证审核</span>
    <span class="status-tag error">异常</span>
  </div>
  <div class="card-body">
    <p>发现 3 张凭证异常：</p>
    <table>...</table>
  </div>

  <!-- 决策区 -->
  <div class="card-footer">
    <input type="text" class="remark-input" placeholder="备注（选填）" id="remark-{nodeId}" />
    <div class="action-buttons">
      <button class="btn-primary" onclick="submit('approve')">同意</button>
      <button class="btn-default" onclick="submit('retry')">已修复请重试</button>
      <button class="btn-danger" onclick="submit('skip')">跳过</button>
    </div>
  </div>
</div>

<script>
function submit(decision) {
  const remark = document.getElementById('remark-{nodeId}').value
  parent.postMessage({type:'action', actionId: decision + ':{companyCode}:{nodeId}', remark}, '*')
}
</script>
```

## 渲染机制

```
后端 chat-renderer.ts
  → renderNotify(notify) 生成决策卡片 Markdown（含 show-widget 围栏）
  → streamMarkdown(res, markdown) 按 token SSE 输出

前端 StreamingMessage.vue
  → 逐 token 拼接 → 检测 show-widget 围栏
  → WidgetRenderer.vue iframe 沙箱渲染 widget_code
  → 用户填写备注 + 点击按钮
  → parent.postMessage({type:'action', actionId, remark})
  → 前端监听 → 提交决策到后端
```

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
| #6-#13 Z10确认→Z11跳过 | `monthly-close-dag.spec.ts` → "确认 Z10 → Z11" |
| #1-#34 完整流程 | `happy-monthly-close-dag.spec.ts` → "C001 从初始化到流程完成" |

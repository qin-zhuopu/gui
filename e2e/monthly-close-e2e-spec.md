# 财务月结生成式 UI — E2E 测试 Spec

> 前后端开发的测试契约。前端按此规范添加 `data-testid`，后端按此输出 SSE 事件，E2E 测试按此获取 DOM 并断言。

## 1. 页面布局与组件层级

```
MonthlyClose.vue (monthly-close-page)
├── Header (mc-header)
│   ├── 标题 (mc-header-title) "总账月结助手"
│   ├── 当前公司 (mc-header-company)
│   └── 重置按钮 (mc-header-reset)
│
├── [初始态] 待办列表 (mc-todo-list)
│   ├── 待办卡片 (mc-todo-item-{code})
│   │   ├── 公司名 (mc-todo-name-{code})
│   │   ├── 进度 (mc-todo-progress-{code})
│   │   ├── 状态文本 (mc-todo-status-{code})
│   │   └── 开始按钮 (mc-todo-start-{code})
│   └── (重复 N 个公司)
│
└── [工作流态] 双栏布局 (mc-workspace)
    ├── 左侧 ChatPanel (mc-chat-panel)
    │   ├── 消息列表 (mc-messages)
    │   │   ├── AI 消息 (mc-msg-{id} data-role="ai")
    │   │   ├── 用户消息 (mc-msg-{id} data-role="user")
    │   │   ├── 系统消息 (mc-msg-{id} data-role="system")
    │   │   ├── 阶段分隔 (mc-stage-{phase})
    │   │   └── 操作卡片 (mc-action-{taskId})
    │   │       └── 操作按钮 (mc-action-btn-{taskId}-{actionId})
    │   ├── 打字指示器 (mc-typing)
    │   └── 用户输入 (mc-user-input)
    │       ├── 输入框 (mc-input-field)
    │       └── 发送按钮 (mc-input-send)
    │
    └── 右侧 DataPanel (mc-data-panel)
        ├── Tab 栏 (mc-tab-bar)
        │   └── Tab 项 (mc-tab-{tabId} data-active="true|false")
        └── Tab 内容 (mc-tab-content)
            └── WidgetRenderer → iframe (widget-iframe)
                └── iframe 内 #__root (widget-root)
```

## 2. data-testid 命名规范

### 2.1 命名模式

| 模式 | 说明 | 示例 |
|------|------|------|
| `mc-{element}` | 页面级元素 | `mc-header`, `mc-workspace` |
| `mc-{element}-{id}` | 动态列表项 | `mc-todo-item-C001`, `mc-msg-abc123` |
| `mc-action-btn-{taskId}-{actionId}` | 嵌套动态元素 | `mc-action-btn-Z10-confirm` |
| `mc-stage-{phase}` | 阶段分隔 | `mc-stage-1`, `mc-stage-2` |
| `mc-tab-{tabId}` | Tab 项 | `mc-tab-dashboard`, `mc-tab-rvtable` |

前缀 `mc-` = monthly-close，与项目中已有的 `widget-`、`sse-` 前缀保持一致。

### 2.2 辅助属性

| 属性 | 用途 | 示例 |
|------|------|------|
| `data-role` | 消息角色区分 | `data-role="ai"` / `"user"` / `"system"` |
| `data-active` | Tab 激活状态 | `data-active="true"` / `"false"` |
| `data-state` | 任务状态 | `data-state="wt"` / `"rn"` / `"dn"` / `"err"` / `"skip"` |
| `data-phase` | 阶段编号 | `data-phase="1"` / `"2"` |

## 3. SSE 事件格式

后端 `GET /monthly-close/start?companyCode=xxx` 和 `POST /monthly-close/action` 返回 SSE 流，每个 `data:` 行是 JSON：

### 3.1 事件类型

```typescript
// 所有事件的 type 字段
type SSEEventType =
  | 'chat:message'    // 聊天消息
  | 'chat:stage'      // 阶段分隔
  | 'chat:actions'    // 操作卡片（等待用户）
  | 'chat:typing'     // 打字指示器
  | 'tab:update'      // 创建/更新右侧 Tab
  | 'tab:activate'    // 切换激活 Tab
  | 'task:state'      // 更新任务状态
  | 'workflow:complete' // 工作流完成
  | 'done'            // SSE 流结束
```

### 3.2 事件 payload 示例

```jsonc
// 聊天消息
{"type":"chat:message","role":"ai","content":"正在启动月结流程..."}

// 阶段分隔
{"type":"chat:stage","phase":1}

// 操作卡片
{"type":"chat:actions","taskId":"Z10","content":"请确认记账完成","actions":[{"id":"confirm","label":"确认完成","variant":"primary"}]}

// 打字指示器
{"type":"chat:typing","show":true}

// 创建/更新 Tab
{"type":"tab:update","tab":{"id":"dashboard","label":"📊 全景","widget_code":"<div>...</div>"}}

// 切换 Tab
{"type":"tab:activate","tabId":"dashboard"}

// 任务状态
{"type":"task:state","taskId":"Z10","state":"dn"}

// 工作流完成
{"type":"workflow:complete"}

// 流结束
{"type":"done"}
```

### 3.3 待办列表接口

`GET /monthly-close/todos` 返回 JSON（非 SSE）：

```json
[
  {
    "companyCode": "C001",
    "companyName": "上海科技有限公司",
    "progress": 70,
    "status": "in_progress",
    "statusText": "卡在：税务申报（税号校验失败）",
    "currentNode": "Z17"
  }
]
```

## 4. E2E 断言策略

### 4.1 获取 DOM

```typescript
// getByTestId — 首选方式
page.getByTestId('mc-header')
page.getByTestId('mc-todo-item-C001')
page.getByTestId('mc-action-btn-Z10-confirm')

// data-* 属性筛选
page.getByTestId('mc-msg-abc123').and(page.locator('[data-role="ai"]'))
page.getByTestId('mc-tab-dashboard').and(page.locator('[data-active="true"]'))

// iframe 内部 — 用普通 CSS 选择器
const frame = await page.getByTestId('widget-iframe').first().contentFrame()
frame!.locator('h3')
frame!.locator('text=预计回报')
frame!.locator('.todo-row')
```

### 4.2 等待策略

```typescript
// 好的做法：等待元素出现/消失
await expect(page.getByTestId('mc-action-card-Z10')).toBeVisible()
await expect(page.getByTestId('mc-typing')).not.toBeVisible()

// 好的做法：等待 iframe 内容就绪
await expect(page.getByTestId('widget-iframe').first()).toBeVisible()
const frame = await page.getByTestId('widget-iframe').first().contentFrame()
await expect(frame!.locator('#__root')).toBeVisible()

// 避免：固定 timeout（除非无法用 waitFor 表达）
// 但在 SSE 场景下，适当 timeout 可接受
await page.waitForTimeout(2000)
```

### 4.3 iframe 内容断言

```typescript
const iframe = page.getByTestId('widget-iframe').first()
await expect(iframe).toBeVisible()

const frame = await iframe.contentFrame()
expect(frame).toBeTruthy()

// 文本内容
await expect(frame!.locator('text=月结待办列表')).toBeVisible()

// DOM 结构
const html = await frame!.locator('#__root').innerHTML()
expect(html).toContain('<table')

// 交互
await frame!.locator('button').first().click()
await page.waitForTimeout(500)
const result = await frame!.locator('#result').textContent()
expect(result).toContain('预计回报')
```

## 5. Happy Path 测试用例

> 覆盖阶段①（Z10-Z16，7 步串行）+ 阶段②（Z17-Z25，9 步并行 DAG）

### TC-01: 页面加载 — 显示待办列表

**前置**：访问 `/monthly-close`，后端 `GET /monthly-close/todos` 返回 3 家公司

**断言**：
```
mc-header 可见
mc-header-title 文本为 "总账月结助手"
mc-todo-list 可见
mc-todo-item-C001 可见，mc-todo-name-C001 = "上海科技有限公司"
mc-todo-item-C002 可见，状态含 "已完成"
mc-todo-item-C003 可见，状态含 "异常"
每个待办卡片都有 mc-todo-start-{code} 按钮
```

### TC-02: 点击开始 — 进入工作流

**操作**：点击 `mc-todo-start-C001`

**断言**：
```
mc-todo-list 不可见（或消失）
mc-workspace 可见
mc-chat-panel 可见
mc-data-panel 可见
mc-stage-1 可见，data-phase="1"，文本含 "记账与审核"
mc-msg-{第一条} data-role="ai"，内容含 "正在启动"
mc-typing 出现后消失
```

### TC-03: Z10 手工确认

**SSE 事件序列**：
```
chat:typing show=true
chat:message role=ai "请确认当期记账已完成"
chat:actions taskId=Z10 actions=[{id:confirm, label:"确认完成"}]
chat:typing show=false
task:state taskId=Z10 state=rn
```

**断言**：
```
mc-action-Z10 可见
mc-action-btn-Z10-confirm 可见，文本为 "确认完成"
```

**操作**：点击 `mc-action-btn-Z10-confirm`

**断言**：
```
mc-action-btn-Z10-confirm 被禁用
mc-msg-{新消息} data-role="user"，内容含 "confirm"
后续 AI 消息确认 Z10 完成
```

### TC-04: Z11 凭证审核 — 异常 + 跳过

**SSE 事件序列**：
```
task:state taskId=Z10 state=dn
task:state taskId=Z11 state=rn
tab:update tab={id:rvtable, label:"凭证表格", widget_code:"<table>...</table>"}
chat:message "发现凭证审核异常..."
chat:actions taskId=Z11 actions=[{id:skip, label:"跳过"}, {id:retry, label:"重新审核"}]
```

**断言**：
```
mc-action-Z11 可见
mc-tab-rvtable 可见，data-active="true"
widget-iframe 可见
iframe 内含凭证表格 (table 或 .voucher-table)
mc-action-btn-Z11-skip 可见
mc-action-btn-Z11-retry 可见
```

**操作**：点击 `mc-action-btn-Z11-skip`

**断言**：
```
Z11 操作卡片按钮禁用
mc-tab-rvtable 仍可见（凭证数据保留）
AI 消息："Z11 已跳过"
```

### TC-05: Z12 手工确认

同 TC-03 模式：`chat:actions` → 用户点击确认 → 继续下一步。

### TC-06: Z13 手工确认

同 TC-03 模式。

### TC-07: Z14 自动 — 增值税结转

**SSE 事件序列**：
```
task:state taskId=Z14 state=rn
tab:update tab={id:rvvoucher1, label:"增值税结转凭证", widget_code:"<div>凭证分录...</div>"}
chat:message "增值税结转凭证已生成"
task:state taskId=Z14 state=dn
```

**断言**：
```
无 mc-action-Z14（自动执行，不需要用户操作）
mc-tab-rvvoucher1 可见
iframe 内显示凭证分录内容
AI 消息确认完成
```

### TC-08: Z15 自动 — 附加税计提

同 TC-07 模式：自动执行，生成凭证 Tab。

### TC-09: Z16 手工确认

**SSE 事件序列**：
```
task:state taskId=Z16 state=rn
chat:actions taskId=Z16 actions=[{id:confirm, label:"确认完成"}]
```

**操作**：点击 `mc-action-btn-Z16-confirm`

**断言**：
```
阶段① 全部完成
AI 消息确认阶段①结束
```

### TC-10: 进入阶段② — 并行 DAG 开始

**SSE 事件序列**：
```
chat:stage phase=2
chat:message "开始总账检查阶段，Group A 5 项并行执行"
task:state taskId=Z17 state=rn
task:state taskId=Z18 state=rn
task:state taskId=Z19 state=rn
task:state taskId=Z20 state=rn
task:state taskId=Z21 state=rn
tab:update tab={id:zc1check, label:"ZC1 检查面板", widget_code:"<div>DAG 进度...</div>"}
```

**断言**：
```
mc-stage-2 可见，文本含 "总账检查"
mc-tab-zc1check 可见
iframe 内显示 DAG 进度图（至少 5 个节点）
Z17-Z21 状态为 rn（可通过 data-state 或进度图验证）
```

### TC-11: 并行结果 — 异常逐项处理

**SSE 事件序列**（模拟 Z19 通过，其余异常）：
```
task:state taskId=Z19 state=dn
task:state taskId=Z17 state=err
task:state taskId=Z18 state=err
task:state taskId=Z20 state=err
task:state taskId=Z21 state=err
tab:update tab={id:zc1check, ...} (更新 DAG，标记异常)
chat:actions taskId=Z17 actions=[{id:fix, label:"修正"}, {id:skip, label:"跳过"}]
```

**断言**：
```
mc-action-Z17 可见
mc-action-btn-Z17-fix 可见
mc-action-btn-Z17-skip 可见
mc-tab-zc1check 已更新（DAG 中 Z19 标记通过）
```

**操作**：依次处理 Z17-Z21 的异常（点击跳过或修正）

### TC-12: Group B — Z22/Z23

**SSE 事件序列**：
```
task:state taskId=Z22 state=rn
task:state taskId=Z23 state=rn
// ... 自动或需要操作
task:state taskId=Z22 state=dn
task:state taskId=Z23 state=dn
```

### TC-13: Group C — Z24/Z25

**SSE 事件序列**：
```
task:state taskId=Z24 state=rn
task:state taskId=Z25 state=rn
// ...
task:state taskId=Z24 state=dn
task:state taskId=Z25 state=dn
```

### TC-14: 工作流完成

**SSE 事件序列**：
```
chat:message "总账检查完成，所有任务已处理"
workflow:complete
done
```

**断言**：
```
mc-typing 不可见
无 mc-action-* 操作卡片可见
最后一条 AI 消息含 "完成" 或 "全部完成"
mc-header-company 显示完成状态
```

### TC-15: 重置

**操作**：点击 `mc-header-reset`

**断言**：
```
mc-workspace 不可见
mc-todo-list 可见（回到初始态）
localStorage 中的持久化状态已清除
```

## 6. 完整 E2E 测试文件结构（预览）

```typescript
// e2e/monthly-close-v2.spec.ts

import { test, expect, MONTHLY_CLOSE_URL } from './setup'

test.describe('财务月结生成式 UI', () => {

  test.describe('初始态 — 待办列表', () => {
    test('TC-01: 页面加载显示待办列表', async ({ page }) => { ... })
  })

  test.describe('阶段① — 记账与审核', () => {
    test('TC-02: 点击开始进入工作流', async ({ page }) => { ... })
    test('TC-03: Z10 手工确认', async ({ page }) => { ... })
    test('TC-04: Z11 凭证审核异常跳过', async ({ page }) => { ... })
    test('TC-05~06: Z12/Z13 手工确认', async ({ page }) => { ... })
    test('TC-07~08: Z14/Z15 自动凭证', async ({ page }) => { ... })
    test('TC-09: Z16 手工确认', async ({ page }) => { ... })
  })

  test.describe('阶段② — 总账检查', () => {
    test('TC-10: 并行 DAG 开始', async ({ page }) => { ... })
    test('TC-11: 异常逐项处理', async ({ page }) => { ... })
    test('TC-12~13: Group B/C', async ({ page }) => { ... })
  })

  test.describe('完成与重置', () => {
    test('TC-14: 工作流完成', async ({ page }) => { ... })
    test('TC-15: 重置回到待办列表', async ({ page }) => { ... })
  })
})
```

## 7. 前置依赖

| 依赖 | 状态 | 说明 |
|------|------|------|
| `GET /monthly-close/todos` JSON 接口 | 待开发 | 返回 CompanyTodo[]，替代当前 SSE 流式 HTML |
| `GET /monthly-close/start?companyCode=xxx` SSE | 待开发 | 返回结构化事件流 |
| `POST /monthly-close/action` SSE | 待开发 | 用户操作后继续事件流 |
| ChatPanel 组件 | 待开发 | 消息气泡 + 操作卡片 + 阶段分隔 |
| DataPanel 组件 | 待开发 | Tab 容器 + WidgetRenderer |
| Pinia store | 已完成 | `src/stores/monthlyClose.ts` |
| 类型定义 | 已完成 | `src/types/monthly-close.ts` |
| WidgetRenderer | 已完成 | `src/components/WidgetRenderer.vue` |

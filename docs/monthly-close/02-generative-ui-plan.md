# 财务月结 · 生成式 UI 实施计划

## Context

财务月结流程有 44 个任务(Z10-Z53)，分 5 阶段。现有 `MonthlyClose.vue` 是简单的 SSE 流式 HTML 展示，`prototype-v4.html` 展示了目标交互形态（双栏、聊天流+数据面板、并行DAG、状态持久化）。

**本次目标**：用生成式 UI 重构月结页面，先实现阶段①(7步)+阶段②(9步并行DAG)验证架构。

**架构决策**：混合模式 — 聊天区用原生 Vue 组件（消息气泡、操作卡片、阶段分隔），右侧数据面板复用现有 `WidgetRenderer` iframe 渲染复杂数据（仪表盘、DAG进度、凭证预览、数据表格）。

---

## 1. SSE 事件协议

后端 NestJS `@Sse()` 发送结构化 JSON 事件，每个 SSE data 行格式：

```json
{ "type": "event_type", ...payload }
```

### 事件类型

| type | 用途 | payload 关键字段 |
|------|------|-----------------|
| `chat:message` | 添加聊天消息 | `role`(ai/user/system), `content`, `html?` |
| `chat:stage` | 阶段分隔线 | `phase`(1-5) |
| `chat:actions` | 操作卡片(等待用户) | `taskId`, `content`, `actions:[{id,label}]` |
| `chat:typing` | 打字指示器 | `show`(boolean) |
| `tab:update` | 创建/更新右侧 tab | `tab:{id, label, widget_code}` — 复用 show-widget 格式 |
| `tab:activate` | 切换激活 tab | `tabId` |
| `task:state` | 更新任务状态 | `taskId`, `state`(wt/rn/dn/err/skip) |
| `workflow:complete` | 工作流完成 | — |
| `done` | SSE 流结束 | — |

**用户操作回传**：`POST /api/monthly-close/action`
```
Body: { actionId: "z11f", companyCode: "146" }
Response: 新的 SSE 流（继续后续步骤）
```

**入口简化**：不需要用户选择和公司选择。系统根据当前登录用户自动加载其负责的公司月结待办。进入页面后直接展示待办列表，点击"开始月结"即启动对应公司的流程。

---

## 2. 文件结构

### 新建文件

```
src/
  types/
    monthly-close.ts                    # TypeScript 类型定义
  stores/
    monthlyClose.ts                     # Pinia store
  composables/
    useSSEStream.ts                     # SSE 连接 + 事件分发
  components/monthly-close/
    ChatPanel.vue                       # 左侧聊天面板
    DataPanel.vue                       # 右侧 tab 面板
    chat/
      ChatMessage.vue                   # 消息气泡 (ai/user/system)
      StageDivider.vue                  # 阶段分隔线
      ActionCard.vue                    # 操作卡片 + 按钮
      TypingIndicator.vue               # 打字动画
      UserInput.vue                     # 底部输入框 (Gemini 风格)
    data/
      GenerativeTab.vue                 # 右侧 tab 内容渲染 (复用 WidgetRenderer)

server/src/monthly-close/
  monthly-close.controller.ts           # 改造: start + action + resume 端点
  monthly-close.service.ts              # 改造: 结构化事件流
  monthly-close.module.ts               # 新建: NestJS module
  events/
    task-definitions.ts                 # 任务定义 (16步)
    phase1-runner.ts                    # 阶段① runner
    phase2-runner.ts                    # 阶段② 并行 DAG runner
    mock-data.ts                        # 模拟数据
```

### 修改文件

```
server/src/app.module.ts                # 引入 MonthlyCloseModule
src/views/MonthlyClose.vue              # 替换为新双栏布局
```

---

## 3. 核心组件设计

### 3.1 `MonthlyClose.vue` — 主布局

```
┌─────────────────────────────────────────────────┐
│ Header: 总账月结助手 | 当前公司 | 重置           │
├──────────────┬──────────────────────────────────┤
│  ChatPanel   │  DataPanel                       │
│  (32%)       │  (68%)                           │
│              │                                   │
│  消息流       │  Tab栏: 📊全景 | ZC1检查 | Z**凭证│
│  操作卡片     │  ─────────────────────            │
│  阶段分隔     │  WidgetRenderer (iframe)          │
│              │  渲染后端返回的 widget HTML         │
│              │                                   │
│  UserInput   │                                   │
└──────────────┴──────────────────────────────────┘
```

**入口流程**：页面加载 → 自动获取当前用户负责的公司待办 → 展示待办列表（含公司名、进度、状态）→ 用户点击"开始月结"进入某公司的流程。
不需要用户选择下拉框和公司选择步骤。

- 挂载时检查 `loadState()`，有未完成会话则提示恢复
- 连接 Pinia store 管理所有状态

### 3.2 聊天区组件 (原生 Vue)

**ChatMessage.vue** — 消息气泡
- Props: `{ id, role, content, html?, timestamp }`
- role=ai: 左对齐白底气泡 + 🤖 头像 + 时间戳
- role=user: 右对齐橙色气泡
- role=system: 居中小药丸提示

**StageDivider.vue** — 阶段分隔
- Props: `{ phase }`
- 橙色圆角药丸，文字如 "① 记账与审核"

**ActionCard.vue** — 操作卡片
- Props: `{ taskId, content, actions: [{id, label}] }`
- 卡片头 + 内容区 + 底部按钮行
- 点击按钮 → `POST /api/monthly-close/action` → 新 SSE 流
- 按钮状态管理：用户点击后禁用所有按钮

**TypingIndicator.vue** — 三个跳动圆点

**UserInput.vue** — Gemini 风格输入框
- 圆角卡片容器 + input + 工具栏 + 发送按钮
- 非等待状态显示 "等待中..."

### 3.3 右侧数据面板 (复用 WidgetRenderer)

**DataPanel.vue** — Tab 容器
- 从 store 读取 `tabs[]` 和 `activeTabId`
- Tab 栏：水平滚动，点击切换
- 每个 tab 内容用 `WidgetRenderer` 渲染后端返回的 HTML

**GenerativeTab.vue** — 单个 Tab 内容
- Props: `{ widgetCode: string, isStreaming: boolean }`
- 直接复用现有 `WidgetRenderer.vue` 的 iframe sandbox

这样右侧面板的仪表盘、DAG 进度、凭证预览、数据表格等全部由**后端生成 HTML**，前端只负责展示，避免前端写大量数据面板组件。

---

## 4. Pinia Store (`src/stores/monthlyClose.ts`)

```typescript
interface MonthlyCloseState {
  // 聊天
  messages: ChatMessage[]

  // 任务状态
  taskStates: Record<string, TaskState>  // Z10..Z25

  // 右侧面板
  tabs: PanelTab[]
  activeTabId: string

  // 持久化数据
  currentUser: string
  currentCompany: { code: string; name: string } | null
  startTime: number
  vouchers: VoucherEntry[]
  skippedItems: string[]
  taskLog: TaskLogEntry[]

  // 连接状态
  isStreaming: boolean
  awaitingAction: boolean
}
```

关键 actions:
- `processEvent(event)` — 根据 type 分发到具体更新
- `sendMessage(role, content)` — 添加用户消息
- `resetAll()` — 清空重置
- `saveState()` / `loadState()` — localStorage 持久化 (24h 过期)

---

## 5. SSE Composable (`src/composables/useSSEStream.ts`)

```typescript
export function useSSEStream() {
  // fetchTodos(): GET /api/monthly-close/todos → 返回待办公司列表

  // startWorkflow(companyCode): GET /api/monthly-close/start?companyCode=xxx 的 SSE
  //   解析每个 event.data 为 JSON，调用 store.processEvent()
  //   遇到 type=done 关闭流

  // sendAction(actionId): POST /api/monthly-close/action
  //   body: { actionId, companyCode }
  //   返回新的 SSE 流，同样解析并分发

  // disconnect(): 清理连接

  return { fetchTodos, startWorkflow, sendAction, disconnect, isStreaming }
}
```

---

## 6. 后端设计

### 6.1 控制器端点

```typescript
@Controller('monthly-close')
export class MonthlyCloseController {
  // 获取当前用户的月结待办列表（静态 JSON）
  @Get('todos')
  getTodos(): TodoListResponse

  // 启动某公司的月结流程
  @Get('start')
  @Sse()
  start(@Query('companyCode') companyCode: string): Observable<MessageEvent>

  // 用户操作后继续
  @Post('action')
  @Sse()
  action(@Body() body: { actionId: string, companyCode: string }): Observable<MessageEvent>

  // 恢复未完成的会话
  @Get('resume')
  @Sse()
  resume(@Query('sessionId') sessionId: string): Observable<MessageEvent>
}
```

用户信息从请求上下文获取（mock 阶段硬编码），无需前端传 user 参数。

### 6.2 服务设计

```typescript
@Injectable()
export class MonthlyCloseService {
  // 会话状态存储 (内存 Map)
  private sessions = new Map<string, SessionState>()

  // 主入口: 返回 Observable<MessageEvent>
  startWorkflow(user: string): Observable<MessageEvent>

  // 用户操作后继续
  continueWorkflow(sessionId: string, actionId: string): Observable<MessageEvent>
}
```

Service 内部用 async generator 模式，参照 prototype-v4.html 的 `runME()` 函数逻辑，但输出结构化事件而非操作 DOM。

### 6.3 Phase 1 Runner (阶段① 7步)

模拟 Z10→Z11→Z12→Z13→Z14→Z15→Z16 的串行流程：
- Z10/Z12/Z13/Z16 (手工): 发 chat:actions，等待用户按钮
- Z11 (LG 凭证审核): 发 tab:update(凭证表格) + chat:actions(跳过/重试)
- Z14 (LG 增值税结转): 自动执行，发 tab:update(凭证预览) + chat:message(完成)
- Z15 (LG 附加税计提): 同 Z14

### 6.4 Phase 2 Runner (阶段② 并行 DAG 9步)

最复杂的部分：
1. 发 chat:message("Group A 5项并行执行中...")
2. 同时设置 Z17-Z21 为 rn，发 5 个 task:state 事件
3. 发 tab:update(ZC1 检查面板，展示 DAG 进度)
4. 模拟结果：Z19 通过，Z17/Z18/Z20/Z21 异常
5. 更新 tab (标记异常项)
6. 逐个发 chat:actions 等待用户处理异常
7. 全部处理完 → Group B (Z22/Z23) → Group C (Z24/Z25)
8. 完成后发 chat:message("总账检查完成")

### 6.5 右侧 Tab HTML 生成

后端负责生成完整的 HTML 字符串（与 prototype-v4.html 中的 `updateDashTab()`, `showRVTable()`, `showRVVoucher()` 等函数输出一致），通过 `tab:update` 事件发送到前端，前端用 WidgetRenderer iframe 渲染。

这样做的优势：
- 复杂的数据可视化（仪表盘、DAG 进度、凭证分录）逻辑全部在后端
- 前端只做展示壳子，不需要写大量数据面板组件
- 后续 AI 真正接入时，AI 可以自由控制展示内容

---

## 7. 实施顺序

### Step 1: 类型定义 + Store
1. `src/types/monthly-close.ts`
2. `src/stores/monthlyClose.ts`

### Step 2: 后端 (可独立测试)
3. `server/src/monthly-close/events/task-definitions.ts`
4. `server/src/monthly-close/events/mock-data.ts`
5. `server/src/monthly-close/events/phase1-runner.ts`
6. `server/src/monthly-close/events/phase2-runner.ts`
7. `server/src/monthly-close/monthly-close.service.ts`
8. `server/src/monthly-close/monthly-close.controller.ts`
9. `server/src/monthly-close/monthly-close.module.ts`
10. `server/src/app.module.ts` (更新)

### Step 3: 前端组件 (自下而上)
11. `src/components/monthly-close/chat/ChatMessage.vue`
12. `src/components/monthly-close/chat/StageDivider.vue`
13. `src/components/monthly-close/chat/ActionCard.vue`
14. `src/components/monthly-close/chat/TypingIndicator.vue`
15. `src/components/monthly-close/chat/UserInput.vue`
16. `src/components/monthly-close/data/GenerativeTab.vue`

### Step 4: 整合
17. `src/composables/useSSEStream.ts`
18. `src/components/monthly-close/ChatPanel.vue`
19. `src/components/monthly-close/DataPanel.vue`
20. `src/views/MonthlyClose.vue` (替换)

### Step 5: 验证
21. 启动前端 `npm run dev` + 后端 `cd server && npm run dev`
22. 访问 `/monthly-close`，自动加载待办，点击开始月结，走完阶段①+②
23. 验证：聊天消息流、操作卡片、右侧 tab 面板、并行 DAG 进度、状态持久化

---

## 8. 关键复用

- **`WidgetRenderer.vue`** (`src/components/WidgetRenderer.vue`): 直接复用，渲染 tab:update 中的 widget_code HTML
- **`widget-parser.ts`** (`src/utils/widget-parser.ts`): 解析 show-widget 标记，DataPanel 中可能需要
- **`widget-sanitizer.ts`** (`src/utils/widget-sanitizer.ts`): iframe 安全处理，复用
- **后端 SSE 模式**: 复用现有 `@Sse()` + Observable 管道模式，只改数据格式

---

## 9. 验证方式

1. 启动前后端服务
2. 访问 `/monthly-close`，自动加载当前用户的月结待办列表
3. 点击某家公司的"开始月结"按钮
4. 验证 Z10 手工确认 → Z11 凭证审核(异常+跳过/重试) → Z12/Z13 手工 → Z14/Z15 自动凭证 → Z16 手工
5. 进入阶段②，验证并行 DAG：Group A 5项并行 → 异常逐项处理 → Group B → Group C
6. 右侧面板切换 tab 查看仪表盘、检查进度、凭证预览
7. 刷新页面验证状态恢复
8. 点击重置验证清空

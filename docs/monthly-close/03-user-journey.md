# 总账月结 · 生成式 UI 用户旅程文档

> 版本：v1.0 | 日期：2026-05-15
> 范围：阶段① 记账与审核 (Z10-Z16) + 阶段② 总账检查并行DAG (Z17-Z25)

---

## 一、全局概览

### 1.1 页面布局

```
┌──────────────────────────────────────────────────────────┐
│  Header: 🤖 总账月结助手  │  杰瑞绿洲（新疆）环保科技  │  ↻ 重置  │
├────────────────────┬─────────────────────────────────────┤
│  左侧 · 聊天面板    │  右侧 · 数据面板                      │
│  ──── 32% ────     │  ──────── 68% ────────               │
│                    │                                      │
│  🤖 AI 消息气泡     │  [📊 全景] [ZC1 检查] [Z14 凭证] ... │
│  ⏳ 系统提示        │  ──────────────────────               │
│  ┌──────────┐     │  ┌──────────────────────────┐       │
│  │ 操作卡片  │     │  │  WidgetRenderer (iframe)   │       │
│  │ [跳过][重试]│     │  │  后端生成的 HTML 内容       │       │
│  └──────────┘     │  │  仪表盘/表格/凭证/DAG图     │       │
│  👤 用户消息       │  └──────────────────────────┘       │
│                    │                                      │
├────────────────────┤                                      │
│  [输入框...  发送]  │                                      │
└────────────────────┴─────────────────────────────────────┘
```

### 1.2 两种 UI 渲染模式

| 区域 | 渲染方式 | 原因 |
|------|---------|------|
| 左侧聊天区 | **原生 Vue 组件** | 消息气泡、按钮、阶段分隔等结构固定，需要精确的事件交互 |
| 右侧数据面板 | **WidgetRenderer iframe** | 仪表盘、数据表格、凭证分录、DAG 进度图等可视化内容复杂多变，由后端生成 HTML |

### 1.3 SSE 通信模型

```
前端                                          后端
 │                                             │
 │  GET /api/monthly-close/todos               │
 │ ─────────────────────────────────────────>  │
 │  <── JSON: { companies: [...] }             │
 │                                             │
 │  GET /api/monthly-close/start?companyCode=146 (SSE)
 │ ─────────────────────────────────────────>  │
 │  <── data: { type: "chat:message", ... }    │  事件1
 │  <── data: { type: "chat:stage", ... }      │  事件2
 │  <── data: { type: "chat:actions", ... }    │  事件3 ← 流暂停，等待用户
 │  <── data: { type: "done" }                 │  流结束
 │                                             │
 │  POST /api/monthly-close/action (SSE)       │
 │  { actionId: "z10ok", companyCode: "146" }  │
 │ ─────────────────────────────────────────>  │
 │  <── data: { type: "task:state", ... }      │  继续...
 │  <── data: { type: "done" }                 │  流结束
```

---

## 二、SSE 事件协议

每个 SSE `data:` 行是一个 JSON 对象，必须包含 `type` 字段。

### 2.1 事件类型清单

| type | 方向 | 含义 | 触发 UI |
|------|------|------|---------|
| `chat:message` | 后端→前端 | 添加一条聊天消息 | 左侧：消息气泡 (AI/用户/系统) |
| `chat:stage` | 后端→前端 | 阶段分隔线 | 左侧：橙色药丸 "① 记账与审核" |
| `chat:actions` | 后端→前端 | 操作卡片，等待用户决策 | 左侧：带按钮的操作卡片，**流暂停** |
| `chat:typing` | 后端→前端 | 打字指示器 | 左侧：三个跳动圆点 |
| `tab:update` | 后端→前端 | 创建/更新右侧 tab | 右侧：新增或替换一个 tab |
| `tab:activate` | 后端→前端 | 切换激活 tab | 右侧：切换显示的 tab |
| `task:state` | 后端→前端 | 更新任务状态 | 触发 Pinia store 更新 + 持久化 |
| `workflow:complete` | 后端→前端 | 工作流完成 | 前端标记完成状态 |
| `done` | 后端→前端 | 当前 SSE 流结束 | 前端关闭连接 |

### 2.2 事件数据结构

#### `chat:message`
```jsonc
{
  "type": "chat:message",
  "role": "ai",          // "ai" | "user" | "system"
  "content": "<b>[Z14]</b> 增值税结转完成 ✅",
  "html": true           // 可选，true 表示 content 是 HTML
}
```

UI 渲染：
- `role=ai`：左侧白底气泡，🤖 头像 + 时间戳
- `role=user`：右侧橙色气泡
- `role=system`：居中药丸 "⏳ [Z14] 增值税结转..."

#### `chat:stage`
```jsonc
{
  "type": "chat:stage",
  "phase": 1             // 1-5，映射到阶段名称
}
```

UI 渲染：居中橙色圆角药丸 "① 记账与审核"

#### `chat:actions`
```jsonc
{
  "type": "chat:actions",
  "taskId": "Z11",
  "content": "请决定处理方式。",
  "actions": [
    { "id": "z11s", "label": "强制跳过" },
    { "id": "z11f", "label": "修复后重试", "variant": "primary" }
  ]
}
```

UI 渲染：AI 消息气泡内嵌操作卡片，底部显示按钮。**这是整个流程唯一的阻塞点** — 用户点击按钮后：
1. 前端禁用所有按钮
2. 添加用户消息到聊天流
3. `POST /api/monthly-close/action` 发起新 SSE 流
4. 后端根据 actionId 决定后续步骤

#### `chat:typing`
```jsonc
{
  "type": "chat:typing",
  "show": true           // true=显示, false=隐藏
}
```

UI 渲染：三个跳动圆点动画，通常在 AI "思考" 时短暂出现。

#### `tab:update`
```jsonc
{
  "type": "tab:update",
  "tab": {
    "id": "z14",                       // tab 唯一标识
    "label": "Z14 凭证",               // tab 栏显示的文字
    "widget_code": "<html>...</html>"   // 完整的 HTML 字符串
  }
}
```

UI 渲染：
- 如果 `tab.id` 已存在 → 替换该 tab 内容（用于更新仪表盘、DAG 进度）
- 如果不存在 → 新增 tab
- 同时自动激活该 tab

`widget_code` 是完整的 HTML 文档片段（含 `<style>` 标签），由 WidgetRenderer 在 iframe sandbox 中渲染。

#### `task:state`
```jsonc
{
  "type": "task:state",
  "taskId": "Z14",
  "state": "dn"          // "wt" | "rn" | "dn" | "err" | "skip"
}
```

状态含义：
- `wt` = waiting（等待上游）
- `rn` = running（执行中）
- `dn` = done（完成/通过）
- `err` = error（有异常，等待用户处理）
- `skip` = skipped（被用户强制跳过）

每次 `task:state` 事件触发 `localStorage` 持久化。

---

## 三、Happy Path 时序

### 3.0 页面加载 — 待办列表

**前端行为：**
1. 进入 `/monthly-close` 页面
2. 检查 `localStorage` 是否有未完成会话 → 有则弹窗确认恢复/忽略
3. `GET /api/monthly-close/todos` 获取待办列表

**后端返回：**
```jsonc
{
  "user": "于军华",
  "companies": [
    {
      "companyCode": "146",
      "companyName": "杰瑞绿洲（新疆）环保科技有限公司",
      "progress": 0,
      "status": "not_started",
      "statusText": "待开始"
    },
    {
      "companyCode": "182",
      "companyName": "182",
      "progress": 0,
      "status": "not_started",
      "statusText": "待开始"
    }
    // ... 共 4 家
  ]
}
```

**UI：** 全屏待办列表，每家公司一行（公司名 + 编码 + 状态 + "开始月结" 按钮）。

---

### 3.1 用户点击 "开始月结"

**前端行为：**
1. 调用 `store.startCompany({ code: '146', name: '杰瑞绿洲...' })`
2. 清空聊天消息、任务状态、tab
3. `GET /api/monthly-close/start?companyCode=146` 打开 SSE 流
4. 切换到双栏布局

**后端 SSE 事件序列（阶段① Z10）：**

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T0     { type: "chat:message",                     左侧：🤖 "杰瑞绿洲... 月结
         role: "ai",                                流程开始。当前期间 2026年4月"
         content: "...月结流程开始..." }

T1     { type: "chat:stage", phase: 1 }            左侧：① 记账与审核

T2     { type: "task:state",                       store: taskStates.Z10 = "rn"
         taskId: "Z10", state: "rn" }

T3     { type: "tab:update",                       右侧：新增 "📊 全景" tab
         tab: {                                       仪表盘：已完成0/执行中1/
           id: "dash",                                等待15/总16
           label: "📊 全景",
           widget_code: "<仪表盘HTML>"
         }}

T4     { type: "chat:typing", show: true }         左侧：⏳ 打字动画
       (300ms 后)
T5     { type: "chat:typing", show: false }        左侧：动画消失

T6     { type: "chat:actions",                     左侧：操作卡片
         taskId: "Z10",                              "[Z10] 记账类业务处理
         content: "[Z10] 记账类业务处理...",           请先完成股份支付..."
         actions: [{                                 ┌──────────────┐
           id: "z10ok",                              │  [已完成]     │ ← 唯一按钮
           label: "已完成",                           └──────────────┘
           variant: "primary"                      流暂停 ⏸ 等待用户点击
         }]}

T7     { type: "done" }                            SSE 流结束
```

**此时 UI 快照：**
```
左侧聊天                              右侧面板
──────────────                        ──────────────
① 记账与审核                          [📊 全景]
                                      ┌──────────────┐
🤖 杰瑞绿洲... 月结流程开始             │ 月结进度       │
                                      │ ▓░░░ 0/16    │
🤖 [Z10] 记账类业务处理                │ 已完成: 0     │
   请先完成股份支付...                  │ 执行中: 1     │
   ┌────────────────┐                 │ 等待: 15      │
   │   [已完成]      │                 │ 凭证: 0笔     │
   └────────────────┘                 │ 异常: 暂无 ✅  │
                                      └──────────────┘
```

---

### 3.2 用户点击 "已完成" (Z10)

**前端行为：**
1. 禁用 Z10 操作卡片的按钮
2. 添加用户消息 "z10ok"
3. `POST /api/monthly-close/action` body: `{ actionId: "z10ok", companyCode: "146" }`

**后端 SSE 事件序列（Z10→Z11）：**

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T8     { type: "task:state",                       store: Z10 = "dn"
         taskId: "Z10", state: "dn" }              右侧仪表盘更新：已完成1

T9     { type: "tab:update",                       右侧仪表盘刷新
         tab: { id: "dash", ... } }                  已完成: 1 / 执行中: 0

T10    { type: "task:state",                       store: Z11 = "rn"
          taskId: "Z11", state: "rn" }

T11    { type: "tab:update",                       右侧仪表盘：执行中1
          tab: { id: "dash", ... } }

T12    { type: "chat:typing", show: true }
       (500ms 后)
T13    { type: "chat:typing", show: false }

T14    { type: "tab:update",                       右侧：新增 "Z11 凭证审核" tab
          tab: {                                     展示违规凭证表格：
            id: "z11",                               ┌─────────────────────────┐
            label: "Z11 凭证审核",                     │ 🧠 AI诊断：3笔凭证违规   │
            widget_code: "<数据表格HTML>"               ├──────┬──────┬─────┬────┤
          }}                                          │法人  │凭证号 │科目  │不符│
                                                      │绿洲  │JE-.. │管理费│规则1│
                                                      │绿洲  │JE-.. │销售费│规则3│
                                                      │绿洲  │JE-.. │6602  │规则10│
                                                      └──────┴──────┴─────┴────┘

T15    { type: "chat:message",                     左侧：🤖 "[Z11] 3笔异常凭证
          role: "ai",                                → 右侧查看详情"
          content: "<b>[Z11]</b> 3笔异常凭证...",
          html: true }

T16    { type: "chat:actions",                     左侧：操作卡片
          taskId: "Z11",                              "请决定处理方式。"
          content: "请决定处理方式。",                  ┌─────────────────────┐
          actions: [                                  │ [强制跳过] [修复后重试] │
            { id: "z11s", label: "强制跳过" },         └─────────────────────┘
            { id: "z11f", label: "修复后重试",        流暂停 ⏸
              variant: "primary" }
          ]}

T17    { type: "done" }
```

**此时 UI 快照：**
```
左侧聊天                              右侧面板
──────────────                        ──────────────
① 记账与审核                          [📊 全景] [Z11 凭证审核] ← 新增
                                      ┌─────────────────────────┐
🤖 杰瑞绿洲...月结流程开始              │ 🧠 AI诊断：3笔凭证违规    │
                                      │ 2笔段值缺失，1笔科目错误  │
👤 z10ok                              ├────┬─────────┬───┬─────┤
                                      │法人│ 凭证号   │科目│不符合│
🤖 [Z11] 3笔异常凭证→右侧查看详情       │绿洲│JE-146.. │管理│规则1 │
                                      │绿洲│JE-146.. │销售│规则3 │
   请决定处理方式。                     │绿洲│JE-146.. │6602│规则10│
   ┌──────────────────────┐           └────┴─────────┴───┴─────┘
   │ [强制跳过] [修复后重试] │
   └──────────────────────┘
```

---

### 3.3 用户点击 "修复后重试" (Z11)

**后端 SSE 事件序列：**

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T18    { type: "chat:typing", show: true }         打字动画
       (400ms 后)
T19    { type: "chat:typing", show: false }

T20    { type: "chat:message",                     🤖 "[Z11] 重新校验通过 ✅"
          role: "ai",
          content: "[Z11] 重新校验通过 ✅" }

T21    { type: "task:state",                       store: Z11 = "dn"
          taskId: "Z11", state: "dn" }

T22    { type: "tab:update", ...dash }             仪表盘：已完成 2
```

---

### 3.4 Z12 → Z13 (手工，快速流程)

两个手工步骤模式相同，每个触发一轮 chat:actions + 用户操作。

**Z12 进项核对 事件序列：**
```
T23    { type: "task:state", taskId: "Z12", state: "rn" }
T24    { type: "tab:update", ...dash }
T25    { type: "chat:typing", show: true }
       (250ms)
T26    { type: "chat:typing", show: false }
T27    { type: "chat:actions",
          taskId: "Z12",
          content: "[Z12] 进项核对\n电子税务局下载...",
          actions: [
            { id: "z12s", label: "强制跳过" },
            { id: "z12m", label: "手工处理", variant: "primary" }
          ]}
T28    { type: "done" }

--- 用户点击 "手工处理" ---

T29    { type: "task:state", taskId: "Z12", state: "dn" }
T30    { type: "tab:update", ...dash }
```

**Z13 销项核对** — 同 Z12，`taskId: "Z13"`，actions id 为 `z13s`/`z13m`。

---

### 3.5 Z14 增值税自动结转 (LG 自动，无用户操作)

**关键特征：** LG 自动步骤不需要用户操作，后端连续发事件不暂停。

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T31    { type: "task:state", taskId: "Z14", state: "rn" }
T32    { type: "tab:update", ...dash }             仪表盘：执行中 1

T33    { type: "chat:message",                     系统：⏳ [Z14] 增值税结转...
          role: "system",
          content: "[Z14] 增值税结转..." }

       (600ms 模拟执行)

T34    { type: "tab:update",                       右侧：新增 "Z14 凭证" tab
          tab: {                                     展示借贷分录：
            id: "z14",                               ┌─────────────────────────┐
            label: "Z14 凭证",                        │ 🧠 折换余额 ¥730,000     │
            widget_code: "<凭证预览HTML>"               ├──────────────┬────┬────┤
          }}                                          │ 科目          │借方│贷方│
                                                      │应交税费-转出  │730K│    │
                                                      │应交税费-未交  │    │730K│
                                                      └──────────────┴────┴────┘

T35    { type: "task:state", taskId: "Z14", state: "dn" }
T36    { type: "tab:update", ...dash }             仪表盘：已完成 4

T37    { type: "chat:message",                     🤖 "[Z14] 增值税结转完成 ✅ → 右侧查看凭证"
          role: "ai",
          content: "<b>[Z14]</b> 增值税结转完成 ✅...",
          html: true }
```

**注意：** 后端在 T34 同时将凭证 `GL-146-04-VAT-001 ¥730,000` 写入 session.vouchers，后续仪表盘会展示。

---

### 3.6 Z15 附加税计提 (LG 自动)

与 Z14 模式相同，连续事件不暂停。

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T38    { type: "task:state", taskId: "Z15", state: "rn" }
T39    { type: "tab:update", ...dash }
       (400ms)
T40    { type: "tab:update",                       右侧：新增 "Z15 凭证" tab
          tab: { id: "z15", label: "Z15 凭证",        借贷分录 6 行:
            widget_code: "..." }}                      借 640301 城建税 ¥51,100
                                                        贷 222105       ¥51,100
T41    { type: "task:state", taskId: "Z15", state: "dn" }
T42    { type: "tab:update", ...dash }             仪表盘：已完成 5
T43    { type: "chat:message",                     🤖 "[Z15] 附加税计提完成 ✅"
          role: "ai", content: "...", html: true }
```

---

### 3.7 Z16 季度印花税 (手工)

```
T44    { type: "task:state", taskId: "Z16", state: "rn" }
T45    { type: "tab:update", ...dash }
T46    { type: "chat:typing", show: true }
       (250ms)
T47    { type: "chat:typing", show: false }
T48    { type: "chat:actions",
          taskId: "Z16",
          content: "[Z16] 季度印花税\n按照印花税底稿...",
          actions: [
            { id: "z16s", label: "强制跳过" },
            { id: "z16m", label: "手工处理", variant: "primary" }
          ]}
T49    { type: "done" }

--- 用户点击 "手工处理" ---

T50    { type: "task:state", taskId: "Z16", state: "dn" }
T51    { type: "tab:update", ...dash }             仪表盘：已完成 6
```

**阶段①完成。** 后端自动进入阶段②。

---

### 3.8 阶段② 开始 — Group A 5 项并行

**关键特征：** 5 个检查同时执行，结果异步返回。通过的项自动完成，异常的项逐个展示给用户。

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T52    { type: "chat:stage", phase: 2 }            ② 总账检查

T53    { type: "task:state", taskId: "ZC1", state: "rn" }

T54    { type: "task:state", taskId: "Z17", state: "rn" }
T55    { type: "task:state", taskId: "Z18", state: "rn" }
T56    { type: "task:state", taskId: "Z19", state: "rn" }
T57    { type: "task:state", taskId: "Z20", state: "rn" }
T58    { type: "task:state", taskId: "Z21", state: "rn" }  ← 5个同时 rn

T59    { type: "chat:typing", show: true }
       (300ms)
T60    { type: "chat:typing", show: false }

T61    { type: "chat:message",                     🤖 "[ZC1] 总账检查 9项并行DAG
          role: "ai",                                → 右侧查看
          content: "...", html: true }               Group A（5项）并行执行中..."

T62    { type: "tab:update",                       右侧：新增 "ZC1 检查" tab
          tab: {                                     DAG 进度图：
            id: "zc1",                               ┌──────────────────────────────┐
            label: "ZC1 检查",                        │ 🧠 并行DAG说明               │
            widget_code: "<DAG进度HTML>"               │ 进度 0/9 (0%)                │
          }}                                          │ ▓░░░░░░░░                    │
                                                      │ ⚡ Group A (5项并行)          │
                                                      │   ◉ Z17 货币资金             │
                                                      │   ◉ Z18 应付未过账           │
                                                      │   ◉ Z19 应收未过账           │
                                                      │   ◉ Z20 成本例外             │
                                                      │   ◉ Z21 资产例外             │
                                                      │ ⏳ Group B (2项, 依赖A)       │
                                                      │   ○ Z22 物料单价             │
                                                      │   ○ Z23 发出商品             │
                                                      │ ⏳ Group C (2项, 依赖B)       │
                                                      │   ○ Z24 接收未入库           │
                                                      │   ○ Z25 接收未匹配           │
                                                      └──────────────────────────────┘

       (500ms 模拟查询)

T63    { type: "task:state", taskId: "Z19", state: "dn" }  ← Z19 通过

T64    { type: "task:state", taskId: "Z17", state: "err" }  ← Z17 异常
T65    { type: "task:state", taskId: "Z18", state: "err" }  ← Z18 异常
T66    { type: "task:state", taskId: "Z20", state: "err" }  ← Z20 异常
T67    { type: "task:state", taskId: "Z21", state: "err" }  ← Z21 异常

T68    { type: "tab:update",                       DAG 更新：
          tab: { id: "zc1", ... }}                  Z19 ✅ 通过
                                                    Z17 ⚠️ 余额<0  ← 内嵌异常表格
                                                    Z18 ⚠️ 2笔     ← 内嵌异常表格
                                                    Z20 ⚠️ 1条     ← 内嵌异常表格
                                                    Z21 ⚠️ 1条     ← 内嵌异常表格

T69    { type: "chat:message",                     🤖 "Group A 并行完成：
          role: "ai",                                Z19 ✅ | Z17 Z18 Z20 Z21 ⚠️
          content: "...", html: true }               请逐项处理异常："

T70    { type: "chat:actions",                     ┌─────────────────────────┐
          taskId: "Z17",                              Z17 货币资金 — 余额<0
          content: "Z17 货币资金 — 余额<0",           [强制跳过] [修复后重试]
          actions: [                                └─────────────────────────┘
            { id: "z17s", label: "强制跳过" },       流暂停 ⏸ 等待用户处理 Z17
            { id: "z17f", label: "修复后重试",
              variant: "primary" }
          ]}

T71    { type: "done" }
```

**此时 UI 快照：**
```
左侧聊天                              右侧面板
──────────────                        ──────────────
② 总账检查                            [📊 全景] [ZC1 检查] [Z14 凭证] [Z15 凭证]
                                      ┌────────────────────────────────┐
🤖 [ZC1] 总账检查 9项并行DAG...        │ 进度 1/9 (11%)                  │
                                      │ ▓░░░░░░░░░░                    │
🤖 Group A 并行完成：                  │                                │
   Z19 ✅ | Z17 Z18 Z20 Z21 ⚠️       │ ⚡ Group A (5项并行)            │
   请逐项处理异常                      │   ⚠️ Z17 货币资金  余额<0       │
                                      │     ┌───┬────┬────┬─────┬────┐│
   Z17 货币资金 — 余额<0               │     │科目│子目│币种│原币  │折换││
   ┌──────────────────────────┐       │     │1002│03  │USD │-1200 │-8520│
   │ [强制跳过]  [修复后重试]    │       │     └───┴────┴────┴─────┴────┘│
   └──────────────────────────┘       │   ⚠️ Z18 应付未过账  2笔         │
                                      │   ✅ Z19 应收未过账  通过         │
                                      │   ⚠️ Z20 成本例外   1条          │
                                      │   ⚠️ Z21 资产例外   1条          │
                                      │                                │
                                      │ ⏳ Group B (2项, 依赖A)         │
                                      │   ○ Z22 物料单价               │
                                      │   ○ Z23 发出商品               │
                                      │ ⏳ Group C (2项, 依赖B)         │
                                      │   ○ Z24 接收未入库             │
                                      │   ○ Z25 接收未匹配             │
                                      └────────────────────────────────┘
```

---

### 3.9 逐项处理 Group A 异常

用户逐个处理 Z17 → Z18 → Z20 → Z21，每次操作触发一轮新的 SSE 流。

**Z17 用户点击 "强制跳过"：**
```
T72    { type: "task:state", taskId: "Z17", state: "skip" }
T73    { type: "tab:update", ...zc1 }              DAG：Z17 ⏭ 已跳过

T74    { type: "chat:actions",                     立即弹出下一个：
          taskId: "Z18",                              Z18 应付未过账 — 2笔
          content: "Z18 应付未过账 — 2笔",             [强制跳过] [修复后重试]
          actions: [...z18s, z17f] }
T75    { type: "done" }
```

**Z18 用户点击 "强制跳过"：**
```
T76    { type: "task:state", taskId: "Z18", state: "skip" }
T77    { type: "tab:update", ...zc1 }              DAG：Z18 ⏭ 已跳过

T78    { type: "chat:actions",                     Z20 成本例外 — 1条
          taskId: "Z20", ... }
T79    { type: "done" }
```

**Z20 用户点击 "强制跳过"：**
```
T80    { type: "task:state", taskId: "Z20", state: "skip" }
T81    { type: "tab:update", ...zc1 }              DAG：Z20 ⏭ 已跳过

T82    { type: "chat:actions",                     Z21 资产例外 — 1条
          taskId: "Z21", ... }
T83    { type: "done" }
```

---

### 3.10 Z21 处理完成 → Group A 全部完成 → 进入 Group B

**Z21 用户点击 "强制跳过"：**

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T84    { type: "task:state", taskId: "Z21", state: "skip" }
T85    { type: "tab:update", ...zc1 }              DAG：Z21 ⏭ 已跳过
                                                    Group A 全部处理完毕 ✅

T86    { type: "chat:message",                     🤖 "Group A ✅ → Group B（2项并行）..."
          role: "ai",
          content: "Group A ✅ → Group B..." }

T87    { type: "task:state", taskId: "Z22", state: "rn" }
T88    { type: "task:state", taskId: "Z23", state: "rn" }
T89    { type: "tab:update", ...zc1 }              DAG：Group B 2项 ◉ running

       (400ms)

T90    { type: "task:state", taskId: "Z22", state: "dn" }  ← Z22 通过
T91    { type: "task:state", taskId: "Z23", state: "err" }  ← Z23 异常 ¥0.04

T92    { type: "tab:update", ...zc1 }              DAG：
                                                    Z22 ✅ 差异=0
                                                    Z23 ⚠️ 0.04 ← 内嵌差异表
                                                      ┌────┬─────────┬─────────┬──────┐
                                                      │科目│前端余额  │总账余额  │差异   │
                                                      │1405│2,345,678.96│2,345,679.00│-0.04│
                                                      └────┴─────────┴─────────┴──────┘

T93    { type: "chat:message",                     🤖 "Group B：Z22 ✅ | Z23 ⚠️ ¥0.04"
          role: "ai", content: "...", html: true }

T94    { type: "chat:actions",                     Z23 发出商品差异¥0.04
          taskId: "Z23",                              [强制跳过] [修复后重试]
          content: "Z23 发出商品差异¥0.04",
          actions: [...z23s, z23f] }
T95    { type: "done" }
```

---

### 3.11 Z23 处理完成 → Group B 全部完成 → 进入 Group C

```
时序    后端发送                                    前端渲染
─────  ──────────────────────────────────────────  ──────────────────────────
T96    { type: "task:state", taskId: "Z23", state: "skip" }
T97    { type: "tab:update", ...zc1 }              DAG：Z23 ⏭ 已跳过

T98    { type: "chat:message",                     🤖 "Group B ✅ → Group C..."
          role: "ai" }

T99    { type: "task:state", taskId: "Z24", state: "rn" }
T100   { type: "task:state", taskId: "Z25", state: "rn" }
T101   { type: "tab:update", ...zc1 }              DAG：Group C 2项 ◉ running

       (300ms)

T102   { type: "task:state", taskId: "Z24", state: "dn" }  ← Z24 通过
T103   { type: "task:state", taskId: "Z25", state: "dn" }  ← Z25 通过
T104   { type: "tab:update", ...zc1 }              DAG：全部 ✅
                                                    进度 9/9 (100%)
                                                    ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓

T105   { type: "task:state", taskId: "ZC1", state: "dn" }

T106   { type: "chat:message",                     🤖 "[ZC1] 总账检查完成
          role: "ai",                                ✅4通过 ⏭4跳过
          content: "...", html: true }               并行DAG 3组9项，比串行节省约40%"

T107   { type: "workflow:complete" }
T108   { type: "done" }
```

**最终 UI 快照：**
```
左侧聊天                              右侧面板
──────────────                        ──────────────
① 记账与审核                          [📊 全景] [ZC1 检查] [Z14 凭证] [Z15 凭证]
② 总账检查
                                      📊 全景 tab:
🤖 杰瑞绿洲...月结流程开始             ┌────────────────────────────────┐
🤖 [Z10] 记账类业务处理  [已完成]      │ 月结进度 · 杰瑞绿洲             │
🤖 [Z11] 凭证审核        [修复后重试]   │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 10/16 (63%)  │
👤 z12m                                │ 已完成: 10  执行中: 0          │
👤 z13m                                │ 等待: 6                       │
🤖 [Z14] 增值税结转完成 ✅              │                                │
🤖 [Z15] 附加税计提完成 ✅              │ 凭证统计: 2笔                  │
👤 z16m                                │  GL-146-04-VAT-001 增值税结转  │
🤖 [ZC1] 总账检查...                   │  GL-146-04-TAX-002 附加税计提  │
🤖 Group A 并行完成...                  │                                │
👤 Z17 跳过                            │ 异常跟踪:                      │
👤 Z18 跳过                            │ ⚠️ 4项已跳过                   │
👤 Z20 跳过                            │  Z17 货币资金余额<0            │
👤 Z21 跳过                            │  Z18 应付未过账2笔             │
🤖 Group B...                          │  Z20 成本模块例外              │
👤 Z23 跳过                            │  Z21 资产模块例外              │
🤖 Group C...                          │                                │
🤖 [ZC1] 总账检查完成 ✅4通过 ⏭4跳过   │ ZC1 检查 tab:                  │
                                      │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 9/9 (100%)   │
                                      │ ✅ Group A ✅ Group B ✅ Group C│
                                      └────────────────────────────────┘
```

---

## 四、交互式 UI 组件清单

### 4.1 左侧聊天区 (原生 Vue)

| 组件 | 触发事件 | 出现时机 |
|------|---------|---------|
| **消息气泡 (AI)** | `chat:message` (role=ai) | 每个 AI 回复 |
| **消息气泡 (系统)** | `chat:message` (role=system) | "⏳ [Z14] 增值税结转..." 等系统提示 |
| **阶段分隔线** | `chat:stage` | 每个阶段开始 |
| **操作卡片** | `chat:actions` | 手工步骤 + 异常等待用户决策 |
| **打字指示器** | `chat:typing` | AI "思考" 期间短暂显示 |
| **用户消息** | 用户操作后前端自行添加 | 点击按钮或发送文本 |

### 4.2 右侧数据面板 (WidgetRenderer iframe)

| Tab 类型 | 触发事件 | widget_code 内容 |
|----------|---------|-----------------|
| **📊 全景仪表盘** | 每个 `task:state` 后更新 | 统计卡片(完成/执行中/等待) + 进度条 + 凭证统计 + 异常跟踪 |
| **ZC1 检查 DAG** | Phase 2 每次状态变化时更新 | 3组分组展示 + 状态图标 + 内嵌异常数据表格 |
| **Z**_** 凭证预览** | LG 自动步骤完成时新增 | 借贷分录表格 + AI 洞察 |
| **Z**_** 数据表格** | 检查发现异常时新增/更新 | 带错误行高亮的数据表格 + AI 洞察 |

### 4.3 操作卡片按钮矩阵

| 任务 | 类型 | 按钮 | 点击后效果 |
|------|------|------|-----------|
| Z10 | 手工 | `[已完成]` | 标记 dn → 继续 Z11 |
| Z11 | LG异常 | `[强制跳过]` `[修复后重试]` | skip→继续Z12 / dn→重新校验→继续Z12 |
| Z12 | 手工 | `[强制跳过]` `[手工处理]` | skip/dn → 继续 Z13 |
| Z13 | 手工 | `[强制跳过]` `[手工处理]` | skip/dn → 继续 Z14 |
| Z16 | 手工 | `[强制跳过]` `[手工处理]` | skip/dn → 阶段①完成 → 进入阶段② |
| Z17-Z21 | 检查异常 | `[强制跳过]` `[修复后重试]` | skip→处理下一个 / dn→更新DAG→处理下一个 |
| Z23 | 检查异常 | `[强制跳过]` `[修复后重试]` | skip→进入 Group C / dn→进入 Group C |

---

## 五、数据结构汇总

### 5.1 Pinia Store 状态

```typescript
{
  // 待办列表
  todos: CompanyTodo[]
  todosLoaded: boolean

  // 聊天消息
  messages: ChatMessage[]

  // 任务状态 (持久化)
  taskStates: Record<string, TaskState>   // { "Z10": "dn", "Z11": "dn", ... }

  // 右侧 Tab
  tabs: PanelTab[]
  activeTabId: string

  // 工作流数据 (持久化)
  currentUser: string
  currentCompany: { code: string; name: string } | null
  startTime: number
  vouchers: VoucherEntry[]        // [{ id, desc, amt }]
  skippedItems: string[]          // ["Z17 货币资金余额<0", ...]
  taskLog: TaskLogEntry[]

  // 连接状态
  isStreaming: boolean
  awaitingAction: boolean
}
```

### 5.2 localStorage 持久化

Key: `glme_v4_state`

```jsonc
{
  "taskStates": { "Z10": "dn", "Z11": "dn", ... },
  "currentUser": "于军华",
  "currentCompany": { "code": "146", "name": "杰瑞绿洲..." },
  "startTime": 1745856000000,
  "vouchers": [
    { "id": "GL-146-04-VAT-001", "desc": "增值税结转", "amt": "¥730,000" },
    { "id": "GL-146-04-TAX-002", "desc": "附加税计提", "amt": "¥87,600" }
  ],
  "skippedItems": [
    "Z17 货币资金余额<0",
    "Z18 应付未过账2笔",
    "Z20 成本模块例外",
    "Z21 资产模块例外",
    "Z23 发出商品差异¥0.04"
  ],
  "taskLog": [...],
  "messages": [...],
  "tabs": [...],
  "activeTabId": "zc1",
  "savedAt": 1745856300000   // 24h 过期
}
```

### 5.3 后端会话状态

```typescript
{
  companyCode: "146",
  companyName: "杰瑞绿洲（新疆）环保科技有限公司",
  taskStates: Record<string, string>,
  vouchers: VoucherEntry[],
  skippedItems: string[],
  currentPhase: 2,
  nextAction: "Z23"    // 标记当前等待用户操作的任务，null=不等待
}
```

---

## 六、非 Happy Path 分支

### 6.1 用户选择 "修复后重试" (Z11)

```
用户点击 [修复后重试]
  → 后端模拟重新校验（400ms）
  → 发 chat:message "重新校验通过 ✅"
  → Z11 标记 dn
  → 继续 Z12
```

### 6.2 LG 步骤失败 (Z14 请求失败)

```
后端发现并发请求失败
  → Z14 标记 err
  → 发 chat:actions [强制跳过] [修复后重试]
  → 等待用户处理
```

### 6.3 页面刷新 / 意外关闭

```
页面重新加载
  → loadState() 检测到未过期数据
  → 弹窗: "发现未完成的月结会话... 是否恢复？"
  → 用户选恢复 → 还原所有聊天消息 + tab + 任务状态
  → 用户选忽略 → clearState() → 回到待办列表
```

### 6.4 并行 DAG Group A 全部通过 (无异常)

```
5 项检查全部返回 dn
  → 无 chat:actions 需要展示
  → 后端直接发 "Group A ✅ → Group B..."
  → 无缝进入下一组
  → 用户全程无需操作
```

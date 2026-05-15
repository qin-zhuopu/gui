# 月结纯聊天 · 设计文档

> 核心原则：整个应用就是一个聊天窗口，所有交互都是 Markdown 流式响应，前端只用 `StreamingMessage` 渲染。

---

## 1. 通信模型

```
前端                                    后端
 │                                       │
 │  GET /api/monthly-close/chat/start    │
 │  ?companyCode=146                     │
 │ ──────────────────────────────────>   │
 │  <── SSE stream ────────────────────  │
 │  data: # 阶段① 记账与审核\n\n         │
 │  data: [Z10] 记账类业务处理...         │
 │  data: ```show-widget\n               │
 │  data: {"title":"按钮","widget_code":" │
 │  data: <button onclick=...>...</button │
 │  data: "}```                          │
 │  data: [DONE]                         │
 │                                       │  流结束，等待用户
 │  用户点击按钮                          │
 │  GET /api/monthly-close/chat/action   │
 │  ?companyCode=146&actionId=z10ok       │
 │ ──────────────────────────────────>   │
 │  <── SSE stream (下一条回复) ────────  │
```

### 关键规则

1. **一个 SSE 流 = 一条 AI 回复**，流结束 = 消息结束
2. 回复内容是**纯 Markdown**，`data:` 行直接拼接
3. `[DONE]` 标记流结束
4. 操作按钮是 `show-widget` 里的 HTML，通过 `postMessage` 通知父页面
5. 用户操作后发起新的 SSE 流，得到下一条 AI 回复

---

## 2. SSE 数据格式

每个 `data:` 行就是 Markdown 文本片段，前端按顺序拼接后交给 `StreamingMessage` 渲染。

### 流结束标记
```
data: [DONE]
```

### 无结构化 JSON 事件

不再发 `{"type":"chat:message",...}`。每行 `data:` 就是纯文本。

---

## 3. Markdown 中的特殊语法

### 3.1 数据可视化：`show-widget` 代码围栏

和现有机制一致：

````markdown
[Z14] 增值税结转完成 ✅

```show-widget
{"title":"增值税结转凭证","widget_code":"<div>...</div>"}
```
````

`StreamingMessage` 自动解析 → `WidgetRenderer` iframe 渲染。

### 3.2 操作按钮：`show-widget` + postMessage

按钮也是 widget，HTML 里的按钮通过 `postMessage` 通知父页面：

````markdown
[Z10] 记账类业务处理，请确认已完成。

```show-widget
{"title":"","widget_code":"<button onclick=\"parent.postMessage({type:'action',actionId:'z10ok'},'*')\">已完成</button>"}
```
````

前端 `MonthlyCloseChat.vue` 监听 `message` 事件，收到 `action` 后发起新 SSE 流。

### 3.3 阶段分隔：普通 Markdown

不用特殊标记，直接用 Markdown 标题或分割线：

```markdown
---

## ① 记账与审核

---
```

或者后端自定义一个简单标记，前端渲染时替换为样式化的分隔线。

---

## 4. 后端改造

### 4.1 新增端点

```
GET  /api/monthly-close/chat/start?companyCode=146
GET  /api/monthly-close/chat/action?companyCode=146&actionId=z10ok
```

返回 SSE 流，每行 `data:` 是 Markdown 文本片段。

### 4.2 后端输出示例（Z10 + Z11）

```
data: ---
data: 
data: ## ① 记账与审核
data: 
data: ---
data: 
data: 杰瑞绿洲（新疆）环保科技有限公司 月结流程开始，当前期间 **2026年4月**。
data: 
data: **[Z10]** 记账类业务处理，请先完成股份支付、费用预提等。
data: 
data: ```show-widget
data: {"title":"","widget_code":"<div style=\"padding:8px\"><button style=\"padding:6px 14px;background:#e8600a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px\" onclick=\"parent.postMessage({type:'action',actionId:'z10ok'},'*')\">已完成</button></div>"}
data: ```
data: [DONE]
```

用户点击"已完成" → 前端发起 action SSE 流：

```
data: **[Z11]** 凭证审核（25条规则）执行中...
data: 
data: 发现 **3笔异常凭证**：
data: 
data: ```show-widget
data: {"title":"Z11 凭证审核","widget_code":"<style>...</style><table>...</table>"}
data: ```
data: 
data: 请决定处理方式：
data: 
data: ```show-widget
data: {"title":"","widget_code":"<div style=\"display:flex;gap:6px;padding:8px\"><button style=\"padding:4px 10px;border:1px solid #d0d0d0;background:#fff;border-radius:3px;cursor:pointer;font-size:10px\" onclick=\"parent.postMessage({type:'action',actionId:'z11s'},'*')\">强制跳过</button><button style=\"padding:4px 10px;background:#e8600a;color:#fff;border:none;border-radius:3px;cursor:pointer;font-size:10px\" onclick=\"parent.postMessage({type:'action',actionId:'z11f'},'*')\">修复后重试</button></div>"}
data: ```
data: [DONE]
```

---

## 5. 前端改造

### 5.1 `MonthlyCloseChat.vue`

全屏聊天，用 `StreamingMessage` 渲染所有消息。

```vue
<template>
  <div class="mc-chat">
    <header>...</header>
    <div class="chat-scroll">
      <div v-for="msg in messages" :key="msg.id" class="msg ai">
        <StreamingMessage :content="msg.content" :is-streaming="msg.streaming" />
      </div>
      <TypingIndicator v-if="isStreaming" />
    </div>
    <UserInput :disabled="true" />
  </div>
</template>
```

### 5.2 SSE 消费逻辑

```typescript
// 打开 SSE 流，实时拼接 content
async function openStream(url: string) {
  const msg = { id: genId(), content: '', streaming: true }
  messages.push(msg)

  const res = await fetch(url)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const chunk = decoder.decode(value, { stream: true })
    // 解析 SSE data: 行，拼接文本
    for (const line of chunk.split('\n')) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6)
        if (data === '[DONE]') break
        msg.content += data  // 直接拼接 Markdown 文本
      }
    }
  }
  msg.streaming = false
}
```

### 5.3 按钮交互

```typescript
window.addEventListener('message', (e) => {
  if (e.data?.type === 'action') {
    const actionId = e.data.actionId
    // 添加用户消息
    messages.push({ id: genId(), content: actionId, role: 'user' })
    // 发起新 SSE 流
    openStream(`/api/monthly-close/chat/action?companyCode=146&actionId=${actionId}`)
  }
})
```

---

## 6. 文件变更清单

### 新建

| 文件 | 说明 |
|------|------|
| `server/src/monthly-close/events/chat-stream.ts` | Markdown 文本流生成器，替代结构化事件 |

### 修改

| 文件 | 变更 |
|------|------|
| `server/src/monthly-close/monthly-close.controller.ts` | 新增 `chat/start` + `chat/action` 端点 |
| `server/src/monthly-close/monthly-close.service.ts` | 新增 chat 流方法 |
| `src/views/MonthlyCloseChat.vue` | 重写为纯 Markdown 流式聊天 |
| `src/composables/useMonthlyCloseChat.ts` | 重写为纯文本 SSE 拼接 + postMessage 监听 |

### 不改

| 文件 | 原因 |
|------|------|
| `StreamingMessage.vue` | 已支持 show-widget 解析 |
| `WidgetRenderer.vue` | 已支持 iframe 渲染 |
| `widget-parser.ts` | 已支持解析 |
| 现有双栏版所有文件 | 不影响 |

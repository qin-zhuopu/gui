# 单元测试指导

## 概览

| 位置 | 框架 | 用例数 | 运行命令 |
|------|------|--------|----------|
| `server/tests/dag.spec.ts` | Jest + ts-jest | 28 | `cd server && npx jest tests/dag.spec.ts --forceExit` |
| `server/tests/markdown-stream.spec.ts` | Jest + ts-jest | 25 | `cd server && npx jest tests/markdown-stream.spec.ts --forceExit` |
| `server/tests/node-schemas.spec.ts` | Jest + ts-jest | 25 | `cd server && npx jest tests/node-schemas.spec.ts --forceExit` |

## 核心原则

### 1. 单元测试优先 — bug 在这里被发现

测试效率金字塔：

```
        ╱ E2E（秒级，验证集成）╲
       ╱ 集成测试（百毫秒级）    ╲
      ╱ 单元测试（毫秒级，覆盖排列组合）╲
```

**规则**：引擎级代码（DAG runner、状态机、事件总线）的每个分支路径都必须有对应的单元测试。如果 E2E 发现了引擎 bug，必须先补单元测试复现，再修复，确保不会回归。

### 2. 变量控制法

每个测试只改变一个变量，其他条件固定。

```typescript
// ✅ 好：用最小 DAG 隔离"2→1 并行汇聚"这一个行为
const parallelDag = {
  nodes: [
    { nodeId: 'A', name: 'A', taskType: 'auto' },
    { nodeId: 'B', name: 'B', taskType: 'auto' },
    { nodeId: 'C', name: 'C', taskType: 'auto' },
  ],
  edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
}

// ❌ 差：用完整 16 节点 DAG 测试，出错时不知道是哪个环节的问题
```

### 3. 构造精简 DAG

不用完整的业务 DAG 测试引擎逻辑。用 3-5 节点的最小 DAG 精确复现场景：

| 场景 | 最小 DAG 结构 | 节点数 |
|------|--------------|--------|
| 串行 | A → B → C | 3 |
| 2→1 汇聚 | A→C, B→C | 3 |
| 5→1 汇聚 | P1-P5→T | 6 |
| 菱形 | S→A,B; A,B→E | 4 |
| 混合类型 | A(auto)+B(manual)→C | 3 |

### 4. 覆盖排列组合

对于引擎代码，必须覆盖以下维度的组合：

**状态机**（7 用例）：
- 每个合法转换：`wt→dn`, `wt→pending_human`, `pending_human→dn`, `pending_human→skip`, `pending_human→wt`
- 每个非法转换：终态不可转换、跳过中间状态

**DAG 引擎**（5 用例）：
- 拓扑校验：合法 DAG、引用不存在节点、自环、有环
- 依赖解析：无前序、单前序、多前序、skip 满足依赖

**DagRunner**（11 用例）：
- 基础流程：start、approve、skip、非法 submit、reset
- **并行竞态**（重点）：
  - 2→1 汇聚：后续只执行 1 次
  - 5→1 汇聚：后续只执行 1 次
  - 混合并行：auto 完成 + manual 等待 → 后续不提前执行
  - 菱形 DAG：分叉再汇聚，终点只执行 1 次
  - 完整 DAG 端到端：16 节点全部通过无报错
  - retry 不重复：同一节点多次 retry 每次只执行 1 次

### 5. 命名即文档

测试名称必须描述场景和预期结果：

```typescript
// ✅ 好
it('Z14+Z15 并行完成后 Z16 只执行一次', ...)
it('并行节点中一个 pending_human 不阻塞其他并行节点', ...)

// ❌ 差
it('test parallel', ...)
it('should work', ...)
```

## 反面教训

### 并行竞态 bug（2026-05-16）

**现象**：E2E happy path 测试中，Z16 确认后阶段②报错 `非法状态转换: dn → (auto_complete)`。

**根因**：`DagRunner.runReadyNodes()` 并行执行多个节点，每个节点完成后都调用 `runReadyNodes()` 推进后续。当 Z14 和 Z15 同时完成时，两者都发现 Z16 就绪并尝试执行，导致 Z16 被执行两次。

**为什么单元测试没发现**：原有测试只覆盖了串行路径（Z10→Z11），从未构造并行汇聚场景。

**修复**：
1. `executeNode` 开头加状态检查 + `running` Set 防重入
2. `runReadyNodes` 过滤已不是 `wt` 的节点

**教训**：
- 引擎代码的并行路径必须有专门的单元测试
- 用最小 DAG（3 节点）就能复现，不需要跑完整 16 节点流程
- 修复后补了 6 个并行相关用例，确保不回归

## 运行命令

```bash
# 运行全部单元测试
cd server && npx jest tests/dag.spec.ts --forceExit

# 运行并查看详细输出
cd server && npx jest tests/dag.spec.ts --forceExit --verbose

# 只运行匹配的用例
cd server && npx jest tests/dag.spec.ts --forceExit -t "并行"
```

## 测试用例清单

### 状态机（7 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | wt → dn (auto_complete) | 合法转换 |
| 2 | wt → pending_human (need_human) | 合法转换 |
| 3 | pending_human → dn (approve) | 合法转换 |
| 4 | pending_human → skip (skip) | 合法转换 |
| 5 | pending_human → wt (retry) | 合法转换 |
| 6 | dn 不可转换 | 终态拒绝 |
| 7 | skip 不可转换 | 终态拒绝 |

### DAG 引擎（5 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 月结 DAG 校验通过 | 16 节点 22 边无错误 |
| 2 | 初始状态下 Z10 是唯一就绪节点 | 无前序 = 就绪 |
| 3 | Z10 完成后 Z11 就绪 | 单前序满足 |
| 4 | Z16 完成后 Group A 5 个节点并行就绪 | 多后继并行 |
| 5 | skip 也满足依赖 | skip 视为终态 |

### DagRunner（11 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | start 后 Z10 进入 pending_human | 首节点 manual-confirm |
| 2 | approve Z10 后 Z11 进入 pending_human | 串行推进 + 异常 |
| 3 | skip Z10 后 Z11 也能推进 | skip 满足依赖 |
| 4 | 非法 submit 抛错 | wt 状态不可 submit |
| 5 | reset 后所有节点回到 wt | 状态清空 |
| 6 | Z14+Z15 并行完成后 Z16 只执行一次 | **并行竞态** |
| 7 | 5 个并行节点汇聚到 1 个后续节点 | **并行竞态** |
| 8 | 并行节点中一个 pending_human 不阻塞其他 | **混合并行** |
| 9 | 并行分叉再汇聚的完整链路（菱形 DAG） | **菱形竞态** |
| 10 | 完整月结 DAG 从头跑到尾不报错 | **端到端** |
| 11 | retry 后节点重新执行且不重复 | **retry 幂等** |

### DagService（5 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | init 创建 4 家公司任务 | 初始化正确 |
| 2 | start 后收到 notify | DAG 启动 |
| 3 | listTodos 返回正确数据 | 查询接口 |
| 4 | getTask 返回任务详情 | 查询接口 |
| 5 | reset 重新初始化 | 重置接口 |


## Markdown → SSE Token 流（`server/src/sse/markdown-stream.ts`）

### 架构

```
业务方法（返回纯 Markdown 字符串）
        ↓
streamMarkdown(res, markdown)  ← 统一入口
        ↓
tokenize()  ← 按 show-widget 围栏拆分段落
  ├─ tokenizeText()   ← 普通文本按词/字切分
  └─ tokenizeWidget() ← 围栏块按 ~100 字符块切分
        ↓
sendToken(res, token)  ← data: JSON\n\n 格式输出
        ↓
finish(res)  ← data: [DONE]\n\n + res.end()
```

### 设计原则

1. **业务层只返回纯 Markdown 字符串** — 不碰 HTTP/SSE/Response
2. **SSE 层统一切分** — 所有端点复用同一个 `streamMarkdown`
3. **幂等性** — 所有 token 拼接后严格等于原始输入（无丢失、无多余字符）
4. **前端渐进式渲染** — token 颗粒度足够细，前端逐个拼接即可实现打字机效果

### 切分规则

| 内容类型 | 切分方式 | token 示例 |
|---------|---------|-----------|
| 中文 | 单字 | `你`、`好` |
| 英文 | 单词 | `hello`、`world` |
| 空白 | 连续空白为一个 token | `  ` |
| 换行 | 独立 token | `\n` |
| Markdown 标记 | 独立 token | `**`、`###` |
| show-widget 围栏开头 | 独立 token | `` ```show-widget\n `` |
| show-widget JSON | ≤100 字符块 | `{"title":"...` |
| show-widget 围栏结尾 | 独立 token | `` \n``` `` |

### API

```typescript
import { streamMarkdown, streamMarkdownChunks, createMarkdownWriter } from '../sse'

// 方式1：一次性输出完整 Markdown
async function handler(res: Response) {
  const markdown = generateBusinessReply()  // 业务方法
  await streamMarkdown(res, markdown)
}

// 方式2：多段依次输出
await streamMarkdownChunks(res, ['第一段', '第二段'])

// 方式3：分步写入
const writer = createMarkdownWriter(res)
await writer.write('第一部分')
await writer.write('第二部分')
writer.done()
```

### 测试清单（25 用例）

**SSE 协议（3 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 设置正确的 SSE 响应头 | Content-Type/Cache-Control/Connection/X-Accel-Buffering |
| 2 | 流结束时发送 [DONE] 并调用 end() | 协议完整性 |
| 3 | 每个 token 都是 data: JSON\n\n 格式 | 格式合规 |

**普通文本切分（6 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 4 | 中文按单字切分 | `你好世界` → 4 个 token |
| 5 | 英文按单词切分 | `hello world` → 3 个 token |
| 6 | 中英混合正确切分 | 各自规则不干扰 |
| 7 | 换行符作为独立 token | `\n` 不粘连前后文本 |
| 8 | markdown 标记作为独立 token | `**` 独立 |
| 9 | 拼接还原原始文本 | 幂等性 |

**show-widget 围栏切分（4 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 10 | 围栏开头作为独立 token | `` ```show-widget\n `` |
| 11 | 围栏结尾作为独立 token | `` \n``` `` |
| 12 | JSON 按块切分（≤100 字符） | 大 JSON 不会一次性输出 |
| 13 | 拼接还原原始 widget | 幂等性 |

**混合内容（2 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 14 | 文本在 widget 前后正确切分 | 不互相干扰 |
| 15 | 多个 widget 块各自独立切分 | 2 个围栏开头 |

**API 变体（3 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 16 | streamMarkdownChunks 多段输出 | token 连续 |
| 17 | streamMarkdownChunks 只发一次 DONE | 协议正确 |
| 18 | createMarkdownWriter write+done | 分步写入 |

**幂等性（7 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 19-25 | 7 种典型 Markdown 输入 | 拼接后严格等于原始输入 |


## 节点数据结构 + Widget 渲染（`server/tests/node-schemas.spec.ts`）

### 架构

```
node-schemas.ts（数据结构定义 + mock 数据）
  ├─ NODE_SCHEMAS: 每个节点的 dataFields + decisionForm
  ├─ Z10Data/Z11Data/...: TypeScript 接口
  └─ getMockNodeData(nodeId): 返回结构化 mock 数据
        ↓
widget-builder.ts（数据 → HTML）
  └─ buildWidgetHtml(nodeId, data): 根据数据结构渲染 HTML
        ↓
mock-executor.ts（组装 NodeResult）
  └─ { data: { ...mockData, widgetHtml } }
        ↓
chat-renderer.ts（嵌入决策卡片）
  └─ buildDecisionCard(): Header + Body(widgetHtml) + Footer(备注+按钮)
        ↓
streamMarkdown(res, markdown) → SSE token 流
```

### 设计原则

1. **数据结构先行** — 每个节点先定义 `NodeSchema`（dataFields + decisionForm），再写 mock 数据和渲染逻辑
2. **数据与渲染分离** — `node-schemas.ts` 只管数据结构，`widget-builder.ts` 只管 HTML 渲染，互不耦合
3. **通用接口暴露** — 通过 `/api/mc/schema`、`/api/mc/mock-data`、`/api/mc/widget-preview` 可获取任意节点的结构定义和渲染结果
4. **Mock 即契约** — mock 数据必须符合 schema 定义的字段，单元测试验证这一点
5. **Widget 全部是 show-widget 围栏** — 前端不写死任何业务 UI，所有卡片都是后端根据数据结构动态生成的 HTML

### 通用接口

| 端点 | 用途 | 返回 |
|------|------|------|
| `GET /api/mc/schema?nodeId=Z11` | 获取节点数据字段 + 决策表单定义 | `{ dataFields, decisionForm }` |
| `GET /api/mc/schema` | 获取所有节点的 schema | `Record<nodeId, NodeSchema>` |
| `GET /api/mc/mock-data?nodeId=Z11` | 获取节点的结构化 mock 数据 | 符合 schema 的 JSON |
| `GET /api/mc/widget-preview?nodeId=Z11` | 获取渲染后的 HTML + 原始数据 | `{ html, rawData }` |

### 测试清单（25 用例）

**Schema 定义完整性（5 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 所有需要人工决策的节点都有 schema | Z10/Z11/Z12/Z13/Z16 |
| 2 | 每个 schema 都有 dataFields 和 decisionForm | 结构完整 |
| 3 | manual-confirm 节点有 approve + skip | 无 retry |
| 4 | check-retry 节点有 approve + skip + retry | 三个选项 |
| 5 | dataFields 每个字段都有 key/label/type/description | 字段规范 |

**Mock 数据符合 Schema（6 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 6 | Z10 mock 数据包含所有字段 | voucherCount/totalAmount/checkpoints |
| 7 | Z11 mock 数据包含异常明细 | errorCount/errors[]/suggestion/retryCount |
| 8 | Z11 retry 数据 retryCount 递增 | 变量控制 |
| 9 | Z12 mock 数据包含计提明细 | items[]/totalAmount |
| 10 | Z13 mock 数据包含折旧和摊销 | depreciation/amortization/voucherIds |
| 11 | Z16 mock 数据包含已完成项 | completedItems[]/pendingCheck |

**Widget Builder 数据→HTML（7 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 12 | Z10 widget 包含凭证数和金额 | 数据正确嵌入 HTML |
| 13 | Z11 widget 包含异常凭证表格 | 表格行数据 |
| 14 | Z11 retry widget 显示重试次数 | 动态内容 |
| 15 | Z12 widget 包含计提明细表格 | 科目/金额/状态 |
| 16 | Z13 widget 包含折旧和摊销金额 | 数字卡片 |
| 17 | Z16 widget 包含已完成项和待确认提示 | 清单 + 警告 |
| 18 | 未定义节点返回空字符串 | 边界情况 |

**Chat Renderer 集成（7 用例）**

| # | 用例 | 验证点 |
|---|------|--------|
| 19 | renderNotify 输出包含 show-widget 围栏 | 格式正确 |
| 20 | renderNotify 输出包含节点标识和名称 | Header 渲染 |
| 21 | renderNotify 输出包含备注输入框 | Footer 渲染 |
| 22 | renderNotify 输出包含操作按钮 | 按钮文案 + onclick |
| 23 | check-retry 节点包含 retry 按钮 | 三按钮 |
| 24 | widget_code 中包含业务数据 | JSON 解析验证 |
| 25 | 所有节点都能生成有效的 show-widget Markdown | 批量验证 |

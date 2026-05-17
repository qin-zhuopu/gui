# 端到端测试文档

## 概览

项目共 **8 个测试文件**，**30 个用例**，使用 Playwright 通过 CDP 连接已运行的 Chrome 浏览器执行。

**后端单元测试**：78 个用例（DAG 引擎 28 + Markdown SSE 流 25 + 节点 Schema/Widget 25），详见 [unit-testing.md](./unit-testing.md)。

| 文件 | 用例数 | 测试页面 | 类型 |
|------|--------|----------|------|
| `e2e/happy-monthly-close-dag.spec.ts` | 1 | `/monthly-close-dag` | Happy Path |
| `e2e/page.spec.ts` | 1 | `/widget-demo` | 基础 |
| `e2e/widget.spec.ts` | 2 | `/widget-demo` | 功能 |
| `e2e/monthly-close.spec.ts` | 4 | `/monthly-close` | 功能 |
| `e2e/monthly-close-v2.spec.ts` | 1 | `/monthly-close` | 功能 |
| `e2e/monthly-close-dag.spec.ts` | 7 | `/monthly-close-dag` | 功能 |
| `e2e/monthly-close-dag-widget.spec.ts` | 7 | `/monthly-close-chat` | Widget 渲染 |
| `e2e/sse-test.spec.ts` | 6 | `/sse-test` | 功能 |
| `e2e/incomplete-widget.spec.ts` | 7 | `/sse-incomplete` | 功能 |

## 核心原则

### 1. 端口可用性前置检查

**所有 E2E 测试在运行前必须自动检查所需端口是否可用。**

实现方式：`playwright.config.ts` 配置 `globalSetup: './e2e/global-setup.ts'`，在任何测试执行前：

- **并行** TCP 连接三个必需端口（CDP / 前端 / 后端）
- **5 秒超时**，超时视为不可用
- **任一端口不可用则立即报错退出**，打印清晰的错误信息和启动指引
- 不浪费时间运行注定失败的测试

```
═══════════════════════════════════════════════════════════
 E2E 测试无法启动 — 以下服务不可用：
═══════════════════════════════════════════════════════════
  ✗ Chrome CDP (localhost:9223) 不可用：ECONNREFUSED
──────────────────────────────────────────────────────────
 请确认以下服务已启动：
   1. Chrome: --remote-debugging-port=9223
   2. 前端:   cd gui && npm run dev (port 5173)
   3. 后端:   cd gui/server && npm run dev (port 3001)
═══════════════════════════════════════════════════════════
```

### 2. 通过 CDP 连接浏览器

不由 Playwright 启动浏览器，而是连接已运行的 Chrome 实例：

```typescript
const browser = await chromium.connectOverCDP(CDP_URL)
const context = browser.contexts()[0] || await browser.newContext()
const page = context.pages()[0] || await context.newPage()
```

好处：测试结束不关闭浏览器，可以手动检查页面状态。

### 3. 用 `getByTestId` 定位 DOM

**所有元素定位必须使用 `data-testid` 属性**，禁止用 CSS 选择器、XPath 或文本内容定位（文本断言用 `toContainText`）。

```typescript
// ✅ 正确
await expect(page.getByTestId('dag-title')).toHaveText('财务月结')
await page.getByTestId('dag-send-btn').click()

// ❌ 禁止
await page.locator('.send-button').click()
await page.locator('text=发送').click()
```

命名规范：
- 页面根容器：`{page}-page`（如 `mc-dag-page`）
- 操作按钮：`{action}-btn` 或 `action-{actionId}`
- 消息区域：`{page}-messages`
- 输入框：`{page}-input`

### 4. 测试隔离

- 每个 `test.describe` 块的 `beforeEach` 负责导航到目标页面
- 测试之间不共享状态
- 需要前置操作的测试（如"先初始化再启动"）在 `beforeEach` 中完成

### 5. 等待策略

- 优先用 Playwright 的自动等待（`toBeVisible`、`toContainText` 自带重试）
- SSE 推送等异步操作用 `waitForTimeout` 等待合理时间
- 不用 `waitForSelector`，用 `expect(locator).toBeVisible({ timeout: N })`

### 6. Happy Path 用例规范

**涉及业务的模块，必须有一个单独的 Happy Path 用例文件**，跑完整个预期的正常流程，同时作为验证和功能演示使用。

**命名规范**：`happy-{业务模块}.spec.ts`

```
e2e/
├── happy-monthly-close-dag.spec.ts    ← 月结 DAG 的完整 happy path
├── happy-widget-demo.spec.ts          ← Widget 系统的完整 happy path（如有）
├── monthly-close-dag.spec.ts          ← 月结 DAG 的分组单元测试
└── ...
```

**Happy Path 文件的要求**：

1. **单个测试用例**，从头到尾跑完整个业务流程（不拆分 describe）
2. **步骤用注释分隔**，每步标注 `═══ 第N步：xxx ═══`，方便阅读
3. **覆盖完整的正常路径**：初始化 → 核心操作 → 异常分支（选择跳过） → 最终完成
4. **断言最终结果**：流程完成消息、统计数据（节点数、跳过数）
5. **可作为功能演示**：新人看这个文件就能理解整个业务流程

**示例结构**：

```typescript
test.describe('[Happy Path] 月结 DAG — C001 完整流程', () => {
  test('C001 从初始化到流程完成', async ({ page }) => {
    // ═══ 第一步：打开页面 ═══
    // ═══ 第二步：初始化月结任务 ═══
    // ═══ 第三步：启动 C001 月结 ═══
    // ═══ 第四步：Z10 记账凭证录入 — 确认完成 ═══
    // ...
    // ═══ 最后一步：验证流程完成 ═══
  })
})
```

**与普通测试文件的区别**：

| 维度 | Happy Path (`happy-*.spec.ts`) | 普通测试 (`*.spec.ts`) |
|------|------|------|
| 用例数 | 1 个（完整流程） | 多个（分组验证） |
| 目的 | 验证 + 演示 | 回归 + 覆盖 |
| 粒度 | 端到端完整路径 | 单个功能点 |
| 失败含义 | 核心业务流程不通 | 某个功能点有问题 |

### 7. 测试分层策略 — 单元测试优先

**原则：bug 应该在单元测试中被发现，而不是等到 E2E 才暴露。**

测试效率金字塔：

```
        ╱ E2E（秒级，验证集成）╲
       ╱ 集成测试（百毫秒级）    ╲
      ╱ 单元测试（毫秒级，覆盖排列组合）╲
```

**单元测试的要求**：

1. **变量控制法**：每个测试只改变一个变量，其他条件固定。用最小 DAG 隔离被测行为。
2. **覆盖排列组合**：并行节点数 × 汇聚方式 × 节点类型 × 状态组合，穷举关键路径。
3. **构造精简 DAG**：不用完整的 16 节点月结 DAG 测试引擎逻辑，用 3-5 节点的最小 DAG 精确复现场景。
4. **命名即文档**：测试名称描述场景和预期，如 `Z14+Z15 并行完成后 Z16 只执行一次`。

**必须用单元测试覆盖的场景**：

| 场景 | 变量 | 验证点 |
|------|------|--------|
| 2→1 并行汇聚 | 2 个前序并行完成 | 后续节点只执行 1 次 |
| 5→1 并行汇聚 | 5 个前序并行完成 | 后续节点只执行 1 次 |
| 混合并行（auto + manual） | 一个完成一个等待 | 后续不提前执行 |
| 菱形 DAG（分叉再汇聚） | S→A,B→E | E 只执行 1 次 |
| 完整 DAG 端到端 | 16 节点全部 approve | 所有节点 dn，无报错 |
| retry 不重复 | 同一节点多次 retry | 每次只执行 1 次 |

**反面教训**：本项目曾出现 `非法状态转换: dn → (auto_complete)` 的并行竞态 bug。原因是单元测试只覆盖了串行路径（Z10→Z11），从未测试并行汇聚场景。该 bug 直到 E2E happy path 测试才暴露，浪费了大量调试时间。

**规则**：引擎级代码（DAG runner、状态机）的每个分支路径都必须有对应的单元测试。如果 E2E 发现了引擎 bug，必须先补单元测试复现，再修复，确保不会回归。

## 环境配置

### `.env` 配置

```bash
E2E_CDP_PORT=9223          # Chrome CDP 调试端口
E2E_CDP_HOST=localhost     # Chrome CDP 地址
E2E_APP_HOST=localhost     # 前端应用地址
E2E_APP_PORT=5173          # 前端应用端口
E2E_API_HOST=localhost     # 后端 API 地址
E2E_API_PORT=3001          # 后端 API 端口
VITE_DEV_SERVER_PORT=3001  # 前端连接后端的端口
```

### 启动 Chrome CDP

```bash
"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9223
```

### 启动服务

```bash
# 前端
npm run dev

# 后端
cd server && npm run dev
```

## 运行命令

```bash
# 运行全部测试
npm run test:e2e

# 运行单个文件
npm run test:e2e:file -- e2e/monthly-close-dag.spec.ts

# 带 UI 界面运行
npm run test:e2e:ui

# 列出所有测试文件
npm run test:e2e:list
```

## 文件结构

```
e2e/
├── global-setup.ts                    # 端口可用性前置检查（TCP 连接 + 超时）
├── setup.ts                           # Playwright fixture（CDP 连接 + URL 常量）
├── happy-monthly-close-dag.spec.ts    # [Happy Path] 月结 DAG 完整业务流程
├── page.spec.ts                       # Widget Demo 页面基础
├── widget.spec.ts                     # Widget 生成功能
├── monthly-close.spec.ts              # 月结旧版（结构化事件）
├── monthly-close-v2.spec.ts           # 月结旧版（双栏布局）
├── monthly-close-dag.spec.ts          # 月结 DAG 版（分组功能测试）
├── monthly-close-dag-widget.spec.ts   # 月结 DAG Widget 渲染 + DOM 完整性断言
├── sse-test.spec.ts                   # SSE 完整渲染测试
└── incomplete-widget.spec.ts          # 流式步骤演示
```

## 测试用例清单

### `happy-monthly-close-dag.spec.ts` — [Happy Path] 月结 DAG 完整流程（1 用例）

| # | 用例 | 步骤 |
|---|------|------|
| 1 | C001 从初始化到流程完成 | ①打开页面 → ②初始化任务 → ③启动C001 → ④Z10确认 → ⑤Z11跳过 → ⑥Z12确认 → ⑦Z13确认 → ⑧Z14/Z15自动 → ⑨Z16确认 → ⑩阶段②自动 → ⑪验证完成（16节点，1跳过） |

### `page.spec.ts` — Widget Demo 页面基础（1 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 应该正确加载页面并显示所有元素 | 页面标题、侧边栏、主内容区、空状态、4 种 Widget 按钮、系统说明 |

### `widget.spec.ts` — Widget 生成功能（2 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 应该能生成并完整显示 widget | 点击生成 → 空状态消失 → widget iframe 渲染 → 清空按钮可用 |
| 2 | 应该能清空并重新生成 | 生成 → 清空 → 空状态恢复 → 再次生成成功 |

### `monthly-close.spec.ts` — 月结旧版（4 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 应该正确加载页面 | 页面标题、侧边栏、主内容区 |
| 2 | 应该显示获取月结待办按钮 | 按钮可见、操作卡片、信息卡片 |
| 3 | 点击获取月结待办应该显示公司列表 | SSE 流完成 → widget iframe → 3 家公司名称 |
| 4 | 应该能清空内容 | 清空后空状态恢复、按钮禁用 |

### `monthly-close-v2.spec.ts` — 月结旧版双栏（1 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 页面加载 → 待办列表 → 点击开始 → 双栏 → 欢迎消息 | 完整 happy path：待办卡片 → 开始按钮 → 双栏布局 → 聊天面板 → 阶段分隔 → 数据面板 |

### `monthly-close-dag.spec.ts` — 月结 DAG 版（7 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 页面基本结构渲染正确 | 根容器、Header、标题、重置按钮、欢迎消息、消息区、输入区、建议按钮 |
| 2 | 点击初始化按钮 → 显示公司列表 | 欢迎消失 → AI 消息含 C001-C004 |
| 3 | 输入"待办" → 触发初始化 | 关键词匹配 → 初始化成功 |
| 4 | 输入公司编码 → 启动月结 → 收到 Z10 通知 | SSE 推送 → Z10 pending_human → 操作按钮可见 |
| 5 | 确认 Z10 → Z11 异常 → 跳过 Z11 → Z12 通知 | 决策提交 → DAG 推进 → 异常通知 → 跳过 → 下一节点 |
| 6 | 重置按钮清空所有状态 | 重置 → 消息含"任务已重置" |
| 7 | 页面加载后 SSE 连接建立 | 连接状态指示器显示在线 |

### `monthly-close-dag-widget.spec.ts` — 决策卡片 Widget 渲染（7 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 初始化后公司列表渲染为 show-widget iframe | widget-renderer 可见、iframe 可见、#__root 含 C001/杰瑞集团总部 |
| 2 | 公司列表 iframe 内有可点击的"开始月结"按钮 | iframe 内 `[onclick]` 元素 ≥ 4 |
| 3 | 启动月结后通知卡片渲染为 widget iframe | 多个 iframe、最新含 Z10/记账凭证录入 |
| 4 | Z10 决策卡片包含备注输入框和操作按钮 | input#remark-* 可见、button 文案含"确认完成/跳过"、卡片高度 < 400px |
| 5 | 决策卡片 iframe 无滚动条（高度自适应） | renderer 高度 = iframe 高度、高度 > 100、聊天窗口自动滚动到底部 |
| 6 | Z10 卡片完整 DOM 断言 | card-{Z10} 系列 testid 全部 toBeVisible、数据含 156/12,450,000/检查要点、remark toBeEditable、按钮 toBeEnabled |
| 7 | Z11 异常卡片所有 DOM 元素可见、可交互、无滚动条 | card-{Z11} 系列 testid 全部 toBeVisible、数据含 #1042/#1078/#1103/借贷不平/缺少附件/科目使用错误、状态文案="异常"、remark toBeEditable、三按钮 toBeEnabled、无 overflow |

### `sse-test.spec.ts` — SSE 完整渲染测试（6 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 页面应该正确加载 | 页面容器、侧边栏、空状态、清空按钮禁用 |
| 2 | 完整图表 Widget 应该渲染 iframe | 点击 → iframe 内 canvas 可见 |
| 3 | 完整表格 Widget 应该渲染 | iframe 内 4 行（1 header + 3 data） |
| 4 | 文本+Widget 混合应该同时显示 | 文本段 + widget 同时可见 |
| 5 | 多个 Widget 连续应该渲染多个 iframe | 2 个 widget renderer + 2 个 iframe |
| 6 | 清空按钮应该重置内容 | 清空 → 空状态恢复 |

### `incomplete-widget.spec.ts` — 流式步骤演示（7 用例）

| # | 用例 | 验证点 |
|---|------|--------|
| 1 | 页面应该正确加载 | 页面容器、侧边栏、空状态 |
| 2 | 步骤1 围栏开头 | 内容区可见（无 widget） |
| 3 | 步骤2 部分 JSON | 内容区可见（streaming 提取） |
| 4 | 步骤3 +CSS | iframe 内有 style + h3 + #amount，无 #rate（截断） |
| 5 | 步骤4 +HTML | iframe 内 h3 + #amount + #rate + button 全可见 |
| 6 | 步骤5 +JS | 点击计算按钮 → #result 含"预计回报"和"万元" |
| 7 | 清空按钮应该重置内容 | 清空 → 空状态恢复 |

## 关键文件

| 文件 | 职责 |
|------|------|
| `playwright.config.ts` | Playwright 配置：globalSetup、testDir、timeout、单 worker |
| `e2e/global-setup.ts` | 端口前置检查：并行 TCP 连接、5s 超时、失败退出 |
| `e2e/setup.ts` | 测试 fixture：CDP 连接、URL 常量、`test`/`expect` 导出 |
| `.env` | 端口配置（CDP/APP/API） |

# 方法论 / 指导文档

项目开发过程中沉淀的测试策略、设计哲学和工程规范。

## 文档索引

| 文档 | 内容 |
|------|------|
| [e2e-testing.md](./e2e-testing.md) | E2E 测试规范：端口前置检查、CDP 连接、getByTestId 定位、Happy Path 命名规范、测试分层策略 |
| [unit-testing.md](./unit-testing.md) | 单元测试指导：变量控制法、构造精简 DAG、覆盖排列组合、反面教训记录 |

## 代码与测试路径映射

### 后端（`server/`）

| 模块 | 源码路径 | 测试路径 |
|------|---------|---------|
| 通用工作流引擎 | `server/src/workflow/` | `server/tests/dag.spec.ts`（状态机 + DAG 引擎 + DagRunner） |
| ├ 类型定义 | `server/src/workflow/types.ts` | — |
| ├ 状态机 | `server/src/workflow/state-machine.ts` | `dag.spec.ts` → "状态机" describe |
| ├ DAG 引擎 | `server/src/workflow/dag-engine.ts` | `dag.spec.ts` → "DAG 引擎" describe |
| └ DAG 执行器 | `server/src/workflow/dag-runner.ts` | `dag.spec.ts` → "DagRunner" describe |
| SSE Token 流 | `server/src/sse/markdown-stream.ts` | `server/tests/markdown-stream.spec.ts`（25 用例） |
| 节点数据结构 + Widget | `server/src/monthly-close/dag/node-schemas.ts` + `widget-builder.ts` | `server/tests/node-schemas.spec.ts`（25 用例） |
| 月结业务层 | `server/src/monthly-close/dag/` | `dag.spec.ts` → "DagService" describe |
| ├ DAG 定义 | `server/src/monthly-close/dag/task-definition.ts` | — |
| ├ Mock 执行器 | `server/src/monthly-close/dag/mock-executor.ts` | — |
| ├ SSE 事件总线 | `server/src/monthly-close/dag/event-bus.ts` | — |
| ├ 业务服务 | `server/src/monthly-close/dag/dag-service.ts` | `dag.spec.ts` → "DagService" describe |
| └ Controller | `server/src/monthly-close/dag/dag.controller.ts` | E2E 覆盖 |
| 旧版月结（SSE 流） | `server/src/monthly-close/events/` | `server/tests/api.spec.ts` |
| 旧版月结（Controller） | `server/src/monthly-close/monthly-close.controller.ts` | E2E 覆盖 |

### 前端（`src/`）

| 模块 | 源码路径 | 测试路径 |
|------|---------|---------|
| DAG 月结页面 | `src/views/MonthlyCloseDag.vue` | `e2e/monthly-close-dag.spec.ts` + `e2e/happy-monthly-close-dag.spec.ts` |
| DAG 聊天逻辑 | `src/composables/useDagChat.ts` | E2E 覆盖 |
| ├ 决策卡片构建 | `src/composables/useDagChat.ts` → `buildNotifyCard()` | `e2e/monthly-close-dag-widget.spec.ts`（DOM 断言） |
| SSE 长连接 | `src/composables/useEventSource.ts` | E2E 覆盖 |
| 旧版月结聊天 | `src/views/MonthlyCloseChat.vue` | `e2e/monthly-close.spec.ts` |
| 旧版月结页面 | `src/views/MonthlyClose.vue` | `e2e/monthly-close-v2.spec.ts` |
| Widget 系统 | `src/components/StreamingMessage.vue` + `WidgetRenderer.vue` | `e2e/widget.spec.ts` + `e2e/sse-test.spec.ts` + `e2e/incomplete-widget.spec.ts` + `e2e/monthly-close-dag-widget.spec.ts` |

### E2E 测试基础设施

| 文件 | 职责 |
|------|------|
| `playwright.config.ts` | Playwright 配置（globalSetup、timeout、单 worker） |
| `e2e/global-setup.ts` | 端口前置检查（TCP 连接 CDP/APP/API，5s 超时） |
| `e2e/setup.ts` | 测试 fixture（CDP 连接、URL 常量、`test`/`expect` 导出） |

### 快速运行

```bash
# 单元测试 — DAG 引擎（28 用例，~6s）
cd server && npx jest tests/dag.spec.ts --forceExit

# 单元测试 — Markdown SSE 流（25 用例，~6s）
cd server && npx jest tests/markdown-stream.spec.ts --forceExit

# 单元测试 — 节点 Schema + Widget（25 用例，~4s）
cd server && npx jest tests/node-schemas.spec.ts --forceExit

# 单元测试 — 全部（78 用例）
cd server && npx jest --forceExit

# E2E 全部（30 用例，~60s，需要 Chrome+前端+后端已启动）
npx playwright test

# E2E 单个 Happy Path
npx playwright test e2e/happy-monthly-close-dag.spec.ts

# E2E 单个功能模块
npx playwright test e2e/monthly-close-dag.spec.ts
```

## 核心理念

1. **单元测试优先** — bug 应该在毫秒级的单元测试中被发现，而不是等到秒级的 E2E
2. **端口前置检查** — E2E 运行前自动验证所有依赖服务可用，失败即退出
3. **Happy Path 即文档** — 业务模块必须有完整流程的 E2E 用例，兼做验证和功能演示
4. **变量控制法** — 每个测试只改变一个变量，用最小结构隔离被测行为
5. **反面教训驱动** — 每次 bug 复盘后补充对应的测试用例和文档记录

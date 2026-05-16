# 单元测试指导

## 概览

| 位置 | 框架 | 用例数 | 运行命令 |
|------|------|--------|----------|
| `server/tests/dag.spec.ts` | Jest + ts-jest | 28 | `cd server && npx jest tests/dag.spec.ts --forceExit` |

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

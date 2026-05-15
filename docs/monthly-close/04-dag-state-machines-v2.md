# 总账月结智能体 · DAG与状态机定义

> **版本：** v2.0  
> **日期：** 2026-04-28  
> **变更：** 检查阶段并行化DAG + 状态持久化 + 每节点完整状态机

---

## 一、有向无环图（DAG）

### 1.1 全局DAG（混合编排）

44个任务分5阶段，阶段间串行，阶段②内部3组并行：

```
┌──────────────────────────────────────────────────────────────────┐
│  阶段① 记账与审核（7项串行）                                       │
│                                                                   │
│  Z10 → Z11 → Z12 → Z13 → Z14 → Z15 → Z16                      │
│  手工   LG    手工   手工   LG    LG    手工                       │
└──────────────────────────┬───────────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│  阶段② 总账检查（9项并行DAG）                                      │
│                                                                   │
│  ┌── Group A（5项并行·无依赖）──────────────────────────────┐     │
│  │   Z17(货币) Z18(应付) Z19(应收) Z20(成本) Z21(资产)      │     │
│  └──────────────────────┬───────────────────────────────────┘     │
│                         ▼ 全部完成/跳过                            │
│  ┌── Group B（2项并行·依赖A）──────────────────────────────┐      │
│  │   Z22(物料单价) Z23(发出商品)                            │      │
│  └──────────────────────┬──────────────────────────────────┘      │
│                         ▼ 全部完成/跳过                            │
│  ┌── Group C（2项并行·依赖B）──────────────────────────────┐      │
│  │   Z24(接收未入库) Z25(接收未匹配)                        │      │
│  └──────────────────────────────────────────────────────────┘      │
└──────────────────────────┬───────────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│  阶段③ 稽核与重估（5项串行）                                       │
│  Z26(币种重估) → Z27(应付稽核) → Z28(应收稽核) → Z29(GL) → Z30   │
└──────────────────────────┬───────────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│  阶段④ INTER导入（3项串行）                                        │
│  Z31(RPA) → Z32(LG) → Z33(RPA)                                  │
└──────────────────────────┬───────────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│  阶段⑤ 报表出具（20项串行）                                        │
│  Z34→Z35→Z36→Z37→Z38→Z39→Z40→Z41→Z42→Z43→Z44               │
│  →Z45→Z46→Z47→Z48→Z49→Z50→Z51→Z52→Z53 → [END]              │
└──────────────────────────────────────────────────────────────────┘
```

### 1.2 并行DAG依赖关系图（Mermaid）

```mermaid
graph TD
    subgraph Phase1[阶段① 记账与审核]
        Z10[Z10 记账业务<br/>手工] --> Z11[Z11 凭证审核<br/>LG]
        Z11 --> Z12[Z12 进项核对<br/>手工]
        Z12 --> Z13[Z13 销项核对<br/>手工]
        Z13 --> Z14[Z14 增值税结转<br/>LG]
        Z14 --> Z15[Z15 附加税计提<br/>LG]
        Z15 --> Z16[Z16 印花税<br/>手工]
    end

    subgraph Phase2[阶段② 总账检查 · 并行DAG]
        subgraph GroupA[Group A · 5项并行]
            Z17[Z17 货币资金]
            Z18[Z18 应付未过账]
            Z19[Z19 应收未过账]
            Z20[Z20 成本例外]
            Z21[Z21 资产例外]
        end
        subgraph GroupB[Group B · 2项并行]
            Z22[Z22 物料单价]
            Z23[Z23 发出商品]
        end
        subgraph GroupC[Group C · 2项并行]
            Z24[Z24 接收未入库]
            Z25[Z25 接收未匹配]
        end
        Z17 & Z18 & Z19 & Z20 & Z21 --> GA{A全部完成}
        GA --> Z22 & Z23
        Z22 & Z23 --> GB{B全部完成}
        GB --> Z24 & Z25
    end

    Z16 --> Z17 & Z18 & Z19 & Z20 & Z21
    Z24 & Z25 --> GC{C全部完成}
    GC --> Z26

    subgraph Phase3[阶段③ 稽核与重估]
        Z26[Z26 币种重估] --> Z27[Z27 应付稽核]
        Z27 --> Z28[Z28 应收稽核]
        Z28 --> Z29[Z29 GL异常]
        Z29 --> Z30[Z30 毛利率]
    end

    Z30 --> Z31

    subgraph Phase4[阶段④ INTER导入]
        Z31[Z31 内部交易<br/>RPA] --> Z32[Z32 INTER检查<br/>LG]
        Z32 --> Z33[Z33 HFM INTER<br/>RPA]
    end

    Z33 --> Z34

    subgraph Phase5[阶段⑤ 报表出具]
        Z34[Z34] --> Z35[Z35] --> Z36[Z36] --> Z37[Z37]
        Z37 --> Z38[Z38] --> Z39[Z39] --> Z40[Z40]
        Z40 --> Z41[Z41] --> Z42[Z42] --> Z43[Z43]
        Z43 --> Z44[Z44] --> Z45[Z45] --> Z46[Z46]
        Z46 --> Z47[Z47] --> Z48[Z48] --> Z49[Z49]
        Z49 --> Z50[Z50] --> Z51[Z51] --> Z52[Z52] --> Z53[Z53]
    end

    style GroupA fill:#fff5ef,stroke:#e8600a
    style GroupB fill:#e3f2fd,stroke:#1565c0
    style GroupC fill:#f3e5f5,stroke:#6a1b9a
```

### 1.3 节点类型统计

| 节点类型 | 数量 | 节点列表 |
|---------|------|---------|
| LG自动 | 22 | Z11,Z14,Z15,Z17-Z30,Z32,Z45,Z47,Z52,Z53 |
| RPA | 16 | Z31,Z33,Z35-Z40,Z42-Z44,Z46,Z48,Z49,Z51 |
| 手工 | 6 | Z10,Z12,Z13,Z16,Z34,Z41,Z50 |

### 1.4 并行组依赖说明

| 组 | 节点 | 依赖 | 数据依赖原因 |
|----|------|------|-------------|
| A | Z17-Z21 | 阶段①完成 | 5项分别查询不同EBS模块，互不影响 |
| B | Z22-Z23 | A全部完成 | 物料单价依赖成本模块(Z20)确认；发出商品依赖应收应付确认 |
| C | Z24-Z25 | B全部完成 | 接收检查依赖发出商品(Z23)余额确认 |

---

## 二、每个节点的状态机定义

### 2.1 阶段① 记账与审核

#### Z10 · 记账类业务处理
```
类型: 手工操作
状态机: wt → rn(显示提示) → dn(用户确认已完成)
按钮: [已完成，继续]
持久化: setS('Z10','dn') 触发 saveState()
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> rn: 流程启动
    rn --> dn: 用户[已完成]
    dn --> [*]
```

#### Z11 · 凭证审核
```
类型: LG自动
状态机: wt → rn(查询凭证+校验25条规则) → dn(无违规) / err(有违规)
  err → skip(强制跳过) / rn(修复后重试)
按钮: [强制跳过] [修复后重试]
数据源: GL_JE_HEADERS + GL_JE_LINES + GL_CODE_COMBINATIONS
右侧面板: Z11凭证审核Tab，展示违规凭证表格+AI诊断
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> rn: Z10完成
    rn --> dn: 25条规则全部通过
    rn --> err: 发现违规凭证
    err --> skip: [强制跳过]
    err --> rn: [修复后重试]
    dn --> [*]
    skip --> [*]
```

#### Z12 · 进项核对 / Z13 · 销项核对
```
类型: 手工操作
状态机: wt → rn → dn(手工处理) / skip(强制跳过)
按钮: [强制跳过] [手工处理]
```

#### Z14 · 增值税自动结转
```
类型: LG自动
状态机: wt → rn(查询折换余额)
  余额=0 → dn(无需处理)
  余额≠0 → rn(提交CUX并发请求) → dn(展示凭证) / err(请求失败)
数据源: GL_BALANCES (应交税费-应交增值税)
并发请求: CUX_GL_UNUSUAL_PKG.CUX_IMPORT_VATGL_PRO
右侧面板: Z14凭证Tab，展示借贷分录
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> rn: Z13完成
    rn --> dn: 余额=0 或 凭证生成成功
    rn --> err: 并发请求失败
    err --> skip: [强制跳过]
    err --> rn: [修复后重试]
    dn --> [*]
    skip --> [*]
```

#### Z15 · 附加税计提
```
类型: LG自动
状态机: 同Z14
计算: 未交增值税 × 7%(城建) + 3%(教育) + 2%(地方)
凭证科目: 借640301/640302/640303 贷222105/222106/222107
```

#### Z16 · 季度印花税
```
类型: 手工操作
状态机: wt → rn → dn / skip
按钮: [强制跳过] [手工处理]
```

---

### 2.2 阶段② 总账检查（并行DAG）

#### 并行组网关状态机

```mermaid
stateDiagram-v2
    [*] --> idle: 等待上游
    idle --> dispatching: 上游组/阶段完成
    dispatching --> parallel_running: 同时启动组内所有节点
    
    state parallel_running {
        [*] --> monitoring
        monitoring --> all_done: 所有节点 dn/skip
        monitoring --> has_errors: 存在 err 节点
        has_errors --> user_handling: 集中展示异常，逐项处理
        user_handling --> monitoring: 用户处理一项
    }
    
    parallel_running --> group_done: 组内全部 dn/skip
    group_done --> [*]: 触发下游组
```

#### Z17 · 货币资金余额
```
类型: LG自动 | 并行组: A
状态机: wt → rn(CUX_CURRENCY_BLANCE_PKG) → dn(无余额<0) / err(有余额<0)
展示字段: 公司/科目/子目/说明/币种/原币金额/折换金额
按钮: [强制跳过] [修复后重试]
```

#### Z18 · 应付未过账
```
类型: LG自动 | 并行组: A
状态机: wt → rn(CUX_应付未过账检查表) → dn(无数据) / err(有数据)
展示字段: 发票号/供应商/金额/创建日期/状态
```

#### Z19 · 应收未过账
```
类型: LG自动 | 并行组: A
状态机: 同Z18，数据源为CUX_应收未过账检查表
```

#### Z20 · 成本模块例外
```
类型: LG自动 | 并行组: A
状态机: wt → rn(子分类帐期间关闭例外报表) → dn(无例外) / err(有例外)
展示字段: 物料编码/物料描述/标准成本/实际成本/偏差率/状态
```

#### Z21 · 资产模块例外
```
类型: LG自动 | 并行组: A
状态机: 同Z20
展示字段: 资产编号/资产描述/预期折旧/实际折旧/差异/状态
```

#### Z22 · 物料单价检查
```
类型: LG自动 | 并行组: B（依赖A完成）
状态机: wt → rn(CUX:物料单价检查差异报表) → dn(差异=0) / err(差异≠0)
展示字段: 科目/物料单价检查表/科目明细账/差异
```

#### Z23 · 发出商品余额
```
类型: LG自动 | 并行组: B（依赖A完成）
状态机: 同Z22，科目为1405
展示字段: 科目/前端余额/总账余额/差异金额/差异原因
```

#### Z24 · 接收未入库
```
类型: LG自动 | 并行组: C（依赖B完成）
状态机: wt → rn → dn(无异常) / err(有异常)
```

#### Z25 · 接收未匹配
```
类型: LG自动 | 并行组: C（依赖B完成）
状态机: 同Z24
```

---

### 2.3 阶段③ 稽核与重估

#### Z26 · 币种重估
```
类型: LG自动
状态机: wt → rn(提交EBS标准币种重估并发请求) → dn(展示凭证) / err
右侧面板: Z26凭证Tab，展示各币种重估分录
```

#### Z27 · 应付前后端稽核
```
类型: LG自动
状态机: wt → rn(CUX:应付月结前后端整体稽核表) → dn(无差异) / err(有差异)
AI能力: 根因分析——关联Z18未过账数据，识别跨期发票
展示字段: 账套/币种/原币前端/原币总账/原币差异/本币差异
右侧面板: Z27应付稽核Tab，含AI根因分析
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> rn: Z26完成
    rn --> dn: 前后端差异=0
    rn --> err: 前后端有差异
    err --> skip: [强制跳过]
    err --> rn: [修复后重试]
    dn --> [*]
    skip --> [*]
    
    note right of err
      AI根因分析：
      关联Z18未过账数据
      识别跨期发票
      计算差异来源
    end note
```

#### Z28 · 应收前后端稽核
```
类型: LG自动
状态机: 同Z27
```

#### Z29 · GL异常检查 / Z30 · 毛利率检查
```
类型: LG自动
状态机: wt → rn → dn / err
```

---

### 2.4 阶段④ INTER导入

#### Z31 · ERP内部交易导入
```
类型: RPA
状态机: wt → rn(triggering→running→polling) → dn / err
机器人: ERP_InterTrade_Import
RPA步骤: 打开平台 → 输入年度/期间/销售方 → 导入 → 确认配件销售
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> triggering: Z30完成
    triggering --> running: RPA启动成功
    triggering --> err: RPA启动失败
    running --> polling: 轮询状态
    polling --> running: 仍在执行
    polling --> dn: 执行成功
    polling --> err: 执行失败
    err --> skip: [强制跳过]
    err --> triggering: [修复后重试]
    dn --> [*]
    skip --> [*]
```

#### Z32 · INTER检查
```
类型: LG自动
状态机: wt → rn → dn / err
```

#### Z33 · HFM INTER导入
```
类型: RPA
状态机: 同Z31
机器人: HFM_INTER_Import
```

---

### 2.5 阶段⑤ 报表出具（Z34-Z53）

#### Z34 · 合同资产导入
```
类型: 手工 | 状态机: wt → rn → dn / skip
```

#### Z35 · 坏账计提导入
```
类型: RPA（多步骤）
状态机: wt → rn(导入CNY) → checking_diff → dn(差异=0) / err(差异≠0)
```

#### Z36 · 应收重分类
```
类型: RPA（7步）
状态机:
  wt → rn_step1(导入CNY) → checking_diff
    → 差异≠0 → err → skip/retry
    → 差异=0 → rn_step2(创建凭证) → rn_step3(创建递延)
    → rn_step4(查询上期) → awaiting_reversal(确认冲销)
      → confirm → rn_step5(执行冲销) → dn
      → skip_reversal → dn
右侧面板: Z36重分类Tab，展示凭证预览
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> step1: Z35完成
    step1 --> diff_check: 导入CNY完成
    diff_check --> step2: 差异=0
    diff_check --> err: 差异≠0
    step2 --> step3: 创建凭证
    step3 --> step4: 创建递延凭证
    step4 --> awaiting_reversal: 查询到上期凭证
    awaiting_reversal --> step5: [确认冲销]
    awaiting_reversal --> dn: [跳过冲销]
    step5 --> dn: 冲销完成
    err --> skip: [强制跳过]
    err --> step1: [修复后重试]
    dn --> [*]
    skip --> [*]
```

#### Z37-Z39 · 其他应收坏账/应付账龄/票据调整
```
类型: RPA | 状态机: wt → rn → dn / err
```

#### Z40 · 关联现金流 / Z42-Z44 · 汇兑损益
```
类型: RPA | 状态机: wt → rn(提交并发请求) → dn
```

#### Z41 · 所得税
```
类型: 手工 | 状态机: wt → rn → dn / skip
```

#### Z45 · EBS GL请求 / Z47 · EBS Cash请求
```
类型: LG自动
状态机: wt → rn(提交并发请求) → dn(正常) / err(有警告)
```

#### Z46 · HFM GL导入
```
类型: RPA
状态机:
  wt → rn(检查后台表)
    → 无数据 → dn(跳过)
    → 有数据 → triggering(RPA) → running → polling → dn / err
机器人: HFM_GL_Import
右侧面板: Z46 RPA Tab，展示步骤进度+行数统计
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> checking_data: Z45完成
    checking_data --> dn: 后台表无数据
    checking_data --> triggering: 后台表有数据
    triggering --> running: RPA启动
    running --> dn: 导入成功（展示行数）
    running --> err: 导入失败
    err --> skip: [强制跳过]
    err --> triggering: [修复后重试]
    dn --> [*]
    skip --> [*]
```

#### Z48 · HFM Cash导入
```
类型: RPA | 状态机: 同Z46
```

#### Z49 · HFM计算
```
类型: RPA | 状态机: wt → triggering → running → dn
```

#### Z50 · 现金流附表
```
类型: 手工 | 状态机: wt → rn → dn / skip
```

#### Z51 · SmartView三表
```
类型: RPA
状态机: wt → triggering → running → checking_result
  → 差异=0 → dn(展示"三表稽核通过")
  → 差异≠0 → err(展示差异)
右侧面板: Z51稽核Tab，展示资产负债表/利润表差异
```

```mermaid
stateDiagram-v2
    [*] --> wt
    wt --> triggering: Z50完成
    triggering --> running: SmartView刷新中
    running --> checking: 刷新完成
    checking --> dn: 三表差异=0
    checking --> err: 三表有差异
    err --> skip: [强制跳过]
    err --> triggering: [修复后重试]
    dn --> [*]
    skip --> [*]
```

#### Z52 · HP考核 / Z53 · 余额表检查
```
类型: LG自动 | 状态机: wt → rn → dn
```

---

## 三、状态持久化

### 3.1 存储Key

```
localStorage key: 'glme_v4_state'
```

### 3.2 存储结构

```json
{
  "ts": {"Z10":"dn","Z11":"dn","Z12":"dn",...,"Z17":"skip",...},
  "curUser": "于军华",
  "curCo": {"code":"146","name":"杰瑞绿洲（新疆）环保科技有限公司","user":"于军华"},
  "startTime": 1745856000000,
  "vouchers": [{"id":"GL-146-04-VAT-001","desc":"增值税结转","amt":"¥730,000"}],
  "skipped": ["Z17 货币资金余额<0","Z18 应付未过账2笔"],
  "taskLog": [{"id":"Z10","nm":"记账类业务","status":"完成","detail":"...","time":"14:30:05"}],
  "savedAt": 1745856300000
}
```

### 3.3 生命周期

```
创建: 首次 setS() 调用
更新: 每次 setS() / saveState()
恢复: 页面加载时检测 → 用户确认 → loadState()
清除: 月结完成 / 用户重置 / 24小时过期
```

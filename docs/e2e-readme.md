# 端到端测试文档

## 概览

项目共 **5 个测试文件**，**20 个用例**，使用 Playwright 通过 CDP 连接已运行的 Chrome 浏览器执行。

| 文件 | 用例数 | 测试页面 |
|------|--------|----------|
| `e2e/page.spec.ts` | 1 | `/widget-demo` |
| `e2e/widget.spec.ts` | 2 | `/widget-demo` |
| `e2e/monthly-close.spec.ts` | 4 | `/monthly-close` |
| `e2e/sse-test.spec.ts` | 6 | `/sse-test` |
| `e2e/incomplete-widget.spec.ts` | 7 | `/sse-incomplete` |

## 环境配置

### 前置条件

- Chrome 浏览器以 CDP 调试模式启动（端口由 `.env` 配置）
- 前端 dev server 运行中（默认 `localhost:5173`）
- 后端 server 运行中（默认 `localhost:3001`）

### `.env` 配置

```bash
E2E_CDP_PORT=9223          # Chrome CDP 调试端口
E2E_CDP_HOST=localhost     # Chrome CDP 地址
E2E_APP_HOST=localhost     # 前端应用地址
E2E_APP_PORT=5173          # 前端应用端口
E2E_API_HOST=localhost     # 后端 API 地址
E2E_API_PORT=3001          # 后端 API 端口
```

参考 `.env.example`，所有变量均有默认值，`.env` 已加入 `.gitignore`。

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
# 列出所有测试文件对应的运行命令
npm run test:e2e:list

# 运行全部测试
npm run test:e2e

# 运行单个文件
npm run test:e2e:file -- e2e/page.spec.ts
npm run test:e2e:file -- e2e/widget.spec.ts
npm run test:e2e:file -- e2e/monthly-close.spec.ts
npm run test:e2e:file -- e2e/sse-test.spec.ts
npm run test:e2e:file -- e2e/incomplete-widget.spec.ts
```

## 测试文件说明

### `page.spec.ts` — Widget Demo 页面基础功能（1 用例）

| 用例 | 验证内容 |
|------|---------|
| 应该正确加载页面并显示所有元素 | 页面标题、侧边栏、主内容区、空状态、4 种 Widget 按钮、系统说明 |

### `widget.spec.ts` — Widget 生成功能（2 用例）

| 用例 | 验证内容 |
|------|---------|
| 应该能
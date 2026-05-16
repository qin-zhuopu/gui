/**
 * Playwright Global Setup
 *
 * 在所有测试运行前检查必需服务的端口可用性。
 * 并行 TCP 连接三个端口，5 秒超时，任一不可用则报错退出。
 */

import { createConnection } from 'net'
import { config } from 'dotenv'

config() // 加载 .env

const CDP_HOST = process.env.E2E_CDP_HOST || 'localhost'
const CDP_PORT = Number(process.env.E2E_CDP_PORT || '9222')
const APP_HOST = process.env.E2E_APP_HOST || 'localhost'
const APP_PORT = Number(process.env.E2E_APP_PORT || '5173')
const API_HOST = process.env.E2E_API_HOST || 'localhost'
const API_PORT = Number(process.env.E2E_API_PORT || '3001')

const TIMEOUT = 5000

function checkPort(host: string, port: number, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port, timeout: TIMEOUT })

    socket.on('connect', () => {
      socket.destroy()
      resolve()
    })

    socket.on('timeout', () => {
      socket.destroy()
      reject(new Error(`${label} (${host}:${port}) 连接超时（${TIMEOUT}ms）`))
    })

    socket.on('error', (err: NodeJS.ErrnoException) => {
      socket.destroy()
      reject(new Error(`${label} (${host}:${port}) 不可用：${err.code || err.message}`))
    })
  })
}

async function globalSetup() {
  const checks = [
    checkPort(CDP_HOST, CDP_PORT, 'Chrome CDP'),
    checkPort(APP_HOST, APP_PORT, '前端 Dev Server'),
    checkPort(API_HOST, API_PORT, '后端 API Server'),
  ]

  const results = await Promise.allSettled(checks)
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')

  if (failures.length > 0) {
    const msgs = failures.map(f => `  ✗ ${f.reason.message}`).join('\n')
    console.error('')
    console.error('═'.repeat(60))
    console.error(' E2E 测试无法启动 — 以下服务不可用：')
    console.error('═'.repeat(60))
    console.error(msgs)
    console.error('─'.repeat(60))
    console.error(' 请确认以下服务已启动：')
    console.error(`   1. Chrome: --remote-debugging-port=${CDP_PORT}`)
    console.error(`   2. 前端:   cd gui && npm run dev (port ${APP_PORT})`)
    console.error(`   3. 后端:   cd gui/server && npm run dev (port ${API_PORT})`)
    console.error('═'.repeat(60))
    console.error('')
    process.exit(1)
  }

  console.log(`✓ 端口检查通过: CDP:${CDP_PORT} APP:${APP_PORT} API:${API_PORT}`)
}

export default globalSetup

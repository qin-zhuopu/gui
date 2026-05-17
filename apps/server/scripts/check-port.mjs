#!/usr/bin/env node
/**
 * 启动前端口检测脚本
 * 1. 从 ../.env 读取 VITE_DEV_SERVER_PORT
 * 2. 分别对 IPv4 (127.0.0.1) 和 IPv6 (::1) 尝试 TCP 连接
 * 3. 如果任一地址端口被占用，报错并给出解决方案
 */
import { createConnection } from 'node:net'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ENV_PATH = resolve(__dirname, '../../.env')

// ─── 读取 .env ───────────────────────────────────────────────
let envContent
try {
  envContent = readFileSync(ENV_PATH, 'utf-8')
} catch {
  console.error(`\x1b[31m✗ ERROR: 找不到 .env 文件: ${ENV_PATH}\x1b[0m`)
  process.exit(1)
}

const match = envContent.match(/^VITE_DEV_SERVER_PORT=(\d+)/m)
if (!match) {
  console.error('\x1b[31m✗ ERROR: .env 中未定义 VITE_DEV_SERVER_PORT\x1b[0m')
  process.exit(1)
}

const PORT = Number(match[1])
console.log(`\x1b[36mℹ 检测端口 ${PORT} 是否可用...\x1b[0m`)

// ─── TCP 探测函数 ─────────────────────────────────────────────
const TIMEOUT_MS = 2000

/**
 * 尝试 TCP 连接指定 host:port
 * @returns {Promise<boolean>} true = 端口被占用, false = 端口空闲
 */
function probePort(host, port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port, timeout: TIMEOUT_MS })

    socket.on('connect', () => {
      // 连接成功 → 端口被占用
      socket.destroy()
      resolve(true)
    })

    socket.on('timeout', () => {
      socket.destroy()
      resolve(false)
    })

    socket.on('error', () => {
      // ECONNREFUSED / EADDRNOTAVAIL 等 → 端口空闲
      socket.destroy()
      resolve(false)
    })
  })
}

// ─── 并行检测 IPv4 和 IPv6 ────────────────────────────────────
const [ipv4Busy, ipv6Busy] = await Promise.all([
  probePort('127.0.0.1', PORT),
  probePort('::1', PORT),
])

if (ipv4Busy || ipv6Busy) {
  const busyOn = [
    ipv4Busy && 'IPv4 (127.0.0.1)',
    ipv6Busy && 'IPv6 (::1)',
  ].filter(Boolean).join(' 和 ')

  console.error('')
  console.error(`\x1b[31m✗ ERROR: 端口 ${PORT} 已被占用 (${busyOn})\x1b[0m`)
  console.error('')
  console.error('\x1b[33m解决方案:\x1b[0m')
  console.error('')
  console.error(`  1. 查找占用进程并终止:`)
  console.error(`     \x1b[36m(Windows)\x1b[0m  netstat -ano | findstr :${PORT}`)
  console.error(`               taskkill /PID <PID> /F`)
  console.error(`     \x1b[36m(Linux/Mac)\x1b[0m lsof -i :${PORT}`)
  console.error(`               kill -9 <PID>`)
  console.error('')
  console.error(`  2. 修改 .env 中的 VITE_DEV_SERVER_PORT 为其他端口`)
  console.error('')
  process.exit(1)
}

console.log(`\x1b[32m✓ 端口 ${PORT} 可用 (IPv4 + IPv6 均空闲)\x1b[0m`)

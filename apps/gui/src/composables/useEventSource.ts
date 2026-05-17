/**
 * SSE 长连接 composable（带自动重连）
 *
 * 功能：
 * - 连接到后端 SSE 端点
 * - 断线自动重连（指数退避，最大 30s）
 * - 通过 Last-Event-ID 断线续传
 * - 心跳超时检测
 */

import { ref, onMounted, onUnmounted } from 'vue'

const API_PORT = import.meta.env.VITE_DEV_SERVER_PORT || 3001
const SSE_URL = `http://localhost:${API_PORT}/api/mc/events`

/** 重连配置 */
const RECONNECT_BASE_DELAY = 1000   // 初始重连延迟 1s
const RECONNECT_MAX_DELAY = 30000   // 最大重连延迟 30s
const HEARTBEAT_TIMEOUT = 45000     // 心跳超时 45s（服务端 30s 发一次）

export type SSEEventHandler = (type: string, data: unknown) => void

export function useEventSource(onEvent: SSEEventHandler) {
  const connected = ref(false)
  const reconnectCount = ref(0)

  let eventSource: EventSource | null = null
  let lastEventId = ''
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let heartbeatTimer: ReturnType<typeof setTimeout> | null = null
  let destroyed = false

  /** 建立连接 */
  function connect() {
    if (destroyed) return

    const url = lastEventId ? `${SSE_URL}?lastEventId=${lastEventId}` : SSE_URL
    eventSource = new EventSource(url)

    eventSource.onopen = () => {
      connected.value = true
      reconnectCount.value = 0
      resetHeartbeatTimer()
    }

    eventSource.onerror = () => {
      connected.value = false
      cleanup()
      scheduleReconnect()
    }

    // 监听所有事件类型
    const eventTypes = ['connected', 'notify', 'node_done', 'task_complete', 'task_started', 'task_reset', 'heartbeat']
    for (const type of eventTypes) {
      eventSource.addEventListener(type, (e: MessageEvent) => {
        // 更新 lastEventId（用于断线续传）
        if ((e as any).lastEventId) {
          lastEventId = (e as any).lastEventId
        }

        resetHeartbeatTimer()

        if (type === 'heartbeat') return // 心跳不传递给业务层

        try {
          const data = JSON.parse(e.data)
          onEvent(type, data)
        } catch {
          onEvent(type, e.data)
        }
      })
    }
  }

  /** 计划重连（指数退避） */
  function scheduleReconnect() {
    if (destroyed) return

    const delay = Math.min(
      RECONNECT_BASE_DELAY * Math.pow(2, reconnectCount.value),
      RECONNECT_MAX_DELAY,
    )
    reconnectCount.value++

    reconnectTimer = setTimeout(() => {
      connect()
    }, delay)
  }

  /** 重置心跳计时器 */
  function resetHeartbeatTimer() {
    if (heartbeatTimer) clearTimeout(heartbeatTimer)
    heartbeatTimer = setTimeout(() => {
      // 心跳超时，主动断开重连
      cleanup()
      scheduleReconnect()
    }, HEARTBEAT_TIMEOUT)
  }

  /** 清理连接 */
  function cleanup() {
    if (eventSource) {
      eventSource.close()
      eventSource = null
    }
    if (heartbeatTimer) {
      clearTimeout(heartbeatTimer)
      heartbeatTimer = null
    }
    connected.value = false
  }

  /** 手动断开 */
  function disconnect() {
    destroyed = true
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    cleanup()
  }

  /** 手动重连 */
  function reconnect() {
    destroyed = false
    cleanup()
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    reconnectCount.value = 0
    connect()
  }

  onMounted(() => {
    connect()
  })

  onUnmounted(() => {
    disconnect()
  })

  return {
    connected,
    reconnectCount,
    disconnect,
    reconnect,
  }
}

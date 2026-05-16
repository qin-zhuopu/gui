/**
 * SSE 事件总线
 *
 * 管理所有 SSE 长连接客户端，支持：
 * - 客户端注册/注销
 * - 广播事件到所有客户端
 * - 心跳保活
 * - 事件历史（支持断线重连后补发）
 */

import type { Response } from 'express'
import type { NodeNotify, MainTask, NodeState } from '../../workflow/types'

/** SSE 事件类型 */
export type SSEEventType =
  | 'notify'          // 节点需要人工决策
  | 'node_done'       // 节点自动完成
  | 'task_complete'   // 整个流程完成
  | 'task_started'    // 流程启动
  | 'task_reset'      // 任务重置
  | 'heartbeat'       // 心跳

export interface SSEEvent {
  id: string
  type: SSEEventType
  data: unknown
  timestamp: number
}

interface SSEClient {
  id: string
  res: Response
  lastEventId: string
}

class EventBus {
  private clients: Map<string, SSEClient> = new Map()
  private eventHistory: SSEEvent[] = []
  private maxHistory = 100
  private eventCounter = 0
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null

  constructor() {
    this.startHeartbeat()
  }

  /** 注册 SSE 客户端 */
  addClient(clientId: string, res: Response, lastEventId?: string): void {
    // 设置 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders()

    this.clients.set(clientId, { id: clientId, res, lastEventId: lastEventId || '0' })

    // 断线重连：补发错过的事件
    if (lastEventId) {
      this.replayEvents(clientId, lastEventId)
    }

    // 客户端断开时清理
    res.on('close', () => {
      this.clients.delete(clientId)
    })
  }

  /** 移除客户端 */
  removeClient(clientId: string): void {
    this.clients.delete(clientId)
  }

  /** 广播事件到所有客户端 */
  broadcast(type: SSEEventType, data: unknown): void {
    const event: SSEEvent = {
      id: String(++this.eventCounter),
      type,
      data,
      timestamp: Date.now(),
    }

    // 存入历史
    this.eventHistory.push(event)
    if (this.eventHistory.length > this.maxHistory) {
      this.eventHistory.shift()
    }

    // 发送给所有客户端
    for (const client of this.clients.values()) {
      this.sendEvent(client.res, event)
    }
  }

  /** 获取当前连接数 */
  getClientCount(): number {
    return this.clients.size
  }

  /** 停止心跳（用于测试清理） */
  stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
  }

  /** 重置（用于测试） */
  reset(): void {
    this.eventHistory = []
    this.eventCounter = 0
  }

  private sendEvent(res: Response, event: SSEEvent): void {
    try {
      res.write(`id: ${event.id}\n`)
      res.write(`event: ${event.type}\n`)
      res.write(`data: ${JSON.stringify(event.data)}\n\n`)
    } catch {
      // 客户端已断开，忽略
    }
  }

  private replayEvents(clientId: string, lastEventId: string): void {
    const client = this.clients.get(clientId)
    if (!client) return

    const lastId = parseInt(lastEventId, 10)
    const missed = this.eventHistory.filter(e => parseInt(e.id, 10) > lastId)

    for (const event of missed) {
      this.sendEvent(client.res, event)
    }
  }

  private startHeartbeat(): void {
    // 每 30 秒发送心跳
    this.heartbeatInterval = setInterval(() => {
      const event: SSEEvent = {
        id: String(++this.eventCounter),
        type: 'heartbeat',
        data: { time: Date.now() },
        timestamp: Date.now(),
      }
      for (const client of this.clients.values()) {
        this.sendEvent(client.res, event)
      }
    }, 30_000)
  }
}

/** 全局单例 */
export const eventBus = new EventBus()

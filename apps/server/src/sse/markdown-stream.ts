/**
 * Markdown → SSE Token 流
 *
 * 统一的可复用模块：接收完整 Markdown 字符串，按 token 颗粒度切分后通过 SSE 逐个输出。
 *
 * 使用方式：
 *   业务方法只需返回纯 Markdown 字符串，本模块负责：
 *   1. 设置 SSE 响应头
 *   2. 按 token 切分（普通文本按词/字，show-widget 按块）
 *   3. 模拟打字机延迟
 *   4. 发送 [DONE] 结束信号
 *
 * 协议：
 *   data: "token内容"    ← JSON 编码的 token 片段，前端 JSON.parse 后拼接
 *   data: [DONE]         ← 流结束信号
 */

import type { Response } from 'express'
import { getChatConfig, type ChatConfig } from '../monthly-close/config'

export interface StreamOptions {
  /** 覆盖默认配置 */
  config?: Partial<ChatConfig>
}

/**
 * 将完整 Markdown 字符串以 SSE token 流的形式输出到 Response
 *
 * @param res Express Response 对象
 * @param markdown 完整的 Markdown 字符串（业务层生成）
 * @param options 可选配置
 */
export async function streamMarkdown(res: Response, markdown: string, options?: StreamOptions): Promise<void> {
  setupSSE(res)

  const cfg = { ...getChatConfig(), ...options?.config }

  try {
    await tokenize(res, markdown, cfg)
  } catch (e) {
    // 客户端断开等异常，静默处理
  }

  finish(res)
}

/**
 * 将多段 Markdown 依次以 SSE token 流输出（适用于多轮对话场景）
 *
 * @param res Express Response 对象
 * @param chunks Markdown 字符串数组，按顺序输出
 * @param options 可选配置
 */
export async function streamMarkdownChunks(res: Response, chunks: string[], options?: StreamOptions): Promise<void> {
  setupSSE(res)

  const cfg = { ...getChatConfig(), ...options?.config }

  try {
    for (const chunk of chunks) {
      await tokenize(res, chunk, cfg)
    }
  } catch (e) {
    // 客户端断开
  }

  finish(res)
}

/**
 * 创建一个流式写入器（适用于需要分步生成 Markdown 的场景）
 *
 * @param res Express Response 对象
 * @param options 可选配置
 * @returns { write, done } — write 接收 Markdown 片段，done 结束流
 */
export function createMarkdownWriter(res: Response, options?: StreamOptions) {
  setupSSE(res)

  const cfg = { ...getChatConfig(), ...options?.config }

  return {
    /** 将一段 Markdown 以 token 流输出 */
    async write(markdown: string): Promise<void> {
      await tokenize(res, markdown, cfg)
    },
    /** 结束 SSE 流 */
    done(): void {
      finish(res)
    },
  }
}

// ─── 内部实现 ───

/** 设置 SSE 响应头 */
function setupSSE(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()
}

/** 发送结束信号 */
function finish(res: Response): void {
  try {
    res.write('data: [DONE]\n\n')
    res.end()
  } catch {
    // 已断开
  }
}

/** 发送单个 token */
function sendToken(res: Response, token: string): void {
  res.write(`data: ${JSON.stringify(token)}\n\n`)
}

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

/**
 * 核心切分逻辑：将 Markdown 按 token 颗粒度切分并逐个输出
 *
 * 切分规则：
 * - 普通文本：按词/字切分（中文单字、英文单词、标点、空白、换行各为一个 token）
 * - show-widget 围栏：围栏标记单独输出，JSON 内容按 ~100 字符块输出
 */
async function tokenize(res: Response, markdown: string, cfg: ChatConfig): Promise<void> {
  // 按 show-widget 围栏拆分为段落
  const parts = markdown.split(/(```show-widget\n[\s\S]*?\n```)/)

  for (const part of parts) {
    if (!part) continue

    if (part.startsWith('```show-widget')) {
      // ─── Widget 块 ───
      await tokenizeWidget(res, part, cfg)
    } else {
      // ─── 普通文本 ───
      await tokenizeText(res, part, cfg)
    }
  }
}

/** 切分普通文本为 token */
async function tokenizeText(res: Response, text: string, cfg: ChatConfig): Promise<void> {
  // 正则：中文单字 | 英文单词/数字 | markdown 标记(**、#等) | 空白 | 换行 | 其他单字符
  const tokens = text.match(/[\u4e00-\u9fff]|[a-zA-Z0-9_]+|\*{1,3}|#{1,6}\s|[^\S\n]+|\n|./g) || []

  for (const token of tokens) {
    sendToken(res, token)
    await delay(cfg.charDelay)
  }
}

/** 切分 show-widget 围栏块 */
async function tokenizeWidget(res: Response, widget: string, cfg: ChatConfig): Promise<void> {
  const lines = widget.split('\n')

  // 第一行: ```show-widget
  sendToken(res, lines[0] + '\n')
  await delay(cfg.widgetDelay)

  // 中间: JSON 内容，按 ~100 字符块输出
  const jsonContent = lines.slice(1, -1).join('\n')
  const chunkSize = 100
  for (let i = 0; i < jsonContent.length; i += chunkSize) {
    sendToken(res, jsonContent.slice(i, i + chunkSize))
    await delay(cfg.widgetDelay)
  }

  // 最后一行: \n```（不带尾部多余换行）
  sendToken(res, '\n' + lines[lines.length - 1])
  await delay(cfg.widgetDelay)
}

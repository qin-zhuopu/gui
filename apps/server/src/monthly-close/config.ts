/**
 * 月结聊天运行时配置
 *
 * 优先级：环境变量 > 配置文件 > 代码默认值
 * - 环境变量：改了需重启
 * - 配置文件：改了立即生效（每次请求读取）
 * - 代码默认值：兜底
 */

import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

export interface ChatConfig {
  /** 文本打字机效果，每段（4字符）的间隔（ms） */
  charDelay: number
  /** show-widget 围栏输出前后的停顿（ms） */
  widgetDelay: number
  /** 步骤间延迟的基础倍数 */
  stepMultiplier: number
}

/** 代码默认值 */
const DEFAULTS: ChatConfig = {
  charDelay: 30,
  widgetDelay: 60,
  stepMultiplier: 5,
}

const CONFIG_PATH = resolve(__dirname, '../../chat-config.json')

/** 从配置文件读取（可能不存在） */
function readConfigFile(): Partial<ChatConfig> {
  if (!existsSync(CONFIG_PATH)) return {}
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'))
  } catch {
    return {}
  }
}

/** 从环境变量读取（可能未设置） */
function readEnv(): Partial<ChatConfig> {
  const result: Partial<ChatConfig> = {}
  if (process.env.SSE_CHAR_DELAY) result.charDelay = parseInt(process.env.SSE_CHAR_DELAY, 10)
  if (process.env.SSE_WIDGET_DELAY) result.widgetDelay = parseInt(process.env.SSE_WIDGET_DELAY, 10)
  if (process.env.SSE_STEP_MULTIPLIER) result.stepMultiplier = parseInt(process.env.SSE_STEP_MULTIPLIER, 10)
  return result
}

/**
 * 获取配置（每次请求调用）
 *
 * 合并顺序：代码默认值 ← 配置文件 ← 环境变量
 */
export function getChatConfig(): ChatConfig {
  const file = readConfigFile()
  const env = readEnv()
  return {
    charDelay: env.charDelay ?? file.charDelay ?? DEFAULTS.charDelay,
    widgetDelay: env.widgetDelay ?? file.widgetDelay ?? DEFAULTS.widgetDelay,
    stepMultiplier: env.stepMultiplier ?? file.stepMultiplier ?? DEFAULTS.stepMultiplier,
  }
}

// Widget 解析相关类型定义
export interface WidgetData {
  title: string
  widget_code: string
}

export interface WidgetSegment {
  type: 'text' | 'widget'
  content?: string
  data?: WidgetData
  isPartial?: boolean
  key?: string
}

/**
 * 解析所有 show-widget 代码块
 * 支持多种 fence 格式变体
 */
export function parseAllShowWidgets(text: string): WidgetSegment[] {
  const segments: WidgetSegment[] = []
  let lastIndex = 0

  // 匹配 show-widget 标记的正则（支持 1-3 个反引号）
  const markerRegex = /`{1,3}show-widget\s*/g
  let match: RegExpExecArray | null

  while ((match = markerRegex.exec(text)) !== null) {
    // 添加前面的文本段
    if (match.index > lastIndex) {
      const textContent = text.slice(lastIndex, match.index)
      if (textContent.trim()) {
        segments.push({ type: 'text', content: textContent })
      }
    }

    // 从标记后查找 JSON 开始
    const afterMarker = text.slice(match.index + match[0].length)
    const jsonStart = afterMarker.indexOf('{')

    if (jsonStart === -1) {
      // 没找到 JSON，把剩余部分当文本
      lastIndex = match.index
      break
    }

    // 使用括号匹配找到 JSON 结束位置
    const jsonEnd = findJsonEnd(afterMarker, jsonStart)

    if (jsonEnd === -1) {
      // JSON 未闭合，把剩余部分当文本
      lastIndex = match.index
      break
    }

    try {
      const jsonStr = afterMarker.slice(jsonStart, jsonEnd + 1)
      const widgetData: WidgetData = JSON.parse(jsonStr)

      segments.push({
        type: 'widget',
        data: widgetData
      })

      // 跳过 JSON 和闭合的 ``` 标记
      const afterJson = afterMarker.slice(jsonEnd + 1)
      const closingFenceMatch = afterJson.match(/^\s*`{1,3}/)
      if (closingFenceMatch) {
        lastIndex = match.index + match[0].length + jsonEnd + 1 + closingFenceMatch[0].length
      } else {
        lastIndex = match.index + match[0].length + jsonEnd + 1
      }
    } catch (e) {
      // JSON 解析失败，把这部分当文本
      lastIndex = match.index
    }

    // 更新正则的 lastIndex 以继续搜索
    markerRegex.lastIndex = lastIndex
  }

  // 添加剩余的文本
  if (lastIndex < text.length) {
    const remaining = text.slice(lastIndex)
    if (remaining.trim()) {
      segments.push({ type: 'text', content: remaining })
    }
  }

  return segments
}

/**
 * 查找 JSON 对象的结束位置（处理嵌套括号）
 */
export function findJsonEnd(text: string, startIndex: number): number {
  let depth = 0
  let inString = false
  let escapeNext = false

  for (let i = startIndex; i < text.length; i++) {
    const char = text[i]

    if (escapeNext) {
      escapeNext = false
      continue
    }

    if (char === '\\') {
      escapeNext = true
      continue
    }

    if (char === '"') {
      inString = !inString
      continue
    }

    if (!inString) {
      if (char === '{') {
        depth++
      } else if (char === '}') {
        depth--
        if (depth === 0) {
          return i
        }
      }
    }
  }

  return -1 // 未找到闭合括号
}

/**
 * 检查最后一个 fence 是否闭合
 */
export function checkBraceClosure(content: string): boolean {
  const markerRegex = /`{1,3}show-widget\s*/g
  const matches = [...content.matchAll(markerRegex)]

  if (matches.length === 0) {
    return true
  }

  const lastMatch = matches[matches.length - 1]
  const afterLastMarker = content.slice(lastMatch.index + lastMatch[0].length)
  const jsonStart = afterLastMarker.indexOf('{')

  if (jsonStart === -1) {
    return false
  }

  const jsonEnd = findJsonEnd(afterLastMarker, jsonStart)
  return jsonEnd !== -1
}

/**
 * 检查是否有 show-widget 标记
 */
export function hasShowWidgetMarker(content: string): boolean {
  return /`{1,3}show-widget/.test(content)
}

/**
 * 提取部分 widget 代码（用于流式预览）
 */
export function extractPartialWidget(fenceBody: string): string {
  const jsonStart = fenceBody.indexOf('{')
  if (jsonStart === -1) {
    return fenceBody
  }

  let partialJson = fenceBody.slice(jsonStart)

  // 尝试解析完整的 JSON
  try {
    const data = JSON.parse(partialJson)
    return data.widget_code || ''
  } catch {
    // JSON 未完成，提取尽可能多的内容
    const depth = countBraceDepth(partialJson)
    if (depth > 0) {
      // 尝试补全括号后解析
      const completed = partialJson + '}'.repeat(depth)
      try {
        const data = JSON.parse(completed)
        return data.widget_code || ''
      } catch {
        return ''
      }
    }
    return ''
  }
}

/**
 * 计算括号深度
 */
function countBraceDepth(str: string): number {
  let depth = 0
  let inString = false
  let escapeNext = false

  for (const char of str) {
    if (escapeNext) {
      escapeNext = false
      continue
    }

    if (char === '\\') {
      escapeNext = true
      continue
    }

    if (char === '"') {
      inString = !inString
      continue
    }

    if (!inString) {
      if (char === '{') depth++
      else if (char === '}') depth--
    }
  }

  return Math.max(0, depth)
}

/**
 * 计算部分 widget 的 key（与完成后的 key 保持一致）
 */
export function computePartialWidgetKey(content: string): string {
  const markers = [...content.matchAll(/`{1,3}show-widget/g)]
  if (markers.length === 0) {
    return 'partial-0'
  }

  const lastMarker = markers[markers.length - 1]
  const beforePart = content.slice(0, lastMarker.index)
  const completedSegments = parseAllShowWidgets(beforePart)

  return `w-${completedSegments.length}`
}

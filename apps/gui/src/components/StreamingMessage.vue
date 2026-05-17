<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { parseAllShowWidgets, checkBraceClosure, computePartialWidgetKey } from '../utils/widget-parser'
import { truncateUnclosedScript } from '../utils/widget-sanitizer'
import WidgetRenderer from './WidgetRenderer.vue'

interface Props {
  content: string
  isStreaming?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isStreaming: false
})

// 检查是否有 widget 标记
const hasWidgetFence = computed(() => /`{1,3}show-widget/.test(props.content))

// 解析后的片段
const segments = computed(() => {
  if (!hasWidgetFence.value) {
    // 纯文本内容 - 立即显示（渐进式）
    return [{ type: 'text', content: props.content }]
  }

  if (props.isStreaming) {
    // 流式状态：检查最后一个 fence 是否闭合
    const lastFenceClosed = checkBraceClosure(props.content)

    if (lastFenceClosed) {
      // 已闭合：按完成态渲染
      return parseAllShowWidgets(props.content)
    }

    // 未闭合：分离完成部分 + 部分 widget
    const lastFenceMatch = [...props.content.matchAll(/`{1,3}show-widget/g)].pop()
    if (!lastFenceMatch) {
      return parseAllShowWidgets(props.content)
    }

    const beforePart = props.content.slice(0, lastFenceMatch.index)
    const completedSegments = parseAllShowWidgets(beforePart)

    // 提取部分 widget 代码 - 改进的提取逻辑
    const fenceBody = props.content.slice(lastFenceMatch.index + lastFenceMatch[0].length)
    let partialCode: string | null = null
    let partialTitle: string | undefined

    // 移除 show-widget 标记
    const markerPattern = /^`{1,3}show-widget{0,3}(?:\n\s*`{3}(?:json)?\s*)?\n?/
    const cleanedBody = fenceBody.replace(markerPattern, '').trim()

    if (cleanedBody) {
      // 提取 widget_code - 改进：即使未闭合也提取
      const widgetCodeIndex = cleanedBody.indexOf('"widget_code"')
      if (widgetCodeIndex !== -1) {
        // 找到 "widget_code":" 的开始位置
        const valueStart = cleanedBody.indexOf('"', widgetCodeIndex + 14)
        if (valueStart !== -1) {
          // 从引号后开始提取所有内容（未闭合也可以）
          let rawCode = cleanedBody.slice(valueStart + 1)

          // 处理转义字符，直到遇到未转义的引号或字符串结束
          let decoded = ''
          let i = 0
          while (i < rawCode.length) {
            const char = rawCode[i]
            if (char === '\\' && i + 1 < rawCode.length) {
              const next = rawCode[i + 1]
              switch (next) {
                case 'n': decoded += '\n'; break
                case 't': decoded += '\t'; break
                case 'r': decoded += '\r'; break
                case '"': decoded += '"'; break
                case '\\': decoded += '\\'; break
                default: decoded += next
              }
              i += 2
            } else if (char === '"') {
              // 遇到未转义的引号，可能是 JSON 结束
              // 检查后面是否有合法的 JSON 结束
              const afterQuote = rawCode.slice(i + 1).trim()
              if (afterQuote.startsWith('}') || afterQuote.startsWith(',') || afterQuote === '') {
                break
              } else {
                decoded += char
                i++
              }
            } else {
              decoded += char
              i++
            }
          }

          partialCode = decoded
        }
      }

      // 提取 title
      const titleMatch = cleanedBody.match(/"title"\s*:\s*"([^"]*)"/)
      if (titleMatch) {
        partialTitle = titleMatch[1]
      }

      // 截断未闭合的 script
      if (partialCode) {
        const lastScript = partialCode.lastIndexOf('<script')
        if (lastScript !== -1) {
          const afterScript = partialCode.slice(lastScript)
          if (!/<script[\s\S]*?<\/script>/i.test(afterScript)) {
            partialCode = partialCode.slice(0, lastScript).trim()
          }
        }
      }
    }

    // 计算 key 以保持组件实例稳定
    const partialWidgetKey = computePartialWidgetKey(props.content)

    return [
      ...completedSegments,
      {
        type: 'widget',
        data: {
          title: partialTitle || '生成中...',
          widget_code: partialCode || ''
        },
        isPartial: true,
        key: partialWidgetKey
      }
    ]
  }

  // 非流式状态：直接解析
  return parseAllShowWidgets(props.content)
})

// 计算括号深度
function countBraces(str: string): number {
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
</script>

<template>
  <div class="streaming-message-container" data-testid="streaming-message-container">
    <template v-for="(seg, index) in segments" :key="seg.key || index">
      <div
        v-if="seg.type === 'text'"
        class="text-segment"
        v-html="seg.content"
        :data-testid="`text-segment-${index}`"
      ></div>
      <WidgetRenderer
        v-else
        :widget-code="seg.data.widget_code"
        :title="seg.data.title"
        :is-streaming="isStreaming && seg.isPartial"
        :data-testid="`widget-renderer-${index}`"
      />
    </template>

    <!-- 流式加载指示器 -->
    <div
      v-if="isStreaming && hasWidgetFence"
      class="streaming-indicator"
      data-testid="streaming-dots-indicator"
    >
      <span class="dot" data-testid="streaming-dot-1"></span>
      <span class="dot" data-testid="streaming-dot-2"></span>
      <span class="dot" data-testid="streaming-dot-3"></span>
    </div>
  </div>
</template>

<style scoped>
.streaming-message-container {
  line-height: 1.6;
  min-height: 50px;
}

.text-segment {
  white-space: pre-wrap;
  word-break: break-word;
  animation: fadeIn 0.2s ease-in;
}

.buffering-indicator,
.streaming-indicator {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
}

.dot {
  background-color: #409eff;
  animation: pulse 1.4s infinite;
}

.dot:nth-child(2) {
  animation-delay: 0.2s;
}

.dot:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes pulse {
  0%, 60%, 100% {
    opacity: 0.3;
    transform: scale(0.8);
  }
  30% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>

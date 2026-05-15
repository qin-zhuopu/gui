<script setup lang="ts">
import { ref, computed } from 'vue'
import StreamingMessage from '../components/StreamingMessage.vue'
import { streamingSteps, stepLabels } from '../data/sse-test-payloads'

const streamContent = ref('')
const isStreaming = ref(false)
const currentStep = ref(-1)
let typingTimer: ReturnType<typeof setTimeout> | null = null

const steps = stepLabels
const isRunning = ref(false)

// 当前步骤的描述
const currentDescription = computed(() => {
  if (currentStep.value < 0) return ''
  return steps[currentStep.value].description
})

// pretty print 原始内容：还原转义字符，格式化 JSON
const prettyContent = computed(() => {
  let raw = streamContent.value
  // 还原 JSON 字符串内的转义换行和引号
  raw = raw
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
  return raw
})

// 点击步骤 N：从 steps[0] 到 steps[N-1] 逐字符追加
const runStep = async (stepIndex: number) => {
  if (isRunning.value) return

  if (typingTimer) {
    clearTimeout(typingTimer)
    typingTimer = null
  }

  isRunning.value = true
  currentStep.value = stepIndex
  streamContent.value = ''
  isStreaming.value = true

  const chunks = streamingSteps.slice(0, stepIndex + 1)
  const fullText = chunks.join('')

  let pos = 0
  const chunkSize = 8

  const type = () => {
    if (pos >= fullText.length) {
      if (stepIndex === streamingSteps.length - 1) {
        isStreaming.value = false
      }
      isRunning.value = false
      return
    }

    const end = Math.min(pos + chunkSize, fullText.length)
    streamContent.value = fullText.slice(0, end)
    pos = end
    typingTimer = setTimeout(type, 30)
  }

  type()
}

const clearContent = () => {
  if (typingTimer) {
    clearTimeout(typingTimer)
    typingTimer = null
  }
  streamContent.value = ''
  isStreaming.value = false
  isRunning.value = false
  currentStep.value = -1
}
</script>

<template>
  <div class="sse-incomplete" data-testid="sse-incomplete-page">
    <el-container>
      <el-aside width="280px" data-testid="sidebar">
        <el-card class="scenario-list" data-testid="scenario-list-card">
          <template #header>
            <span data-testid="scenario-list-title">流式步骤演示</span>
          </template>

          <div
            v-for="(s, idx) in steps"
            :key="s.id"
            class="scenario-item"
            :data-testid="`scenario-item-${s.id}`"
          >
            <el-button
              @click="runStep(idx)"
              :loading="isRunning && currentStep === idx"
              :disabled="isRunning && currentStep !== idx"
              size="small"
              style="width: 100%; justify-content: flex-start"
              :data-testid="`run-scenario-${s.id}`"
            >
              {{ s.label }}
            </el-button>
          </div>

          <el-button
            @click="clearContent"
            :disabled="!streamContent"
            style="width: 100%; margin-top: 12px"
            data-testid="clear-content-button"
          >
            清空内容
          </el-button>
        </el-card>
      </el-aside>

      <el-main data-testid="main-content">
        <el-card class="output-area" data-testid="output-area">
          <template #header>
            <div class="header-content" data-testid="output-header">
              <span data-testid="output-title">输出结果</span>
              <el-tag v-if="isStreaming" type="warning" effect="dark" data-testid="streaming-indicator">
                流式生成中...
              </el-tag>
            </div>
          </template>

          <div v-if="!streamContent" class="empty-state" data-testid="empty-state">
            <el-empty description="点击左侧步骤按钮，观察渐进式渲染" data-testid="empty-state-element" />
          </div>

          <div v-else class="content-area" data-testid="content-area">
            <!-- 当前步骤描述 -->
            <el-alert
              v-if="currentDescription"
              :title="`当前阶段：${steps[currentStep].label}`"
              :description="currentDescription"
              type="info"
              :closable="false"
              show-icon
              style="margin-bottom: 16px"
              data-testid="step-description"
            />

            <el-collapse style="margin-bottom: 16px" data-testid="raw-content-collapse">
              <el-collapse-item title="查看原始内容" name="raw" data-testid="raw-content-item">
                <pre class="raw-content" data-testid="raw-content-text">{{ prettyContent }}</pre>
              </el-collapse-item>
            </el-collapse>

            <StreamingMessage
              :content="streamContent"
              :is-streaming="isStreaming"
              data-testid="streaming-message"
            />
          </div>
        </el-card>
      </el-main>
    </el-container>
  </div>
</template>

<style scoped>
.sse-incomplete {
  height: calc(100vh - 50px);
  background: #f5f7fa;
}
.el-aside {
  background: white;
  padding: 16px;
  overflow-y: auto;
}
.scenario-list {
  height: fit-content;
}
.scenario-item {
  padding: 6px 0;
}
.el-main {
  padding: 16px;
  overflow-y: visible;
}
.output-area {
  min-height: 500px;
}
.output-area :deep(.el-card__body) {
  overflow: visible;
}
.header-content {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
}
.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}
.content-area {
  padding: 8px 0;
}
.raw-content {
  background: #f5f7fa;
  padding: 12px;
  border-radius: 4px;
  font-size: 12px;
  overflow-x: auto;
  max-height: 300px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>

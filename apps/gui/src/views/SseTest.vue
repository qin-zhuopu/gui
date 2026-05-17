<script setup lang="ts">
import { ref } from 'vue'
import StreamingMessage from '../components/StreamingMessage.vue'
import { completeScenarios } from '../data/sse-test-payloads'

const streamContent = ref('')
const isStreaming = ref(false)

const API_URL = 'http://localhost:3001/api/test/sse'
const scenarios = completeScenarios

const sendTestPayload = async (payload: { chunks: string[]; interval: number }) => {
  streamContent.value = ''
  isStreaming.value = true

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const reader = response.body?.getReader()
    const decoder = new TextDecoder()

    if (!reader) return

    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      let boundary: number
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const eventBlock = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)

        const dataLines: string[] = []
        for (const line of eventBlock.split('\n')) {
          if (line.startsWith('data: ')) {
            dataLines.push(line.slice(6))
          }
        }
        const data = dataLines.join('\n')
        if (data === '[DONE]') {
          isStreaming.value = false
          return
        }
        if (data) {
          streamContent.value += data
        }
      }
    }
    isStreaming.value = false
  } catch (error) {
    console.error('SSE 测试失败:', error)
    isStreaming.value = false
  }
}

const clearContent = () => {
  streamContent.value = ''
  isStreaming.value = false
}
</script>

<template>
  <div class="sse-test" data-testid="sse-test-page">
    <el-container>
      <el-aside width="280px" data-testid="sidebar">
        <el-card class="scenario-list" data-testid="scenario-list-card">
          <template #header>
            <span data-testid="scenario-list-title">测试场景</span>
          </template>

          <div
            v-for="s in scenarios"
            :key="s.id"
            class="scenario-item"
            :data-testid="`scenario-item-${s.id}`"
          >
            <el-button
              @click="sendTestPayload(s.payload)"
              :loading="isStreaming"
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
              <el-tag v-if="isStreaming" type="success" effect="dark" data-testid="streaming-indicator">
                流式输出中...
              </el-tag>
            </div>
          </template>

          <div v-if="!streamContent" class="empty-state" data-testid="empty-state">
            <el-empty description="选择一个场景开始测试" data-testid="empty-state-element" />
          </div>

          <div v-else class="content-area" data-testid="content-area">
            <el-collapse v-if="streamContent.includes('show-widget')" style="margin-bottom: 16px" data-testid="raw-content-collapse">
              <el-collapse-item title="查看原始内容" name="raw" data-testid="raw-content-item">
                <pre class="raw-content" data-testid="raw-content-text">{{ streamContent }}</pre>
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
.sse-test {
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
  padding: 8px 0;
}
.el-main {
  padding: 16px;
  overflow-y: auto;
}
.output-area {
  min-height: 500px;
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
  max-height: 200px;
  overflow-y: auto;
}
</style>

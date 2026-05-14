<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import StreamingMessage from '../components/StreamingMessage.vue'

const streamContent = ref('')
const isStreaming = ref(false)

// 获取月结待办
const fetchMonthlyCloseTodos = async () => {
  streamContent.value = ''
  isStreaming.value = true

  try {
    const response = await fetch('http://localhost:3001/api/monthly-close/todos')
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()

    if (!reader) {
      throw new Error('无法获取响应流')
    }

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') {
            isStreaming.value = false
            break
          }

          try {
            const parsed = JSON.parse(data)
            if (parsed.content) {
              streamContent.value += parsed.content
            }
            if (parsed.isComplete) {
              isStreaming.value = false
            }
          } catch (e) {
            // 忽略解析错误
          }
        }
      }
    }

    ElMessage.success('获取成功')
  } catch (error) {
    console.error('获取失败:', error)
    ElMessage.error('获取失败，请检查后端服务')
    isStreaming.value = false
  }
}

// 清空内容
const clearContent = () => {
  streamContent.value = ''
  isStreaming.value = false
}
</script>

<template>
  <div class="monthly-close" data-testid="monthly-close-page">
    <el-container>
      <el-header data-testid="page-header">
        <h1 data-testid="page-title">财务月结待办</h1>
      </el-header>

      <el-container>
        <el-aside width="240px" data-testid="sidebar">
          <el-card class="action-list" data-testid="action-list-card">
            <template #header>
              <span data-testid="action-list-title">操作</span>
            </template>

            <div class="button-group">
              <el-button
                type="primary"
                @click="fetchMonthlyCloseTodos"
                :loading="isStreaming"
                data-testid="fetch-todos-button"
              >
                获取月结待办
              </el-button>

              <el-button
                @click="clearContent"
                :disabled="!streamContent"
                data-testid="clear-content-button"
              >
                清空内容
              </el-button>
            </div>
          </el-card>

          <el-card class="info-card" style="margin-top: 16px" data-testid="info-card">
            <template #header>
              <span data-testid="info-card-title">说明</span>
            </template>
            <div class="info-content" data-testid="info-content">
              <p>月结流程包含10个校验节点</p>
              <p>校验出错时会卡住，需要人工处理</p>
            </div>
          </el-card>
        </el-aside>

        <el-main data-testid="main-content">
          <el-card class="chat-area" data-testid="chat-area">
            <div v-if="!streamContent" class="empty-state" data-testid="empty-state">
              <el-empty description="点击左侧按钮开始" data-testid="empty-state-element">
                <el-icon size="60" data-testid="empty-icon"><Document /></el-icon>
              </el-empty>
            </div>

            <div v-else class="content-area" data-testid="content-area">
              <StreamingMessage
                :content="streamContent"
                :is-streaming="isStreaming"
                data-testid="streaming-message"
              />
            </div>
          </el-card>
        </el-main>
      </el-container>
    </el-container>
  </div>
</template>

<style scoped>
.monthly-close {
  height: 100vh;
  background: #f5f7fa;
}

.el-header {
  background-color: #409eff;
  color: white;
  display: flex;
  align-items: center;
}

.el-header h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 500;
}

.el-aside {
  background: white;
  padding: 16px;
  overflow-y: auto;
}

.action-list {
  height: fit-content;
}

.action-list :deep(.el-card__body) {
  padding: 16px;
}

/* 按钮容器，确保对齐 */
.button-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.button-group .el-button {
  width: 100%;
  margin: 0;
}

.info-card {
  font-size: 14px;
}

.info-content p {
  margin: 8px 0;
  line-height: 1.6;
  color: #606266;
}

.el-main {
  padding: 16px;
  overflow-y: auto;
}

.chat-area {
  min-height: 500px;
  display: flex;
  flex-direction: column;
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}

.content-area {
  padding: 16px;
  background: white;
  border-radius: 8px;
  min-height: 400px;
}
</style>

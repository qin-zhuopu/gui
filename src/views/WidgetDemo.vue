<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import StreamingMessage from '../components/StreamingMessage.vue'

const streamContent = ref('')
const isStreaming = ref(false)
const availableWidgets = ref<Array<{ type: string; title: string; description: string }>>([])

// 获取可用的 widget 列表
const fetchWidgetList = async () => {
  try {
    const response = await fetch('http://localhost:3001/api/widget/types')
    const data = await response.json()
    availableWidgets.value = data
  } catch (error) {
    console.error('获取 widget 列表失败:', error)
  }
}

// 生成 widget（SSE 流式）
const generateWidget = async (type: string) => {
  streamContent.value = ''
  isStreaming.value = true

  try {
    const response = await fetch(`http://localhost:3001/api/widget/generate?type=${type}`)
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

    ElMessage.success('Widget 生成完成')
  } catch (error) {
    console.error('生成 widget 失败:', error)
    ElMessage.error('生成失败，请检查后端服务')
    isStreaming.value = false
  }
}

// 清空内容
const clearContent = () => {
  streamContent.value = ''
  isStreaming.value = false
}

onMounted(() => {
  fetchWidgetList()
})
</script>

<template>
  <div class="widget-demo" data-testid="widget-demo-page">
    <el-container>
      <el-header data-testid="page-header">
        <h1 data-testid="page-title">生成式 UI Widget 系统</h1>
      </el-header>

      <el-container>
        <el-aside width="280px" data-testid="sidebar">
          <el-card class="widget-list" data-testid="widget-list-card">
            <template #header>
              <span data-testid="widget-list-title">可用 Widget</span>
            </template>

            <div
              v-for="widget in availableWidgets"
              :key="widget.type"
              class="widget-item"
              :data-testid="`widget-item-${widget.type}`"
            >
              <h5 :data-testid="`widget-title-${widget.type}`">{{ widget.title }}</h5>
              <p class="description" :data-testid="`widget-description-${widget.type}`">{{ widget.description }}</p>
              <el-button
                :type="widget.type === 'chart' ? 'primary' : widget.type === 'table' ? 'success' : widget.type === 'calculator' ? 'warning' : 'info'"
                @click="generateWidget(widget.type)"
                :loading="isStreaming"
                size="small"
                style="width: 100%"
                :data-testid="`generate-widget-${widget.type}`"
              >
                <span :data-testid="`generate-button-text-${widget.type}`">生成 {{ widget.title }}</span>
              </el-button>
            </div>

            <el-button
              @click="clearContent"
              :disabled="!streamContent"
              style="width: 100%"
              data-testid="clear-content-button"
            >
              <span data-testid="clear-button-text">清空内容</span>
            </el-button>
          </el-card>

          <el-card class="info-card" style="margin-top: 16px" data-testid="info-card">
            <template #header>
              <span data-testid="info-card-title">系统说明</span>
            </template>
            <div class="info-content" data-testid="info-content">
              <p data-testid="info-sse">
                <strong>SSE 流式输出：</strong>
                <span data-testid="info-sse-text">后端通过 Server-Sent Events 实时推送内容</span>
              </p>
              <p data-testid="info-fence">
                <strong>Fence 解析：</strong>
                <span data-testid="info-fence-text">支持多种 ```show-widget 变体格式</span>
              </p>
              <p data-testid="info-sandbox">
                <strong>Sandbox 渲染：</strong>
                <span data-testid="info-sandbox-text">iframe 沙箱隔离，安全执行脚本</span>
              </p>
              <p data-testid="info-preview">
                <strong>流式预览：</strong>
                <span data-testid="info-preview-text">输出过程中实时展示 HTML 预览</span>
              </p>
            </div>
          </el-card>
        </el-aside>

        <el-main data-testid="main-content">
          <el-card class="output-area" data-testid="output-area">
            <template #header>
              <div class="header-content" data-testid="output-header">
                <span data-testid="output-title">输出结果</span>
                <el-tag
                  v-if="isStreaming"
                  type="success"
                  effect="dark"
                  data-testid="streaming-indicator"
                >
                  <span class="status-dot" data-testid="status-dot"></span>
                  <span data-testid="streaming-text">流式生成中...</span>
                </el-tag>
              </div>
            </template>

            <div v-if="!streamContent" class="empty-state" data-testid="empty-state">
              <el-empty description="选择一个 Widget 开始生成" data-testid="empty-state-element">
                <el-icon size="60" data-testid="empty-icon"><Grid /></el-icon>
              </el-empty>
            </div>

            <div v-else class="content-area" data-testid="content-area">
              <!-- 原始内容（调试用） -->
              <el-collapse
                v-if="streamContent.includes('show-widget')"
                style="margin-bottom: 16px"
                data-testid="raw-content-collapse"
              >
                <el-collapse-item title="查看原始内容" name="raw" data-testid="raw-content-item">
                  <pre class="raw-content" data-testid="raw-content-text">{{ streamContent }}</pre>
                </el-collapse-item>
              </el-collapse>

              <!-- 渲染内容 -->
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
.widget-demo {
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

.widget-list {
  height: fit-content;
}

.widget-item {
  padding: 12px 0;
  border-bottom: 1px solid #eee;
}

.widget-item:last-child {
  border-bottom: none;
}

.widget-item h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #303133;
}

.widget-item h5 {
  margin: 0 0 4px;
  font-size: 13px;
  color: #606266;
}

.description {
  margin: 0 0 8px;
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
}

.info-card {
  font-size: 12px;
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

.output-area {
  min-height: 500px;
}

.header-content {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
}

.status-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: white;
  animation: blink 1s infinite;
  margin-right: 4px;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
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

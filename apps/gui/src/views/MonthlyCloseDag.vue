<script setup lang="ts">
import { nextTick, ref, watch, onMounted, onUnmounted } from 'vue'
import { useDagChat } from '../composables/useDagChat'
import type { ActionButton } from '../composables/useDagChat'
import StreamingMessage from '../components/StreamingMessage.vue'

const {
  messages, currentCompany, initialized, loading, connected, reconnectCount,
  initTasks, submitAction, handleInput, resetTasks, reconnect,
} = useDagChat()

const scrollEl = ref<HTMLElement>()
const inputText = ref('')

// 自动滚到底部（消息数量变化时）
watch(
  () => messages.value.length,
  async () => {
    await nextTick()
    scrollToBottom()
  },
)

function scrollToBottom() {
  if (scrollEl.value) {
    scrollEl.value.scrollTop = scrollEl.value.scrollHeight
  }
}

// 监听 widget iframe resize 导致的高度变化（MutationObserver）
let resizeObserver: MutationObserver | null = null
onMounted(() => {
  if (scrollEl.value) {
    resizeObserver = new MutationObserver(() => {
      scrollToBottom()
    })
    resizeObserver.observe(scrollEl.value, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
  }
})
onUnmounted(() => {
  resizeObserver?.disconnect()
})

function handleSend() {
  const text = inputText.value.trim()
  if (!text || loading.value) return
  inputText.value = ''
  handleInput(text)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSend()
  }
}

function handleAction(actionId: string) {
  if (actionId === 'init') {
    initTasks()
    return
  }
  submitAction(actionId)
}

function getVariantClass(variant?: string): string {
  if (variant === 'primary') return 'btn-primary'
  if (variant === 'danger') return 'btn-danger'
  return 'btn-default'
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="mc-dag" data-testid="mc-dag-page">
    <!-- Header -->
    <div class="dag-header" data-testid="dag-header">
      <div class="header-left">
        <span class="header-icon">🤖</span>
        <div class="header-info">
          <h1 data-testid="dag-title">财务月结</h1>
          <p v-if="currentCompany">{{ currentCompany.name }} ({{ currentCompany.code }})</p>
          <p v-else>DAG 驱动 · SSE 长连接</p>
        </div>
      </div>
      <div class="header-right">
        <span class="conn-status" :class="{ online: connected }" :title="connected ? '已连接' : `断开（重连 ${reconnectCount} 次）`">
          {{ connected ? '●' : '○' }}
        </span>
        <button class="header-btn" data-testid="dag-reset-btn" @click="resetTasks">↻ 重置</button>
      </div>
    </div>

    <!-- 消息区 -->
    <div ref="scrollEl" class="dag-scroll" data-testid="dag-messages">
      <!-- 空状态 -->
      <div v-if="messages.length === 0" class="welcome" data-testid="dag-welcome">
        <div class="welcome-icon">🤖</div>
        <h2>总账月结助手</h2>
        <p>通知驱动的月结工作流引擎。点击下方按钮开始。</p>
      </div>

      <!-- 消息列表 -->
      <template v-for="msg in messages" :key="msg.id">
        <!-- 系统消息 -->
        <div v-if="msg.role === 'system'" class="msg-system" :data-testid="`msg-${msg.id}`">
          <span v-html="msg.content"></span>
        </div>

        <!-- 用户消息 -->
        <div v-else-if="msg.role === 'user'" class="msg usr" :data-testid="`msg-${msg.id}`">
          <div class="msg-meta usr-meta">
            <span class="msg-time">{{ formatTime(msg.timestamp) }}</span>
          </div>
          <div class="msg-bubble usr-bubble">{{ msg.content }}</div>
        </div>

        <!-- AI 消息 -->
        <div v-else class="msg ai" :data-testid="`msg-${msg.id}`">
          <div class="msg-meta ai-meta">
            🤖 月结助手
            <span class="msg-time">{{ formatTime(msg.timestamp) }}</span>
          </div>
          <div class="msg-bubble ai-bubble">
            <StreamingMessage :content="msg.content" :is-streaming="false" />
            <!-- 操作按钮 -->
            <div v-if="msg.actions && msg.actions.length > 0" class="action-buttons">
              <button
                v-for="btn in msg.actions"
                :key="btn.id"
                :class="['action-btn', getVariantClass(btn.variant)]"
                :data-testid="`action-${btn.id}`"
                :disabled="loading"
                @click="handleAction(btn.id)"
              >
                {{ btn.label }}
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- 加载指示 -->
      <div v-if="loading" class="msg ai">
        <div class="msg-bubble ai-bubble typing-indicator">
          <span class="dot"></span><span class="dot"></span><span class="dot"></span>
        </div>
      </div>
    </div>

    <!-- 输入区 -->
    <div class="dag-input-area" data-testid="dag-input-area">
      <!-- 建议按钮 -->
      <div v-if="messages.length === 0" class="input-hints">
        <button class="hint-btn" data-testid="dag-suggestion-init" @click="handleInput('获取我的待办任务')">获取我的待办任务</button>
      </div>
      <div class="input-wrapper">
        <textarea
          v-model="inputText"
          class="dag-textarea"
          data-testid="dag-input"
          :placeholder="loading ? '处理中...' : '输入消息，按 Enter 发送'"
          :disabled="loading"
          rows="1"
          @keydown="handleKeydown"
        />
        <button
          class="send-btn"
          data-testid="dag-send-btn"
          :disabled="!inputText.trim() || loading"
          @click="handleSend"
        >
          ↑
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mc-dag {
  height: calc(100vh - 50px);
  display: flex;
  flex-direction: column;
  background: #f7f7f8;
  overflow: hidden;
}

/* Header */
.dag-header {
  background: #fff;
  border-bottom: 1px solid #e5e5e5;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}
.header-left { display: flex; align-items: center; gap: 10px; }
.header-icon { font-size: 20px; }
.header-info h1 { font-size: 14px; font-weight: 600; margin: 0; color: #333; }
.header-info p { font-size: 11px; color: #888; margin: 0; }
.header-right { display: flex; align-items: center; gap: 10px; }
.conn-status { font-size: 12px; color: #ccc; }
.conn-status.online { color: #2e7d32; }
.header-btn {
  background: #f5f5f5; border: 1px solid #e0e0e0;
  color: #666; padding: 5px 12px; border-radius: 6px;
  cursor: pointer; font-size: 11px;
}
.header-btn:hover { background: #eee; color: #333; }

/* 消息区 */
.dag-scroll {
  flex: 1; overflow-y: auto;
  padding: 16px;
  display: flex; flex-direction: column; gap: 12px;
  scroll-behavior: smooth;
}

/* 欢迎 */
.welcome {
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  text-align: center; color: #666;
}
.welcome-icon { font-size: 48px; margin-bottom: 12px; }
.welcome h2 { font-size: 18px; font-weight: 600; color: #333; margin: 0 0 8px; }
.welcome p { font-size: 13px; color: #888; margin: 0; }

/* 系统消息 */
.msg-system {
  text-align: center;
  font-size: 11px;
  color: #888;
  padding: 4px 0;
}

/* 消息 */
.msg { max-width: 85%; animation: fadeIn 0.2s ease; }
.msg.ai { align-self: flex-start; }
.msg.usr { align-self: flex-end; }
.msg-meta { font-size: 10px; color: #aaa; margin-bottom: 3px; display: flex; align-items: center; gap: 4px; }
.usr-meta { justify-content: flex-end; }
.msg-time { font-size: 9px; color: #ccc; }
.msg-bubble { padding: 10px 14px; border-radius: 12px; font-size: 13px; line-height: 1.6; word-break: break-word; }
.ai-bubble { background: #fff; color: #333; border: 1px solid #e8e8e8; border-top-left-radius: 4px; max-width: 720px; }
.usr-bubble { background: #e8600a; color: #fff; border-top-right-radius: 4px; }

/* 操作按钮 */
.action-buttons { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
.action-btn {
  padding: 6px 14px; border-radius: 4px; cursor: pointer;
  font-size: 12px; border: 1px solid #d0d0d0; background: #fff;
  transition: all 0.15s;
}
.action-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary { background: #e8600a; color: #fff; border-color: #e8600a; }
.btn-primary:hover:not(:disabled) { background: #c44d00; }
.btn-danger { color: #c62828; border-color: #c62828; }
.btn-danger:hover:not(:disabled) { background: #fce4ec; }
.btn-default:hover:not(:disabled) { border-color: #e8600a; color: #e8600a; }

/* 输入指示 */
.typing-indicator { display: flex; gap: 4px; padding: 12px 16px; }
.typing-indicator .dot {
  width: 6px; height: 6px; border-radius: 50%; background: #ccc;
  animation: bounce 1.4s infinite;
}
.typing-indicator .dot:nth-child(2) { animation-delay: 0.2s; }
.typing-indicator .dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes bounce {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
  30% { transform: translateY(-4px); opacity: 1; }
}

/* 输入区 */
.dag-input-area { flex-shrink: 0; padding: 12px 16px; background: #fff; border-top: 1px solid #e5e5e5; }
.input-hints { display: flex; gap: 8px; justify-content: center; margin-bottom: 10px; }
.hint-btn {
  padding: 8px 16px; background: #fff; border: 1px solid #e0e0e0;
  border-radius: 18px; cursor: pointer; font-size: 12px; color: #555;
}
.hint-btn:hover { border-color: #e8600a; color: #e8600a; background: #fff5ef; }
.input-wrapper {
  display: flex; align-items: flex-end; gap: 8px;
  max-width: 720px; margin: 0 auto;
  background: #f7f7f8; border: 1px solid #e0e0e0;
  border-radius: 12px; padding: 8px 12px;
}
.input-wrapper:focus-within { border-color: #e8600a; }
.dag-textarea {
  flex: 1; border: none; outline: none; background: transparent;
  font-size: 13px; line-height: 1.5; resize: none;
  min-height: 20px; max-height: 120px; font-family: inherit; color: #333;
}
.dag-textarea::placeholder { color: #aaa; }
.dag-textarea:disabled { opacity: 0.6; }
.send-btn {
  width: 28px; height: 28px; border-radius: 50%; border: none;
  background: #e8600a; color: #fff; font-size: 14px; font-weight: 700;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.send-btn:hover:not(:disabled) { background: #c44d00; }
.send-btn:disabled { background: #ddd; cursor: not-allowed; }

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>

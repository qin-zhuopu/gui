<script setup lang="ts">
import { onMounted, nextTick, ref, watch } from 'vue'
import { useMonthlyCloseChat } from '../composables/useMonthlyCloseChat'
import StreamingMessage from '../components/StreamingMessage.vue'

const { messages, isStreaming, currentCompany, startChat, sendAction, reset } = useMonthlyCloseChat()

const scrollEl = ref<HTMLElement>()
const inputText = ref('')

// 自动滚到底部
watch(
  () => messages.value.length + (messages.value[messages.value.length - 1]?.content.length || 0),
  async () => {
    await nextTick()
    if (scrollEl.value) {
      scrollEl.value.scrollTop = scrollEl.value.scrollHeight
    }
  },
)

/** 用户发送消息 */
function handleSend() {
  const text = inputText.value.trim()
  if (!text || isStreaming.value) return
  inputText.value = ''
  startChat(text)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSend()
  }
}

function handleReset() {
  reset()
  inputText.value = ''
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit', minute: '2-digit',
  })
}
</script>

<template>
  <div class="mc-chat" data-testid="mc-chat-page">
    <!-- Header -->
    <div class="chat-header" data-testid="chat-header">
      <div class="header-avatar">🤖</div>
      <div class="header-info">
        <h1>总账月结助手</h1>
        <p v-if="currentCompany">{{ currentCompany.name }}</p>
        <p v-else>有什么可以帮您？</p>
      </div>
      <button class="header-btn" data-testid="chat-reset-btn" @click="handleReset">↻ 新对话</button>
    </div>

    <!-- 聊天消息区 -->
    <div ref="scrollEl" class="chat-scroll" data-testid="chat-scroll">
      <!-- 空状态欢迎 -->
      <div v-if="messages.length === 0" class="welcome" data-testid="chat-welcome">
        <div class="welcome-icon">🤖</div>
        <h2>总账月结助手</h2>
        <p>我可以帮您执行月结流程，包括记账审核、总账检查等。</p>
      </div>

      <!-- 消息列表 -->
      <template v-for="msg in messages" :key="msg.id">
        <!-- 用户消息 -->
        <div v-if="msg.role === 'user'" class="msg usr" :data-testid="`msg-${msg.id}`">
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
            <StreamingMessage
              :content="msg.content"
              :is-streaming="msg.streaming"
            />
          </div>
        </div>
      </template>

      <!-- 正在输入指示 -->
      <div v-if="isStreaming && messages.length > 0 && messages[messages.length - 1].content === ''" class="msg ai">
        <div class="msg-bubble ai-bubble typing-indicator">
          <span class="dot"></span><span class="dot"></span><span class="dot"></span>
        </div>
      </div>
    </div>

    <!-- 输入区 -->
    <div class="chat-input-area" data-testid="chat-input-area">
      <!-- 提示建议（无消息时显示） -->
      <div v-if="messages.length === 0" class="input-hints">
        <button class="hint-btn" @click="inputText = '开始月结'; handleSend()">开始月结</button>
        <button class="hint-btn" @click="inputText = '查看待办'; handleSend()">查看待办</button>
      </div>
      <div class="input-wrapper">
        <textarea
          v-model="inputText"
          class="chat-textarea"
          data-testid="chat-input"
          :placeholder="isStreaming ? '等待回复中...' : '输入消息，按 Enter 发送'"
          :disabled="isStreaming"
          rows="1"
          @keydown="handleKeydown"
        />
        <button
          class="send-btn"
          data-testid="chat-send-btn"
          :disabled="!inputText.trim() || isStreaming"
          @click="handleSend"
        >
          ↑
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mc-chat {
  height: calc(100vh - 50px);
  display: flex;
  flex-direction: column;
  background: #f7f7f8;
  overflow: hidden;
}

/* Header */
.chat-header {
  background: #fff;
  border-bottom: 1px solid #e5e5e5;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.header-avatar {
  width: 32px; height: 32px;
  border-radius: 50%;
  background: #fff5ef;
  display: flex; align-items: center; justify-content: center;
  font-size: 16px;
}
.header-info { flex: 1; }
.header-info h1 { font-size: 14px; font-weight: 600; margin: 0; color: #333; }
.header-info p { font-size: 11px; color: #888; margin: 0; }
.header-btn {
  background: #f5f5f5;
  border: 1px solid #e0e0e0;
  color: #666; padding: 5px 12px; border-radius: 6px;
  cursor: pointer; font-size: 11px;
  transition: all 0.15s;
}
.header-btn:hover { background: #eee; color: #333; }

/* 聊天消息区 */
.chat-scroll {
  flex: 1; overflow-y: auto;
  padding: 16px;
  display: flex; flex-direction: column; gap: 12px;
  scroll-behavior: smooth;
}

/* 欢迎页 */
.welcome {
  flex: 1;
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  text-align: center;
  color: #666;
}
.welcome-icon { font-size: 48px; margin-bottom: 12px; }
.welcome h2 { font-size: 18px; font-weight: 600; color: #333; margin: 0 0 8px; }
.welcome p { font-size: 13px; color: #888; margin: 0 0 20px; max-width: 300px; }

/* 消息 */
.msg {
  max-width: 85%;
  animation: fadeIn 0.2s ease;
}
.msg.ai { align-self: flex-start; }
.msg.usr { align-self: flex-end; }

.msg-meta {
  font-size: 10px; color: #aaa; margin-bottom: 3px;
  display: flex; align-items: center; gap: 4px;
}
.usr-meta { justify-content: flex-end; }
.msg-time { font-size: 9px; color: #ccc; }

.msg-bubble {
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.6;
  word-break: break-word;
}
.ai-bubble {
  background: #fff;
  color: #333;
  border: 1px solid #e8e8e8;
  border-top-left-radius: 4px;
  max-width: 720px;
}
.usr-bubble {
  background: #e8600a;
  color: #fff;
  border-top-right-radius: 4px;
  white-space: pre-wrap;
}

/* 输入指示 */
.typing-indicator {
  display: flex; gap: 4px; padding: 12px 16px;
}
.typing-indicator .dot {
  width: 6px; height: 6px;
  border-radius: 50%;
  background: #ccc;
  animation: bounce 1.4s infinite;
}
.typing-indicator .dot:nth-child(2) { animation-delay: 0.2s; }
.typing-indicator .dot:nth-child(3) { animation-delay: 0.4s; }

@keyframes bounce {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
  30% { transform: translateY(-4px); opacity: 1; }
}

/* 输入区 */
.chat-input-area {
  flex-shrink: 0;
  padding: 12px 16px;
  background: #fff;
  border-top: 1px solid #e5e5e5;
}
.input-hints {
  display: flex; gap: 8px; flex-wrap: wrap;
  justify-content: center;
  margin-bottom: 10px;
}
.hint-btn {
  padding: 8px 16px;
  background: #fff; border: 1px solid #e0e0e0;
  border-radius: 18px; cursor: pointer;
  font-size: 12px; color: #555;
  transition: all 0.15s;
}
.hint-btn:hover {
  border-color: #e8600a; color: #e8600a;
  background: #fff5ef;
}
.input-wrapper {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  max-width: 720px;
  margin: 0 auto;
  background: #f7f7f8;
  border: 1px solid #e0e0e0;
  border-radius: 12px;
  padding: 8px 12px;
  transition: border-color 0.15s;
}
.input-wrapper:focus-within {
  border-color: #e8600a;
}
.chat-textarea {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13px;
  line-height: 1.5;
  resize: none;
  min-height: 20px;
  max-height: 120px;
  font-family: inherit;
  color: #333;
}
.chat-textarea::placeholder { color: #aaa; }
.chat-textarea:disabled { opacity: 0.6; }
.send-btn {
  width: 28px; height: 28px;
  border-radius: 50%;
  border: none;
  background: #e8600a;
  color: #fff;
  font-size: 14px; font-weight: 700;
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
  transition: all 0.15s;
}
.send-btn:hover:not(:disabled) { background: #c44d00; }
.send-btn:disabled { background: #ddd; cursor: not-allowed; }

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>

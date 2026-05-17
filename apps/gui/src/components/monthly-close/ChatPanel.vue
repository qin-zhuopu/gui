<script setup lang="ts">
import { ref, nextTick, watch } from 'vue'
import { useMonthlyCloseStore } from '../../stores/monthlyClose'
import ChatMessage from './chat/ChatMessage.vue'
import TypingIndicator from './chat/TypingIndicator.vue'
import UserInput from './chat/UserInput.vue'

const store = useMonthlyCloseStore()
const chatContainer = ref<HTMLElement>()
const emit = defineEmits<{
  (e: 'action', actionId: string): void
}>()

// 自动滚动到底部
watch(
  () => store.messages.length,
  async () => {
    await nextTick()
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight
    }
  },
)

function handleAction(actionId: string) {
  emit('action', actionId)
}
</script>

<template>
  <div class="chat-panel" data-testid="chat-panel">
    <div ref="chatContainer" class="chat-scroll" data-testid="chat-scroll">
      <!-- 空状态 -->
      <div v-if="store.messages.length === 0 && !store.isStreaming" class="empty-chat">
        <div class="empty-icon">📋</div>
        <div class="empty-text">选择公司开始月结</div>
      </div>

      <!-- 消息列表 -->
      <template v-for="msg in store.messages" :key="msg.id">
        <ChatMessage :message="msg" @action="handleAction" />
      </template>

      <!-- 打字指示器 -->
      <TypingIndicator v-if="store.isStreaming" />
    </div>

    <UserInput :disabled="!store.awaitingAction" placeholder="等待中..." />
  </div>
</template>

<style scoped>
.chat-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.chat-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  scroll-behavior: smooth;
}
.empty-chat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #aaa;
}
.empty-icon {
  font-size: 40px;
  margin-bottom: 8px;
}
.empty-text {
  font-size: 12px;
}
</style>

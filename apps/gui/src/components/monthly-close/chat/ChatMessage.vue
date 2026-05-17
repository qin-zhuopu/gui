<script setup lang="ts">
import type { ChatMessage as ChatMessageType } from '../../../types/monthly-close'
import ActionCard from './ActionCard.vue'

interface Props {
  message: ChatMessageType
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'action', actionId: string): void
}>()

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
</script>

<template>
  <!-- 阶段分隔 -->
  <div v-if="message.role === 'stage'" class="stage-divider" :data-testid="`stage-${message.phase}`">
    <span class="stage-pill">
      {{ { 1: '① 记账与审核', 2: '② 总账检查', 3: '③ 稽核与重估', 4: '④ INTER导入', 5: '⑤ 报表出具' }[message.phase as number] || '' }}
    </span>
  </div>

  <!-- AI 消息 -->
  <div v-else-if="message.role === 'ai'" class="msg ai" :data-testid="`msg-${message.id}`" data-role="ai">
    <div class="msg-sender">
      🤖 月结助手
      <span class="msg-time">{{ formatTime(message.timestamp) }}</span>
    </div>
    <div v-if="message.actions" class="msg-body">
      <div class="msg-text" v-html="message.content" />
      <ActionCard
        :actions="message.actions"
        :task-id="message.taskId || ''"
        @action="emit('action', $event)"
      />
    </div>
    <div v-else class="msg-body" v-html="message.content" />
  </div>

  <!-- 用户消息 -->
  <div v-else-if="message.role === 'user'" class="msg usr" :data-testid="`msg-${message.id}`" data-role="user">
    <div class="msg-sender">
      <span class="msg-time">{{ formatTime(message.timestamp) }}</span>
    </div>
    <div class="msg-body">{{ message.content }}</div>
  </div>

  <!-- 系统消息 -->
  <div v-else-if="message.role === 'system'" class="msg sys" :data-testid="`msg-${message.id}`" data-role="system">
    <div class="msg-body">⏳ {{ message.content }}</div>
  </div>
</template>

<style scoped>
.msg {
  max-width: 94%;
  animation: fadeIn 0.2s ease;
}
.msg.ai { align-self: flex-start; }
.msg.usr { align-self: flex-end; }
.msg.sys { align-self: center; max-width: 90%; }

.msg-body {
  padding: 7px 9px;
  border-radius: 7px;
  font-size: 11px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}
.msg.ai .msg-body {
  background: #fff;
  color: #333;
  border: 1px solid #e8e8e8;
  border-top-left-radius: 2px;
}
.msg.usr .msg-body {
  background: #e8600a;
  color: #fff;
  border-top-right-radius: 2px;
}
.msg.sys .msg-body {
  font-size: 9px;
  padding: 3px 8px;
  border-radius: 10px;
  background: #fef3e8;
  color: #c44d00;
  border: 1px solid #f7d4b0;
}

.msg-text {
  margin-bottom: 6px;
}

.msg-sender {
  font-size: 8px;
  color: #aaa;
  margin-bottom: 1px;
  display: flex;
  align-items: center;
  gap: 4px;
}
.msg-time {
  margin-left: auto;
  font-size: 7px;
  color: #ccc;
}
.msg.usr .msg-sender {
  justify-content: flex-end;
}

.stage-divider {
  text-align: center;
  padding: 6px 0;
  margin: 4px 0;
  align-self: center;
}
.stage-pill {
  background: #e8600a;
  color: #fff;
  font-size: 9px;
  padding: 2px 10px;
  border-radius: 10px;
  font-weight: 500;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>

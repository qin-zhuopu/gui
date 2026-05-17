<script setup lang="ts">
import { ref } from 'vue'

interface Props {
  disabled?: boolean
  placeholder?: string
}

withDefaults(defineProps<Props>(), {
  disabled: false,
  placeholder: '输入消息...',
})

const emit = defineEmits<{
  (e: 'send', text: string): void
}>()

const text = ref('')

function send() {
  if (!text.value.trim()) return
  emit('send', text.value.trim())
  text.value = ''
}
</script>

<template>
  <div class="user-input-area" data-testid="user-input-area">
    <div v-if="disabled" class="input-waiting">
      等待中...
    </div>
    <div v-else class="input-card">
      <input
        v-model="text"
        :placeholder="placeholder"
        class="input-field"
        data-testid="user-input-field"
        @keydown.enter="send"
      />
      <div class="input-toolbar">
        <span class="tool-btn" title="附件">＋</span>
        <span class="tool-btn" title="工具">⚙</span>
        <button class="send-btn" data-testid="send-btn" @click="send">发送</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.user-input-area {
  padding: 10px 12px;
  background: #fff;
  border-top: 1px solid #e8e8e8;
  flex-shrink: 0;
}
.input-waiting {
  color: #aaa;
  font-size: 9px;
  text-align: center;
  padding: 8px 0;
}
.input-card {
  display: flex;
  flex-direction: column;
  background: #f8f9fa;
  border: 1px solid #e0e0e0;
  border-radius: 16px;
  padding: 8px 12px;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.input-card:focus-within {
  border-color: #e8600a;
  box-shadow: 0 1px 6px rgba(232, 96, 10, 0.12);
}
.input-field {
  width: 100%;
  padding: 4px 0;
  border: none;
  background: transparent;
  font-size: 11px;
  outline: none;
  color: #333;
}
.input-field::placeholder {
  color: #aaa;
}
.input-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid #eee;
}
.tool-btn {
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  font-size: 10px;
  color: #888;
  transition: all 0.15s;
}
.tool-btn:hover {
  background: #fff5ef;
  color: #e8600a;
}
.send-btn {
  padding: 4px 12px;
  background: #e8600a;
  color: #fff;
  border: none;
  border-radius: 12px;
  font-size: 10px;
  cursor: pointer;
  transition: background 0.15s;
}
.send-btn:hover {
  background: #c44d00;
}
</style>

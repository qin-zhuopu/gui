<script setup lang="ts">
import { ref } from 'vue'
import type { ActionButton } from '../../../types/monthly-close'

interface Props {
  actions: ActionButton[]
  taskId: string
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
})

const emit = defineEmits<{
  (e: 'action', actionId: string): void
}>()

const clicked = ref(false)

function handleClick(actionId: string) {
  if (clicked.value) return
  clicked.value = true
  emit('action', actionId)
}
</script>

<template>
  <div class="action-card" :data-testid="`action-card-${taskId}`">
    <div class="card-actions">
      <button
        v-for="btn in actions"
        :key="btn.id"
        :class="['action-btn', { primary: btn.variant === 'primary', disabled: clicked || disabled }]"
        :disabled="clicked || disabled"
        :data-testid="`action-btn-${btn.id}`"
        @click="handleClick(btn.id)"
      >
        {{ btn.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.action-card {
  margin-top: 6px;
}

.card-actions {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
}

.action-btn {
  padding: 3px 7px;
  border-radius: 3px;
  border: 1px solid #d0d0d0;
  background: #fff;
  color: #333;
  font-size: 9px;
  cursor: pointer;
  transition: all 0.1s;
}
.action-btn:hover:not(.disabled) {
  background: #fff5ef;
  border-color: #e8600a;
  color: #e8600a;
}
.action-btn.primary {
  background: #e8600a;
  color: #fff;
  border-color: #e8600a;
}
.action-btn.primary:hover:not(.disabled) {
  background: #c44d00;
}
.action-btn.disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { useMonthlyCloseStore } from '../stores/monthlyClose'
import { useSSEStream } from '../composables/useSSEStream'
import ChatPanel from '../components/monthly-close/ChatPanel.vue'
import DataPanel from '../components/monthly-close/DataPanel.vue'
import type { CompanyTodo } from '../types/monthly-close'

const store = useMonthlyCloseStore()
const { fetchTodos, startWorkflow, sendAction } = useSSEStream()

const todos = ref<CompanyTodo[]>([])
const started = ref(false)

onMounted(async () => {
  // 尝试恢复状态
  const hasState = store.loadState()
  if (hasState) {
    try {
      await ElMessageBox.confirm(
        `发现未完成的月结会话：${store.currentCompany?.name}，已完成 ${Object.values(store.taskStates).filter(s => s === 'dn' || s === 'skip').length} 个任务。是否恢复？`,
        '恢复会话',
        { confirmButtonText: '恢复', cancelButtonText: '忽略', type: 'info' },
      )
      started.value = true
      return
    } catch {
      store.resetAll()
    }
  }

  // 获取待办列表
  const list = await fetchTodos()
  todos.value = list
})

async function handleStart(company: CompanyTodo) {
  store.startCompany({ code: company.companyCode, name: company.companyName })
  started.value = true
  await startWorkflow(company.companyCode)
}

function handleAction(actionId: string) {
  sendAction(actionId)
}

function handleReset() {
  store.resetAll()
  started.value = false
  todos.value = store.todos
  // 重新获取待办
  fetchTodos().then(list => { todos.value = list })
}
</script>

<template>
  <div class="monthly-close" data-testid="monthly-close-page">
    <!-- Header -->
    <div class="mc-header" data-testid="mc-header">
      <div class="header-avatar">🤖</div>
      <div class="header-info">
        <h1>总账月结助手</h1>
        <p v-if="store.currentCompany">{{ store.currentCompany.name }}</p>
        <p v-else>请选择公司开始月结</p>
      </div>
      <button class="header-btn" data-testid="reset-btn" @click="handleReset">↻ 重置</button>
    </div>

    <!-- 待办列表 (未开始时显示) -->
    <div v-if="!started" class="todo-list" data-testid="todo-list">
      <div class="todo-header">
        <h2>月结待办</h2>
        <span class="todo-count">{{ todos.length }} 家公司</span>
      </div>
      <div class="todo-items">
        <div
          v-for="company in todos"
          :key="company.companyCode"
          class="todo-item"
          :data-testid="`todo-item-${company.companyCode}`"
          @click="handleStart(company)"
        >
          <div class="todo-company">
            <div class="company-name">{{ company.companyName }}</div>
            <div class="company-code">{{ company.companyCode }}</div>
          </div>
          <div class="todo-status">
            <span :class="['status-tag', company.status]">{{ company.statusText }}</span>
          </div>
          <button class="start-btn" :data-testid="`start-btn-${company.companyCode}`">开始月结</button>
        </div>
      </div>
    </div>

    <!-- 双栏布局 (开始后显示) -->
    <div v-else class="mc-main" data-testid="mc-main">
      <div class="mc-left" data-testid="mc-left">
        <ChatPanel @action="handleAction" />
      </div>
      <div class="mc-right" data-testid="mc-right">
        <DataPanel />
      </div>
    </div>
  </div>
</template>

<style scoped>
.monthly-close {
  height: calc(100vh - 50px);
  display: flex;
  flex-direction: column;
  background: #f5f5f5;
  overflow: hidden;
}

/* Header */
.mc-header {
  background: linear-gradient(135deg, #e8600a, #c44d00);
  color: #fff;
  padding: 7px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.header-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}
.header-info {
  flex: 1;
}
.header-info h1 {
  font-size: 12px;
  font-weight: 600;
  margin: 0;
}
.header-info p {
  font-size: 9px;
  opacity: 0.8;
  margin: 0;
}
.header-btn {
  background: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #fff;
  padding: 3px 8px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 9px;
}
.header-btn:hover {
  background: rgba(255, 255, 255, 0.25);
}

/* 待办列表 */
.todo-list {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  max-width: 600px;
  margin: 0 auto;
  width: 100%;
}
.todo-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}
.todo-header h2 {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  margin: 0;
}
.todo-count {
  font-size: 12px;
  color: #888;
}
.todo-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.todo-item {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e8e8e8;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s;
}
.todo-item:hover {
  border-color: #e8600a;
  box-shadow: 0 2px 8px rgba(232, 96, 10, 0.1);
}
.todo-company {
  flex: 1;
}
.company-name {
  font-weight: 500;
  color: #333;
  font-size: 13px;
}
.company-code {
  font-size: 11px;
  color: #999;
  margin-top: 2px;
}
.todo-status {
  margin-right: 12px;
}
.status-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
}
.status-tag.not_started {
  background: #f0f0f0;
  color: #888;
}
.start-btn {
  padding: 6px 14px;
  background: #e8600a;
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  transition: background 0.15s;
}
.start-btn:hover {
  background: #c44d00;
}

/* 双栏布局 */
.mc-main {
  flex: 1;
  display: flex;
  overflow: hidden;
}
.mc-left {
  width: 32%;
  min-width: 280px;
  max-width: 380px;
  display: flex;
  flex-direction: column;
  border-right: 1px solid #e8e8e8;
  background: #fafafa;
}
.mc-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: #f5f5f5;
}
</style>

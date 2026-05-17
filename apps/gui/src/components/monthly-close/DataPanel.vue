<script setup lang="ts">
import { computed } from 'vue'
import { useMonthlyCloseStore } from '../../stores/monthlyClose'
import GenerativeTab from './data/GenerativeTab.vue'

const store = useMonthlyCloseStore()

const activeTab = computed(() => {
  return store.tabs.find(t => t.id === store.activeTabId)
})

function activateTab(tabId: string) {
  store.activateTab(tabId)
}
</script>

<template>
  <div class="data-panel" data-testid="data-panel">
    <!-- Tab 栏 -->
    <div class="tab-bar" data-testid="tab-bar">
      <div
        v-for="tab in store.tabs"
        :key="tab.id"
        class="tab-item"
        :class="{ active: tab.id === store.activeTabId }"
        :data-testid="`tab-${tab.id}`"
        :data-active="tab.id === store.activeTabId"
        @click="activateTab(tab.id)"
      >
        {{ tab.label }}
      </div>
    </div>

    <!-- Tab 内容 -->
    <div class="tab-content" data-testid="tab-content">
      <div v-if="!activeTab" class="empty-panel">
        <div class="empty-icon">📊</div>
        <div class="empty-text">数据面板</div>
        <div class="empty-hint">月结开始后，这里会展示进度和详情</div>
      </div>
      <GenerativeTab
        v-else
        :widget-code="activeTab.widget_code"
        :is-streaming="store.isStreaming"
      />
    </div>
  </div>
</template>

<style scoped>
.data-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f5f5f5;
}
.tab-bar {
  display: flex;
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
  overflow-x: auto;
  min-height: 28px;
}
.tab-item {
  padding: 5px 12px;
  font-size: 10px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  color: #888;
  white-space: nowrap;
  transition: all 0.15s;
}
.tab-item:hover {
  color: #e8600a;
  background: #fff5ef;
}
.tab-item.active {
  color: #e8600a;
  border-bottom-color: #e8600a;
  font-weight: 600;
}
.tab-content {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}
.empty-panel {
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
  font-size: 14px;
  font-weight: 500;
}
.empty-hint {
  font-size: 11px;
  margin-top: 4px;
}
</style>

<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()

const navItems = [
  { path: '/', label: '首页' },
  { path: '/widget-demo', label: 'Widget Demo' },
  { path: '/monthly-close', label: '月结待办' },
  { path: '/monthly-close-chat', label: '月结(聊天)' },
  { path: '/sse-test', label: 'SSE 完整测试' },
  { path: '/sse-incomplete', label: 'SSE 不完整测试' },
]
</script>

<template>
  <div class="app-layout">
    <nav class="top-nav">
      <div class="nav-brand">生成式 UI</div>
      <div class="nav-links">
        <router-link
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="nav-link"
          :class="{ active: route.path === item.path }"
        >
          {{ item.label }}
        </router-link>
      </div>
    </nav>
    <main class="main-content">
      <router-view />
    </main>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

.top-nav {
  height: 50px;
  background: #303133;
  display: flex;
  align-items: center;
  padding: 0 20px;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
}

.nav-brand {
  color: #fff;
  font-size: 18px;
  font-weight: 600;
  margin-right: 32px;
}

.nav-links {
  display: flex;
  gap: 4px;
}

.nav-link {
  color: #c0c4cc;
  text-decoration: none;
  padding: 6px 14px;
  border-radius: 4px;
  font-size: 14px;
  transition: all 0.2s;
}

.nav-link:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.1);
}

.nav-link.active {
  color: #fff;
  background: #409eff;
}

.main-content {
  margin-top: 50px;
}
</style>

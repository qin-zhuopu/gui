<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const value = ref('')

const goToWidgetDemo = () => {
  router.push('/widget-demo')
}

const goToMonthlyClose = () => {
  router.push('/monthly-close')
}

const goToMonthlyCloseDag = () => {
  router.push('/monthly-close-dag')
}
</script>

<template>
  <div class="home" data-testid="home-page">
    <el-container>
      <el-header data-testid="home-header">
        <h1 data-testid="home-title">Vue3 + TypeScript + Element Plus</h1>
      </el-header>
      <el-main data-testid="home-main">
        <el-card data-testid="welcome-card">
          <template #header>
            <span data-testid="welcome-title">欢迎使用</span>
          </template>
          <p data-testid="welcome-description">这是一个基础的项目模板，包含以下技术栈：</p>
          <ul class="feature-list" data-testid="tech-stack-list">
            <li data-testid="tech-vue">Vue 3</li>
            <li data-testid="tech-typescript">TypeScript</li>
            <li data-testid="tech-element">Element Plus</li>
            <li data-testid="tech-router">Vue Router</li>
            <li data-testid="tech-pinia">Pinia</li>
          </ul>
          <el-input v-model="value" placeholder="请输入内容" style="width: 200px" data-testid="demo-input" />
          <el-button type="primary" style="margin-left: 10px" data-testid="demo-button">主要按钮</el-button>
        </el-card>

        <el-card style="margin-top: 20px" data-testid="widget-promo-card">
          <template #header>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span data-testid="promo-title">生成式 UI Widget 系统</span>
              <el-tag type="success" data-testid="new-tag">新功能</el-tag>
            </div>
          </template>
          <p data-testid="promo-description">体验 AI 驱动的动态 UI 生成功能：</p>
          <ul class="feature-list" data-testid="feature-list">
            <li data-testid="feature-sse">✨ SSE 流式输出 Widget 代码块</li>
            <li data-testid="feature-sandbox">🔒 iframe 沙箱安全隔离</li>
            <li data-testid="feature-components">📊 支持图表、表格、计算器等多种组件</li>
            <li data-testid="feature-preview">🎨 实时预览渲染效果</li>
          </ul>
          <el-button type="primary" @click="goToWidgetDemo" size="large" data-testid="go-to-demo-button">
            前往体验
            <el-icon style="margin-left: 4px" data-testid="arrow-icon"><ArrowRight /></el-icon>
          </el-button>
        </el-card>

        <el-card style="margin-top: 20px" data-testid="monthly-close-card">
          <template #header>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span data-testid="monthly-close-title">财务月结待办</span>
              <el-tag type="warning" data-testid="app-tag">应用</el-tag>
            </div>
          </template>
          <p data-testid="monthly-close-description">智能财务月结待办管理：</p>
          <ul class="feature-list">
            <li>📋 自动获取月结待办公司</li>
            <li>✅ 10个校验节点实时状态</li>
            <li>⚠️ 异常节点智能提醒</li>
            <li>💬 生成式 UI 交互体验</li>
          </ul>
          <el-button type="warning" @click="goToMonthlyClose" size="large" data-testid="go-to-monthly-close-button">
            进入应用
            <el-icon style="margin-left: 4px"><ArrowRight /></el-icon>
          </el-button>
        </el-card>

        <el-card style="margin-top: 20px" data-testid="monthly-close-dag-card">
          <template #header>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span>财务月结 (DAG 引擎)</span>
              <el-tag type="danger">新架构</el-tag>
            </div>
          </template>
          <p>通用 DAG 工作流引擎 + SSE 长连接推送：</p>
          <ul class="feature-list">
            <li>🔄 通用 DAG 引擎（状态机 + 拓扑排序）</li>
            <li>📡 SSE 长连接（断线自动重连 + 事件补发）</li>
            <li>🧩 16 节点 DAG 编排（并行 + 依赖）</li>
            <li>🤖 通知驱动的 Human-in-the-Loop</li>
          </ul>
          <el-button type="danger" @click="goToMonthlyCloseDag" size="large" data-testid="go-to-dag-button">
            进入 DAG 版
            <el-icon style="margin-left: 4px"><ArrowRight /></el-icon>
          </el-button>
        </el-card>
      </el-main>
    </el-container>
  </div>
</template>

<style scoped>
.home {
  padding: 20px;
}

.el-header {
  background-color: #409eff;
  color: white;
  text-align: center;
  line-height: 60px;
}

h1 {
  margin: 0;
  font-size: 24px;
}

ul {
  line-height: 2;
}

.feature-list {
  list-style: none;
  padding: 0;
  line-height: 2;
}

.feature-list li {
  padding: 4px 0;
  color: #606266;
}
</style>

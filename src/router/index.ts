import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/Home.vue')
  },
  {
    path: '/widget-demo',
    name: 'WidgetDemo',
    component: () => import('../views/WidgetDemo.vue')
  },
  {
    path: '/monthly-close',
    name: 'MonthlyClose',
    component: () => import('../views/MonthlyClose.vue')
  },
  {
    path: '/sse-test',
    name: 'SseTest',
    component: () => import('../views/SseTest.vue')
  },
  {
    path: '/sse-incomplete',
    name: 'SseIncomplete',
    component: () => import('../views/SseIncomplete.vue')
  },
  {
    path: '/monthly-close-chat',
    name: 'MonthlyCloseChat',
    component: () => import('../views/MonthlyCloseChat.vue')
  },
  {
    path: '/monthly-close-dag',
    name: 'MonthlyCloseDag',
    component: () => import('../views/MonthlyCloseDag.vue')
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

export default router

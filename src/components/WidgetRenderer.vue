<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, computed } from 'vue'
import { sanitizeForStreaming, sanitizeForIframe } from '../utils/widget-sanitizer'

interface Props {
  widgetCode: string
  isStreaming?: boolean
  title?: string
}

const props = withDefaults(defineProps<Props>(), {
  isStreaming: false,
  title: 'Widget'
})

const emit = defineEmits<{
  (e: 'ready'): void
  (e: 'resize', height: number): void
  (e: 'link', href: string): void
}>()

const iframeRef = ref<HTMLIFrameElement>()
const iframeReady = ref(false)
const iframeHeight = ref(100)
const heightLocked = ref(false)

// 构建接收器 iframe 的 srcdoc
const buildReceiverSrcdoc = (isDark: boolean = false): string => {
  const styleBlock = `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; overflow: hidden; }
    #__root { min-height: 100%; }
    .widget-container { position: relative; }
  `

  // 分割 script 标签避免 Vue 编译器误解析
  const scriptClose = '</scr' + 'ipt>'

  return `<!DOCTYPE html>
<html class="${isDark ? 'dark' : 'light'}">
<head>
  <meta http-equiv="Content-Security-Policy" content="
    default-src 'none';
    script-src 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com;
    style-src 'unsafe-inline';
    img-src * data: blob:;
    connect-src 'none'
  ">
  <style>${styleBlock}</style>
</head>
<body>
  <div id="__root" data-testid="widget-root"></div>
  <script>
    (function() {
      let heightLocked = false;

      // 监听父窗口消息
      window.addEventListener('message', function(e) {
        switch(e.data.type) {
          case 'widget:update':
            document.getElementById('__root').innerHTML = e.data.html;
            break;
          case 'widget:finalize':
            heightLocked = true;
            finalizeHtml(e.data.html);
            setTimeout(() => { heightLocked = false; }, 400);
            break;
          case 'widget:theme':
            applyTheme(e.data.vars, e.data.isDark);
            break;
        }
      });

      // 高度同步
      new ResizeObserver(function() {
        const root = document.getElementById('__root');
        const h = root.getBoundingClientRect().height;
        const heightToReport = heightLocked ? Math.max(parent._lastHeight || 0, h) : h;
        parent._lastHeight = heightToReport;
        parent.postMessage({ type: 'widget:resize', height: heightToReport }, '*');
      }).observe(document.getElementById('__root'));

      // 链接拦截
      document.addEventListener('click', function(e) {
        const a = e.target.closest('a[href]');
        if (a && a.href.charAt(0) !== '#') {
          e.preventDefault();
          parent.postMessage({ type: 'widget:link', href: a.href }, '*');
        }
      });

      // 通知父窗口准备就绪
      parent.postMessage({ type: 'widget:ready' }, '*');

      function finalizeHtml(html) {
        const root = document.getElementById('__root');

        // 创建带 data-testid 的容器
        const container = document.createElement('div');
        container.className = 'widget-container';
        container.setAttribute('data-testid', 'widget-content');
        container.innerHTML = html;

        root.innerHTML = '';
        root.appendChild(container);

        // 提取并执行脚本
        const scripts = container.querySelectorAll('script');
        const cdnScripts = [];
        const inlineScripts = [];

        scripts.forEach(function(s) {
          if (s.src) {
            cdnScripts.push({ src: s.src });
          } else if (s.textContent) {
            inlineScripts.push({ text: s.textContent });
          }
          s.remove();
        });

        function appendInline() {
          inlineScripts.forEach(function(s) {
            const n = document.createElement('script');
            n.textContent = s.text;
            n.setAttribute('data-testid', 'widget-inline-script');
            container.appendChild(n);
          });
        }

        if (cdnScripts.length === 0) {
          appendInline();
        } else {
          let pending = cdnScripts.length;
          function onCdnDone() {
            pending--;
            if (pending <= 0) appendInline();
          }
          cdnScripts.forEach(function(s) {
            const n = document.createElement('script');
            n.src = s.src;
            n.onload = onCdnDone;
            n.onerror = onCdnDone;
            n.setAttribute('data-testid', 'widget-cdn-script');
            container.appendChild(n);
          });
        }
      }

      function applyTheme(vars, isDark) {
        document.documentElement.className = isDark ? 'dark' : 'light';
      }
    })();
  ${scriptClose}
</body>
</html>`
}

const srcdoc = computed(() => buildReceiverSrcdoc(false))

// 流式更新 - 立即执行以支持初始空内容渲染
watch(() => [props.widgetCode, props.isStreaming, iframeReady.value], () => {
  if (props.isStreaming && iframeReady.value) {
    let sanitized = sanitizeForStreaming(props.widgetCode)

    // 空内容时显示加载提示
    if (!sanitized.trim()) {
      sanitized = '<div style="padding: 20px; text-align: center; color: #909399;">正在生成组件...</div>'
    }

    iframeRef.value?.contentWindow?.postMessage(
      { type: 'widget:update', html: sanitized },
      '*'
    )
  }
}, { immediate: true })

// 最终渲染
watch(() => props.isStreaming, (isStreaming, wasStreaming) => {
  if (!isStreaming && wasStreaming && iframeReady.value) {
    const sanitized = sanitizeForIframe(props.widgetCode)
    heightLocked.value = true
    iframeRef.value?.contentWindow?.postMessage(
      { type: 'widget:finalize', html: sanitized },
      '*'
    )
    setTimeout(() => { heightLocked.value = false }, 400)
  }
})

// 处理来自 iframe 的消息
const handleIframeMessage = (event: MessageEvent) => {
  switch (event.data.type) {
    case 'widget:ready':
      iframeReady.value = true
      emit('ready')

      // 如果不是流式状态，立即渲染最终内容
      if (!props.isStreaming) {
        const sanitized = sanitizeForIframe(props.widgetCode)
        iframeRef.value?.contentWindow?.postMessage(
          { type: 'widget:finalize', html: sanitized },
          '*'
        )
      }
      break
    case 'widget:resize':
      // 向上取整 + 2px 余量，避免小数精度导致滚动条
      iframeHeight.value = Math.ceil(event.data.height) + 2
      emit('resize', event.data.height)
      break
    case 'widget:link':
      emit('link', event.data.href)
      break
  }
}

// 立即注册消息监听（不等 onMounted，避免错过 iframe 的 widget:ready）
window.addEventListener('message', handleIframeMessage)

onUnmounted(() => {
  window.removeEventListener('message', handleIframeMessage)
})
</script>

<template>
  <div
    class="widget-renderer"
    :style="{ minHeight: `${iframeHeight}px` }"
    :data-testid="`widget-renderer-${title}`"
  >
    <iframe
      ref="iframeRef"
      :srcdoc="srcdoc"
      sandbox="allow-scripts allow-same-origin"
      class="widget-iframe"
      :style="{ height: `${iframeHeight}px` }"
      data-testid="widget-iframe"
    />
  </div>
</template>

<style scoped>
.widget-renderer {
  width: 100%;
  min-height: 50px;
}

.widget-iframe {
  width: 100%;
  border: none;
  display: block;
}
</style>

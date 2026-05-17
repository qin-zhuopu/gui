<script setup lang="ts">
import WidgetRenderer from '../../WidgetRenderer.vue'

interface Props {
  widgetCode: string
  isStreaming?: boolean
}

withDefaults(defineProps<Props>(), {
  isStreaming: false,
})
</script>

<template>
  <div class="generative-tab" data-testid="generative-tab">
    <WidgetRenderer
      :widget-code="widgetCode"
      :is-streaming="isStreaming"
      data-testid="tab-widget-renderer"
    />
  </div>
</template>

<style scoped>
.generative-tab {
  padding: 8px 0;
}
</style>

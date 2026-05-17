<template>
  <div class="typing-indicator" data-testid="typing-indicator">
    <span class="dot" data-testid="dot-1" />
    <span class="dot" data-testid="dot-2" />
    <span class="dot" data-testid="dot-3" />
  </div>
</template>

<style scoped>
.typing-indicator {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 0;
}
.dot {
  width: 4px;
  height: 4px;
  background: #e8600a;
  border-radius: 50%;
  animation: bounce 0.6s infinite alternate;
}
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }

@keyframes bounce {
  to {
    opacity: 0.3;
    transform: translateY(-2px);
  }
}
</style>

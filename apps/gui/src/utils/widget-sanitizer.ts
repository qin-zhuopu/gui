/**
 * 流式预览时的 HTML 清理
 * 剥离所有危险内容：危险标签、事件处理器、脚本
 */
export function sanitizeForStreaming(html: string): string {
  return html
    // 移除危险标签（自闭合）
    .replace(/<(iframe|object|embed|meta|link|base|form)\b[^>]*\/?>/gi, '')
    // 移除危险标签（闭合对）
    .replace(/<(iframe|object|embed|meta|link|base|form)[\s>][\s\S]*?<\/\1>/gi, '')
    // 移除所有事件处理器
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']*)/gi, '')
    // 移除 script 标签（闭合对）
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    // 移除 script 标签（自闭合）
    .replace(/<script\b[^>]*\/?>/gi, '')
    // 移除 javascript:/data: URL
    .replace(/(href|src)\s*=\s*["']?(javascript:|data:)/gi, '$1=""')
}

/**
 * 最终渲染时的 HTML 清理
 * 仅移除嵌套/逃逸的危险标签，保留 script 和事件处理器（在 sandbox 内安全）
 */
export function sanitizeForIframe(html: string): string {
  return html
    // 移除危险标签（自闭合）
    .replace(/<(iframe|object|embed|meta|link|base|form)\b[^>]*\/?>/gi, '')
    // 移除危险标签（闭合对）
    .replace(/<(iframe|object|embed|meta|link|base|form)[\s>][\s\S]*?<\/\1>/gi, '')
}

/**
 * 截断未闭合的 script 标签
 */
export function truncateUnclosedScript(html: string): string {
  const lastScript = html.lastIndexOf('<script')
  if (lastScript === -1) {
    return html
  }

  const afterScript = html.slice(lastScript)

  // 检查是否有闭合的 script 标签
  if (!/<script[\s\S]*?<\/script>/i.test(afterScript)) {
    return html.slice(0, lastScript).trim()
  }

  return html
}

/**
 * 清理 HTML 中的特殊字符
 */
export function escapeHtml(html: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  }
  return html.replace(/[&<>"']/g, (m) => map[m])
}

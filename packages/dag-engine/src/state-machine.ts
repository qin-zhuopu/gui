/**
 * 通用状态机转换
 *
 * transitions 格式: { 当前状态: { 事件: 目标状态 } }
 * 合法转换 → 返回目标状态
 * 非法转换 → throw
 */

export function transition(
  transitions: Record<string, Record<string, string>>,
  fromState: string,
  event: string,
): string {
  const stateTransitions = transitions[fromState]
  if (!stateTransitions || !(event in stateTransitions)) {
    throw new Error(`Illegal transition: ${fromState} -> (${event})`)
  }
  return stateTransitions[event]
}

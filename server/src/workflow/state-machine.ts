import type { NodeState, TransitionEvent } from './types'
import { isValidTransition } from './types'

const NEXT_STATE: Record<TransitionEvent, NodeState> = {
  auto_complete: 'dn',
  need_human: 'pending_human',
  approve: 'dn',
  skip: 'skip',
  retry: 'wt',
}

/** 执行状态转换。非法转换抛错。 */
export function transition(from: NodeState, event: TransitionEvent): NodeState {
  if (!isValidTransition(from, event)) {
    throw new Error(`非法状态转换: ${from} → (${event})`)
  }
  return NEXT_STATE[event]
}

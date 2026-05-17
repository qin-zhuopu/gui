/**
 * 状态机单元测试
 *
 * 测试目标：transition() 函数
 * - 合法转换 → 返回目标状态
 * - 非法转换 → throw
 */

// 这些类型和函数尚未实现，测试先定义 API 期望

describe('state-machine', () => {
  let transition: (transitions: Record<string, Record<string, string>>, fromState: string, event: string) => string

  beforeAll(async () => {
    const mod = await import('../state-machine')
    transition = mod.transition
  })

  const transitions: Record<string, Record<string, string>> = {
    wt: { auto_complete: 'dn', need_human: 'pending_human' },
    pending_human: { approve: 'dn', skip: 'skip', retry: 'wt' },
  }

  it('wt → dn (auto_complete)', () => {
    expect(transition(transitions, 'wt', 'auto_complete')).toBe('dn')
  })

  it('wt → pending_human (need_human)', () => {
    expect(transition(transitions, 'wt', 'need_human')).toBe('pending_human')
  })

  it('pending_human → dn (approve)', () => {
    expect(transition(transitions, 'pending_human', 'approve')).toBe('dn')
  })

  it('pending_human → skip (skip)', () => {
    expect(transition(transitions, 'pending_human', 'skip')).toBe('skip')
  })

  it('pending_human → wt (retry)', () => {
    expect(transition(transitions, 'pending_human', 'retry')).toBe('wt')
  })

  it('dn 无出边 → throw', () => {
    expect(() => transition(transitions, 'dn', 'approve')).toThrow()
  })

  it('skip 无出边 → throw', () => {
    expect(() => transition(transitions, 'skip', 'retry')).toThrow()
  })

  it('未知事件 → throw', () => {
    expect(() => transition(transitions, 'wt', 'unknown_event')).toThrow()
  })

  it('未知状态 → throw', () => {
    expect(() => transition(transitions, 'unknown_state', 'approve')).toThrow()
  })

  it('自定义状态机：idle→running→done', () => {
    const custom: Record<string, Record<string, string>> = {
      idle: { start: 'running' },
      running: { finish: 'done', fail: 'error' },
      error: { retry: 'running' },
    }
    expect(transition(custom, 'idle', 'start')).toBe('running')
    expect(transition(custom, 'running', 'fail')).toBe('error')
    expect(transition(custom, 'error', 'retry')).toBe('running')
    expect(() => transition(custom, 'done', 'start')).toThrow()
  })
})

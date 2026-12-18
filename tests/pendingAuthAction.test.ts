import { describe, expect, it, vi } from 'vitest'
import { createPendingAuthAction } from '../src/lib/pendingAuthAction'

describe('createPendingAuthAction', () => {
  it('runs the held action with the signed-in user', async () => {
    const pending = createPendingAuthAction<string>()
    const action = vi.fn()
    pending.set(action)

    await pending.flush('user-1')

    expect(action).toHaveBeenCalledWith('user-1')
  })

  it('runs the action only once', async () => {
    const pending = createPendingAuthAction<string>()
    const action = vi.fn()
    pending.set(action)

    await pending.flush('user-1')
    await pending.flush('user-1')

    expect(action).toHaveBeenCalledTimes(1)
    expect(pending.has()).toBe(false)
  })

  it('waits for an async action, so callers can order work after it', async () => {
    const pending = createPendingAuthAction<string>()
    const order: string[] = []
    pending.set(async () => {
      await Promise.resolve()
      order.push('action')
    })

    await pending.flush('user-1')
    order.push('after flush')

    expect(order).toEqual(['action', 'after flush'])
  })

  it('drops the action when cleared (user dismissed sign-in)', async () => {
    const pending = createPendingAuthAction<string>()
    const action = vi.fn()
    pending.set(action)

    pending.clear()
    await pending.flush('user-1')

    expect(action).not.toHaveBeenCalled()
  })

  it('keeps only the latest action', async () => {
    const pending = createPendingAuthAction<string>()
    const first = vi.fn()
    const second = vi.fn()
    pending.set(first)
    pending.set(second)

    await pending.flush('user-1')

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledOnce()
  })

  it('does not throw when the action fails, so sign-in still completes', async () => {
    const pending = createPendingAuthAction<string>()
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    pending.set(() => Promise.reject(new Error('save failed')))

    await expect(pending.flush('user-1')).resolves.toBeUndefined()
    spy.mockRestore()
  })

  it('does nothing when no action is held', async () => {
    const pending = createPendingAuthAction<string>()
    await expect(pending.flush('user-1')).resolves.toBeUndefined()
  })
})

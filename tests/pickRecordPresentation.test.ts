import { describe, expect, it } from 'vitest'
import {
  barHeight,
  formatRate,
  formatRecord,
  verdict,
  weekLabel,
} from '../src/components/PickRecord/presentation'

const scope = (you: [number, number], model: [number, number]) => ({
  you: { wins: you[0], losses: you[1] },
  model: { wins: model[0], losses: model[1] },
  against: { wins: 0, losses: 0 },
})

describe('pick record presentation', () => {
  it('formats rates and records', () => {
    expect(formatRate({ wins: 104, losses: 76 })).toBe('57.8%')
    expect(formatRate({ wins: 0, losses: 0 })).toBe('–')
    expect(formatRecord({ wins: 104, losses: 76 })).toBe('104–76')
  })

  it('says how far ahead or behind the model you are', () => {
    expect(verdict(scope([104, 76], [100, 80]))).toEqual({
      tone: 'ahead',
      text: 'You’re 2.2 pts ahead of the model',
    })
    expect(verdict(scope([5, 5], [6, 4]))).toEqual({
      tone: 'behind',
      text: 'You’re 10.0 pts behind the model',
    })
  })

  it('reads a difference that rounds to zero as level', () => {
    expect(verdict(scope([5, 5], [5, 5])).tone).toBe('level')
  })

  it('has no verdict without scored picks', () => {
    expect(verdict(scope([0, 0], [0, 0])).tone).toBe('none')
  })

  it('labels weeks and sizes bars', () => {
    expect(weekLabel('2026-10-05')).toBe('Oct 5')
    expect(barHeight(0.634)).toBe(63)
    expect(barHeight(null)).toBe(0)
  })
})

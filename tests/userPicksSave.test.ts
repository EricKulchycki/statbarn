import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { saveWithRetry } from '../src/data/userPicks'
import {
  Pick,
  UserPicksModel,
  UserPicksDocument,
} from '../src/models/userPicks'

type NewPick = Omit<Pick, 'createdAt' | 'updatedAt'>

const pick = (gameId: number, pickedTeam: string): NewPick => ({
  gameId,
  gameDate: new Date('2025-01-15'),
  season: 20252026,
  pickedTeam,
  homeTeam: 'TOR',
  awayTeam: 'BOS',
})

// TOR wins game 1, with no Statbarn prediction (1 point if picked)
const torWinsGame1 = new Map([[1, { winner: 'TOR', statbarnPick: null }]])

const load = async (uid: string) =>
  (await UserPicksModel.findOne({ firebaseUid: uid })) as UserPicksDocument

// A user with one pending pick on game 1
async function seedUser(uid: string) {
  const doc = new UserPicksModel({ firebaseUid: uid })
  doc.addPick(pick(1, 'TOR'))
  await doc.save()
}

describe('saveWithRetry', () => {
  let mongod: MongoMemoryServer

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    await UserPicksModel.init()
    // First run on a machine downloads the mongod binary (~160MB)
  }, 120_000)

  afterAll(async () => {
    await mongoose.disconnect()
    await mongod.stop()
  })

  beforeEach(async () => {
    await UserPicksModel.deleteMany({})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('settles after a pick is added mid-run, keeping the new pick', async () => {
    await seedUser('u1')
    const settleRun = await load('u1')

    const user = await load('u1')
    user.addPick(pick(2, 'EDM'))
    await user.save()

    const settled = await saveWithRetry(settleRun, (doc) =>
      doc.settle(torWinsGame1)
    )

    const stored = await load('u1')
    expect(settled).toHaveLength(1)
    expect(stored.picks.map((p) => p.gameId)).toEqual([1, 2])
    expect(stored.picks[0].isCorrect).toBe(true)
    expect(stored.picks[1].isCorrect).toBeUndefined()
    expect(stored.totalPicks).toBe(2)
    expect(stored.totalPoints).toBe(1)
  })

  it("saves a user's pick after a settle lands mid-request, keeping the settle", async () => {
    await seedUser('u2')
    const userRequest = await load('u2')

    const settleRun = await load('u2')
    settleRun.settle(torWinsGame1)
    await settleRun.save()

    await saveWithRetry(userRequest, (doc) => doc.addPick(pick(2, 'EDM')))

    const stored = await load('u2')
    expect(stored.picks.map((p) => p.gameId)).toEqual([1, 2])
    expect(stored.picks[0].isCorrect).toBe(true)
    expect(stored.correctPicks).toBe(1)
  })

  it('counts a pick once when two settle runs overlap', async () => {
    await seedUser('u3')
    const first = await load('u3')
    const second = await load('u3')

    await saveWithRetry(first, (doc) => doc.settle(torWinsGame1))
    const settledAgain = await saveWithRetry(second, (doc) =>
      doc.settle(torWinsGame1)
    )

    const stored = await load('u3')
    // The retry sees the pick already settled, so there's nothing to redo
    expect(settledAgain).toHaveLength(0)
    expect(stored.correctPicks).toBe(1)
    expect(stored.totalPoints).toBe(1)
  })

  it('re-runs checks in the change against the fresh copy', async () => {
    await seedUser('u4')
    const deleteRequest = await load('u4')

    // Another request removes the pick first
    const other = await load('u4')
    other.picks = other.picks.filter((p) => p.gameId !== 1)
    other.refreshStats()
    await other.save()

    await expect(
      saveWithRetry(deleteRequest, (doc) => {
        if (!doc.picks.some((p) => p.gameId === 1)) {
          throw new Error('Pick not found')
        }
        doc.picks = doc.picks.filter((p) => p.gameId !== 1)
      })
    ).rejects.toThrow('Pick not found')
  })

  it('does not save when the change modifies nothing', async () => {
    await seedUser('u5')
    const doc = await load('u5')
    const save = vi.spyOn(doc, 'save')

    const settled = await saveWithRetry(doc, (d) => d.settle(new Map()))

    expect(settled).toHaveLength(0)
    expect(save).not.toHaveBeenCalled()
  })

  it('does not retry errors other than version conflicts', async () => {
    await seedUser('u6')
    const doc = await load('u6')
    const save = vi
      .spyOn(UserPicksModel.prototype, 'save')
      .mockRejectedValue(new Error('connection lost'))

    await expect(
      saveWithRetry(doc, (d) => d.addPick(pick(2, 'EDM')))
    ).rejects.toThrow('connection lost')
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('gives up after 3 attempts on repeated conflicts', async () => {
    await seedUser('u7')
    const doc = await load('u7')
    const save = vi
      .spyOn(UserPicksModel.prototype, 'save')
      .mockRejectedValue(new mongoose.Error.VersionError(doc, 0, []))

    await expect(
      saveWithRetry(doc, (d) => d.addPick(pick(2, 'EDM')))
    ).rejects.toBeInstanceOf(mongoose.Error.VersionError)
    expect(save).toHaveBeenCalledTimes(3)
  })
})

import { GameResult, settlePicks, summarizePicks } from '@/lib/pickScoring'
import { getCurrentNHLSeason } from '@/utils/currentSeason'
import mongoose, { Document, Model, Schema } from 'mongoose'

// Individual pick subdocument
export interface Pick {
  gameId: number
  gameDate: Date
  season: number
  pickedTeam: string
  pickedAt?: Date
  confidence?: number
  homeTeam: string
  awayTeam: string
  isCorrect?: boolean
  actualWinner?: string
  points?: number
  // Right where Statbarn picked the other team
  beatStatbarn?: boolean
  createdAt: Date
  updatedAt: Date
}

export interface PickDocument extends Pick, Document {}

// Season stats subdocument
export interface SeasonStats {
  season: number
  picks: number
  correct: number
  accuracy: number
  points: number
}

export interface SeasonStatsDocument extends SeasonStats, Document {}

// Main UserPicks document
export interface UserPicks {
  firebaseUid: string
  totalPicks: number
  correctPicks: number
  accuracy: number
  currentStreak: number
  longestStreak: number
  totalPoints: number
  rank?: number
  beatStatbarnCount: number
  seasonStats: SeasonStats[]
  picks: Pick[]
  updatedAt: Date
}

export interface UserPicksDocument extends UserPicks, Document {
  addPick(pickData: Omit<Pick, 'createdAt' | 'updatedAt'>): this
  // Settles pending picks that have a result; returns the ones settled
  settle(results: Map<number, GameResult>): Pick[]
  refreshStats(): this
  getPendingPicks(): Pick[]
  getRecentPicks(limit?: number): Pick[]
}

// Pick subdocument schema
const pickSchema = new Schema(
  {
    gameId: { type: Number, required: true },
    gameDate: { type: Date, required: true },
    season: { type: Number, required: true },
    pickedTeam: { type: String, required: true },
    pickedAt: { type: Date, required: true, default: Date.now },
    confidence: { type: Number, min: 1, max: 5 },
    homeTeam: { type: String, required: true },
    awayTeam: { type: String, required: true },
    isCorrect: { type: Boolean },
    actualWinner: { type: String },
    points: { type: Number, default: 0 },
    beatStatbarn: { type: Boolean },
  },
  {
    timestamps: true,
  }
)

// Season stats subdocument schema
const seasonStatsSchema = new Schema(
  {
    season: { type: Number, required: true },
    picks: { type: Number, default: 0 },
    correct: { type: Number, default: 0 },
    accuracy: { type: Number, default: 0 },
    points: { type: Number, default: 0 },
  },
  { _id: false }
)

// Main UserPicks schema
const userPicksSchema = new Schema(
  {
    firebaseUid: { type: String, required: true, unique: true, index: true },
    totalPicks: { type: Number, default: 0 },
    correctPicks: { type: Number, default: 0 },
    accuracy: { type: Number, default: 0 },
    currentStreak: { type: Number, default: 0 },
    longestStreak: { type: Number, default: 0 },
    totalPoints: { type: Number, default: 0 },
    rank: { type: Number },
    beatStatbarnCount: { type: Number, default: 0 },
    seasonStats: [seasonStatsSchema],
    picks: [pickSchema],
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    collection: 'userpicks',
  }
)

userPicksSchema.index({ totalPoints: -1 }) // For leaderboard
userPicksSchema.index({ 'picks.gameId': 1 }) // For finding picks by game
userPicksSchema.index({ 'picks.gameDate': -1 }) // For recent picks
userPicksSchema.index({ accuracy: -1 }) // For sorting by accuracy

userPicksSchema.virtual('currentSeasonPicks').get(function () {
  const currentSeason = Number(getCurrentNHLSeason())
  return this.picks.filter((pick) => pick.season === currentSeason)
})

userPicksSchema.methods.addPick = function (
  pickData: Omit<Pick, 'createdAt' | 'updatedAt'>
) {
  const existing = this.picks.find((p: Pick) => p.gameId === pickData.gameId)

  if (existing) {
    // Assign onto the subdocument; spreading it would copy Mongoose internals
    existing.set({ ...pickData, pickedAt: new Date() })
  } else {
    this.picks.push({ ...pickData, pickedAt: new Date() })
  }

  return this.refreshStats()
}

userPicksSchema.methods.settle = function (results: Map<number, GameResult>) {
  const settled = settlePicks(this.picks as Pick[], results)
  if (settled.length > 0) {
    this.markModified('picks')
    this.refreshStats()
  }
  return settled
}

// Recomputes every total from the picks themselves
userPicksSchema.methods.refreshStats = function () {
  const summary = summarizePicks(this.picks as Pick[])
  this.set(summary)
  this.markModified('seasonStats')
  return this
}

// Method to get pending picks
userPicksSchema.methods.getPendingPicks = function () {
  return this.picks.filter((pick: Pick) => pick.isCorrect === undefined)
}

// Method to get recent picks
userPicksSchema.methods.getRecentPicks = function (limit: number = 10) {
  return this.picks
    .sort((a: Pick, b: Pick) => b.gameDate.getTime() - a.gameDate.getTime())
    .slice(0, limit)
}

export const UserPicksModel: Model<UserPicksDocument> =
  mongoose.models.UserPicks ||
  mongoose.model<UserPicksDocument>('UserPicks', userPicksSchema)

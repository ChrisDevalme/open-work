import mongoose from 'mongoose'

const { Schema, model } = mongoose
const id = Schema.Types.ObjectId
const trackerFields = {
  id: { type: String, required: true },
  name: { type: String, required: true },
  target: { type: Number, required: true },
}
const tracker = new Schema(trackerFields, { _id: false })
const trackerProgress = new Schema({ ...trackerFields, value: Number }, { _id: false })
const goalItem = new Schema({ id: String, text: String, done: { type: Boolean, default: false } }, { _id: false })
const quarterReview = new Schema({
  accomplishments: String,
  openWork: String,
  nextQuarter: String,
}, { _id: false })
const member = new Schema({
  quarterGoals: { type: Map, of: [goalItem] },
  removedQuarterGoals: { type: Map, of: [String] },
  quarterReviews: { type: Map, of: quarterReview },
  wrapUps: { type: Map, of: new Schema({
    text: String, generatedAt: Date, claim: String, claimedAt: Date,
  }, { _id: false }) },
  leftAt: Date,
  membershipId: String,
  user: { type: id, ref: 'User', required: true },
  goal: { type: String, default: '' },
  goals: { type: [String], default: undefined },
  goalItems: { type: [new Schema({ id: String, text: String }, { _id: false })], default: undefined },
  metric: { type: String, default: '' },
  trackers: { type: [tracker], default: undefined },
}, { _id: false })
const invite = new Schema({
  digest: { type: String, required: true },
  expires: { type: Date, required: true },
}, { _id: false })

const account = new Schema({
  deletingAt: Date,
  sessionVersion: Number,
  passwordReset: { type: new Schema({ digest: String, expires: Date }, { _id: false }), select: false },
  name: { type: String, required: true },
  bio: { type: String, default: '' },
  avatar: { type: String, default: '' },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
})
account.index({ 'passwordReset.digest': 1 }, { sparse: true })
export const User = model('User', account)
export const Board = model('Board', new Schema({
  deletingAt: Date,
  name: { type: String, required: true },
  owner: { type: id, ref: 'User', required: true },
  members: [member],
  invites: { type: [invite], select: false },
  projects: [{
    name: { type: String, required: true },
    tasks: [{
      title: { type: String, required: true },
      notes: String,
      due: String,
      assignee: { type: id, ref: 'User' },
      status: { type: String, enum: ['todo', 'doing', 'done'], default: 'todo' },
    }],
  }],
  groupTasks: [{
    text: { type: String, required: true },
    done: Boolean,
    completedBy: { type: [id], default: undefined },
  }],
}, { timestamps: true }))

const entry = new Schema({
  board: { type: id, required: true },
  user: { type: id, required: true },
  week: { type: String, required: true },
  membershipId: String,
  commitments: [{
    _id: false, text: String, done: Boolean, goalId: String, goalText: String,
    repeatId: String, recurring: Boolean, repeatStarts: Boolean,
  }],
  stoppedRepeatIds: { type: [String], default: undefined },
  progress: String,
  blockers: String,
  help: { type: String, select: false },
  trackerProgress: { type: [trackerProgress], default: undefined },
  metricValue: Number,
  metricLabel: String,
}, { timestamps: true })
entry.index({ board: 1, user: 1, week: 1 }, { unique: true })
export const Entry = model('Entry', entry)

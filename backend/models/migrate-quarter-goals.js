import { Board } from './index.js'

export async function migrateQuarterGoals(quarter) {
  const legacyGoals = { $ifNull: ['$$member.goalItems', {
    $map: {
      input: { $ifNull: ['$$member.goals', { $cond: [{ $gt: ['$$member.goal', ''] }, ['$$member.goal'], []] }] },
      as: 'text',
      in: { text: '$$text', done: false },
    },
  }] }
  await Board.updateMany({
    members: { $elemMatch: { quarterGoals: { $exists: false }, $or: [
      { 'goalItems.0': { $exists: true } }, { 'goals.0': { $exists: true } }, { goal: { $gt: '' } },
    ] } },
  }, [{ $set: { members: { $map: { input: '$members', as: 'member', in: {
    $let: { vars: { goals: legacyGoals }, in: {
      $cond: [{ $and: [{ $eq: [{ $type: '$$member.quarterGoals' }, 'missing'] }, { $gt: [{ $size: '$$goals' }, 0] }] },
        { $mergeObjects: ['$$member', { quarterGoals: { [quarter]: {
          $map: { input: { $range: [0, { $size: '$$goals' }] }, as: 'index', in: {
            $let: { vars: { goal: { $arrayElemAt: ['$$goals', '$$index'] } }, in: {
              $mergeObjects: [{ id: { $concat: ['goal-', { $toString: '$$index' }] }, done: false }, '$$goal'],
            } },
          } },
        } } }] }, '$$member'],
    } },
  } } } } }], { updatePipeline: true, timestamps: false })
}

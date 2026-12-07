export function groupTaskProgress(board, task) {
  const participants = board.members.filter(member => member.role !== 'viewer' || member.user._id === board.owner)
  const completed = task.completedBy ?? (task.done ? participants.map(member => member.user._id) : [])
  const completedBy = new Set(completed.map(String))
  const checked = participants.filter(member => completedBy.has(member.user._id)).length
  return { participants, completedBy, checked, done: participants.length > 0 && checked === participants.length }
}

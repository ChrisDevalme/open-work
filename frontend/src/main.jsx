import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { daysBetween, goalsForQuarter, localDay, quarterDates, quarterOf, removedGoalIds, shiftDay } from '../../shared/quarter.js'
import { wrapUpIsOpen, wrapUpPeriod } from '../../shared/wrap-ups.js'
import { projectRecurringEntries } from '../../shared/recurring-tasks.js'
import { monthNames, YearCalendar } from './year-calendar.jsx'
import { Avatar, ProfileEditor } from './profile.jsx'
import { RemoveButton } from './remove-button.jsx'
import { AssignedProjectTasks, ProjectsPage } from './projects.jsx'
import { pages, WorkspaceNav } from './workspace-nav.jsx'
import './style.css'

const demoUser = { id: 'you', name: 'Alex' }
const demoBoard = {
  _id: 'demo', name: 'The Sunday Circle', owner: 'you',
  projects: [{ _id: 'sample-portfolio', name: 'Portfolio launch', tasks: [
    { _id: 'sample-demo', title: 'Record a short demo', assignee: 'you', status: 'todo' },
    { _id: 'sample-review', title: 'Review the project overview', assignee: 'jordan', status: 'doing' },
    { _id: 'sample-plan', title: 'Draft the project overview', assignee: 'you', status: 'done' },
  ] }],
  members: [
    { user: { _id: 'you', name: 'Alex' }, goal: 'Publish a portfolio project with a working demo.', trackers: [{ id: 'milestones', name: 'Milestones shipped', target: 3 }, { id: 'feedback', name: 'Feedback sessions', target: 2 }] },
    { user: { _id: 'jordan', name: 'Jordan' }, goal: 'Land interviews for product design roles.', trackers: [{ id: 'applications', name: 'Tailored applications', target: 4 }] },
    { user: { _id: 'casey', name: 'Casey' }, goal: 'Build a network in the data analytics field.', trackers: [{ id: 'conversations', name: 'Career conversations', target: 2 }] },
  ],
}
function monday() {
  const now = new Date()
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}
function shift(date, days) {
  const next = new Date(date + 'T00:00:00Z')
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}
const format = date => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(date))
const demo = {
  board: demoBoard,
  entries: [
    { user: 'you', week: monday(), commitments: [{ text: 'Write the project overview', done: true, goalId: 'goal-0' }, { text: 'Record a short demo', done: false, goalId: 'goal-0' }], progress: 'The overview is drafted and ready for a second read.', blockers: '', trackerProgress: demoBoard.members[0].trackers.map(tracker => ({ ...tracker, value: 1 })) },
    { user: 'jordan', week: monday(), commitments: [{ text: 'Tailor two applications', done: true, goalId: 'goal-0' }], progress: 'Applied to two teams with relevant roles.', trackerProgress: demoBoard.members[1].trackers.map(tracker => ({ ...tracker, value: 2 })) },
  ],
}
async function api(path, method = 'GET', body) {
  const response = await fetch('/api' + path, {
    method,
    ...(method !== 'GET' && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || 'The server could not complete the request.'), { status: response.status })
  return data
}
function useAction() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action) {
    setBusy(true)
    setError('')
    try { await action() } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return { error, busy, run }
}
function Notice({ error, status }) {
  return error ? <p className="error" role="alert">{error}</p> : status ? <p role="status">{status}</p> : null
}
function Auth({ onLogin, onDemo, onToggle, signup, passwordChanged }) {
  const [loginFailed, setLoginFailed] = useState(false)
  const [forgot, setForgot] = useState(false)
  const { error, busy, run } = useAction()
  if (forgot) return <PasswordResetRequest onBack={() => setForgot(false)} />
  return <main className="welcome">
    <section className="welcome-intro" aria-labelledby="welcome-title">
      <h1 id="welcome-title">Make progress. <span>Make it together.</span></h1>
      <p>Set quarterly goals, turn them into weekly tasks, and check in with your group on a private board.</p>
    </section>
    <section className="welcome-form" aria-labelledby="welcome-form-title">
      <h2 id="welcome-form-title">{signup ? 'Create an account' : 'Sign in to Open Work'}</h2>
      <p className="welcome-form-description">{signup ? 'Create a board or join your group.' : 'Pick up where you left off.'}</p>
      {passwordChanged && !signup && <p role="status">Password updated. Sign in with your new password.</p>}
      <form onSubmit={event => {
        event.preventDefault()
        if (busy) return
        const values = Object.fromEntries(new FormData(event.currentTarget))
        run(async () => {
          let profile
          try {
            profile = await api(signup ? '/register' : '/login', 'POST', values)
          } catch (err) {
            if (!signup) setLoginFailed(true)
            throw err
          }
          onLogin(profile)
        })
      }}>
        {signup && <label>Name<input name="name" maxLength="80" autoComplete="name" required /></label>}
        <label>Email<input name="email" type="email" maxLength="254" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" minLength={signup ? 6 : undefined} maxLength="128" autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
        <Notice error={error} />
        {loginFailed && <button type="button" className="text-button welcome-recovery" disabled={busy} onClick={() => setForgot(true)}>Forgot password?</button>}
        <button className="primary welcome-submit" disabled={busy}>
          {busy && <span className="welcome-spinner" aria-hidden="true" />}
          {busy ? (signup ? 'Creating account…' : 'Signing in…') : (signup ? 'Create account' : 'Sign in')}
        </button>
        <div className="welcome-pending" role="status">{busy ? 'The server may take a moment to wake up.' : ''}</div>
      </form>
      <div className="welcome-links">
        <p>{signup ? 'Already have an account?' : 'New to Open Work?'}{' '}
          <button className="text-button" onClick={onToggle} disabled={busy}>{signup ? 'Sign in' : 'Create an account'}</button>
        </p>
        <button className="welcome-demo-button" onClick={onDemo} disabled={busy}>Explore the live demo</button>
      </div>
    </section>
    <figure className="welcome-preview">
      <img src="/open-work-demo.jpg" width="1096" height="740" alt="The demo board overview showing three members’ goals, weekly tasks, and progress" />
      <figcaption>The Sunday Circle demo board</figcaption>
    </figure>
  </main>
}
function PasswordResetRequest({ onBack }) {
  const { error, busy, run } = useAction()
  const [sent, setSent] = useState(false)
  return <main className="narrow"><section className="panel">
    <h1>Reset password</h1>
    <form onSubmit={event => {
      event.preventDefault()
      const email = new FormData(event.currentTarget).get('email')
      run(async () => { await api('/password/forgot', 'POST', { email }); setSent(true) })
    }}>
      <label>Email<input name="email" type="email" maxLength="254" autoComplete="email" required /></label>
      <button className="primary" disabled={busy || sent}>Send reset link</button>
      <Notice error={error} status={sent ? 'If an account uses that email, you’ll receive a reset link.' : ''} />
    </form>
    <div className="actions"><button onClick={onBack}>Back to sign in</button></div>
  </section></main>
}
function NewPassword({ onBack, onSuccess }) {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  const { error, busy, run } = useAction()
  const validToken = token && /^[A-Za-z0-9_-]{43}$/.test(token)
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  return <main className="narrow"><section className="panel">
    <h1>Choose a new password</h1>
    {validToken ? <form onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const password = values.get('password')
      const confirmation = values.get('confirmation')
      run(async () => {
        if (password !== confirmation) throw new Error('The passwords must match.')
        await api('/password/reset', 'POST', { token, password })
        onSuccess()
      })
    }}>
      <label>New password<input type="password" name="password" autoComplete="new-password" minLength="6" maxLength="128" required /></label>
      <label>Confirm password<input type="password" name="confirmation" autoComplete="new-password" minLength="6" maxLength="128" required /></label>
      <button className="primary" disabled={busy}>Update password</button>
      <Notice error={error} />
    </form> : <p className="muted">Open a password reset link from your email or request a new one.</p>}
    <div className="actions"><button onClick={onBack}>Back to sign in</button></div>
  </section></main>
}
const roleLabels = { owner: 'Owner', contributor: 'Contributor' }
function boardRole(board, user) {
  return board.owner === user.id ? 'owner' : 'contributor'
}
function BoardForm({ title, label, name, maxLength, initialValue, action, submit, reset = false }) {
  const { error, busy, run } = useAction()
  const [status, setStatus] = useState('')
  return <form className="panel" onSubmit={event => {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    setStatus('')
    run(async () => {
      const message = await submit(values)
      if (reset) form.reset()
      setStatus(message)
    })
  }}>
    <h2>{title}</h2>
    <label>{label}<input name={name} defaultValue={initialValue} required maxLength={maxLength} /></label>
    <button className="primary" disabled={busy}>{action}</button>
    <Notice error={error} status={status} />
  </form>
}
function BoardRoster({ board, canRemove, removeMember }) {
  const removal = useAction()
  return <section className="panel members-list">
    <h2>Board members</h2>
    <ul>{board.members.map(({ user }) => {
      const role = boardRole(board, { id: user._id })
      return <li key={user._id}>
        <div className="roster-profile"><Avatar person={user} /><div><span>{user.name}</span>
          {user.bio && <p className="muted">{user.bio}</p>}</div></div>
        <div className="actions">
          <span className="role-badge">{roleLabels[role]}</span>
          {canRemove && role !== 'owner' && <button className="danger-button" disabled={removal.busy}
            aria-label={'Remove ' + user.name + ' from board'} onClick={() => {
              const message = 'Remove “' + user.name + '” from “' + board.name +
                '”? Their check-ins, goals, and recaps on this board will be deleted. They’ll need a new invitation to rejoin.'
              if (window.confirm(message)) removal.run(() => removeMember(board._id, user._id))
            }}>Remove</button>}
        </div>
      </li>
    })}</ul>
    <Notice error={removal.error} />
  </section>
}

function BoardManagement({ data, user, isDemo, boards, active, onSignIn, onNew, choose, onOpen, remove, rename, removeMember }) {
  const board = data?.board
  const role = board ? boardRole(board, user) : null
  const canManage = role === 'owner'
  const removal = useAction()
  return <>
    <section className="hero"><div>
      <h1>Boards</h1>
      <p className="page-description">Open your boards, create or join a board, and manage membership and invites.</p>
    </div></section>
    {isDemo ? <section className="panel board-signin">
      <h2>Private boards</h2><p className="muted">Sign in to create or join a private board and invite your group.</p>
      <button className="primary" onClick={onSignIn}>Sign in to manage boards</button>
    </section> : <div className="management-grid">
      <BoardForm title="Create a board" label="New board name" name="name" maxLength={80} action="Create board" reset
        submit={async values => { onNew(await api('/boards', 'POST', values)); return 'Board created.' }} />
      <BoardForm title="Join a board" label="Invitation code" name="code" maxLength={32} action="Join board" reset
        submit={async values => { onNew(await api('/boards/join', 'POST', values)); return 'Board joined.' }} />
    </div>}
    {!isDemo && boards.length > 0 && <section className="panel board-directory">
      <h2>Your boards</h2>
      <ul>{boards.map(item => <li key={item._id}>
        <div><strong>{item.name}</strong>{item._id === active && <span className="role-badge">Selected</span>}</div>
        <div className="actions">
          <button onClick={() => onOpen(item._id)} aria-label={'Open board: ' + item.name}>Open board</button>
          {item._id !== active && <button onClick={() => choose(item._id)} aria-label={'Manage board: ' + item.name}>Manage</button>}
        </div>
      </li>)}</ul>
    </section>}
    {board && <section className="board-management" key={board._id} aria-label="Selected board settings">
      <div className="section-title"><h2>{board.name}</h2><span className="role-badge">{isDemo ? 'Sample board' : roleLabels[role]}</span></div>
      <div className="management-grid">
        {canManage && <>
          <BoardForm title="Board name" label="Board name" name="name" maxLength={80} initialValue={board.name} action="Save board name"
            submit={async ({ name }) => { await rename(name); return 'Board name saved.' }} />
        </>}
        {!isDemo && role === 'owner' && <Invite boardId={board._id} />}
        <BoardRoster board={board} canRemove={!isDemo && canManage} removeMember={removeMember} />
      </div>
      {!isDemo && <section className="panel board-exit">
        <button className="danger-button" disabled={removal.busy} onClick={() => {
          const message = role === 'owner'
            ? 'Delete “' + board.name + '” for everyone? This permanently deletes the board and its check-ins.'
            : 'Leave “' + board.name + '”? Your check-ins on this board will be deleted and you’ll need a new invitation to rejoin.'
          if (window.confirm(message)) removal.run(() => remove(board._id, role === 'owner'))
        }}>{role === 'owner' ? 'Delete board' : 'Leave board'}</button>
        <Notice error={removal.error} />
      </section>}
    </section>}
  </>
}
function migrateDemo(data) {
  const quarter = quarterOf(localDay())
  return { ...data, board: { ...data.board, members: data.board.members.map(member => {
    if (member.quarterGoals) return member
    const goals = member.goalItems ?? (member.goals ?? (member.goal ? [member.goal] : []))
      .map((text, index) => ({ id: 'goal-' + index, text }))
    return { ...member, quarterGoals: { [quarter]: goals } }
  }) } }
}
const standaloneGroup = { id: null, text: 'Standalone tasks' }
function goalGroups(goals, tasks) {
  const groups = new Map(goals.map(goal => [goal.id, { ...goal, tasks: [] }]))
  tasks.forEach(task => {
    const id = task.goalId ?? null
    if (!groups.has(id)) {
      groups.set(id, { ...(id === null ? standaloneGroup : { id, text: task.goalText || 'Earlier goal', archived: true }), tasks: [] })
    }
    groups.get(id).tasks.push(task)
  })
  return [...groups.values()]
}
function memberTrackers(member) {
  return member.trackers ?? (member.metric ? [{ id: 'legacy', name: member.metric, target: 1 }] : [])
}
function savedTrackers(entry) {
  if (entry?.trackerProgress) return entry.trackerProgress
  if (entry?.metricLabel && entry.metricValue != null) {
    return [{ id: 'legacy', name: entry.metricLabel, value: entry.metricValue }]
  }
  return []
}
function weeklyTrackers(member, entry, week) {
  const saved = savedTrackers(entry)
  if (entry && week < monday()) return saved
  return memberTrackers(member).map(tracker => ({
    ...tracker, value: saved.find(item => item.id === tracker.id)?.value ?? 0,
  }))
}
function TrackerBar({ name, value, target }) {
  return <div className="tracker-bar">
    <div><span>{name}</span><strong>{value}{target != null && ' / ' + target}</strong></div>
    {target != null && <progress aria-label={name} value={Math.min(value, target)} max={target} />}
  </div>
}
function TrackerInput({ tracker, initialValue }) {
  const [value, setValue] = useState(initialValue)
  return <div className="tracker-input">
    <label>{tracker.name} completed<input name={'value-' + tracker.id} type="number" min="0" step="any"
      value={value} onChange={e => setValue(e.target.value)} /></label>
    <TrackerBar {...tracker} value={Number(value) || 0} />
  </div>
}
function GoalEditor({ member, quarter, save }) {
  const { error, busy, run } = useAction()
  const [goals, setGoals] = useState(() => goalsForQuarter(member, quarter))
  const [status, setStatus] = useState('')
  return <form className="panel update-form" onSubmit={e => {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    setStatus('')
    run(async () => {
      const goalItems = goals.map(({ id }) => ({
        id, text: values.get('goal-' + id).trim(), done: values.has('complete-goal-' + id),
      }))
      if (goalItems.some(goal => !goal.text)) throw new Error('Enter a description for each goal.')
      await save({ quarter, goals: goalItems })
      setStatus('Goals saved.')
    })
  }}>
    <h2 className="update-form-title">Your quarterly goals</h2>
    <p className="muted">Unfinished goals carry forward automatically. Remove a goal and save to stop carrying it forward.</p>
    <div className="goal-edit-list" role="group" aria-label="Quarterly goals">
      {goals.map(({ id, text, done }, index) => <div className="goal-edit" key={id}>
        <label><span className="goal-edit-title"><span className="goal-mark" aria-hidden="true" />Goal {index + 1}</span>
          <textarea name={'goal-' + id} defaultValue={text} maxLength="500" rows="2" required />
        </label>
        <label className="check"><input type="checkbox" name={'complete-goal-' + id} defaultChecked={done} /> Goal complete</label>
        <RemoveButton label={'Remove goal ' + (index + 1)}
          onClick={() => setGoals(items => items.filter(item => item.id !== id))} />
      </div>)}
    </div>
    <button type="button" className="update-add" onClick={() => setGoals(items => [...items, { id: crypto.randomUUID(), text: '' }])}>
      Add goal
    </button>
    <div className="update-save">
      <button className="primary" disabled={busy}>Save goals</button>
      <Notice error={error} status={status} />
    </div>
  </form>
}
function TrackerEditor({ member, save }) {
  const { error, busy, run } = useAction()
  const [trackers, setTrackers] = useState(() => memberTrackers(member))
  const [expanded, setExpanded] = useState(false)
  const [newTrackerId, setNewTrackerId] = useState(null)
  const [status, setStatus] = useState('')
  function addTracker() {
    const id = crypto.randomUUID()
    setExpanded(true)
    setNewTrackerId(id)
    setTrackers(items => [...items, { id, name: '', target: 1 }])
  }
  return <section className="weekly-tracker-setup" aria-labelledby="tracker-setup-title">
    <div className="weekly-toolbar">
      <div>
        <h3 id="tracker-setup-title">Metric setup</h3>
        <p className="muted">Set a name and weekly target once. Enter the selected week’s totals in your check-in above.</p>
      </div>
      <div className="actions">
        {trackers.length > 0 && <button type="button" aria-controls="tracker-settings-form" aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}>{expanded ? 'Hide settings' : 'Edit metric'}</button>}
        <button type="button" disabled={busy || trackers.length >= 20} onClick={addTracker}>+ Add metric</button>
      </div>
    </div>
    <form className="update-form" id="tracker-settings-form" hidden={!expanded} onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const settings = trackers.map(({ id }) => ({
        id, name: values.get('name-' + id).trim(), target: Number(values.get('target-' + id)),
      }))
      setStatus('')
      run(async () => {
        if (settings.some(tracker => !tracker.name || !Number.isFinite(tracker.target) || tracker.target <= 0)) {
          throw new Error('Enter a name and a positive target for each metric.')
        }
        await save(settings)
        setTrackers(settings)
        setStatus('Metrics saved.')
      })
    }}>
      <fieldset className="tracker-settings update-trackers">
        <legend>Metric names and targets</legend>
        {trackers.map((tracker, index) => <div className="tracker-settings-row" key={tracker.id}>
          <label>Metric {index + 1} name<input name={'name-' + tracker.id} defaultValue={tracker.name}
            autoFocus={tracker.id === newTrackerId} maxLength="80" placeholder="e.g. Applications sent" required /></label>
          <label>Weekly target<input name={'target-' + tracker.id} type="number" min="0" step="any"
            defaultValue={tracker.target} required /></label>
          <RemoveButton label={'Remove metric ' + (index + 1)}
            onClick={() => setTrackers(items => items.filter(item => item.id !== tracker.id))} />
        </div>)}
        <div className="actions">
          <button className="primary" disabled={busy}>Save metrics</button>
          <Notice error={error} status={status} />
        </div>
      </fieldset>
    </form>
  </section>
}
function CheckInEditor({ entry, member, quarter, trackers, save }) {
  const { error, busy, run } = useAction()
  const [status, setStatus] = useState('')
  const [tasks, setTasks] = useState(() => (entry?.commitments ?? []).map(task => ({ ...task, key: task.repeatId ?? crypto.randomUUID() })))
  const activeGoals = goalsForQuarter(member, quarter)
  const groups = goalGroups(activeGoals, tasks)
  const goalTaskGroups = groups.filter(group => group.id !== null)
  const standalone = groups.find(group => group.id === null) ?? { ...standaloneGroup, tasks: [] }

  function renderTaskGroup(group) {
    return <fieldset className={'tracker-settings update-tasks ' + (group.id === null ? 'update-standalone' : group.archived ? 'update-archived' : 'update-goal-tasks')}
      key={group.id ?? 'other'}>
      <legend>{group.id && !group.archived && <span className="goal-mark" aria-hidden="true" />}{group.text}</legend>
      {group.tasks.map((task, index) => <div className="task-edit" key={task.key}>
        <label>Task {index + 1}<input name={'task-' + task.key} defaultValue={task.text} maxLength="200" /></label>
        <label className="check"><input type="checkbox" name={'done-' + task.key} defaultChecked={task.done} /> Done</label>
        <RemoveButton label={'Remove task ' + (index + 1)}
          onClick={() => setTasks(items => items.filter(item => item.key !== task.key))} />
        {group.id && !group.archived && <label className="check repeat-task">
          <input type="checkbox" name={'repeat-' + task.key} defaultChecked={task.recurring} /> Repeat weekly
        </label>}
        {(group.id === null || group.archived) && activeGoals.length > 0 && <label className="task-goal">Assign to a goal
          <select name={'goal-for-' + task.key} defaultValue="">
            <option value="">Keep current grouping</option>
            {activeGoals.map(goal => <option key={goal.id} value={goal.id}>{goal.text}</option>)}
          </select>
        </label>}
      </div>)}
      {!group.archived && <button type="button" onClick={() => setTasks(items => [...items, {
        key: crypto.randomUUID(), goalId: group.id, goalText: group.id ? group.text : undefined, text: '', done: false,
      }])}>{group.id === null ? 'Add standalone task' : 'Add task'}</button>}
    </fieldset>
  }

  return <form className="update-form weekly-check-in" onSubmit={e => {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    const submitted = new Map(tasks.map(task => {
      const goalId = values.get('goal-for-' + task.key) || task.goalId || null
      const recurring = values.has('repeat-' + task.key)
      const repeatId = task.repeatId ?? (recurring ? task.key : undefined)
      const goalText = activeGoals.find(goal => goal.id === goalId)?.text ?? task.goalText
      return [task.key, {
        text: values.get('task-' + task.key).trim(), done: values.has('done-' + task.key), goalId, goalText,
        ...(repeatId && { repeatId, recurring }),
        ...(recurring && (task.repeatStarts || !task.recurring) && { repeatStarts: true }),
      }]
    }))
    const commitments = [...submitted.values()].filter(task => task.text)
    const kept = new Set(commitments.map(task => task.repeatId))
    const stoppedRepeatIds = [...new Set([
      ...(entry?.stoppedRepeatIds ?? []),
      ...(entry?.commitments ?? []).flatMap(task => task.repeatId && !kept.has(task.repeatId) ? [task.repeatId] : []),
    ])].filter(id => !kept.has(id))
    const trackerValues = trackers.map(({ id }) => ({ id, value: Number(values.get('value-' + id)) }))
    setStatus('')
    run(async () => {
      await save({
        commitments, stoppedRepeatIds, progress: values.get('progress'), blockers: values.get('blockers'),
        trackerValues,
      })
      setTasks(items => items.flatMap(item => {
        const saved = submitted.get(item.key)
        if (!saved) return [item]
        return saved.text ? [{ ...saved, key: item.key }] : []
      }))
      setStatus('Check-in saved.')
    })
  }}>
    <div className="weekly-toolbar weekly-check-in-header">
      <h2>Your weekly check-in</h2>
      <div className="actions">
        <Notice error={error} status={status} />
        <button className="primary" disabled={busy}>Save check-in</button>
      </div>
    </div>
    <div className="weekly-check-in-columns">
      <div className="weekly-goal-groups" role="group" aria-label="Goal-linked tasks">
        {goalTaskGroups.length > 0 ? goalTaskGroups.map(renderTaskGroup) : <p className="muted">No goals for this quarter.</p>}
      </div>
      <div className="weekly-check-in-side">
        {renderTaskGroup(standalone)}
        <div className="update-notes">
          <label className="member-update member-update-progress">
            <span className="update-note-title">Progress</span>
            <textarea name="progress" placeholder="What got done?" defaultValue={entry?.progress} maxLength="2000" rows="2" />
          </label>
          <label className="member-update member-update-blockers">
            <span className="update-note-title">Blockers</span>
            <textarea name="blockers" placeholder="What got in the way?" defaultValue={entry?.blockers} maxLength="2000" rows="2" />
          </label>
        </div>
      </div>
    </div>
    {trackers.length > 0 && <fieldset className="tracker-settings update-trackers">
      <legend>Weekly metrics</legend>
      {trackers.map(tracker => <TrackerInput key={tracker.id} tracker={tracker}
        initialValue={savedTrackers(entry).find(item => item.id === tracker.id)?.value ?? 0} />)}
    </fieldset>}
  </form>
}
function Invite({ boardId }) {
  const { error, busy, run } = useAction()
  const [invitation, setInvitation] = useState(null)
  return <form className="panel" onSubmit={event => {
    event.preventDefault()
    setInvitation(null)
    run(async () => setInvitation(await api('/boards/' + boardId + '/invites', 'POST')))
  }}>
    <h2>Invite someone</h2>
    <p className="muted">Invitees join as contributors and can update their own goals and check-ins.</p>
    <button className="primary" disabled={busy}>Generate invite</button>
    {invitation && <label>Contributor code · single use · expires in 7 days
      <input value={invitation.code} readOnly onFocus={event => event.target.select()} />
    </label>}
    <Notice error={error} />
  </form>
}
function CompletionOverview({ entries, members, week }) {
  const end = shift(week, 6)
  const quarterKey = quarterOf(week)
  const quarter = quarterDates(quarterKey)
  const month = end.slice(0, 7)
  const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(end))
  const periods = [
    { id: 'week', title: week === monday() ? 'This week' : 'Selected week',
      label: format(week) + ' – ' + format(end) + ', ' + end.slice(0, 4), includes: date => date === week },
    { id: 'month', title: 'Month overview', label: monthLabel, includes: date => shift(date, 6).startsWith(month) },
    { id: 'quarter', title: 'Quarter overview', label: quarterLabel(quarterKey) + ' · ' + format(quarter.start) + ' – ' + format(quarter.end),
      includes: date => quarterOf(date) === quarterKey },
  ]
  return <section className="completion-overview" id="task-completion" aria-labelledby="completion-title">
    <h2 id="completion-title">Task completion</h2>
    <p className="muted">Completed tasks out of all planned tasks. Months use the week ending date and quarters use the week starting date.</p>
    <div className="completion-periods">{periods.map(period => {
      const byMember = new Map(members.map(({ user }) => [user._id, { total: 0, done: 0 }]))
      for (const entry of entries) {
        const member = byMember.get(entry.user)
        if (!member || !period.includes(entry.week)) continue
        const total = entry.commitments.length
        const done = entry.commitments.filter(task => task.done).length
        member.total += total
        member.done += done
      }
      return <section className={period.id === 'week' ? 'panel completion-week' : 'panel'} key={period.id}>
        <h3>{period.title}</h3><p className="muted">{period.label}</p>
        {members.map(({ user }) => <CompletionBar key={user._id} name={user.name} counts={byMember.get(user._id)} />)}
      </section>
    })}</div>
  </section>
}
function CompletionBar({ name, counts: { total, done } }) {
  const percent = total ? Math.round(100 * done / total) : 0
  return <div className="tracker-bar">
    <div><span>{name}</span><span>{total ? <><strong>{percent}%</strong> · {done}/{total}</> : 'No tasks logged'}</span></div>
    {total > 0 && <progress aria-label={name + ' task completion'} value={done} max={total} />}
  </div>
}
function quarterLabel(key) {
  return key.slice(5) + ' ' + key.slice(0, 4)
}
function countdown(today, quarter) {
  const days = daysBetween(today, quarterDates(quarter).end)
  return days === 0 ? 'Last day of the quarter' : days + (days === 1 ? ' day left' : ' days left')
}
const reviewFields = {
  accomplishments: 'What did you accomplish?',
  openWork: 'What is still open?',
  nextQuarter: 'What will you focus on next quarter?',
}
function ReviewEditor({ notes, save }) {
  const { error, busy, run } = useAction()
  const [status, setStatus] = useState('')
  return <form className="panel" onSubmit={event => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setStatus('')
    run(async () => { await save(values); setStatus('Wrap-up saved.') })
  }}>
    <h2>Your quarter reflection</h2>
    {Object.entries(reviewFields).map(([field, label]) => <label key={field}>{label}
      <textarea name={field} defaultValue={notes?.[field]} maxLength="3000" rows="3" />
    </label>)}
    <button className="primary" disabled={busy}>Save wrap-up</button>
    <Notice error={error} status={status} />
  </form>
}
function summarizePeriod(member, logs, quarters) {
  const goals = quarters.flatMap(quarter => goalsForQuarter(member, quarter))
  const tasks = logs.flatMap(log => log.commitments.map(task => ({ ...task, week: log.week })))
  const trackers = new Map()
  for (const log of logs) {
    for (const item of savedTrackers(log)) {
      const previous = trackers.get(item.name) ?? { value: 0, target: 0 }
      trackers.set(item.name, { value: previous.value + item.value, target: previous.target + (item.target ?? 0) })
    }
  }
  return {
    member, logs: logs.filter(log => !log.recurringOnly), goals, tasks, trackers,
    review: quarters.length === 1 ? member.quarterReviews?.[quarters[0]] : undefined,
  }
}
function SummaryTotals({ summary: { tasks, goals, logs }, label }) {
  const completed = tasks.filter(task => task.done).length
  const completedGoals = goals.filter(goal => goal.done).length
  return <section className="stats quarter-stats" aria-label={label}>
    <div><strong>{tasks.length ? Math.round(completed / tasks.length * 100) + '%' : '—'}</strong>{completed} of {tasks.length} tasks completed</div>
    <div><strong>{completedGoals}<span> / {goals.length}</span></strong> Goals completed</div>
    <div><strong>{tasks.length - completed}</strong> Open tasks</div>
    <div><strong>{logs.length}</strong> Check-ins saved</div>
  </section>
}
function AIWrapUp({ period, recap, enabled, isDemo, generate }) {
  const { error, busy, run } = useAction()
  const dates = wrapUpPeriod(period)
  const annual = dates.annual
  const open = wrapUpIsOpen(dates, new Date().toISOString().slice(0, 10))
  const label = annual ? 'year' : 'quarter'
  const headingId = 'ai-wrap-up-' + period

  return <section className="panel ai-wrap-up" aria-labelledby={headingId}>
    <h3 id={headingId}>{annual ? 'End-of-year wrap-up' : 'AI quarter wrap-up'}</h3>
    {recap ? <>
      <p className="muted">Generated {format(recap.generatedAt)} · Only visible to you</p>
      <p className="ai-wrap-up-result">{recap.text}</p>
    </> : <>
      <p className="muted">{annual
        ? 'Look back across all four quarters. You can generate one year recap in December.'
        : 'Get a personal recap of your wins, open work, and what to try next.'}</p>
      {!open ? <p className="muted">{annual ? 'Generation is available in December of the selected year (UTC).'
        : 'Generation opens in the final week, starting ' + format(dates.opens) + '.'}</p>
        : isDemo || !enabled ? <p className="muted">{isDemo ? 'Sign in to generate a recap on your board.' : 'AI generation is not configured yet.'}</p>
        : <>
          <p className="muted">Generating sends excerpts from your goals, check-ins, and reflections to Cloudflare Workers AI. Only you can see the saved recap.</p>
          <button className="primary" disabled={busy} onClick={() => run(() => generate(period))}>
            {busy ? 'Generating recap…' : 'Generate ' + label + ' recap'}
          </button>
          <Notice error={error} status={busy ? 'Writing your recap…' : ''} />
        </>}
    </>}
  </section>
}

function QuarterSection({ quarter, personal, peers, today, expand, save, recap, enabled, isDemo, generate }) {
  const [expanded, setExpanded] = useState(expand)
  const dates = quarterDates(quarter)
  const ready = today >= dates.finalWeek
  const done = personal.tasks.filter(task => task.done).length
  const open = personal.tasks.length - done
  const questions = [
    personal.goals.some(goal => goal.done)
      ? 'Which completed goal could you build on next quarter, and what would the next milestone look like?'
      : 'Which goal would make the biggest difference if you moved it forward next quarter?',
    open
      ? 'Which open task is worth carrying over, and what is the smallest next step?'
      : 'What helped you follow through, and how could you repeat it?',
    'What is one skill, habit, or source of support that would make your next goal easier?',
  ]
  return <details className="panel quarter-section" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>
      <span className="quarter-section-title"><strong>{quarterLabel(quarter)}</strong>
        <span>{monthNames[(dates.number - 1) * 3]} – {monthNames[dates.number * 3 - 1]}</span></span>
      <span className="quarter-section-count">{personal.tasks.length ? done + ' / ' + personal.tasks.length + ' tasks done' : 'No tasks logged'}</span>
    </summary>
    {expanded && <div className="quarter-section-body">
      <SummaryTotals summary={personal} label={quarterLabel(quarter) + ' totals'} />
      <section className="panel quarter-member quarter-self" aria-label={quarterLabel(quarter) + ' personal progress'}>
        <h3>Your progress</h3>
        <QuarterDetails summary={personal} />
      </section>
      <div className="editors">
        {ready ? <ReviewEditor notes={personal.review} save={notes => save(quarter, notes)} />
          : <section className="panel"><h2>Quarter reflection</h2><p className="muted">Opens during the final week, starting {format(dates.finalWeek)}.</p></section>}
        <section className="panel reflection-prompts"><h2>Questions to consider</h2><ul>{questions.map(question => <li key={question}>{question}</li>)}</ul></section>
      </div>
      <AIWrapUp period={quarter} recap={recap} enabled={enabled} isDemo={isDemo} generate={generate} />
      {peers.length > 0 && <section className="quarter-peers" aria-label={quarterLabel(quarter) + ' member progress'}>
        <div className="section-title"><h3>Member progress</h3></div>
        <div className="members">{peers.map(summary => <article className="panel quarter-member" key={summary.member.user._id}>
          <div className="member"><Avatar person={summary.member.user} /><h4>{summary.member.user.name}</h4></div>
          <QuarterDetails summary={summary} />
        </article>)}</div>
      </section>}
    </div>}
  </details>
}
function YearSummary({ data, user, period, save, isDemo, generate }) {
  const { board } = data
  const entries = projectRecurringEntries(board.members, data.entries, monday())
  const today = localDay()
  const current = quarterOf(today)
  const currentYear = current.slice(0, 4)
  const initialQuarter = quarterDates(period) ? period : current
  const [year, setYear] = useState(initialQuarter.slice(0, 4))
  const [month, setMonth] = useState(() => initialQuarter === current
    ? today.slice(5, 7) : quarterDates(initialQuarter).end.slice(5, 7))
  const own = board.members.find(member => member.user._id === user.id)
  const personalEntries = entries.filter(entry => entry.user === user.id)
  const years = new Set([currentYear, year])
  for (let count = 1; count <= 4; count++) years.add(String(Number(currentYear) - count))
  for (const member of board.members) {
    for (const key of Object.keys(member.quarterGoals ?? {})) years.add(key.slice(0, 4))
    for (const key of Object.keys(member.quarterReviews ?? {})) years.add(key.slice(0, 4))
  }
  for (const entry of entries) years.add(entry.week.slice(0, 4))
  const quarters = [1, 2, 3, 4].map(number => year + '-Q' + number)
  const annual = summarizePeriod(own, personalEntries.filter(entry => entry.week.startsWith(year + '-')), quarters)
  const monthKey = year + '-' + month

  return <>
    <section className="hero"><div>
      <p className="eyebrow">{board.name}</p>
      <h1>Your year summary</h1>
      <p className="page-description">Review your year across all four quarters, revisit your reflections, or explore weekly progress one month at a time.</p>
    </div>
      <label>Year<select aria-label="Year" value={year} onChange={event => setYear(event.target.value)}>
        {[...years].sort().reverse().map(key => <option key={key} value={key}>{key}</option>)}
      </select></label>
    </section>
    <SummaryTotals summary={annual} label="Your year totals" />
    <AIWrapUp key={year} period={year} recap={data.wrapUps?.[year]} enabled={data.wrapUpsEnabled} isDemo={isDemo} generate={generate} />
    <section className="year-section" aria-labelledby="quarter-breakdown">
      <h2 id="quarter-breakdown">Quarter breakdown</h2>
      <div className="year-quarters">{quarters.map(quarter => {
        const logs = entries.filter(entry => quarterOf(entry.week) === quarter)
        const summaryFor = member => summarizePeriod(member, logs.filter(entry => entry.user === member.user._id), [quarter])
        return <QuarterSection key={quarter} quarter={quarter} personal={summaryFor(own)} today={today}
          peers={board.members.filter(member => member.user._id !== user.id).map(summaryFor)}
          expand={quarter === period} save={save} recap={data.wrapUps?.[quarter]}
          enabled={data.wrapUpsEnabled} isDemo={isDemo} generate={generate} />
      })}</div>
    </section>
    <section className="panel year-section" aria-labelledby="month-activity">
      <div className="week-bar"><h2 id="month-activity">Monthly activity</h2>
        <label>Month<select aria-label="Month" value={month} onChange={event => setMonth(event.target.value)}>
          {monthNames.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}
        </select></label>
      </div>
      <YearCalendar key={monthKey} month={monthKey} entries={personalEntries} today={today} />
    </section>
  </>
}
function QuarterDetails({ summary: { tasks, goals, logs, trackers, review } }) {
  return <>
      <CompletionBar name="Weekly tasks" counts={{ total: tasks.length, done: tasks.filter(task => task.done).length }} />
      <p className="muted">{logs.length} {logs.length === 1 ? 'check-in' : 'check-ins'}</p>
      {goals.length > 0 && <section><h4>Quarterly goals</h4><ul className="commitments">
        {goals.map(goal => <li key={goal.id}><span className={'task-status ' + (goal.done ? 'done' : 'open')}>
          {goal.done ? 'Done' : 'Open'}</span><span>{goal.text}</span></li>)}
      </ul></section>}
      {([['Accomplished tasks', true], ['Open tasks', false]]).map(([label, done]) => {
        const matching = tasks.filter(task => task.done === done)
        return matching.length > 0 && <section key={label}><h4>{label}</h4><ul className="quarter-task-list">
          {matching.map((task, index) => <li key={index}>{task.text}<span className="muted">Week of {format(task.week)}</span></li>)}
        </ul></section>
      })}
      {trackers.size > 0 && <section><h4>Tracker totals</h4>{[...trackers].map(([name, tally]) =>
        <TrackerBar key={name} name={name} value={tally.value} target={tally.target || undefined} />)}</section>}
      {review && <section><h4>Reflection</h4>{Object.entries(reviewFields).map(([field, label]) => review[field] &&
        <p className="note reflection-note" key={field}><strong>{label}</strong><span>{review[field]}</span></p>)}</section>}
  </>
}
function Dashboard({ data, user, isDemo, update, page, openPage }) {
  const { board, entries } = data
  const [week, setWeek] = useState(monday)
  const [editingQuarter, setEditingQuarter] = useState(() => quarterOf(localDay()))
  const refresh = useAction()
  const own = board.members.find(member => member.user._id === user.id)
  const trackers = memberTrackers(own)
  const today = localDay()
  const currentQuarter = quarterOf(today)
  const quarter = quarterOf(week)
  const role = boardRole(board, user)
  const weeklyPage = page === '/updates'
  const quarterlyPage = page === '/quarterly'
  const updatePage = weeklyPage || quarterlyPage
  const quarterOptions = new Set([
    currentQuarter, editingQuarter,
    quarterOf(shiftDay(quarterDates(currentQuarter).start, -1)),
    quarterOf(shiftDay(quarterDates(currentQuarter).end, 1)),
    ...Object.keys(own.quarterGoals ?? {}),
  ])
  const plannedEntries = projectRecurringEntries(board.members, entries, week > monday() ? week : monday())
  const thisWeek = plannedEntries.filter(entry => entry.week === week)
  const mine = thisWeek.find(entry => entry.user === user.id)
  const boardPath = '/boards/' + board._id

  async function saveGoal(values) {
    if (!isDemo) {
      await api(boardPath + '/goal', 'PUT', values)
      await update()
      return
    }
    update({ board: { ...board, members: board.members.map(member => member === own ? {
      ...member, quarterGoals: { ...member.quarterGoals, [values.quarter]: values.goals },
      removedQuarterGoals: { ...member.removedQuarterGoals, [values.quarter]: removedGoalIds(member, values.quarter, values.goals) },
    } : member) }, entries })
  }
  async function saveTrackerSettings(settings) {
    if (!isDemo) {
      await api(boardPath + '/trackers', 'PUT', { trackers: settings })
      await update()
      return
    }
    update({ board: { ...board, members: board.members.map(member => member === own ? { ...member, trackers: settings } : member) }, entries })
  }
  async function saveEntry(values) {
    if (!isDemo) {
      await api(boardPath + '/weeks/' + week, 'PUT', values)
      await update()
      return
    }
    const { trackerValues, ...notes } = values
    const trackerProgress = trackers.map(tracker => ({
      ...tracker, value: trackerValues.find(item => item.id === tracker.id)?.value ?? 0,
    }))
    const goals = new Map(goalsForQuarter(own, quarter).map(goal => [goal.id, goal.text]))
    const commitments = notes.commitments.map(task => ({ ...task, goalText: goals.get(task.goalId) ?? task.goalText }))
    update({ board, entries: [...entries.filter(entry => entry.user !== user.id || entry.week !== week), { ...notes, commitments, trackerProgress, user: user.id, week }] })
  }

  const wrapUpBanner = week === quarterDates(quarter).finalWeek && <section className="panel wrap-banner">
      <div><h2>{quarterLabel(quarter)} wrap-up</h2><p className="muted">Review what got done, what is still open, and what comes next.</p></div>
      <a href={'/year?period=' + quarter} onClick={event => openPage(event, '/year?period=' + quarter)}>Open quarter wrap-up</a>
    </section>

  return <>
    <section className="hero board-hero" id="board-overview">
      <div>
        <div className="board-context">
          <p className="eyebrow">{isDemo ? 'Sample board' : updatePage ? board.name : 'Private group board'}</p>
          {!isDemo && <span className="role-badge">{roleLabels[role]}</span>}
        </div>
        <h1>{weeklyPage ? 'Weekly updates' : quarterlyPage ? 'Quarterly updates' : board.name}</h1>
        <p className="page-description">{weeklyPage
          ? 'Turn quarterly goals into specific tasks for the week. Add standalone tasks, log your progress, and note anything blocking you.'
          : quarterlyPage
            ? 'Set what you want to accomplish this quarter and mark goals complete as you reach them. Plan the steps in Weekly updates.'
            : 'Your home base for seeing what everyone is focused on this week and tracking progress over time.'}</p>
      </div>
      {quarterlyPage ? <section className="hero-week" aria-label="Quarter selection">
        <p className="week-quarter"><strong>{quarterLabel(currentQuarter)}</strong><span> · {countdown(today, currentQuarter)}</span></p>
        <label>Quarter<select value={editingQuarter} onChange={event => setEditingQuarter(event.target.value)}>
          {[...quarterOptions].sort().reverse().map(key => <option key={key} value={key}>{quarterLabel(key)}</option>)}
        </select></label>
      </section> : <section className="hero-week" aria-label="Week selection">
        <p className="week-quarter"><strong>{quarterLabel(currentQuarter)}</strong><span> · {countdown(today, currentQuarter)}</span></p>
        <h2>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: weeklyPage ? 'numeric' : undefined, timeZone: 'UTC' })
          .formatRange(new Date(week), new Date(shift(week, 6)))}</h2>
        {quarter !== currentQuarter && <p className="muted">Selected week · {quarterLabel(quarter)}</p>}
        <div className="actions">
          <button onClick={() => setWeek(shift(week, -7))} aria-label="Previous week">←</button>
          <button onClick={() => setWeek(monday())}>This week</button>
          <button onClick={() => setWeek(shift(week, 7))} aria-label="Next week">→</button>
        </div>
      </section>}
    </section>
    {updatePage ? <>{weeklyPage && wrapUpBanner}{quarterlyPage ? <section className="quarterly-editor" aria-label="Quarterly updates">
      <GoalEditor key={editingQuarter} member={own} quarter={editingQuarter} save={saveGoal} />
    </section> : <section className="panel weekly-surface" aria-label="Weekly updates">
      <CheckInEditor key={week} entry={mine} member={own} quarter={quarter} trackers={trackers} save={saveEntry} />
      <TrackerEditor member={own} save={saveTrackerSettings} />
    </section>}</> : <>
    <div className="section-title overview-heading">
      <div>
        <h2>Group progress</h2>
        <p className="muted">See what each person is working on for the selected week, how their tasks connect to quarterly goals, and what’s in their way.</p>
      </div>
      {!isDemo && <button disabled={refresh.busy} onClick={() => refresh.run(update)}>Refresh progress</button>}
    </div>
    <Notice error={refresh.error} />
    <section className="members" id="group-progress" aria-label="Group progress">{board.members.map(member => {
      const entry = thisWeek.find(item => item.user === member.user._id)
      const groups = goalGroups(goalsForQuarter(member, quarter), entry?.commitments ?? [])
      const trackers = weeklyTrackers(member, entry, week)
      return <article className="panel group-member-card" key={member.user._id}>
        <div className="member"><Avatar person={member.user} /><h3>{member.user.name}</h3></div>
        <div className="member-goals" role="group" aria-label="Quarterly goals and weekly tasks">
          {!groups.length && <p className="muted">No goals set yet.</p>}
          {groups.map(group => <div className={group.id ? 'goal-group' : 'goal-group unassigned-tasks'} key={group.id ?? 'other'}>
            <div className="goal-header">
              <span className="goal-mark" aria-hidden="true" />
              <h4>{group.text}</h4>
              {group.done && <span className="task-status done">Complete</span>}
            </div>
            {group.tasks.length > 0 ? <ul className="goal-task-list" aria-label="Weekly tasks">{group.tasks.map((task, index) =>
              <li key={index}>
                <span className="goal-task-text"><span>{task.text}</span>
                  {task.recurring && <small className="task-repeats">Repeats weekly</small>}
                </span>
                <span className={task.done ? 'task-status done' : 'task-status open'}>{task.done ? 'Done' : 'Open'}</span>
              </li>)}</ul>
              : <p className="goal-empty muted">No tasks this week.</p>}
          </div>)}
        </div>
        {entry?.progress && <section className="member-update member-update-progress">
          <h4>Progress</h4><p>{entry.progress}</p>
        </section>}
        {entry?.blockers && <section className="member-update member-update-blockers">
          <h4>Blockers</h4><p>{entry.blockers}</p>
        </section>}
        {trackers.length > 0 && <section className="member-trackers">
          <h4>Trackers</h4>
          {trackers.map(item => <TrackerBar key={item.id} {...item} />)}
        </section>}
      </article>
    })}</section>
    <AssignedProjectTasks board={board} user={user} openPage={openPage} />
    {wrapUpBanner}
    <CompletionOverview entries={plannedEntries} members={board.members} week={week} />
    </>}
  </>
}
const currentPage = () => {
  const path = window.location.pathname
  if (path === '/quarter') return '/year'
  if (path === '/reset-password') return path
  return pages.find(page => page.path === path)?.path ?? '/'
}

function App() {
  const [user, setUser] = useState(null)
  const [mode, setMode] = useState(() => currentPage() === '/reset-password' ? 'auth' : 'restoring')
  const [passwordChanged, setPasswordChanged] = useState(false)
  const [darkMode, setDarkMode] = useState(() => document.documentElement.dataset.theme === 'dark')
  const userId = user?.id
  const [page, setPage] = useState(currentPage)
  const [search, setSearch] = useState(() => window.location.search)
  const params = new URLSearchParams(search)
  const period = params.get('period')
  const [boards, setBoards] = useState([])
  const [active, setActive] = useState('')
  const [remote, setRemote] = useState(null)
  const [loadingBoards, setLoadingBoards] = useState(false)
  const [error, setError] = useState('')
  const [local, setLocal] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('weekly-circle-demo-v1'))
      const migrated = migrateDemo(saved ?? demo)
      if (saved?.board.members.some(member => !member.quarterGoals)) {
        localStorage.setItem('weekly-circle-demo-v1', JSON.stringify(migrated))
      }
      return migrated
    } catch { return migrateDemo(demo) }
  })

  function login(profile) { setLoadingBoards(true); setUser(profile); setMode('account') }
  function navigate(path) {
    if (window.location.pathname + window.location.search !== path || window.location.hash) window.history.pushState(null, '', path)
    setPage(currentPage())
    setSearch(window.location.search)
    window.scrollTo(0, 0)
  }
  function openPage(event, path) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(path)
  }
  useEffect(() => {
    const onPopState = () => {
      setPage(currentPage())
      setSearch(window.location.search)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])
  useEffect(() => {
    if (mode !== 'restoring') return
    let stale = false
    api('/me').then(profile => {
      if (!stale) login(profile)
    }).catch(() => {
      if (!stale) setMode('auth')
    })
    return () => { stale = true }
  }, [mode])
  useEffect(() => {
    if (!userId) return
    let stale = false
    api('/boards').then(items => {
      if (stale) return
      setBoards(items)
      const previous = sessionStorage.getItem('weekly-circle-board-' + userId)
      setActive(items.find(item => item._id === previous)?._id ?? items[0]?._id ?? '')
    }).catch(err => { if (!stale) setError(err.message) })
      .finally(() => { if (!stale) setLoadingBoards(false) })
    return () => { stale = true }
  }, [userId])
  useEffect(() => {
    if (!userId || !active) return
    let stale = false
    api('/boards/' + active).then(data => { if (!stale) setRemote(data) })
      .catch(err => { if (!stale) setError(err.message) })
    return () => { stale = true }
  }, [userId, active])

  function clearAccount(nextMode = 'auth') {
    setUser(null); setBoards([]); setActive(''); setRemote(null); setMode(nextMode); setError('')
  }
  async function logout() {
    await api('/logout', 'POST')
    clearAccount()
    navigate('/')
  }
  async function removeAccount() {
    await api('/me', 'DELETE')
    sessionStorage.removeItem('weekly-circle-board-' + user.id)
    clearAccount()
    navigate('/')
  }
  async function removeMember(boardId, memberId) {
    await api('/boards/' + boardId + '/members/' + memberId, 'DELETE')
    await updateRemote()
  }
  function removeBoard(id, owner) {
    return api('/boards/' + id + (owner ? '' : '/membership'), 'DELETE').then(() => {
      const remaining = boards.filter(board => board._id !== id)
      setBoards(remaining)
      setRemote(null)
      choose(remaining[0]?._id ?? '')
    })
  }
  function choose(id) {
    setError('')
    setActive(id)
    sessionStorage.setItem('weekly-circle-board-' + user.id, id)
  }
  function onNew(board) {
    setBoards(items => [...items, board])
    choose(board._id)
  }
  function updateDemo(data) {
    localStorage.setItem('weekly-circle-demo-v1', JSON.stringify(data))
    setLocal(data)
  }
  async function updateRemote() {
    const data = await api('/boards/' + active)
    setRemote(current => current?.board._id === active ? data : current)
    setBoards(items => items.map(item => item._id === active ? { ...item, name: data.board.name } : item))
  }

  const isDemo = mode === 'demo'
  const data = isDemo ? local : remote?.board._id === active ? remote : null
  const sampleMember = local.board.members.find(member => member.user._id === demoUser.id)
  const profile = user ?? { ...sampleMember.user, id: demoUser.id }
  async function saveProfile(values) {
    function updateMember(board, id, changes) {
      return { ...board, members: board.members.map(member => member.user._id === id
        ? { ...member, user: { ...member.user, ...changes } } : member) }
    }
    if (isDemo) {
      updateDemo({ ...local, board: updateMember(local.board, demoUser.id, values) })
      return
    }
    const updated = await api('/me', 'PATCH', values)
    const { name, bio, avatar } = updated
    setUser(previous => previous?.id === updated.id ? updated : previous)
    setRemote(current => current ? { ...current, board: updateMember(current.board, updated.id, { name, bio, avatar }) } : current)
  }
  async function saveReview(quarter, notes) {
    if (!isDemo) {
      await api('/boards/' + active + '/quarter-reviews/' + quarter, 'PUT', notes)
      await updateRemote()
      return
    }
    const { board, entries } = local
    updateDemo({ board: { ...board, members: board.members.map(member => member.user._id === demoUser.id ?
      { ...member, quarterReviews: { ...member.quarterReviews, [quarter]: notes } } : member) }, entries })
  }
  async function generateRecap(period) {
    const recap = await api('/boards/' + active + '/wrap-ups/' + period, 'POST')
    setRemote(current => current?.board._id === active
      ? { ...current, wrapUps: { ...current.wrapUps, [period]: recap } } : current)
  }
  async function saveProject(path, method, values) {
    const result = await api('/boards/' + active + '/projects' + path, method, values)
    await updateRemote()
    return result
  }

  async function renameBoard(value) {
    const name = value.trim()
    if (!name) throw new Error('Enter a board name.')
    if (!isDemo) {
      await api('/boards/' + active, 'PATCH', { name })
      await updateRemote()
      return
    }
    updateDemo({ ...local, board: { ...local.board, name } })
  }

  function toggleTheme() {
    const enabled = !darkMode
    const theme = enabled ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]').content = enabled ? '#121b1e' : '#f4f1eb'
    setDarkMode(enabled)
    try { localStorage.setItem('weekly-circle-theme', theme) } catch {}
  }

  function openAuth(nextMode = 'auth') {
    setPasswordChanged(false)
    setMode(nextMode)
    window.scrollTo(0, 0)
  }

  return <>
    <header className="top"><a href="/" onClick={event => openPage(event, '/')} className="brand">
      <img className="brand-mark" src="/open-work.png" alt="" width="32" height="32" />Open Work</a>
      <div className="actions header-actions">
        {page !== '/reset-password' && (user ? <div className="actions account-actions">
          {page !== '/profile' && boards.length > 0 && <label className="header-board-picker">
            <span className="header-board-label">Board</span>
            <span className="header-board-control">
              <select aria-label="Current board" value={active} onChange={event => choose(event.target.value)}>
                {boards.map(board => <option key={board._id} value={board._id}>{board.name}</option>)}
              </select>
              <svg className="header-board-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="m4 6 4 4 4-4" />
              </svg>
            </span>
          </label>}
          <a className="header-profile" href="/profile" aria-label={user.name + ' profile'}
            onClick={event => openPage(event, '/profile')}><Avatar person={user} /><span>{user.name}</span></a>
        </div> : isDemo && page !== '/' && <button onClick={() => openAuth()}>Sign in</button>)}
      </div>
    </header>
    {page === '/reset-password' ? <NewPassword
      onBack={() => { navigate('/'); setMode('auth') }}
      onSuccess={() => { clearAccount('auth'); setPasswordChanged(true); navigate('/') }} /> :
      mode === 'restoring' ? <main className="session-loading">
        <section className="panel session-loading-panel">
          <div role="status">
            <span className="welcome-spinner" aria-hidden="true" />
            <h1>Loading Open Work</h1>
            <p className="muted">Checking whether you’re signed in.</p>
          </div>
          <button onClick={() => { navigate('/'); setMode('demo') }}>Explore the live demo</button>
        </section>
      </main> :
      (mode === 'auth' || mode === 'signup') ? <Auth key={mode} onLogin={login}
        signup={mode === 'signup'} onToggle={() => openAuth(mode === 'signup' ? 'auth' : 'signup')}
        onDemo={() => { navigate('/'); setMode('demo') }} passwordChanged={passwordChanged} /> : <div className="workspace">
      <WorkspaceNav page={page} openPage={openPage} />
      <main>
        {isDemo && page === '/' && <section className="panel demo-intro" aria-labelledby="demo-title">
          <div>
            <h2 id="demo-title">Live demo</h2>
            <p>Explore a sample board for a group of three to see how quarterly goals, weekly check-ins, and shared progress work. Sign in or create an account when you’re ready.</p>
          </div>
          <div className="actions">
            <button onClick={() => openAuth()}>Sign in</button>
            <button className="primary" onClick={() => openAuth('signup')}>Create an account</button>
          </div>
        </section>}
        <Notice error={error} />
        {page === '/profile' ? <ProfileEditor key={profile.id} user={profile} save={saveProfile} isDemo={isDemo}
          signOut={logout} removeAccount={removeAccount} darkMode={darkMode} toggleTheme={toggleTheme} />
          : page === '/boards' ? <BoardManagement data={data} user={profile} isDemo={isDemo}
          onSignIn={() => setMode('auth')} onNew={onNew} boards={boards} active={active}
          choose={choose} onOpen={id => { choose(id); navigate('/') }} remove={removeBoard} rename={renameBoard} removeMember={removeMember} /> : data ?
          page === '/projects' ? <ProjectsPage key={data.board._id} board={data.board} user={profile} isDemo={isDemo}
            selected={params.get('project')} navigate={navigate} save={saveProject} /> :
          page === '/year' ? <YearSummary key={data.board._id + (period ?? '')} data={data}
            user={profile} period={period} save={saveReview} isDemo={isDemo} generate={generateRecap} /> :
          <Dashboard key={data.board._id} data={data} user={profile} isDemo={isDemo}
            update={isDemo ? updateDemo : updateRemote} page={page} openPage={openPage} /> :
          !error && (loadingBoards || active ? <p role="status">Loading board…</p> : <section className="panel">
            <h1>No board selected</h1><p className="muted">Create a board or join one with an invitation code.</p>
            <a href="/boards" onClick={event => openPage(event, '/boards')}>Go to Boards</a>
          </section>)}
      </main>
    </div>}
  </>
}
createRoot(document.getElementById('root')).render(<App />)

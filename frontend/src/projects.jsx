import React, { useState } from 'react'
import { projectStatuses } from '../../shared/projects.js'

const projectLink = id => '/projects?project=' + encodeURIComponent(id)
const formatDue = due => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(due + 'T00:00:00Z'))

export function AssignedProjectTasks({ board, user, openPage }) {
  const tasks = board.projects?.flatMap(project =>
    project.tasks.filter(task => task.assignee === user.id && task.status !== 'done').map(task => ({ project, task }))) ?? []
  if (!tasks.length) return null
  return <section className="panel assigned-projects" aria-labelledby="assigned-project-heading">
    <h2 id="assigned-project-heading">Your project tasks</h2>
    <ul className="project-task-list">
      {tasks.map(({ project, task }) => <li key={task._id}>
        <div><a href={projectLink(project._id)} onClick={event => openPage(event, projectLink(project._id))}>{task.title}</a>
          <p className="muted">{project.name}{task.due && ' · Due ' + formatDue(task.due)}</p></div>
        <span className="project-status" data-status={task.status}>{projectStatuses[task.status]}</span>
      </li>)}
    </ul>
  </section>
}

function TaskForm({ task, members, save, cancel, busy }) {
  return <form className="panel project-task-form" onSubmit={event => {
    event.preventDefault()
    save(Object.fromEntries(new FormData(event.currentTarget)))
  }}>
    <h3>{task ? 'Edit task' : 'New task'}</h3>
    <label>Task name<input name="title" required maxLength="120" defaultValue={task?.title} /></label>
    <label>Notes<textarea name="notes" rows="2" maxLength="1200" defaultValue={task?.notes} /></label>
    <div className="project-task-fields">
      <label>Assignee<select name="assignee" defaultValue={members.some(({ user }) => user._id === task?.assignee) ? task.assignee : ''}>
        <option value="">Unassigned</option>
        {members.map(({ user }) => <option key={user._id} value={user._id}>{user.name}</option>)}
      </select></label>
      <label>Due date<input type="date" name="due" defaultValue={task?.due ?? ''} /></label>
    </div>
    <div className="actions">
      <button className="primary" disabled={busy}>{task ? 'Save task' : 'Create task'}</button>
      <button type="button" onClick={cancel} disabled={busy}>Cancel</button>
    </div>
  </form>
}

export function ProjectsPage({ board, user, isDemo, selected, navigate, save }) {
  const [view, setView] = useState('kanban')
  const [filter, setFilter] = useState('all')
  const [showProjectForm, setShowProjectForm] = useState(false)
  const [editor, setEditor] = useState(null)
  const [dragged, setDragged] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const projects = board.projects ?? []
  const project = projects.find(item => item._id === selected) ?? projects[0]
  const canManage = !isDemo && board.owner === user.id
  const canMove = task => !isDemo && (canManage || task.assignee === user.id)
  const tasks = project?.tasks.filter(task => filter !== 'mine' || task.assignee === user.id) ?? []

  async function run(action) {
    setBusy(true)
    setError('')
    try { await action() } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  function move(task, status) {
    if (!task || !canMove(task) || task.status === status || busy) return
    run(() => save('/' + project._id + '/tasks/' + task._id, 'PATCH', { status }))
  }

  function taskCard(task) {
    const assignee = board.members.find(({ user }) => user._id === task.assignee)?.user
    return <li className="project-task-card" key={task._id} draggable={view === 'kanban' && canMove(task) && !busy}
      onDragStart={event => { event.dataTransfer.setData('text/plain', task._id); event.dataTransfer.effectAllowed = 'move'; setDragged(task._id) }}
      onDragEnd={() => setDragged('')}>
      <div className="project-card-heading">
        <h3>{task.title}</h3>
        {canManage && <button type="button" onClick={() => { setEditor(task); setError('') }} disabled={busy} aria-label={'Edit ' + task.title}>Edit</button>}
      </div>
      {task.notes && <p className="project-task-notes">{task.notes}</p>}
      <p className="muted">{assignee?.name ?? 'Unassigned'}{task.due && ' · Due ' + formatDue(task.due)}</p>
      {canMove(task) ? <label className="project-task-status">Status<select aria-label={'Status for ' + task.title} value={task.status}
        onChange={event => move(task, event.target.value)} disabled={busy}>
        {Object.entries(projectStatuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label> : view === 'list' && <span className="project-status" data-status={task.status}>{projectStatuses[task.status]}</span>}
    </li>
  }

  return <>
    <section className="hero">
      <div><p className="eyebrow">{board.name}</p><h1>Projects</h1>
        <p className="page-description">Plan shared work, assign tasks, and see what’s moving forward.</p></div>
      {canManage && <button onClick={() => setShowProjectForm(value => !value)} aria-expanded={showProjectForm}>New project</button>}
    </section>
    {showProjectForm && <form className="panel project-create" onSubmit={event => {
      event.preventDefault()
      const values = Object.fromEntries(new FormData(event.currentTarget))
      run(async () => {
        const created = await save('', 'POST', values)
        setShowProjectForm(false)
        setEditor(null)
        navigate(projectLink(created._id))
      })
    }}>
      <label>Project name<input name="name" maxLength="80" required /></label>
      <button className="primary" disabled={busy}>Create project</button>
    </form>}
    {error && <p className="error project-error" role="alert">{error}</p>}
    {!project ? <section className="panel"><h2>No projects yet</h2>
      <p className="muted">{canManage ? 'Create a project to start organizing your board’s tasks.' : 'Projects will appear here when the board owner creates one.'}</p>
    </section> : <>
      <section className="panel project-toolbar" aria-label="Project controls">
        <label>Project<select value={project._id} onChange={event => {
          setEditor(null); setError(''); navigate(projectLink(event.target.value))
        }}>{projects.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
        <label>Show<select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">All tasks</option><option value="mine">Assigned to me</option>
        </select></label>
        <div className="actions project-view" role="group" aria-label="Project view">
          <button aria-pressed={view === 'kanban'} onClick={() => setView('kanban')}>Kanban</button>
          <button aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
        </div>
        {canManage && <button className="primary" disabled={busy} onClick={() => { setEditor('new'); setError('') }}>Add task</button>}
      </section>
      {editor && <TaskForm key={editor._id ?? 'new'} task={editor === 'new' ? null : editor} members={board.members} busy={busy}
        cancel={() => setEditor(null)} save={values => run(async () => {
          const base = '/' + project._id + '/tasks'
          await save(editor === 'new' ? base : base + '/' + editor._id, editor === 'new' ? 'POST' : 'PATCH', values)
          setEditor(null)
        })} />}
      {view === 'kanban' ? <div className="project-kanban" aria-label={project.name + ' Kanban'}>
        {Object.entries(projectStatuses).map(([status, label]) => {
          const lane = tasks.filter(task => task.status === status)
          return <section className="project-lane" data-status={status} aria-label={label} key={status}
            onDragOver={event => { if (dragged) event.preventDefault() }}
            onDrop={event => {
              if (!dragged) return
              event.preventDefault()
              move(tasks.find(task => task._id === dragged), status)
              setDragged('')
            }}>
            <h2>{label} <span>{lane.length}</span></h2>
            {lane.length ? <ul>{lane.map(taskCard)}</ul> : <p className="muted">No tasks</p>}
          </section>
        })}
      </div> : <section className="panel project-list" aria-label={project.name + ' task list'}>
        <h2>Tasks</h2>
        {tasks.length ? <ul>{tasks.map(taskCard)}</ul> : <p className="muted">No tasks match this view.</p>}
      </section>}
    </>}
  </>
}

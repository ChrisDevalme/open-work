import React, { useState } from 'react'
import { RemoveButton } from './remove-button.jsx'

export function Avatar({ person }) {
  return <span className="profile-avatar" aria-hidden="true">
    {person.avatar ? <img src={person.avatar} alt="" /> : person.name.slice(0, 1).toUpperCase()}
  </span>
}

async function preparePhoto(file) {
  if (file.size > 12 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG, or WebP image under 12 MB.')
  }
  let photo
  try {
    photo = await createImageBitmap(file)
  } catch {
    throw new Error('This photo could not be opened. Choose another image.')
  }
  try {
    const side = Math.min(photo.width, photo.height)
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 256, 256)
    context.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, 256, 256)
    return canvas.toDataURL('image/jpeg', .85)
  } finally {
    photo.close()
  }
}

export function ProfileEditor({ user, save, isDemo, signOut, removeAccount, darkMode, toggleTheme }) {
  const [avatar, setAvatar] = useState(user.avatar ?? '')
  const [accountError, setAccountError] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  async function selectPhoto(event) {
    const input = event.currentTarget
    const file = input.files[0]
    if (!file) return
    input.value = ''
    setProcessing(true)
    setError('')
    setStatus('')
    try {
      setAvatar(await preparePhoto(file))
    } catch (err) {
      setError(err.message)
    } finally {
      setProcessing(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = form.get('name').trim()
    const bio = form.get('bio').trim()
    setError('')
    setStatus('')
    if (!name) return setError('Enter a display name.')
    setSaving(true)
    try {
      await save({ name, bio, ...(avatar !== (user.avatar ?? '') && { avatar }) })
      setStatus('Profile saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function changeAccount(action) {
    setAccountBusy(true)
    setAccountError('')
    try { await action() } catch (err) { setAccountError(err.message) } finally { setAccountBusy(false) }
  }

  return <>
    <section className="hero"><div>
      <h1>Profile</h1>
      <p className="page-description">Choose how you appear to your board members by updating your display name, photo, and bio.</p>
    </div></section>
    <form className="panel update-form profile-editor" onSubmit={submit}>
      <h2 className="update-form-title">Edit your profile</h2>
      <p className="muted">{isDemo ? 'Changes to the sample profile are saved in this browser.'
        : 'Your name, photo, and bio are visible to members of boards you share.'}</p>
      <div className="photo-settings">
        <div className="photo-preview">
          <Avatar person={{ ...user, avatar }} />
          {avatar && <RemoveButton label="Remove photo" disabled={processing || saving} onClick={() => {
            setAvatar(''); setError(''); setStatus('')
          }} />}
        </div>
        <div>
          <label>Profile photo
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} disabled={processing || saving} />
          </label>
          <p className="muted">Photos are cropped to a square.</p>
        </div>
      </div>
      <label>Display name<input name="name" autoComplete="name" defaultValue={user.name} maxLength="80" required /></label>
      <label>Bio<textarea name="bio" defaultValue={user.bio ?? ''} maxLength="300" rows="4" placeholder="A little about you" /></label>
      <div className="update-save">
        <button className="primary" disabled={processing || saving}>{processing ? 'Preparing photo…' : 'Save profile'}</button>
        {error && <p className="error" role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
      </div>
    </form>
    <section className="panel profile-appearance">
      <h2>Appearance</h2>
      <button type="button" className="theme-toggle" aria-pressed={darkMode} onClick={toggleTheme}>
        <span aria-hidden="true">{darkMode ? '☀' : '☾'}</span> Dark mode
      </button>
    </section>
    {!isDemo && <section className="panel profile-account">
      <h2>Account</h2>
      <div className="actions">
        <button disabled={accountBusy} onClick={() => changeAccount(signOut)}>Sign out</button>
        <button className="danger-button" disabled={accountBusy} onClick={() => {
          if (window.confirm('Delete your account permanently? Your profile and personal check-ins will be deleted. Boards you own and their shared data will also be deleted.')) {
            changeAccount(removeAccount)
          }
        }}>Delete account</button>
      </div>
      {accountError && <p className="error" role="alert">{accountError}</p>}
    </section>}
  </>
}

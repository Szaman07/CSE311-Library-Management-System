import { useState, type FormEvent, type ReactNode } from 'react'
import { errorMessage, logIn, registerStudent, updateProfile, type Account, type Profile, type ProfileChanges } from './api'

export function AuthView({ onSignedIn }: { onSignedIn: () => void }) {
  const [registering, setRegistering] = useState(false)
  const [login, setLogin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function switchMode() {
    setRegistering(!registering)
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password'))
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (registering) {
        await registerStudent({
          name: String(data.get('name')).trim(),
          student_no: String(data.get('student_no')).trim(),
          email: String(data.get('email')).trim(),
          password,
          phone: String(data.get('phone')).trim() || undefined,
        })
        setRegistering(false)
        setNotice('Registration received. You can sign in with your student ID after a librarian approves your account.')
      } else {
        await logIn(login.trim(), password)
        onSignedIn()
      }
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const submitLabel = registering ? 'Register' : 'Sign in'
  const busyLabel = registering ? 'Submitting…' : 'Signing in…'
  return (
    <section className="auth-view" aria-labelledby="auth-title">
      <h1 id="auth-title">{registering ? 'Student registration' : 'Sign in'}</h1>
      <p>{registering ? 'Request a student library account.' : 'Use your library account to browse the catalogue.'}</p>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      <form className="account-form" key={registering ? 'register' : 'login'} onSubmit={submit}>
        {registering && <>
          <label className="form-field">Full name
            <input name="name" type="text" autoComplete="name" required maxLength={100} />
          </label>
          <label className="form-field">Student ID
            <span className="id-field">
              <input name="student_no" type="text" inputMode="numeric" required maxLength={7}
                pattern="2[1-6][1-3][0-9]{4}" title="7 digits: 2, then 1 to 6, then 1 to 3, then four more" />
              <span>642</span>
            </span>
            <small>The first 7 digits of your NSU ID, e.g. 2211042. Every ID ends in 642, so that part is filled in.</small>
          </label>
          <label className="form-field">Email address
            <input name="email" type="email" autoComplete="email" required maxLength={150} />
          </label>
        </>}
        {!registering && <label className="form-field">Student ID or email
          <input name="login" type="text" autoComplete="username" value={login}
            onChange={event => setLogin(event.target.value)} required maxLength={150} />
          <small>Students: the first 7 digits of your student ID. Librarians: your email.</small>
        </label>}
        {registering && <label className="form-field">Phone (optional)
          <input name="phone" type="tel" autoComplete="tel" maxLength={20} />
        </label>}
        <label className="form-field">Password
          <input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'}
            required minLength={registering ? 8 : undefined} />
          {registering && <small>Use at least 8 characters.</small>}
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-primary" type="submit" disabled={busy}>
          {busy ? busyLabel : submitLabel}
        </button>
      </form>
      <p className="account-switch">
        {registering ? 'Already a member? ' : 'New to the library? '}
        <button className="button-link" type="button" onClick={switchMode} disabled={busy}>
          {registering ? 'Sign in' : 'Register as a student'}
        </button>
      </p>
    </section>
  )
}

export function ProfileView({ profile, onUpdated, children }: {
  profile: Profile
  onUpdated: (account: Account) => void
  children?: ReactNode
}) {
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const newPhone = phone.trim() || null
  const phoneChanged = newPhone !== profile.phone

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || (!phoneChanged && !password)) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const changes: ProfileChanges = {}
      if (phoneChanged) changes.phone = newPhone
      if (password) changes.password = password
      const account = await updateProfile(changes)
      onUpdated(account)
      setPhone(account.phone ?? '')
      setPassword('')
      setNotice('Changes saved.')
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="profile-view" aria-labelledby="profile-title">
      <h1 id="profile-title">My account</h1>
      <h2>{profile.name}</h2>
      <dl className="profile-details">
        <div><dt>Email</dt><dd>{profile.email}</dd></div>
        <div><dt>Role</dt><dd>{profile.role === 'librarian' ? 'Librarian' : 'Student'}</dd></div>
        {profile.student_no && <div><dt>Student number</dt><dd>{profile.student_no}</dd></div>}
        <div><dt>Library card</dt><dd>{profile.card?.card_no ?? 'No active card'}</dd></div>
        {profile.card && <div><dt>Card expires</dt><dd>{profile.card.expires_on}</dd></div>}
        <div><dt>Open loans</dt><dd>{profile.open_loans}</dd></div>
        <div><dt>Borrowing block</dt><dd>{Number(profile.borrowing_blocked) ? 'Blocked by unpaid fines' : 'None'}</dd></div>
      </dl>
      {children}
      <h2>Account settings</h2>
      <form className="account-form" onSubmit={save}>
        <label className="form-field">Phone
          <input name="phone" type="tel" autoComplete="tel" value={phone} maxLength={20}
            onChange={event => { setPhone(event.target.value); setNotice('') }} disabled={busy} />
        </label>
        <label className="form-field">New password (optional)
          <input name="password" type="password" autoComplete="new-password" value={password} minLength={8}
            onChange={event => { setPassword(event.target.value); setNotice('') }} disabled={busy} />
          <small>Use at least 8 characters. Changing your password signs out your other devices.</small>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-notice" role="status">{notice}</p>}
        <button className="button-primary" disabled={busy || (!phoneChanged && !password)} type="submit">
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </section>
  )
}

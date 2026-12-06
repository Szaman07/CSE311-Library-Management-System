import { useEffect, useState } from 'react'
import { usePageRefresh } from './usePageRefresh'
import { AuthView, ProfileView } from './AccountViews'
import { getProfile, getToken, logOut, SESSION_EXPIRED_EVENT, type Profile } from './api'
import { MyCard } from './Cards'
import { Catalogue } from './Catalogue'
import { Fines } from './Fines'
import { Holds, ReadyHoldsNotice } from './Holds'
import { Loans } from './Loans'
import { Members } from './Members'
import { StudentNotifications } from './Notifications'

const VALID_PAGES = ['catalogue', 'loans', 'holds', 'fines', 'members', 'account']

function activePage() {
  const hash = window.location.hash.slice(1)
  if (VALID_PAGES.includes(hash)) return hash
  return 'catalogue'
}

function ReaderGuide() {
  return (
    <aside className="reading-slip" aria-label="Library borrowing guide">
      <div className="slip-heading"><span>North South University</span><span>Library desk</span></div>
      <h2>Borrowing<br />guide</h2>
      <dl className="slip-facts">
        <div><dt>Standard loan</dt><dd>14 days</dd></div>
        <div><dt>Borrowing limit</dt><dd>3 books</dd></div>
      </dl>
      <p>Find a title in the catalogue, then take your chosen copy to the library desk.</p>
    </aside>
  )
}

export default function App() {
  const [token, setToken] = useState(getToken)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [page, setPage] = useState(activePage)
  const { revision, reload } = usePageRefresh()
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    function syncSession(message = '') {
      setToken(getToken())
      setProfile(null)
      setError(message)
    }
    function syncStorage(event: StorageEvent) {
      if (event.key === 'token' || event.key === null) syncSession()
    }
    const navigate = () => setPage(activePage())
    const expired = () => syncSession('Your session ended. Sign in again.')
    window.addEventListener('hashchange', navigate)
    window.addEventListener('storage', syncStorage)
    window.addEventListener(SESSION_EXPIRED_EVENT, expired)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('storage', syncStorage)
      window.removeEventListener(SESSION_EXPIRED_EVENT, expired)
    }
  }, [])

  useEffect(() => {
    if (!token) return
    let current = true
    getProfile()
      .then(data => { if (current) setProfile(data) })
      .catch((cause: Error) => { if (current && getToken() === token) setError(cause.message) })
    return () => { current = false }
  }, [token, page, revision])

  async function signOut() {
    setSigningOut(true)
    setError('')
    try {
      await logOut()
      if (getToken()) return
      setToken(null)
      setProfile(null)
      window.location.hash = 'catalogue'
    } catch (cause) {
      if (getToken()) setError(cause instanceof Error ? cause.message : 'Sign-out failed. Try again.')
    } finally {
      setSigningOut(false)
    }
  }

  function signedIn() {
    setError('')
    setToken(getToken())
  }

  function retryProfile() {
    setError('')
    reload()
  }

  const librarian = profile?.role === 'librarian'
  let content
  if (!token) {
    content = <div className="welcome"><AuthView onSignedIn={signedIn} /><ReaderGuide /></div>
  } else if (!profile) {
    content = <section aria-live="polite">
      {error ? <button onClick={retryProfile}>Retry loading account</button> : <p>Opening your account…</p>}
    </section>
  } else if (page === 'account') {
    content = (
      <ProfileView profile={profile} onUpdated={account => setProfile({ ...profile, ...account })}>
        {!librarian && <>
          <StudentNotifications onChanged={reload} />
          <MyCard profile={profile} />
        </>}
      </ProfileView>
    )
  } else if (page === 'members' && librarian) {
    content = <Members />
  } else if (page === 'loans') {
    content = <Loans librarian={librarian} />
  } else if (page === 'holds') {
    content = <Holds librarian={librarian} />
  } else if (page === 'fines') {
    content = <Fines librarian={librarian} />
  } else {
    content = <Catalogue librarian={librarian} />
  }

  return (
    <>
      <header className="masthead">
        <div className="wrap masthead-inner">
          <a className="brand" href="#catalogue" aria-label="University Library catalogue">
            <span className="book-mark" aria-hidden="true"><i /><i /><i /></span>
            <span><small>North South University</small><strong>University Library</strong></span>
          </a>
          {token && <button className="signout" disabled={signingOut} onClick={signOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>}
        </div>
      </header>
      {profile && <nav className="navigation" aria-label="Library">
        <div className="wrap nav-inner">
          <a href="#catalogue" aria-current={page === 'catalogue' ? 'page' : undefined}>Catalogue</a>
          <a href="#loans" aria-current={page === 'loans' ? 'page' : undefined}>{librarian ? 'Circulation' : 'My loans'}</a>
          <a href="#holds" aria-current={page === 'holds' ? 'page' : undefined}>{librarian ? 'Holds' : 'My holds'}</a>
          <a href="#fines" aria-current={page === 'fines' ? 'page' : undefined}>{librarian ? 'Fines' : 'My fines'}</a>
          {librarian && <a href="#members" aria-current={page === 'members' ? 'page' : undefined}>Members</a>}
          <a href="#account" aria-current={page === 'account' ? 'page' : undefined}>
            My account
            {!librarian && Number(profile.unread_notifications) > 0 && (
              <span className="nav-badge" aria-label={`${profile.unread_notifications} unread notifications`}>
                {profile.unread_notifications}
              </span>
            )}
          </a>
        </div>
      </nav>}
      <main className="wrap main-content">
        {error && <p className="form-error" role="alert">{error}</p>}
        {profile && !librarian && <ReadyHoldsNotice />}
        {content}
      </main>
    </>
  )
}

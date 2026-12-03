import { useEffect, useState } from 'react'
import { api, errorMessage, onReturnToPage, type Account } from './api'

export function PendingRegistrations() {
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let current = true
    api<Account[]>('/api/accounts?status=pending&role=student')
      .then(data => { if (current) setAccounts(data) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [revision])

  // Load the waiting students again when you come back to this page, so changes made in the other
  // window show without pressing F5. React calls stop() when the page closes.
  useEffect(() => {
    const stop = onReturnToPage(() => setRevision(value => value + 1))
    return stop
  }, [])

  function refresh() {
    setAccounts(null)
    setError('')
    setRevision(value => value + 1)
  }

  async function approve(account: Account) {
    if (busy !== null) return
    setBusy(account.account_id)
    setError('')
    setNotice('')
    try {
      await api(`/api/accounts/${account.account_id}`, 'PATCH', { status: 'active' })
      setNotice(`${account.name} can now sign in.`)
      refresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  return <section className="profile-view mt-10" aria-labelledby="registrations-title">
    <h2 id="registrations-title">Pending registrations</h2>
    {notice && <p className="form-notice" role="status">{notice}</p>}
    {error && <p className="form-error" role="alert">{error} <button onClick={refresh} disabled={busy !== null}>Refresh list</button></p>}
    {accounts === null && !error && <p role="status">Loading registrations…</p>}
    {accounts !== null && <>
      <p className="result-count" role="status">{accounts.length} {accounts.length === 1 ? 'student awaiting approval' : 'students awaiting approval'}</p>
      <ul className="records">
        {accounts.map(account => <li key={account.account_id} className="catalogue-row">
          <div className="record-title"><strong>{account.name}</strong><p>{account.email}</p></div>
          <div className="record-meta">Student {account.student_no}</div>
          <div className="availability"><button className="button-link" onClick={() => approve(account)}
            disabled={busy !== null} aria-label={`Approve ${account.name}`}>
            {busy === account.account_id ? 'Approving…' : 'Approve'}
          </button></div>
        </li>)}
      </ul>
      {!error && <button className="button-link mt-3" onClick={refresh} disabled={busy !== null}>Refresh list</button>}
    </>}
  </section>
}

import { useEffect, useState } from 'react'
import { cancelHold, errorMessage, getHolds, onReturnToPage, placeHold, type Hold } from './api'
import { BookDetails } from './BookDetails'

// What each hold status means, in words.
function holdState(hold: Hold) {
  if (hold.status === 'waiting') return 'Waiting for a copy to come back'
  if (hold.status === 'ready') return 'Ready: a copy is back at the desk'
  if (hold.status === 'fulfilled') return 'Borrowed'
  return 'Cancelled'
}

// The button in a book's window when every copy is out. A hold is only a notice:
// when a copy comes back the hold turns "ready", and the student borrows it at the desk.
export function PlaceHold({ bookId }: { bookId: number }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function place() {
    setBusy(true)
    setError('')
    try {
      await placeHold(bookId)
      setMessage('Hold placed. You will see it under My holds, and it turns ready when a copy comes back.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  if (message) return <p className="form-notice" role="status">{message}</p>
  return <div className="place-hold">
    <p className="result-count">Every copy is out. Place a hold and you will be told when one comes back.</p>
    <button type="button" className="button-primary" disabled={busy} onClick={place}>{busy ? 'Placing…' : 'Place a hold'}</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>
}

// Students: a notice at the top of every page when a book they asked for is back.
export function ReadyHoldsNotice() {
  const [ready, setReady] = useState<Hold[]>([])
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let current = true
    getHolds('ready')
      .then(rows => { if (current) setReady(rows) })
      .catch(() => { if (current) setReady([]) })
    return () => { current = false }
  }, [revision])

  useEffect(() => {
    const stop = onReturnToPage(() => setRevision(value => value + 1))
    return stop
  }, [])

  if (ready.length === 0) return null
  const titles = ready.map(hold => hold.title).join(', ')
  return <p className="form-notice" role="status">
    Back for you at the library desk: {titles}. <a className="button-link" href="#holds">See My holds</a>
  </p>
}

// Students see their own holds and can cancel them; librarians see everyone's.
export function Holds({ librarian }: { librarian: boolean }) {
  const [filter, setFilter] = useState(librarian ? 'waiting' : '')
  const [revision, setRevision] = useState(0)
  const [rows, setRows] = useState<Hold[] | null>(null)
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const [openBookId, setOpenBookId] = useState<number | null>(null)

  useEffect(() => {
    let current = true
    getHolds(filter)
      .then(holds => { if (current) { setRows(holds); setListError('') } })
      .catch((error: Error) => { if (current) setListError(error.message) })
    return () => { current = false }
  }, [filter, revision])

  // Load the holds again when you come back to this page, so changes made in the other
  // window show without pressing F5. React calls stop() when the page closes.
  useEffect(() => {
    const stop = onReturnToPage(() => setRevision(value => value + 1))
    return stop
  }, [])

  function refresh() {
    setRows(null)
    setListError('')
    setRevision(value => value + 1)
  }

  async function cancel(hold: Hold) {
    if (busy !== null) return
    if (!window.confirm(`Cancel your hold on “${hold.title}”?`)) return
    setBusy(hold.hold_id)
    setActionError('')
    try {
      await cancelHold(hold.hold_id)
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return <section>
    <div className="page-heading"><h1>{librarian ? 'Holds' : 'My holds'}</h1></div>
    <p className="result-count">
      {librarian
        ? 'Students waiting for a book. Returning a copy marks its holds ready; issuing it to that student marks the hold borrowed.'
        : 'Open a book in the catalogue and place a hold when every copy is out. When a copy comes back, the hold turns ready: borrow it at the desk.'}
    </p>
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    <div className="loan-filters">
      <label className="form-field">Hold status
        <select value={filter} disabled={busy !== null} onChange={event => { setRows(null); setFilter(event.target.value) }}>
          <option value="waiting">Waiting</option><option value="ready">Ready</option>
          <option value="fulfilled">Borrowed</option><option value="cancelled">Cancelled</option>
          <option value="">All holds</option>
        </select>
      </label>
    </div>
    {listError && <div className="form-error" role="alert">Could not load holds. {listError} <button onClick={refresh}>Retry</button></div>}
    {!listError && rows === null && <p role="status">Loading holds…</p>}
    {rows?.length === 0 && <p className="empty" role="status">No holds match this view.</p>}
    {rows && rows.length > 0 && <>
      <p className="result-count" role="status">{rows.length} {rows.length === 1 ? 'hold' : 'holds'}</p>
      <ul className="records">
        {rows.map(hold => <li className="catalogue-row" key={hold.hold_id}>
          <div className="record-title">
            <h2><button type="button" className="title-link" onClick={() => setOpenBookId(hold.book_id)}>{hold.title}</button></h2>
            <p>{librarian && `${hold.name} · ${hold.student_no} · `}Placed {hold.placed_at.slice(0, 10)}</p>
          </div>
          <div className="record-meta">{holdState(hold)}</div>
          <div className="availability">
            {!librarian && (hold.status === 'waiting' || hold.status === 'ready') && <button className="button-link" type="button"
              disabled={busy !== null} onClick={() => cancel(hold)} aria-label={`Cancel the hold on ${hold.title}`}>
              {busy === hold.hold_id ? 'Cancelling…' : 'Cancel hold'}
            </button>}
          </div>
        </li>)}
      </ul>
    </>}
    {/* Clicking a title opens the same book window as the catalogue. */}
    {openBookId !== null && <BookDetails bookId={openBookId} librarian={librarian} sections={[]} discovery={false}
      onOpen={setOpenBookId} onClose={() => setOpenBookId(null)} onChanged={refresh} />}
  </section>
}

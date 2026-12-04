import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage, getCardRequests, onReturnToPage, requestNewCard, type CardRequest, type Profile } from './api'

// The reasons a student can give in the card request form.
export const CARD_REASONS: Record<string, string> = {
  lost: 'Lost',
  damaged: 'Damaged',
  stolen: 'Stolen',
  expired: 'Expired',
  other: 'Something else',
}

// A library card drawn like the plastic one: name, student ID, card number and expiry date.
export function LibraryCard({ name, studentNo, card }: {
  name: string
  studentNo: string | null
  card: { card_no: string; expires_on: string } | null
}) {
  if (!card) {
    return <div className="library-card library-card-none">No active library card</div>
  }
  return <div className="library-card" aria-label={`Library card ${card.card_no}`}>
    <div className="library-card-top"><span>North South University</span><span>Library card</span></div>
    <strong className="library-card-name">{name}</strong>
    <dl>
      <div><dt>Student ID</dt><dd>{studentNo}</dd></div>
      <div><dt>Card</dt><dd>{card.card_no}</dd></div>
      <div><dt>Valid until</dt><dd>{card.expires_on}</dd></div>
    </dl>
    <div className="library-card-code" aria-hidden="true" />
  </div>
}

// What happened to the student's latest card request.
function RequestStatus({ request }: { request: CardRequest }) {
  const asked = `${CARD_REASONS[request.reason]}, sent ${request.requested_at.slice(0, 10)}`
  let note = ''
  if (request.librarian_note) note = ` Note from the library: ${request.librarian_note}`
  if (request.status === 'pending') {
    return <p className="form-notice" role="status">Your request for a new card ({asked}) is waiting for a librarian.</p>
  }
  if (request.status === 'reissued') {
    return <p className="form-notice" role="status">Your new card {request.new_card_no} is ready: collect it at the library desk.{note}</p>
  }
  return <p className="form-error" role="status">Your card request ({asked}) was not approved. Please come to the library desk.{note}</p>
}

// Students, under My account: their card, and the form to ask for a new one.
// The current card keeps working until a librarian reissues it or rejects the request.
export function MyCard({ profile }: { profile: Profile }) {
  const [requests, setRequests] = useState<CardRequest[] | null>(null)
  const [revision, setRevision] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [reason, setReason] = useState('lost')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    getCardRequests('')
      .then(rows => { if (current) setRequests(rows) })
      .catch(() => { if (current) setRequests([]) })
    return () => { current = false }
  }, [revision])

  // Load again when you come back to this page: a librarian may have decided meanwhile.
  useEffect(() => {
    const stop = onReturnToPage(() => setRevision(value => value + 1))
    return stop
  }, [])

  let latest: CardRequest | null = null
  if (requests && requests.length > 0) latest = requests[0]   // newest first
  const waiting = latest !== null && latest.status === 'pending'

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await requestNewCard(reason, details.trim())
      setDetails('')
      setFormOpen(false)
      setRevision(value => value + 1)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="profile-view" aria-labelledby="card-title">
    <h2 id="card-title">My library card</h2>
    <LibraryCard name={profile.name} studentNo={profile.student_no} card={profile.card} />
    {latest && <RequestStatus request={latest} />}
    {!waiting && !formOpen && <p className="result-count">
      Lost, damaged, stolen or expired? <button type="button" className="button-link" onClick={() => setFormOpen(true)}>Ask for a new card</button>
    </p>}
    {!waiting && formOpen && <form className="card-request-form" onSubmit={send}>
      <h3>Ask for a new card</h3>
      <label className="form-field">Why do you need a new card?
        <select value={reason} onChange={event => setReason(event.target.value)} disabled={busy}>
          {Object.keys(CARD_REASONS).map(key => <option key={key} value={key}>{CARD_REASONS[key]}</option>)}
        </select>
      </label>
      <label className="form-field">Anything the librarian should know (optional)
        <textarea value={details} onChange={event => setDetails(event.target.value)} maxLength={500} rows={3} disabled={busy}
          placeholder="e.g. I lost it on the bus on Monday." />
      </label>
      <p className="result-count">Your current card keeps working until a librarian decides. Either way, you then go to the library desk.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="member-actions">
        <button type="submit" className="button-primary" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        <button type="button" className="button-link" onClick={() => setFormOpen(false)} disabled={busy}>Cancel</button>
      </div>
    </form>}
  </section>
}

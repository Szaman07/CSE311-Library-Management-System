import { useState } from 'react'
import { errorMessage, reportCardLost, type Profile } from './api'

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

// Students, under My account: their card, and a button to report it lost.
export function MyCard({ profile, onChanged }: { profile: Profile; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function reportLost() {
    if (!window.confirm('Report this card lost? It stops working at once. The library desk gives you a new one.')) return
    setBusy(true)
    setError('')
    try {
      await reportCardLost()
      onChanged()   // loads My account again, now without an active card
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="profile-view" aria-labelledby="card-title">
    <h2 id="card-title">My library card</h2>
    <LibraryCard name={profile.name} studentNo={profile.student_no} card={profile.card} />
    {error && <p className="form-error" role="alert">{error}</p>}
    {profile.card
      ? <p className="result-count">Lost it? <button type="button" className="button-link" disabled={busy} onClick={reportLost}>
          {busy ? 'Reporting…' : 'Report this card lost'}
        </button></p>
      : <p className="result-count">Ask at the library desk for a new card. You need one to borrow books.</p>}
  </section>
}

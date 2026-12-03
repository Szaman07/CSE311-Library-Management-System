import { useEffect, useState, type FormEvent } from 'react'
import {
  errorMessage, findMembers, getLostCards, getMember, issueCard, onReturnToPage, setMemberStatus,
  type Account, type LostCard, type MemberDetails,
} from './api'
import { LibraryCard } from './Cards'
import { PendingRegistrations } from './PendingRegistrations'

// Librarians: find a student, see their card, loans and fines, and issue or reissue cards.
export function Members() {
  const [words, setWords] = useState('')
  const [found, setFound] = useState<Account[] | null>(null)
  const [searchError, setSearchError] = useState('')
  const [chosenId, setChosenId] = useState<number | null>(null)
  const [revision, setRevision] = useState(0)

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (words.trim() === '') return
    setSearchError('')
    try {
      setFound(await findMembers(words.trim()))
    } catch (cause) {
      setSearchError(errorMessage(cause))
    }
  }

  // After a change (new card, suspension), the lost-card list and the open member load again.
  function changed() {
    setRevision(value => value + 1)
  }

  return <section>
    <div className="page-heading"><h1>Members</h1></div>
    <form className="member-search" onSubmit={search}>
      <label className="form-field">Student ID, name or email
        <input type="search" value={words} onChange={event => setWords(event.target.value)} placeholder="e.g. 2211042 or Rahim" />
      </label>
      <button type="submit" className="button-primary">Find</button>
    </form>
    {searchError && <p className="form-error" role="alert">{searchError}</p>}
    {found !== null && <>
      <p className="result-count" role="status">{found.length} {found.length === 1 ? 'student' : 'students'} found</p>
      <ul className="records">
        {found.map(account => <li key={account.account_id} className="catalogue-row">
          <div className="record-title"><strong>{account.name}</strong><p>{account.email}</p></div>
          <div className="record-meta">{account.student_no} · {account.status}</div>
          <div className="availability">
            <button type="button" className="button-link" onClick={() => setChosenId(account.account_id)}>Open</button>
          </div>
        </li>)}
      </ul>
    </>}
    {chosenId !== null && <MemberPanel key={chosenId} accountId={chosenId} revision={revision} onChanged={changed} />}
    <LostCards revision={revision} onOpen={setChosenId} />
    <PendingRegistrations />
  </section>
}

// One student: details, card, card history, open loans, unpaid fines and what a librarian can do.
function MemberPanel({ accountId, revision, onChanged }: { accountId: number; revision: number; onChanged: () => void }) {
  const [member, setMember] = useState<MemberDetails | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    getMember(accountId)
      .then(found => { if (current) setMember(found) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [accountId, revision])

  if (error) return <p className="form-error" role="alert">{error}</p>
  if (!member) return <p role="status">Loading the member…</p>

  const name = member.name
  const activeCard = member.cards.find(card => card.status === 'active') ?? null
  let fineTotal = 0
  for (const fine of member.unpaid_fines) fineTotal += Number(fine.fine_amount)

  async function newCard() {
    let question = `Issue a library card to ${name}?`
    if (activeCard) question = `Reissue the card? ${activeCard.card_no} stops working and ${name} gets a new number.`
    if (!window.confirm(question)) return
    await act(async () => {
      const card = await issueCard(accountId)
      setNotice(`Card ${card.card_no} issued, valid until ${card.expires_on}.`)
    })
  }

  async function changeStatus(status: 'active' | 'suspended') {
    await act(async () => {
      await setMemberStatus(accountId, status)
      if (status === 'active') setNotice(`${name} is active and can sign in.`)
      else setNotice(`${name} is suspended and signed out.`)
    })
  }

  // Runs one librarian action, then loads the member again.
  async function act(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await work()
      onChanged()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="member-panel" aria-labelledby="member-title">
    <div>
      <h2 id="member-title">{member.name}</h2>
      <dl className="profile-details">
        <div><dt>Student ID</dt><dd>{member.student_no}</dd></div>
        <div><dt>Email</dt><dd>{member.email}</dd></div>
        {member.phone && <div><dt>Phone</dt><dd>{member.phone}</dd></div>}
        <div><dt>Status</dt><dd>{member.status}</dd></div>
        <div><dt>Open loans</dt><dd>{member.open_loans.length === 0 ? 'None' : member.open_loans.map(loan => `${loan.title} (due ${loan.due_date})`).join('; ')}</dd></div>
        <div><dt>Unpaid fines</dt><dd>{member.unpaid_fines.length === 0 ? 'None' : `${fineTotal} Tk on ${member.unpaid_fines.length} ${member.unpaid_fines.length === 1 ? 'loan' : 'loans'} (record payments on the Fines page)`}</dd></div>
      </dl>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      <div className="member-actions">
        {member.status === 'active' && <button type="button" className="button-primary" disabled={busy} onClick={newCard}>
          {activeCard ? 'Reissue card' : 'Issue a card'}
        </button>}
        {member.status === 'active' && <button type="button" className="button-secondary" disabled={busy} onClick={() => changeStatus('suspended')}>Suspend</button>}
        {member.status === 'pending' && <button type="button" className="button-primary" disabled={busy} onClick={() => changeStatus('active')}>Approve</button>}
        {member.status === 'suspended' && <button type="button" className="button-primary" disabled={busy} onClick={() => changeStatus('active')}>Reactivate</button>}
      </div>
      <table className="plain-table">
        <caption>Card history</caption>
        <thead><tr><th>Card</th><th>Issued</th><th>Expires</th><th>Status</th></tr></thead>
        <tbody>
          {member.cards.map(card => <tr key={card.card_no}>
            <td>{card.card_no}</td><td>{card.issued_on}</td><td>{card.expires_on}</td><td>{card.status}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <LibraryCard name={member.name} studentNo={member.student_no} card={activeCard} />
  </section>
}

// Cards reported lost whose owner has no new card yet.
function LostCards({ revision, onOpen }: { revision: number; onOpen: (accountId: number) => void }) {
  const [cards, setCards] = useState<LostCard[]>([])
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let current = true
    getLostCards()
      .then(rows => { if (current) setCards(rows) })
      .catch(() => { if (current) setCards([]) })
    return () => { current = false }
  }, [revision, reload])

  // Load again when you come back to this page (a student may have just reported a card lost).
  useEffect(() => {
    const stop = onReturnToPage(() => setReload(value => value + 1))
    return stop
  }, [])

  if (cards.length === 0) return null
  return <section className="profile-view mt-10" aria-labelledby="lost-title">
    <h2 id="lost-title">Cards reported lost</h2>
    <ul className="records">
      {cards.map(card => <li key={card.card_no} className="catalogue-row">
        <div className="record-title"><strong>{card.name}</strong><p>Card {card.card_no} reported lost</p></div>
        <div className="record-meta">Needs a new card</div>
        <div className="availability">
          <button type="button" className="button-link" onClick={() => onOpen(card.account_id)}>Open</button>
        </div>
      </li>)}
    </ul>
  </section>
}

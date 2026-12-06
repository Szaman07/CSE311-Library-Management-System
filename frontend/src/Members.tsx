import { useEffect, useState, type FormEvent } from 'react'
import { usePageRefresh } from './usePageRefresh'
import {
  decideCardRequest, errorMessage, findMembers, getCardRequests, getMember, issueCard, setMemberStatus,
  type Account, type CardRequest, type MemberDetails,
} from './api'
import { CARD_REASONS, LibraryCard } from './Cards'
import { PendingRegistrations } from './PendingRegistrations'

function statusLabel(status: Account['status']) {
  if (status === 'deactivated') return 'closed'
  return status
}

// Librarians: see all students, filter or search by ID/name/email, inspect loans & fines,
// issue/reissue cards, and suspend, reactivate or close accounts (graduated or left university).
export function Members() {
  const [statusFilter, setStatusFilter] = useState('')
  const [words, setWords] = useState('')
  const [appliedWords, setAppliedWords] = useState('')
  const [members, setMembers] = useState<Account[] | null>(null)
  const [listError, setListError] = useState('')
  const [chosenId, setChosenId] = useState<number | null>(null)
  const [revision, setRevision] = useState(0)
  const { revision: pageRevision } = usePageRefresh()

  useEffect(() => {
    let current = true
    findMembers(appliedWords, statusFilter)
      .then(rows => { if (current) { setMembers(rows); setListError('') } })
      .catch((cause: Error) => { if (current) setListError(cause.message) })
    return () => { current = false }
  }, [appliedWords, statusFilter, revision, pageRevision])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAppliedWords(words.trim())
  }

  function handleSearchInput(next: string) {
    setWords(next)
    // Clearing the box brings back the full member list automatically.
    if (next.trim() === '' && appliedWords !== '') setAppliedWords('')
  }

  function clearSearch() {
    setWords('')
    setAppliedWords('')
    setStatusFilter('')
  }

  // After a change (new card, suspension, account closed, approval), reload the list, requests and open member.
  function changed() {
    setRevision(value => value + 1)
  }

  return <section>
    <div className="page-heading"><h1>Members</h1></div>
    <CardRequests revision={revision} onDecided={changed} onOpen={setChosenId} />
    <form className="member-search" onSubmit={search}>
      <label className="form-field">Member status
        <select value={statusFilter} onChange={event => { setMembers(null); setStatusFilter(event.target.value) }}>
          <option value="">All members</option>
          <option value="active">Active</option>
          <option value="pending">Pending approval</option>
          <option value="suspended">Suspended</option>
          <option value="deactivated">Closed</option>
        </select>
      </label>
      <label className="form-field">Student ID, name or email
        <input type="search" value={words} onChange={event => handleSearchInput(event.target.value)}
          placeholder="e.g. 2211042 or Rahim" />
      </label>
      <button type="submit" className="button-primary">Find</button>
      {(appliedWords !== '' || statusFilter !== '') && (
        <button type="button" className="button-secondary" onClick={clearSearch}>Show all</button>
      )}
    </form>
    {listError && <p className="form-error" role="alert">Could not load members. {listError}</p>}
    {!listError && members === null && <p role="status">Loading members…</p>}
    {chosenId !== null && <MemberPanel key={chosenId} accountId={chosenId} revision={revision}
      onChanged={changed} onClose={() => setChosenId(null)} />}
    {members !== null && <>
      <p className="result-count" role="status">
        {members.length} {members.length === 1 ? 'student' : 'students'}
        {appliedWords ? ` matching “${appliedWords}”` : ''}
      </p>
      {members.length === 0 ? <p className="empty" role="status">No members match this view.</p> : (
        <ul className="records">
          {members.map(account => <li key={account.account_id} className="catalogue-row">
            <div className="record-title"><strong>{account.name}</strong><p>{account.email}</p></div>
            <div className="record-meta">{account.student_no} · {statusLabel(account.status)}</div>
            <div className="availability">
              <button type="button" className="button-link" onClick={() => setChosenId(account.account_id)}>
                {chosenId === account.account_id ? 'Viewing' : 'Open'}
              </button>
            </div>
          </li>)}
        </ul>
      )}
    </>}
    <PendingRegistrations onApproved={changed} />
  </section>
}

// One student: details, card, card history, open loans, unpaid fines and what a librarian can do.
function MemberPanel({ accountId, revision, onChanged, onClose }: {
  accountId: number
  revision: number
  onChanged: () => void
  onClose: () => void
}) {
  const [member, setMember] = useState<MemberDetails | null>(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    getMember(accountId)
      .then(found => { if (current) { setMember(found); setLoadError('') } })
      .catch((cause: Error) => { if (current) setLoadError(cause.message) })
    return () => { current = false }
  }, [accountId, revision])

  if (loadError) return <p className="form-error" role="alert">{loadError}</p>
  if (!member) return <p role="status">Loading the member…</p>

  const name = member.name
  const activeCard = member.cards.find(card => card.status === 'active') ?? null
  let fineTotal = 0
  for (const fine of member.unpaid_fines) fineTotal += Number(fine.fine_amount)

  // The two lines of the details list, as plain sentences.
  let loansText = 'None'
  if (member.open_loans.length > 0) {
    loansText = member.open_loans.map(loan => `${loan.title}, copy ${loan.barcode} (due ${loan.due_date})`).join('; ')
  }
  let finesText = 'None'
  if (member.unpaid_fines.length === 1) finesText = `${fineTotal} Tk on 1 loan (clear fine & return on Circulation or Fines)`
  if (member.unpaid_fines.length > 1) finesText = `${fineTotal} Tk on ${member.unpaid_fines.length} loans (clear fine & return on Circulation or Fines)`

  async function newCard() {
    let question = `Issue a library card to ${name}?`
    if (activeCard) question = `Reissue the card? ${activeCard.card_no} stops working and ${name} gets a new number.`
    if (!window.confirm(question)) return
    await act(async () => {
      const card = await issueCard(accountId)
      setNotice(`Card ${card.card_no} issued, valid until ${card.expires_on}.`)
    })
  }

  async function changeStatus(status: 'active' | 'suspended' | 'deactivated') {
    if (status === 'suspended' && !window.confirm(`Suspend ${name}? They will be signed out and unable to borrow until reactivated.`)) return
    if (status === 'deactivated' && !window.confirm(`Close ${name}’s account (graduated or left university)? Open holds and pending card requests will be cancelled, and they will be signed out.`)) return
    if (status === 'active' && member?.status === 'deactivated' && !window.confirm(`Reactivate ${name}’s closed account?`)) return
    await act(async () => {
      await setMemberStatus(accountId, status)
      if (status === 'active') setNotice(`${name} is active and can sign in.`)
      else if (status === 'suspended') setNotice(`${name} is suspended and signed out.`)
      else setNotice(`${name}’s account is closed (deactivated) and signed out.`)
    })
  }

  // Runs one librarian action, then loads the member again.
  async function act(work: () => Promise<void>) {
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      await work()
      onChanged()
    } catch (cause) {
      setActionError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="member-panel" aria-labelledby="member-title">
    <div>
      <div className="page-heading">
        <h2 id="member-title">{member.name}</h2>
        <button type="button" className="button-link" onClick={onClose}>Close panel</button>
      </div>
      <dl className="profile-details">
        <div><dt>Student ID</dt><dd>{member.student_no}</dd></div>
        <div><dt>Email</dt><dd>{member.email}</dd></div>
        {member.phone && <div><dt>Phone</dt><dd>{member.phone}</dd></div>}
        <div><dt>Status</dt><dd>{statusLabel(member.status)}</dd></div>
        <div><dt>Open loans</dt><dd>{loansText}</dd></div>
        <div><dt>Unpaid fines</dt><dd>{finesText}</dd></div>
      </dl>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      <div className="member-actions">
        {member.status === 'active' && <button type="button" className="button-primary" disabled={busy} onClick={newCard}>
          {activeCard ? 'Reissue card' : 'Issue a card'}
        </button>}
        {member.status === 'active' && <button type="button" className="button-secondary" disabled={busy} onClick={() => changeStatus('suspended')}>Suspend</button>}
        {member.status === 'pending' && <button type="button" className="button-primary" disabled={busy} onClick={() => changeStatus('active')}>Approve</button>}
        {(member.status === 'suspended' || member.status === 'deactivated') && (
          <button type="button" className="button-primary" disabled={busy} onClick={() => changeStatus('active')}>Reactivate</button>
        )}
        {member.status !== 'deactivated' && (
          <button type="button" className="button-secondary" disabled={busy} onClick={() => changeStatus('deactivated')}>Close account</button>
        )}
      </div>
      {member.status !== 'deactivated' && (member.open_loans.length > 0 || member.unpaid_fines.length > 0) && (
        <p className="result-count">Return all open books and settle unpaid fines before closing this account.</p>
      )}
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

// Card requests waiting for a librarian. Every librarian sees them until one decides.
function CardRequests({ revision, onDecided, onOpen }: {
  revision: number
  onDecided: () => void
  onOpen: (accountId: number) => void
}) {
  const [requests, setRequests] = useState<CardRequest[]>([])
  const { revision: pageRevision } = usePageRefresh()

  useEffect(() => {
    let current = true
    getCardRequests('pending')
      .then(rows => { if (current) setRequests(rows) })
      .catch(() => { if (current) setRequests([]) })
    return () => { current = false }
  }, [revision, pageRevision])

  if (requests.length === 0) return null
  return <section className="request-panel" aria-labelledby="requests-title">
    <h2 id="requests-title">Card requests <small>{requests.length} waiting</small></h2>
    <p className="result-count">Reissuing gives the student a new card number at once; they collect the card at the desk. A rejected student is asked to come to the desk too.</p>
    <ul className="request-list">
      {requests.map(request => <RequestRow key={request.request_id} request={request} onDecided={onDecided} onOpen={onOpen} />)}
    </ul>
  </section>
}

// One request: who asked, why, and the two decisions.
function RequestRow({ request, onDecided, onOpen }: {
  request: CardRequest
  onDecided: () => void
  onOpen: (accountId: number) => void
}) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function decide(decision: 'reissue' | 'reject') {
    let question = `Reject ${request.name}'s request?`
    if (decision === 'reissue') {
      question = `Reissue a card for ${request.name}?`
      if (request.current_card) question += ` ${request.current_card} stops working.`
    }
    if (!window.confirm(question)) return
    setBusy(true)
    setError('')
    try {
      await decideCardRequest(request.request_id, decision, note.trim())
      onDecided()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return <li className="request-row">
    <div>
      <strong>{request.name}</strong> <small>{request.student_no}</small>
      <p className="result-count">{CARD_REASONS[request.reason]} · sent {request.requested_at.slice(0, 10)} · current card {request.current_card ?? 'none'}</p>
      {request.details && <p className="request-details">“{request.details}”</p>}
      <button type="button" className="button-link" onClick={() => onOpen(request.account_id)}>Open member</button>
    </div>
    <div className="request-decide">
      <input value={note} onChange={event => setNote(event.target.value)} maxLength={255} disabled={busy}
        placeholder="Note to the student (optional)" aria-label={`Note to ${request.name}`} />
      <button type="button" className="button-primary" disabled={busy} onClick={() => decide('reissue')}>Reissue card</button>
      <button type="button" className="button-secondary" disabled={busy} onClick={() => decide('reject')}>Reject</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </li>
}

import { useEffect, useState, type FormEvent } from 'react'
import { usePageRefresh } from './usePageRefresh'
import { api, errorMessage } from './api'
import { BookDetails } from './BookDetails'

type Loan = {
  loan_id: number
  book_id: number
  title: string
  barcode: string
  name: string
  issued_at: string
  due_date: string
  returned_at: string | null
  renewal_status: 'none' | 'requested' | 'approved' | 'declined'
  can_request_renewal: 0 | 1
  days_overdue: number
  fine_amount: number
  fine_paid: 0 | 1
  blocks_borrowing: 0 | 1
  waiting: number
}

type LoanReceipt = { loan_id: number; due_date: string }
type ReturnReceipt = {
  loan_id: number
  fine_amount: number
  replaced_card: string | null
  new_card: { card_no: string; expires_on: string } | null
}

function returnButtonLabel(loan: Loan, busy: string) {
  if (busy === `return-${loan.loan_id}`) return 'Returning…'
  if (Number(loan.fine_amount) > 0 && !Number(loan.fine_paid)) {
    return `Return & pay ${loan.fine_amount} Tk`
  }
  return 'Return copy'
}

export function Loans({ librarian }: { librarian: boolean }) {
  const [filter, setFilter] = useState('open')
  const { revision, reload } = usePageRefresh()
  const [rows, setRows] = useState<Loan[] | null>(null)
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState('')
  const [openBookId, setOpenBookId] = useState<number | null>(null)

  useEffect(() => {
    let current = true
    let query = ''
    if (filter === 'requested') query = '?renewal=requested'
    else if (filter !== 'all') query = `?status=${filter}`
    api<Loan[]>(`/api/loans${query}`)
      .then(loans => { if (current) { setRows(loans); setListError('') } })
      .catch((error: Error) => { if (current) setListError(error.message) })
    return () => { current = false }
  }, [filter, revision])

  function refresh() {
    setRows(null)
    setListError('')
    reload()
  }

  function changeFilter(value: string) {
    setRows(null)
    setListError('')
    setFilter(value)
  }

  // Every desk or student action has the same finish: show its receipt, then reload the list.
  async function saveAction(action: string, send: () => Promise<string>) {
    if (busy) return
    setBusy(action)
    setActionError('')
    setReceipt('')
    try {
      setReceipt(await send())
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy('')
    }
  }

  function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const barcode = String(fields.get('copy_barcode')).trim()
    const student = String(fields.get('student_no')).trim()
    saveAction('issue', async () => {
      const loan = await api<LoanReceipt>('/api/loans', 'POST', { copy_barcode: barcode, student_no: student })
      form.reset()
      return `Issued copy ${barcode} to student ${student}. Loan #${loan.loan_id} is due ${loan.due_date}.`
    })
  }

  function returnCopy(loan: Loan) {
    const fine = !Number(loan.fine_paid) ? Number(loan.fine_amount) : 0
    const prompt = fine > 0
      ? `Return “${loan.title}”, copy ${loan.barcode}, and record ${fine} Tk fine paid by ${loan.name}?`
      : `Return “${loan.title}”, copy ${loan.barcode}, from ${loan.name}?`
    if (!window.confirm(prompt)) return
    saveAction(`return-${loan.loan_id}`, async () => {
      const done = await api<ReturnReceipt>(`/api/loans/${loan.loan_id}/return`, 'PATCH')
      let message = done.fine_amount > 0
        ? `Returned “${loan.title}”, copy ${loan.barcode}, and recorded ${done.fine_amount} Tk fine for ${loan.name}.`
        : `Returned “${loan.title}”, copy ${loan.barcode}, for ${loan.name}.`
      if (done.new_card) {
        message += ` Borrowing is unblocked and card ${done.new_card.card_no} was issued`
        message += done.replaced_card ? ` in place of ${done.replaced_card}.` : '.'
      }
      return message
    })
  }

  function requestRenewal(loan: Loan) {
    saveAction('renewal', async () => {
      await api(`/api/loans/${loan.loan_id}/renewal`, 'PATCH')
      return `Renewal requested for copy ${loan.barcode}. The due date stays ${loan.due_date} until approval.`
    })
  }

  function decideRenewal(loan: Loan, decision: 'approved' | 'declined') {
    saveAction('renewal', async () => {
      const updated = await api<LoanReceipt>(`/api/loans/${loan.loan_id}/renewal/verdict`, 'PATCH', { decision })
      return `Renewal ${decision} for copy ${loan.barcode}. Due ${updated.due_date}.`
    })
  }

  return <section>
    <div className="page-heading"><h1>{librarian ? 'Circulation' : 'My loans'}</h1></div>
    {librarian && <section className="issue-panel" aria-labelledby="issue-title">
      <h2 id="issue-title">Issue a book</h2>
      <form className="issue-form" onSubmit={issue}>
        <label className="form-field">Copy barcode<input name="copy_barcode" maxLength={30} required disabled={Boolean(busy)} /></label>
        <label className="form-field">Student ID<input name="student_no" maxLength={20} required disabled={Boolean(busy)} placeholder="e.g. 2211042" /></label>
        <button className="button-primary" disabled={Boolean(busy)} type="submit">{busy === 'issue' ? 'Issuing…' : 'Issue book'}</button>
      </form>
    </section>}
    {receipt && <p className="form-notice" role="status">{receipt}</p>}
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    <div className="loan-filters">
      <label className="form-field">Loan status
        <select value={filter} disabled={Boolean(busy)} onChange={event => changeFilter(event.target.value)}>
          <option value="open">Open</option><option value="overdue">Overdue</option>
          <option value="returned">Returned</option><option value="all">All loans</option>
          <option value="requested">Renewal requests</option>
        </select>
      </label>
    </div>
    {listError && <div className="form-error" role="alert">Could not load loans. {listError} <button onClick={refresh}>Retry</button></div>}
    {!listError && rows === null && <p role="status">Loading loans…</p>}
    {rows?.length === 0 && <p className="empty" role="status">No loans match this view.</p>}
    {rows && rows.length > 0 && <>
        <p className="result-count" role="status">{rows.length} {rows.length === 1 ? 'loan' : 'loans'}</p>
        <ul className="records">
          {rows.map(loan => <li className="catalogue-row" key={loan.loan_id}>
            <div className="record-title">
              <h2><button type="button" className="title-link" onClick={() => setOpenBookId(loan.book_id)}>{loan.title}</button></h2>
              <p>{librarian && `${loan.name} · `}Copy {loan.barcode}</p>
            </div>
            <div className="record-meta">Issued {loan.issued_at.slice(0, 10)}</div>
            <div className="availability">
              <span>{loan.returned_at ? `Returned ${loan.returned_at.slice(0, 10)}` : `Due ${loan.due_date}`}</span>
              {!loan.returned_at && Number(loan.fine_amount) > 0 && !Number(loan.fine_paid) && (
                <small>{loan.fine_amount} Tk fine · {loan.days_overdue} days late{Number(loan.blocks_borrowing) ? ' · blocks borrowing' : ''}</small>
              )}
              {loan.renewal_status !== 'none' && <small>Renewal {loan.renewal_status}</small>}
              {!librarian && Number(loan.can_request_renewal) === 1 && <button className="button-link" type="button" disabled={Boolean(busy)}
                onClick={() => requestRenewal(loan)}>Request renewal</button>}
              {librarian && !loan.returned_at && loan.renewal_status === 'requested' && <>
                <small>Active holds on this title: {loan.waiting}</small>
                <button className="button-link" type="button" disabled={Boolean(busy)} onClick={() => decideRenewal(loan, 'approved')}>Approve renewal</button>
                <button className="button-link" type="button" disabled={Boolean(busy)} onClick={() => decideRenewal(loan, 'declined')}>Decline renewal</button>
              </>}
              {librarian && !loan.returned_at && <button className="button-link" type="button" disabled={Boolean(busy)}
                aria-label={`Return copy ${loan.barcode} of ${loan.title}`} onClick={() => returnCopy(loan)}>
                {returnButtonLabel(loan, busy)}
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

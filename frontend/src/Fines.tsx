import { useEffect, useState } from 'react'
import { usePageRefresh } from './usePageRefresh'
import { api, errorMessage } from './api'
import { BookDetails } from './BookDetails'

type Fine = {
  loan_id: number
  book_id: number
  name: string
  title: string
  barcode: string
  due_date: string
  returned_at: string | null
  days_overdue: number
  fine_amount: number
  is_paid: 0 | 1
  blocks_borrowing: 0 | 1
}

type Payment = Fine & {
  copy_returned: boolean
  replaced_card: string | null
  new_card: { card_no: string; expires_on: string } | null
}

function fineState(fine: Fine) {
  if (Number(fine.is_paid)) return 'Paid'
  if (Number(fine.blocks_borrowing)) return 'Unpaid · blocks borrowing'
  return 'Unpaid'
}

function payButtonLabel(fine: Fine, busy: number | null) {
  if (busy === fine.loan_id) return 'Clearing…'
  if (fine.returned_at) return 'Clear fine'
  return 'Clear fine & return'
}

export function Fines({ librarian }: { librarian: boolean }) {
  const [filter, setFilter] = useState('unpaid')
  const [student, setStudent] = useState('')   // librarians: one student's ID or name
  const { revision, reload } = usePageRefresh()
  const [rows, setRows] = useState<Fine[] | null>(null)
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const [openBookId, setOpenBookId] = useState<number | null>(null)

  useEffect(() => {
    let current = true
    const query = new URLSearchParams()
    if (filter !== 'all') query.set('status', filter)
    if (student.trim() !== '') query.set('student', student.trim())
    api<Fine[]>(`/api/fines?${query}`)
      .then(fines => { if (current) { setRows(fines); setListError('') } })
      .catch((error: Error) => { if (current) setListError(error.message) })
    return () => { current = false }
  }, [filter, student, revision])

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

  async function pay(fine: Fine) {
    if (busy !== null) return
    const prompt = fine.returned_at
      ? `Clear ${fine.fine_amount} Tk fine for ${fine.name} on “${fine.title}”?`
      : `Return “${fine.title}” (copy ${fine.barcode}) and clear ${fine.fine_amount} Tk fine for ${fine.name}?`
    if (!window.confirm(prompt)) return
    setBusy(fine.loan_id)
    setActionError('')
    setReceipt('')
    try {
      const paid = await api<Payment>('/api/fines', 'POST', { loan_id: fine.loan_id })
      let message = paid.copy_returned
        ? `Returned copy ${fine.barcode} and cleared ${paid.fine_amount} Tk fine for ${fine.name} (loan #${paid.loan_id}).`
        : `Cleared ${paid.fine_amount} Tk fine for ${fine.name} (loan #${paid.loan_id}).`
      if (paid.new_card) {
        message += ` Borrowing is unblocked and card ${paid.new_card.card_no} was issued`
        message += paid.replaced_card ? ` in place of ${paid.replaced_card}.` : '.'
      }
      setReceipt(message)
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return <section>
    <div className="page-heading"><h1>{librarian ? 'Fines' : 'My fines'}</h1></div>
    <p className="result-count">
      100 Tk for 1–10 days late, 200 Tk for 11–30, 300 Tk for 31 or more. Clearing a fine also returns the copy to the shelf; clearing a 31+ day fine reissues the library card.
    </p>
    {receipt && <p className="form-notice" role="status">{receipt}</p>}
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    <div className="loan-filters">
      <label className="form-field">Fine status
        <select value={filter} disabled={busy !== null} onChange={event => changeFilter(event.target.value)}>
          <option value="unpaid">Unpaid</option><option value="blocking">Blocking borrowing</option>
          <option value="paid">Paid</option><option value="all">All fines</option>
        </select>
      </label>
      {librarian && <label className="form-field">Student ID or name
        <input type="search" value={student} onChange={event => setStudent(event.target.value)} placeholder="e.g. 2211045" />
      </label>}
    </div>
    {listError && <div className="form-error" role="alert">Could not load fines. {listError} <button onClick={refresh}>Retry</button></div>}
    {!listError && rows === null && <p role="status">Loading fines…</p>}
    {rows?.length === 0 && <p className="empty" role="status">No fines match this view.</p>}
    {rows && rows.length > 0 && <>
        <p className="result-count" role="status">{rows.length} {rows.length === 1 ? 'fine' : 'fines'}</p>
        <ul className="records">
          {rows.map(fine => <li className="catalogue-row" key={fine.loan_id}>
            <div className="record-title">
              <h2><button type="button" className="title-link" onClick={() => setOpenBookId(fine.book_id)}>{fine.title}</button></h2>
              <p>{librarian && `${fine.name} · `}Loan #{fine.loan_id} · Copy {fine.barcode}</p>
            </div>
            <div className="record-meta">Due {fine.due_date} · {fine.days_overdue} days late{fine.returned_at ? '' : ', still out'}</div>
            <div className="availability">
              <span>{fine.fine_amount} Tk · {fineState(fine)}</span>
              {/* Returning an overdue book and recording its fine happen together at the desk. */}
              {!librarian && !Number(fine.is_paid) && <small>Return the book and clear fine at the desk</small>}
              {librarian && !Number(fine.is_paid) && <button className="button-link" type="button" disabled={busy !== null}
                aria-label={`Clear fine and return copy for loan ${fine.loan_id}, ${fine.name}`} onClick={() => pay(fine)}>
                {payButtonLabel(fine, busy)}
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

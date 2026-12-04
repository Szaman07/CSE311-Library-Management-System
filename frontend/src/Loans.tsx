import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage, onReturnToPage } from './api'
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
}

type IssuedLoan = { loan_id: number; due_date: string }

export function Loans({ librarian }: { librarian: boolean }) {
  const [filter, setFilter] = useState('open')
  const [revision, setRevision] = useState(0)
  const [rows, setRows] = useState<Loan[] | null>(null)
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState<'issue' | number | null>(null)
  const [openBookId, setOpenBookId] = useState<number | null>(null)

  useEffect(() => {
    let current = true
    const query = filter === 'all' ? '' : `?status=${filter}`
    api<Loan[]>(`/api/loans${query}`)
      .then(loans => { if (current) { setRows(loans); setListError('') } })
      .catch((error: Error) => { if (current) setListError(error.message) })
    return () => { current = false }
  }, [filter, revision])

  // Load the loans again when you come back to this page, so changes made in the other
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

  function changeFilter(value: string) {
    setRows(null)
    setListError('')
    setFilter(value)
  }

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy !== null) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const barcode = String(fields.get('copy_barcode')).trim()
    const student = String(fields.get('student_no')).trim()
    setBusy('issue')
    setActionError('')
    setReceipt('')
    try {
      const loan = await api<IssuedLoan>('/api/loans', 'POST', {
        copy_barcode: barcode,
        student_no: student,
      })
      setReceipt(`Issued copy ${barcode} to student ${student}. Loan #${loan.loan_id} is due ${loan.due_date}.`)
      form.reset()
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  async function returnCopy(loan: Loan) {
    if (busy !== null) return
    if (!window.confirm(`Return “${loan.title}”, copy ${loan.barcode}, from ${loan.name}?`)) return
    setBusy(loan.loan_id)
    setActionError('')
    setReceipt('')
    try {
      await api(`/api/loans/${loan.loan_id}/return`, 'PATCH')
      setReceipt(`Returned “${loan.title}”, copy ${loan.barcode}, for ${loan.name}.`)
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return <section>
    <div className="page-heading"><h1>{librarian ? 'Circulation' : 'My loans'}</h1></div>
    {librarian && <section className="issue-panel" aria-labelledby="issue-title">
      <h2 id="issue-title">Issue a book</h2>
      <form className="issue-form" onSubmit={issue}>
        <label className="form-field">Copy barcode<input name="copy_barcode" maxLength={30} required disabled={busy !== null} /></label>
        <label className="form-field">Student ID<input name="student_no" maxLength={20} required disabled={busy !== null} placeholder="e.g. 2211042" /></label>
        <button className="button-primary" disabled={busy !== null} type="submit">{busy === 'issue' ? 'Issuing…' : 'Issue book'}</button>
      </form>
    </section>}
    {receipt && <p className="form-notice" role="status">{receipt}</p>}
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    <div className="loan-filters">
      <label className="form-field">Loan status
        <select value={filter} disabled={busy !== null} onChange={event => changeFilter(event.target.value)}>
          <option value="open">Open</option><option value="overdue">Overdue</option>
          <option value="returned">Returned</option><option value="all">All loans</option>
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
              {librarian && !loan.returned_at && <button className="button-link" type="button" disabled={busy !== null}
                aria-label={`Return copy ${loan.barcode} of ${loan.title}`} onClick={() => returnCopy(loan)}>
                {busy === loan.loan_id ? 'Returning…' : 'Return copy'}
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

import { useEffect, useState, type FormEvent } from 'react'
import { usePageRefresh } from './usePageRefresh'
import { api, errorMessage, type Account } from './api'
import { BookDetails } from './BookDetails'

type SuggestedBook = {
  book_id: number
  title: string
  authors: string | null
  total_copies: number
  available_copies: number
}

type BookCopies = {
  book_id: number
  title: string
  authors: { author_id: number; name: string }[]
  copies: { copy_id: number; barcode: string; shelf_mark: string | null; status: string }[]
}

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
    return `Return & clear (${loan.fine_amount} Tk)`
  }
  return 'Return copy'
}

function copyStatusLabel(status: string) {
  if (status === 'available') return 'Available'
  if (status === 'on_loan') return 'On loan'
  return 'Withdrawn'
}

function memberStatusLabel(status: Account['status']) {
  if (status === 'pending') return 'Pending approval'
  if (status === 'suspended') return 'Suspended'
  if (status === 'deactivated') return 'Closed'
  return 'Active'
}

// Desk form to issue a book: type a title/author (or scan a barcode) to pick an available copy,
// and type a student's name (or ID) to fill their student ID automatically.
function IssueBookPanel({ busy, onIssue, onValidationError }: {
  busy: string
  onIssue: (barcode: string, studentNo: string, studentName: string, reset: () => void) => void
  onValidationError: (message: string) => void
}) {
  const [bookInput, setBookInput] = useState('')
  const [bookHits, setBookHits] = useState<SuggestedBook[]>([])
  const [bookMenuOpen, setBookMenuOpen] = useState(false)
  const [pickedBook, setPickedBook] = useState<BookCopies | null>(null)
  const [loadingCopies, setLoadingCopies] = useState(false)
  const [copiesError, setCopiesError] = useState('')
  const [selectedBarcode, setSelectedBarcode] = useState('')

  const [studentInput, setStudentInput] = useState('')
  const [studentHits, setStudentHits] = useState<Account[]>([])
  const [studentMenuOpen, setStudentMenuOpen] = useState(false)
  const [pickedStudent, setPickedStudent] = useState<Account | null>(null)

  // Suggest matching books when the librarian types a title or author name.
  useEffect(() => {
    const query = bookInput.trim()
    if (!query || pickedBook !== null) {
      setBookHits([])
      return
    }
    let current = true
    const timer = window.setTimeout(() => {
      api<SuggestedBook[]>(`/api/books?q=${encodeURIComponent(query)}`)
        .then(books => { if (current) setBookHits(books.slice(0, 8)) })
        .catch(() => { if (current) setBookHits([]) })
    }, 180)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [bookInput, pickedBook])

  // Suggest matching students when the librarian types a name or student ID.
  useEffect(() => {
    const query = studentInput.trim()
    if (!query || pickedStudent !== null) {
      setStudentHits([])
      return
    }
    let current = true
    const timer = window.setTimeout(() => {
      api<Account[]>(`/api/accounts?role=student&q=${encodeURIComponent(query)}`)
        .then(members => {
          if (!current) return
          // Show active students first so eligible borrowers are easiest to pick.
          const active: Account[] = []
          const inactive: Account[] = []
          for (const member of members) {
            if (member.status === 'active') active.push(member)
            else inactive.push(member)
          }
          setStudentHits([...active, ...inactive].slice(0, 8))
        })
        .catch(() => { if (current) setStudentHits([]) })
    }, 180)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [studentInput, pickedStudent])

  function chooseBook(book: SuggestedBook) {
    setBookMenuOpen(false)
    setBookHits([])
    setSelectedBarcode('')
    setBookInput(book.title)
    setCopiesError('')
    setLoadingCopies(true)
    api<BookCopies>(`/api/books/${book.book_id}`)
      .then(details => {
        setPickedBook(details)
        setLoadingCopies(false)
      })
      .catch(cause => {
        setCopiesError(errorMessage(cause))
        setLoadingCopies(false)
      })
  }

  function chooseCopy(barcode: string) {
    setSelectedBarcode(barcode)
    setBookInput(barcode)
    onValidationError('')
  }

  function clearBook() {
    setPickedBook(null)
    setSelectedBarcode('')
    setBookInput('')
    setBookHits([])
    setCopiesError('')
  }

  function chooseStudent(student: Account) {
    if (student.status !== 'active' || !student.student_no) return
    setPickedStudent(student)
    setStudentInput(student.student_no)
    setStudentMenuOpen(false)
    setStudentHits([])
    onValidationError('')
  }

  function resetForm() {
    setBookInput('')
    setBookHits([])
    setBookMenuOpen(false)
    setPickedBook(null)
    setLoadingCopies(false)
    setCopiesError('')
    setSelectedBarcode('')
    setStudentInput('')
    setStudentHits([])
    setStudentMenuOpen(false)
    setPickedStudent(null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pickedBook && !selectedBarcode) {
      onValidationError('Select an available copy of this book below before issuing.')
      return
    }
    const barcode = (selectedBarcode || bookInput).trim()
    const student = studentInput.trim()
    if (!barcode) {
      onValidationError('Search for a book and select a copy, or enter a copy barcode.')
      return
    }
    if (!pickedStudent && !/^[0-9]+$/.test(student)) {
      onValidationError('Select a student from the suggestions, or enter their student ID.')
      return
    }
    onIssue(barcode, student, pickedStudent ? pickedStudent.name : '', resetForm)
  }

  let availableCopies = 0
  if (pickedBook) {
    for (const copy of pickedBook.copies) {
      if (copy.status === 'available') availableCopies++
    }
  }

  return (
    <section className="issue-panel" aria-labelledby="issue-title">
      <h2 id="issue-title">Issue a book</h2>
      <form className="issue-form" onSubmit={submit}>
        <div className="suggest-field">
          <label className="form-field">Book, author, or copy barcode
            <input
              name="copy_barcode"
              value={bookInput}
              autoComplete="off"
              maxLength={120}
              required
              disabled={Boolean(busy)}
              placeholder="Search title or author, or type barcode…"
              onFocus={() => { if (!pickedBook && bookInput.trim()) setBookMenuOpen(true) }}
              onBlur={() => setBookMenuOpen(false)}
              onKeyDown={event => { if (event.key === 'Escape') setBookMenuOpen(false) }}
              onChange={event => {
                setBookInput(event.target.value)
                setPickedBook(null)
                setSelectedBarcode('')
                setCopiesError('')
                setBookMenuOpen(true)
              }}
            />
          </label>
          {pickedBook && selectedBarcode && (
            <small className="picked-hint">Selected: {pickedBook.title} · Copy {selectedBarcode}</small>
          )}
          {bookMenuOpen && !pickedBook && bookHits.length > 0 && (
            <ul className="suggest-menu" role="listbox" aria-label="Suggested books">
              {bookHits.map(book => (
                <li key={book.book_id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    className="suggest-option"
                    onMouseDown={event => { event.preventDefault(); chooseBook(book) }}
                  >
                    <span className="suggest-main">
                      <strong>{book.title}</strong>
                      <small>{book.authors ?? 'Author not listed'}</small>
                    </span>
                    <span className={Number(book.available_copies) > 0 ? 'suggest-stock in-stock' : 'suggest-stock'}>
                      {book.available_copies} of {book.total_copies} on shelf
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="suggest-field">
          <label className="form-field">Student (name or ID)
            <input
              name="student_no"
              value={studentInput}
              autoComplete="off"
              maxLength={100}
              required
              disabled={Boolean(busy)}
              placeholder="Type student name or ID, e.g. Rahim or 2211042"
              onFocus={() => { if (!pickedStudent && studentInput.trim()) setStudentMenuOpen(true) }}
              onBlur={() => setStudentMenuOpen(false)}
              onKeyDown={event => { if (event.key === 'Escape') setStudentMenuOpen(false) }}
              onChange={event => {
                setStudentInput(event.target.value)
                setPickedStudent(null)
                setStudentMenuOpen(true)
              }}
            />
          </label>
          {pickedStudent && (
            <small className="picked-hint">Selected: {pickedStudent.name} ({pickedStudent.student_no})</small>
          )}
          {studentMenuOpen && !pickedStudent && studentHits.length > 0 && (
            <ul className="suggest-menu" role="listbox" aria-label="Suggested students">
              {studentHits.map(student => {
                const eligible = student.status === 'active' && Boolean(student.student_no)
                return (
                  <li key={student.account_id} role="option" aria-selected={false}>
                    <button
                      type="button"
                      className="suggest-option"
                      disabled={!eligible}
                      onMouseDown={event => {
                        event.preventDefault()
                        if (eligible) chooseStudent(student)
                      }}
                    >
                      <span className="suggest-main">
                        <strong>{student.name}</strong>
                        <small>{student.email}</small>
                      </span>
                      <span className="suggest-id">
                        {student.student_no}
                        {!eligible && ` · ${memberStatusLabel(student.status)}`}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <button className="button-primary" disabled={Boolean(busy)} type="submit">
          {busy === 'issue' ? 'Issuing…' : 'Issue book'}
        </button>
      </form>

      {loadingCopies && <p className="result-count" role="status">Loading copies…</p>}
      {copiesError && <p className="form-error" role="alert">{copiesError}</p>}

      {pickedBook && (
        <div className="copy-picker" aria-label={`Copies of ${pickedBook.title}`}>
          <div className="copy-picker-header">
            <div>
              <strong>{pickedBook.title}</strong>
              {pickedBook.authors.length > 0 && (
                <span> — {pickedBook.authors.map(author => author.name).join(', ')}</span>
              )}
            </div>
            <button type="button" className="button-link" onClick={clearBook} disabled={Boolean(busy)}>
              Change book
            </button>
          </div>

          {pickedBook.copies.length === 0 ? (
            <p className="result-count">This book has no physical copies yet.</p>
          ) : (
            <>
              <div className="copy-chips">
                {pickedBook.copies.map(copy => {
                  const available = copy.status === 'available'
                  const selected = selectedBarcode === copy.barcode
                  let chipClass = 'copy-chip'
                  if (selected) chipClass += ' copy-chip-selected'
                  else if (!available) chipClass += ' copy-chip-unavailable'
                  return (
                    <button
                      key={copy.copy_id}
                      type="button"
                      className={chipClass}
                      disabled={!available || Boolean(busy)}
                      aria-pressed={selected}
                      onClick={() => chooseCopy(copy.barcode)}
                    >
                      <strong>{selected ? `✓ ${copy.barcode}` : copy.barcode}</strong>
                      {copy.shelf_mark && <span>Shelf {copy.shelf_mark}</span>}
                      <small>{copyStatusLabel(copy.status)}</small>
                    </button>
                  )
                })}
              </div>
              <p className="copy-picker-note">
                {availableCopies === 0
                  ? 'No available copies are on the shelf right now.'
                  : selectedBarcode
                    ? `Copy ${selectedBarcode} is selected and ready to issue.`
                    : 'Click an available copy above to select it for checkout.'}
              </p>
            </>
          )}
        </div>
      )}
    </section>
  )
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

  function issue(barcode: string, studentNo: string, studentName: string, reset: () => void) {
    saveAction('issue', async () => {
      const loan = await api<LoanReceipt>('/api/loans', 'POST', { copy_barcode: barcode, student_no: studentNo })
      reset()
      const who = studentName ? `${studentName} (${studentNo})` : `student ${studentNo}`
      return `Issued copy ${barcode} to ${who}. Loan #${loan.loan_id} is due ${loan.due_date}.`
    })
  }

  function returnCopy(loan: Loan) {
    const fine = !Number(loan.fine_paid) ? Number(loan.fine_amount) : 0
    const prompt = fine > 0
      ? `Return “${loan.title}”, copy ${loan.barcode}, and clear ${fine} Tk fine for ${loan.name}?`
      : `Return “${loan.title}”, copy ${loan.barcode}, from ${loan.name}?`
    if (!window.confirm(prompt)) return
    saveAction(`return-${loan.loan_id}`, async () => {
      const done = await api<ReturnReceipt>(`/api/loans/${loan.loan_id}/return`, 'PATCH')
      let message = done.fine_amount > 0
        ? `Returned “${loan.title}”, copy ${loan.barcode}, and cleared ${done.fine_amount} Tk fine for ${loan.name}.`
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
    {librarian && <IssueBookPanel busy={busy} onIssue={issue} onValidationError={setActionError} />}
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

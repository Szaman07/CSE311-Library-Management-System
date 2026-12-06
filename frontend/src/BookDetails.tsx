import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { addCopy, coverAddress, errorMessage, getBook, moveBook, uploadCover, type BookDetails as Details, type Section } from './api'
import { SimilarBooks } from './Discovery'
import { PlaceHold } from './Holds'

// Colours for drawn covers, one per section (picked by section_id).
const COVER_COLOURS = ['#143c32', '#6b3e26', '#2e4a7d', '#6a2c4f', '#3d5a2a', '#7a5a12', '#4b3b6b', '#205e5b']

// A book's cover: the picture in backend/public/covers if there is one, otherwise a drawn cover
// with the title and authors on the section's colour.
// version changes after a librarian uploads a new picture, so the browser fetches it again.
export function Cover({ bookId, title, authors, sectionId, large = false, version = 0 }: {
  bookId: number
  title: string
  authors: string | null
  sectionId: number | null
  large?: boolean
  version?: number
}) {
  const [noPicture, setNoPicture] = useState(false)
  let className = 'cover'
  if (large) className = 'cover cover-large'

  if (noPicture) {
    const colour = COVER_COLOURS[(sectionId ?? 0) % COVER_COLOURS.length]
    return <div className={className + ' cover-drawn'} style={{ backgroundColor: colour }} aria-hidden="true">
      <span>{title}</span>
      {authors && <small>{authors}</small>}
    </div>
  }
  let src = coverAddress(bookId)
  if (version > 0) src += '?v=' + version
  return <img className={className} src={src} alt="" loading="lazy" onError={() => setNoPicture(true)} />
}

// The window that opens when you click a book: cover, details and copies.
// With Smart Discovery (discovery = true) it also shows similar books; onOpen switches to one of them.
export function BookDetails({ bookId, librarian, sections, discovery, initialCoverError, onOpen, onClose, onChanged }: {
  bookId: number
  librarian: boolean
  sections: Section[]
  discovery: boolean
  initialCoverError?: string
  onOpen: (bookId: number) => void
  onClose: () => void
  onChanged: () => void
}) {
  const [book, setBook] = useState<Details | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [coverVersion, setCoverVersion] = useState(0)

  useEffect(() => {
    let current = true
    getBook(bookId)
      .then(found => { if (current) setBook(found) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [bookId, revision])

  // The Escape key closes the window.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function moved() {
    setRevision(value => value + 1)
    onChanged()
  }

  let content = <p role="status">Loading the book…</p>
  if (error) {
    content = <p className="form-error" role="alert">{error}</p>
  } else if (book) {
    const authors = book.authors.map(author => author.name).join(', ')
    const onShelf = book.copies.filter(copy => copy.status === 'available').length
    const usable = book.copies.filter(copy => copy.status !== 'withdrawn').length
    const yours = book.your_loan   // students: the copy they have out, or null
    content = <div className="book-page">
      <div>
        <Cover key={coverVersion} bookId={book.book_id} title={book.title} authors={authors} sectionId={book.section_id} large version={coverVersion} />
        {librarian && <ChangeCover bookId={book.book_id} initialError={initialCoverError} onChanged={() => { setCoverVersion(Date.now()); onChanged() }} />}
      </div>
      <div>
        <p className="eyebrow">{book.section ?? 'Not in a section'}</p>
        <h2 id="book-title">{book.title}</h2>
        {book.title_banglish && <p className="byline">{book.title_banglish}</p>}
        <p className="byline">{authors || 'Author unlisted'}</p>
        <dl className="book-facts">
          {book.genre && <div><dt>Genre</dt><dd>{book.genre}</dd></div>}
          {book.published_year && <div><dt>Published</dt><dd>{book.published_year}</dd></div>}
          {book.publisher && <div><dt>Publisher</dt><dd>{book.publisher}</dd></div>}
          <div><dt>ISBN</dt><dd>{book.isbn}</dd></div>
          <div><dt>On the shelf</dt><dd>{onShelf} of {usable} {usable === 1 ? 'copy' : 'copies'}</dd></div>
          {onShelf === 0 && book.expected_back && <div><dt>Expected back</dt><dd>{book.expected_back}</dd></div>}
          {book.holds > 0 && <div><dt>Holds waiting</dt><dd>{book.holds}</dd></div>}
        </dl>
        {book.description && <p className="description">{book.description}</p>}
        {!librarian && yours && <p className="form-notice">You have this book: copy {yours.barcode}, due {yours.due_date}.</p>}
        {!librarian && !yours && onShelf > 0 && <p className="form-notice">On the shelf now: take it to the library desk to borrow it.</p>}
        {!librarian && !yours && onShelf === 0 && <PlaceHold key={`hold-${book.book_id}`} bookId={book.book_id} />}
        {librarian && <CopiesTable book={book} />}
        {librarian && <AddCopy key={`add-${book.book_id}`} bookId={book.book_id} onAdded={moved} />}
        {/* Pages without the section list (sections = []) open the window without this part. */}
        {librarian && sections.length > 0 && <MoveToSection key={`move-${book.book_id}`} book={book} sections={sections} onMoved={moved} />}
        {discovery && <SimilarBooks bookId={book.book_id} librarian={librarian} onOpen={onOpen} />}
      </div>
    </div>
  }

  // Clicking the dark background closes the window; clicks inside it do not.
  return <div className="dialog-backdrop" onClick={onClose}>
    <section className="book-dialog" role="dialog" aria-modal="true" aria-labelledby="book-title"
      onClick={event => event.stopPropagation()}>
      <button type="button" className="dialog-close" onClick={onClose} aria-label="Close" autoFocus>×</button>
      {content}
    </section>
  </div>
}

// Librarians see every copy: its barcode, where it stands and whether it is out.
function CopiesTable({ book }: { book: Details }) {
  return <table className="copies">
    <caption>Copies</caption>
    <thead><tr><th>Barcode</th><th>Shelf</th><th>Status</th></tr></thead>
    <tbody>
      {book.copies.map(copy => <tr key={copy.copy_id}>
        <td>{copy.barcode}</td><td>{copy.shelf_mark ?? '—'}</td><td>{copy.status}</td>
      </tr>)}
    </tbody>
  </table>
}

// Librarians: add a copy of this book: the barcode on its label and the shelf it stands on.
function AddCopy({ bookId, onAdded }: { bookId: number; onAdded: () => void }) {
  const [barcode, setBarcode] = useState('')
  const [shelfMark, setShelfMark] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await addCopy(bookId, barcode.trim(), shelfMark.trim())
      setMessage(`Copy ${barcode.trim()} added.`)
      setBarcode('')
      onAdded()
    } catch (cause) {
      setMessage(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <form className="add-copy" onSubmit={save}>
    <label className="form-field">New copy: barcode
      <input value={barcode} onChange={event => setBarcode(event.target.value)} required maxLength={30} placeholder="e.g. C0600" disabled={busy} />
    </label>
    <label className="form-field">Shelf mark
      <input value={shelfMark} onChange={event => setShelfMark(event.target.value)} maxLength={30} placeholder="e.g. PH-08" disabled={busy} />
    </label>
    <button type="submit" className="button-primary" disabled={busy || barcode.trim() === ''}>{busy ? 'Adding…' : 'Add copy'}</button>
    {message && <p className="result-count" role="status">{message}</p>}
  </form>
}

// Librarians: upload a new cover picture for this book.
function ChangeCover({ bookId, initialError = '', onChanged }: { bookId: number; initialError?: string; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(initialError)

  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setMessage('')
    try {
      await uploadCover(bookId, file)
      setMessage('Cover changed.')
      onChanged()
    } catch (cause) {
      setMessage(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  function handleFilePicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    upload(file)
  }

  return <label className="change-cover">
    <span className="button-link">{busy ? 'Uploading…' : 'Change cover'}</span>
    <input type="file" accept="image/jpeg" disabled={busy} onChange={handleFilePicked} />
    {message && <small role="status">{message}</small>}
  </label>
}

// Librarians: move the book to another section. Its genre stays as it is.
function MoveToSection({ book, sections, onMoved }: { book: Details; sections: Section[]; onMoved: () => void }) {
  const [sectionId, setSectionId] = useState(String(book.section_id ?? ''))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      await moveBook(book.book_id, Number(sectionId))
      setMessage('Moved.')
      onMoved()
    } catch (cause) {
      setMessage(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <div className="move-book">
    <label className="form-field">Section
      <select value={sectionId} onChange={event => setSectionId(event.target.value)} disabled={busy}>
        {book.section_id === null && <option value="">Not in a section</option>}
        {sections.map(section => <option key={section.section_id} value={section.section_id}>{section.name}</option>)}
      </select>
    </label>
    <button type="button" className="button-primary" onClick={save}
      disabled={busy || sectionId === '' || Number(sectionId) === book.section_id}>
      {busy ? 'Moving…' : 'Move to this section'}
    </button>
    {message && <p className="result-count" role="status">{message}</p>}
  </div>
}

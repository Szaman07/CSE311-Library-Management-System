import { useEffect, useState } from 'react'
import { coverAddress, errorMessage, getBook, moveBook, type BookDetails as Details, type Section } from './api'
import { SimilarBooks } from './Discovery'
import { PlaceHold } from './Holds'

// Colours for drawn covers, one per section (picked by genre_id).
const COVER_COLOURS = ['#143c32', '#6b3e26', '#2e4a7d', '#6a2c4f', '#3d5a2a', '#7a5a12', '#4b3b6b', '#205e5b']

// A book's cover: the picture in backend/public/covers if there is one, otherwise a drawn cover
// with the title and authors on the section's colour.
export function Cover({ bookId, title, authors, genreId, large = false }: {
  bookId: number
  title: string
  authors: string | null
  genreId: number | null
  large?: boolean
}) {
  const [noPicture, setNoPicture] = useState(false)
  let className = 'cover'
  if (large) className = 'cover cover-large'

  if (noPicture) {
    const colour = COVER_COLOURS[(genreId ?? 0) % COVER_COLOURS.length]
    return <div className={className + ' cover-drawn'} style={{ background: colour }} aria-hidden="true">
      <span>{title}</span>
      {authors && <small>{authors}</small>}
    </div>
  }
  return <img className={className} src={coverAddress(bookId)} alt="" loading="lazy" onError={() => setNoPicture(true)} />
}

// The window that opens when you click a book: cover, details and copies.
// With Smart Discovery (discovery = true) it also shows similar books; onOpen switches to one of them.
export function BookDetails({ bookId, librarian, sections, discovery, onOpen, onClose, onChanged }: {
  bookId: number
  librarian: boolean
  sections: Section[]
  discovery: boolean
  onOpen: (bookId: number) => void
  onClose: () => void
  onChanged: () => void
}) {
  const [book, setBook] = useState<Details | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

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
    content = <div className="book-page">
      <Cover bookId={book.book_id} title={book.title} authors={authors} genreId={book.genre_id} large />
      <div>
        <p className="eyebrow">{book.genre ?? 'Not in a section'}</p>
        <h2 id="book-title">{book.title}</h2>
        {book.title_banglish && <p className="byline">{book.title_banglish}</p>}
        <p className="byline">{authors || 'Author unlisted'}</p>
        <dl className="book-facts">
          {book.published_year && <div><dt>Published</dt><dd>{book.published_year}</dd></div>}
          {book.publisher && <div><dt>Publisher</dt><dd>{book.publisher}</dd></div>}
          <div><dt>ISBN</dt><dd>{book.isbn}</dd></div>
          <div><dt>On the shelf</dt><dd>{onShelf} of {usable} {usable === 1 ? 'copy' : 'copies'}</dd></div>
          {onShelf === 0 && book.expected_back && <div><dt>Expected back</dt><dd>{book.expected_back}</dd></div>}
          {book.holds > 0 && <div><dt>Holds waiting</dt><dd>{book.holds}</dd></div>}
        </dl>
        {book.description && <p className="description">{book.description}</p>}
        {!librarian && onShelf > 0 && <p className="form-notice">On the shelf now: take it to the library desk to borrow it.</p>}
        {!librarian && onShelf === 0 && <PlaceHold key={book.book_id} bookId={book.book_id} />}
        {librarian && <CopiesTable book={book} />}
        {librarian && <MoveToSection key={book.book_id} book={book} sections={sections} onMoved={moved} />}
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

// Librarians: move the book to another section (changes its genre).
function MoveToSection({ book, sections, onMoved }: { book: Details; sections: Section[]; onMoved: () => void }) {
  const [genreId, setGenreId] = useState(String(book.genre_id ?? ''))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      await moveBook(book.book_id, Number(genreId))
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
      <select value={genreId} onChange={event => setGenreId(event.target.value)} disabled={busy}>
        {book.genre_id === null && <option value="">Not in a section</option>}
        {sections.map(section => <option key={section.genre_id} value={section.genre_id}>{section.name}</option>)}
      </select>
    </label>
    <button type="button" className="button-primary" onClick={save}
      disabled={busy || genreId === '' || Number(genreId) === book.genre_id}>
      {busy ? 'Moving…' : 'Move to this section'}
    </button>
    {message && <p className="result-count" role="status">{message}</p>}
  </div>
}

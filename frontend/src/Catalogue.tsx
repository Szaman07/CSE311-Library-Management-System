import { useEffect, useState } from 'react'
import { usePageRefresh } from './usePageRefresh'
import { getBooks, getSections, type Book, type Section } from './api'
import { AddBook } from './AddBook'
import { BookDetails, Cover } from './BookDetails'
import { ArrangeSections } from './Sections'

// How many books a shelf shows before its "See all" button.
const SHELF_SIZE = 10

// Plain local text match (used when Smart Discovery is off or hasn't answered yet).
function matchesText(book: Book, typed: string) {
  const needle = typed.toLowerCase()
  if (book.title.toLowerCase().includes(needle)) return true
  if (book.title_banglish && book.title_banglish.toLowerCase().includes(needle)) return true
  if (book.authors && book.authors.toLowerCase().includes(needle)) return true
  return false
}

// One book on a shelf or in the results: its cover, title, authors and whether a copy is in.
// Clicking it opens the book's window.
function BookTile({ book, onOpen }: { book: Book; onOpen: (bookId: number) => void }) {
  const onShelf = book.available_copies > 0
  return <li>
    <button type="button" className="book-tile" onClick={() => onOpen(book.book_id)}>
      <Cover bookId={book.book_id} title={book.title} authors={book.authors} sectionId={book.section_id} />
      <strong>{book.title}</strong>
      <small>{book.authors || 'Author unlisted'}</small>
      <small className={onShelf ? 'in-stock' : 'all-out'}>{onShelf ? 'On shelf' : 'All copies out'}</small>
    </button>
  </li>
}

export function Catalogue({ librarian }: { librarian: boolean }) {
  const [books, setBooks] = useState<Book[] | null>(null)
  const [sections, setSections] = useState<Section[]>([])
  const [query, setQuery] = useState('')
  const [sectionId, setSectionId] = useState('')   // '' means every section
  const [genre, setGenre] = useState('')           // '' means every genre
  const [availableOnly, setAvailableOnly] = useState(false)
  const [error, setError] = useState('')
  const { revision, reload } = usePageRefresh()
  const [openBookId, setOpenBookId] = useState<number | null>(null)
  const [coverError, setCoverError] = useState('')
  const [arranging, setArranging] = useState(false)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let current = true
    Promise.all([getBooks(), getSections()])
      .then(([rows, shelves]) => {
        if (!current) return
        setBooks(rows)
        setSections(shelves)
      })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [revision])

  const typed = query.trim()
  const collection = books ?? []

  // How many books each section holds (section_id -> count), and every genre for the filter.
  const counts = new Map<number, number>()
  const genres = new Set<string>()
  for (const book of collection) {
    if (book.section_id !== null) {
      const soFar = counts.get(book.section_id) ?? 0
      counts.set(book.section_id, soFar + 1)
    }
    if (book.genre) genres.add(book.genre)
  }

  // Search: the title, Banglish title or authors contain the words.
  const found = collection.filter(book => {
    return matchesText(book, typed)
  })

  // Then the section, genre and "on shelf" filters.
  const results = found.filter(book => {
    if (availableOnly && book.available_copies <= 0) return false
    if (sectionId && book.section_id !== Number(sectionId)) return false
    if (genre && book.genre !== genre) return false
    return true
  })
  const filtered = typed || sectionId || genre || availableOnly

  // Words for the count, e.g. "1 title matches your filters".
  const noun = results.length === 1 ? 'title' : 'titles'
  const verb = results.length === 1 ? 'matches' : 'match'
  const countText = `${results.length} ${noun} ${verb} your filters`

  // With nothing typed or chosen, the catalogue shows one shelf per section, in the librarians' order.
  // Books without a section go on a last shelf of their own.
  const shelves = sections.map(section => ({
    id: String(section.section_id),
    name: section.name,
    books: collection.filter(book => book.section_id === section.section_id),
  }))
  const unsorted = collection.filter(book => book.section_id === null)
  if (unsorted.length > 0) shelves.push({ id: '', name: 'Not in a section', books: unsorted })

  // A librarian saved a new book: show it, and open its window so copies can be added.
  function bookAdded(bookId: number, uploadError = '') {
    setAdding(false)
    reload()
    setCoverError(uploadError)
    setOpenBookId(bookId)
  }

  function clearFilters() {
    setQuery('')
    setSectionId('')
    setGenre('')
    setAvailableOnly(false)
  }

  function retryLoading() {
    setError('')
    reload()
  }

  return <section>
    <div className="page-heading">
      <h1>Library catalogue</h1>
      {books && <span>{books.length} titles in {sections.length} sections</span>}
      {librarian && <span className="heading-actions">
        <button type="button" className="button-link" onClick={() => setAdding(!adding)}>{adding ? 'Close the form' : 'Add a book'}</button>
        <button type="button" className="button-link" onClick={() => setArranging(!arranging)}>
          {arranging ? 'Close the section list' : 'Arrange sections'}
        </button>
      </span>}
    </div>
    {adding && <AddBook sections={sections} onCancel={() => setAdding(false)} onAdded={bookAdded} />}
    {arranging && <ArrangeSections sections={sections} counts={counts} onChanged={reload} />}
    <div className="catalogue-controls">
      <label className="form-field">Title or author<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the catalogue" /></label>
      <label className="form-field">Section
        <select value={sectionId} onChange={e => setSectionId(e.target.value)}>
          <option value="">All sections</option>
          {sections.map(section => <option key={section.section_id} value={section.section_id}>{section.name}</option>)}
        </select>
      </label>
      <label className="form-field">Genre
        <select value={genre} onChange={e => setGenre(e.target.value)}>
          <option value="">All genres</option>
          {[...genres].sort().map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label className="check"><input type="checkbox" checked={availableOnly} onChange={e => setAvailableOnly(e.target.checked)} /> On shelf only</label>
    </div>
    {error && <div className="form-error" role="alert">{error} <button onClick={retryLoading}>Retry</button></div>}
    {!error && books === null && <p role="status">Loading catalogue…</p>}
    {books !== null && !filtered && <div className="shelves">
      {shelves.map(shelf => <section className="shelf" key={shelf.name} aria-label={shelf.name}>
        <div className="shelf-heading">
          <h2>{shelf.name}</h2>
          {shelf.id && shelf.books.length > SHELF_SIZE && <button type="button" className="button-link" onClick={() => setSectionId(shelf.id)}>
            See all {shelf.books.length}
          </button>}
        </div>
        {shelf.books.length === 0 && <p className="result-count">No books in this section yet.</p>}
        <ul className="shelf-row">
          {shelf.books.slice(0, SHELF_SIZE).map(book => <BookTile key={book.book_id} book={book} onOpen={setOpenBookId} />)}
        </ul>
      </section>)}
    </div>}
    {books !== null && filtered && <>
      <p className="result-count" role="status">
        {countText} · <button type="button" className="button-link" onClick={clearFilters}>Back to all sections</button>
      </p>
      {results.length > 0 && <ul className="book-grid">
        {results.map(book => <BookTile key={book.book_id} book={book} onOpen={setOpenBookId} />)}
      </ul>}
      {results.length === 0 && <div className="empty">
        <h2>No matching titles</h2>
        <button onClick={clearFilters}>Clear filters</button>
      </div>}
    </>}
    {openBookId !== null && <BookDetails key={openBookId} bookId={openBookId} librarian={librarian} sections={sections}
      initialCoverError={coverError}
      onClose={() => { setCoverError(''); setOpenBookId(null) }} onChanged={reload} />}
  </section>
}

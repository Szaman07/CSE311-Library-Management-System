import { useEffect, useState } from 'react'
import { usePageRefresh } from './usePageRefresh'
import {
  getBooks, getDiscoveryStatus, getSections, searchBooks,
  type Book, type DiscoveryStatus, type SearchMode, type Section,
} from './api'
import { AddBook } from './AddBook'
import { BookDetails, Cover } from './BookDetails'
import { Recommendations } from './Discovery'
import { ArrangeSections } from './Sections'

// How many books a shelf shows before its "See all" button.
const SHELF_SIZE = 10

// What Smart Discovery answered for one search. bookIds is null if the search failed.
type SearchAnswer = { words: string; mode: SearchMode; bookIds: number[] | null; note: string }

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

  // Smart Discovery. discovery stays null when it is not available (no lib_discovery).
  const [discovery, setDiscovery] = useState<DiscoveryStatus | null>(null)
  const [mode, setMode] = useState<SearchMode>('smart')
  // The server's answer, kept with the search it belongs to, so an old answer is never shown.
  const [answer, setAnswer] = useState<SearchAnswer | null>(null)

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

  // Ask whether Smart Discovery is available. If not, the page works without it.
  // Asking also lets the server index any book that is new or changed.
  useEffect(() => {
    let current = true
    getDiscoveryStatus()
      .then(status => { if (current) setDiscovery(status) })
      .catch(() => { if (current) setDiscovery(null) })
    return () => { current = false }
  }, [revision])

  // With Smart Discovery, the server ranks the books for the search words.
  // It waits until typing pauses for 0.3 seconds, so it does not search on every key.
  useEffect(() => {
    const words = query.trim()
    if (!discovery || words === '') return

    let current = true
    const timer = setTimeout(() => {
      searchBooks(words, mode)
        .then(result => {
          if (!current) return
          let note = ''
          if (!result.meaning_online) note = 'Search by meaning is offline, so these results match titles, authors and spelling only.'
          setAnswer({ words, mode, bookIds: result.results.map(found => found.book_id), note })
        })
        .catch(() => {
          if (!current) return
          let note = 'Smart search is unavailable, so these are plain title and author matches.'
          if (mode === 'meaning') note = 'Search by meaning is offline. Choose smart search to find titles, authors and misspellings.'
          setAnswer({ words, mode, bookIds: null, note })
        })
    }, 300)

    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, mode, discovery])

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

  // Use the server's answer only if it belongs to what is typed now.
  let ranked: number[] | null = null
  let searchNote = ''
  let searching = false
  if (discovery && answer && answer.words === typed && answer.mode === mode) {
    ranked = answer.bookIds
    searchNote = answer.note
  } else if (discovery && typed !== '') {
    searching = true   // the answer for these words has not arrived yet
  }

  let found: Book[] = []
  if (ranked) {
    // Smart Discovery's order: best match first.
    for (const bookId of ranked) {
      const book = collection.find(item => item.book_id === bookId)
      if (book) found.push(book)
    }
  } else {
    // Plain search: the title, Banglish title or authors contain the words.
    found = collection.filter(book => matchesText(book, typed))
  }

  // The section, genre and "on shelf" filters work with either kind of search.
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

  let searchLabel = 'Title or author'
  if (discovery && mode === 'meaning') searchLabel = 'What is the book about?'

  let placeholder = 'Search the catalogue'
  if (discovery && mode === 'smart') placeholder = 'Title, author, or even a misspelling'
  if (discovery && mode === 'meaning') placeholder = 'Describe the book, e.g. a boy adrift with a tiger'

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
    {discovery && !librarian && !filtered && <Recommendations onOpen={setOpenBookId} />}
    <div className={discovery ? 'catalogue-controls with-discovery' : 'catalogue-controls'}>
      <label className="form-field">{searchLabel}<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={placeholder} /></label>
      {discovery && <label className="form-field">Search by
        <select value={mode} onChange={e => setMode(e.target.value as SearchMode)}>
          <option value="smart">Words (smart)</option>
          <option value="meaning" disabled={!discovery.meaning_online}>Meaning</option>
        </select>
      </label>}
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
    {discovery && !discovery.meaning_online && <p className="result-count">
      Search by meaning is offline because Ollama is not running. Smart search still finds titles, authors and misspellings.
    </p>}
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
    {books !== null && filtered && searching && <p className="result-count" role="status">Searching…</p>}
    {books !== null && filtered && !searching && <>
      <p className="result-count" role="status">
        {countText} · <button type="button" className="button-link" onClick={clearFilters}>Back to all sections</button>
      </p>
      {searchNote && <p className="result-count">{searchNote}</p>}
      {results.length > 0 && <ul className="book-grid">
        {results.map(book => <BookTile key={book.book_id} book={book} onOpen={setOpenBookId} />)}
      </ul>}
      {results.length === 0 && <div className="empty">
        <h2>No matching titles</h2>
        <button onClick={clearFilters}>Clear filters</button>
      </div>}
    </>}
    {openBookId !== null && <BookDetails key={openBookId} bookId={openBookId} librarian={librarian} sections={sections}
      discovery={discovery !== null} initialCoverError={coverError}
      onOpen={id => { setCoverError(''); setOpenBookId(id) }}
      onClose={() => { setCoverError(''); setOpenBookId(null) }} onChanged={reload} />}
  </section>
}

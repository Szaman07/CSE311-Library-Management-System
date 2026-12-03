import { useEffect, useState } from 'react'
import {
  getBooks, getDiscoveryStatus, onReturnToPage, searchBooks,
  type Book, type DiscoveryStatus, type SearchMode,
} from './api'
import { Recommendations, RefreshIndexButton, SimilarBooks } from './Discovery'

// What Smart Discovery answered for one search. bookIds is null if the search failed.
type SearchAnswer = { words: string; mode: SearchMode; bookIds: number[] | null; note: string }

function BookRow({ book, librarian, discovery, onPick }: {
  book: Book
  librarian: boolean
  discovery: boolean
  onPick: (title: string) => void
}) {
  const [showSimilar, setShowSimilar] = useState(false)
  const onShelf = book.available_copies > 0
  return <li className="catalogue-row">
    <div className="record-title">
      <h2>{book.title}</h2>
      <p>{book.authors || 'Author unlisted'}</p>
      {discovery && <button type="button" className="button-link similar-toggle" aria-expanded={showSimilar}
        onClick={() => setShowSimilar(!showSimilar)}>
        {showSimilar ? 'Hide similar books' : 'Similar books'}
      </button>}
    </div>
    <div className="record-meta">{[book.genre, book.published_year].filter(Boolean).join(' · ')}</div>
    <div className="availability">
      <span className={onShelf ? 'in-stock' : ''}>{onShelf ? 'On shelf' : 'Unavailable'}</span>
      <small>{book.available_copies} of {book.total_copies} available</small>
      {librarian && book.shelf_barcodes && <small>Copies on shelf: {book.shelf_barcodes}</small>}
    </div>
    {showSimilar && <SimilarBooks bookId={book.book_id} librarian={librarian} onPick={onPick} />}
  </li>
}

export function Catalogue({ librarian }: { librarian: boolean }) {
  const [books, setBooks] = useState<Book[] | null>(null)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  // Smart Discovery. discovery stays null when it is not available (no lib_discovery).
  const [discovery, setDiscovery] = useState<DiscoveryStatus | null>(null)
  const [mode, setMode] = useState<SearchMode>('smart')
  // The server's answer, kept with the search it belongs to, so an old answer is never shown.
  const [answer, setAnswer] = useState<SearchAnswer | null>(null)

  useEffect(() => {
    let current = true
    getBooks().then(rows => { if (current) setBooks(rows) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [retry])

  // Load the catalogue again when you come back to this page, so changes made in the other
  // window show without pressing F5. React calls stop() when the page closes.
  useEffect(() => {
    const stop = onReturnToPage(() => setRetry(value => value + 1))
    return stop
  }, [])

  // Ask once whether Smart Discovery is available. If not, the page works as before.
  useEffect(() => {
    let current = true
    getDiscoveryStatus()
      .then(status => { if (current) setDiscovery(status) })
      .catch(() => { if (current) setDiscovery(null) })
    return () => { current = false }
  }, [])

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
  const genres = new Set<string>()
  for (const book of collection) {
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
    found = collection.filter(book => {
      const names = [book.title, book.title_banglish, book.authors]
      return names.some(name => name?.toLowerCase().includes(typed.toLowerCase()))
    })
  }

  // The genre and "on shelf" filters work with either kind of search.
  const results = found.filter(book => {
    if (availableOnly && book.available_copies <= 0) return false
    if (genre && book.genre !== genre) return false
    return true
  })
  const filtered = typed || genre || availableOnly

  // Words for the count, e.g. "30 titles listed" or "1 title matches your filters".
  const noun = results.length === 1 ? 'title' : 'titles'
  let countText = `${results.length} ${noun} listed`
  if (filtered) {
    const verb = results.length === 1 ? 'matches' : 'match'
    countText = `${results.length} ${noun} ${verb} your filters`
  }

  let searchLabel = 'Title or author'
  if (discovery && mode === 'meaning') searchLabel = 'What is the book about?'

  let placeholder = 'Search the catalogue'
  if (discovery && mode === 'smart') placeholder = 'Title, author, or even a misspelling'
  if (discovery && mode === 'meaning') placeholder = 'Describe the book, e.g. a boy adrift with a tiger'

  // Clicking a suggested title searches for it.
  function pickTitle(title: string) {
    setQuery(title)
    setMode('smart')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function clearFilters() {
    setQuery('')
    setGenre('')
    setAvailableOnly(false)
  }

  function retryLoading() {
    setError('')
    setRetry(value => value + 1)
  }

  return <section>
    <div className="page-heading">
      <h1>Library catalogue</h1>
      {books && <span>{books.length} titles in the collection</span>}
    </div>
    {discovery && !librarian && <Recommendations onPick={pickTitle} />}
    <div className={discovery ? 'catalogue-controls with-discovery' : 'catalogue-controls'}>
      <label className="form-field">{searchLabel}<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={placeholder} /></label>
      {discovery && <label className="form-field">Search by
        <select value={mode} onChange={e => setMode(e.target.value as SearchMode)}>
          <option value="smart">Words (smart)</option>
          <option value="meaning" disabled={!discovery.meaning_online}>Meaning</option>
        </select>
      </label>}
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
    {discovery && librarian && <RefreshIndexButton />}
    {error && <div className="form-error" role="alert">{error} <button onClick={retryLoading}>Retry</button></div>}
    {!error && books === null && <p role="status">Loading catalogue…</p>}
    {books !== null && searching && <p className="result-count" role="status">Searching…</p>}
    {books !== null && !searching && <>
      <p className="result-count" role="status">{countText}</p>
      {searchNote && <p className="result-count">{searchNote}</p>}
      {results.length > 0 && <ul className="records">
        {results.map(book => <BookRow key={book.book_id} book={book} librarian={librarian}
          discovery={discovery !== null} onPick={pickTitle} />)}
      </ul>}
      {results.length === 0 && <div className="empty">
        <h2>{books.length ? 'No matching titles' : 'The catalogue is empty'}</h2>
        {books.length > 0 && <button onClick={clearFilters}>Clear filters</button>}
      </div>}
    </>}
  </section>
}

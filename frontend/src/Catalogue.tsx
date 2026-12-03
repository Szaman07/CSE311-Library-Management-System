import { useEffect, useState } from 'react'
import { getBooks, onReturnToPage, type Book } from './api'

function BookRow({ book, librarian }: { book: Book; librarian: boolean }) {
  const onShelf = book.available_copies > 0
  return <li className="catalogue-row">
    <div className="record-title">
      <h2>{book.title}</h2>
      <p>{book.authors || 'Author unlisted'}</p>
    </div>
    <div className="record-meta">{[book.genre, book.published_year].filter(Boolean).join(' · ')}</div>
    <div className="availability">
      <span className={onShelf ? 'in-stock' : ''}>{onShelf ? 'On shelf' : 'Unavailable'}</span>
      <small>{book.available_copies} of {book.total_copies} available</small>
      {librarian && book.shelf_barcodes && <small>Copies on shelf: {book.shelf_barcodes}</small>}
    </div>
  </li>
}

export function Catalogue({ librarian }: { librarian: boolean }) {
  const [books, setBooks] = useState<Book[] | null>(null)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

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

  const typed = query.trim()
  const collection = books ?? []
  const genres = new Set<string>()
  for (const book of collection) {
    if (book.genre) genres.add(book.genre)
  }

  // Search: the title, Banglish title or authors contain the words.
  const found = collection.filter(book => {
    const names = [book.title, book.title_banglish, book.authors]
    return names.some(name => name?.toLowerCase().includes(typed.toLowerCase()))
  })

  // Then the genre and "on shelf" filters.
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
    <div className="catalogue-controls">
      <label className="form-field">Title or author<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the catalogue" /></label>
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
    {books !== null && <>
      <p className="result-count" role="status">{countText}</p>
      {results.length > 0 && <ul className="records">
        {results.map(book => <BookRow key={book.book_id} book={book} librarian={librarian} />)}
      </ul>}
      {results.length === 0 && <div className="empty">
        <h2>{books.length ? 'No matching titles' : 'The catalogue is empty'}</h2>
        {books.length > 0 && <button onClick={clearFilters}>Clear filters</button>}
      </div>}
    </>}
  </section>
}

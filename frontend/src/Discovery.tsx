import { useEffect, useState } from 'react'
import {
  getGenreSuggestions, getRecommendations, getSimilarBooks, refreshSearchIndex,
  type FoundBook, type GenreSuggestion,
} from './api'

// Smart Discovery screens used by the catalogue.

// A row of book titles. Clicking one searches the catalogue for it.
function TitleList({ books, onPick }: { books: FoundBook[]; onPick: (title: string) => void }) {
  return <ul className="title-list">
    {books.map(book => <li key={book.book_id}>
      <button type="button" className="button-link" onClick={() => onPick(book.title ?? '')}>{book.title}</button>
    </li>)}
  </ul>
}

// "Recommended for you" (students): books on the shelf like the ones they borrowed.
export function Recommendations({ onPick }: { onPick: (title: string) => void }) {
  const [books, setBooks] = useState<FoundBook[]>([])
  const [basedOn, setBasedOn] = useState('')

  useEffect(() => {
    let current = true
    getRecommendations()
      .then(answer => {
        if (current) {
          setBooks(answer.results)
          setBasedOn(answer.based_on)
        }
      })
      .catch(() => {
        if (current) setBooks([])   // no recommendations: show nothing
      })
    return () => { current = false }
  }, [])

  if (books.length === 0) return null

  let explanation = 'On the shelf now, and close to the books you have borrowed.'
  if (basedOn === 'popular') explanation = 'Popular books on the shelf now. Borrow a few and these become yours.'

  return <section className="discovery-panel" aria-label="Recommended for you">
    <h2>Recommended for you</h2>
    <p className="result-count">{explanation}</p>
    <TitleList books={books} onPick={onPick} />
  </section>
}

// The panel under a catalogue row: books about similar things.
// Librarians also see which genres fit the book best, to check its genre.
export function SimilarBooks({ bookId, librarian, onPick }: {
  bookId: number
  librarian: boolean
  onPick: (title: string) => void
}) {
  const [books, setBooks] = useState<FoundBook[] | null>(null)
  const [genres, setGenres] = useState<GenreSuggestion[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    getSimilarBooks(bookId)
      .then(rows => { if (current) setBooks(rows) })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    if (librarian) {
      getGenreSuggestions(bookId)
        .then(rows => { if (current) setGenres(rows) })
        .catch(() => { /* the genre check is extra: skip it if it fails */ })
    }
    return () => { current = false }
  }, [bookId, librarian])

  const genreNames = genres.map(genre => genre.name).join(', ')

  return <div className="similar-panel">
    {error && <p className="form-error" role="alert">{error}</p>}
    {!error && books === null && <p role="status">Finding similar books…</p>}
    {books && <>
      <h3>Similar books</h3>
      <TitleList books={books} onPick={onPick} />
    </>}
    {genreNames && <p className="result-count">Genres that fit this book best: {genreNames}</p>}
  </div>
}

// Librarians: rebuild the search index after adding or editing books.
export function RefreshIndexButton() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function refresh() {
    setBusy(true)
    setMessage('')
    try {
      const answer = await refreshSearchIndex()
      setMessage(`Search index rebuilt for ${answer.indexed_books} books.`)
    } catch {
      setMessage('Could not rebuild the search index. Check that Ollama is running, then try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="refresh-index">
    <button type="button" className="button-link" disabled={busy} onClick={refresh}>
      {busy ? 'Rebuilding the search index…' : 'Rebuild search index'}
    </button>
    {message && <p className="result-count" role="status">{message}</p>}
  </div>
}

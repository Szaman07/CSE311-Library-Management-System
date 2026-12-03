import { useEffect, useState } from 'react'
import {
  getGenreSuggestions, getRecommendations, getSimilarBooks,
  type FoundBook, type GenreSuggestion,
} from './api'
import { Cover } from './BookDetails'

// Smart Discovery screens used by the catalogue and the book window.

// A short row of covers. Clicking one opens that book's window.
function CoverRow({ books, onOpen }: { books: FoundBook[]; onOpen: (bookId: number) => void }) {
  return <ul className="shelf-row">
    {books.map(book => <li key={book.book_id}>
      <button type="button" className="book-tile" onClick={() => onOpen(book.book_id)}>
        <Cover bookId={book.book_id} title={book.title ?? ''} authors={null} genreId={null} />
        <strong>{book.title}</strong>
      </button>
    </li>)}
  </ul>
}

// "Recommended for you" (students): books on the shelf like the ones they borrowed.
export function Recommendations({ onOpen }: { onOpen: (bookId: number) => void }) {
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
    <CoverRow books={books} onOpen={onOpen} />
  </section>
}

// In a book's window: books about similar things.
// Librarians also see which sections fit the book best, to check its section.
export function SimilarBooks({ bookId, librarian, onOpen }: {
  bookId: number
  librarian: boolean
  onOpen: (bookId: number) => void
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
        .catch(() => { /* the section check is extra: skip it if it fails */ })
    }
    return () => { current = false }
  }, [bookId, librarian])

  const genreNames = genres.map(genre => genre.name).join(', ')

  return <div className="similar-panel">
    {genreNames && <p className="result-count">Sections that fit this book best: {genreNames}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!error && books === null && <p role="status">Finding similar books…</p>}
    {books && books.length > 0 && <>
      <h3>Similar books</h3>
      <CoverRow books={books} onOpen={onOpen} />
    </>}
  </div>
}

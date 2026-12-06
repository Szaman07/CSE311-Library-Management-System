import { useEffect, useState, type FormEvent } from 'react'
import {
  addAuthor, addBook, errorMessage, getAuthors, getGenres, lookupIsbn, uploadCover,
  type Genre, type Section,
} from './api'

// Librarians: add a book to the catalogue and put it in a section.
// Its copies are added afterwards, in the book's window.
export function AddBook({ sections, onAdded, onCancel }: {
  sections: Section[]
  onAdded: (bookId: number, coverError?: string) => void
  onCancel: () => void
}) {
  const [genres, setGenres] = useState<Genre[]>([])
  const [isbn, setIsbn] = useState('')
  const [title, setTitle] = useState('')
  const [authors, setAuthors] = useState('')   // names, separated by commas
  const [sectionId, setSectionId] = useState('')
  const [genreId, setGenreId] = useState('')
  const [year, setYear] = useState('')
  const [publisher, setPublisher] = useState('')
  const [description, setDescription] = useState('')
  const [cover, setCover] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getGenres()
      .then(rows => setGenres(rows))
      .catch(() => setGenres([]))
  }, [])

  // Fills in the form from Open Library (needs internet).
  async function lookUp() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const found = await lookupIsbn(isbn.trim())
      if (found.title) setTitle(found.title)
      if (found.authors.length > 0) setAuthors(found.authors.join(', '))
      if (found.published_year) setYear(String(found.published_year))
      if (found.publisher) setPublisher(found.publisher)
      setMessage('Filled in from Open Library. Check the details, then choose a section.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  // For each author name: the author already in the library, or a new one.
  async function authorIds() {
    const known = await getAuthors()
    const ids: number[] = []
    for (const part of authors.split(',')) {
      const name = part.trim()
      if (name === '') continue
      let author = known.find(item => item.name.toLowerCase() === name.toLowerCase())
      if (!author) {
        author = await addAuthor(name)
        known.push(author)
      }
      if (!ids.includes(author.author_id)) ids.push(author.author_id)
    }
    return ids
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const saved = await addBook({
        isbn: isbn.trim(),
        title: title.trim(),
        section_id: Number(sectionId),
        genre_id: genreId ? Number(genreId) : null,
        published_year: year.trim() ? Number(year) : null,
        publisher: publisher.trim() || null,
        description: description.trim() || null,
        author_ids: await authorIds(),
      })
      // The book already exists here. If the separate upload fails, retry from its details.
      if (cover) {
        try {
          await uploadCover(saved.book_id, cover)
        } catch (cause) {
          onAdded(saved.book_id, `Book saved. Use Change cover to retry. ${errorMessage(cause)}`)
          return
        }
      }
      onAdded(saved.book_id)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="arrange-panel" aria-labelledby="add-book-title">
    <h2 id="add-book-title">Add a book</h2>
    <p className="result-count">After saving, the book's window opens: add its copies there.</p>
    <form className="add-book" onSubmit={save}>
      <div className="add-book-isbn">
        <label className="form-field">ISBN
          <input value={isbn} onChange={event => setIsbn(event.target.value)} required maxLength={13} inputMode="numeric" disabled={busy} />
        </label>
        <button type="button" className="button-link" onClick={lookUp} disabled={busy || isbn.trim().length < 10}>Fill in from ISBN</button>
      </div>
      <label className="form-field">Title
        <input value={title} onChange={event => setTitle(event.target.value)} required maxLength={255} disabled={busy} />
      </label>
      <label className="form-field">Authors
        <input value={authors} onChange={event => setAuthors(event.target.value)} required disabled={busy} placeholder="e.g. Friedrich Nietzsche" />
        <small>Separate several authors with commas. A new name is added to the authors list.</small>
      </label>
      <label className="form-field">Section
        <select value={sectionId} onChange={event => setSectionId(event.target.value)} required disabled={busy}>
          <option value="">Choose a section</option>
          {sections.map(section => <option key={section.section_id} value={section.section_id}>{section.name}</option>)}
        </select>
      </label>
      <label className="form-field">Genre
        <select value={genreId} onChange={event => setGenreId(event.target.value)} disabled={busy}>
          <option value="">No genre</option>
          {genres.map(genre => <option key={genre.genre_id} value={genre.genre_id}>{genre.name}</option>)}
        </select>
      </label>
      <label className="form-field">Year
        <input value={year} onChange={event => setYear(event.target.value)} inputMode="numeric" maxLength={4} disabled={busy} />
      </label>
      <label className="form-field">Publisher
        <input value={publisher} onChange={event => setPublisher(event.target.value)} maxLength={150} disabled={busy} />
      </label>
      <label className="form-field add-book-wide">Cover picture (optional, a JPEG)
        <input type="file" accept="image/jpeg" onChange={event => setCover(event.target.files?.[0] ?? null)} disabled={busy} />
      </label>
      <label className="form-field add-book-wide">What is it about? (optional)
        <textarea value={description} onChange={event => setDescription(event.target.value)} rows={3} disabled={busy} />
      </label>
      {message && <p className="form-notice add-book-wide" role="status">{message}</p>}
      {error && <p className="form-error add-book-wide" role="alert">{error}</p>}
      <div className="member-actions add-book-wide">
        <button type="submit" className="button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save the book'}</button>
        <button type="button" className="button-link" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  </section>
}

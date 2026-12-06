import { useState, type FormEvent } from 'react'
import { addSection, errorMessage, moveSection, renameSection, type Section } from './api'

// Librarians: put the catalogue's sections in order, rename them and add new ones.
// Moving a book to another section is done in the book's window.
export function ArrangeSections({ sections, counts, onChanged }: {
  sections: Section[]
  counts: Map<number, number>
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [newName, setNewName] = useState('')

  // Runs one change, then reloads the catalogue.
  async function change(work: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await work()
      onChanged()
      return true
    } catch (cause) {
      setError(errorMessage(cause))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function rename(event: FormEvent<HTMLFormElement>, section: Section) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (name === '' || name === section.name) {
      setRenamingId(null)
      return
    }
    if (await change(() => renameSection(section.section_id, name))) setRenamingId(null)
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (newName.trim() === '') return
    if (await change(() => addSection(newName.trim()))) setNewName('')
  }

  return <section className="arrange-panel" aria-labelledby="arrange-title">
    <h2 id="arrange-title">Arrange sections</h2>
    <p className="result-count">The catalogue shows the sections in this order. To move a book to another section, open the book.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <ol className="section-list">
      {sections.map((section, index) => {
        if (renamingId === section.section_id) {
          return <li key={section.section_id}>
            <form className="section-rename" onSubmit={event => rename(event, section)}>
              <input name="name" defaultValue={section.name} maxLength={60} aria-label={`New name for ${section.name}`} autoFocus />
              <button type="submit" className="button-link" disabled={busy}>Save</button>
              <button type="button" className="button-link" onClick={() => setRenamingId(null)}>Cancel</button>
            </form>
          </li>
        }
        const bookCount = counts.get(section.section_id) ?? 0
        return <li key={section.section_id}>
          <span>{section.name} <small>{bookCount} books</small></span>
          <span className="section-buttons">
            <button type="button" disabled={busy || index === 0} aria-label={`Move ${section.name} up`}
              onClick={() => change(() => moveSection(section.section_id, 'up'))}>↑</button>
            <button type="button" disabled={busy || index === sections.length - 1} aria-label={`Move ${section.name} down`}
              onClick={() => change(() => moveSection(section.section_id, 'down'))}>↓</button>
            <button type="button" className="button-link" disabled={busy} onClick={() => setRenamingId(section.section_id)}>Rename</button>
          </span>
        </li>
      })}
    </ol>
    <form className="section-add" onSubmit={add}>
      <label className="form-field">New section
        <input value={newName} onChange={event => setNewName(event.target.value)} maxLength={60} placeholder="e.g. Travel" />
      </label>
      <button type="submit" className="button-primary" disabled={busy || newName.trim() === ''}>Add section</button>
    </form>
  </section>
}

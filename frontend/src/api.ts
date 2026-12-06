export type Account = {
  account_id: number
  name: string
  email: string
  role: 'student' | 'librarian'
  status: 'pending' | 'active' | 'suspended' | 'deactivated'
  student_no: string | null
  phone: string | null
}

export type Profile = Account & {
  card: { card_no: string; expires_on: string } | null
  open_loans: number
  borrowing_blocked: 0 | 1
  unread_notifications: number
}

export type Book = {
  book_id: number
  title: string
  title_banglish: string | null
  published_year: number | null
  genre_id: number | null
  genre: string | null
  section_id: number | null
  section: string | null
  authors: string | null
  total_copies: number
  available_copies: number
  shelf_barcodes: string | null
}

export type ProfileChanges = { phone?: string | null; password?: string }

export const SESSION_EXPIRED_EVENT = 'library:session-expired'
export const getToken = () => localStorage.getItem('token')

// Where the Laravel app starts: one folder above this page, because the built pages sit
// in <app>/library/. Working it out from the page's own address lets the same pages run
//   in XAMPP's htdocs:  http://localhost/<folder>/backend/public/library/index.html
//                                                -> http://localhost/<folder>/backend/public/
//   with npm run dev:   http://localhost:5173/  -> http://localhost:5173/ (Vite passes /api on)
const appAddress = new URL('..', window.location.href)

// '/api/books' becomes '<app>/api/books'.
function addressOf(path: string) {
  return new URL(path.slice(1), appAddress).href
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The request failed. Please try again.'
}

// Laravel sends field errors as { errors: { isbn: ["Already taken."], ... } }.
// Collect them into one plain sentence for the page.
function readValidationErrors(data: { errors?: Record<string, string[]> } | null) {
  if (!data || !data.errors) return ''
  const messages: string[] = []
  for (const fieldMessages of Object.values(data.errors)) {
    for (const text of fieldMessages) {
      if (text) messages.push(text)
    }
  }
  return messages.join(' ')
}

export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const isPublic = path === '/api/auth/login' || path === '/api/auth/register'
  const token = isPublic ? null : getToken()
  const headers = new Headers({ Accept: 'application/json' })
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(addressOf(path), { method, headers, body: JSON.stringify(body) })
  } catch {
    throw new Error('Could not reach the library. Check your connection and try again.')
  }

  // A response for an old login must not end a newer session in another tab.
  if (res.status === 401 && !isPublic && getToken() === token) {
    localStorage.removeItem('token')
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    throw new Error('Your session ended. Sign in again.')
  }
  if (res.status === 204) return null as T
  if (res.status >= 500) throw new Error('The library service is unavailable. Try again shortly.')

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const validation = readValidationErrors(data)
    throw new Error(validation || data?.message || `Request failed (${res.status}).`)
  }
  if (data === null) throw new Error('The library service returned an unreadable response.')
  return data as T
}

// login is a student ID (the first 7 digits are enough) or a librarian's email.
export async function logIn(login: string, password: string) {
  const result = await api<{ token: string; account: Account }>('/api/auth/login', 'POST', { login, password })
  localStorage.setItem('token', result.token)
  return result.account
}

export async function logOut() {
  const token = getToken()
  await api('/api/auth/logout', 'POST')
  if (getToken() === token) localStorage.removeItem('token')
}

export const getProfile = () => api<Profile>('/api/me')
export const getBooks = () => api<Book[]>('/api/books')

// ---- Student notifications ----

export type Notification = {
  notification_id: number
  category: 'loan' | 'hold' | 'fine' | 'card' | 'account'
  message: string
  is_read: 0 | 1
  created_at: string
}

export function getNotifications(unreadOnly = false) {
  return api<Notification[]>(unreadOnly ? '/api/notifications?unread=1' : '/api/notifications')
}

export const markNotificationRead = (notificationId: number) =>
  api<Notification>(`/api/notifications/${notificationId}/read`, 'PATCH')

export const markAllNotificationsRead = () =>
  api<{ marked_read: number }>('/api/notifications/read-all', 'PATCH')

// ---- Catalogue: the library's sections and one book's details ----

export type Section = { section_id: number; name: string; position: number }

export type BookDetails = {
  book_id: number
  isbn: string
  title: string
  title_banglish: string | null
  publisher: string | null
  published_year: number | null
  description: string | null
  genre_id: number | null
  genre: string | null
  section_id: number | null
  section: string | null
  authors: { author_id: number; name: string }[]
  copies: { copy_id: number; barcode: string; shelf_mark: string | null; status: string }[]
  your_loan: { barcode: string; due_date: string } | null   // students: the copy they have out
  expected_back: string | null
  holds: number
}

export const getSections = () => api<Section[]>('/api/sections')
export const getBook = (bookId: number) => api<BookDetails>(`/api/books/${bookId}`)
export const moveBook = (bookId: number, sectionId: number) => api<BookDetails>(`/api/books/${bookId}`, 'PATCH', { section_id: sectionId })
export const addSection = (name: string) => api<Section>('/api/sections', 'POST', { name })
export const renameSection = (sectionId: number, name: string) => api<Section>(`/api/sections/${sectionId}`, 'PATCH', { name })
export const moveSection = (sectionId: number, move: 'up' | 'down') => api<Section>(`/api/sections/${sectionId}`, 'PATCH', { move })

// ---- Librarians: adding books and copies ----

export type Author = { author_id: number; name: string }
export type Genre = { genre_id: number; name: string }
export type NewBook = {
  isbn: string
  title: string
  section_id: number
  genre_id: number | null
  published_year: number | null
  publisher: string | null
  description: string | null
  author_ids: number[]
}
export type IsbnLookup = { title: string | null; authors: string[]; publisher: string | null; published_year: number | null }

export const getAuthors = () => api<Author[]>('/api/authors')
export const addAuthor = (name: string) => api<Author>('/api/authors', 'POST', { name })
export const getGenres = () => api<Genre[]>('/api/genres')
export const addBook = (book: NewBook) => api<BookDetails>('/api/books', 'POST', book)
// Open Library's details for an ISBN (needs internet).
export const lookupIsbn = (isbn: string) => api<IsbnLookup>(`/api/isbn/${isbn}`)
export const addCopy = (bookId: number, barcode: string, shelfMark: string) =>
  api<{ copy_id: number }>(`/api/books/${bookId}/copies`, 'POST', { barcode, shelf_mark: shelfMark })

// Librarians: upload a book's cover picture (a JPEG). Sent as a form with a file, not as JSON.
export async function uploadCover(bookId: number, file: File) {
  const form = new FormData()
  form.append('cover', file)
  const headers = new Headers({ Accept: 'application/json' })
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch(addressOf(`/api/books/${bookId}/cover`), { method: 'POST', headers, body: form })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const validation = readValidationErrors(data)
    throw new Error(validation || data?.message || `Upload failed (${res.status}).`)
  }
  return data as { book_id: number; cover: string }
}

// The cover picture of a book: backend/public/covers/<book_id>.jpg, next to the built pages.
export const coverAddress = (bookId: number) => new URL(`covers/${bookId}.jpg`, appAddress).href

export function registerStudent(fields: {
  name: string
  email: string
  student_no: string
  password: string
  phone?: string
}) {
  return api<Account>('/api/auth/register', 'POST', fields)
}

export function updateProfile(changes: ProfileChanges) {
  return api<Account>('/api/me', 'PATCH', changes)
}

// ---- Smart Discovery ----
// These read lib_discovery. If it is missing, they fail and the catalogue simply
// hides the Smart Discovery parts. New and changed books are indexed by the server itself.

export type DiscoveryStatus = { indexed_books: number; meaning_online: boolean }
export type SearchMode = 'smart' | 'meaning'
export type FoundBook = { book_id: number; title?: string }
export type GenreSuggestion = { genre_id: number; name: string }

export const getDiscoveryStatus = () => api<DiscoveryStatus>('/api/discovery/status')
export const getSimilarBooks = (bookId: number) => api<FoundBook[]>(`/api/books/${bookId}/similar`)
export const getGenreSuggestions = (bookId: number) => api<GenreSuggestion[]>(`/api/books/${bookId}/genre-suggestions`)
export const getRecommendations = () => api<{ based_on: string; results: FoundBook[] }>('/api/recommendations')

export function searchBooks(words: string, mode: SearchMode) {
  const query = new URLSearchParams({ q: words, mode })
  return api<{ meaning_online: boolean; results: FoundBook[] }>(`/api/search?${query}`)
}

// ---- Members and cards ----

export type Card = { card_no: string; issued_on: string; expires_on: string; status: 'active' | 'lost' | 'replaced' }

export type MemberDetails = Account & {
  created_at: string
  last_login_at: string | null
  cards: Card[]
  open_loans: { loan_id: number; title: string; barcode: string; due_date: string }[]
  unpaid_fines: { loan_id: number; days_overdue: number; fine_amount: number; blocks_borrowing: 0 | 1 }[]
}

// A student's request for a new card, from the form under My account.
export type CardRequest = {
  request_id: number
  account_id: number
  name: string
  student_no: string
  reason: 'lost' | 'damaged' | 'stolen' | 'expired' | 'other'
  details: string | null
  status: 'pending' | 'reissued' | 'rejected'
  requested_at: string
  handled_at: string | null
  librarian_note: string | null
  new_card_no: string | null
  handled_by_name: string | null
  current_card: string | null
}

// Librarians: list all students, or filter by status and search text (name, email or student ID).
export function findMembers(words = '', status = '') {
  const query = new URLSearchParams({ role: 'student' })
  if (words.trim() !== '') query.set('q', words.trim())
  if (status !== '') query.set('status', status)
  return api<Account[]>(`/api/accounts?${query}`)
}

export const getMember = (accountId: number) => api<MemberDetails>(`/api/accounts/${accountId}`)
export const setMemberStatus = (accountId: number, status: 'active' | 'suspended' | 'deactivated') =>
  api<Account>(`/api/accounts/${accountId}`, 'PATCH', { status })
// A new card; the member's old active card (if any) becomes 'replaced'.
export const issueCard = (accountId: number) => api<Card>(`/api/accounts/${accountId}/cards`, 'POST')
// Card requests: students see their own, librarians everyone's. status '' means all of them.
export function getCardRequests(status: string) {
  if (status === '') return api<CardRequest[]>('/api/card-requests')
  return api<CardRequest[]>(`/api/card-requests?status=${status}`)
}

export const requestNewCard = (reason: string, details: string) =>
  api<CardRequest>('/api/card-requests', 'POST', { reason, details })
// Librarians: reissue the card or reject the request; either way the student comes to the desk.
export const decideCardRequest = (requestId: number, decision: 'reissue' | 'reject', note: string) =>
  api<CardRequest>(`/api/card-requests/${requestId}`, 'PATCH', { decision, note })

// ---- Holds: a student asks to be told when a copy of a book comes back ----

export type Hold = {
  hold_id: number
  book_id: number
  title: string
  account_id: number
  name: string
  student_no: string
  status: 'waiting' | 'ready' | 'fulfilled' | 'cancelled'
  placed_at: string
}

// status '' means every hold (students: all of their own).
export function getHolds(status: string) {
  if (status === '') return api<Hold[]>('/api/holds')
  return api<Hold[]>(`/api/holds?status=${status}`)
}

export const placeHold = (bookId: number) => api<Hold>('/api/holds', 'POST', { book_id: bookId })
export const cancelHold = (holdId: number) => api<Hold>(`/api/holds/${holdId}`, 'PATCH', { status: 'cancelled' })

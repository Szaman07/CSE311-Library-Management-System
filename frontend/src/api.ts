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

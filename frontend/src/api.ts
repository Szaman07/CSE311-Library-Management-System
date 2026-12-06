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

import { useEffect, useState } from 'react'
import { usePageRefresh } from './usePageRefresh'
import {
  errorMessage,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
} from './api'

const CATEGORY_LABELS: Record<Notification['category'], string> = {
  loan: 'Loan',
  hold: 'Hold',
  fine: 'Fine',
  card: 'Card',
  account: 'Account',
}

// Shown under My account for students: updates from the library desk and hold changes.
export function StudentNotifications({ onChanged }: { onChanged: () => void }) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const { revision, reload } = usePageRefresh()
  const [rows, setRows] = useState<Notification[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(() => {
    let current = true
    getNotifications(filter === 'unread')
      .then(list => { if (current) { setRows(list); setError('') } })
      .catch((cause: Error) => { if (current) setError(cause.message) })
    return () => { current = false }
  }, [filter, revision])

  let unreadCount = 0
  if (rows) {
    for (const item of rows) {
      if (!Number(item.is_read)) unreadCount++
    }
  }

  async function markOne(item: Notification) {
    if (busy) return
    setBusy(`read-${item.notification_id}`)
    setError('')
    try {
      await markNotificationRead(item.notification_id)
      reload()
      onChanged()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy('')
    }
  }

  async function markAll() {
    if (busy) return
    setBusy('read-all')
    setError('')
    try {
      await markAllNotificationsRead()
      reload()
      onChanged()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="notifications-section" aria-labelledby="notifications-title">
      <div className="notifications-header">
        <div>
          <h2 id="notifications-title">
            Notifications{unreadCount > 0 && <small className="notif-unread-count">{unreadCount} unread</small>}
          </h2>
        </div>
        <div className="notifications-controls">
          <button
            type="button"
            className={filter === 'all' ? 'chip-button chip-active' : 'chip-button'}
            onClick={() => { setRows(null); setFilter('all') }}
          >
            All
          </button>
          <button
            type="button"
            className={filter === 'unread' ? 'chip-button chip-active' : 'chip-button'}
            onClick={() => { setRows(null); setFilter('unread') }}
          >
            Unread
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              className="button-link"
              disabled={Boolean(busy)}
              onClick={markAll}
            >
              {busy === 'read-all' ? 'Marking…' : 'Mark all read'}
            </button>
          )}
        </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {!error && rows === null && <p className="result-count" role="status">Loading notifications…</p>}
      {rows && rows.length === 0 && (
        <p className="result-count" role="status">
          {filter === 'unread'
            ? 'You are all caught up — no unread notifications.'
            : 'No notifications yet. Updates from the library desk will appear here.'}
        </p>
      )}
      {rows && rows.length > 0 && (
        <ul className="notification-list">
          {rows.map(item => {
            const unread = !Number(item.is_read)
            return (
              <li
                key={item.notification_id}
                className={unread ? 'notification-item notification-unread' : 'notification-item'}
              >
                <div className="notification-body">
                  <div className="notification-meta">
                    <span className={`notif-tag notif-tag-${item.category}`}>
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <time dateTime={item.created_at}>{item.created_at.slice(0, 16)}</time>
                    {unread && <span className="notif-new-label">New</span>}
                  </div>
                  <p>{item.message}</p>
                </div>
                {unread && (
                  <button
                    type="button"
                    className="button-link notification-mark"
                    disabled={Boolean(busy)}
                    onClick={() => markOne(item)}
                  >
                    {busy === `read-${item.notification_id}` ? 'Saving…' : 'Mark read'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

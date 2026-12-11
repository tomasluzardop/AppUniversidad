import { MapPin } from 'lucide-react'
import { SubjectIcon } from '../lib/icons'
import { formatTime, nowMinutes, toMinutes } from '../lib/time'
import type { ClassSession, Subject } from '../lib/types'

export interface ClassItem {
  session: ClassSession
  subject: Subject
}

export function joinSessions(sessions: ClassSession[], subjects: Subject[]): ClassItem[] {
  const byId = new Map(subjects.map((s) => [s.id, s]))
  return sessions
    .filter((c) => byId.has(c.subject_id))
    .map((c) => ({ session: c, subject: byId.get(c.subject_id)! }))
    .sort((a, b) => toMinutes(a.session.start_time) - toMinutes(b.session.start_time))
}

export function roomOf(item: ClassItem) {
  return item.session.room ?? item.subject.room
}

/** Lista de clases de un día. Con `now`, marca la clase en curso y atenúa las pasadas. */
export function ClassList({ items, now, onSelect }: { items: ClassItem[]; now?: Date; onSelect?: (i: ClassItem) => void }) {
  const mins = now ? nowMinutes(now) : -1

  return (
    <ol className="overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
      {items.map((item, idx) => {
        const { session, subject } = item
        const start = toMinutes(session.start_time)
        const end = toMinutes(session.end_time)
        const isNow = mins >= start && mins < end
        const isPast = mins >= end
        const room = roomOf(item)
        const Row = onSelect ? 'button' : 'div'
        return (
          <li key={session.id} className="animate-enter border-line not-last:border-b" style={{ animationDelay: `${idx * 40}ms` }}>
            <Row
              onClick={onSelect ? () => onSelect(item) : undefined}
              className={`flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors duration-150 md:px-5 ${isNow ? 'bg-mint-soft/60' : ''} ${
                onSelect ? 'hover:bg-bg' : ''
              }`}
            >
              <div className={`tabular w-12 shrink-0 text-[13px] leading-tight ${isPast ? 'text-faint' : ''}`}>
                <div className="font-semibold text-ink">{formatTime(session.start_time)}</div>
                <div className="text-muted">{formatTime(session.end_time)}</div>
              </div>
              <SubjectIcon subject={subject} size="md" className={isPast ? 'opacity-45' : ''} />
              <div className={`min-w-0 flex-1 ${isPast ? 'opacity-55' : ''}`}>
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-medium text-ink">{subject.name}</span>
                  {isNow && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">
                      <span className="size-1.5 rounded-full bg-mint" />
                      Ahora
                    </span>
                  )}
                </div>
                {(room || subject.professor) && (
                  <div className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-muted">
                    {room && <MapPin className="size-3 shrink-0" aria-hidden />}
                    {[room, subject.professor].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </Row>
          </li>
        )
      })}
    </ol>
  )
}

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, CalendarDays, Plus,
  CheckSquare, Clock, MapPin, Layers, List, Video, LayoutDashboard, Calendar as CalIcon
} from 'lucide-react';
import {
  format, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays,
  startOfWeek, endOfWeek, eachDayOfInterval, startOfMonth, endOfMonth,
  isSameMonth, isSameDay, isToday, parseISO
} from 'date-fns';
import { getCalendarEvents, createInstantMeeting } from '../api/calendar';
import { getLocalDate, formatTime, getUserTimezone, tzAbbr } from '../utils/timezone';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import MeetingModal from '../components/MeetingModal';
import TaskModal from '../components/TaskModal';
import toast from 'react-hot-toast';

/* ─── constants ─────────────────────────────────────────────────────────────── */
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PRIORITY_COLOR = {
  Low:    '#22c55e',
  Medium: '#3b82f6',
  High:   '#f59e0b',
  Urgent: '#ef4444',
};

const STATUS_COLOR = {
  Todo:        { bg: 'var(--badge-blue-bg)',   color: 'var(--badge-blue-text)' },
  'In Progress':{ bg: 'var(--badge-yellow-bg)',color: 'var(--badge-yellow-text)' },
  Done:        { bg: 'var(--badge-green-bg)',  color: 'var(--badge-green-text)' },
  Cancelled:   { bg: 'var(--badge-grey-bg,#f1f5f9)',  color: 'var(--text-muted)' },
};

/* ─── helpers ────────────────────────────────────────────────────────────────── */
function todayStr() {
  return new Date().toLocaleDateString('en-CA', { timeZone: getUserTimezone() });
}

/* ─── Component ──────────────────────────────────────────────────────────────── */
export default function Calendar() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [view, setView] = useState('month'); // 'month' | 'week' | 'day' | 'agenda'
  const [baseDate, setBaseDate] = useState(new Date());

  const [meetings, setMeetings] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);

  const [meetingModal, setMeetingModal] = useState(null);
  const [taskModal, setTaskModal] = useState(null);
  const [clickedDate, setClickedDate] = useState(null);

  /* ── fetch events ── */
  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch the grid boundaries containing baseDate (e.g. current month grid)
      const start = startOfWeek(startOfMonth(baseDate)).toISOString();
      const end = endOfWeek(endOfMonth(baseDate)).toISOString();
      
      const res = await getCalendarEvents(start, end);
      setMeetings(res.data.meetings || []);
      setTasks(res.data.tasks || []);
    } catch (err) {
      toast.error('Failed to load calendar events');
    } finally {
      setLoading(false);
    }
  }, [baseDate]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  /* ── socket: live notifications ── */
  useEffect(() => {
    if (!socket) return;
    const onInvite = (data) => {
      toast.success(data.message || `📅 You have a new meeting invite: ${data.title}`, { duration: 6000 });
      fetchEvents();
    };
    const onTask = (data) => {
      toast.success(data.message || `📋 New task assigned: ${data.title}`, { duration: 6000 });
      fetchEvents();
    };
    socket.on('meeting_invite', onInvite);
    socket.on('task_assigned',  onTask);
    return () => { socket.off('meeting_invite', onInvite); socket.off('task_assigned', onTask); };
  }, [socket, fetchEvents]);

  /* ── navigation ── */
  const navPrev = () => {
    if (view === 'month') setBaseDate(subMonths(baseDate, 1));
    else if (view === 'week') setBaseDate(subWeeks(baseDate, 1));
    else if (view === 'day') setBaseDate(subDays(baseDate, 1));
  };
  const navNext = () => {
    if (view === 'month') setBaseDate(addMonths(baseDate, 1));
    else if (view === 'week') setBaseDate(addWeeks(baseDate, 1));
    else if (view === 'day') setBaseDate(addDays(baseDate, 1));
  };
  const goToday = () => setBaseDate(new Date());

  const getHeaderTitle = () => {
    if (view === 'month') return format(baseDate, 'MMMM yyyy');
    if (view === 'week') return `Week of ${format(startOfWeek(baseDate), 'MMM d, yyyy')}`;
    if (view === 'day') return format(baseDate, 'EEEE, MMM d, yyyy');
    return format(baseDate, 'MMMM yyyy');
  };

  /* ── event lookup by local date ── */
  const eventMap = {}; // { 'YYYY-MM-DD': { meetings: [], tasks: [] } }
  [...meetings, ...tasks].forEach(ev => {
    const dateKey = getLocalDate(ev.start_time || ev.due_date);
    if (!dateKey) return;
    if (!eventMap[dateKey]) eventMap[dateKey] = { meetings: [], tasks: [] };
    ev.type === 'meeting'
      ? eventMap[dateKey].meetings.push(ev)
      : eventMap[dateKey].tasks.push(ev);
  });

  const getDayEvents = (dateObj) => {
    const key = format(dateObj, 'yyyy-MM-dd');
    return eventMap[key] || { meetings: [], tasks: [] };
  };

  /* ── grids ── */
  const monthDays = eachDayOfInterval({ start: startOfWeek(startOfMonth(baseDate)), end: endOfWeek(endOfMonth(baseDate)) });
  const weekDays = eachDayOfInterval({ start: startOfWeek(baseDate), end: endOfWeek(baseDate) });
  const today = todayStr();

  /* ── upcoming agenda ── */
  const upcoming = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(new Date(), i);
    const key = format(d, 'yyyy-MM-dd');
    const ev = eventMap[key];
    if (ev && (ev.meetings.length || ev.tasks.length)) {
      upcoming.push({ key, day: d, meetings: ev.meetings, tasks: ev.tasks });
    }
  }

  /* ── click handlers ── */
  const openNew = (dateStr, type) => {
    setClickedDate(dateStr);
    if (type === 'meeting') setMeetingModal('new');
    else setTaskModal('new');
  };

  const openEvent = (ev) => {
    if (ev.type === 'meeting') setMeetingModal(ev);
    else setTaskModal(ev);
  };

  const handleSaved = () => { fetchEvents(); setClickedDate(null); };

  const handleInstantMeeting = async () => {
    try {
      const res = await createInstantMeeting();
      navigate(`/meeting/${res.data.id}`);
    } catch (err) {
      toast.error('Failed to create instant meeting');
    }
  };

  /* ── Render Event Chips ── */
  const renderEventChips = (evs, maxVisible = 2) => {
    if (!evs) return null;
    return (
      <>
        {evs.meetings.slice(0, maxVisible).map(m => (
          <div key={m.id} onClick={e => { e.stopPropagation(); openEvent(m); }}
            style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 6px', borderRadius: 5, marginBottom: 2, background: 'rgba(99,102,241,.15)', color: 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}
            title={`${m.title} • ${formatTime(m.start_time)}`}
          >
            📅 {m.title}
          </div>
        ))}
        {evs.tasks.slice(0, maxVisible).map(t => (
          <div key={t.id} onClick={e => { e.stopPropagation(); openEvent(t); }}
            style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 6px', borderRadius: 5, marginBottom: 2, background: `${PRIORITY_COLOR[t.priority]}22`, color: PRIORITY_COLOR[t.priority], overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}
            title={`${t.title} • ${t.priority} priority`}
          >
            ✓ {t.title}
          </div>
        ))}
        {(evs.meetings.length + evs.tasks.length) > maxVisible * 2 && (
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>
            +{(evs.meetings.length + evs.tasks.length) - (maxVisible * 2)} more
          </div>
        )}
      </>
    );
  };

  return (
    <div>
      {/* ── Page Header ── */}
      <div className="page-header" style={{ alignItems: 'center' }}>
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-subtitle">Meetings, tasks &amp; schedules in {tzAbbr()} ({getUserTimezone()})</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setTaskModal('new')}>
            <CheckSquare size={15} /> New Task
          </button>
          <button className="btn btn-primary" onClick={() => setMeetingModal('new')}>
            <Plus size={16} /> New Meeting
          </button>
        </div>
      </div>

      <div className="cal-layout">
        
        {/* ── MAIN CALENDAR ── */}
        <div className="card" style={{ overflow: 'hidden' }}>
          
          {/* Calendar toolbar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px 0', marginBottom: view === 'day' ? 16 : 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button className="btn-icon" onClick={navPrev} title="Previous"><ChevronLeft size={18} /></button>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0, minWidth: 200, textAlign: 'center' }}>
                {getHeaderTitle()}
              </h2>
              <button className="btn-icon" onClick={navNext} title="Next"><ChevronRight size={18} /></button>
              <button className="btn btn-ghost btn-sm" onClick={goToday}>Today</button>
            </div>

            {/* View switcher */}
            <div style={{ display: 'flex', background: 'var(--bg-secondary)', borderRadius: 10, padding: 3, gap: 2 }}>
              {[
                { id: 'month', icon: <Layers size={14} />, label: 'Month' },
                { id: 'week', icon: <LayoutDashboard size={14} />, label: 'Week' },
                { id: 'day', icon: <CalIcon size={14} />, label: 'Day' },
                { id: 'agenda', icon: <List size={14} />, label: 'Agenda' }
              ].map((v) => (
                <button key={v.id} onClick={() => setView(v.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '5px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                    fontSize: 12.5, fontWeight: 600, background: view === v.id ? 'var(--card-bg)' : 'transparent',
                    color: view === v.id ? 'var(--accent)' : 'var(--text-muted)', boxShadow: view === v.id ? 'var(--shadow-xs)' : 'none',
                    transition: 'all .15s',
                  }}
                >{v.icon}{v.label}</button>
              ))}
            </div>
          </div>

          {/* ── MONTH VIEW ── */}
          {view === 'month' && (
            <div style={{ padding: '12px 0 0' }}>
              <div className="cal-weekday-row">
                {WEEKDAYS.map(d => (
                  <div key={d} className="cal-weekday-cell">{d}</div>
                ))}
              </div>
              <div className="cal-grid">
                {monthDays.map((dObj, idx) => {
                  const dateStr = format(dObj, 'yyyy-MM-dd');
                  const isCurMonth = isSameMonth(dObj, baseDate);
                  const isDayToday = dateStr === today;
                  const evs = getDayEvents(dObj);
                  return (
                    <div key={idx} onClick={() => openNew(dateStr, 'meeting')}
                      className={`cal-day-cell ${isDayToday ? 'today' : ''} ${!isCurMonth ? 'other-month' : ''}`}
                    >
                      <div className="cal-day-num">{format(dObj, 'd')}</div>
                      {renderEventChips(evs, 1)}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── WEEK VIEW ── */}
          {view === 'week' && (
            <div style={{ padding: '12px 0 0' }}>
              <div className="cal-grid cal-grid--week">
                {weekDays.map((dObj, idx) => {
                  const dateStr = format(dObj, 'yyyy-MM-dd');
                  const isDayToday = dateStr === today;
                  const evs = getDayEvents(dObj);
                  return (
                    <div key={idx} onClick={() => openNew(dateStr, 'meeting')}
                      style={{
                        minHeight: 300, padding: '12px 8px', borderRight: (idx + 1) % 7 !== 0 ? '1px solid var(--border)' : 'none',
                        background: isDayToday ? 'var(--accent-light)' : 'transparent', cursor: 'pointer',
                      }}
                    >
                      <div style={{ textAlign: 'center', marginBottom: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{format(dObj, 'E')}</div>
                        <div style={{
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 8,
                          fontSize: 15, fontWeight: isDayToday ? 800 : 600, background: isDayToday ? 'var(--accent)' : 'transparent',
                          color: isDayToday ? '#fff' : 'var(--text-primary)', marginTop: 4,
                        }}>{format(dObj, 'd')}</div>
                      </div>
                      {renderEventChips(evs, 5)}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── DAY VIEW ── */}
          {view === 'day' && (() => {
            const evs = getDayEvents(baseDate);
            const dateStr = format(baseDate, 'yyyy-MM-dd');
            return (
              <div style={{ padding: '0 20px 20px' }}>
                 {loading && <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 40 }}>Loading…</div>}
                 {!loading && evs.meetings.length === 0 && evs.tasks.length === 0 && (
                   <div className="empty-state">
                     <CalendarDays size={40} style={{ opacity: .3, marginBottom: 12 }} />
                     <p>No events scheduled for {format(baseDate, 'MMMM do')}</p>
                     <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => openNew(dateStr, 'meeting')}><Plus size={16}/> Add Event</button>
                   </div>
                 )}
                 <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                   {evs.meetings.map(m => (
                     <div key={m.id} onClick={() => openEvent(m)} style={{
                        display: 'flex', alignItems: 'flex-start', gap: 14, padding: '16px', borderRadius: 12,
                        border: '1px solid rgba(99,102,241,.3)', background: 'var(--accent-light)', cursor: 'pointer',
                      }}>
                        <div style={{ background: '#fff', color: 'var(--accent)', padding: 8, borderRadius: 10, boxShadow: 'var(--shadow-sm)' }}><CalendarDays size={18} /></div>
                        <div style={{ flex: 1 }}>
                          <h4 style={{ margin: '0 0 6px', fontSize: 15, color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                            {m.title}
                            <button onClick={(e) => { e.stopPropagation(); navigate(`/meeting/${m.id}`); }} className="btn btn-primary" style={{ padding: '4px 12px', height: 28, fontSize: 12, borderRadius: 6, display: 'flex', gap: 6 }}><Video size={14} /> Join Room</button>
                          </h4>
                          <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', gap: 16 }}>
                            <span><Clock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} /> {formatTime(m.start_time)} – {formatTime(m.end_time)}</span>
                            {m.location && <span><MapPin size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} /> {m.location}</span>}
                          </div>
                        </div>
                     </div>
                   ))}
                   {evs.tasks.map(t => (
                     <div key={t.id} onClick={() => openEvent(t)} style={{
                        display: 'flex', alignItems: 'flex-start', gap: 14, padding: '16px', borderRadius: 12,
                        border: `1px solid ${PRIORITY_COLOR[t.priority]}44`, background: `${PRIORITY_COLOR[t.priority]}11`, cursor: 'pointer',
                      }}>
                        <div style={{ background: '#fff', color: PRIORITY_COLOR[t.priority], padding: 8, borderRadius: 10, boxShadow: 'var(--shadow-sm)' }}><CheckSquare size={18} /></div>
                        <div style={{ flex: 1 }}>
                          <h4 style={{ margin: '0 0 6px', fontSize: 15, color: 'var(--text-primary)', textDecoration: t.status === 'Done' ? 'line-through' : 'none' }}>{t.title}</h4>
                          <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', gap: 12 }}>
                            <span style={{ ...STATUS_COLOR[t.status], padding: '2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{t.status}</span>
                            <span style={{ color: PRIORITY_COLOR[t.priority], fontWeight: 600, marginTop: 2 }}>{t.priority} Priority</span>
                          </div>
                        </div>
                     </div>
                   ))}
                 </div>
              </div>
            );
          })()}

          {/* ── AGENDA VIEW ── */}
          {view === 'agenda' && (
             <div style={{ padding: 20 }}>
               {/* Pre-existing agenda code modified slightly for layout */}
               {loading && <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 40 }}>Loading…</div>}
               {!loading && upcoming.length === 0 && (
                 <div className="empty-state">
                   <List size={40} style={{ opacity: .3, marginBottom: 12 }} />
                   <p>No upcoming events in the next 7 days</p>
                 </div>
               )}
               {upcoming.map(({ key, day, meetings: ms, tasks: ts }) => (
                 <div key={key} style={{ marginBottom: 24 }}>
                   <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 10 }}>
                     {format(day, 'EEEE, MMMM dd')}
                     {key === today && <span className="badge badge-purple" style={{ marginLeft: 8, fontSize: 10 }}>Today</span>}
                   </div>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                     {ms.map(m => (
                       <div key={m.id} onClick={() => openEvent(m)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 10, border: '1px solid rgba(99,102,241,.2)', background: 'var(--accent-light)', cursor: 'pointer' }}>
                         <CalendarDays size={16} color="var(--accent)" />
                         <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                           <div>
                             <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{m.title}</div>
                             <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{formatTime(m.start_time)} – {formatTime(m.end_time)}</div>
                           </div>
                           <button onClick={(e) => { e.stopPropagation(); navigate(`/meeting/${m.id}`); }} className="btn btn-primary" style={{ padding: '4px 10px', height: 26, fontSize: 11, borderRadius: 6, display: 'flex', gap: 4 }}><Video size={12} /> Join</button>
                         </div>
                       </div>
                     ))}
                     {ts.map(t => (
                        <div key={t.id} onClick={() => openEvent(t)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 10, border: `1px solid ${PRIORITY_COLOR[t.priority]}33`, background: `${PRIORITY_COLOR[t.priority]}11`, cursor: 'pointer' }}>
                          <CheckSquare size={16} color={PRIORITY_COLOR[t.priority]} />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', textDecoration: t.status === 'Done' ? 'line-through' : 'none' }}>{t.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{t.priority} • {t.status}</div>
                          </div>
                        </div>
                     ))}
                   </div>
                 </div>
               ))}
             </div>
          )}

        </div>

        {/* ── RIGHT SIDEBAR ── */}
        <div className="cal-sidebar">
          {/* Quick add */}
          <div className="card" style={{ padding: 16 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 12 }}>Quick Add</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button className="btn btn-primary" style={{ justifyContent: 'flex-start', gap: 10, background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none' }} onClick={handleInstantMeeting}>
                <Video size={15} /> Instant Meeting
              </button>
              <button className="btn btn-primary" style={{ justifyContent: 'flex-start', gap: 10 }} onClick={() => openNew(format(baseDate, 'yyyy-MM-dd'), 'meeting')}>
                <CalendarDays size={15} /> Schedule Meeting
              </button>
              <button className="btn btn-ghost" style={{ justifyContent: 'flex-start', gap: 10, borderColor: 'var(--border)' }} onClick={() => openNew(format(baseDate, 'yyyy-MM-dd'), 'task')}>
                <CheckSquare size={15} /> Create Task
              </button>
            </div>
          </div>

          {/* Today's Agenda */}
          <div className="card" style={{ padding: 16 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 12 }}>
              Today's Agenda
            </p>
            {(() => {
              const tdEvs = eventMap[today] || { meetings: [], tasks: [] };
              if (tdEvs.meetings.length === 0 && tdEvs.tasks.length === 0) {
                return <p style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>No events today</p>;
              }
              return (
                <>
                  {tdEvs.meetings.map(m => (
                    <div key={m.id} onClick={() => openEvent(m)} style={{ display: 'flex', gap: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--accent-light)', marginBottom: 6, cursor: 'pointer', border: '1px solid rgba(99,102,241,.15)' }}>
                      <CalendarDays size={14} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          {m.title}
                          <button onClick={(e) => { e.stopPropagation(); navigate(`/meeting/${m.id}`); }} style={{ background: 'transparent', border: 'none', color: 'var(--accent)', cursor: 'pointer', display: 'flex', alignItems: 'center' }} title="Join Call"><Video size={14} /></button>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{formatTime(m.start_time)} – {formatTime(m.end_time)}</div>
                      </div>
                    </div>
                  ))}
                  {tdEvs.tasks.map(t => (
                    <div key={t.id} onClick={() => openEvent(t)} style={{ display: 'flex', gap: 10, padding: '8px 10px', borderRadius: 8, background: `${PRIORITY_COLOR[t.priority]}11`, marginBottom: 6, cursor: 'pointer', border: `1px solid ${PRIORITY_COLOR[t.priority]}33` }}>
                      <CheckSquare size={14} style={{ color: PRIORITY_COLOR[t.priority], flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', textDecoration: t.status === 'Done' ? 'line-through' : 'none' }}>{t.title}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.priority} • {t.status}</div>
                      </div>
                    </div>
                  ))}
                </>
              );
            })()}
          </div>

          {/* This month summary */}
          <div className="card" style={{ padding: 16 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 12 }}>
              {format(baseDate, 'MMMM')} Summary
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[
                { label: 'Meetings', value: meetings.length, color: 'var(--accent)', icon: <CalendarDays size={16} /> },
                { label: 'Tasks',    value: tasks.length,    color: '#22c55e',        icon: <CheckSquare size={16} /> },
                { label: 'Done',     value: tasks.filter(t => t.status === 'Done').length,        color: '#10b981', icon: '✅' },
                { label: 'Pending',  value: tasks.filter(t => t.status !== 'Done' && t.status !== 'Cancelled').length, color: '#f59e0b', icon: '⏳' },
              ].map(s => (
                <div key={s.label} style={{ textAlign: 'center', padding: '10px 8px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Modals ── */}
      {meetingModal && (
        <MeetingModal
          meeting={meetingModal !== 'new' ? meetingModal : undefined}
          defaultDate={meetingModal === 'new' ? clickedDate : undefined}
          onClose={() => { setMeetingModal(null); setClickedDate(null); }}
          onSaved={handleSaved}
          onDeleted={handleSaved}
        />
      )}
      {taskModal && (
        <TaskModal
          task={taskModal !== 'new' ? taskModal : undefined}
          defaultDate={taskModal === 'new' ? clickedDate : undefined}
          onClose={() => { setTaskModal(null); setClickedDate(null); }}
          onSaved={handleSaved}
          onDeleted={handleSaved}
        />
      )}
    </div>
  );
}

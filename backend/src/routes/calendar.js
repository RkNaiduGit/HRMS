const express = require('express');
const pool    = require('../db/connection');
const auth    = require('../middleware/auth');

const router = express.Router();

/* ─── helpers ─────────────────────────────────────────────────────────────── */
// All datetimes stored in DB as UTC DATETIME (no tz info).
// We suffix 'Z' when sending to clients so JS treats them as UTC.
const utcify = (val) => {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return val.toString().replace(' ', 'T') + (val.toString().endsWith('Z') ? '' : 'Z');
};

const formatMeeting = (m) => ({
  ...m,
  start_time: utcify(m.start_time),
  end_time:   utcify(m.end_time),
  created_at: utcify(m.created_at),
  type: 'meeting',
});

const formatTask = (t) => ({
  ...t,
  due_date:   utcify(t.due_date),
  created_at: utcify(t.created_at),
  updated_at: utcify(t.updated_at),
  type: 'task',
});

/* ─── GET /api/calendar ───────────────────────────────────────────────────── */
// Returns all meetings (where user is creator OR attendee) +
// tasks (user_id = me OR assigned_by = me) within a date range.
// Query params: ?start=ISO&end=ISO (optional; defaults to current month UTC)
router.get('/', auth, async (req, res) => {
  try {
    const now   = new Date();
    const start = req.query.start
      ? new Date(req.query.start).toISOString().replace('T', ' ').slice(0, 19)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().replace('T', ' ').slice(0, 19);
    const end   = req.query.end
      ? new Date(req.query.end).toISOString().replace('T', ' ').slice(0, 19)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59)).toISOString().replace('T', ' ').slice(0, 19);

    const uid = req.user.id;

    // Meetings where user is creator or attendee
    const [meetings] = await pool.query(
      `SELECT DISTINCT m.*, u.name AS creator_name,
        (SELECT GROUP_CONCAT(a.user_id) FROM meeting_attendees a WHERE a.meeting_id = m.id) AS attendee_ids,
        (SELECT GROUP_CONCAT(u2.name ORDER BY u2.name SEPARATOR ', ')
         FROM meeting_attendees a2 JOIN users u2 ON a2.user_id = u2.id
         WHERE a2.meeting_id = m.id) AS attendee_names
       FROM meetings m
       JOIN users u ON m.created_by = u.id
       LEFT JOIN meeting_attendees ma ON ma.meeting_id = m.id
       WHERE (m.created_by = ? OR ma.user_id = ?)
         AND m.start_time BETWEEN ? AND ?
       ORDER BY m.start_time ASC`,
      [uid, uid, start, end]
    );

    // Tasks for this user (assigned to them or created by them as admin)
    const [tasks] = await pool.query(
      `SELECT t.*, u.name AS assignee_name,
        (SELECT name FROM users WHERE id = t.assigned_by) AS assigner_name
       FROM tasks t
       JOIN users u ON t.user_id = u.id
       WHERE (t.user_id = ? OR t.assigned_by = ?)
         AND (t.due_date IS NULL OR t.due_date BETWEEN ? AND ?)
       ORDER BY t.due_date ASC`,
      [uid, uid, start, end]
    );

    res.json({
      meetings: meetings.map(formatMeeting),
      tasks:    tasks.map(formatTask),
    });
  } catch (err) {
    console.error('[Calendar GET]', err);
    res.status(500).json({ message: err.message });
  }
});

/* ─── POST /api/calendar/meetings/instant ─────────────────────────────────── */
router.post('/meetings/instant', auth, async (req, res) => {
  const { attendee_id } = req.body;
  
  const title = `Instant Meeting - ${req.user.name.split(' ')[0]}`;
  const start_time = new Date().toISOString();
  const end_time = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // +1 hour

  const toDbUtc = (iso) => new Date(iso).toISOString().replace('T', ' ').slice(0, 19);

  try {
    const [r] = await pool.query(
      `INSERT INTO meetings (title, description, location, start_time, end_time, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [title, 'Instant video call', null, toDbUtc(start_time), toDbUtc(end_time), req.user.id]
    );
    const meetingId = r.insertId;

    if (attendee_id && attendee_id !== req.user.id) {
      await pool.query(
        `INSERT IGNORE INTO meeting_attendees (meeting_id, user_id) VALUES (?, ?)`,
        [meetingId, attendee_id]
      );
      
      const io = req.app.get('io');
      if (io) {
        io.to(`user_${attendee_id}`).emit('incoming_instant_call', {
          meetingId,
          title,
          fromUser: { id: req.user.id, name: req.user.name },
          message: `📹 ${req.user.name} is calling you...`
        });
      }
    }

    const [[meeting]] = await pool.query(
      `SELECT m.*, u.name AS creator_name FROM meetings m JOIN users u ON m.created_by = u.id WHERE m.id = ?`,
      [meetingId]
    );
    res.status(201).json(formatMeeting(meeting));
  } catch (err) {
    console.error('[Instant Meeting POST]', err);
    res.status(500).json({ message: err.message });
  }
});

/* ─── POST /api/calendar/meetings/:id/invite ─────────────────────────────── */
router.post('/meetings/:id/invite', auth, async (req, res) => {
  const { attendee_id } = req.body;
  if (!attendee_id) return res.status(400).json({ message: 'attendee_id is required' });

  try {
    const [[meet]] = await pool.query('SELECT * FROM meetings WHERE id = ?', [req.params.id]);
    if (!meet) return res.status(404).json({ message: 'Meeting not found' });

    await pool.query(
      `INSERT IGNORE INTO meeting_attendees (meeting_id, user_id) VALUES (?, ?)`,
      [req.params.id, attendee_id]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`user_${attendee_id}`).emit('incoming_instant_call', {
        meetingId: req.params.id,
        title: meet.title || 'Meeting',
        fromUser: { id: req.user.id, name: req.user.name },
        message: `📹 ${req.user.name.split(' ')[0]} is inviting you to join the meeting`
      });
    }

    res.json({ message: 'Invitation sent' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

/* ─── POST /api/calendar/meetings ────────────────────────────────────────── */
router.post('/meetings', auth, async (req, res) => {
  const { title, description, location, start_time, end_time, attendee_ids = [] } = req.body;
  if (!title || !start_time || !end_time) {
    return res.status(400).json({ message: 'title, start_time and end_time are required.' });
  }
  if (new Date(start_time) >= new Date(end_time)) {
    return res.status(400).json({ message: 'End time must be after start time.' });
  }

  const now = new Date();
  const minValidTime = new Date(now.getTime() - 5 * 60000); // 5 min grace period
  if (new Date(start_time) < minValidTime) {
    return res.status(400).json({ message: 'Meetings cannot be scheduled in the past.' });
  }

  if (!Array.isArray(attendee_ids) || attendee_ids.length === 0) {
    return res.status(400).json({ message: 'At least one attendee is required for a group meeting.' });
  }

  const toDbUtc = (iso) => new Date(iso).toISOString().replace('T', ' ').slice(0, 19);

  try {
    const [r] = await pool.query(
      `INSERT INTO meetings (title, description, location, start_time, end_time, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [title, description || null, location || null, toDbUtc(start_time), toDbUtc(end_time), req.user.id]
    );
    const meetingId = r.insertId;

    // Insert attendees (deduplicate, exclude creator)
    const ids = [...new Set(attendee_ids.map(Number).filter(id => id !== req.user.id))];
    if (ids.length) {
      await pool.query(
        `INSERT IGNORE INTO meeting_attendees (meeting_id, user_id) VALUES ${ids.map(() => '(?,?)').join(',')}`,
        ids.flatMap(id => [meetingId, id])
      );
    }

    // Socket notification → each attendee gets notified
    const io = req.app.get('io');
    if (io && ids.length) {
      const [creator] = await pool.query('SELECT name FROM users WHERE id = ?', [req.user.id]);
      ids.forEach(uid => {
        io.to(`user_${uid}`).emit('meeting_invite', {
          meetingId,
          title,
          start_time: start_time,
          creator: creator[0]?.name || 'Someone',
          message: `📅 ${creator[0]?.name || 'Someone'} invited you to "${title}"`,
        });
      });
    }

    // Fetch and return the created meeting
    const [[meeting]] = await pool.query(
      `SELECT m.*, u.name AS creator_name FROM meetings m JOIN users u ON m.created_by = u.id WHERE m.id = ?`,
      [meetingId]
    );
    res.status(201).json(formatMeeting(meeting));
  } catch (err) {
    console.error('[Meeting POST]', err);
    res.status(500).json({ message: err.message });
  }
});

/* ─── PUT /api/calendar/meetings/:id ─────────────────────────────────────── */
router.put('/meetings/:id', auth, async (req, res) => {
  const { title, description, location, start_time, end_time, attendee_ids = [] } = req.body;
  if (!title || !start_time || !end_time) {
    return res.status(400).json({ message: 'title, start_time and end_time are required.' });
  }
  if (new Date(start_time) >= new Date(end_time)) {
    return res.status(400).json({ message: 'End time must be after start time.' });
  }
  if (!Array.isArray(attendee_ids) || attendee_ids.length === 0) {
    return res.status(400).json({ message: 'At least one attendee is required for a group meeting.' });
  }
  const toDbUtc = (iso) => new Date(iso).toISOString().replace('T', ' ').slice(0, 19);

  try {
    const [[meet]] = await pool.query('SELECT created_by FROM meetings WHERE id = ?', [req.params.id]);
    if (!meet) return res.status(404).json({ message: 'Meeting not found.' });
    if (meet.created_by !== req.user.id && !['super_admin', 'hr_manager'].includes(req.user.role))
      return res.status(403).json({ message: 'Only the creator can edit this meeting.' });

    await pool.query(
      `UPDATE meetings SET title=?, description=?, location=?, start_time=?, end_time=? WHERE id=?`,
      [title, description || null, location || null, toDbUtc(start_time), toDbUtc(end_time), req.params.id]
    );

    // Sync attendees
    await pool.query('DELETE FROM meeting_attendees WHERE meeting_id = ?', [req.params.id]);
    const ids = [...new Set(attendee_ids.map(Number).filter(id => id !== req.user.id))];
    if (ids.length) {
      await pool.query(
        `INSERT IGNORE INTO meeting_attendees (meeting_id, user_id) VALUES ${ids.map(() => '(?,?)').join(',')}`,
        ids.flatMap(id => [req.params.id, id])
      );
    }

    res.json({ message: 'Meeting updated.' });
  } catch (err) {
    console.error('[Meeting PUT]', err);
    res.status(500).json({ message: err.message });
  }
});

/* ─── DELETE /api/calendar/meetings/:id ──────────────────────────────────── */
router.delete('/meetings/:id', auth, async (req, res) => {
  try {
    const [[meet]] = await pool.query('SELECT created_by FROM meetings WHERE id = ?', [req.params.id]);
    if (!meet) return res.status(404).json({ message: 'Meeting not found.' });
    if (meet.created_by !== req.user.id && !['super_admin', 'hr_manager'].includes(req.user.role))
      return res.status(403).json({ message: 'Only the creator can delete this meeting.' });

    await pool.query('DELETE FROM meetings WHERE id = ?', [req.params.id]);
    res.json({ message: 'Meeting deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

/* ─── POST /api/calendar/tasks ───────────────────────────────────────────── */
router.post('/tasks', auth, async (req, res) => {
  const { title, description, due_date, priority = 'Medium', status = 'Todo', user_id } = req.body;
  if (!title) return res.status(400).json({ message: 'title is required.' });

  const isAdmin = ['super_admin', 'hr_manager'].includes(req.user.role);
  const targetUserId  = (isAdmin && user_id) ? Number(user_id) : req.user.id;
  const assignedBy    = (isAdmin && user_id && Number(user_id) !== req.user.id) ? req.user.id : null;
  const toDbUtc = (iso) => iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 19) : null;

  try {
    const [r] = await pool.query(
      `INSERT INTO tasks (title, description, due_date, priority, status, user_id, assigned_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [title, description || null, toDbUtc(due_date), priority, status, targetUserId, assignedBy]
    );

    // Notify assignee if different from creator
    if (assignedBy && targetUserId !== req.user.id) {
      const io = req.app.get('io');
      if (io) {
        const [assigner] = await pool.query('SELECT name FROM users WHERE id = ?', [req.user.id]);
        io.to(`user_${targetUserId}`).emit('task_assigned', {
          taskId: r.insertId,
          title,
          assignerName: assigner[0]?.name || 'Someone',
          message: `📋 ${assigner[0]?.name} assigned you a task: "${title}"`,
        });
      }
    }

    const [[task]] = await pool.query('SELECT * FROM tasks WHERE id = ?', [r.insertId]);
    res.status(201).json(formatTask(task));
  } catch (err) {
    console.error('[Task POST]', err);
    res.status(500).json({ message: err.message });
  }
});

/* ─── PUT /api/calendar/tasks/:id ────────────────────────────────────────── */
router.put('/tasks/:id', auth, async (req, res) => {
  const { title, description, due_date, priority, status, user_id } = req.body;
  const toDbUtc = (iso) => iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 19) : null;

  try {
    const [[task]] = await pool.query('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const isAdmin = ['super_admin', 'hr_manager'].includes(req.user.role);
    if (task.user_id !== req.user.id && task.assigned_by !== req.user.id && !isAdmin)
      return res.status(403).json({ message: 'Access denied.' });

    const targetUserId = (isAdmin && user_id) ? Number(user_id) : task.user_id;

    await pool.query(
      `UPDATE tasks SET title=?, description=?, due_date=?, priority=?, status=?, user_id=? WHERE id=?`,
      [title, description || null, toDbUtc(due_date), priority, status, targetUserId, req.params.id]
    );

    const [[updated]] = await pool.query('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    res.json(formatTask(updated));
  } catch (err) {
    console.error('[Task PUT]', err);
    res.status(500).json({ message: err.message });
  }
});

/* ─── DELETE /api/calendar/tasks/:id ─────────────────────────────────────── */
router.delete('/tasks/:id', auth, async (req, res) => {
  try {
    const [[task]] = await pool.query('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const isAdmin = ['super_admin', 'hr_manager'].includes(req.user.role);
    if (task.user_id !== req.user.id && task.assigned_by !== req.user.id && !isAdmin)
      return res.status(403).json({ message: 'Access denied.' });

    await pool.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
    res.json({ message: 'Task deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

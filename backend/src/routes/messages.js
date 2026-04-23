const express = require('express');
const router = express.router || express.Router;
const route = router();
const pool = require('../db/connection');
const auth = require('../middleware/auth');

route.use(auth);

// 1. Get all contacts (Users & Groups)
route.get('/contacts', async (req, res) => {
  try {
    const myId = req.user.id;
    // Get all users except me, with unread message counts
    const [users] = await pool.query(
      `SELECT u.id, u.name, u.email, COALESCE(e.position, r.name) as role,
              (SELECT COUNT(*) FROM messages m WHERE m.sender_id = u.id AND m.receiver_id = ? AND m.is_read = FALSE) as unread_count
       FROM users u 
       JOIN roles r ON u.role_id = r.id 
       LEFT JOIN employees e ON u.employee_id = e.id
       WHERE u.id != ? AND r.name != 'super_admin'`,
      [myId, myId]
    );

    // Get my groups
    const [groups] = await pool.query(
      `SELECT g.id, g.name, gm.can_read, gm.can_write 
       FROM chat_groups g 
       JOIN chat_group_members gm ON g.id = gm.group_id 
       WHERE gm.user_id = ?`,
      [myId]
    );

    res.json({ users, groups });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error fetching contacts' });
  }
});

// 2. Get direct messages with a specific user
route.get('/direct/:userId', async (req, res) => {
  try {
    const myId = req.user.id;
    const { userId } = req.params;

    const [messages] = await pool.query(
      `SELECT m.*, u.name as sender_name 
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) 
          OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC`,
      [myId, userId, userId, myId]
    );

    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error fetching direct messages' });
  }
});

// 3. Send direct message
route.post('/direct/:userId', async (req, res) => {
  try {
    const myId = req.user.id;
    const { userId } = req.params; // receiver
    const { content } = req.body;

    if (!content) return res.status(400).json({ error: 'Content is required' });

    const [result] = await pool.query(
      `INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)`,
      [myId, userId, content]
    );

    // Get the newly inserted message to emit
    const [newMsg] = await pool.query(
      `SELECT m.*, u.name as sender_name FROM messages m JOIN users u ON m.sender_id = u.id WHERE m.id = ?`,
      [result.insertId]
    );

    const msg = newMsg[0];
    const io = req.app.get('io');
    if (io) {
      // emit to receiver
      io.to(`user_${userId}`).emit('receive_message', msg);
      // emit to sender (so their other clients get it)
      io.to(`user_${myId}`).emit('receive_message', msg);
    }

    res.status(201).json(msg);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error sending message' });
  }
});

// 4. Get group messages
route.get('/group/:groupId', async (req, res) => {
  try {
    const myId = req.user.id;
    const { groupId } = req.params;

    // Check if user is in the group and CAN READ
    const [membership] = await pool.query(
      `SELECT can_read FROM chat_group_members WHERE group_id = ? AND user_id = ?`,
      [groupId, myId]
    );

    if (membership.length === 0 || !membership[0].can_read) {
      return res.status(403).json({ error: 'Access denied: Cannot read this group' });
    }

    const [messages] = await pool.query(
      `SELECT m.*, u.name as sender_name 
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.group_id = ?
       ORDER BY m.created_at ASC`,
      [groupId]
    );

    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error fetching group messages' });
  }
});

// 5. Send group message
route.post('/group/:groupId', async (req, res) => {
  try {
    const myId = req.user.id;
    const { groupId } = req.params;
    const { content } = req.body;

    // Verify membership and write permission
    const [membership] = await pool.query(
      `SELECT can_write FROM chat_group_members WHERE group_id = ? AND user_id = ?`,
      [groupId, myId]
    );

    if (membership.length === 0 || !membership[0].can_write) {
      return res.status(403).json({ error: 'Access denied: Cannot write to this group' });
    }

    if (!content) return res.status(400).json({ error: 'Content is required' });

    const [result] = await pool.query(
      `INSERT INTO messages (sender_id, group_id, content) VALUES (?, ?, ?)`,
      [myId, groupId, content]
    );

    const [newMsg] = await pool.query(
      `SELECT m.*, u.name as sender_name FROM messages m JOIN users u ON m.sender_id = u.id WHERE m.id = ?`,
      [result.insertId]
    );

    const msg = newMsg[0];
    const io = req.app.get('io');
    if (io) {
      io.to(`group_${groupId}`).emit('receive_group_message', msg);
    }

    res.status(201).json(msg);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error sending group message' });
  }
});

// 6. Mark messages as read
route.put('/read', async (req, res) => {
  try {
    const myId = req.user.id;
    const { senderId } = req.body;

    await pool.query(
      `UPDATE messages SET is_read = TRUE WHERE receiver_id = ? AND sender_id = ? AND is_read = FALSE`,
      [myId, senderId]
    );

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error marking messages as read' });
  }
});

module.exports = route;

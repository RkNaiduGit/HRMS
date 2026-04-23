const express = require('express');
const router = express.router || express.Router;
const route = router();
const pool = require('../db/connection');
const auth = require('../middleware/auth');

route.use(auth);

// Helper admin middleware
const requireAdmin = (req, res, next) => {
  if (!['super_admin', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Super Admin access required' });
  }
  next();
};

// 1. Get all groups (Admin view)
route.get('/', requireAdmin, async (req, res) => {
  try {
    const [groups] = await pool.query(
      `SELECT g.*, u.name as creator_name,
       (SELECT COUNT(*) FROM chat_group_members m WHERE m.group_id = g.id) as member_count
       FROM chat_groups g
       JOIN users u ON g.created_by = u.id
       ORDER BY g.created_at DESC`
    );
    res.json(groups);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
});

// 2. Create a group
route.post('/', requireAdmin, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Group name is required' });

    const [result] = await pool.query(
      `INSERT INTO chat_groups (name, created_by) VALUES (?, ?)`,
      [name, req.user.id]
    );

    // Add creator as member automatically with full permissions
    await pool.query(
      `INSERT INTO chat_group_members (group_id, user_id, can_read, can_write) VALUES (?, ?, TRUE, TRUE)`,
      [result.insertId, req.user.id]
    );

    res.status(201).json({ id: result.insertId, name, created_by: req.user.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create group' });
  }
});

// 3. Get members of a group
route.get('/:groupId/members', requireAdmin, async (req, res) => {
  try {
    const { groupId } = req.params;
    const [members] = await pool.query(
      `SELECT m.user_id, u.name, u.email, m.can_read, m.can_write 
       FROM chat_group_members m
       JOIN users u ON m.user_id = u.id
       WHERE m.group_id = ?`,
      [groupId]
    );
    res.json(members);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch group members' });
  }
});

// 4. Add/Update a member's permissions
route.post('/:groupId/members', requireAdmin, async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId, can_read, can_write } = req.body;

    if (!userId) return res.status(400).json({ error: 'User ID is required' });

    await pool.query(
      `INSERT INTO chat_group_members (group_id, user_id, can_read, can_write) 
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE can_read = VALUES(can_read), can_write = VALUES(can_write)`,
      [groupId, userId, can_read ?? true, can_write ?? true]
    );

    res.json({ success: true, message: 'Member added/updated' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to manage group member' });
  }
});

// 5. Remove a member from a group
route.delete('/:groupId/members/:userId', requireAdmin, async (req, res) => {
  try {
    const { groupId, userId } = req.params;
    await pool.query(
      `DELETE FROM chat_group_members WHERE group_id = ? AND user_id = ?`,
      [groupId, userId]
    );
    res.json({ success: true, message: 'Member removed' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to remove member' });
  }
});

// 6. Delete a group
route.delete('/:groupId', requireAdmin, async (req, res) => {
  try {
    const { groupId } = req.params;
    await pool.query(`DELETE FROM chat_groups WHERE id = ?`, [groupId]);
    res.json({ success: true, message: 'Group deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete group' });
  }
});

module.exports = route;

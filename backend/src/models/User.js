'use strict';

const { v4: uuidv4 } = require('uuid');
const { db, nowIso } = require('../db/database');

function publicUser(row) {
  if (!row) return null;
  return { id: row.id, nama: row.nama, email: row.email, role: row.role };
}

const UserModel = {
  findAll() {
    return db.prepare('SELECT id, nama, email, role FROM users ORDER BY created_at ASC').all();
  },

  findByEmail(email) {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) || null;
  },

  findById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) || null;
  },

  create({ nama, email, password }) {
    const user = {
      id: uuidv4(),
      nama,
      email,
      password,
      role: 'user',
      created_at: nowIso(),
    };

    db.prepare(`
      INSERT INTO users (id, nama, email, password, role, created_at)
      VALUES (@id, @nama, @email, @password, @role, @created_at)
    `).run(user);

    return publicUser(user);
  },

  _reset(seed = null) {
    db.prepare("DELETE FROM users WHERE role NOT IN ('admin', 'scanner')").run();
    if (Array.isArray(seed)) {
      db.prepare('DELETE FROM users').run();
      const stmt = db.prepare(`
        INSERT INTO users (id, nama, email, password, role, created_at)
        VALUES (@id, @nama, @email, @password, @role, @created_at)
      `);
      const insertMany = db.transaction((rows) => {
        rows.forEach((row) => stmt.run({
          id: row.id,
          nama: row.nama,
          email: row.email,
          password: row.password,
          role: row.role || 'user',
          created_at: row.created_at || nowIso(),
        }));
      });
      insertMany(seed);
    }
  },
};

module.exports = UserModel;

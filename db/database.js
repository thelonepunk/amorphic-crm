const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'crm.db');
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Initialize schema if needed
const schemaPath = path.join(__dirname, 'schema.sql');
if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);
    console.log('✅ Database schema initialized');
}

// Helper functions
const dbHelpers = {
    // Get all with optional filters
    all(table, where = {}, orderBy = 'created_at DESC', limit = 100) {
        let sql = `SELECT * FROM ${table}`;
        const values = [];
        
        if (Object.keys(where).length > 0) {
            const conditions = Object.entries(where).map(([key, val]) => {
                values.push(val);
                return `${key} = ?`;
            });
            sql += ` WHERE ${conditions.join(' AND ')}`;
        }
        
        sql += ` ORDER BY ${orderBy} LIMIT ${limit}`;
        return db.prepare(sql).all(...values);
    },
    
    // Get one by ID
    get(table, id) {
        return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
    },
    
    // Search across tables
    search(query) {
        const searchTerm = `%${query}%`;
        const results = {
            organizations: db.prepare(`
                SELECT * FROM organizations 
                WHERE name LIKE ? OR city LIKE ?
                LIMIT 20
            `).all(searchTerm, searchTerm),
            contacts: db.prepare(`
                SELECT c.*, o.name as org_name 
                FROM contacts c
                LEFT JOIN organizations o ON c.organization_id = o.id
                WHERE c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?
                LIMIT 20
            `).all(searchTerm, searchTerm, searchTerm, searchTerm),
            orders: db.prepare(`
                SELECT ord.*, o.name as org_name, c.first_name, c.last_name
                FROM orders ord
                LEFT JOIN organizations o ON ord.organization_id = o.id
                LEFT JOIN contacts c ON ord.contact_id = c.id
                WHERE ord.order_number LIKE ? OR o.name LIKE ?
                LIMIT 20
            `).all(searchTerm, searchTerm)
        };
        return results;
    },
    
    // Insert
    insert(table, data) {
        const keys = Object.keys(data);
        const placeholders = keys.map(() => '?').join(', ');
        const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;
        const result = db.prepare(sql).run(...Object.values(data));
        return result.lastInsertRowid;
    },
    
    // Update
    update(table, id, data) {
        data.updated_at = new Date().toISOString();
        const sets = Object.keys(data).map(k => `${k} = ?`).join(', ');
        const sql = `UPDATE ${table} SET ${sets} WHERE id = ?`;
        return db.prepare(sql).run(...Object.values(data), id);
    },
    
    // Delete
    delete(table, id) {
        return db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    },
    
    // Raw query
    query(sql, params = []) {
        return db.prepare(sql).all(...params);
    },
    
    // Raw run (for INSERT/UPDATE/DELETE)
    run(sql, params = []) {
        return db.prepare(sql).run(...params);
    },
    
    // Dashboard stats
    getStats() {
        return {
            organizations: db.prepare('SELECT COUNT(*) as count FROM organizations').get().count,
            contacts: db.prepare('SELECT COUNT(*) as count FROM contacts').get().count,
            enquiries: {
                total: db.prepare('SELECT COUNT(*) as count FROM enquiries').get().count,
                new: db.prepare("SELECT COUNT(*) as count FROM enquiries WHERE status = 'new'").get().count,
                in_progress: db.prepare("SELECT COUNT(*) as count FROM enquiries WHERE status = 'in_progress'").get().count
            },
            orders: {
                total: db.prepare('SELECT COUNT(*) as count FROM orders').get().count,
                pending: db.prepare("SELECT COUNT(*) as count FROM orders WHERE production_status = 'pending'").get().count,
                production: db.prepare("SELECT COUNT(*) as count FROM orders WHERE production_status = 'production'").get().count
            },
            revenue: db.prepare("SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE payment_status = 'paid'").get().total
        };
    }
};

module.exports = { db, ...dbHelpers };

const mysql = require('mysql2/promise');

// Connection pool
let pool;

async function getPool() {
    if (!pool) {
        pool = mysql.createPool({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'amorphic_crm',
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0
        });
        console.log('✅ Database pool created');
    }
    return pool;
}

// Helper functions
const dbHelpers = {
    // Get all with optional filters
    async all(table, where = {}, orderBy = 'created_at DESC', limit = 100) {
        const pool = await getPool();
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
        const [rows] = await pool.execute(sql, values);
        return rows;
    },
    
    // Get one by ID
    async get(table, id) {
        const pool = await getPool();
        const [rows] = await pool.execute(`SELECT * FROM ${table} WHERE id = ?`, [id]);
        return rows[0];
    },
    
    // Search across tables
    async search(query) {
        const pool = await getPool();
        const searchTerm = `%${query}%`;
        
        const [organizations] = await pool.execute(`
            SELECT * FROM organizations 
            WHERE name LIKE ? OR city LIKE ?
            LIMIT 20
        `, [searchTerm, searchTerm]);
        
        const [contacts] = await pool.execute(`
            SELECT c.*, o.name as org_name 
            FROM contacts c
            LEFT JOIN organizations o ON c.organization_id = o.id
            WHERE c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?
            LIMIT 20
        `, [searchTerm, searchTerm, searchTerm, searchTerm]);
        
        const [orders] = await pool.execute(`
            SELECT ord.*, o.name as org_name, c.first_name, c.last_name
            FROM orders ord
            LEFT JOIN organizations o ON ord.organization_id = o.id
            LEFT JOIN contacts c ON ord.contact_id = c.id
            WHERE ord.order_number LIKE ? OR o.name LIKE ?
            LIMIT 20
        `, [searchTerm, searchTerm]);
        
        return { organizations, contacts, orders };
    },
    
    // Insert
    async insert(table, data) {
        const pool = await getPool();
        const keys = Object.keys(data);
        const placeholders = keys.map(() => '?').join(', ');
        const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;
        const [result] = await pool.execute(sql, Object.values(data));
        return result.insertId;
    },
    
    // Update
    async update(table, id, data) {
        const pool = await getPool();
        data.updated_at = new Date();
        const sets = Object.keys(data).map(k => `${k} = ?`).join(', ');
        const sql = `UPDATE ${table} SET ${sets} WHERE id = ?`;
        const [result] = await pool.execute(sql, [...Object.values(data), id]);
        return result;
    },
    
    // Delete
    async delete(table, id) {
        const pool = await getPool();
        const [result] = await pool.execute(`DELETE FROM ${table} WHERE id = ?`, [id]);
        return result;
    },
    
    // Raw query
    async query(sql, params = []) {
        const pool = await getPool();
        const [rows] = await pool.execute(sql, params);
        return rows;
    },
    
    // Raw run (for INSERT/UPDATE/DELETE)
    async run(sql, params = []) {
        const pool = await getPool();
        const [result] = await pool.execute(sql, params);
        return result;
    },
    
    // Dashboard stats
    async getStats() {
        const pool = await getPool();
        
        const [[{orgCount}]] = await pool.execute('SELECT COUNT(*) as orgCount FROM organizations');
        const [[{contactCount}]] = await pool.execute('SELECT COUNT(*) as contactCount FROM contacts');
        const [[{enquiryTotal}]] = await pool.execute('SELECT COUNT(*) as enquiryTotal FROM enquiries');
        const [[{enquiryNew}]] = await pool.execute("SELECT COUNT(*) as enquiryNew FROM enquiries WHERE status = 'new'");
        const [[{enquiryProgress}]] = await pool.execute("SELECT COUNT(*) as enquiryProgress FROM enquiries WHERE status = 'in_progress'");
        const [[{orderTotal}]] = await pool.execute('SELECT COUNT(*) as orderTotal FROM orders');
        const [[{orderPending}]] = await pool.execute("SELECT COUNT(*) as orderPending FROM orders WHERE production_status = 'pending'");
        const [[{orderProduction}]] = await pool.execute("SELECT COUNT(*) as orderProduction FROM orders WHERE production_status = 'production'");
        const [[{revenue}]] = await pool.execute("SELECT COALESCE(SUM(total), 0) as revenue FROM orders WHERE payment_status = 'paid'");
        
        return {
            organizations: orgCount,
            contacts: contactCount,
            enquiries: {
                total: enquiryTotal,
                new: enquiryNew,
                in_progress: enquiryProgress
            },
            orders: {
                total: orderTotal,
                pending: orderPending,
                production: orderProduction
            },
            revenue: revenue
        };
    },
    
    // Initialize connection
    async init() {
        const pool = await getPool();
        const [rows] = await pool.execute('SELECT 1');
        console.log('✅ Database connected');
        return pool;
    }
};

module.exports = dbHelpers;

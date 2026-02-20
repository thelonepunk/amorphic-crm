const express = require('express');
const router = express.Router();
const db = require('../db/database');

// Dashboard
router.get('/', (req, res) => {
    const stats = db.getStats();
    const recentEnquiries = db.all('enquiries', {}, 'created_at DESC', 5);
    const recentOrders = db.query(`
        SELECT o.*, org.name as org_name, c.first_name, c.last_name
        FROM orders o
        LEFT JOIN organizations org ON o.organization_id = org.id
        LEFT JOIN contacts c ON o.contact_id = c.id
        ORDER BY o.created_at DESC
        LIMIT 5
    `);
    
    res.render('dashboard', { 
        stats, 
        recentEnquiries,
        recentOrders,
        page: 'dashboard'
    });
});

// Global search
router.get('/search', (req, res) => {
    const query = req.query.q || '';
    if (!query.trim()) {
        return res.render('search', { query: '', results: null, page: 'search' });
    }
    
    const results = db.search(query);
    res.render('search', { query, results, page: 'search' });
});

module.exports = router;

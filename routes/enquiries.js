const express = require('express');
const router = express.Router();
const db = require('../db/database');

// List enquiries
router.get('/', (req, res) => {
    const status = req.query.status || 'all';
    let enquiries;
    
    if (status === 'all') {
        enquiries = db.query(`
            SELECT e.*, o.name as org_name, c.first_name, c.last_name, c.email
            FROM enquiries e
            LEFT JOIN organizations o ON e.organization_id = o.id
            LEFT JOIN contacts c ON e.contact_id = c.id
            ORDER BY 
                CASE e.priority 
                    WHEN 'urgent' THEN 1 
                    WHEN 'high' THEN 2 
                    WHEN 'normal' THEN 3 
                    ELSE 4 
                END,
                e.created_at DESC
            LIMIT 100
        `);
    } else {
        enquiries = db.query(`
            SELECT e.*, o.name as org_name, c.first_name, c.last_name, c.email
            FROM enquiries e
            LEFT JOIN organizations o ON e.organization_id = o.id
            LEFT JOIN contacts c ON e.contact_id = c.id
            WHERE e.status = ?
            ORDER BY e.created_at DESC
            LIMIT 100
        `, [status]);
    }
    
    res.render('enquiries/list', { enquiries, currentStatus: status, page: 'enquiries' });
});

// View enquiry
router.get('/:id', (req, res) => {
    const enquiry = db.query(`
        SELECT e.*, o.name as org_name, c.first_name, c.last_name, c.email, c.phone
        FROM enquiries e
        LEFT JOIN organizations o ON e.organization_id = o.id
        LEFT JOIN contacts c ON e.contact_id = c.id
        WHERE e.id = ?
    `, [req.params.id])[0];
    
    if (!enquiry) return res.status(404).send('Enquiry not found');
    
    const conversations = db.all('conversations', { enquiry_id: enquiry.id }, 'created_at ASC', 100);
    const quotes = db.all('quotes', { enquiry_id: enquiry.id });
    
    res.render('enquiries/view', { enquiry, conversations, quotes, page: 'enquiries' });
});

// Update enquiry status
router.post('/:id/status', (req, res) => {
    const { status, priority } = req.body;
    const updates = {};
    if (status) updates.status = status;
    if (priority) updates.priority = priority;
    
    db.update('enquiries', req.params.id, updates);
    res.redirect(`/enquiries/${req.params.id}`);
});

// Add conversation to enquiry
router.post('/:id/conversation', (req, res) => {
    const { message, direction, channel, sent_by } = req.body;
    const enquiry = db.get('enquiries', req.params.id);
    
    db.insert('conversations', {
        enquiry_id: req.params.id,
        contact_id: enquiry.contact_id,
        direction: direction || 'outbound',
        channel: channel || 'email',
        message,
        sent_by: sent_by || 'pete'
    });
    
    res.redirect(`/enquiries/${req.params.id}`);
});

// Create quote from enquiry
router.post('/:id/quote', (req, res) => {
    const enquiry = db.get('enquiries', req.params.id);
    if (!enquiry) return res.status(404).send('Enquiry not found');
    
    // Generate quote number
    const quoteCount = db.query('SELECT COUNT(*) as count FROM quotes')[0].count;
    const quoteNumber = `Q-${new Date().getFullYear()}-${String(quoteCount + 1).padStart(4, '0')}`;
    
    const quoteId = db.insert('quotes', {
        enquiry_id: enquiry.id,
        contact_id: enquiry.contact_id,
        organization_id: enquiry.organization_id,
        quote_number: quoteNumber,
        items: enquiry.items_requested || '[]',
        status: 'draft'
    });
    
    res.redirect(`/orders/quotes/${quoteId}`);
});

module.exports = router;

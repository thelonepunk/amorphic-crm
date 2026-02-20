const express = require('express');
const router = express.Router();
const db = require('../db/database');

// ============================================
// API for Stella's programmatic access
// ============================================

// Search (global)
router.get('/search', (req, res) => {
    const { q } = req.query;
    if (!q) return res.json({ results: {} });
    
    const results = db.search(q);
    res.json({ query: q, results });
});

// Dashboard stats
router.get('/stats', (req, res) => {
    const stats = db.getStats();
    res.json(stats);
});

// ============================================
// Enquiries API (for Stella to use)
// ============================================

// Create new enquiry from email/form
router.post('/enquiries', (req, res) => {
    const {
        // Contact info
        first_name, last_name, email, phone,
        // Organization info (optional)
        organization_name, organization_type,
        // Enquiry info
        channel, raw_message, summary,
        items_requested, quantities, budget_indicated, deadline
    } = req.body;
    
    let organization_id = null;
    let contact_id = null;
    
    // Check if contact exists by email
    if (email) {
        const existingContact = db.query('SELECT * FROM contacts WHERE email = ?', [email])[0];
        if (existingContact) {
            contact_id = existingContact.id;
            organization_id = existingContact.organization_id;
        }
    }
    
    // Create organization if provided and contact doesn't exist
    if (!organization_id && organization_name) {
        organization_id = db.insert('organizations', {
            name: organization_name,
            type: organization_type || 'other'
        });
    }
    
    // Create contact if doesn't exist
    if (!contact_id && (first_name || email)) {
        contact_id = db.insert('contacts', {
            organization_id,
            first_name: first_name || 'Unknown',
            last_name,
            email,
            phone,
            marketing_consent: 0
        });
    }
    
    // Generate access token (12 char hex)
    const crypto = require('crypto');
    const access_token = crypto.randomBytes(6).toString('hex');
    
    // Create enquiry
    const enquiry_id = db.insert('enquiries', {
        contact_id,
        organization_id,
        channel: channel || 'email',
        raw_message,
        summary,
        items_requested: JSON.stringify(items_requested || []),
        quantities: JSON.stringify(quantities || {}),
        budget_indicated,
        deadline,
        status: 'new',
        access_token
    });
    
    // Log the initial message as a conversation
    if (raw_message) {
        db.insert('conversations', {
            enquiry_id,
            contact_id,
            direction: 'inbound',
            channel: channel || 'email',
            message: raw_message,
            sent_by: first_name || 'Customer'
        });
    }
    
    res.json({ 
        success: true, 
        enquiry_id,
        access_token,
        contact_id,
        organization_id,
        message: 'Enquiry created successfully'
    });
});

// Get enquiry by ID
router.get('/enquiries/:id', (req, res) => {
    // Support lookup by ID or token
    const isToken = req.params.id.length > 10;
    const whereClause = isToken ? 'e.access_token = ?' : 'e.id = ?';
    
    const enquiry = db.query(`
        SELECT e.*, o.name as org_name, c.first_name, c.last_name, c.email, c.phone
        FROM enquiries e
        LEFT JOIN organizations o ON e.organization_id = o.id
        LEFT JOIN contacts c ON e.contact_id = c.id
        WHERE ${whereClause}
    `, [req.params.id])[0];
    
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });
    
    const conversations = db.all('conversations', { enquiry_id: enquiry.id }, 'created_at ASC', 100);
    
    res.json({ enquiry, conversations });
});

// Update enquiry
router.patch('/enquiries/:id', (req, res) => {
    const allowedFields = ['status', 'priority', 'summary', 'items_requested', 'quantities', 'budget_indicated', 'deadline', 'notes'];
    const updates = {};
    
    for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
            updates[field] = req.body[field];
        }
    }
    
    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
    }
    
    db.update('enquiries', req.params.id, updates);
    res.json({ success: true, message: 'Enquiry updated' });
});

// Add conversation to enquiry
router.post('/enquiries/:id/conversation', (req, res) => {
    const { message, direction, channel, sent_by, subject } = req.body;
    const enquiry = db.get('enquiries', req.params.id);
    
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });
    
    const conv_id = db.insert('conversations', {
        enquiry_id: req.params.id,
        contact_id: enquiry.contact_id,
        direction: direction || 'outbound',
        channel: channel || 'email',
        subject,
        message,
        sent_by: sent_by || 'stella'
    });
    
    // Update enquiry status if replying
    if (direction === 'outbound' && enquiry.status === 'new') {
        db.update('enquiries', req.params.id, { status: 'in_progress' });
    }
    
    res.json({ success: true, conversation_id: conv_id });
});

// ============================================
// Contacts API
// ============================================

router.get('/contacts', (req, res) => {
    const { email, phone, org_id } = req.query;
    
    if (email) {
        const contact = db.query('SELECT * FROM contacts WHERE email = ?', [email])[0];
        return res.json({ contact });
    }
    if (phone) {
        const contact = db.query('SELECT * FROM contacts WHERE phone = ?', [phone])[0];
        return res.json({ contact });
    }
    if (org_id) {
        const contacts = db.all('contacts', { organization_id: org_id });
        return res.json({ contacts });
    }
    
    res.json({ contacts: db.all('contacts', {}, 'created_at DESC', 50) });
});

router.post('/contacts', (req, res) => {
    const { organization_id, first_name, last_name, email, phone, role, marketing_consent } = req.body;
    
    const id = db.insert('contacts', {
        organization_id,
        first_name,
        last_name,
        email,
        phone,
        role,
        marketing_consent: marketing_consent ? 1 : 0,
        marketing_consent_date: marketing_consent ? new Date().toISOString() : null
    });
    
    res.json({ success: true, contact_id: id });
});

// ============================================
// Organizations API
// ============================================

router.get('/organizations', (req, res) => {
    const { name } = req.query;
    
    if (name) {
        const orgs = db.query('SELECT * FROM organizations WHERE name LIKE ?', [`%${name}%`]);
        return res.json({ organizations: orgs });
    }
    
    res.json({ organizations: db.all('organizations', {}, 'created_at DESC', 50) });
});

router.post('/organizations', (req, res) => {
    const { name, type, address, city, postcode, country, website, notes } = req.body;
    
    const id = db.insert('organizations', { name, type, address, city, postcode, country, website, notes });
    
    res.json({ success: true, organization_id: id });
});

// ============================================
// Orders API
// ============================================

router.get('/orders', (req, res) => {
    const { status, org_id } = req.query;
    
    let query = `
        SELECT o.*, org.name as org_name, c.first_name, c.last_name
        FROM orders o
        LEFT JOIN organizations org ON o.organization_id = org.id
        LEFT JOIN contacts c ON o.contact_id = c.id
    `;
    const params = [];
    
    if (status || org_id) {
        query += ' WHERE ';
        const conditions = [];
        if (status) { conditions.push('o.production_status = ?'); params.push(status); }
        if (org_id) { conditions.push('o.organization_id = ?'); params.push(org_id); }
        query += conditions.join(' AND ');
    }
    
    query += ' ORDER BY o.created_at DESC LIMIT 50';
    
    res.json({ orders: db.query(query, params) });
});

router.get('/orders/:id', (req, res) => {
    const order = db.query(`
        SELECT o.*, org.name as org_name, c.first_name, c.last_name, c.email
        FROM orders o
        LEFT JOIN organizations org ON o.organization_id = org.id
        LEFT JOIN contacts c ON o.contact_id = c.id
        WHERE o.id = ?
    `, [req.params.id])[0];
    
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ order });
});

router.patch('/orders/:id', (req, res) => {
    const allowedFields = ['production_status', 'payment_status', 'tracking_number', 'estimated_delivery', 'actual_delivery', 'shop_url', 'notes'];
    const updates = {};
    
    for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
            updates[field] = req.body[field];
        }
    }
    
    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
    }
    
    db.update('orders', req.params.id, updates);
    res.json({ success: true, message: 'Order updated' });
});

// ============================================
// Webhook endpoint for email/form submissions
// ============================================

router.post('/webhook/enquiry', (req, res) => {
    // This endpoint receives enquiries from external sources
    // (email forwarding service, web form, etc.)
    
    const { 
        from_email, from_name, subject, body,
        // Optional structured data
        organization, items, quantity, deadline
    } = req.body;
    
    // Parse name
    const nameParts = (from_name || '').split(' ');
    const first_name = nameParts[0] || 'Unknown';
    const last_name = nameParts.slice(1).join(' ') || null;
    
    // Create the enquiry
    const result = db.insert('enquiries', {
        channel: 'email',
        raw_message: `Subject: ${subject}\n\n${body}`,
        status: 'new'
    });
    
    // Check/create contact
    let contact_id = null;
    if (from_email) {
        const existing = db.query('SELECT * FROM contacts WHERE email = ?', [from_email])[0];
        if (existing) {
            contact_id = existing.id;
        } else {
            contact_id = db.insert('contacts', {
                first_name,
                last_name,
                email: from_email
            });
        }
    }
    
    // Update enquiry with contact
    if (contact_id) {
        db.update('enquiries', result, { contact_id });
    }
    
    res.json({ 
        success: true, 
        enquiry_id: result,
        message: 'Enquiry received - Stella will process it shortly'
    });
});

module.exports = router;

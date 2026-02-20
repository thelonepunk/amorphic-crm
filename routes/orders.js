const express = require('express');
const router = express.Router();
const db = require('../db/database');

// List orders
router.get('/', (req, res) => {
    const status = req.query.status || 'all';
    let orders;
    
    const baseQuery = `
        SELECT o.*, org.name as org_name, c.first_name, c.last_name
        FROM orders o
        LEFT JOIN organizations org ON o.organization_id = org.id
        LEFT JOIN contacts c ON o.contact_id = c.id
    `;
    
    if (status === 'all') {
        orders = db.query(baseQuery + ' ORDER BY o.created_at DESC LIMIT 100');
    } else {
        orders = db.query(baseQuery + ' WHERE o.production_status = ? ORDER BY o.created_at DESC LIMIT 100', [status]);
    }
    
    res.render('orders/list', { orders, currentStatus: status, page: 'orders' });
});

// View order
router.get('/:id', (req, res) => {
    const order = db.query(`
        SELECT o.*, org.name as org_name, org.address, org.city, org.postcode,
               c.first_name, c.last_name, c.email, c.phone,
               q.quote_number
        FROM orders o
        LEFT JOIN organizations org ON o.organization_id = org.id
        LEFT JOIN contacts c ON o.contact_id = c.id
        LEFT JOIN quotes q ON o.quote_id = q.id
        WHERE o.id = ?
    `, [req.params.id])[0];
    
    if (!order) return res.status(404).send('Order not found');
    
    // Parse items JSON
    try {
        order.items_parsed = JSON.parse(order.items || '[]');
    } catch {
        order.items_parsed = [];
    }
    
    res.render('orders/view', { order, page: 'orders' });
});

// Update order status
router.post('/:id/status', (req, res) => {
    const { production_status, payment_status, tracking_number, estimated_delivery, notes } = req.body;
    const updates = {};
    
    if (production_status) updates.production_status = production_status;
    if (payment_status) updates.payment_status = payment_status;
    if (tracking_number) updates.tracking_number = tracking_number;
    if (estimated_delivery) updates.estimated_delivery = estimated_delivery;
    if (notes !== undefined) updates.notes = notes;
    
    if (production_status === 'delivered') {
        updates.actual_delivery = new Date().toISOString().split('T')[0];
    }
    
    db.update('orders', req.params.id, updates);
    res.redirect(`/orders/${req.params.id}`);
});

// List quotes
router.get('/quotes', (req, res) => {
    const quotes = db.query(`
        SELECT q.*, org.name as org_name, c.first_name, c.last_name
        FROM quotes q
        LEFT JOIN organizations org ON q.organization_id = org.id
        LEFT JOIN contacts c ON q.contact_id = c.id
        ORDER BY q.created_at DESC
        LIMIT 100
    `);
    res.render('orders/quotes', { quotes, page: 'orders' });
});

// View/edit quote
router.get('/quotes/:id', (req, res) => {
    const quote = db.query(`
        SELECT q.*, org.name as org_name, c.first_name, c.last_name, c.email,
               e.raw_message, e.summary
        FROM quotes q
        LEFT JOIN organizations org ON q.organization_id = org.id
        LEFT JOIN contacts c ON q.contact_id = c.id
        LEFT JOIN enquiries e ON q.enquiry_id = e.id
        WHERE q.id = ?
    `, [req.params.id])[0];
    
    if (!quote) return res.status(404).send('Quote not found');
    
    // Parse items
    try {
        quote.items_parsed = JSON.parse(quote.items || '[]');
    } catch {
        quote.items_parsed = [];
    }
    
    const products = db.all('products', { active: 1 });
    
    res.render('orders/quote-edit', { quote, products, page: 'orders' });
});

// Update quote
router.post('/quotes/:id', (req, res) => {
    const { items, subtotal, discount, discount_reason, total, valid_until, status, notes } = req.body;
    
    db.update('quotes', req.params.id, {
        items: items || '[]',
        subtotal: parseFloat(subtotal) || 0,
        discount: parseFloat(discount) || 0,
        discount_reason,
        total: parseFloat(total) || 0,
        valid_until,
        status,
        notes
    });
    
    res.redirect(`/orders/quotes/${req.params.id}`);
});

// Convert quote to order
router.post('/quotes/:id/convert', (req, res) => {
    const quote = db.get('quotes', req.params.id);
    if (!quote) return res.status(404).send('Quote not found');
    
    // Generate order number
    const orderCount = db.query('SELECT COUNT(*) as count FROM orders')[0].count;
    const orderNumber = `ORD-${new Date().getFullYear()}-${String(orderCount + 1).padStart(4, '0')}`;
    
    const orderId = db.insert('orders', {
        quote_id: quote.id,
        enquiry_id: quote.enquiry_id,
        contact_id: quote.contact_id,
        organization_id: quote.organization_id,
        order_number: orderNumber,
        items: quote.items,
        total: quote.total,
        currency: quote.currency
    });
    
    // Update quote status
    db.update('quotes', req.params.id, { status: 'accepted' });
    
    // Update enquiry status
    if (quote.enquiry_id) {
        db.update('enquiries', quote.enquiry_id, { status: 'converted' });
    }
    
    res.redirect(`/orders/${orderId}`);
});

module.exports = router;

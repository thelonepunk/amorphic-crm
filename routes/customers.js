const express = require('express');
const router = express.Router();
const db = require('../db/database');

// List all organizations
router.get('/', (req, res) => {
    const organizations = db.query(`
        SELECT o.*, 
            COUNT(DISTINCT c.id) as contact_count,
            COUNT(DISTINCT ord.id) as order_count
        FROM organizations o
        LEFT JOIN contacts c ON c.organization_id = o.id
        LEFT JOIN orders ord ON ord.organization_id = o.id
        GROUP BY o.id
        ORDER BY o.created_at DESC
    `);
    res.render('customers/list', { organizations, page: 'customers' });
});

// New organization form
router.get('/new', (req, res) => {
    res.render('customers/form', { organization: null, contacts: [], page: 'customers' });
});

// Create organization
router.post('/new', (req, res) => {
    const { name, type, address, city, postcode, country, website, notes } = req.body;
    const id = db.insert('organizations', { name, type, address, city, postcode, country, website, notes });
    res.redirect(`/customers/${id}`);
});

// View organization
router.get('/:id', (req, res) => {
    const organization = db.get('organizations', req.params.id);
    if (!organization) return res.status(404).send('Organization not found');
    
    const contacts = db.all('contacts', { organization_id: organization.id });
    const teams = db.all('teams', { organization_id: organization.id });
    const orders = db.query(`
        SELECT o.*, c.first_name, c.last_name
        FROM orders o
        LEFT JOIN contacts c ON o.contact_id = c.id
        WHERE o.organization_id = ?
        ORDER BY o.created_at DESC
    `, [organization.id]);
    const enquiries = db.all('enquiries', { organization_id: organization.id });
    
    res.render('customers/view', { organization, contacts, teams, orders, enquiries, page: 'customers' });
});

// Edit organization
router.get('/:id/edit', (req, res) => {
    const organization = db.get('organizations', req.params.id);
    if (!organization) return res.status(404).send('Organization not found');
    
    const contacts = db.all('contacts', { organization_id: organization.id });
    res.render('customers/form', { organization, contacts, page: 'customers' });
});

// Update organization
router.post('/:id/edit', (req, res) => {
    const { name, type, address, city, postcode, country, website, notes } = req.body;
    db.update('organizations', req.params.id, { name, type, address, city, postcode, country, website, notes });
    res.redirect(`/customers/${req.params.id}`);
});

// Add contact to organization
router.post('/:id/contacts', (req, res) => {
    const { first_name, last_name, email, phone, role, is_primary, marketing_consent } = req.body;
    db.insert('contacts', {
        organization_id: req.params.id,
        first_name,
        last_name,
        email,
        phone,
        role,
        is_primary: is_primary ? 1 : 0,
        marketing_consent: marketing_consent ? 1 : 0,
        marketing_consent_date: marketing_consent ? new Date().toISOString() : null
    });
    res.redirect(`/customers/${req.params.id}`);
});

// Add team to organization
router.post('/:id/teams', (req, res) => {
    const { name, sport, player_count, notes } = req.body;
    db.insert('teams', {
        organization_id: req.params.id,
        name,
        sport,
        player_count: parseInt(player_count) || null,
        notes
    });
    res.redirect(`/customers/${req.params.id}`);
});

module.exports = router;

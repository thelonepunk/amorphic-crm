const express = require('express');
const router = express.Router();
const db = require('../db/database');

// List campaigns
router.get('/', (req, res) => {
    const campaigns = db.all('campaigns', {}, 'created_at DESC', 100);
    res.render('campaigns/list', { campaigns, page: 'campaigns' });
});

// New campaign form
router.get('/new', (req, res) => {
    const contactCount = db.query(`
        SELECT COUNT(*) as count FROM contacts WHERE marketing_consent = 1
    `)[0].count;
    
    res.render('campaigns/form', { campaign: null, contactCount, page: 'campaigns' });
});

// Create campaign
router.post('/new', (req, res) => {
    const { name, subject, content, segment } = req.body;
    const id = db.insert('campaigns', { name, subject, content, segment: segment || '{}' });
    res.redirect(`/campaigns/${id}`);
});

// View campaign
router.get('/:id', (req, res) => {
    const campaign = db.get('campaigns', req.params.id);
    if (!campaign) return res.status(404).send('Campaign not found');
    
    // Get send stats
    const sends = db.query(`
        SELECT status, COUNT(*) as count 
        FROM campaign_sends 
        WHERE campaign_id = ?
        GROUP BY status
    `, [campaign.id]);
    
    // Get recent opens/clicks
    const activity = db.query(`
        SELECT cs.*, c.first_name, c.last_name, c.email
        FROM campaign_sends cs
        JOIN contacts c ON cs.contact_id = c.id
        WHERE cs.campaign_id = ? AND (cs.opened_at IS NOT NULL OR cs.clicked_at IS NOT NULL)
        ORDER BY COALESCE(cs.clicked_at, cs.opened_at) DESC
        LIMIT 20
    `, [campaign.id]);
    
    res.render('campaigns/view', { campaign, sends, activity, page: 'campaigns' });
});

// Edit campaign
router.get('/:id/edit', (req, res) => {
    const campaign = db.get('campaigns', req.params.id);
    if (!campaign) return res.status(404).send('Campaign not found');
    
    const contactCount = db.query(`
        SELECT COUNT(*) as count FROM contacts WHERE marketing_consent = 1
    `)[0].count;
    
    res.render('campaigns/form', { campaign, contactCount, page: 'campaigns' });
});

// Update campaign
router.post('/:id/edit', (req, res) => {
    const { name, subject, content, segment } = req.body;
    db.update('campaigns', req.params.id, { name, subject, content, segment: segment || '{}' });
    res.redirect(`/campaigns/${req.params.id}`);
});

// Preview recipients
router.get('/:id/preview', (req, res) => {
    const campaign = db.get('campaigns', req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    
    // For now, just get all consented contacts
    // TODO: implement segment filtering
    const recipients = db.query(`
        SELECT c.*, o.name as org_name
        FROM contacts c
        LEFT JOIN organizations o ON c.organization_id = o.id
        WHERE c.marketing_consent = 1 AND c.email IS NOT NULL
        ORDER BY c.last_name, c.first_name
    `);
    
    res.json({ count: recipients.length, recipients: recipients.slice(0, 50) });
});

// Send campaign (schedule or immediate)
router.post('/:id/send', (req, res) => {
    const { scheduled_for } = req.body;
    const campaign = db.get('campaigns', req.params.id);
    if (!campaign) return res.status(404).send('Campaign not found');
    
    // Get all consented contacts with email
    const recipients = db.query(`
        SELECT id, email FROM contacts 
        WHERE marketing_consent = 1 AND email IS NOT NULL
    `);
    
    // Create campaign_sends records
    for (const contact of recipients) {
        db.insert('campaign_sends', {
            campaign_id: campaign.id,
            contact_id: contact.id,
            email: contact.email,
            status: 'pending'
        });
    }
    
    // Update campaign
    db.update('campaigns', req.params.id, {
        status: scheduled_for ? 'scheduled' : 'sending',
        scheduled_for: scheduled_for || null,
        recipients_count: recipients.length
    });
    
    // TODO: Actually send emails (integrate with email service)
    // For now, mark as sent
    if (!scheduled_for) {
        db.update('campaigns', req.params.id, {
            status: 'sent',
            sent_at: new Date().toISOString()
        });
        db.run(`
            UPDATE campaign_sends 
            SET status = 'sent', sent_at = ? 
            WHERE campaign_id = ?
        `, [new Date().toISOString(), campaign.id]);
    }
    
    res.redirect(`/campaigns/${req.params.id}`);
});

module.exports = router;

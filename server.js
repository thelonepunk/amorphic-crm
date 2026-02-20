require('dotenv').config();
const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const db = require('./db/database');

const app = express();
const PORT = process.env.PORT || 3060;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: process.env.SESSION_SECRET || 'amorphic-crm-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false } // Set to true with HTTPS
}));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Simple password auth
const CRM_PASSWORD = process.env.CRM_PASSWORD || 'amorphic2026';

// Login page
app.get('/login', (req, res) => {
    const error = req.query.error ? 'Invalid password' : null;
    res.render('login', { error, page: 'login' });
});

app.post('/login', (req, res) => {
    if (req.body.password === CRM_PASSWORD) {
        req.session.authenticated = true;
        res.redirect(req.session.returnTo || '/');
        delete req.session.returnTo;
    } else {
        res.redirect('/login?error=1');
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// Auth middleware - protect all routes except /login and /api (for webhooks)
const requireAuth = (req, res, next) => {
    if (req.session.authenticated) {
        return next();
    }
    req.session.returnTo = req.originalUrl;
    res.redirect('/login');
};

// API routes (unprotected for webhooks, but could add API key later)
app.use('/api', require('./routes/api'));

// Protected routes
app.use(requireAuth);
app.use('/', require('./routes/index'));
app.use('/customers', require('./routes/customers'));
app.use('/enquiries', require('./routes/enquiries'));
app.use('/orders', require('./routes/orders'));
app.use('/campaigns', require('./routes/campaigns'));

// Error handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🎯 Amorphic CRM running on port ${PORT}`);
    console.log(`   Dashboard: http://localhost:${PORT}`);
});

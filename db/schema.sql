-- Amorphic CRM Database Schema

-- Organizations (clubs, schools, companies, etc.)
CREATE TABLE IF NOT EXISTS organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT CHECK(type IN ('club', 'school', 'company', 'charity', 'other')),
    address TEXT,
    city TEXT,
    postcode TEXT,
    country TEXT DEFAULT 'UK',
    website TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Contacts (people)
CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER REFERENCES organizations(id),
    first_name TEXT NOT NULL,
    last_name TEXT,
    email TEXT,
    phone TEXT,
    role TEXT, -- e.g., 'kit manager', 'coach', 'owner'
    is_primary BOOLEAN DEFAULT 0,
    marketing_consent BOOLEAN DEFAULT 0,
    marketing_consent_date DATETIME,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Teams (linked to organizations)
CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER REFERENCES organizations(id),
    name TEXT NOT NULL, -- e.g., 'First XI', 'U16 Girls'
    sport TEXT,
    player_count INTEGER,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Enquiries (initial customer contact)
CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contact_id INTEGER REFERENCES contacts(id),
    organization_id INTEGER REFERENCES organizations(id),
    channel TEXT CHECK(channel IN ('email', 'form', 'phone', 'whatsapp', 'other')),
    raw_message TEXT, -- original enquiry text
    summary TEXT, -- AI-extracted summary
    status TEXT DEFAULT 'new' CHECK(status IN ('new', 'in_progress', 'quoted', 'converted', 'lost', 'spam')),
    assigned_to TEXT DEFAULT 'stella',
    items_requested TEXT, -- JSON array of items they want
    quantities TEXT, -- JSON object with size/quantity info
    budget_indicated TEXT,
    deadline TEXT,
    priority TEXT DEFAULT 'normal' CHECK(priority IN ('low', 'normal', 'high', 'urgent')),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Conversations (log of all communications)
CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enquiry_id INTEGER REFERENCES enquiries(id),
    contact_id INTEGER REFERENCES contacts(id),
    direction TEXT CHECK(direction IN ('inbound', 'outbound')),
    channel TEXT,
    subject TEXT,
    message TEXT,
    sent_by TEXT, -- 'stella', 'pete', contact name
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Quotes (formal quotes sent to customers)
CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enquiry_id INTEGER REFERENCES enquiries(id),
    contact_id INTEGER REFERENCES contacts(id),
    organization_id INTEGER REFERENCES organizations(id),
    quote_number TEXT UNIQUE,
    items TEXT, -- JSON array of line items
    subtotal REAL,
    discount REAL DEFAULT 0,
    discount_reason TEXT,
    total REAL,
    currency TEXT DEFAULT 'GBP',
    valid_until DATE,
    status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired')),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    sent_at DATETIME,
    responded_at DATETIME
);

-- Orders (confirmed orders)
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quote_id INTEGER REFERENCES quotes(id),
    enquiry_id INTEGER REFERENCES enquiries(id),
    contact_id INTEGER REFERENCES contacts(id),
    organization_id INTEGER REFERENCES organizations(id),
    order_number TEXT UNIQUE,
    shop_url TEXT, -- generated shop link
    items TEXT, -- JSON array of ordered items
    total REAL,
    currency TEXT DEFAULT 'GBP',
    payment_status TEXT DEFAULT 'pending' CHECK(payment_status IN ('pending', 'partial', 'paid', 'refunded')),
    payment_method TEXT,
    production_status TEXT DEFAULT 'pending' CHECK(production_status IN ('pending', 'designing', 'approved', 'production', 'shipped', 'delivered')),
    estimated_delivery DATE,
    actual_delivery DATE,
    tracking_number TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Campaigns (marketing)
CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    subject TEXT,
    content TEXT, -- HTML email content
    segment TEXT, -- JSON filter criteria
    status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'scheduled', 'sending', 'sent', 'cancelled')),
    scheduled_for DATETIME,
    sent_at DATETIME,
    recipients_count INTEGER DEFAULT 0,
    opened_count INTEGER DEFAULT 0,
    clicked_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Campaign sends (individual sends for tracking)
CREATE TABLE IF NOT EXISTS campaign_sends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id),
    contact_id INTEGER REFERENCES contacts(id),
    email TEXT,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'unsubscribed')),
    sent_at DATETIME,
    opened_at DATETIME,
    clicked_at DATETIME
);

-- Products (for reference in quotes/orders)
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT UNIQUE,
    name TEXT NOT NULL,
    category TEXT, -- 'shirt', 'shorts', 'socks', etc.
    sport TEXT,
    base_price REAL,
    description TEXT,
    image_url TEXT,
    active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);
CREATE INDEX IF NOT EXISTS idx_contacts_phone ON contacts(phone);
CREATE INDEX IF NOT EXISTS idx_contacts_org ON contacts(organization_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(production_status);
CREATE INDEX IF NOT EXISTS idx_orders_org ON orders(organization_id);

// Load environment variables from .env and initialize required modules.
require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const cors = require('cors');

// Create the Express app and define the public directory for static assets.
const app = express();
const PUBLIC_DIR = path.join(__dirname, 'public');

// Enable CORS, parse JSON request bodies, and serve static files.
app.use(cors());
app.use(express.json());
app.use(express.static(PUBLIC_DIR));

// Database connection configuration.
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'crm_db'
};

let pool; // Shared MySQL connection pool.

// Ensure the database exists before we create the connection pool.
async function createDatabaseIfNeeded() {
  const { host, port, user, password, database } = dbConfig;
  const connection = await mysql.createConnection({ host, port, user, password });
  await connection.query('CREATE DATABASE IF NOT EXISTS `' + database + '`');
  await connection.end();
}

// Convert stored JSON notes text into an array, or return an empty list if parsing fails.
function parseNotes(notesValue) {
  try {
    return JSON.parse(notesValue || '[]');
  } catch (err) {
    return [];
  }
}

// Map a database row into the lead object shape used by the frontend.
function mapRowToLead(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    source: row.source,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    notes: parseNotes(row.notes)
  };
}

// Initialize the MySQL connection pool and ensure the leads table exists.
async function initDb() {
  await createDatabaseIfNeeded();

  pool = mysql.createPool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS leads (
      id VARCHAR(50) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      source VARCHAR(255) NOT NULL,
      status VARCHAR(50) NOT NULL,
      createdAt DATETIME NOT NULL,
      notes TEXT NOT NULL
    )
  `);
}

// Generate a simple unique ID for new leads.
function createId() {
  return `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

// Retrieve all leads in descending order by creation date.
app.get('/api/leads', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM leads ORDER BY createdAt DESC');
    res.json(rows.map(mapRowToLead));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to load leads.' });
  }
});

// Create a new lead entry from the request body.
app.post('/api/leads', async (req, res) => {
  const { name, email, source, status } = req.body;
  if (!name || !email || !source) {
    return res.status(400).json({ error: 'Name, email, and source are required.' });
  }

  const newLead = {
    id: createId(),
    name: name.trim(),
    email: email.trim(),
    source: source.trim(),
    status: status || 'new',
    createdAt: new Date(),
    notes: []
  };

  try {
    await pool.query(
      'INSERT INTO leads (id, name, email, source, status, createdAt, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        newLead.id,
        newLead.name,
        newLead.email,
        newLead.source,
        newLead.status,
        newLead.createdAt,
        JSON.stringify(newLead.notes)
      ]
    );
    res.status(201).json({ ...newLead, createdAt: newLead.createdAt.toISOString() });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to save lead.' });
  }
});

// Update an existing lead by ID.
app.put('/api/leads/:id', async (req, res) => {
  const leadId = req.params.id;
  const update = req.body;

  try {
    const [rows] = await pool.query('SELECT * FROM leads WHERE id = ?', [leadId]);
    if (!rows.length) {
      return res.status(404).json({ error: 'Lead not found.' });
    }

    const existing = rows[0];
    const notes = update.notes ? JSON.stringify(update.notes) : existing.notes;
    const status = update.status || existing.status;
    const name = update.name || existing.name;
    const email = update.email || existing.email;
    const source = update.source || existing.source;

    await pool.query(
      'UPDATE leads SET name = ?, email = ?, source = ?, status = ?, notes = ? WHERE id = ?',
      [name, email, source, status, notes, leadId]
    );

    const [updatedRows] = await pool.query('SELECT * FROM leads WHERE id = ?', [leadId]);
    res.json(mapRowToLead(updatedRows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to update lead.' });
  }
});

// Delete a lead by ID.
app.delete('/api/leads/:id', async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM leads WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Lead not found.' });
    }
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to delete lead.' });
  }
});

// Send the frontend app for any unmatched paths.
app.get('*', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const PORT = process.env.PORT || 4000;

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`CRM server listening on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Unable to initialize database:', error);
    process.exit(1);
  });

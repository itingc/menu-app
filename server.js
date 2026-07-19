
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// MySQL Connection Pool
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Initialize Database Table
async function initDB() {
    try {
        const connection = await pool.getConnection();
        await connection.query(`
            CREATE TABLE IF NOT EXISTS dishes (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                imageUrl VARCHAR(1024),
                externalUrl VARCHAR(1024),
                tags JSON,
                isNewToTry BOOLEAN DEFAULT false,
                isFavorite BOOLEAN DEFAULT false,
                ingredients JSON
            )
        `);
        connection.release();
        console.log("Database table initialized");
    } catch (error) {
        console.error("Error initializing database:", error);
    }
}
initDB();

// Routes
// Get all dishes (with optional search)
app.get('/api/dishes', async (req, res) => {
    try {
        const search = req.query.search;
        let query = 'SELECT * FROM dishes';
        let params = [];

        if (search) {
            query += ' WHERE name LIKE ?';
            params.push(`%${search}%`);
        }

        const [rows] = await pool.execute(query, params);

        // MySQL returns 1/0 for boolean, so we map it
        const formattedRows = rows.map(row => ({
            _id: row.id.toString(), // Map id to _id for frontend compatibility
            name: row.name,
            imageUrl: row.imageUrl,
            externalUrl: row.externalUrl,
            tags: row.tags || [],
            isNewToTry: Boolean(row.isNewToTry),
            isFavorite: Boolean(row.isFavorite),
            ingredients: row.ingredients || []
        }));

        res.json(formattedRows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Add a new dish
app.post('/api/dishes', async (req, res) => {
    try {
        const { name, imageUrl, externalUrl, tags, isNewToTry, isFavorite, ingredients } = req.body;

        const query = `
            INSERT INTO dishes (name, imageUrl, externalUrl, tags, isNewToTry, isFavorite, ingredients) 
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        const [result] = await pool.execute(query, [
            name, 
            imageUrl || null, 
            externalUrl || null, 
            JSON.stringify(tags || []), 
            isNewToTry ? 1 : 0, 
            isFavorite ? 1 : 0,
            JSON.stringify(ingredients || [])
        ]);

        // Fetch and return the newly created dish
        const [newRows] = await pool.execute('SELECT * FROM dishes WHERE id = ?', [result.insertId]);
        const row = newRows[0];

        res.status(201).json({
            _id: row.id.toString(),
            name: row.name,
            imageUrl: row.imageUrl,
            externalUrl: row.externalUrl,
            tags: row.tags || [],
            isNewToTry: Boolean(row.isNewToTry),
            isFavorite: Boolean(row.isFavorite),
            ingredients: row.ingredients || []
        });
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// Update a dish (for toggles)
app.put('/api/dishes/:id', async (req, res) => {
    try {
        const { isNewToTry, isFavorite } = req.body;
        const id = req.params.id;

        let updates = [];
        let params = [];

        if (isNewToTry !== undefined) {
            updates.push('isNewToTry = ?');
            params.push(isNewToTry ? 1 : 0);
        }

        if (isFavorite !== undefined) {
            updates.push('isFavorite = ?');
            params.push(isFavorite ? 1 : 0);
        }

        if (updates.length > 0) {
            params.push(id);
            const query = `UPDATE dishes SET ${updates.join(', ')} WHERE id = ?`;
            await pool.execute(query, params);
        }

        // Fetch and return the updated dish
        const [rows] = await pool.execute('SELECT * FROM dishes WHERE id = ?', [id]);
        const row = rows[0];

        res.json({
            _id: row.id.toString(),
            name: row.name,
            imageUrl: row.imageUrl,
            externalUrl: row.externalUrl,
            tags: row.tags || [],
            isNewToTry: Boolean(row.isNewToTry),
            isFavorite: Boolean(row.isFavorite),
            ingredients: row.ingredients || []
        });
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

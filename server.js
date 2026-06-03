const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { initializeDatabase } = require('./database');

const app = express();
const PORT = 8080;
const ADMIN_PASSCODE = "dhiera123";

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer Storage for Admin Image Uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const assetsDir = path.join(__dirname, 'public', 'assets');
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }
    cb(null, assetsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'product-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  fileFilter: function (req, file, cb) {
    const filetypes = /jpeg|jpg|png|webp|gif/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only images are allowed!'));
  }
});

// Admin Passcode Check Helper
function checkAdminAuth(req, res, next) {
  const passcode = req.headers['x-admin-passcode'];
  if (passcode === ADMIN_PASSCODE) {
    next();
  } else {
    res.status(401).json({ error: "Unauthorized. Invalid admin passcode." });
  }
}

let db;

initializeDatabase().then(database => {
  db = database;
  app.listen(PORT, () => {
    console.log(`Dhièra Boutique server is running on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error("Database initialization failed:", err);
});

// =========================================================================
// API ENDPOINTS
// =========================================================================

// 1. GET ALL PRODUCTS
app.get('/api/products', async (req, res) => {
  try {
    const products = await db.all('SELECT * FROM products ORDER BY id DESC');
    const formatted = products.map(p => ({
      ...p,
      features: p.features ? JSON.parse(p.features) : []
    }));
    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch products." });
  }
});

// 2. GET SINGLE PRODUCT DETAILS
app.get('/api/products/:id', async (req, res) => {
  try {
    const product = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (product) {
      product.features = product.features ? JSON.parse(product.features) : [];
      res.json(product);
    } else {
      res.status(404).json({ error: "Product not found." });
    }
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch product details." });
  }
});

// 3. PLACE CUSTOMER ORDER (Decrements stock if successful)
app.post('/api/orders', async (req, res) => {
  const { customer_name, whatsapp, product_id, size } = req.body;

  if (!customer_name || !whatsapp || !product_id || !size) {
    return res.status(400).json({ error: "Please fill in all order details." });
  }

  try {
    const product = await db.get('SELECT * FROM products WHERE id = ?', [product_id]);
    if (!product) {
      return res.status(404).json({ error: "Product not found." });
    }

    if (product.stock <= 0) {
      return res.status(400).json({ error: `Out of Stock: ${product.name} is currently sold out.` });
    }

    const dateStr = new Date().toLocaleString();
    
    await db.run('BEGIN TRANSACTION');
    
    const result = await db.run(
      `INSERT INTO orders (customer_name, whatsapp, product_id, product_name, size, price, status, date)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)`,
      [customer_name, whatsapp, product_id, product.name, size, `₹${product.price}`, dateStr]
    );

    await db.run(
      'UPDATE products SET stock = stock - 1 WHERE id = ?',
      [product_id]
    );

    await db.run('COMMIT');

    res.status(201).json({
      message: "Order placed successfully in store database.",
      orderId: result.lastID,
      productName: product.name,
      price: `₹${product.price}`
    });
  } catch (error) {
    await db.run('ROLLBACK');
    res.status(500).json({ error: "Failed to place order in database." });
  }
});

// =========================================================================
// ADMIN API ENDPOINTS (Auth Guarded)
// =========================================================================

// 4. GET ALL ORDERS FOR DASHBOARD
app.get('/api/admin/orders', checkAdminAuth, async (req, res) => {
  try {
    const orders = await db.all('SELECT * FROM orders ORDER BY id DESC');
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch orders." });
  }
});

// 5. UPDATE ORDER STATUS
app.put('/api/admin/orders/:id/status', checkAdminAuth, async (req, res) => {
  const { status } = req.body;
  if (!status) {
    return res.status(400).json({ error: "Status code is required." });
  }

  try {
    await db.run(
      'UPDATE orders SET status = ? WHERE id = ?',
      [status, req.params.id]
    );
    res.json({ message: "Order status updated successfully." });
  } catch (error) {
    res.status(500).json({ error: "Failed to update order status." });
  }
});

// 6. UPLOAD PRODUCT IMAGE FILE
app.post('/api/admin/upload', checkAdminAuth, upload.single('image'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image file uploaded." });
    }
    const relativePath = 'assets/' + req.file.filename;
    res.json({ imagePath: relativePath });
  } catch (error) {
    res.status(500).json({ error: "Image upload failed." });
  }
});

// 7. CREATE NEW PRODUCT (with alternative views)
app.post('/api/admin/products', checkAdminAuth, async (req, res) => {
  const { name, category, code, price, description, features, stock, img, img_left, img_right } = req.body;

  if (!name || !category || !code || !price || !img) {
    return res.status(400).json({ error: "Please fill in all mandatory product fields." });
  }

  try {
    const featuresStr = features ? JSON.stringify(features) : JSON.stringify([]);
    const stockCount = stock !== undefined ? parseInt(stock) : 10;
    const priceAmount = parseInt(price);
    
    // Default left and right side views to the main image if not uploaded
    const finalImgLeft = img_left || img;
    const finalImgRight = img_right || img;

    await db.run(
      `INSERT INTO products (name, category, code, price, description, features, stock, img, img_left, img_right)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, category, code, priceAmount, description, featuresStr, stockCount, img, finalImgLeft, finalImgRight]
    );
    res.status(201).json({ message: "Product created successfully in store database." });
  } catch (error) {
    if (error.message.includes('UNIQUE constraint failed')) {
      res.status(400).json({ error: `Product code '${code}' already exists.` });
    } else {
      res.status(500).json({ error: "Failed to create product in database." });
    }
  }
});

// 8. UPDATE EXISTING PRODUCT (including alternative views)
app.put('/api/admin/products/:id', checkAdminAuth, async (req, res) => {
  const { name, category, code, price, description, features, stock, img, img_left, img_right } = req.body;

  try {
    const existing = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: "Product not found." });
    }

    const updatedName = name || existing.name;
    const updatedCategory = category || existing.category;
    const updatedCode = code || existing.code;
    const updatedPrice = price !== undefined ? parseInt(price) : existing.price;
    const updatedDesc = description !== undefined ? description : existing.description;
    const updatedFeatures = features ? JSON.stringify(features) : existing.features;
    const updatedStock = stock !== undefined ? parseInt(stock) : existing.stock;
    const updatedImg = img || existing.img;
    const updatedImgLeft = img_left || existing.img_left;
    const updatedImgRight = img_right || existing.img_right;

    await db.run(
      `UPDATE products 
       SET name = ?, category = ?, code = ?, price = ?, description = ?, features = ?, stock = ?, img = ?, img_left = ?, img_right = ?
       WHERE id = ?`,
      [updatedName, updatedCategory, updatedCode, updatedPrice, updatedDesc, updatedFeatures, updatedStock, updatedImg, updatedImgLeft, updatedImgRight, req.params.id]
    );
    res.json({ message: "Product details updated successfully in database." });
  } catch (error) {
    res.status(500).json({ error: "Failed to update product details." });
  }
});

// 9. DELETE PRODUCT
app.delete('/api/admin/products/:id', checkAdminAuth, async (req, res) => {
  try {
    const result = await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
    if (result.changes > 0) {
      res.json({ message: "Product deleted successfully from catalog." });
    } else {
      res.status(404).json({ error: "Product not found." });
    }
  } catch (error) {
    res.status(500).json({ error: "Failed to delete product." });
  }
});

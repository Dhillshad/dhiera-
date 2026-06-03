const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const path = require('path');

const dbPath = path.join(__dirname, 'database.sqlite');

async function initializeDatabase() {
  const db = await open({
    filename: dbPath,
    driver: sqlite3.Database
  });

  // Create products table with img_left and img_right alternative views
  await db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      price INTEGER NOT NULL,
      description TEXT,
      features TEXT, -- JSON-string features
      stock INTEGER DEFAULT 10,
      img TEXT NOT NULL,
      img_left TEXT,
      img_right TEXT
    )
  `);

  // Create orders table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      size TEXT NOT NULL,
      price TEXT NOT NULL,
      status TEXT DEFAULT 'Pending',
      date TEXT NOT NULL
    )
  `);

  // Seed default products if empty
  const count = await db.get('SELECT COUNT(*) AS total FROM products');
  if (count.total === 0) {
    const defaultProducts = [
      {
        name: "Royal Blue Designer Kurti",
        category: "Kurtis",
        code: "D.NO. 1001",
        price: 1899,
        description: "Exquisite royal blue Kurti featuring rich gold zari embroidery around the neck and detailed cuff accents. Cut from lightweight, breathable fabric that ensures comfort all day while offering a premium look.",
        features: JSON.stringify([
          "Fabric: Soft premium cotton-rayon blend",
          "Details: Intricate golden zari thread embroidery",
          "Fit: Regular comfort fit",
          "Wash Care: Gentle handwash or dry clean"
        ]),
        stock: 12,
        img: "assets/kurti_collection.png",
        img_left: "assets/kurti_left.png",
        img_right: "assets/kurti_back.png"
      },
      {
        name: "Midnight Linen Co-Ord Set",
        category: "Co-Ord Sets",
        code: "D.NO. 1002",
        price: 2499,
        description: "A sleek, modern matching modest lounge co-ord set in dark navy. Features a long-cut tunic shirt paired with comfortable straight-fit trousers. Perfect for casual meetings and daily travel.",
        features: JSON.stringify([
          "Fabric: Organic summer linen blend",
          "Details: Button-down front with subtle side-slit detailing",
          "Set Includes: Full sleeve tunic and trousers",
          "Wash Care: Mild detergent, machine wash cold"
        ]),
        stock: 8,
        img: "assets/coord_collection.png",
        img_left: "assets/coord_left.png",
        img_right: "assets/coord_back.png"
      },
      {
        name: "Aura Modest Designer Tunic",
        category: "Tunics",
        code: "D.NO. 1003",
        price: 1699,
        description: "A gorgeous, flowing modest tunic dress in navy blue with elegant gold detail borders on the sleeve cuffs. Offers a beautiful drape that looks elegant on any occasion.",
        features: JSON.stringify([
          "Fabric: High-grade georgette with inner lining",
          "Details: Gold contrast piping and loop buttons",
          "Fit: Flared A-line silhouette",
          "Wash Care: Cold machine wash, dry in shade"
        ]),
        stock: 15,
        img: "assets/hero_model.png",
        img_left: "assets/tunic_left.png",
        img_right: "assets/tunic_back.png"
      },
      {
        name: "Gold Sequin Dark Navy Gown",
        category: "Party Wear",
        code: "D.NO. 1004",
        price: 3999,
        description: "Stunning evening-wear modest gown in deep navy blue featuring hand-sewn gold sequins and shimmering zari threads. Elegantly crafted for parties, festivals, and weddings.",
        features: JSON.stringify([
          "Fabric: Premium silk-satin blend with fine net overlay",
          "Details: Delicate floral gold sequin clusters",
          "Design: Floor-length pleated Anarkali skirt flow",
          "Wash Care: Dry clean only"
        ]),
        stock: 5,
        img: "assets/party_collection.png",
        img_left: "assets/gown_left.png",
        img_right: "assets/gown_back.png"
      }
    ];

    for (const p of defaultProducts) {
      await db.run(
        `INSERT INTO products (name, category, code, price, description, features, stock, img, img_left, img_right)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.name, p.category, p.code, p.price, p.description, p.features, p.stock, p.img, p.img_left, p.img_right]
      );
    }
    console.log("Successfully seeded database with default Dhièra products.");
  }

  return db;
}

module.exports = { initializeDatabase };

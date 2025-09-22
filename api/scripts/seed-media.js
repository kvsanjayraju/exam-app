const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") }); // ← load .env
const { Pool } = require("pg");

(async () => {
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL ||
      "postgres://examuser:exam_pass@127.0.0.1:5432/exams",
  });

  const imgPath = path.resolve(
    process.argv[2] ||
      path.join(__dirname, "..", "public", "images", "hornbill_cinematic_image.png")
  );
  console.log("Reading:", imgPath);
  if (!fs.existsSync(imgPath)) throw new Error("File not found: " + imgPath);

  const bytes = fs.readFileSync(imgPath);

  const { rows } = await pool.query(
    `INSERT INTO media (item_id, role, filename, mime, bytes)
     VALUES ($1,$2,$3,$4,$5)
     RETURNING id, size`,
    ["festivals_meghalaya_001", "explanation", path.basename(imgPath), "image/png", bytes]
  );

  console.log("Inserted media id:", rows[0].id, "size:", rows[0].size);
  await pool.end();
})();

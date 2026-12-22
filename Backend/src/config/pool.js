// A real connection pool, used only where we need transactions (saving a contest with its
// problems and test cases in one go). The rest of the app keeps using config/db.js.
require("dotenv").config();
const mysql = require("mysql2");

module.exports = mysql
    .createPool({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "codequest",
        port: Number(process.env.DB_PORT) || 3306,
        waitForConnections: true,
        connectionLimit: 5,
    })
    .promise();
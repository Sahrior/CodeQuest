// Small helpers shared by the job and company contest routes.
const db = require("../config/db").promise();
const { HttpError } = require("./contestStore");

const query = (sql, params = []) => db.query(sql, params).then(([rows]) => rows);
const toNumber = (value) => Number(value) || 0;

const parseId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const requireId = (value) => {
    const id = parseId(value);
    if (!id) throw new HttpError(400, "Invalid id");
    return id;
};

// wraps a route: HttpError becomes its status, anything else a logged 500
const handle = (label, fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (err) {
        if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
        console.log(`${label}:`, err);
        return res.status(500).json({ message: "Something went wrong on the server" });
    }
};

module.exports = { HttpError, query, toNumber, parseId, requireId, handle };
const jwt = require("jsonwebtoken");
const db = require("../config/db").promise();

module.exports = (...allowedRoles) => async (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) {
        return res.status(401).json({ message: "Please log in to continue" });
    }

    let payload;

    try {
        payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
        return res.status(401).json({ message: "Your session has expired. Please log in again" });
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(payload.role)) {
        return res.status(403).json({ message: "You do not have access to this page" });
    }

    // A company that an admin rejected is banned right away, even if it still holds a valid token.
    if (payload.role === "Company") {
        try {
            const [rows] = await db.query(
                "SELECT verification_status FROM company WHERE company_id = ?",
                [payload.id]
            );

            if (rows.length === 0) {
                return res.status(401).json({ message: "Your session has expired. Please log in again" });
            }

            if (rows[0].verification_status === "rejected") {
                return res.status(403).json({
                    message: "Your company account has been banned. Please contact CodeQuest support.",
                    banned: true,
                });
            }
        } catch (err) {
            console.log("Auth check error:", err);
            return res.status(500).json({ message: "Something went wrong on the server" });
        }
    }

    req.user = { id: payload.id, role: payload.role };
    next();
};
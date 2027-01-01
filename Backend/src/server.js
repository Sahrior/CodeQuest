require("dotenv").config();
const http = require("http");
const path = require("path");
const express = require("express");
const cors = require("cors");
require("./config/db");

const initSocket = require("./socket");
const { resumePending } = require("./utils/judging");
const { startShortlisting } = require("./utils/shortlist");

const app = express();
const server = http.createServer(app);
const io = initSocket(server);

app.set("io", io);

app.use(cors({ origin: "http://localhost:5173" }));
// test cases and statements can be large
app.use(express.json({ limit: "10mb" }));

app.use(
    "/uploads",
    express.static(path.join(__dirname, "..", "uploads"), {
        setHeaders: (res) => res.set("X-Content-Type-Options", "nosniff"),
    })
);

// auth rotues

const authRoutes = require("./routes/auth");
app.use("/api/auth", authRoutes);

// student routes

const studentRoutes = require("./routes/student");
const studentProfileRoutes = require("./routes/studentProfile");
app.use("/api/student", studentRoutes);
app.use("/api/student", studentProfileRoutes);
app.use("/api/student", require("./routes/skillTest"));

// student contests, practice problems and submissions (judged by Judge0)
const studentContestRoutes = require("./routes/studentContests");
app.use("/api/student", studentContestRoutes);

// job posts, applications and company contests
app.use("/api/student", require("./routes/studentJobs"));

// message routes

const messageRoutes = require("./routes/messages");
app.use("/api/messages", messageRoutes);

// post routes

const postRoutes = require("./routes/posts");
app.use("/api/posts", postRoutes);

// company routes
const companyRoutes = require("./routes/company");
app.use("/api/company", companyRoutes);
app.use("/api/company", require("./routes/companyJobs"));
app.use("/api/company", require("./routes/companyContests"));

// admin routes
const adminRoutes = require("./routes/admin");
app.use("/api/admin", adminRoutes);

// admin contest / problem / test case management
const adminContestRoutes = require("./routes/adminContests");
app.use("/api/admin", adminContestRoutes);

const contestSubmissions = require("./routes/contestSubmissions");
app.use("/api/admin", contestSubmissions("Admin"));
app.use("/api/company", contestSubmissions("Company"));

app.get("/", (req, res) => {
    res.json({ message: "CodeQuest API is running" });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    resumePending(); // re-judge anything that was still pending when the server stopped
    startShortlisting(); // rank applicants once a job contest is over
});
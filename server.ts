import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import jsonwebtoken from "jsonwebtoken";
import fs from "fs";

dotenv.config();

// SQLite Database Setup
const dbPath = process.env.NODE_ENV === "production" ? "/tmp/database.sqlite" : "database.sqlite";
let db: any;
try {
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.prepare("SELECT 1").get();
} catch (err: any) {
  if (err.code === 'SQLITE_CORRUPT' || (err.message && err.message.includes('malformed'))) {
    console.log("Database corrupt, recreating...");
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
  } else {
    throw err;
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    security_question TEXT,
    security_answer TEXT
  );
  CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    image TEXT NOT NULL,
    analysis TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );
`);

const JWT_SECRET = process.env.JWT_SECRET || "fibtracer-super-secret-key-999";

let ai: GoogleGenAI | null = null;
function getAi() {
  if (!ai) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return ai;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware to parse large JSON bodies (images are sent as base64)
  app.use(express.json({ limit: "10mb" }));

  // --- Auth Endpoints ---

  app.post("/api/auth/signup", async (req, res) => {
    try {
      const { email, username, password, securityQuestion, securityAnswer } = req.body;
      if (!email || !username || !password || !securityQuestion || !securityAnswer) {
        return res.status(400).json({ error: "Missing fields. Security question and answer are required." });
      }

      const gmailRegex = /^[a-zA-Z0-9][a-zA-Z0-9\.]{4,28}[a-zA-Z0-9]@gmail\.com$/;
      if (!gmailRegex.test(email.toLowerCase())) {
        return res.status(400).json({ error: "Please enter a valid Gmail address (6-30 alphanumeric characters and periods)." });
      }

      const existingUser = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      if (existingUser) {
        return res.status(400).json({ error: "User already exists" });
      }

      const hash = await bcrypt.hash(password, 10);
      const answerHash = await bcrypt.hash(securityAnswer.toLowerCase().trim(), 10);
      const stmt = db.prepare("INSERT INTO users (email, username, password_hash, security_question, security_answer) VALUES (?, ?, ?, ?, ?)");
      const info = stmt.run(email, username, hash, securityQuestion, answerHash);
      const userId = info.lastInsertRowid;

      const token = jsonwebtoken.sign({ id: userId, email, username }, JWT_SECRET, { expiresIn: "7d" });
      res.json({ token, user: { id: userId, email, username } });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: "Missing fields" });
      }

      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
      if (!user) {
        return res.status(400).json({ error: "Invalid credentials" });
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(400).json({ error: "Invalid credentials" });
      }

      const token = jsonwebtoken.sign({ id: user.id, email: user.email, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
      res.json({ token, user: { id: user.id, email: user.email, username: user.username } });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/forgot-password/question", (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: "Email is required" });

      const user = db.prepare("SELECT security_question FROM users WHERE email = ?").get(email) as any;
      if (!user || !user.security_question) {
        return res.status(404).json({ error: "No security question found for this email" });
      }

      res.json({ question: user.security_question });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/auth/forgot-password/reset", async (req, res) => {
    try {
      const { email, answer, newPassword } = req.body;
      if (!email || !answer || !newPassword) {
        return res.status(400).json({ error: "Missing fields" });
      }

      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
      if (!user || !user.security_answer) {
        return res.status(404).json({ error: "No account or security answer found" });
      }

      const isMatch = await bcrypt.compare(answer.toLowerCase().trim(), user.security_answer);
      if (!isMatch) {
        return res.status(400).json({ error: "Incorrect security answer" });
      }

      const hash = await bcrypt.hash(newPassword, 10);
      db.prepare("UPDATE users SET password_hash = ? WHERE email = ?").run(hash, email);

      res.json({ message: "Password updated successfully" });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/auth/me", (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const token = authHeader.split(" ")[1];
      const decoded = jsonwebtoken.verify(token, JWT_SECRET) as any;
      
      const user = db.prepare("SELECT id, email, username FROM users WHERE id = ?").get(decoded.id);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      res.json({ user });
    } catch (err) {
      res.status(401).json({ error: "Invalid token" });
    }
  });

  // --- Admin Endpoints ---

  const checkAdmin = (req: any, res: any, next: any) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const token = authHeader.split(" ")[1];
      const decoded = jsonwebtoken.verify(token, JWT_SECRET) as any;
      if (decoded.email !== "anandsagaidavid@gmail.com") {
        return res.status(403).json({ error: "Forbidden. Admin access required." });
      }
      req.user = decoded;
      next();
    } catch (err) {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  const checkUser = (req: any, res: any, next: any) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const token = authHeader.split(" ")[1];
      const decoded = jsonwebtoken.verify(token, JWT_SECRET) as any;
      req.user = decoded;
      next();
    } catch (err) {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  app.get("/api/admin/users", checkAdmin, (req, res) => {
    try {
      // Intentionally including password hash as requested by owner
      const users = db.prepare("SELECT id, email, username, password_hash FROM users").all();
      res.json({ users });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.delete("/api/admin/users/:id", checkAdmin, (req, res) => {
    try {
      const { id } = req.params;
      const parsedId = parseInt(id, 10);
      const result = db.prepare("DELETE FROM users WHERE id = ?").run(parsedId);
      if (result.changes === 0) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json({ success: true });
    } catch (err) {
      console.error("Delete user error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // API Route for Gemini calls
  app.post("/api/analyze", checkUser, async (req: any, res) => {
    try {
      const { b64, mt, prompt } = req.body;
      
      const aiClient = getAi();
      let response;
      let retries = 3;
      let modelName = "";
      while (retries > 0) {
        try {
          // Fallback to gemini-3.1-flash-lite if 3.5-flash is overloaded
          modelName = retries === 3 ? "gemini-3.5-flash" : (retries === 2 ? "gemini-3.1-flash-lite" : "gemini-3.5-flash");
          response = await aiClient.models.generateContent({
            model: modelName,
            contents: [
              {
                role: "user",
                parts: [
                  { inlineData: { mimeType: mt, data: b64 } },
                  { text: prompt }
                ]
              }
            ]
          });
          break;
        } catch (innerError: any) {
          const errorStr = typeof innerError === 'object' ? JSON.stringify(innerError) : String(innerError);
          const isRetryable = innerError?.message?.includes("503") || innerError?.status === 503 || innerError?.status === "UNAVAILABLE" || errorStr.includes("503") || errorStr.includes("UNAVAILABLE") ||
                              innerError?.message?.includes("429") || innerError?.status === 429 || innerError?.status === "RESOURCE_EXHAUSTED" || errorStr.includes("429") || errorStr.includes("RESOURCE_EXHAUSTED");
          
          if (isRetryable) {
            retries--;
            if (retries === 0) throw innerError;
            console.log(`API returned 503/429 for ${modelName}, retrying with fallback in 2 seconds...`);
            await new Promise(r => setTimeout(r, 2000));
          } else {
            throw innerError;
          }
        }
      }
      
      const resultText = response?.text;

      // Save to history
      if (resultText && req.user && req.user.id) {
        const imageStr = `data:${mt};base64,${b64}`;
        db.prepare("INSERT INTO history (user_id, image, analysis) VALUES (?, ?, ?)").run(req.user.id, imageStr, resultText);
      }
      
      res.json({ text: resultText });
    } catch (error: any) {
      const errorStr = typeof error === 'object' ? JSON.stringify(error) : String(error);
      console.error("Gemini API Error:", error?.message || errorStr);
      const is503 = error?.message?.includes("503") || error?.status === 503 || error?.status === "UNAVAILABLE" || errorStr.includes("503") || errorStr.includes("UNAVAILABLE");
      const is429 = error?.message?.includes("429") || error?.status === 429 || error?.status === "RESOURCE_EXHAUSTED" || errorStr.includes("429") || errorStr.includes("RESOURCE_EXHAUSTED");
      
      if (is503) {
        return res.status(503).json({ error: "The AI model is currently experiencing high demand. Please try again in a few moments." });
      }
      if (is429) {
        return res.status(429).json({ error: "The AI model quota has been exceeded. Please try again later." });
      }
      res.status(500).json({ error: error?.message || "An unexpected error occurred while analyzing the image." });
    }
  });

  app.get("/api/history", checkUser, (req: any, res) => {
    try {
      const history = db.prepare("SELECT id, image, analysis, timestamp FROM history WHERE user_id = ? ORDER BY timestamp DESC").all(req.user.id);
      res.json({ history });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // --- Documentation Endpoints ---
  app.get("/documentation.pdf", (req, res) => {
    const pdfPath = fs.existsSync(path.join(process.cwd(), "public", "documentation.pdf"))
      ? path.join(process.cwd(), "public", "documentation.pdf")
      : path.join(process.cwd(), "documentation.pdf");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="FibTracer_Documentation.pdf"');
    res.sendFile(pdfPath);
  });

  app.get("/api/documentation/download", (req, res) => {
    const pdfPath = fs.existsSync(path.join(process.cwd(), "public", "documentation.pdf"))
      ? path.join(process.cwd(), "public", "documentation.pdf")
      : path.join(process.cwd(), "documentation.pdf");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="FibTracer_Documentation.pdf"');
    res.sendFile(pdfPath);
  });

  app.get(["/documentation", "/documentation.html"], (req, res) => {
    const htmlPath = path.join(process.cwd(), "public", "documentation.html");
    res.setHeader("Content-Type", "text/html; charset=UTF-8");
    res.sendFile(htmlPath);
  });

  app.get("/documentation.md", (req, res) => {
    const mdPath = path.join(process.cwd(), "documentation.md");
    res.setHeader("Content-Type", "text/markdown; charset=UTF-8");
    res.sendFile(mdPath);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

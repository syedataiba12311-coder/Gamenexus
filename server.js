const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const AdmZip = require('adm-zip');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

// Middleware
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Ensure upload folders exist
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');
const THUMBNAILS_DIR = path.join(UPLOADS_DIR, 'thumbnails');
const GAMES_DIR = path.join(UPLOADS_DIR, 'games');

[UPLOADS_DIR, THUMBNAILS_DIR, GAMES_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Configure multer storage
const tempStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR); // temporary place
  },
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}_${file.originalname}`);
  }
});

const upload = multer({
  storage: tempStorage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'thumbnail') {
      const isImage = file.mimetype.startsWith('image/');
      cb(isImage ? null : new Error('Thumbnail must be an image'), isImage);
    } else if (file.fieldname === 'gameFile') {
      const lowerName = file.originalname.toLowerCase();
      const isZip = lowerName.endsWith('.zip') || file.mimetype === 'application/zip' || file.mimetype === 'application/x-zip-compressed';
      const isHtml = lowerName.endsWith('.html') || lowerName.endsWith('.htm') || file.mimetype === 'text/html';
      cb(isZip || isHtml ? null : new Error('Game file must be a ZIP archive or a single HTML file'), isZip || isHtml);
    } else {
      cb(null, false);
    }
  }
});

// Read/write helpers for db.json
function readDB() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return { games: [] };
    }
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading database file:', err);
    return { games: [] };
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing to database file:', err);
  }
}

// Helper to find entry html file recursively
function findHtmlFile(dir) {
  const files = fs.readdirSync(dir);
  
  // Look for index.html first
  const indexFile = files.find(file =>
    file.toLowerCase() === 'index.html' || file.toLowerCase() === 'index.htm'
  );
  if (indexFile) {
    return indexFile;
  }
  
  // Look for any html file in the root
  const rootHtml = files.find(file => /\.html?$/i.test(file));
  if (rootHtml) {
    return rootHtml;
  }
  
  // Check subdirectories
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      const found = findHtmlFile(filePath);
      if (found) {
        return path.join(file, found);
      }
    }
  }
  return null;
}

// API Routes

// Get all games
app.get('/api/games', (req, res) => {
  const db = readDB();
  const { category, search, sort } = req.query;
  let results = [...db.games];

  // Search filter
  if (search) {
    const q = search.toLowerCase();
    results = results.filter(g => 
      g.title.toLowerCase().includes(q) || 
      g.description.toLowerCase().includes(q) ||
      g.author.toLowerCase().includes(q)
    );
  }

  // Category filter
  if (category && category !== 'All') {
    results = results.filter(g => g.category.toLowerCase() === category.toLowerCase());
  }

  // Sort
  if (sort === 'popular') {
    results.sort((a, b) => b.plays - a.plays);
  } else if (sort === 'liked') {
    results.sort((a, b) => b.likes - a.likes);
  } else {
    // Newest first
    results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  res.json(results);
});

// Get single game details
app.get('/api/games/:id', (req, res) => {
  const db = readDB();
  const game = db.games.find(g => g.id === req.params.id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }
  res.json(game);
});

// Upload a new game
app.post('/api/games', upload.fields([
  { name: 'thumbnail', maxCount: 1 },
  { name: 'gameFile', maxCount: 1 }
]), (req, res) => {
  try {
    const { title, description, instructions, category, author } = req.body;
    
    if (!title || !category || !author) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!req.files || !req.files.thumbnail || !req.files.gameFile) {
      return res.status(400).json({ error: 'Missing thumbnail or game archive' });
    }

    const gameId = uuidv4();
    const thumbnailFile = req.files.thumbnail[0];
    const gameFile = req.files.gameFile[0];

    // 1. Move thumbnail file to public/uploads/thumbnails/<id>.<ext>
    const thumbExt = path.extname(thumbnailFile.originalname) || '.png';
    const thumbFilename = `${gameId}${thumbExt}`;
    const thumbDestPath = path.join(THUMBNAILS_DIR, thumbFilename);
    fs.renameSync(thumbnailFile.path, thumbDestPath);
    const thumbnailUrl = `/uploads/thumbnails/${thumbFilename}`;

    // 2. Process game file
    const gameFolderDir = path.join(GAMES_DIR, gameId);
    fs.mkdirSync(gameFolderDir, { recursive: true });

    let entryPath = '';
    const lowerName = gameFile.originalname.toLowerCase();
    const isZip = lowerName.endsWith('.zip') ||
      gameFile.mimetype === 'application/zip' ||
      gameFile.mimetype === 'application/x-zip-compressed';

    if (isZip) {
      // Path safety checks & unzip
      try {
        const zip = new AdmZip(gameFile.path);
        const entries = zip.getEntries();

        // Zip slip protection check
        for (const entry of entries) {
          if (entry.entryName.includes('..') || path.isAbsolute(entry.entryName)) {
            throw new Error('Security Error: Invalid directory traversal path in ZIP file');
          }
        }

        zip.extractAllTo(gameFolderDir, true);
        
        // Find main html entry
        const htmlEntry = findHtmlFile(gameFolderDir);
        if (!htmlEntry) {
          // Clean up directories
          fs.rmSync(gameFolderDir, { recursive: true, force: true });
          fs.unlinkSync(thumbDestPath);
          fs.unlinkSync(gameFile.path);
          return res.status(400).json({ error: 'No index.html or HTML file found in ZIP package' });
        }

        entryPath = `/uploads/games/${gameId}/${htmlEntry.replace(/\\/g, '/')}`;
      } catch (err) {
        console.error('Error unzipping file:', err);
        // Clean up
        if (fs.existsSync(gameFolderDir)) fs.rmSync(gameFolderDir, { recursive: true, force: true });
        if (fs.existsSync(thumbDestPath)) fs.unlinkSync(thumbDestPath);
        if (fs.existsSync(gameFile.path)) fs.unlinkSync(gameFile.path);
        return res.status(400).json({ error: err.message || 'Failed to extract ZIP archive' });
      }
    } else {
      // Single HTML file
      const destHtmlPath = path.join(gameFolderDir, 'index.html');
      fs.renameSync(gameFile.path, destHtmlPath);
      entryPath = `/uploads/games/${gameId}/index.html`;
    }

    // Clean up temporary files
    if (fs.existsSync(gameFile.path)) {
      fs.unlinkSync(gameFile.path);
    }

    // Save metadata
    const db = readDB();
    const newGame = {
      id: gameId,
      title,
      description: description || '',
      instructions: instructions || 'No controls specified.',
      category,
      author,
      thumbnailUrl,
      entryPath,
      createdAt: new Date().toISOString(),
      plays: 0,
      likes: 0,
      comments: []
    };

    db.games.push(newGame);
    writeDB(db);

    res.status(201).json(newGame);
  } catch (err) {
    console.error('Error uploading game:', err);
    res.status(500).json({ error: 'Server error processing game upload' });
  }
});

// Increment play count
app.post('/api/games/:id/play', (req, res) => {
  const db = readDB();
  const game = db.games.find(g => g.id === req.params.id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }
  game.plays += 1;
  writeDB(db);
  res.json({ success: true, plays: game.plays });
});

// Like a game
app.post('/api/games/:id/like', (req, res) => {
  const db = readDB();
  const game = db.games.find(g => g.id === req.params.id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }
  game.likes += 1;
  writeDB(db);
  res.json({ success: true, likes: game.likes });
});

// Add comment to a game
app.post('/api/games/:id/comment', (req, res) => {
  const { author, text } = req.body;
  if (!author || !text) {
    return res.status(400).json({ error: 'Author and text are required' });
  }

  const db = readDB();
  const game = db.games.find(g => g.id === req.params.id);
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }

  const newComment = {
    id: uuidv4(),
    author,
    text,
    createdAt: new Date().toISOString()
  };

  game.comments.push(newComment);
  writeDB(db);
  res.status(201).json(newComment);
});

// Delete a game
app.delete('/api/games/:id', (req, res) => {
  const db = readDB();
  const gameIndex = db.games.findIndex(g => g.id === req.params.id);
  if (gameIndex === -1) {
    return res.status(404).json({ error: 'Game not found' });
  }

  const game = db.games[gameIndex];
  
  // Delete game files and folders
  try {
    // Don't delete preloaded folders as they are hardcoded
    if (!game.entryPath.startsWith('/preloaded/')) {
      // Delete game folder
      const gameFolder = path.join(GAMES_DIR, game.id);
      if (fs.existsSync(gameFolder)) {
        fs.rmSync(gameFolder, { recursive: true, force: true });
      }
      
      // Delete thumbnail image
      if (game.thumbnailUrl.startsWith('/uploads/thumbnails/')) {
        const thumbPath = path.join(__dirname, 'public', game.thumbnailUrl);
        if (fs.existsSync(thumbPath)) {
          fs.unlinkSync(thumbPath);
        }
      }
    }
  } catch (err) {
    console.error('Error deleting game files:', err);
  }

  // Remove metadata
  db.games.splice(gameIndex, 1);
  writeDB(db);
  
  res.json({ success: true, message: 'Game successfully deleted' });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      error: err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 50MB limit'
        : err.message
    });
  }

  if (err) {
    console.error('Request processing error:', err);
    return res.status(400).json({ error: err.message || 'Invalid upload request' });
  }

  next();
});

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});

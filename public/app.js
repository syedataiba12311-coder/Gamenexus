/**
 * GameNexus Frontend SPA Core Logic
 */

// TODO: Replace with your actual Firebase project config from Firebase Console
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "nexus-1231-weby.firebaseapp.com",
  projectId: "nexus-1231-weby",
  storageBucket: "nexus-1231-weby.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase if loaded and configured
let db = null;
let storage = null;
if (typeof firebase !== 'undefined' && firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_')) {
  try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    storage = firebase.storage();
    console.log('Firebase SDK initialized successfully.');
  } catch (err) {
    console.error('Error initializing Firebase SDK:', err);
  }
} else {
  console.log('Firebase SDK skipped (using placeholder or unconfigured).');
}

document.addEventListener('DOMContentLoaded', () => {
  // --- Global State ---
  let allGames = [];
  let currentFilterGenre = 'All';
  let currentSearchQuery = '';
  let currentSort = 'newest';
  let currentActiveGame = null;
  let isServerlessMode = false;
  let apiBaseUrl = '';

  // --- Preloaded Games for Serverless Mode ---
  const PRELOADED_GAMES = [
    {
      "id": "cosmic-dodge",
      "title": "Cosmic Dodge",
      "description": "Navigate your spaceship through a dense asteroid field! Collect cosmic power-ups, dodge incoming meteorites, and survive for as long as possible in this neon-infused high-speed arcade game.",
      "instructions": "Use Left / Right arrow keys or A / D to steer. Avoid the asteroids!",
      "category": "Action",
      "author": "GameNexus Team",
      "thumbnailUrl": "/preloaded/cosmic-dodge/thumbnail.png",
      "entryPath": "/preloaded/cosmic-dodge/index.html",
      "createdAt": "2026-07-06T12:00:00.000Z",
      "plays": 128,
      "likes": 42,
      "comments": [
        {
          "id": "1",
          "author": "PixelMaster",
          "text": "This game is extremely addictive! Love the particle effects.",
          "createdAt": "2026-07-06T14:30:00.000Z"
        },
        {
          "id": "2",
          "author": "RetroFan",
          "text": "Solid controls. Reminds me of old school arcade games.",
          "createdAt": "2026-07-06T15:10:00.000Z"
        }
      ]
    },
    {
      "id": "neon-bricks",
      "title": "Neon Bricks",
      "description": "A visually spectacular brick-breaking arcade game with futuristic physics, intense score multipliers, and beautiful visual effects. Smash all neon blocks to advance through levels!",
      "instructions": "Use mouse cursor or touch drag to move the paddle left and right. Launch ball with click.",
      "category": "Arcade",
      "author": "GameNexus Team",
      "thumbnailUrl": "/preloaded/neon-bricks/thumbnail.png",
      "entryPath": "/preloaded/neon-bricks/index.html",
      "createdAt": "2026-07-06T12:05:00.000Z",
      "plays": 245,
      "likes": 87,
      "comments": [
        {
          "id": "1",
          "author": "GamerGirl99",
          "text": "The physics feel so smooth! High score: 14200!",
          "createdAt": "2026-07-06T13:45:00.000Z"
        }
      ]
    },
    {
      "id": "retro-snake",
      "title": "Retro Snake",
      "description": "A sleek, glowing synthwave adaptation of the timeless arcade classic! Steer your neon serpent to absorb energy nodes, expand in size, and score high multipliers without colliding with the boundaries or your own tail.",
      "instructions": "Use WASD or Arrow Keys to steer. Devour pink nodes to grow and speed up.",
      "category": "Arcade",
      "author": "GameNexus Team",
      "thumbnailUrl": "/preloaded/retro-snake/thumbnail.png",
      "entryPath": "/preloaded/retro-snake/index.html",
      "createdAt": "2026-07-06T12:10:00.000Z",
      "plays": 312,
      "likes": 128,
      "comments": [
        {
          "id": "1",
          "author": "SnakeMaster",
          "text": "The neon grid layout is gorgeous! Very retro feel.",
          "createdAt": "2026-07-06T14:50:00.000Z"
        }
      ]
    },
    {
      "id": "tetristack",
      "title": "TetriStack",
      "description": "A modern cyber-grid implementation of the legendary block puzzle game. Rotate, slide, and drop neon tetrominoes to clear rows, unlock multipliers, and secure grid alignment.",
      "instructions": "Left/Right arrow to move. Up arrow to rotate. Down arrow to soft drop. Spacebar to hard drop.",
      "category": "Puzzle",
      "author": "GameNexus Team",
      "thumbnailUrl": "/preloaded/tetristack/thumbnail.png",
      "entryPath": "/preloaded/tetristack/index.html",
      "createdAt": "2026-07-06T12:15:00.000Z",
      "plays": 482,
      "likes": 204,
      "comments": [
        {
          "id": "1",
          "author": "LogicKing",
          "text": "Smooth controls and awesome synth sounds! Cleared 4 rows at once!",
          "createdAt": "2026-07-06T15:25:00.000Z"
        }
      ]
    }
  ];

  // --- DOM Elements ---
  const views = {
    home: document.getElementById('home-view'),
    game: document.getElementById('game-view'),
    upload: document.getElementById('upload-view'),
    dashboard: document.getElementById('dashboard-view')
  };

  const navLinks = {
    home: document.getElementById('nav-home'),
    dashboard: document.getElementById('nav-dashboard')
  };

  // Loader Elements
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingMessage = document.getElementById('loading-message');
  const progressBarFill = document.getElementById('progress-bar-fill');

  // --- Router ---
  function router() {
    const hash = window.location.hash || '#home';
    
    // Hide all views first
    Object.values(views).forEach(view => view.classList.remove('active'));
    Object.values(navLinks).forEach(link => link.classList.remove('active'));

    // Reset iframe to stop game audio/processing
    document.getElementById('game-iframe').src = '';

    if (hash === '#home' || hash.startsWith('#home?')) {
      views.home.classList.add('active');
      navLinks.home.classList.add('active');
      loadExplorePage();
    } else if (hash === '#upload') {
      views.upload.classList.add('active');
      setupUploadForm();
    } else if (hash === '#dashboard') {
      views.dashboard.classList.add('active');
      navLinks.dashboard.classList.add('active');
      loadDashboard();
    } else if (hash.startsWith('#game/')) {
      views.game.classList.add('active');
      const gameId = hash.split('/')[1];
      loadGamePlayer(gameId);
    } else {
      // Fallback
      window.location.hash = '#home';
    }
    
    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Check Mode and Initialize ---
  async function checkServerMode() {
    // 1. Try relative path (standard when served from the Express server)
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 4000); // 4s timeout
      const res = await fetch('/api/games', { signal: controller.signal });
      clearTimeout(id);
      const contentType = res.headers.get('content-type');
      if (res.ok && contentType && contentType.includes('application/json')) {
        isServerlessMode = false;
        apiBaseUrl = '';
        console.log('GameNexus running in Backend Database Mode (Relative).');
        return;
      }
    } catch (e) {
      console.log('Relative server check failed/timed out, trying localhost:3000...');
    }

    // 2. Try localhost:3000 (if frontend is run via Live Server or file:///)
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 4000);
      const res = await fetch('http://localhost:3000/api/games', { signal: controller.signal });
      clearTimeout(id);
      const contentType = res.headers.get('content-type');
      if (res.ok && contentType && contentType.includes('application/json')) {
        isServerlessMode = false;
        apiBaseUrl = 'http://localhost:3000';
        console.log('GameNexus running in Backend Database Mode (localhost:3000).');
        return;
      }
    } catch (e) {
      console.log('Localhost:3000 server check failed/timed out.');
    }

    // 3. Fallback to Serverless Mode
    isServerlessMode = true;
    if (db) {
      console.log('GameNexus running in Serverless Firebase Mode.');
    } else {
      console.log('GameNexus running in Serverless LocalStorage Mode.');
    }
  }

  async function init() {
    // Register Service Worker for client-side game unzipping
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        console.log('GameNexus Service Worker registered successfully with scope:', reg.scope);
      } catch (err) {
        console.error('GameNexus Service Worker registration failed:', err);
      }
    }

    await checkServerMode();
    window.addEventListener('hashchange', router);
    router();
  }

  init(); // Start everything

  // --- API Request Helper with Serverless Fallback ---
  async function apiCall(endpoint, options = {}) {
    if (isServerlessMode) {
      return handleServerlessCall(endpoint, options);
    }

    try {
      const response = await fetch(apiBaseUrl + endpoint, options);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'API request failed');
      }
      return await response.json();
    } catch (err) {
      console.error(`API Error on ${endpoint}:`, err);
      alert(err.message || 'Something went wrong. Please check your connection.');
      throw err;
    }
  }

  // --- Serverless API Emulation Handler ---
  function handleServerlessCall(endpoint, options) {
    const method = (options.method || 'GET').toUpperCase();
    
    // Helper to get local games list
    const getLocalCatalog = () => {
      let catalog = JSON.parse(localStorage.getItem('gamenexus_catalog')) || [];
      
      // Normalize catalog items to handle legacy formats
      let needsSaving = false;
      catalog = catalog.map(g => {
        const entryPathNormalized = g.entryPath || g.gameUrl || '';
        const idNormalized = g.id || (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9));
        
        const normalized = {
          id: idNormalized,
          title: g.title || 'Untitled Game',
          author: g.author || 'Independent Creator',
          category: g.category || 'Arcade',
          description: g.description || 'No description provided.',
          instructions: g.instructions || 'No instructions specified.',
          thumbnailUrl: g.thumbnailUrl || '/preloaded/cosmic-dodge/thumbnail.png',
          entryPath: entryPathNormalized,
          createdAt: g.createdAt || g.uploadedAt || new Date().toISOString(),
          plays: g.plays !== undefined ? g.plays : 0,
          likes: g.likes !== undefined ? g.likes : 0,
          comments: g.comments || []
        };
        
        if (!g.id || !g.entryPath || g.plays === undefined || g.likes === undefined || !g.author) {
          needsSaving = true;
        }
        
        return normalized;
      });
      
      if (needsSaving) {
        localStorage.setItem('gamenexus_catalog', JSON.stringify(catalog));
      }

      // Combine with preloaded games
      const merged = PRELOADED_GAMES.map(g => {
        const gameCopy = JSON.parse(JSON.stringify(g));
        const localStats = JSON.parse(localStorage.getItem(`gamenexus_stats_${gameCopy.id}`)) || {};
        if (localStats.plays !== undefined) gameCopy.plays = localStats.plays;
        if (localStats.likes !== undefined) gameCopy.likes = localStats.likes;
        if (localStats.comments !== undefined) {
          gameCopy.comments = [...gameCopy.comments, ...localStats.comments];
        }
        return gameCopy;
      });
      return [...merged, ...catalog];
    };

    const saveUserCatalog = (catalog) => {
      const userGames = catalog.filter(g => !PRELOADED_GAMES.some(p => p.id === g.id));
      localStorage.setItem('gamenexus_catalog', JSON.stringify(userGames));
    };

    // 1. GET /api/games
    if (endpoint.startsWith('/api/games') && method === 'GET') {
      if (db) {
        return db.collection('games').orderBy('createdAt', 'desc').get()
          .then(snapshot => {
            const catalog = [];
            snapshot.forEach(doc => {
              catalog.push(doc.data());
            });
            
            // Combine with preloaded games
            const merged = PRELOADED_GAMES.map(g => {
              const gameCopy = JSON.parse(JSON.stringify(g));
              const localStats = JSON.parse(localStorage.getItem(`gamenexus_stats_${gameCopy.id}`)) || {};
              if (localStats.plays !== undefined) gameCopy.plays = localStats.plays;
              if (localStats.likes !== undefined) gameCopy.likes = localStats.likes;
              if (localStats.comments !== undefined) {
                gameCopy.comments = [...gameCopy.comments, ...localStats.comments];
              }
              return gameCopy;
            });
            return [...merged, ...catalog];
          });
      }
      return Promise.resolve(getLocalCatalog());
    }
    
    // 2. GET /api/games/:id
    const singleMatch = endpoint.match(/^\/api\/games\/([a-zA-Z0-9-]+)$/);
    if (singleMatch && method === 'GET') {
      const id = singleMatch[1];
      
      const preloaded = PRELOADED_GAMES.find(g => g.id === id);
      if (preloaded) {
        const gameCopy = JSON.parse(JSON.stringify(preloaded));
        const localStats = JSON.parse(localStorage.getItem(`gamenexus_stats_${id}`)) || {};
        if (localStats.plays !== undefined) gameCopy.plays = localStats.plays;
        if (localStats.likes !== undefined) gameCopy.likes = localStats.likes;
        if (localStats.comments !== undefined) {
          gameCopy.comments = [...gameCopy.comments, ...localStats.comments];
        }
        return Promise.resolve(gameCopy);
      }

      if (db) {
        return db.collection('games').doc(id).get()
          .then(doc => {
            if (!doc.exists) {
              throw new Error('Game not found');
            }
            return doc.data();
          });
      }

      const list = getLocalCatalog();
      const game = list.find(g => g.id === id);
      if (!game) {
        return Promise.reject(new Error('Game not found'));
      }
      return Promise.resolve(game);
    }
    
    // 3. POST /api/games/:id/like
    const likeMatch = endpoint.match(/^\/api\/games\/([a-zA-Z0-9-]+)\/like$/);
    if (likeMatch && method === 'POST') {
      const id = likeMatch[1];
      
      const isPreloaded = PRELOADED_GAMES.some(p => p.id === id);
      if (isPreloaded) {
        const list = getLocalCatalog();
        const game = list.find(g => g.id === id);
        if (!game) return Promise.reject(new Error('Game not found'));
        game.likes = (game.likes || 0) + 1;
        const stats = JSON.parse(localStorage.getItem(`gamenexus_stats_${id}`)) || {};
        stats.likes = game.likes;
        localStorage.setItem(`gamenexus_stats_${id}`, JSON.stringify(stats));
        return Promise.resolve({ success: true, likes: game.likes });
      }

      if (db) {
        const docRef = db.collection('games').doc(id);
        return db.runTransaction(transaction => {
          return transaction.get(docRef).then(doc => {
            if (!doc.exists) {
              throw new Error("Game not found");
            }
            const newLikes = (doc.data().likes || 0) + 1;
            transaction.update(docRef, { likes: newLikes });
            return { success: true, likes: newLikes };
          });
        });
      }

      const list = getLocalCatalog();
      const game = list.find(g => g.id === id);
      if (!game) return Promise.reject(new Error('Game not found'));
      
      game.likes = (game.likes || 0) + 1;
      saveUserCatalog(list);
      return Promise.resolve({ success: true, likes: game.likes });
    }
    
    // 4. POST /api/games/:id/play
    const playMatch = endpoint.match(/^\/api\/games\/([a-zA-Z0-9-]+)\/play$/);
    if (playMatch && method === 'POST') {
      const id = playMatch[1];
      
      const isPreloaded = PRELOADED_GAMES.some(p => p.id === id);
      if (isPreloaded) {
        const list = getLocalCatalog();
        const game = list.find(g => g.id === id);
        if (!game) return Promise.reject(new Error('Game not found'));
        game.plays = (game.plays || 0) + 1;
        const stats = JSON.parse(localStorage.getItem(`gamenexus_stats_${id}`)) || {};
        stats.plays = game.plays;
        localStorage.setItem(`gamenexus_stats_${id}`, JSON.stringify(stats));
        return Promise.resolve({ success: true, plays: game.plays });
      }

      if (db) {
        const docRef = db.collection('games').doc(id);
        return db.runTransaction(transaction => {
          return transaction.get(docRef).then(doc => {
            if (!doc.exists) {
              throw new Error("Game not found");
            }
            const newPlays = (doc.data().plays || 0) + 1;
            transaction.update(docRef, { plays: newPlays });
            return { success: true, plays: newPlays };
          });
        });
      }

      const list = getLocalCatalog();
      const game = list.find(g => g.id === id);
      if (!game) return Promise.reject(new Error('Game not found'));
      
      game.plays = (game.plays || 0) + 1;
      saveUserCatalog(list);
      return Promise.resolve({ success: true, plays: game.plays });
    }
    
    // 5. POST /api/games/:id/comment
    const commentMatch = endpoint.match(/^\/api\/games\/([a-zA-Z0-9-]+)\/comment$/);
    if (commentMatch && method === 'POST') {
      const id = commentMatch[1];
      const body = JSON.parse(options.body || '{}');
      const { author, text } = body;
      
      if (!author || !text) {
        return Promise.reject(new Error('Author and comment text are required'));
      }
      
      const newComment = {
        id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9),
        author,
        text,
        createdAt: new Date().toISOString()
      };

      const isPreloaded = PRELOADED_GAMES.some(p => p.id === id);
      if (isPreloaded) {
        const list = getLocalCatalog();
        const game = list.find(g => g.id === id);
        if (!game) return Promise.reject(new Error('Game not found'));
        game.comments = game.comments || [];
        game.comments.push(newComment);
        const stats = JSON.parse(localStorage.getItem(`gamenexus_stats_${id}`)) || {};
        stats.comments = stats.comments || [];
        stats.comments.push(newComment);
        localStorage.setItem(`gamenexus_stats_${id}`, JSON.stringify(stats));
        return Promise.resolve(newComment);
      }

      if (db) {
        const docRef = db.collection('games').doc(id);
        return docRef.update({
          comments: firebase.firestore.FieldValue.arrayUnion(newComment)
        }).then(() => newComment);
      }

      const list = getLocalCatalog();
      const game = list.find(g => g.id === id);
      if (!game) return Promise.reject(new Error('Game not found'));
      
      game.comments = game.comments || [];
      game.comments.push(newComment);
      saveUserCatalog(list);
      return Promise.resolve(newComment);
    }
    
    // 6. DELETE /api/games/:id
    const deleteMatch = endpoint.match(/^\/api\/games\/([a-zA-Z0-9-]+)$/);
    if (deleteMatch && method === 'DELETE') {
      const id = deleteMatch[1];
      const isPreloaded = PRELOADED_GAMES.some(p => p.id === id);
      if (isPreloaded) {
        return Promise.reject(new Error('Cannot delete system preloaded games'));
      }

      if (db) {
        return db.collection('games').doc(id).get().then(async doc => {
          if (!doc.exists) {
            throw new Error('Game not found');
          }
          const data = doc.data();
          
          try {
            if (data.thumbnailUrl && data.thumbnailUrl.includes('firebasestorage')) {
              const thumbRef = storage.refFromURL(data.thumbnailUrl);
              await thumbRef.delete();
            }
            if (data.zipUrl) {
              const zipRef = storage.refFromURL(data.zipUrl);
              await zipRef.delete();
            }
          } catch (err) {
            console.error('Error deleting assets from Firebase Storage:', err);
          }

          await db.collection('games').doc(id).delete();
          
          try {
            const idb = await openDB();
            const tx = idb.transaction('game_files', 'readwrite');
            const store = tx.objectStore('game_files');
            const range = IDBKeyRange.bound(`/stored-games/${id}/`, `/stored-games/${id}/\uffff`);
            const cursorRequest = store.openCursor(range);
            cursorRequest.onsuccess = (e) => {
              const cursor = e.target.result;
              if (cursor) {
                store.delete(cursor.key);
                cursor.continue();
              }
            };
          } catch (err) {
            console.error('Error clearing local IndexedDB cache for deleted game:', err);
          }

          return { success: true, message: 'Game successfully deleted' };
        });
      }

      let list = getLocalCatalog();
      const index = list.findIndex(g => g.id === id);
      if (index === -1) return Promise.reject(new Error('Game not found'));
      
      list.splice(index, 1);
      saveUserCatalog(list);
      return Promise.resolve({ success: true, message: 'Game successfully deleted' });
    }
    
    return Promise.reject(new Error(`Method ${method} on endpoint ${endpoint} not supported in Serverless Mode.`));
  }

  // --- Explore Page (Home) ---
  async function loadExplorePage() {
    try {
      allGames = await apiCall('/api/games');
      renderGamesGrid();
    } catch (err) {
      console.error('Failed to load games list:', err);
    }
  }

  function renderGamesGrid() {
    const grid = document.getElementById('games-grid');
    grid.innerHTML = '';

    // Apply client-side filters (already filtered on server, but double check or filter dynamically)
    let filtered = allGames.filter(game => {
      // Genre filter
      const matchesGenre = currentFilterGenre === 'All' || game.category.toLowerCase() === currentFilterGenre.toLowerCase();
      // Search filter
      const matchesSearch = !currentSearchQuery || 
        game.title.toLowerCase().includes(currentSearchQuery) || 
        game.author.toLowerCase().includes(currentSearchQuery) ||
        game.description.toLowerCase().includes(currentSearchQuery);
      
      return matchesGenre && matchesSearch;
    });

    // Apply sorting
    if (currentSort === 'popular') {
      filtered.sort((a, b) => b.plays - a.plays);
    } else if (currentSort === 'liked') {
      filtered.sort((a, b) => b.likes - a.likes);
    } else {
      // Newest
      filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 4rem 1rem; color: var(--text-dark);">
          <i class="fa-solid fa-gamepad" style="font-size: 3.5rem; margin-bottom: 1.5rem; opacity: 0.3;"></i>
          <h3>No Games Found</h3>
          <p style="margin-top: 0.5rem;">Try modifying your search or upload a new game to this category!</p>
        </div>
      `;
      return;
    }

    filtered.forEach(game => {
      const card = document.createElement('a');
      card.href = `#game/${game.id}`;
      card.className = 'game-card';
      
      card.innerHTML = `
        <div class="card-image-container">
          <img src="${game.thumbnailUrl}" class="card-img" alt="${game.title} Thumbnail" onerror="this.src='/preloaded/cosmic-dodge/thumbnail.png'">
          <span class="card-category">${game.category}</span>
          <div class="card-hover-overlay">
            <button class="btn btn-primary"><i class="fa-solid fa-play"></i> Play Now</button>
          </div>
        </div>
        <div class="card-details">
          <div>
            <h3 class="card-title">${game.title}</h3>
            <div class="card-developer">By ${game.author}</div>
            <p class="card-description">${game.description}</p>
          </div>
          <div class="card-stats">
            <span class="stat-item"><i class="fa-solid fa-eye"></i> ${game.plays} plays</span>
            <span class="stat-item likes"><i class="fa-solid fa-heart"></i> ${game.likes} likes</span>
          </div>
        </div>
      `;
      
      grid.appendChild(card);
    });
  }

  // --- Filtering & Searching Listeners ---
  const genreFilters = document.getElementById('genre-filters');
  genreFilters.addEventListener('click', (e) => {
    if (e.target.classList.contains('category-btn')) {
      // Update UI active states
      genreFilters.querySelectorAll('.category-btn').forEach(btn => btn.classList.remove('active'));
      e.target.classList.add('active');
      
      currentFilterGenre = e.target.getAttribute('data-category');
      renderGamesGrid();
    }
  });

  // Search input
  const searchInput = document.getElementById('search-input');
  let searchDebounce;
  searchInput.addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      currentSearchQuery = e.target.value.toLowerCase().trim();
      renderGamesGrid();
    }, 200);
  });

  // Sort dropdown
  const sortSelect = document.getElementById('sort-select');
  sortSelect.addEventListener('change', (e) => {
    currentSort = e.target.value;
    renderGamesGrid();
  });

  // --- IndexedDB Caching for ZIP files ---
  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('GameNexusDB', 1);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('game_files')) {
          db.createObjectStore('game_files', { keyPath: 'url' });
        }
      };
      request.onsuccess = (e) => resolve(e.target.result);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  function storeFile(url, blob, mimeType) {
    return openDB().then(db => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('game_files', 'readwrite');
        const store = tx.objectStore('game_files');
        const request = store.put({ url, content: blob, mimeType });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    });
  }

  function getFile(url) {
    return openDB().then(db => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('game_files', 'readonly');
        const store = tx.objectStore('game_files');
        const request = store.get(url);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    });
  }

  function getMimeType(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const mimes = {
      'html': 'text/html',
      'htm': 'text/html',
      'css': 'text/css',
      'js': 'application/javascript',
      'json': 'application/json',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'gif': 'image/gif',
      'svg': 'image/svg+xml',
      'ico': 'image/x-icon',
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'ogg': 'audio/ogg',
      'mp4': 'video/mp4',
      'webm': 'video/webm',
      'wasm': 'application/wasm',
      'woff': 'font/woff',
      'woff2': 'font/woff2',
      'ttf': 'font/ttf',
      'otf': 'font/otf'
    };
    return mimes[ext] || 'application/octet-stream';
  }

  // Download ZIP and extract to IndexedDB
  async function downloadAndUnzipGame(gameId, zipUrl, originalEntryPath) {
    showProgressSpinner(true, 'Initializing game download...');
    progressBarFill.style.width = '0%';

    try {
      // 1. Download ZIP file with progress tracking
      const blob = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', zipUrl, true);
        xhr.responseType = 'blob';

        xhr.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100);
            progressBarFill.style.width = `${percent}%`;
            loadingMessage.innerText = `Downloading game package: ${percent}%`;
          }
        };

        xhr.onload = () => {
          if (xhr.status === 200) {
            resolve(xhr.response);
          } else {
            reject(new Error(`Failed to download game package (status ${xhr.status})`));
          }
        };

        xhr.onerror = () => reject(new Error('Connection error during download'));
        xhr.send();
      });

      // 2. Load ZIP into JSZip
      showProgressSpinner(true, 'Extracting game package...');
      const zip = await JSZip.loadAsync(blob);
      
      // 3. Count total files to extract
      const fileNames = Object.keys(zip.files).filter(name => !zip.files[name].dir);
      const totalFiles = fileNames.length;
      let processedFiles = 0;

      // 4. Save each file to IndexedDB
      for (const name of fileNames) {
        const file = zip.files[name];
        const arrayBuffer = await file.async('arraybuffer');
        const mimeType = getMimeType(name);
        const fileBlob = new Blob([arrayBuffer], { type: mimeType });
        
        // Save using virtual path: /stored-games/<gameId>/<filename>
        const virtualPath = `/stored-games/${gameId}/${name}`;
        await storeFile(virtualPath, fileBlob, mimeType);

        processedFiles++;
        const percent = Math.round((processedFiles / totalFiles) * 100);
        progressBarFill.style.width = `${percent}%`;
        loadingMessage.innerText = `Caching assets: ${percent}%`;
      }

      showProgressSpinner(false);
      console.log(`Unzipped and cached ${totalFiles} files for game ${gameId}.`);
    } catch (err) {
      showProgressSpinner(false);
      console.error('Error unzipping game:', err);
      alert('Failed to launch game: ' + err.message);
      throw err;
    }
  }

  // --- Game Player Page ---
  async function loadGamePlayer(gameId) {
    try {
      const game = await apiCall(`/api/games/${gameId}`);
      currentActiveGame = game;

      // Populate layout details
      document.getElementById('game-player-title').innerText = game.title;
      document.getElementById('game-player-author').innerText = game.author;
      document.getElementById('game-player-likes').innerText = game.likes;
      document.getElementById('game-player-description').innerText = game.description || 'No description provided by author.';
      document.getElementById('game-player-instructions').innerText = game.instructions || 'No instructions provided.';
      
      // Load iframe
      const iframe = document.getElementById('game-iframe');
      
      if (!isServerlessMode || game.entryPath.startsWith('/preloaded/') || !game.zipUrl) {
        iframe.src = game.entryPath;
      } else {
        // Normalize entryPath to /stored-games/<gameId>/<file>
        let localPath = game.entryPath;
        if (!localPath.startsWith('/stored-games/')) {
          const localPart = localPath.replace(/^\/uploads\/games\/[a-zA-Z0-9-]+\//, '');
          localPath = `/stored-games/${gameId}/${localPart}`;
        }

        // Check if cached
        const cached = await getFile(localPath);
        if (cached) {
          console.log(`Game "${game.title}" loaded from IndexedDB cache.`);
          iframe.src = localPath;
        } else {
          console.log(`Game "${game.title}" not cached. Initiating download...`);
          await downloadAndUnzipGame(gameId, game.zipUrl, game.entryPath);
          iframe.src = localPath;
        }
      }

      // Trigger plays count on server
      apiCall(`/api/games/${gameId}/play`, { method: 'POST' })
        .then(res => {
          if (res.success && allGames.length > 0) {
            const match = allGames.find(g => g.id === gameId);
            if (match) match.plays = res.plays;
          }
        }).catch(err => console.log('Plays counter failed to trigger', err));

      // Load comments
      renderCommentsList(game.comments);

    } catch (err) {
      console.error('Failed to load game page details:', err);
      window.location.hash = '#home';
    }
  }

  // Handle Fullscreen Button
  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    const iframe = document.getElementById('game-iframe');
    if (iframe.requestFullscreen) {
      iframe.requestFullscreen();
    } else if (iframe.webkitRequestFullscreen) { /* Safari */
      iframe.webkitRequestFullscreen();
    } else if (iframe.msRequestFullscreen) { /* IE11 */
      iframe.msRequestFullscreen();
    }
  });

  // Handle Like Button
  document.getElementById('btn-like-game').addEventListener('click', async () => {
    if (!currentActiveGame) return;
    try {
      const res = await apiCall(`/api/games/${currentActiveGame.id}/like`, { method: 'POST' });
      if (res.success) {
        document.getElementById('game-player-likes').innerText = res.likes;
        // Update local memory list
        const match = allGames.find(g => g.id === currentActiveGame.id);
        if (match) match.likes = res.likes;
        
        // Trigger small animation
        const heart = document.querySelector('#btn-like-game i');
        heart.style.transform = 'scale(1.4)';
        setTimeout(() => heart.style.transform = 'scale(1)', 200);
      }
    } catch (err) {
      console.error('Failed to like game:', err);
    }
  });

  // Tab switching inside player page
  const tabButtons = document.querySelectorAll('.tab-btn');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      tabButtons.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      
      e.target.classList.add('active');
      const tabId = e.target.getAttribute('data-tab');
      document.getElementById(tabId).classList.add('active');
    });
  });

  // Render comments list
  function renderCommentsList(comments) {
    const container = document.getElementById('comment-list');
    const countSpan = document.getElementById('comments-count');
    
    container.innerHTML = '';
    
    if (!comments || comments.length === 0) {
      countSpan.innerText = '0';
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-dark); padding: 2rem 0;">
          <p style="font-size: 0.9rem;">No comments yet. Be the first to start the discussion!</p>
        </div>
      `;
      return;
    }

    countSpan.innerText = comments.length;
    
    // Sort comments newest first
    const sorted = [...comments].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    sorted.forEach(c => {
      const dateStr = new Date(c.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });

      const div = document.createElement('div');
      div.className = 'comment-item';
      div.innerHTML = `
        <div class="comment-user-date">
          <span class="comment-user">${escapeHtml(c.author)}</span>
          <span class="comment-date">${dateStr}</span>
        </div>
        <div class="comment-body">${escapeHtml(c.text)}</div>
      `;
      container.appendChild(div);
    });
  }

  // Handle Comment Submission Form
  const commentForm = document.getElementById('comment-form');
  commentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentActiveGame) return;

    const authorInput = document.getElementById('comment-author');
    const textInput = document.getElementById('comment-text');

    const payload = {
      author: authorInput.value.trim(),
      text: textInput.value.trim()
    };

    try {
      const newComment = await apiCall(`/api/games/${currentActiveGame.id}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      // Insert into local game comments list and redraw
      currentActiveGame.comments.push(newComment);
      renderCommentsList(currentActiveGame.comments);
      
      // Clear input fields
      textInput.value = '';
    } catch (err) {
      console.error('Failed to submit comment:', err);
    }
  });

  // --- Upload Game Portal ---
  let selectedGameFile = null;
  let selectedThumbnailFile = null;

  function setupUploadForm() {
    const form = document.getElementById('upload-form');
    form.reset();

    // Reset upload status displays
    document.getElementById('file-name-preview').innerText = '';
    document.getElementById('thumb-preview-container').classList.add('hidden');
    document.getElementById('thumb-preview-img').src = '';
    
    selectedGameFile = null;
    selectedThumbnailFile = null;

    // Dropzone inputs triggers
    const fileDropzone = document.getElementById('dropzone-file');
    const fileInput = document.getElementById('upload-file-input');
    const thumbDropzone = document.getElementById('dropzone-thumbnail');
    const thumbInput = document.getElementById('upload-thumbnail-input');

    fileDropzone.onclick = () => fileInput.click();
    thumbDropzone.onclick = () => thumbInput.click();

    // Keyboard handlers for dropzones (accessibility)
    fileDropzone.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    };
    thumbDropzone.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        thumbInput.click();
      }
    };

    // Input handlers
    fileInput.onchange = (e) => handleFileSelection(e.target.files[0], 'game');
    thumbInput.onchange = (e) => handleFileSelection(e.target.files[0], 'thumb');

    // Drag-drop listener setups
    setupDragDropZone(fileDropzone, (file) => handleFileSelection(file, 'game'));
    setupDragDropZone(thumbDropzone, (file) => handleFileSelection(file, 'thumb'));

    // Handle Form Submit
    form.onsubmit = async (e) => {
      e.preventDefault();
      
      if (!selectedGameFile || !selectedThumbnailFile) {
        alert('Please choose both the Game build archive (.zip/.html) and cover Thumbnail image.');
        return;
      }

      // Collect form fields
      const title = document.getElementById('upload-title').value.trim();
      const author = document.getElementById('upload-author').value.trim();
      const category = document.getElementById('upload-category').value;
      const description = document.getElementById('upload-description').value.trim();
      const instructions = document.getElementById('upload-instructions').value.trim();

      if (isServerlessMode) {
        if (db) {
          showProgressSpinner(true, 'Uploading cover image to Firebase Storage...');
          try {
            const gameId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9);
            
            // 1. Upload thumbnail
            const thumbRef = storage.ref().child(`thumbnails/${gameId}_${selectedThumbnailFile.name}`);
            const thumbSnapshot = await thumbRef.put(selectedThumbnailFile);
            const thumbUrl = await thumbSnapshot.ref.getDownloadURL();

            // 2. Determine ZIP or single HTML and upload game build
            let entryPath = '';
            let zipUrl = '';

            if (selectedGameFile.name.toLowerCase().endsWith('.zip')) {
              showProgressSpinner(true, 'Analyzing game ZIP archive...');
              const zip = await JSZip.loadAsync(selectedGameFile);
              const htmlFiles = Object.keys(zip.files).filter(name => !zip.files[name].dir && /\.html?$/i.test(name));
              if (htmlFiles.length === 0) {
                throw new Error('No index.html or HTML file found in ZIP package.');
              }
              const indexMatch = htmlFiles.find(name => name.toLowerCase().endsWith('index.html') || name.toLowerCase() === 'index.html');
              const entryFile = indexMatch || htmlFiles[0];
              entryPath = `/stored-games/${gameId}/${entryFile}`;

              showProgressSpinner(true, 'Uploading game ZIP archive (this can take a moment)...');
              const gameRef = storage.ref().child(`games/${gameId}.zip`);
              const uploadTask = gameRef.put(selectedGameFile);
              
              await new Promise((resolveUpload, rejectUpload) => {
                uploadTask.on('state_changed', 
                  (snapshot) => {
                    const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                    progressBarFill.style.width = `${percent}%`;
                    loadingMessage.innerText = `Uploading game files: ${percent}%`;
                  }, 
                  (err) => rejectUpload(err), 
                  () => resolveUpload()
                );
              });
              
              zipUrl = await gameRef.getDownloadURL();
            } else {
              showProgressSpinner(true, 'Uploading standalone HTML file...');
              const gameRef = storage.ref().child(`games/${gameId}.html`);
              const uploadTask = gameRef.put(selectedGameFile);
              
              await new Promise((resolveUpload, rejectUpload) => {
                uploadTask.on('state_changed', 
                  (snapshot) => {
                    const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                    progressBarFill.style.width = `${percent}%`;
                    loadingMessage.innerText = `Uploading game files: ${percent}%`;
                  }, 
                  (err) => rejectUpload(err), 
                  () => resolveUpload()
                );
              });
              
              entryPath = await gameRef.getDownloadURL();
            }

            // 3. Save game record to Firestore
            showProgressSpinner(true, 'Publishing game metadata...');
            const newGame = {
              id: gameId,
              title,
              author,
              category,
              description,
              instructions,
              thumbnailUrl: thumbUrl,
              entryPath: entryPath,
              zipUrl: zipUrl,
              createdAt: new Date().toISOString(),
              plays: 0,
              likes: 0,
              comments: []
            };

            await db.collection('games').doc(gameId).set(newGame);

            showProgressSpinner(false);
            alert(`Awesome! "${newGame.title}" has been successfully published.`);
            window.location.hash = '#home';
          } catch (error) {
            showProgressSpinner(false);
            console.error('Firebase Upload Error:', error);
            alert('Upload failed: ' + error.message);
          }
          return;
        }

        showProgressSpinner(true, 'Processing game files locally...');
        try {
          const gameId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9);
          
          // 1. Save thumbnail Blob directly to IndexedDB
          const thumbMime = selectedThumbnailFile.type || 'image/png';
          const thumbPath = `/stored-games/${gameId}/thumbnail`;
          await storeFile(thumbPath, selectedThumbnailFile, thumbMime);
          const thumbnailUrl = thumbPath;

          // 2. Process game build (unzip or single HTML)
          let entryPath = '';
          const isZip = selectedGameFile.name.toLowerCase().endsWith('.zip');

          if (isZip) {
            showProgressSpinner(true, 'Extracting game package...');
            const zip = await JSZip.loadAsync(selectedGameFile);
            
            // Count total files
            const fileNames = Object.keys(zip.files).filter(name => !zip.files[name].dir);
            const totalFiles = fileNames.length;
            
            if (totalFiles === 0) {
              throw new Error('No files found in ZIP archive.');
            }

            // Find index.html or first HTML file
            const htmlFiles = fileNames.filter(name => /\.html?$/i.test(name));
            if (htmlFiles.length === 0) {
              throw new Error('No HTML entry file (like index.html) found in ZIP package.');
            }
            const indexMatch = htmlFiles.find(name => name.toLowerCase().endsWith('index.html') || name.toLowerCase() === 'index.html');
            const entryFile = indexMatch || htmlFiles[0];
            entryPath = `/stored-games/${gameId}/${entryFile}`;

            // Save each file in IndexedDB
            let processedFiles = 0;
            for (const name of fileNames) {
              const file = zip.files[name];
              const arrayBuffer = await file.async('arraybuffer');
              const mimeType = getMimeType(name);
              const fileBlob = new Blob([arrayBuffer], { type: mimeType });
              
              const virtualPath = `/stored-games/${gameId}/${name}`;
              await storeFile(virtualPath, fileBlob, mimeType);

              processedFiles++;
              const percent = Math.round((processedFiles / totalFiles) * 100);
              progressBarFill.style.width = `${percent}%`;
              loadingMessage.innerText = `Caching assets locally: ${percent}%`;
            }
          } else {
            // Standalone HTML file
            showProgressSpinner(true, 'Caching HTML game...');
            const htmlMime = 'text/html';
            entryPath = `/stored-games/${gameId}/index.html`;
            await storeFile(entryPath, selectedGameFile, htmlMime);
          }

          // 3. Save game record to local storage
          const localGames = JSON.parse(localStorage.getItem('gamenexus_catalog')) || [];
          const newGame = {
            id: gameId,
            title,
            author,
            category,
            description,
            instructions,
            thumbnailUrl: thumbnailUrl,
            entryPath: entryPath,
            createdAt: new Date().toISOString(),
            plays: 0,
            likes: 0,
            comments: []
          };
          
          localGames.push(newGame);
          localStorage.setItem('gamenexus_catalog', JSON.stringify(localGames));
          
          showProgressSpinner(false);
          alert(`Awesome! "${newGame.title}" has been successfully published locally.`);
          window.location.hash = '#home';
        } catch (error) {
          showProgressSpinner(false);
          console.error('Serverless Local Upload Error:', error);
          alert('Upload failed: ' + error.message);
        }
        return;
      }

      const formData = new FormData();
      formData.append('title', title);
      formData.append('author', author);
      formData.append('category', category);
      formData.append('description', description);
      formData.append('instructions', instructions);
      formData.append('gameFile', selectedGameFile);
      formData.append('thumbnail', selectedThumbnailFile);

      // Perform AJAX Upload with Progress Tracker
      showProgressSpinner(true, 'Extracting & processing game archives...');
      
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', apiBaseUrl + '/api/games', true);

        // Upload progress callback
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = Math.round((event.loaded / event.total) * 100);
            progressBarFill.style.width = `${percentComplete}%`;
            loadingMessage.innerText = `Uploading game files: ${percentComplete}%`;
          }
        };

        xhr.onload = function () {
          showProgressSpinner(false);
          if (xhr.status === 201) {
            const newGame = JSON.parse(xhr.responseText);
            alert(`Awesome! "${newGame.title}" has been successfully published.`);
            window.location.hash = '#home';
          } else {
            let errMsg = 'Failed to upload game files.';
            try {
              const res = JSON.parse(xhr.responseText);
              errMsg = res.error || errMsg;
            } catch (e) {}
            alert(errMsg);
          }
        };

        xhr.onerror = function () {
          showProgressSpinner(false);
          alert('Upload failed due to connection error.');
        };

        xhr.send(formData);
      } catch (err) {
        showProgressSpinner(false);
        console.error('Upload catch block:', err);
      }
    };
  }

  function handleFileSelection(file, type) {
    if (!file) return;

    if (type === 'game') {
      const lowerName = file.name.toLowerCase();
      const isZip = lowerName.endsWith('.zip');
      const isHtml = lowerName.endsWith('.html') || lowerName.endsWith('.htm');
      
      if (!isZip && !isHtml) {
        alert('Invalid file format. Please upload a ZIP archive or a standalone .html file.');
        return;
      }
      
      selectedGameFile = file;
      document.getElementById('file-name-preview').innerText = `${file.name} (${formatBytes(file.size)})`;
    } 
    else if (type === 'thumb') {
      if (!file.type.startsWith('image/')) {
        alert('Invalid thumbnail file. Please upload an image file (PNG/JPG).');
        return;
      }

      selectedThumbnailFile = file;
      
      // Render file preview image
      const reader = new FileReader();
      reader.onload = (e) => {
        const previewImg = document.getElementById('thumb-preview-img');
        const container = document.getElementById('thumb-preview-container');
        
        previewImg.src = e.target.result;
        container.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    }
  }

  function setupDragDropZone(zone, onSelect) {
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('dragover');
    });

    zone.addEventListener('dragleave', () => {
      zone.classList.remove('dragover');
    });

    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        onSelect(e.dataTransfer.files[0]);
      }
    });
  }

  function showProgressSpinner(show, message = 'Loading...') {
    if (show) {
      progressBarFill.style.width = '0%';
      loadingMessage.innerText = message;
      loadingOverlay.classList.add('active');
    } else {
      loadingOverlay.classList.remove('active');
    }
  }

  // --- Developer Dashboard Workspace ---
  async function loadDashboard() {
    const tableBody = document.getElementById('dashboard-table-body');
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 2rem; color: var(--text-dark);">
          <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
          <div>Loading uploads...</div>
        </td>
      </tr>
    `;

    try {
      const gamesList = await apiCall('/api/games');
      
      tableBody.innerHTML = '';

      if (gamesList.length === 0) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; padding: 3rem 1rem; color: var(--text-dark);">
              <p>No games uploaded yet. Start publishing to see your catalog here!</p>
            </td>
          </tr>
        `;
        return;
      }

      gamesList.forEach(game => {
        const tr = document.createElement('tr');
        
        // Hide delete action for preloaded games
        const isPreloaded = game.entryPath.startsWith('/preloaded/');
        const actionsHtml = isPreloaded 
          ? `<span style="font-size:0.8rem; color: var(--text-dark);">System Preloaded</span>`
          : `<button class="btn btn-danger btn-delete-game" data-id="${game.id}" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;">
               <i class="fa-solid fa-trash-can"></i> Delete
             </button>`;

        tr.innerHTML = `
          <td>
            <div class="table-game-info">
              <img src="${game.thumbnailUrl}" class="table-game-thumb" alt="${game.title}">
              <div>
                <div class="table-game-title">${game.title}</div>
                <div style="font-size:0.75rem; color: var(--text-dark);">by ${game.author}</div>
              </div>
            </div>
          </td>
          <td><span class="card-category" style="position:static; padding: 0.2rem 0.5rem;">${game.category}</span></td>
          <td><strong>${game.plays}</strong></td>
          <td><span style="color:var(--accent-pink);">${game.likes}</span></td>
          <td>${game.comments ? game.comments.length : 0}</td>
          <td class="table-actions">${actionsHtml}</td>
        `;

        tableBody.appendChild(tr);
      });

      // Bind delete handlers
      document.querySelectorAll('.btn-delete-game').forEach(btn => {
        btn.onclick = async (e) => {
          const gameId = e.currentTarget.getAttribute('data-id');
          const row = e.currentTarget.closest('tr');
          const title = row.querySelector('.table-game-title').innerText;

          if (confirm(`Are you absolutely sure you want to permanently delete "${title}"? This cannot be undone.`)) {
            showProgressSpinner(true, 'Removing game builds...');
            try {
              const res = await apiCall(`/api/games/${gameId}`, { method: 'DELETE' });
              showProgressSpinner(false);
              if (res.success) {
                alert(`"${title}" has been successfully deleted.`);
                loadDashboard(); // Refresh table list
              }
            } catch (err) {
              showProgressSpinner(false);
              console.error('Failed to delete game:', err);
            }
          }
        };
      });

    } catch (err) {
      console.error('Dashboard load failed:', err);
    }
  }

  // --- Utilities ---
  function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }
});

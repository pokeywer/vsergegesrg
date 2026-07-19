/**
 * VeloStream - Live Real-world TMDB & Scraper Pipeline Engine
 */

// TMDB Dynamic API configurations
const TMDB_KEY = "15d1a227d82253cf17b3d1b1c2350c8b"; 
const BASE_URL = "https://api.themoviedb.org/3";
const POSTER_URI = "https://image.tmdb.org/t/p/w500";
const BACKDROP_URI = "https://image.tmdb.org/t/p/original";

// Streaming Server Embed Generators (Ad-block friendly secure scrapers)
const movieServers = {
    "vidsrc-to": (id, s = 1, e = 1, isTv) => {
        return isTv 
            ? `https://vidsrc.to/embed/tv/${id}/${s}/${e}`
            : `https://vidsrc.to/embed/movie/${id}`;
    },
    "vidsrc-me": (id, s = 1, e = 1, isTv) => {
        return isTv 
            ? `https://vidsrc.me/embed/tv?tmdb=${id}&sea=${s}&epi=${e}`
            : `https://vidsrc.me/embed/movie?tmdb=${id}`;
    },
    "embed-su": (id, s = 1, e = 1, isTv) => {
        return isTv 
            ? `https://embed.su/embed/tv/${id}/${s}/${e}`
            : `https://embed.su/embed/movie/${id}`;
    },
    "smashy": (id, s = 1, e = 1, isTv) => {
        return isTv 
            ? `https://embed.smashystream.com/playere.php?tmdb=${id}&season=${s}&episode=${e}`
            : `https://embed.smashystream.com/playere.php?tmdb=${id}`;
    }
};

// Application Global States
let activeTab = "trending"; // trending, movies, anime, watchlist
let activeGenre = "all";
let currentSearchQuery = "";
let currentServer = "vidsrc-to";
let selectedItem = null; // Currently chosen video object
let selectedSeasonNum = 1;
let selectedEpisodeNum = 1;

// User Watchlist local storage tracking list (Changed prefix to avoid conflicts)
let watchlist = JSON.parse(localStorage.getItem('velostream_live_watchlist')) || [];

// Element mappings
const catalogGrid = document.getElementById('catalog-grid');
const globalSearch = document.getElementById('global-search');
const searchTriggerBtn = document.getElementById('search-trigger-btn');
const genreSelect = document.getElementById('genre-select');
const catalogHeader = document.getElementById('catalog-header');
const navLinks = document.querySelectorAll('.nav-link');
const logoHome = document.getElementById('logo-home');
const watchlistBadge = document.getElementById('watchlist-badge');

// Showcase nodes
const heroTitle = document.getElementById('hero-title');
const heroOverview = document.getElementById('hero-overview');
const heroRating = document.getElementById('hero-rating');
const heroYear = document.getElementById('hero-year');
const heroMediaType = document.getElementById('hero-media-type');
const heroShowcase = document.getElementById('hero-showcase');
const heroPlay = document.getElementById('hero-play');
const heroWatchlist = document.getElementById('hero-watchlist');

// Cinema Window Nodes
const cinemaModal = document.getElementById('cinema-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const streamIframe = document.getElementById('stream-iframe');
const videoStreamTitle = document.getElementById('video-stream-title');
const serverItems = document.querySelectorAll('.server-item');

// Episodes Panel Elements
const episodesPanel = document.getElementById('episodes-panel');
const seasonSelector = document.getElementById('season-selector');
const episodesGrid = document.getElementById('episodes-grid');

// Details Panel inside Cinema window
const metaPoster = document.getElementById('meta-poster');
const metaTitle = document.getElementById('meta-title');
const metaRating = document.getElementById('meta-rating');
const metaYear = document.getElementById('meta-year');
const metaType = document.getElementById('meta-type');
const metaDesc = document.getElementById('meta-desc');
const metaWatchlistBtn = document.getElementById('meta-watchlist-btn');

// Initial Setup
document.addEventListener('DOMContentLoaded', () => {
    loadSpotlight();
    fetchLibrary();
    updateWatchlistBadgeUI();
    setupActions();
});

// Load spotlight content from top-trending TMDB index
async function loadSpotlight() {
    try {
        const response = await fetch(`${BASE_URL}/trending/all/week?api_key=${TMDB_KEY}`);
        const data = await response.json();
        const results = data.results.filter(x => x.backdrop_path && (x.title || x.name));
        
        const spotlightItem = results[0];
        if (spotlightItem) {
            const titleStr = spotlightItem.title || spotlightItem.name;
            const isTv = spotlightItem.media_type === "tv";
            const yearStr = (spotlightItem.release_date || spotlightItem.first_air_date || "2024").slice(0, 4);

            heroTitle.innerText = titleStr;
            heroOverview.innerText = spotlightItem.overview ? spotlightItem.overview.slice(0, 180) + "..." : "No synopsis details recorded.";
            heroRating.innerText = spotlightItem.vote_average ? spotlightItem.vote_average.toFixed(1) : "8.4";
            heroYear.innerText = yearStr;
            heroMediaType.innerText = spotlightItem.media_type.toUpperCase();
            
            if (spotlightItem.backdrop_path) {
                heroShowcase.style.backgroundImage = `linear-gradient(to right, #05060bf2 35%, #05060b80 70%, #05060bfa 100%), url(${BACKDROP_URI + spotlightItem.backdrop_path})`;
            }

            // Spotlight Button actions
            heroPlay.onclick = () => launchStreamingCinema(spotlightItem.id, isTv, titleStr, spotlightItem);
            
            updateFavStatusButton(heroWatchlist, spotlightItem.id);
            heroWatchlist.onclick = () => {
                toggleFavorite(spotlightItem);
                updateFavStatusButton(heroWatchlist, spotlightItem.id);
            };
        }
    } catch (e) {
        console.error("Spotlight loading failure: ", e);
    }
}

// Global Library Indexing fetch engine
async function fetchLibrary() {
    renderLoadingSkeletons();
    let queryUrl = "";

    // Adjust query filters depending on tabs selection
    if (currentSearchQuery) {
        queryUrl = `${BASE_URL}/search/multi?api_key=${TMDB_KEY}&query=${encodeURIComponent(currentSearchQuery)}`;
        catalogHeader.innerText = `Search Results: "${currentSearchQuery}"`;
    } else {
        switch (activeTab) {
            case "trending":
                queryUrl = `${BASE_URL}/trending/all/day?api_key=${TMDB_KEY}`;
                catalogHeader.innerText = "Trending Releases";
                break;
            case "movies":
                queryUrl = `${BASE_URL}/discover/movie?api_key=${TMDB_KEY}&sort_by=popularity.desc`;
                catalogHeader.innerText = "Popular Movies";
                break;
            case "anime":
                // Animation category mapping + JA language origins
                queryUrl = `${BASE_URL}/discover/tv?api_key=${TMDB_KEY}&with_genres=16&with_original_language=ja&sort_by=popularity.desc`;
                catalogHeader.innerText = "Anime Series Library";
                break;
            case "watchlist":
                catalogHeader.innerText = "My Saved Watchlist";
                renderLocalWatchlist();
                return;
        }
    }

    // Apply active genres filter if selected and not inside static watchlist
    if (activeGenre !== "all" && !currentSearchQuery && activeTab !== "watchlist") {
        queryUrl += `&with_genres=${activeGenre}`;
    }

    try {
        const res = await fetch(queryUrl);
        const data = await res.json();
        
        if (data.results && data.results.length > 0) {
            renderMediaGrid(data.results);
        } else {
            renderEmptyView();
        }
    } catch (e) {
        console.error("API Fetch error: ", e);
        renderEmptyView();
    }
}

// Populate Grid DOM element
function renderMediaGrid(items) {
    catalogGrid.innerHTML = "";
    
    // Filter items with no image assets
    const filtered = items.filter(x => x.poster_path);

    if (filtered.length === 0) {
        renderEmptyView();
        return;
    }

    filtered.forEach(item => {
        const isTv = item.media_type === "tv" || !item.release_date;
        const titleStr = item.title || item.name;
        const yearStr = (item.release_date || item.first_air_date || "2024").slice(0, 4);
        const typeStr = isTv ? "TV/Anime" : "Movie";
        const score = item.vote_average ? item.vote_average.toFixed(1) : "7.5";

        const card = document.createElement('div');
        card.className = "card";
        card.innerHTML = `
            <div class="card-image-box">
                <img src="${POSTER_URI + item.poster_path}" alt="${titleStr}" loading="lazy">
                <span class="card-type-badge">${typeStr}</span>
                <span class="card-rating-badge"><i class="fa-solid fa-star"></i> ${score}</span>
            </div>
            <div class="card-details">
                <h3 class="card-title">${titleStr}</h3>
                <div class="card-year-meta">${yearStr}</div>
            </div>
        `;

        card.addEventListener('click', () => launchStreamingCinema(item.id, isTv, titleStr, item));
        catalogGrid.appendChild(card);
    });
}

// Render dynamic placeholder cards
function renderLoadingSkeletons() {
    catalogGrid.innerHTML = Array(12).fill('<div class="skeleton-card"></div>').join('');
}

function renderEmptyView() {
    catalogGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; color: var(--text-gray);">
            <i class="fa-solid fa-hourglass-empty" style="font-size: 50px; color: var(--primary); margin-bottom: 20px;"></i>
            <h3>No Results Discovered</h3>
            <p>Try searching another title or select a different category.</p>
        </div>
    `;
}

// Local storage watchlist mapping
function renderLocalWatchlist() {
    if (watchlist.length === 0) {
        catalogGrid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; color: var(--text-gray);">
                <i class="fa-solid fa-heart-broken" style="font-size: 50px; color: var(--primary); margin-bottom: 20px;"></i>
                <h3>Watchlist is Empty</h3>
                <p>Add titles from the homepage or catalog to track your favorite content.</p>
            </div>
        `;
        return;
    }
    renderMediaGrid(watchlist);
}

function toggleFavorite(item) {
    const isAdded = watchlist.some(w => w.id === item.id);
    if (isAdded) {
        watchlist = watchlist.filter(w => w.id !== item.id);
    } else {
        watchlist.push(item);
    }
    localStorage.setItem('velostream_live_watchlist', JSON.stringify(watchlist));
    updateWatchlistBadgeUI();
    if (activeTab === "watchlist") {
        renderLocalWatchlist();
    }
}

function updateWatchlistBadgeUI() {
    watchlistBadge.innerText = watchlist.length;
}

function updateFavStatusButton(element, id) {
    const isSaved = watchlist.some(w => w.id === id);
    if (isSaved) {
        element.innerHTML = `<i class="fa-solid fa-check"></i> Added Watchlist`;
        element.style.borderColor = "var(--primary)";
        element.style.color = "#000";
        element.style.background = "var(--primary)";
    } else {
        element.innerHTML = `<i class="fa-solid fa-plus"></i> Add Watchlist`;
        element.style.borderColor = "var(--border)";
        element.style.color = "var(--text-white)";
        element.style.background = "var(--surface-light)";
    }
}

// Open active Streaming frame interface
async function launchStreamingCinema(id, isTv, title, mediaItem) {
    selectedItem = mediaItem;
    selectedSeasonNum = 1;
    selectedEpisodeNum = 1;
    currentServer = "vidsrc-to"; // Default premium scraper

    // Details sidebar binding
    metaPoster.src = mediaItem.poster_path ? (POSTER_URI + mediaItem.poster_path) : "https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=400";
    metaTitle.innerText = title;
    metaRating.innerHTML = `<i class="fa-solid fa-star"></i> ${mediaItem.vote_average ? mediaItem.vote_average.toFixed(1) : "8.2"}`;
    metaYear.innerText = (mediaItem.release_date || mediaItem.first_air_date || "2024").slice(0, 4);
    metaType.innerText = isTv ? "TV / ANIME" : "MOVIE";
    metaDesc.innerText = mediaItem.overview || "Synopsis details missing.";

    // Track Watchlist interactions inside video panel
    updateFavStatusButton(metaWatchlistBtn, mediaItem.id);
    metaWatchlistBtn.onclick = () => {
        toggleFavorite(mediaItem);
        updateFavStatusButton(metaWatchlistBtn, mediaItem.id);
        updateFavStatusButton(heroWatchlist, mediaItem.id);
    };

    // Load active video link inside player
    loadServerStreamEmbed(id, 1, 1, isTv);

    // Dynamic Seasons dropdown + Episodes indexing pipeline
    if (isTv) {
        episodesPanel.style.display = "block";
        await fetchTvSeasonsInfo(id);
    } else {
        episodesPanel.style.display = "none";
    }

    // Adjust highlighted buttons
    serverItems.forEach(item => {
        if (item.getAttribute('data-srv') === currentServer) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    cinemaModal.classList.add('active');
    document.body.style.overflow = "hidden"; // Prevent body scroll while streaming
}

// Fetch total seasons dynamically using TV index
async function fetchTvSeasonsInfo(tvId) {
    try {
        const res = await fetch(`${BASE_URL}/tv/${tvId}?api_key=${TMDB_KEY}`);
        const tvData = await res.json();
        
        seasonSelector.innerHTML = "";
        
        if (tvData.seasons && tvData.seasons.length > 0) {
            tvData.seasons.forEach(s => {
                if (s.season_number > 0) { 
                    const opt = document.createElement('option');
                    opt.value = s.season_number;
                    opt.innerText = `Season ${s.season_number}`;
                    seasonSelector.appendChild(opt);
                }
            });
            
            await buildEpisodesDirectories(tvId, 1);
        } else {
            fallbackEpisodesUI();
        }

        // Dropdown selection trigger
        seasonSelector.onchange = async (e) => {
            selectedSeasonNum = parseInt(e.target.value);
            selectedEpisodeNum = 1;
            await buildEpisodesDirectories(tvId, selectedSeasonNum);
            loadServerStreamEmbed(tvId, selectedSeasonNum, 1, true);
        };

    } catch (e) {
        console.error("Season details fetching failure: ", e);
        fallbackEpisodesUI();
    }
}

// Populate episodes based on season index
async function buildEpisodesDirectories(tvId, seasonNum) {
    episodesGrid.innerHTML = `<span style="color:var(--text-gray); font-size:12px; grid-column:1/-1;">Indexing episodes...</span>`;
    
    try {
        const res = await fetch(`${BASE_URL}/tv/${tvId}/season/${seasonNum}?api_key=${TMDB_KEY}`);
        const data = await res.json();

        episodesGrid.innerHTML = "";
        if (data.episodes && data.episodes.length > 0) {
            data.episodes.forEach(ep => {
                const epBtn = document.createElement('button');
                epBtn.className = `episode-btn ${ep.episode_number === selectedEpisodeNum ? 'active' : ''}`;
                epBtn.innerText = ep.episode_number;
                
                epBtn.onclick = () => {
                    document.querySelectorAll('.episode-btn').forEach(b => b.classList.remove('active'));
                    epBtn.classList.add('active');
                    selectedEpisodeNum = ep.episode_number;
                    loadServerStreamEmbed(tvId, seasonNum, selectedEpisodeNum, true);
                };
                episodesGrid.appendChild(epBtn);
            });
        } else {
            fallbackEpisodesUI();
        }
    } catch (e) {
        fallbackEpisodesUI();
    }
}

// Fallback grid in case TV details fail
function fallbackEpisodesUI() {
    episodesGrid.innerHTML = "";
    for (let i = 1; i <= 24; i++) {
        const epBtn = document.createElement('button');
        epBtn.className = `episode-btn ${i === 1 ? 'active' : ''}`;
        epBtn.innerText = i;
        epBtn.onclick = () => {
            document.querySelectorAll('.episode-btn').forEach(b => b.classList.remove('active'));
            epBtn.classList.add('active');
            selectedEpisodeNum = i;
            loadServerStreamEmbed(selectedItem.id, selectedSeasonNum, selectedEpisodeNum, true);
        };
        episodesGrid.appendChild(epBtn);
    }
}

// Formulate complete iframe gateway target and run play sequence
function loadServerStreamEmbed(id, season = 1, episode = 1, isTv) {
    const titleStr = selectedItem ? (selectedItem.title || selectedItem.name) : "Live Stream";
    videoStreamTitle.innerText = isTv ? `${titleStr} - Season ${season} Episode ${episode}` : titleStr;

    const streamTargetUrl = movieServers[currentServer](id, season, episode, isTv);
    streamIframe.src = streamTargetUrl;
}

// Event hooks setup
function setupActions() {
    // Close modal trigger
    closeModalBtn.onclick = () => {
        cinemaModal.classList.remove('active');
        streamIframe.src = ""; // Flush memory immediately
        document.body.style.overflow = "auto";
    };

    // Close on background click
    window.onclick = (e) => {
        if (e.target === cinemaModal) {
            closeModalBtn.onclick();
        }
    };

    // Global navigation tabs switch
    navLinks.forEach(link => {
        link.onclick = (e) => {
            e.preventDefault();
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            activeTab = link.getAttribute('data-type');
            currentSearchQuery = "";
            globalSearch.value = "";
            activeGenre = "all";
            genreSelect.value = "all";

            fetchLibrary();
        };
    });

    logoHome.onclick = () => {
        document.querySelector('[data-type="trending"]').click();
    };

    genreSelect.onchange = (e) => {
        activeGenre = e.target.value;
        fetchLibrary();
    };

    // Dynamic Multi-Server configuration shifts
    serverItems.forEach(btn => {
        btn.onclick = () => {
            serverItems.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentServer = btn.getAttribute('data-srv');
            
            if (selectedItem) {
                const isTv = selectedItem.media_type === "tv" || !selectedItem.release_date;
                loadServerStreamEmbed(selectedItem.id, selectedSeasonNum, selectedEpisodeNum, isTv);
            }
        };
    });

    // Handle Active Database Search queries
    searchTriggerBtn.onclick = () => runDatabaseSearch();
    globalSearch.onkeyup = (e) => {
        if (e.key === "Enter") {
            runDatabaseSearch();
        }
    };
}

function runDatabaseSearch() {
    const queryVal = globalSearch.value.trim();
    if (queryVal.length > 1) {
        currentSearchQuery = queryVal;
        
        // Remove active highlights on navigation links to direct search focus
        navLinks.forEach(l => l.classList.remove('active'));
        fetchLibrary();
    }
}

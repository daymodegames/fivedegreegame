import { useState, useEffect } from "react";
import "./App.css";
import "./challenge.css";

const API_KEY = import.meta.env.VITE_TMDB_CONNECTION;
const BASE_URL = "https://api.themoviedb.org/3";
const IMG_URL = "https://image.tmdb.org/t/p/w300";

// Daily puzzle — swap these out each day
const DAILY_PUZZLE = {
  movieA: { id: 238, title: "The Godfather" },
  movieB: { id: 99861, title: "Avengers: Age of Ultron" },
  maxHops: 10,
  gate: null,
};

// Challenge mode — A --> GATE --> C
const CHALLENGE_PUZZLE = {
  movieA: { id: 120, title: "The Lord of the Rings: The Fellowship of the Ring" },
  gate: { id: 10137, title: "Stuart Little" },
  movieB: { id: 671, title: "Harry Potter and the Philosopher's Stone" },
  maxHops: 15,
};

const MODES = {
  daily: { key: "daily", label: "Daily", puzzle: DAILY_PUZZLE },
  challenge: { key: "challenge", label: "Challenge", puzzle: CHALLENGE_PUZZLE },
};

async function fetchMovieCredits(movieId) {
  const res = await fetch(
    `${BASE_URL}/movie/${movieId}/credits?api_key=${API_KEY}`
  );
  const data = await res.json();
  return data.cast.slice(0, 20); // top 20 cast members
}

async function fetchActorMovies(actorId) {
  const res = await fetch(
    `${BASE_URL}/person/${actorId}/movie_credits?api_key=${API_KEY}`
  );
  const data = await res.json();
  return data.cast
    .filter((m) => m.poster_path)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 20); // top 20 movies
}

async function fetchMoviePoster(movieId) {
  const res = await fetch(`${BASE_URL}/movie/${movieId}?api_key=${API_KEY}`);
  const data = await res.json();
  return data.poster_path;
}

export default function App() {
  const [screen, setScreen] = useState("title"); // title | game | win | lose
  const [mode, setMode] = useState("daily"); // daily | challenge
  const [posterA, setPosterA] = useState(null);
  const [posterB, setPosterB] = useState(null);
  const [posterGate, setPosterGate] = useState(null);

  const [currentMovieId, setCurrentMovieId] = useState(null);
  const [currentMovieTitle, setCurrentMovieTitle] = useState("");
  const [cast, setCast] = useState([]);
  const [actorMovies, setActorMovies] = useState([]);
  const [selectedActor, setSelectedActor] = useState(null);

  const [hops, setHops] = useState(0);
  const [chain, setChain] = useState([]); // [{type: 'movie'|'actor', label}]
  const [usedMovieIds, setUsedMovieIds] = useState(new Set());
  const [usedActorIds, setUsedActorIds] = useState(new Set());

  const [gateHit, setGateHit] = useState(false);
  const [toast, setToast] = useState(null);

  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("cast"); // cast | movies

  const puzzle = MODES[mode].puzzle;
  const isChallenge = Boolean(puzzle.gate);
  const maxHops = puzzle.maxHops;

  useEffect(() => {
    // Preload posters for title screen (current mode)
    fetchMoviePoster(puzzle.movieA.id).then(setPosterA);
    fetchMoviePoster(puzzle.movieB.id).then(setPosterB);
    setPosterGate(null);
    if (puzzle.gate) fetchMoviePoster(puzzle.gate.id).then(setPosterGate);
  }, [mode]);

  function flashToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function startGame() {
    setLoading(true);
    const credits = await fetchMovieCredits(puzzle.movieA.id);
    setCast(credits);
    setCurrentMovieId(puzzle.movieA.id);
    setCurrentMovieTitle(puzzle.movieA.title);
    setUsedMovieIds(new Set([puzzle.movieA.id]));
    setChain([{ type: "movie", label: puzzle.movieA.title }]);
    setHops(0);
    setGateHit(false);
    setToast(null);
    setView("cast");
    setSelectedActor(null);
    setActorMovies([]);
    setLoading(false);
    setScreen("game");
  }

  async function pickActor(actor) {
    if (usedActorIds.has(actor.id)) return;
    setLoading(true);
    setSelectedActor(actor);
    const movies = await fetchActorMovies(actor.id);
    setActorMovies(movies);
    setUsedActorIds((prev) => new Set([...prev, actor.id]));
    setChain((prev) => [...prev, { type: "actor", label: actor.name }]);
    setView("movies");
    setLoading(false);
  }

  async function pickMovie(movie) {
    if (usedMovieIds.has(movie.id)) return;

    const newHops = hops + 1;
    setHops(newHops);
    setUsedMovieIds((prev) => new Set([...prev, movie.id]));
    setChain((prev) => [...prev, { type: "movie", label: movie.title }]);

    // Challenge: gate cleared?
    if (isChallenge && movie.id === puzzle.gate.id) {
      setGateHit(true);
      flashToast("Gate cleared! Now head to the target.");
    }

    // Win condition (Challenge requires the gate to be hit first)
    if (movie.id === puzzle.movieB.id) {
      if (isChallenge && !gateHit && movie.id !== puzzle.gate.id) {
        flashToast(
          `Not so fast! You must pass through ${puzzle.gate.title} first.`
        );
      } else {
        setScreen("win");
        return;
      }
    }

    // Lose condition
    if (newHops >= maxHops) {
      setScreen("lose");
      return;
    }

    setLoading(true);
    const credits = await fetchMovieCredits(movie.id);
    setCast(credits);
    setCurrentMovieId(movie.id);
    setCurrentMovieTitle(movie.title);
    setSelectedActor(null);
    setActorMovies([]);
    setView("cast");
    setLoading(false);
  }

  function resetGame() {
    setScreen("title");
    setChain([]);
    setHops(0);
    setUsedMovieIds(new Set());
    setUsedActorIds(new Set());
    setSelectedActor(null);
    setCast([]);
    setActorMovies([]);
    setGateHit(false);
    setToast(null);
  }

  // ─── TITLE SCREEN ───────────────────────────────────────────────
  if (screen === "title") {
    return (
      <div className="app title-screen">
        <h1 className="game-title">Five Degrees</h1>
        <p className="subtitle">Find the connection.</p>

        {/* Mode tabs */}
        <div className="mode-tabs">
          {Object.values(MODES).map((m) => (
            <button
              key={m.key}
              className={`mode-tab ${mode === m.key ? "active" : ""}`}
              onClick={() => setMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="movie-pair">
          <div className="movie-card">
            {posterA && (
              <img src={`${IMG_URL}${posterA}`} alt={puzzle.movieA.title} />
            )}
            <span>{puzzle.movieA.title}</span>
          </div>

          <div className="connector-dots">
            {Array.from({ length: isChallenge ? Math.ceil(maxHops / 2) : maxHops }).map((_, i) => (
              <div key={i} className="dot" />
            ))}
          </div>

          {isChallenge && (
            <div className="movie-card gate-card">
              {posterGate && (
                <img src={`${IMG_URL}${posterGate}`} alt={puzzle.gate.title} />
              )}
              <span className="gate-label">GATE</span>
              <span>{puzzle.gate.title}</span>
            </div>
          )}

          <div className="connector-dots">
            {Array.from({ length: isChallenge ? Math.ceil(maxHops / 2) : 0 }).map((_, i) => (
              <div key={i} className="dot" />
            ))}
          </div>

          <div className="movie-card">
            {posterB && (
              <img src={`${IMG_URL}${posterB}`} alt={puzzle.movieB.title} />
            )}
            <span>{puzzle.movieB.title}</span>
          </div>
        </div>

        {isChallenge && (
          <p className="challenge-hint">
            Pass through the gate movie, then reach the target. {maxHops} hops total.
          </p>
        )}

        <button className="start-btn" onClick={startGame}>
          Start
        </button>
      </div>
    );
  }

  // ─── WIN SCREEN ──────────────────────────────────────────────────
  if (screen === "win") {
    return (
      <div className="app result-screen win">
        <h1>You did it!</h1>
        <p className="result-hops">
          Connected in <strong>{hops}</strong> hop{hops !== 1 ? "s" : ""}.
          {isChallenge && " Gate cleared."}
        </p>
        <div className="chain-log">
          {chain.map((step, i) => (
            <div key={i} className={`chain-step ${step.type}`}>
              {step.type === "actor" ? "Person" : "Movie"}: {step.label}
            </div>
          ))}
        </div>
        <button className="start-btn" onClick={resetGame}>Play Again</button>
      </div>
    );
  }

  // ─── LOSE SCREEN ─────────────────────────────────────────────────
  if (screen === "lose") {
    return (
      <div className="app result-screen lose">
        <h1>So close...</h1>
        <p className="result-hops">You used all {maxHops} hops.</p>
        <div className="chain-log">
          {chain.map((step, i) => (
            <div key={i} className={`chain-step ${step.type}`}>
              {step.type === "actor" ? "Person" : "Movie"}: {step.label}
            </div>
          ))}
        </div>
        <button className="start-btn" onClick={resetGame}>Try Again</button>
      </div>
    );
  }

  // ─── GAME SCREEN ─────────────────────────────────────────────────
  return (
    <div className="app game-screen">
      {/* Header */}
      <div className="game-header">
        <div className="target-label">
          <span>Goal:</span>
          <strong>{puzzle.movieB.title}</strong>
          {isChallenge && (
            <span className={`gate-status ${gateHit ? "cleared" : ""}`}>
              {gateHit ? "Gate cleared" : `Gate: ${puzzle.gate.title}`}
            </span>
          )}
        </div>
        <div className="hops-dots">
          {Array.from({ length: maxHops }).map((_, i) => (
            <div key={i} className={`dot ${i < hops ? "used" : ""}`} />
          ))}
        </div>
      </div>

      {/* Current movie */}
      <div className="current-movie">
        <span className="current-label">Now in:</span>
        <strong>{currentMovieTitle}</strong>
      </div>

      {toast && <div className="toast">{toast}</div>}

      {loading && <div className="loading">Loading...</div>}

      {/* Cast list */}
      {!loading && view === "cast" && (
        <div className="list-section">
          <p className="list-hint">Pick an actor to jump through</p>
          <div className="item-list">

            {cast.map((actor) => (
         <button
    key={actor.id}
    className={`item-btn ${usedActorIds.has(actor.id) ? "used" : ""}`}
    onClick={() => pickActor(actor)}
    disabled={usedActorIds.has(actor.id)}
  >
    {actor.profile_path ? (
      <img
        className="actor-photo"
        src={`https://image.tmdb.org/t/p/w185${actor.profile_path}`}
        alt={actor.name}
      />
    ) : (
      <div className="actor-placeholder">
        {actor.name.charAt(0)}
      </div>
    )}
    <div className="item-info">
      <span className="item-name">{actor.name}</span>
      <span className="item-sub">{actor.character}</span>
    </div>
  </button>
            ))}
          </div>
        </div>
      )}

      {/* Movie list */}
      {!loading && view === "movies" && (
        <div className="list-section">
          <p className="list-hint">
            Pick a movie featuring <strong>{selectedActor?.name}</strong>
          </p>
          <div className="item-list">
            {actorMovies.map((movie) => (
                <button
    key={movie.id}
    className={`item-btn ${usedMovieIds.has(movie.id) ? "used" : ""} ${movie.id === puzzle.movieB.id ? "target" : ""} ${isChallenge && movie.id === puzzle.gate.id ? "gate-target" : ""}`}
    onClick={() => pickMovie(movie)}
    disabled={usedMovieIds.has(movie.id)}
  >
    {movie.poster_path ? (
      <img
        className="movie-thumb"
        src={`https://image.tmdb.org/t/p/w92${movie.poster_path}`}
        alt={movie.title}
      />
    ) : (
      <div className="movie-thumb-placeholder">Film</div>
    )}
    <div className="item-info">
      <span className="item-name">{movie.title}</span>
      <span className="item-sub">{movie.release_date?.slice(0, 4)}</span>
    </div>
  </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

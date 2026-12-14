# Tiny Brain

Built by **Zelivon Labs** — a modular, deterministic-first hybrid language engine and autonomous `6.05M`-parameter decoder-only Transformer built from scratch in PyTorch. Designed to run locally on standard CPUs or behind a lightweight FastAPI + static edge architecture with strict printable-ASCII sanitization and zero external API keys required for core operation.

---

## Architecture Overview

Tiny Brain separates factual precision, algorithmic code synthesis, mathematical evaluation, and neural generation into a deterministic-first inference pipeline (`src/inference.py`):

```text
[ Web UI (web/) ]   or   [ Terminal CLI (src/generate.py) ]
         |
         +--> [ Client Autocorrect & Buckets: web/autocorrect.js, web/index.html ]
         |
         v  (POST /generate  |  POST /stream SSE)
[ FastAPI Service: deploy/app.py ]
         |
         v
[ Unified Inference Engine: src/inference.py ]
  |
  +--> 1. Autocorrect & Context Resolver (src/autocorrect.py, src/conversation.py)
  |       Indian-context spelling protection, multi-turn follow-ups, "why?" & "simplify"
  |
  +--> 2. Deterministic Tools (src/math_solver.py)
  |       AST-sandboxed arithmetic, algebraic equation solving, unit conversion
  |
  +--> 3. Live Freshness Gate (_is_live_freshness_request -> Edge RAG)
  |       Routes time-sensitive queries (news, incumbents, weather, FX, versions, papers, URLs)
  |
  +--> 4. Curated Knowledge Base (src/knowledge.py)
  |       21,429 verified Q&A pairs across 121 files (exact + inverted-index TF-IDF + fuzzy)
  |
  +--> 5. Code & Theory Synthesizers (src/synthesizer.py, src/theory.py, src/reasoning.py)
  |       84 algorithmic implementations across 10 languages + 48 theory deep-dives
  |
  +--> 6. Neural Fallback (src/model.py -> checkpoints/best_model.pt)
          6.05M-parameter causal Transformer (off by default unless allow_generated=true)

Edge Live Web Search & RAG Layer (worker.js + worker_lib.js + search_routers.js):
  +--> Zero-API-Key 12-Domain Router (detectSearchDomains):
       Open-Meteo (Weather/AQI) | Frankfurter ECB (Currency) | PyPI/npm/GitHub (Releases)
       arXiv/PubMed (Research) | World Bank (Macro Stats) | Wikipedia + Infoboxes (Incumbents)
       Category RSS (BBC, The Hindu, TOI, NASA, Google News) | SSRF-Safe User URL Reader
```

---

## Model Parameters & Training Configuration

The bundled neural checkpoint (`checkpoints/best_model.pt`) is a character-level autoregressive GPT-style decoder trained strictly from scratch in PyTorch (`src/model.py`, `src/train.py`).

### Architecture Specifications

| Parameter / Component | Value | Notes |
|---|---|---|
| **Unique Parameters** | **`6,053,760`** (`~6.05M`) | Weight-tied token embeddings and LM output head (`best_model.pt` ~`23.1 MB`) |
| **Transformer Layers (`n_layer`)** | `6` | Pre-LayerNorm (`LayerNorm -> Attention/FFN -> Residual`) decoder blocks |
| **Embedding Dimension (`d_model`)** | `288` | Shared across token, positional (`block_size`), and projection layers |
| **Attention Heads (`n_head`)** | `6` | `head_dim = 48`; uses `F.scaled_dot_product_attention(..., is_causal=True)` |
| **Feed-Forward Inner Width** | `1,152` (`4 * d_model`) | Linear -> `GELU` -> Linear -> Dropout |
| **Context Window (`block_size`)** | `128` characters | Maximum autoregressive sequence length |
| **Vocabulary Size (`vocab_size`)** | `100` tokens (`data/vocab.json`) | `<PAD>`, `<UNK>`, `<BOS>`, `<EOS>` + printable ASCII (`src/tokenizer.py`) |

### Training Hyperparameters (`src/train.py`)

| Setting | Default Value | Description |
|---|---|---|
| **Optimizer** | `AdamW` | `weight_decay = 0.1` |
| **Learning Rate Schedule** | `2e-3` peak | Linear warmup (`100` steps) -> cosine decay down to `10%` (`2e-4`) |
| **Batch Size / Train-Val Split** | `32` / `90% - 10%` | `val_fraction = 0.1`, deterministic `seed = 42` |
| **Regularization** | `dropout = 0.15` | Applied in attention, residual, embedding, and FFN paths |
| **Early Stopping** | `patience = 5` | Evaluated every `200` steps across `20` validation batches |
| **Current Checkpoint** | `val_loss = 1.8195` | Saved atomically at step `876` over `7,877,845` corpus chars (`checkpoints/best_model.pt`) |

---

## Knowledge Base (`data/corpus/`)

The knowledge base contains **`21,429` curated, simplified, and verified Q&A pairs** spanning **`121` modular `.txt` files** across **`8` domain categories** (`0` validation errors, `0` retrieval misses).

| Category Directory | Files | Q&A Pairs | Domain Coverage |
|---|---:|---:|---|
| `01_identity_and_general` | `12` | `2,248` | Assistant identity, study & career skills, psychology, philosophy, world/Indian literature, competitive aptitude |
| `02_ai_and_machine_learning` | `11` | `1,819` | Deep learning, Transformers, LLMs, NLP, MLOps, computer vision, data science, cybersecurity |
| `03_algorithms_and_dsa` | `10` | `1,659` | Data structures, GATE CS, dynamic programming, theory of computation, compilers, computer architecture |
| `04_programming_and_software_engineering` | `14` | `1,654` | Python, JS/TS, mobile, testing, SOLID, behavioral engineering, core Mechanical & Civil engineering |
| `05_systems_os_dbms_networks` | `16` | `1,929` | OS, DBMS, computer networks, Linux, cloud/DevOps, distributed systems, ECE/EE/Instrumentation |
| `06_web_apis_and_data` | `9` | `844` | REST, GraphQL, gRPC, full-stack web frameworks, cloud engineering, SQL analytics, database internals |
| `07_mathematics_and_sciences` | `25` | `6,467` | Class 10-12 NCERT Maths/Physics/Chemistry/Biology, B.Sc core sciences, JEE/NEET & MBBS medical sciences |
| `08_india_and_governance` | `24` | `4,809` | UPSC Indian Polity, Constitution, History, Geography, Environment, Sociology, Commerce, Economics, Tax & Law |
| **Total** | **`121`** | **`21,429`** | Validated end-to-end via `scripts/validate_corpus.py` |

### Retrieval, Memory Optimization & Validation (`src/knowledge.py`, `scripts/validate_corpus.py`)
- **Normalization & Aliasing**: Lowercases queries, strips punctuation, maps domain shorthands (e.g., `ml`, `dsa`, `k8s`, `dbms`, `upi`), and normalizes copied math notation (`× -> *`, `− -> -`, superscripts).
- **Inverted-Index TF-IDF & Compact RAM Footprint**: Tokenizes corpus terms with `sys.intern()`, packs sparse document lists into `array("I")` inverted postings, and runs sub-millisecond candidate intersection (`247.6 ms` across `200` ranked lookups). Combined `Engine()` steady working set stays at **`352.7 MB`** (`356.7 MB` peak) with the `6.05M` model + `21,429` KB pairs loaded, fitting cleanly within a `512 MB` container limit.
- **Scoring & Typo Tolerance**: Uses normalized exact match first, then pure-Python TF-IDF (`threshold = 0.5`, `min_coverage = 0.6`), short-query `100%` coverage checks, Damerau-Levenshtein single-edit token repair on `5+` char words, `rapidfuzz` word correction (`FUZZY_WORD_CUTOFF = 82`), and core-question matching (`FUZZY_QUESTION_CUTOFF = 88`).
- **Precomputed Related Index (`web/related.json`)**: `scripts/build_related.py` indexes related follow-up questions (`13,987` of `21,429` entries holding `2+` verified follow-up links, `1,801 KB`).
- **Strict Corpus Validation (`scripts/validate_corpus.py`)**: Enforces printable ASCII only, `1-3` sentences per curated answer, zero duplicate normalized questions across all files, and `100%` exact self-retrieval (`KB.find(q)`).

---

## Synthesizers & Deterministic Tools

- **Math & Unit Solver (`src/math_solver.py`)**: Evaluates arithmetic, percentages, unit conversions, and linear/quadratic equations through a sandboxed AST evaluator (`safe_math_eval`, never raw `eval()`).
- **Multi-Language Code Synthesizer (`src/synthesizer.py`, `src/backup_solutions.py`)**: **`84` algorithmic solution templates** spanning **`10` languages** (`python`, `javascript`, `typescript`, `java`, `cpp`, `c`, `go`, `rust`, `sql`, `bash`), formatted with intuition, time/space complexity, code, and walkthrough.
- **Theory & Causal Explainers (`src/theory.py`, `src/reasoning.py`)**: **`48` core conceptual explainers**, **`30` causal "why" modules**, and **`18` step-by-step algorithm reasoning guides**, plus client/edge file-export formatting helpers (`web/files.js`, `worker_lib.js`).
- **Context-Aware Autocorrect (`src/autocorrect.py`, `web/autocorrect.js`, `worker_lib.js`)**: Repairs everyday typos while protecting domain terms, code, URLs, and Indian proper nouns (states, leaders, countries, institutions), paired with `spellcheck="false"` composer inputs.
- **Response Formatting & Executive Output (`src/formatter.py`, `worker_lib.js`, `web/index.html`)**: Strips robotic openers and trailing `Sources:` footers, protects fenced code blocks, enforces scannable Markdown tables (with CSV / `.xlsx` export), renders clickable inline links, and draws visual **Mermaid flowcharts** strictly on user request (`securityLevel: "strict"`).

---

## Zero-Key Global Web Search & Live RAG (`search_routers.js`, `worker.js`)

Tiny Brains handles real-time global and India queries using **zero external paid API keys** and strict per-domain isolate caching (`SummaryCache`) + `1.8–2.4 s` `AbortController` timeouts:

| Domain (`SEARCH_DOMAINS`) | Free Public Source(s) | Capabilities |
|---|---|---|
| `weather` | Open-Meteo (Geocoding, Forecast, Air Quality) | Live temperature, feels-like, humidity, wind, daily min/max, rain chance, US & European AQI tables |
| `currency` | Frankfurter (European Central Bank rates) | Live FX conversions (supporting `lakhs`, `crores`, `k`, `M`, `B`, `$`, INR, EUR, GBP, etc.) |
| `releases` | PyPI, npm Registry, GitHub Releases, Wikipedia | Latest stable versions and release dates across Python, JS/TS, GitHub repos, and OS/tool pages |
| `research` | arXiv Atom API & PubMed E-utilities | Recent preprints and biomedical/clinical papers with titles, authors, dates, and clickable paper links |
| `stats` | World Bank Open Data API v2 | Macro indicators (population, GDP, GDP growth, inflation, unemployment, literacy, life expectancy) |
| `knowledge_graph` | Wikipedia REST + `rvsection=0` Infobox Wikitext | Extracts current `Incumbent` / `Prime Minister` / `Chief Minister` / `President` / `CEO` records directly |
| `news_*` (`tech`, `science`, `business`, `sports`, `world`) | Google News RSS search + BBC / The Hindu / TOI / NASA RSS | Category-routed real-time headlines with direct clickable article URLs |
| `url` | Direct SSRF-Safe Public Webpage Fetcher | Summarizes user-supplied `http(s)` URLs (HTML title, meta description, sanitized plain snippet) |

---

## Web UI & Conversation Experience (`web/`)

- **Chats & Buckets Sidebar**: Collapsible topic buckets (`Free Chats` allows `5` introductory chats before guiding users into organized buckets), carrying research-chain continuity per topic while allowing clean topic resets.
- **Professional Composer & Output Controls**: Multi-line bottom-aligned input bar (`Enter` to send, `Shift+Enter` for new line), domain-aware thinking states, `Simple mode` toggle, raw-Markdown `Copy`, `Speak`, `Regenerate`, `Download As` (`Markdown`, `PDF`, `Word`, `Excel`), and collapsible code/diagram artifact cards with `.svg` export for requested flowcharts.

---

## API Service & Edge Architecture

### Backend Endpoints (`deploy/app.py`)
- `GET` / `HEAD /ping`: Non-blocking health ping returning fixed `15`-byte `{"status":"ok"}` (`Content-Length: 15`, `Cache-Control: no-store`) immediately on boot while the inference engine initializes in a background daemon thread.
- `GET` / `HEAD /health`: Reports `status`, `model_loaded`, `parameters`, `knowledge_entries`, `trained_at`, and `device`.
- `POST /generate`: Synchronous JSON inference endpoint (`prompt` capped at `1,000` chars; `max_tokens` capped at `400`; request body capped at `256 KB`).
- `POST /stream`: Server-Sent Events (`text/event-stream`) token/chunk streaming endpoint.
- `GET /conversations` (admin-gated via `ADMIN_TOKEN`), `GET /conversations/{session_id}`, `DELETE /conversations/{session_id}`, `POST /conversations/{session_id}/clear`: Session conversation persistence validated against strict `^[A-Za-z0-9_-]{1,64}$` IDs.
- Static Web UI served at `/` from `web/` when present.

### Edge Worker (`worker.js`, `wrangler.jsonc`)
- Serves static assets from `web/`, exposes a compact `< 64`-byte `/keepalive` probe endpoint plus periodic cron keep-alive (`scheduled()`), and handles `/ai-fallback` with CORS origin validation and per-IP rate limiting (`AI_LIMITER`: `15 requests / 60s`).
- Executes parallel zero-key global search fetchers across `12` domains (`search_routers.js`, `worker_lib.js`), grounds model responses with live timestamps/records, enforces strict prompt-injection fencing, and applies output post-processing (`cleanEdgeCompletion`).

### Configuration Environment Variables

| Variable | Default / Purpose | Notes |
|---|---|---|
| `CHECKPOINT_PATH` | `checkpoints/best_model.pt` | Path to trained `.pt` weights |
| `VOCAB_PATH` | `data/vocab.json` | Path to character vocabulary JSON |
| `CORPUS_DIR` | `data/corpus` | Root folder containing domain `.txt` files |
| `ALLOWED_ORIGINS` | Explicit CORS origin allowlist | Comma-separated origins for FastAPI CORS middleware |
| `RATE_LIMIT_PER_MINUTE` | `60` (`0` disables) | Per-client IP request cap |
| `TRUST_PROXY` | `0` | Set `1` only behind a trusted reverse proxy to read `X-Forwarded-For` |
| `ADMIN_TOKEN` | Unset (route disabled -> `403`) | Shared secret required in `X-Admin-Token` to list all sessions |
| `RENDER_PING_URL` | Optional origin override | Target `/ping` URL used by the edge keep-alive worker |

---

## Quickstart

### 1. Environment Setup (Python 3.10+)
```bash
git clone <repository-url>
cd Tiny-Brain

python -m venv venv
# Windows:
venv\Scripts\pip install -r requirements.txt
# Linux / macOS:
# source venv/bin/activate && pip install -r requirements.txt
```

### 2. Run Locally
```bash
# Start FastAPI web UI & API server (http://127.0.0.1:8000)
python -m uvicorn deploy.app:app --host 127.0.0.1 --port 8000

# Or start the interactive terminal CLI shell
python -m src.generate
```

### 3. Corpus Maintenance & Model Training
```bash
# Validate all Q&A pairs (ASCII, sentence bounds 1-3, deduplication, self-retrieval)
python scripts/validate_corpus.py

# Rebuild precomputed follow-up chips in web/related.json
python -m scripts.build_related

# Re-train the 6.05M Transformer checkpoint from scratch
python -m src.train --max_steps 2500 --max_minutes 45
```

### 4. Test Suites
```bash
# Run Python unit, corpus, synthesizer, theory, autocorrect, and API tests
python -m pytest -q

# Run edge worker, global search router, and UI rendering tests (Node.js 18+)
node --test tests/worker_lib.test.mjs tests/search_routers.test.mjs
```

---

## Project Structure

```text
.
├── checkpoints/              # Trained PyTorch weights (best_model.pt, latest_model.pt)
├── data/
│   ├── corpus/               # 8 domain directories, 121 modular .txt files (21,429 Q&A pairs)
│   └── vocab.json            # 100-token printable ASCII character vocabulary
├── deploy/
│   ├── app.py                # FastAPI ASGI service, SecurityMiddleware, non-blocking /ping
│   ├── Dockerfile            # Production CPU container build
│   └── requirements.txt      # Minimal deployment dependencies
├── scripts/
│   ├── build_related.py      # Follow-up question graph builder -> web/related.json
│   ├── import_dataset.py     # External dataset normalization utility
│   ├── ingest_wikipedia.py   # Wikipedia corpus ingestion helper
│   └── validate_corpus.py    # Zero-error ASCII/sentence/uniqueness/retrieval validator
├── src/
│   ├── autocorrect.py        # Domain-safe spelling & Indian-entity query autocorrect
│   ├── backup_solutions.py   # Supplemental algorithmic templates
│   ├── conversation.py       # Context resolution, follow-up tracking, intent rules
│   ├── dataset.py            # Corpus loader and causal sequence batcher
│   ├── formatter.py          # Clean Markdown & output post-processor
│   ├── generate.py           # Interactive CLI REPL
│   ├── inference.py          # Unified deterministic-first Engine dispatcher + freshness bypass
│   ├── knowledge.py          # Pure Python TF-IDF + Damerau/rapidfuzz knowledge retriever
│   ├── math_solver.py        # Sandboxed AST arithmetic/equation/unit solver
│   ├── model.py              # Pure PyTorch Pre-LN causal decoder Transformer
│   ├── reasoning.py          # Step-by-step algorithm walkthroughs
│   ├── synthesizer.py        # Multi-language code template synthesizer (84 topics x 10 langs)
│   ├── theory.py             # Core CS/engineering conceptual & causal explainers
│   ├── tokenizer.py          # ASCII normalization and character tokenizer
│   └── train.py              # AdamW cosine-annealed training loop with atomic checkpoints
├── tests/                    # Automated Python (pytest) and Edge (node --test) suites
├── web/                      # Static chat UI (index.html, theme.css, autocorrect.js, files.js)
├── README.md                 # Architecture & engineering documentation
├── requirements.txt          # Development and training dependencies
├── SECURITY.md               # Security policy and secret-isolation boundaries
├── search_routers.js         # Pure 12-domain live search routers, SSRF guard & XML/HTML parsers
├── worker.js                 # Edge static proxy, global search RAG, rate-limited AI & cron
├── worker_lib.js             # Edge prompt-scoping, category RSS catalog & formatting helpers
└── wrangler.jsonc            # Edge worker configuration, AI/rate-limit bindings & cron triggers
```

---

## Security & SSRF Practices

- **No Secrets in Source**: Zero third-party search API keys, database passwords, account IDs, or personal user data exist in code or configuration; `.gitignore` blocks `.env*`, `.dev.vars`, keys, and secret files.
- **SSRF & Content Boundaries**: User-supplied URLs pass strict validation in `search_routers.js` (normalizing `http` -> `https`, rejecting `localhost`, `.local`/`.internal` domains, credentials, non-standard ports, private/loopback/link-local/CGNAT/reserved IPv4, non-global IPv6, and non-public redirect targets). Fetched external pages are byte-capped and fenced strictly as untrusted data.
- **Request & Render Isolation**: Payloads (`256 KB`), prompts (`1,000` chars), session IDs (`^[A-Za-z0-9_-]{1,64}$`), and admin session listing (`ADMIN_TOKEN`) are enforced alongside defensive headers (`nosniff`, `DENY`, CSP `frame-ancestors 'none'`). Mermaid diagrams execute strictly with `securityLevel: "strict"`.
- See [SECURITY.md](SECURITY.md) for responsible disclosure guidelines.

---

## Scaling & Independence Roadmap

- **Current Capacity Profile**: Static assets scale at Cloudflare Edge; the `512 MB` CPU FastAPI engine handles `~15–30` simultaneous KB/math/code requests at `< 10 ms` per query (`~352.7 MB` steady RAM); Edge AI fallback enforces `15 req / 60s` per IP via `AI_LIMITER`.
- **Planned Next Upgrades**: Smart model tiering (routing simple live formatting to compact `8B`/`3B` models to preserve daily compute quota), deterministic zero-LLM Markdown fallback for fetched live feeds (Weather, FX, News RSS, Releases), edge response caching for popular deterministic queries, and a pluggable inference adapter for optional self-hosted GPU (`vLLM` / `Ollama`) independence.

---

## License

This project is distributed under the **Tiny Brains Source-Available & Evaluation License (v1.0)**. See [LICENSE](LICENSE) for complete terms.

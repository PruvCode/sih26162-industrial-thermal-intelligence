# =============================================================================
# SIH26162 Industrial Thermal Intelligence — Makefile
# =============================================================================
# Usage: make <target>
# Run `make help` to see all available commands
# =============================================================================

.DEFAULT_GOAL := help
SHELL := /bin/bash

# Colors for output
BLUE := \033[36m
GREEN := \033[32m
YELLOW := \033[33m
RED := \033[31m
RESET := \033[0m

# Project paths
API_DIR := apps/api
WEB_DIR := apps/web
ML_DIR := ml
DATABASE_DIR := database

.PHONY: help
help: ## Show this help message
	@echo "$(BLUE)SIH26162 Industrial Thermal Intelligence$(RESET)"
	@echo ""
	@echo "$(GREEN)Available commands:$(RESET)"
	@awk 'BEGIN {FS = ":.*##"; printf "\n"} /^[a-zA-Z_-]+:.*?##/ { printf "  $(BLUE)%-20s$(RESET) %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

# =============================================================================
# Setup & Installation
# =============================================================================

.PHONY: setup
setup: setup-api setup-web setup-ml ## Complete project setup (API + Web + ML)

.PHONY: setup-api
setup-api: ## Setup Python backend environment
	@echo "$(GREEN)Setting up API environment...$(RESET)"
	cd $(API_DIR) && python -m venv .venv && .venv/bin/pip install -U pip && .venv/bin/pip install -e ".[dev]"
	@echo "$(GREEN)API setup complete. Activate with: source apps/api/.venv/bin/activate$(RESET)"

.PHONY: setup-web
setup-web: ## Setup Node.js frontend environment
	@echo "$(GREEN)Setting up Web environment...$(RESET)"
	cd $(WEB_DIR) && npm ci
	@echo "$(GREEN)Web setup complete.$(RESET)"

.PHONY: setup-ml
setup-ml: ## Setup ML environment
	@echo "$(GREEN)Setting up ML environment...$(RESET)"
	cd $(ML_DIR) && python -m venv .venv && .venv/bin/pip install -U pip && .venv/bin/pip install -e ".[dev]"
	@echo "$(GREEN)ML setup complete.$(RESET)"

.PHONY: install-pre-commit
install-pre-commit: ## Install pre-commit hooks
	@echo "$(GREEN)Installing pre-commit hooks...$(RESET)"
	cd $(API_DIR) && .venv/bin/pre-commit install
	cd $(WEB_DIR) && npx husky install
	@echo "$(GREEN)Pre-commit hooks installed.$(RESET)"

# =============================================================================
# Docker & Infrastructure
# =============================================================================

.PHONY: db-up
db-up: ## Start PostgreSQL + PostGIS + Redis
	@echo "$(GREEN)Starting database services...$(RESET)"
	docker compose up -d postgres redis
	@echo "$(GREEN)Waiting for PostgreSQL to be ready...$(RESET)"
	@sleep 5
	@echo "$(GREEN)Database services ready.$(RESET)"

.PHONY: db-down
db-down: ## Stop database services
	docker compose down

.PHONY: db-logs
db-logs: ## View database logs
	docker compose logs -f postgres

.PHONY: db-migrate
db-migrate: ## Run Alembic migrations
	@echo "$(GREEN)Running database migrations...$(RESET)"
	cd $(API_DIR) && .venv/bin/alembic upgrade head
	@echo "$(GREEN)Migrations complete.$(RESET)"

.PHONY: db-migrate-create
db-migrate-create: ## Create new migration (usage: make db-migrate-create MSG="add new table")
	@echo "$(GREEN)Creating migration: $(MSG)$(RESET)"
	cd $(API_DIR) && .venv/bin/alembic revision --autogenerate -m "$(MSG)"

.PHONY: db-reset
db-reset: ## Reset database (drop all, migrate, seed)
	@echo "$(YELLOW)Resetting database...$(RESET)"
	docker compose down -v
	make db-up
	make db-migrate
	make seed
	@echo "$(GREEN)Database reset complete.$(RESET)"

.PHONY: seed
seed: ## Seed database with demo data
	@echo "$(GREEN)Seeding database with demo data...$(RESET)"
	cd $(API_DIR) && .venv/bin/python -m scripts.seed
	@echo "$(GREEN)Seeding complete.$(RESET)"

.PHONY: infra-up
infra-up: ## Start all infrastructure (db, redis, mlflow)
	docker compose up -d

.PHONY: infra-down
infra-down: ## Stop all infrastructure
	docker compose down

.PHONY: infra-logs
infra-logs: ## View all infrastructure logs
	docker compose logs -f

# =============================================================================
# Development Servers
# =============================================================================

.PHONY: dev
dev: ## Start all dev servers (API + Web)
	@echo "$(GREEN)Starting development servers...$(RESET)"
	@echo "$(YELLOW)Run in separate terminals:$(RESET)"
	@echo "  Terminal 1: make backend"
	@echo "  Terminal 2: make frontend"

.PHONY: backend
backend: ## Start FastAPI backend
	@echo "$(GREEN)Starting FastAPI backend on http://localhost:8000$(RESET)"
	cd $(API_DIR) && .venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

.PHONY: frontend
frontend: ## Start Next.js frontend
	@echo "$(GREEN)Starting Next.js frontend on http://localhost:3000$(RESET)"
	cd $(WEB_DIR) && npm run dev

.PHONY: mlflow
mlflow: ## Start MLflow tracking server
	@echo "$(GREEN)Starting MLflow on http://localhost:5000$(RESET)"
	docker compose up -d mlflow

# =============================================================================
# ML Pipeline
# =============================================================================

# Data
DATA_FILE := firms_north_labeled_v2.csv
AUG_FILE := ml/training/augmented_train.csv
REAL_AUG_FILE := ml/training/real_plus_aug.csv
INTERIM_DIR := data/processed

.PHONY: ml-ingest
ml-ingest: ## Ingest firms_north.csv -> data/processed/events_with_features.csv (with persistence + distances)
	@echo "$(GREEN)Ingesting FIRMS data → $(INTERIM_DIR)/…$(RESET)"
	cd $(ML_DIR)/ingestion && PYTHONPATH=$(CURDIR) python3 -m run \
		--firms-csv $(CURDIR)/$(DATA_FILE) \
		--out-dir $(CURDIR)/$(INTERIM_DIR)

.PHONY: ml-augment
ml-augment: ## Augment the labeled CSV to balance minority classes
	@echo "$(GREEN)Augmenting training data…$(RESET)"
	cd $(ML_DIR)/training && PYTHONPATH=$(CURDIR) python3 -m augment \
		--input $(CURDIR)/$(DATA_FILE) \
		--output $(CURDIR)/$(AUG_FILE)

.PHONY: ml-real-dataset
ml-real-dataset: ## Build training dataset: real enriched events + augmented minorities
	@echo "$(GREEN)Building real-enriched + augmented dataset…$(RESET)"
	cd $(ML_DIR)/training && PYTHONPATH=$(CURDIR) python3 -m build_real_dataset \
		--labeled-csv $(CURDIR)/$(DATA_FILE)

.PHONY: ml-train
ml-train: ml-real-dataset ## Train on real+augmented data and persist to models/
	@echo "$(GREEN)Training classifier on real data…$(RESET)"
	cd $(ML_DIR)/training && PYTHONPATH=$(CURDIR) python3 -m train --config config.yaml
	@echo "$(GREEN)Model saved to models/. Run 'make backend' to load it.$(RESET)"

.PHONY: ml-evaluate
ml-evaluate: ## Generate human-readable evaluation report (markdown + confusion matrix PNG)
	@echo "$(GREEN)Generating evaluation report from latest model…$(RESET)"
	cd $(ML_DIR)/training && PYTHONPATH=$(CURDIR) python3 -m report \
		--report $(CURDIR)/models/classifier_latest_report.json \
		--metadata $(CURDIR)/models/classifier_latest_metadata.json \
		--out-dir $(CURDIR)/models
	@echo "$(GREEN)Report: models/classifier_v1.*_evaluation.md$(RESET)"
	@echo "$(GREEN)Confusion matrix: models/classifier_v1.*_confusion_matrix.png$(RESET)"

.PHONY: ml-report
ml-report: ml-evaluate ## Alias for ml-evaluate

.PHONY: ml-smoke
ml-smoke: ## Run FIRMS live API smoke test (uses FIRMS_MAP_KEY env var if set)
	@echo "$(GREEN)Running FIRMS live API smoke test…$(RESET)"
	PYTHONPATH=$(CURDIR) python3 -m ml.smoke.firms_live
	@echo "$(GREEN)Smoke test ok (skipped if FIRMS_MAP_KEY is unset).$(RESET)"

.PHONY: ml-ui
ml-ui: ## Start the MLflow tracking UI on http://localhost:5000
	@echo "$(GREEN)Starting MLflow UI on http://localhost:5000$(RESET)"
	mlflow ui --backend-store-uri sqlite:///mlflow.db \
	          --default-artifact-root ./mlruns-artifacts/ \
	          --host 0.0.0.0 --port 5000

.PHONY: ml-info
ml-info: ## Show info about the currently-loaded classifier
	@echo "$(GREEN)Currently-loaded model:$(RESET)"
	@ls -la models/ 2>/dev/null || echo "  (no models/ directory yet — run make ml-train)"
	@echo ""
	@echo "$(GREEN)Latest metadata:$(RESET)"
	@cat models/classifier_latest_metadata.json 2>/dev/null | python3 -m json.tool | head -30 || echo "  (no metadata found)"

.PHONY: ml-predict
ml-predict: ## Demo inference on a sample FIRMS-like event
	@echo "$(GREEN)Demo inference…$(RESET)"
	cd apps/api && SIH26162_REPO_ROOT=$$(cd ../ && pwd) python3 app/inference.py

.PHONY: ml-explain
ml-explain: ## Generate SHAP explanations
	@echo "$(GREEN)Generating explanations...$(RESET)"
	cd $(ML_DIR) && .venv/bin/python -m src.explainability.explain

.PHONY: ml-notebook
ml-notebook: ## Start Jupyter Lab for ML experimentation
	@echo "$(GREEN)Starting Jupyter Lab...$(RESET)"
	cd $(ML_DIR) && .venv/bin/jupyter lab --ip=0.0.0.0 --port=8888 --no-browser

# =============================================================================
# Data Pipeline
# =============================================================================

.PHONY: data-ingest
data-ingest: ## Run FIRMS ingestion pipeline
	@echo "$(GREEN)Running FIRMS ingestion...$(RESET)"
	cd $(ML_DIR) && .venv/bin/python -m src.ingestion.pipeline

.PHONY: data-enrich
data-enrich: ## Run OSM enrichment pipeline
	@echo "$(GREEN)Running OSM enrichment...$(RESET)"
	cd $(ML_DIR) && .venv/bin/python -m src.ingestion.enrich

.PHONY: data-validate
data-validate: ## Validate data quality
	@echo "$(GREEN)Validating data...$(RESET)"
	cd $(ML_DIR) && .venv/bin/python -m src.preprocessing.validate

# =============================================================================
# Testing
# =============================================================================

.PHONY: test
test: test-api test-web test-ml ## Run all tests

.PHONY: test-api
test-api: ## Run backend tests
	@echo "$(GREEN)Running API tests...$(RESET)"
	cd $(API_DIR) && .venv/bin/pytest -v --cov=app --cov-report=term-missing

.PHONY: test-web
test-web: ## Run frontend tests
	@echo "$(GREEN)Running Web tests...$(RESET)"
	cd $(WEB_DIR) && npm test

.PHONY: test-ml
test-ml: ## Run ML tests
	@echo "$(GREEN)Running ML tests...$(RESET)"
	cd $(ML_DIR) && .venv/bin/pytest -v

.PHONY: test-integration
test-integration: ## Run integration tests
	@echo "$(GREEN)Running integration tests...$(RESET)"
	cd tests/integration && .venv/bin/pytest -v

.PHONY: test-e2e
test-e2e: ## Run end-to-end tests
	@echo "$(GREEN)Running E2E tests...$(RESET)"
	cd $(WEB_DIR) && npm run test:e2e

# =============================================================================
# Code Quality
# =============================================================================

.PHONY: lint
lint: lint-api lint-web ## Run all linters

.PHONY: lint-api
lint-api: ## Lint Python code
	@echo "$(GREEN)Linting API...$(RESET)"
	cd $(API_DIR) && .venv/bin/ruff check . && .venv/bin/mypy app

.PHONY: lint-web
lint-web: ## Lint TypeScript/React code
	@echo "$(GREEN)Linting Web...$(RESET)"
	cd $(WEB_DIR) && npm run lint

.PHONY: format
format: format-api format-web ## Format all code

.PHONY: format-api
format-api: ## Format Python code
	@echo "$(GREEN)Formatting API...$(RESET)"
	cd $(API_DIR) && .venv/bin/ruff format . && .venv/bin/black .

.PHONY: format-web
format-web: ## Format TypeScript/React code
	@echo "$(GREEN)Formatting Web...$(RESET)"
	cd $(WEB_DIR) && npm run format

.PHONY: typecheck
typecheck: ## Run type checks
	@echo "$(GREEN)Type checking API...$(RESET)"
	cd $(API_DIR) && .venv/bin/mypy app
	@echo "$(GREEN)Type checking Web...$(RESET)"
	cd $(WEB_DIR) && npm run typecheck

# =============================================================================
# Database Utilities
# =============================================================================

.PHONY: db-shell
db-shell: ## Open PostgreSQL shell
	docker compose exec postgres psql -U postgres -d sih26162

.PHONY: db-dump
db-dump: ## Dump database to file
	@echo "$(GREEN)Dumping database...$(RESET)"
	docker compose exec postgres pg_dump -U postgres sih26162 > database/backup_$(shell date +%Y%m%d_%H%M%S).sql

.PHONY: db-restore
db-restore: ## Restore database from file (usage: make db-restore FILE=backup.sql)
	@echo "$(GREEN)Restoring database from $(FILE)...$(RESET)"
	docker compose exec -T postgres psql -U postgres -d sih26162 < $(FILE)

# =============================================================================
# GIS Utilities
# =============================================================================

.PHONY: gis-query
gis-query: ## Run PostGIS query (usage: make gis-query QUERY="SELECT * FROM thermal_events LIMIT 10")
	@echo "$(GREEN)Running query: $(QUERY)$(RESET)"
	docker compose exec postgres psql -U postgres -d sih26162 -c "$(QUERY)"

# =============================================================================
# Cleanup
# =============================================================================

.PHONY: clean
clean: clean-api clean-web clean-ml ## Clean all build artifacts

.PHONY: clean-api
clean-api: ## Clean API artifacts
	cd $(API_DIR) && rm -rf __pycache__ .pytest_cache .mypy_cache .ruff_cache .coverage htmlcov *.egg-info

.PHONY: clean-web
clean-web: ## Clean Web artifacts
	cd $(WEB_DIR) && rm -rf .next out .turbo node_modules/.cache

.PHONY: clean-ml
clean-ml: ## Clean ML artifacts
	cd $(ML_DIR) && rm -rf __pycache__ .pytest_cache .mypy_cache *.ipynb_checkpoints

.PHONY: clean-all
clean-all: clean ## Clean everything including venvs and node_modules
	rm -rf $(API_DIR)/.venv $(WEB_DIR)/node_modules $(ML_DIR)/.venv

# =============================================================================
# CI/CD
# =============================================================================

.PHONY: ci
ci: lint test ## Run CI pipeline locally

.PHONY: pre-commit
pre-commit: ## Run pre-commit on all files
	@echo "$(GREEN)Running pre-commit...$(RESET)"
	cd $(API_DIR) && .venv/bin/pre-commit run --all-files
	cd $(WEB_DIR) && npx lint-staged

# =============================================================================
# Demo & Presentation
# =============================================================================

.PHONY: demo-prepare
demo-prepare: ## Prepare demo environment
	@echo "$(GREEN)Preparing demo environment...$(RESET)"
	make db-reset
	make ml-train
	@echo "$(GREEN)Demo ready! Start with: make dev$(RESET)"

.PHONY: demo-record
demo-record: ## Record demo video (requires ffmpeg)
	@echo "$(YELLOW)Start screen recording, then run demo script$(RESET)"
	@echo "See docs/demo/demo-script.md for the demo flow"
"""ShelfSpace: the lending API behind the campus central library."""
from flask import Flask

from .config import DefaultConfig
from .errors import register_error_handlers
from .seed import seed_store
from .store import Store


def create_app(config=None):
    """Build a Flask app. ``config`` overrides keys from DefaultConfig."""
    app = Flask(__name__)
    app.config.from_object(DefaultConfig)
    if config:
        app.config.update(config)

    store = Store()
    if app.config["SEED_DEMO_DATA"]:
        seed_store(store)
    app.extensions["shelfspace.store"] = store

    from .api.books import bp as books_bp
    from .api.loans import bp as loans_bp
    from .api.members import bp as members_bp

    app.register_blueprint(books_bp)
    app.register_blueprint(loans_bp)
    app.register_blueprint(members_bp)
    register_error_handlers(app)

    @app.get("/api/health")
    def health():
        return {"status": "ok", "today": app.config["CLOCK"]().isoformat()}

    return app

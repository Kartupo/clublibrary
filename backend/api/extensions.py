from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.schema import CreateColumn

db = SQLAlchemy()
# compare_server_default: also detect changes to database-side defaults
migrate = Migrate(compare_server_default=True)
jwt = JWTManager()
cors = CORS()


# SQLite dialect compatibility hook for local development and automated tests.
# MySQL/TiDB DDL is completely untouched.
@compiles(CreateColumn, "sqlite")
def _compile_create_column_sqlite(element, compiler, **kw):
    text = compiler.visit_create_column(element, **kw)
    return text.replace("_utf8mb4'", "'").replace(" ON UPDATE CURRENT_TIMESTAMP", "")

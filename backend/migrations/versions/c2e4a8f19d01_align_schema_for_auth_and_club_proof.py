"""Align schema with requirements for auth sessions, email rate limit, and club proofs

Revision ID: c2e4a8f19d01
Revises: be546c24b993
Create Date: 2026-11-28 14:10:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "c2e4a8f19d01"
down_revision = "be546c24b993"
branch_labels = None
depends_on = None

_SQLITE_NAMING = {"uq": "uq_%(table_name)s_%(column_0_name)s"}


def upgrade():
    dialect = op.get_bind().dialect.name

    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("sessions_valid_after", sa.DateTime(), nullable=True))
        batch_op.add_column(sa.Column("last_email_sent_at", sa.DateTime(), nullable=True))
        batch_op.create_check_constraint("ck_users_email_lowercase", "email = LOWER(email)")

    batch_kwargs = {"naming_convention": _SQLITE_NAMING} if dialect == "sqlite" else {}
    old_name_uq = "uq_clubs_name" if dialect == "sqlite" else "name"

    with op.batch_alter_table("clubs", schema=None, **batch_kwargs) as batch_op:
        batch_op.add_column(sa.Column("proof_url", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("proof_public_id", sa.String(length=255), nullable=True))
        batch_op.add_column(
            sa.Column(
                "approved_name",
                sa.String(length=150),
                sa.Computed(
                    "CASE WHEN status = _utf8mb4'approved' THEN LOWER(name) END",
                    persisted=False,
                ),
                nullable=True,
            )
        )
        batch_op.drop_constraint(old_name_uq, type_="unique")
        batch_op.create_unique_constraint("uq_clubs_approved_name", ["approved_name"])


def downgrade():
    dialect = op.get_bind().dialect.name
    old_name_uq = "uq_clubs_name" if dialect == "sqlite" else "name"

    with op.batch_alter_table("clubs", schema=None) as batch_op:
        batch_op.drop_constraint("uq_clubs_approved_name", type_="unique")
        batch_op.create_unique_constraint(old_name_uq, ["name"])
        batch_op.drop_column("approved_name")
        batch_op.drop_column("proof_public_id")
        batch_op.drop_column("proof_url")

    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_constraint("ck_users_email_lowercase", type_="check")
        batch_op.drop_column("last_email_sent_at")
        batch_op.drop_column("sessions_valid_after")

"""add users.club_visibility

Who can see a user's clubs on their profile (T-05). The server default fills
existing rows with "clubs_and_roles".

Revision ID: d4388f072df7
Revises: c2e4a8f19d01
Create Date: 2026-12-11 02:08:52.817464

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "d4388f072df7"
down_revision = "c2e4a8f19d01"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "club_visibility",
                sa.Enum("clubs_and_roles", "clubs_only", "hidden", name="club_visibility"),
                server_default="clubs_and_roles",
                nullable=False,
            )
        )


def downgrade():
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("club_visibility")

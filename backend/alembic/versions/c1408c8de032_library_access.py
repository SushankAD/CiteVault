"""Private documents by default and shared request limits."""

import sqlalchemy as sa
from alembic import op

revision = "c1408c8de032"
down_revision = "b4b36222f08a"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "documents",
        sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table(
        "request_limits",
        sa.Column("bucket", sa.Text(), primary_key=True),
        sa.Column("minute_bucket", sa.BigInteger(), primary_key=True),
        sa.Column("requests", sa.Integer(), nullable=False),
    )


def downgrade():
    op.drop_table("request_limits")
    op.drop_column("documents", "is_public")

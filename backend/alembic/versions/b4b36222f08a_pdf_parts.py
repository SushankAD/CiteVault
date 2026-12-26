"""Temporary PDF parts for requests larger than the hosting limit."""

import sqlalchemy as sa
from alembic import op

revision = "b4b36222f08a"
down_revision = "a4052c5075f6"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pdf_parts",
        sa.Column("upload_id", sa.Uuid(), primary_key=True),
        sa.Column("part", sa.Integer(), primary_key=True),
        sa.Column("payload", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade():
    op.drop_table("pdf_parts")

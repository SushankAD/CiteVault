"""Isolate visitor documents and multipart uploads."""

import sqlalchemy as sa
from alembic import op

revision = "e5675a911168"
down_revision = "c1408c8de032"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("documents", sa.Column("visitor_id", sa.Uuid(), nullable=True))
    op.create_index("ix_documents_visitor_id", "documents", ["visitor_id"])
    op.add_column("pdf_parts", sa.Column("visitor_id", sa.Uuid(), nullable=True))


def downgrade():
    op.drop_column("pdf_parts", "visitor_id")
    op.drop_index("ix_documents_visitor_id", table_name="documents")
    op.drop_column("documents", "visitor_id")

"""retail

Revision ID: 0001
Revises:
Create Date: 2026-12-22 11:24:47.688450

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0001'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('products',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('supplier', sa.String(length=100), nullable=False),
        sa.Column('cost', sa.Integer(), nullable=False),
        sa.Column('price', sa.Integer(), nullable=False),
        sa.CheckConstraint('cost > 0', name='ck_products_cost_positive'),
        sa.CheckConstraint('price > 0', name='ck_products_price_positive'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_table('shops',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('balance', sa.BigInteger(), nullable=False),
        sa.Column('day', sa.Integer(), nullable=False),
        sa.Column('level', sa.Integer(), nullable=False),
        sa.Column('auto_order', sa.Boolean(), nullable=False),
        sa.Column('threshold', sa.Integer(), nullable=False),
        sa.Column('batch', sa.Integer(), nullable=False),
        sa.Column('customer_index', sa.Integer(), nullable=False),
        sa.CheckConstraint('balance >= 0 AND day >= 1', name='ck_shops_cash_day'),
        sa.CheckConstraint('level BETWEEN 1 AND 3', name='ck_shops_level'),
        sa.CheckConstraint('threshold >= 0 AND batch > 0', name='ck_shops_rule'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_table('inventory',
        sa.Column('shop_id', sa.Integer(), nullable=False),
        sa.Column('product_id', sa.Integer(), nullable=False),
        sa.Column('stock', sa.Integer(), nullable=False),
        sa.Column('sold_since_reset', sa.Integer(), nullable=False),
        sa.CheckConstraint('sold_since_reset >= 0', name='ck_inventory_signal'),
        sa.CheckConstraint('stock >= 0', name='ck_inventory_stock'),
        sa.ForeignKeyConstraint(['product_id'], ['products.id'], ),
        sa.ForeignKeyConstraint(['shop_id'], ['shops.id'], ),
        sa.PrimaryKeyConstraint('shop_id', 'product_id')
    )
    op.create_table('transactions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('shop_id', sa.Integer(), nullable=False),
        sa.Column('product_id', sa.Integer(), nullable=True),
        sa.Column('kind', sa.String(length=20), nullable=False),
        sa.Column('day', sa.Integer(), nullable=False),
        sa.Column('quantity', sa.Integer(), nullable=False),
        sa.Column('unit_price', sa.BigInteger(), nullable=False),
        sa.Column('delta', sa.BigInteger(), nullable=False),
        sa.Column('cash_after', sa.BigInteger(), nullable=False),
        sa.Column('stock_after', sa.Integer(), nullable=True),
        sa.Column('source', sa.String(length=20), nullable=False),
        sa.Column('note', sa.String(length=180), nullable=False),
        sa.CheckConstraint("(kind IN ('purchase', 'sale') AND product_id IS NOT NULL AND quantity > 0 AND unit_price > 0 AND stock_after IS NOT NULL AND stock_after >= 0 AND delta = CASE WHEN kind = 'sale' THEN 1 ELSE -1 END * quantity * unit_price) OR (kind IN ('withdrawal','transfer_out','transfer_in') AND product_id IS NULL AND stock_after IS NULL AND quantity = 0 AND unit_price = 0 AND CASE WHEN kind = 'transfer_in' THEN delta ELSE -delta END > 0)", name='ck_tx_movement'),
        sa.CheckConstraint('cash_after >= 0 AND day > 0', name='ck_tx_balance'),
        sa.ForeignKeyConstraint(['product_id'], ['products.id'], ),
        sa.ForeignKeyConstraint(['shop_id'], ['shops.id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_shop_ledger', 'transactions', ['shop_id', 'id'], unique=False)
    op.create_index('ix_shop_period', 'transactions', ['shop_id', 'day'], unique=False)


    # Таблицы пустые. Позволяем обеим СУБД назначить идентификаторы с 1.
    op.execute("""INSERT INTO shops
        (name, balance, day, level, auto_order, threshold, batch, customer_index)
        VALUES ('У дома', 1000, 1, 1, false, 2, 5, 0)""")
    op.execute("""INSERT INTO products (name, supplier, cost, price) VALUES
        ('Вода', 'Родник', 30, 50), ('Хлеб', 'Пекарня № 5', 40, 65),
        ('Молоко', 'Луговое', 60, 90), ('Яблоки', 'Садовод', 50, 80)""")
    op.execute("""INSERT INTO inventory (shop_id, product_id, stock, sold_since_reset)
        SELECT 1, id, 0, 0 FROM products""")


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ix_shop_period', table_name='transactions')
    op.drop_index('ix_shop_ledger', table_name='transactions')
    op.drop_table('transactions')
    op.drop_table('inventory')
    op.drop_table('shops')
    op.drop_table('products')

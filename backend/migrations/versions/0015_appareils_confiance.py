"""Appareils de confiance : un navigateur validé par un code de double authentification s'en passe pendant 30 jours."""
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None

CREATIONS = [
    """CREATE TABLE appareils_confiance (
    id serial NOT NULL,
    utilisateur text NOT NULL,
    empreinte character varying(64) NOT NULL,
    appareil text,
    cree_le timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    expire_le timestamp with time zone NOT NULL,
    utilise_le timestamp with time zone,
    CONSTRAINT appareils_confiance_pkey PRIMARY KEY (id),
    CONSTRAINT appareils_confiance_empreinte_key UNIQUE (empreinte)
)""",
    "CREATE INDEX appareils_confiance_utilisateur_idx ON appareils_confiance (utilisateur)",
]


def upgrade() -> None:
    for instruction in CREATIONS:
        op.execute(instruction)


def downgrade() -> None:
    op.execute("DROP TABLE appareils_confiance")

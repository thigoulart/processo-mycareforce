CREATE TABLE IF NOT EXISTS vagas (
    id UUID PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'confirmada')),
    operador_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

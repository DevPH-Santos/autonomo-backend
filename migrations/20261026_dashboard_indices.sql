-- Execute em homologação antes da publicação. Os índices seguem os filtros e
-- ordenações das listagens e dos agregados do dashboard.
CREATE INDEX idx_cliente_usuario ON cliente (fk_usuario_cliente);
CREATE INDEX idx_atendimento_usuario_data ON atendimento (ID_user, data_atendimento);
CREATE INDEX idx_pagamento_usuario_data_status ON pagamento (fk_usuario_pagamento, data_pgto, status_pgto);
CREATE INDEX idx_gasto_usuario_data ON gasto (fk_usuario_gasto, data_gasto);

-- Índices auxiliares para os joins das listagens.
CREATE INDEX idx_atendimento_pagamento ON atendimento (ID_pgto);
CREATE INDEX idx_utiliza_atendimento ON utiliza (ID_atendimento);

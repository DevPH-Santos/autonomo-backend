import pool from "../config/db.js"

function filtroPeriodo(coluna, inicio, fim) {
    const clausulas = []
    const valores = []

    if (inicio) {
        clausulas.push(`${coluna} >= ?`)
        valores.push(inicio)
    }

    // O limite superior exclusivo inclui todo o dia informado, inclusive para DATETIME.
    if (fim) {
        clausulas.push(`${coluna} < DATE_ADD(?, INTERVAL 1 DAY)`)
        valores.push(fim)
    }

    return {
        sql: clausulas.length ? ` AND ${clausulas.join(" AND ")}` : "",
        valores
    }
}

function hojeEmSaoPaulo() {
    const partes = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date())
    const valor = (tipo) => partes.find((parte) => parte.type === tipo).value
    return `${valor("year")}-${valor("month")}-${valor("day")}`
}

/**
 * Obtém indicadores e séries do painel em consultas agregadas no banco.
 * Não retorna listas inteiras: o frontend recebe somente os dados necessários
 * para renderizar os cards e gráficos.
 */
export async function obterDashboard(idUsuario, { inicio, fim } = {}) {
    const atendimentos = filtroPeriodo("data_atendimento", inicio, fim)
    const pagamentos = filtroPeriodo("data_pgto", inicio, fim)
    const despesas = filtroPeriodo("data_gasto", inicio, fim)

    const [
        [clientes],
        [resumoAtendimentos],
        [resumoPagamentos],
        [resumoDespesas],
        [receitaPorDia],
        [receitaPorMes],
        [receitaPorAno],
        [despesaPorDia],
        [despesaPorMes],
        [despesaPorAno],
        [atendimentosPorStatus],
        [pagamentosPorStatus],
        [topClientes],
        [rotasHoje]
    ] = await Promise.all([
        pool.execute("SELECT COUNT(*) AS total FROM cliente WHERE fk_usuario_cliente = ?", [idUsuario]),
        pool.execute(`SELECT COUNT(*) AS total, COALESCE(SUM(total_atendimento), 0) AS valor FROM atendimento WHERE ID_user = ?${atendimentos.sql}`, [idUsuario, ...atendimentos.valores]),
        pool.execute(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status_pgto = 'Pago' THEN valor_pgto ELSE 0 END), 0) AS recebido, COALESCE(SUM(CASE WHEN status_pgto <> 'Pago' THEN valor_pgto ELSE 0 END), 0) AS a_receber FROM pagamento WHERE fk_usuario_pagamento = ?${pagamentos.sql}`, [idUsuario, ...pagamentos.valores]),
        pool.execute(`SELECT COUNT(*) AS total, COALESCE(SUM(valor_gasto), 0) AS valor FROM gasto WHERE fk_usuario_gasto = ?${despesas.sql}`, [idUsuario, ...despesas.valores]),
        pool.execute(`SELECT DATE_FORMAT(data_pgto, '%Y-%m-%d') AS periodo, COALESCE(SUM(valor_pgto), 0) AS valor FROM pagamento WHERE fk_usuario_pagamento = ? AND status_pgto = 'Pago'${pagamentos.sql} GROUP BY DATE_FORMAT(data_pgto, '%Y-%m-%d') ORDER BY periodo`, [idUsuario, ...pagamentos.valores]),
        pool.execute(`SELECT DATE_FORMAT(data_pgto, '%Y-%m') AS periodo, COALESCE(SUM(valor_pgto), 0) AS valor FROM pagamento WHERE fk_usuario_pagamento = ? AND status_pgto = 'Pago'${pagamentos.sql} GROUP BY DATE_FORMAT(data_pgto, '%Y-%m') ORDER BY periodo`, [idUsuario, ...pagamentos.valores]),
        pool.execute(`SELECT DATE_FORMAT(data_pgto, '%Y') AS periodo, COALESCE(SUM(valor_pgto), 0) AS valor FROM pagamento WHERE fk_usuario_pagamento = ? AND status_pgto = 'Pago'${pagamentos.sql} GROUP BY DATE_FORMAT(data_pgto, '%Y') ORDER BY periodo`, [idUsuario, ...pagamentos.valores]),
        pool.execute(`SELECT DATE_FORMAT(data_gasto, '%Y-%m-%d') AS periodo, COALESCE(SUM(valor_gasto), 0) AS valor FROM gasto WHERE fk_usuario_gasto = ?${despesas.sql} GROUP BY DATE_FORMAT(data_gasto, '%Y-%m-%d') ORDER BY periodo`, [idUsuario, ...despesas.valores]),
        pool.execute(`SELECT DATE_FORMAT(data_gasto, '%Y-%m') AS periodo, COALESCE(SUM(valor_gasto), 0) AS valor FROM gasto WHERE fk_usuario_gasto = ?${despesas.sql} GROUP BY DATE_FORMAT(data_gasto, '%Y-%m') ORDER BY periodo`, [idUsuario, ...despesas.valores]),
        pool.execute(`SELECT DATE_FORMAT(data_gasto, '%Y') AS periodo, COALESCE(SUM(valor_gasto), 0) AS valor FROM gasto WHERE fk_usuario_gasto = ?${despesas.sql} GROUP BY DATE_FORMAT(data_gasto, '%Y') ORDER BY periodo`, [idUsuario, ...despesas.valores]),
        pool.execute(`SELECT status_atendimento AS status, COUNT(*) AS total FROM atendimento WHERE ID_user = ?${atendimentos.sql} GROUP BY status_atendimento ORDER BY status`, [idUsuario, ...atendimentos.valores]),
        pool.execute(`SELECT status_pgto AS status, COUNT(*) AS total FROM pagamento WHERE fk_usuario_pagamento = ?${pagamentos.sql} GROUP BY status_pgto ORDER BY status`, [idUsuario, ...pagamentos.valores]),
        // Ranking histórico: não recebe o filtro do dashboard. Cada posição reflete
        // o valor total de visitas marcadas para o cliente; em empate, prevalece
        // quem teve mais atendimentos e, depois, o maior valor por visita.
        pool.execute(`SELECT c.nome_cliente AS nome, c.valor_visita_cliente AS valorPorVisita, SUBSTRING_INDEX(GROUP_CONCAT(a.descri_atendimento ORDER BY a.data_atendimento DESC SEPARATOR '||'), '||', 1) AS tipoServico, COUNT(a.ID_atendimento) AS atendimentosMarcados, COALESCE(SUM(a.total_atendimento), 0) AS faturamentoGerado FROM atendimento a INNER JOIN cliente c ON c.ID_cliente = a.ID_cliente WHERE a.ID_user = ? GROUP BY c.ID_cliente, c.nome_cliente, c.valor_visita_cliente ORDER BY faturamentoGerado DESC, atendimentosMarcados DESC, valorPorVisita DESC, nome ASC LIMIT 5`, [idUsuario]),
        pool.execute(`SELECT DATE_FORMAT(a.data_atendimento, '%H:%i') AS horario, c.nome_cliente AS cliente, a.descri_atendimento AS descricao, c.endereco_cliente AS endereco FROM atendimento a LEFT JOIN cliente c ON c.ID_cliente = a.ID_cliente WHERE a.ID_user = ? AND DATE(a.data_atendimento) = ? ORDER BY a.data_atendimento ASC`, [idUsuario, hojeEmSaoPaulo()])
    ])

    const numero = (valor) => Number(valor || 0)
    const recebido = numero(resumoPagamentos[0].recebido)
    const totalDespesas = numero(resumoDespesas[0].valor)

    return {
        indicadores: {
            clientes: numero(clientes[0].total),
            atendimentos: numero(resumoAtendimentos[0].total),
            pagamentos: numero(resumoPagamentos[0].total),
            despesas: numero(resumoDespesas[0].total),
            faturamento: recebido,
            aReceber: numero(resumoPagamentos[0].a_receber),
            totalDespesas,
            saldo: recebido - totalDespesas
        },
        graficos: {
            receitaPorDia: receitaPorDia.map(({ periodo, valor }) => ({ periodo, valor: numero(valor) })),
            receitaPorMes: receitaPorMes.map(({ periodo, valor }) => ({ periodo, valor: numero(valor) })),
            receitaPorAno: receitaPorAno.map(({ periodo, valor }) => ({ periodo, valor: numero(valor) })),
            despesaPorDia: despesaPorDia.map(({ periodo, valor }) => ({ periodo, valor: numero(valor) })),
            despesaPorMes: despesaPorMes.map(({ periodo, valor }) => ({ periodo, valor: numero(valor) })),
            despesaPorAno: despesaPorAno.map(({ periodo, valor }) => ({ periodo, valor: numero(valor) })),
            atendimentosPorStatus: atendimentosPorStatus.map(({ status, total }) => ({ status, total: numero(total) })),
            pagamentosPorStatus: pagamentosPorStatus.map(({ status, total }) => ({ status, total: numero(total) }))
        },
        topClientes: topClientes.map(({ nome, tipoServico, valorPorVisita, atendimentosMarcados, faturamentoGerado }, indice) => ({
            posicao: indice + 1,
            nome,
            tipoServico: tipoServico || null,
            valorPorVisita: numero(valorPorVisita),
            atendimentosMarcados: numero(atendimentosMarcados),
            // `faturamento` preserva o contrato já integrado no frontend.
            faturamento: numero(faturamentoGerado),
            faturamentoGerado: numero(faturamentoGerado)
        })),
        rotasHoje: rotasHoje.map(({ horario, cliente, descricao, endereco }) => ({ horario, cliente, descricao, endereco }))
    }
}

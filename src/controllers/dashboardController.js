import { obterDashboard } from "../models/dashboardModel.js"

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

function dataValida(valor) {
    if (!valor || !DATA_ISO.test(valor)) return false
    return new Date(`${valor}T00:00:00Z`).toISOString().slice(0, 10) === valor
}

/** GET /dashboard?inicio=AAAA-MM-DD&fim=AAAA-MM-DD */
export async function consultarDashboard(req, res) {
    try {
        const idUsuario = req.user?.id
        const { inicio, fim } = req.query

        if (!idUsuario) {
            return res.status(401).json({ erro: "Usuário não autenticado" })
        }

        if ((inicio && !dataValida(inicio)) || (fim && !dataValida(fim))) {
            return res.status(400).json({ erro: "inicio e fim devem usar o formato AAAA-MM-DD." })
        }

        if (inicio && fim && inicio > fim) {
            return res.status(400).json({ erro: "inicio não pode ser posterior a fim." })
        }

        const dashboard = await obterDashboard(idUsuario, { inicio, fim })
        return res.status(200).json({ periodo: { inicio: inicio || null, fim: fim || null }, ...dashboard })
    } catch (error) {
        console.error("❌ Erro em consultarDashboard:", error)
        return res.status(500).json({ erro: "Erro interno do servidor." })
    }
}

import assert from "node:assert/strict"
import test from "node:test"
import { autenticar } from "../src/middlewares/authMiddleware.js"
import { consultarDashboard } from "../src/controllers/dashboardController.js"

function resposta() {
    return {
        statusCode: null,
        corpo: null,
        status(codigo) {
            this.statusCode = codigo
            return this
        },
        json(corpo) {
            this.corpo = corpo
            return this
        }
    }
}

test("GET /dashboard exige autenticação", () => {
    const res = resposta()
    autenticar({ headers: {} }, res, () => assert.fail("não deve prosseguir sem token"))

    assert.equal(res.statusCode, 401)
    assert.deepEqual(res.corpo, { erro: "Token não fornecido" })
})

test("GET /dashboard rejeita período inválido antes de consultar o banco", async () => {
    const res = resposta()
    await consultarDashboard({ user: { id: 1 }, query: { inicio: "2026-02-31" } }, res)

    assert.equal(res.statusCode, 400)
    assert.deepEqual(res.corpo, { erro: "inicio e fim devem usar o formato AAAA-MM-DD." })
})

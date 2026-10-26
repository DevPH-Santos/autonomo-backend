import { Router } from "express"
import { consultarDashboard } from "../controllers/dashboardController.js"
import { autenticar } from "../middlewares/authMiddleware.js"

const router = Router()

router.get("/", autenticar, consultarDashboard)

export default router

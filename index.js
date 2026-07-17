import express from "express"
import dotenvConfig from "./src/config/dotenv.config.js"
import cookieParser from "cookie-parser"
import authRouter from "./src/routes/auth.route.js"
import { DB_CONNECT } from "./src/config/mongo.config.js"


dotenvConfig()
const app = express()
app.use(express.json())
app.use(express.urlencoded({extended:true}))
app.use(cookieParser())


app.use("/api/auth", authRouter)

const PORT = process.env.PORT || 3000

app.listen(PORT, ()=>{
    DB_CONNECT()
    console.log(`Server running on ${PORT}`)
})
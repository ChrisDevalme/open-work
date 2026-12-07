import { createApp } from './app.js'
import { connectDatabase } from './database.js'

const { HOST, PORT = 3001 } = process.env
await connectDatabase()
const app = createApp({ serveFrontend: true })
app.listen(PORT, HOST, () => console.log(`Open Work listening on port ${PORT}`))

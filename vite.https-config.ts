import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

const certificatePath = path.resolve(process.cwd(), 'localhost.pem')
const privateKeyPath = path.resolve(process.cwd(), 'localhost-key.pem')

if (!fs.existsSync(certificatePath) || !fs.existsSync(privateKeyPath)) {
  throw new Error('Local HTTPS certificates are missing. Run "npm run setup:https" first.')
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    https: {
      cert: fs.readFileSync(certificatePath),
      key: fs.readFileSync(privateKeyPath)
    },
    cors: true
  },
  define: {
    global: 'globalThis',
  },
  resolve: {
    alias: {
      buffer: 'buffer'
    }
  },
  optimizeDeps: {
    include: ['buffer']
  }
})
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { apiLocal } from '../dev/api-local'

export default defineConfig({ plugins: [react(), apiLocal()] })

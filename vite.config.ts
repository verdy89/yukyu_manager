import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // 相対パスで出力し、https://<user>.github.io/<repo>/ のようなサブパスでも動くようにする
  base: './',
  plugins: [react()],
})

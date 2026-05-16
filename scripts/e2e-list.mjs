import { readdirSync } from 'fs'
import { join } from 'path'

const dir = join(process.cwd(), 'e2e')
const files = readdirSync(dir).filter(f => f.endsWith('.spec.ts')).sort()

console.log(`\n  E2E 测试文件（共 ${files.length} 个）:\n`)
for (const f of files) {
  const label = f.startsWith('happy-') ? ' [Happy Path]' : ''
  console.log(`  npx playwright test e2e/${f}${label}`)
}
console.log('')

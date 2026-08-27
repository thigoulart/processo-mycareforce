import fs from 'fs';
import path from 'path';
import { pool } from './db';

async function main() {
  const dir = path.join(__dirname, '..', 'migrations');
  const arquivos = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const arquivo of arquivos) {
    const sql = fs.readFileSync(path.join(dir, arquivo), 'utf-8');
    console.log(`Aplicando migration: ${arquivo}`);
    await pool.query(sql);
  }

  console.log('Migrations aplicadas com sucesso.');
}

main()
  .catch((err) => {
    console.error('Falha ao aplicar migrations:', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

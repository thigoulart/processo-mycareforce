import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ChildProcess, spawn } from 'node:child_process';
import { pool } from '../src/db';

const TEST_PORT = 3001;
const BASE_URL = `http://localhost:${TEST_PORT}`;
const NUM_OPERADORES = 100;

function iniciarServidor(): ChildProcess {
  const serverPath = path.join(__dirname, '..', 'src', 'server.ts');
  const child = spawn(process.execPath, ['-r', 'ts-node/register', serverPath], {
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => process.stdout.write(`[servidor] ${chunk}`));
  child.stderr.on('data', (chunk) => process.stderr.write(`[servidor] ${chunk}`));

  return child;
}

async function aguardarServidorPronto(tentativas = 50, intervaloMs = 200): Promise<void> {
  for (let i = 0; i < tentativas; i++) {
    try {
      await fetch(`${BASE_URL}/vagas/${randomUUID()}/aceitar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operador_id: 'ping' }),
      });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, intervaloMs));
    }
  }
  throw new Error('Servidor não ficou pronto a tempo');
}

async function main() {
  const vagaId = randomUUID();
  const servidor = iniciarServidor();

  try {
    await aguardarServidorPronto();

    await pool.query(`INSERT INTO vagas (id, status) VALUES ($1, 'aberta')`, [vagaId]);

    const operadores = Array.from({ length: NUM_OPERADORES }, (_, i) => `operador-${i + 1}`);

    const respostas = await Promise.all(
      operadores.map(async (operadorId) => {
        const res = await fetch(`${BASE_URL}/vagas/${vagaId}/aceitar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operador_id: operadorId }),
        });
        const body = await res.json();
        return { operadorId, status: res.status, body };
      })
    );

    const sucessos = respostas.filter((r) => r.status === 200);
    const conflitos = respostas.filter((r) => r.status === 409);

    assert.strictEqual(
      sucessos.length,
      1,
      `Esperado exatamente 1 resposta de sucesso, obtido ${sucessos.length}`
    );
    assert.strictEqual(
      conflitos.length,
      NUM_OPERADORES - 1,
      `Esperado exatamente ${NUM_OPERADORES - 1} respostas 409, obtido ${conflitos.length}`
    );

    const vencedor = sucessos[0].operadorId;

    const { rows } = await pool.query(
      'SELECT status, operador_id FROM vagas WHERE id = $1',
      [vagaId]
    );

    assert.strictEqual(rows[0].status, 'confirmada', 'Vaga deveria estar confirmada no banco');
    assert.strictEqual(
      rows[0].operador_id,
      vencedor,
      'operador_id gravado no banco deveria ser o único vencedor'
    );

    console.log(
      `OK: 1 sucesso (${vencedor}) e ${NUM_OPERADORES - 1} conflitos, banco consistente.`
    );
  } finally {
    servidor.kill();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('FALHA no teste de concorrência:', err);
  process.exitCode = 1;
});

import express from 'express';
import swaggerUi from 'swagger-ui-express';
import openapiDocument from '../openapi.json';
import { pool } from './db';

export const app = express();
app.use(express.json());

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument));

app.post('/vagas/:id/aceitar', async (req, res) => {
  const { id } = req.params;
  const { operador_id } = req.body ?? {};

  if (!operador_id || typeof operador_id !== 'string') {
    return res.status(400).json({ error: 'operador_id é obrigatório' });
  }

  const updateResult = await pool.query(
    `UPDATE vagas SET status = 'confirmada', operador_id = $1
     WHERE id = $2 AND status = 'aberta'`,
    [operador_id, id]
  );

  if (updateResult.rowCount === 1) {
    return res.status(200).json({ vaga_id: id, operador_id, status: 'confirmada' });
  }

  const selectResult = await pool.query(
    `SELECT operador_id FROM vagas WHERE id = $1`,
    [id]
  );

  const operadorAtual = selectResult.rows[0]?.operador_id;

  if (operadorAtual === operador_id) {
    return res.status(200).json({ vaga_id: id, operador_id, status: 'confirmada' });
  }

  return res.status(409).json({ error: 'Vaga já foi confirmada por outro operador' });
});

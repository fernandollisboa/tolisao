// apaga o evento parado há mais de 2 anos (o prazo que o aviso de privacidade promete, admin/privacidade):
// a sala, a chave pix e a foto da conta. Lê o rooms.json inteiro com a conta de serviço (secret FIREBASE_SA),
// escolhe pelo updatedAt e só apaga com APAGAR=1; sem ele, só conta. O repo é público: o log diz quantos, nunca quais
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';

const PRAZO_DIAS = 730;
// mais que isso de uma vez é conta errada (updatedAt em segundos, relógio torto), não evento velho: desiste
const NO_MAXIMO = 0.5;

const sa = JSON.parse(process.env.FIREBASE_SA || 'null');
if (!sa?.client_email || !sa?.private_key) throw new Error('falta o secret FIREBASE_SA (JSON da conta de serviço)');
const db = readFileSync('app.js', 'utf8').match(/const DB = '([^']+)'/)?.[1];
if (!db) throw new Error('não achei o const DB no app.js');
const apagar = process.env.APAGAR === '1';

const agora = Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const corpo =
  b64({ alg: 'RS256', typ: 'JWT' }) +
  '.' +
  b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: 'https://oauth2.googleapis.com/token',
    iat: agora,
    exp: agora + 600,
  });
const jwt = corpo + '.' + createSign('RSA-SHA256').update(corpo).sign(sa.private_key, 'base64url');
const t = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
});
if (!t.ok) throw new Error(`token: HTTP ${t.status} ${await t.text()}`);
const { access_token } = await t.json();
const tok = `access_token=${encodeURIComponent(access_token)}`;

const r = await fetch(`${db}/rooms.json?${tok}`);
if (!r.ok) throw new Error(`ler as salas: HTTP ${r.status} ${await r.text()}`);
const salas = (await r.json()) || {};
const ids = Object.keys(salas);
const limite = Date.now() - PRAZO_DIAS * 86400000;
// só o que tem updatedAt de verdade (em ms, depois de 2020): sala torta fica, não se apaga o que não se entende
const vencidas = ids.filter((id) => {
  const u = salas[id]?.updatedAt;
  return /^[0-9a-f]{64}$/.test(id) && typeof u === 'number' && u > Date.UTC(2020, 0, 1) && u < limite;
});
console.log(`${ids.length} eventos, ${vencidas.length} parados há mais de ${PRAZO_DIAS} dias`);
if (vencidas.length > 20 && vencidas.length > ids.length * NO_MAXIMO)
  throw new Error(`apagaria ${vencidas.length} de ${ids.length}: mais da metade, confira antes`);
if (!vencidas.length) process.exit(0);
if (!apagar) {
  console.log('só contei: APAGAR=1 apaga');
  process.exit(0);
}

// um PATCH na raiz com null apaga vários caminhos de uma vez; de 100 em 100 salas
for (let i = 0; i < vencidas.length; i += 100) {
  const lote = Object.fromEntries(
    vencidas.slice(i, i + 100).flatMap((id) => [`rooms/${id}`, `pix/${id}`, `fotos/${id}`].map((k) => [k, null])),
  );
  const p = await fetch(`${db}/.json?${tok}`, { method: 'PATCH', body: JSON.stringify(lote) });
  if (!p.ok) throw new Error(`apagar: HTTP ${p.status} ${await p.text()}`);
}
console.log(`${vencidas.length} eventos apagados`);

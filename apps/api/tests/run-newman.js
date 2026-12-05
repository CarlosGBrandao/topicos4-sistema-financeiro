import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  appendFileSync,
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import newman from 'newman';

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const collectionPath = path.join(apiRoot, 'tests', 'postman', 'loan-api.postman_collection.json');
const reportPath = path.join(apiRoot, 'api-test.log');
const historyLogPath = path.join(apiRoot, 'api-test-history.log');

const appendRunRecord = (caseId, summary) => {
  const { requests, assertions } = summary.run.stats;
  const failures = summary.run.failures.map(
    ({ error }) => `  FAIL ${error.test}: ${error.message}`,
  );
  const status = summary.run.failures.length > 0 ? 'FAIL' : 'PASS';
  const record = [
    `[${new Date().toISOString()}] Newman ${caseId} ${status}`,
    `Requests: ${requests.total}; assertions: ${assertions.total - assertions.failed}/${assertions.total} passed; failures: ${assertions.failed}`,
    ...failures,
    '',
  ].join('\n');

  appendFileSync(historyLogPath, `${record}\n`, 'utf8');
};

const getAvailablePort = async () => {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
};

const createLoanFixture = (prisma, { cpf, paymentDate }) =>
  prisma.loan.create({
    data: {
      client: {
        create: {
          fullName: `Cliente ${cpf}`,
          cpf,
          rg: 'MG-1234',
          primaryPhone: '92981997796',
          residentialAddress: 'Rua de Teste',
          workAddress: 'Rua de Teste',
          origin: 'INDICACAO',
        },
      },
      orgao: 'ORGAO_1',
      paymentDate,
      principal: 1000,
      interestPercent: 30,
      status: 'PENDENTE',
      totalWithInterest: 1300,
      interestAmount: 300,
      ceoShareType: 'PERCENT',
      ceoShareValue: 30,
      ceoSharePercent: 30,
      ceoShareAmount: 90,
      overdue: false,
    },
  });

const seedDatabase = async (databaseUrl) => {
  process.env.DATABASE_URL = databaseUrl;
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();

  try {
    await prisma.user.create({
      data: {
        name: 'Joao Silva',
        email: 'api-test@example.com',
        passwordHash: await bcrypt.hash('test-password', 4),
        role: 'CEO',
      },
    });
    const partner = await prisma.partner.create({ data: { name: 'Felipe' } });
    const overdueDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const futureDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

    const overdueLoan = await createLoanFixture(prisma, {
      cpf: '90000000001',
      paymentDate: overdueDate,
    });
    const completedLoan = await createLoanFixture(prisma, {
      cpf: '90000000002',
      paymentDate: overdueDate,
    });
    const cancelableLoan = await createLoanFixture(prisma, {
      cpf: '90000000003',
      paymentDate: overdueDate,
    });
    const futureLoan = await createLoanFixture(prisma, {
      cpf: '90000000004',
      paymentDate: futureDate,
    });

    return {
      partner,
      overdueLoan,
      completedLoan,
      cancelableLoan,
      futureLoan,
    };
  } finally {
    await prisma.$disconnect();
  }
};

const waitForApi = async (apiProcess, baseUrl) => {
  const timeoutAt = Date.now() + 20000;
  let lastError;

  while (Date.now() < timeoutAt) {
    if (apiProcess.exitCode !== null) {
      throw new Error(`API encerrou antes de ficar disponível (código ${apiProcess.exitCode}).`);
    }

    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
      lastError = new Error(`Health check retornou HTTP ${response.status}.`);
    } catch (error) {
      lastError = error;
    }

    await delay(250);
  }

  throw new Error(`API não ficou disponível em ${baseUrl}: ${lastError?.message ?? 'timeout'}`);
};

const stopApi = async (apiProcess) => {
  if (!apiProcess || apiProcess.exitCode !== null) return;
  const exited = once(apiProcess, 'exit');
  apiProcess.kill();
  await exited;
};

const runIsolatedCase = async (collection, caseId, caseItems, setupItem) => {
  const testDirectory = mkdtempSync(path.join(os.tmpdir(), 'amigao-newman-'));
  const schemaPath = path.join(testDirectory, 'schema.prisma');
  const databasePath = path.join(testDirectory, 'test.db');
  const databaseUrl = `file:${databasePath.replace(/\\/g, '/')}`;
  const testEnvironment = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: 'newman-api-test-secret',
    WEB_ORIGIN: '*',
    CEO_EMAIL: '',
    CEO_PASSWORD: '',
  };
  let apiProcess;
  let exitCode = 0;

  try {
    copyFileSync(path.join(apiRoot, 'prisma', 'schema.prisma'), schemaPath);
    const prismaCli = path.join(apiRoot, 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(
      process.execPath,
      [prismaCli, 'db', 'push', '--schema', schemaPath, '--skip-generate'],
      { cwd: testDirectory, env: testEnvironment, stdio: 'inherit' },
    );

    const fixtures = await seedDatabase(databaseUrl);
    const port = await getAvailablePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    apiProcess = spawn(process.execPath, ['src/index.js'], {
      cwd: apiRoot,
      env: { ...testEnvironment, PORT: String(port) },
      stdio: 'inherit',
      windowsHide: true,
    });
    await waitForApi(apiProcess, baseUrl);

    const environment = {
      name: 'API Newman test environment',
      values: [
        { key: 'baseUrl', value: baseUrl, enabled: true },
        { key: 'email', value: 'api-test@example.com', enabled: true },
        { key: 'password', value: 'test-password', enabled: true },
        { key: 'partnerId', value: fixtures.partner.id, enabled: true },
        { key: 'overdueLoanId', value: fixtures.overdueLoan.id, enabled: true },
        { key: 'completedLoanId', value: fixtures.completedLoan.id, enabled: true },
        { key: 'cancelableLoanId', value: fixtures.cancelableLoan.id, enabled: true },
        { key: 'futureLoanId', value: fixtures.futureLoan.id, enabled: true },
        { key: 'baselineLoanCount', value: '4', enabled: true },
      ],
    };

    const isolatedCollection = {
      ...collection,
      item: [setupItem, ...caseItems],
    };
    const summary = await new Promise((resolve, reject) => {
      newman.run(
        {
          collection: isolatedCollection,
          environment,
          reporters: ['json'],
          reporter: { json: { export: path.join(testDirectory, 'newman.json') } },
          timeoutRequest: 10000,
        },
        (error, result) => (error ? reject(error) : resolve(result)),
      );
    });

    return summary;
  } finally {
    try {
      await stopApi(apiProcess);
    } finally {
      rmSync(testDirectory, { recursive: true, force: true });
    }
  }
};

const run = async () => {
  const collection = JSON.parse(readFileSync(collectionPath, 'utf8'));
  const setupItem = collection.item.find(
    (item) => item.name === '[SETUP] autentica usuário de teste',
  );
  if (!setupItem) throw new Error('A coleção não contém a requisição de autenticação de setup.');

  const cases = new Map();
  for (const item of collection.item) {
    const match = item.name.match(/^\[API-(CT-\d{2})\]/);
    if (!match) continue;

    const [, caseId] = match;
    if (!cases.has(caseId)) cases.set(caseId, []);
    cases.get(caseId).push(item);
  }
  if (cases.size === 0) throw new Error('A coleção não contém casos API-CT para executar.');

  const reports = [];
  let totalRequests = 0;
  let totalAssertions = 0;
  let failedAssertions = 0;

  for (const [caseId, caseItems] of cases) {
    const summary = await runIsolatedCase(collection, caseId, caseItems, setupItem);
    const { requests, assertions } = summary.run.stats;
    const passedAssertions = assertions.total - assertions.failed;
    totalRequests += requests.total;
    totalAssertions += assertions.total;
    failedAssertions += assertions.failed;
    reports.push({ caseId, run: summary.run });
    appendRunRecord(caseId, summary);

    console.log(
      `${caseId}: ${requests.total} requests; ${passedAssertions}/${assertions.total} assertions passed.`,
    );
    for (const { error } of summary.run.failures) {
      console.error(`  FAIL ${error.test}: ${error.message}`);
    }
  }

  writeFileSync(
    reportPath,
    JSON.stringify({ collection: collection.info.name, runs: reports }, null, 2),
    'utf8',
  );
  console.log(
    `Newman total: ${cases.size} casos; ${totalRequests} requests; ${totalAssertions - failedAssertions}/${totalAssertions} assertions passed; ${failedAssertions} failed.`,
  );
  process.exitCode = failedAssertions > 0 ? 1 : 0;
};

run().catch((error) => {
  appendFileSync(
    historyLogPath,
    `[${new Date().toISOString()}] Newman ERROR\n${error.stack ?? error}\n\n`,
    'utf8',
  );
  console.error(error);
  process.exitCode = 1;
});

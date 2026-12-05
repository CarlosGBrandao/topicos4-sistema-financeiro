import { expect, test } from '@playwright/test';

const profile = {
  id: 'ceo-playwright',
  name: 'CEO Playwright',
  email: 'ceo@example.com',
  role: 'CEO',
};

const partner = {
  id: 'partner-felipe',
  name: 'Felipe',
  active: true,
};

const ceos = [{ ...profile }];
const manualTestDate = new Date('2026-09-22T12:00:00');

function makeLoanFixture(payload) {
  const principal = Number(payload.principal);
  const interestPercent = Number(payload.interestPercent);
  const interestAmount = Number((principal * (interestPercent / 100)).toFixed(2));

  return {
    id: 'new-loan',
    shortId: 'loan-1',
    client: {
      name: payload.client.fullName,
      cpf: payload.client.cpf,
      primaryPhone: payload.client.primaryPhone,
    },
    status: 'PENDENTE',
    overdue: false,
    canceled: false,
    orgao: payload.orgao,
    paymentDate: payload.paymentDate,
    principal,
    interestAmount,
    interestPercent,
    totalWithInterest: principal + interestAmount,
    igorShare: 0,
    rickShare: 0,
    partnerNames: payload.partnerNames,
    responsible: { name: profile.name },
    observations: payload.observations,
  };
}

async function mockApi(page, { partners = [], loginError } = {}) {
  const partnerStore = [...partners];
  const loanStore = [];
  const requests = { login: null, partner: null, loan: null };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const method = request.method();
    let body;
    let status = 200;

    if (path === '/auth/login' && method === 'POST') {
      requests.login = request.postDataJSON();
      if (loginError) {
        body = { data: null, error: loginError };
        status = 401;
      } else {
        body = { data: { token: 'playwright-token' }, error: null };
      }
    } else if (path === '/me' && method === 'GET') {
      body = { data: profile, error: null };
    } else if (path === '/me/ceos' && method === 'GET') {
      body = { data: ceos, error: null };
    } else if (path === '/dashboard/summary' && method === 'GET') {
      body = {
        data: {
          cards: {
            activePartners: partnerStore.length,
            totalYear: 0,
            interestYear: 0,
            overdueCount: 0,
            overdueTotal: 0,
          },
          charts: { annual: [], monthly: [] },
        },
        error: null,
      };
    } else if (path === '/partners' && method === 'GET') {
      body = { data: partnerStore, error: null };
    } else if (path === '/partners' && method === 'POST') {
      requests.partner = request.postDataJSON();
      const createdPartner = {
        id: 'new-partner',
        name: requests.partner.name,
        active: true,
      };
      partnerStore.unshift(createdPartner);
      body = {
        data: {
          partner: createdPartner,
          warningDuplicates: false,
          duplicates: [],
        },
        error: null,
      };
      status = 201;
    } else if (path === '/loans' && method === 'GET') {
      body = { data: { items: loanStore, total: loanStore.length }, error: null };
    } else if (path === '/loans' && method === 'POST') {
      requests.loan = request.postDataJSON();
      const partnerNames = partnerStore
        .filter((item) => requests.loan.partnerIds.includes(item.id))
        .map((item) => item.name);
      const createdLoan = makeLoanFixture({ ...requests.loan, partnerNames });
      loanStore.unshift(createdLoan);
      body = { data: createdLoan, error: null };
      status = 201;
    } else {
      await route.fulfill({
        status: 404,
        json: { data: null, error: `Unexpected ${method} ${path}` },
      });
      return;
    }

    await route.fulfill({ status, json: body });
  });

  return requests;
}

async function submitLogin(page, password = 'senha-de-teste') {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(profile.email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function loginThroughUi(page) {
  await submitLogin(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(`Bem-vindo, ${profile.name}`)).toBeVisible();
}

async function fillValidLoanForm(page) {
  await page.getByRole('button', { name: 'Novo empréstimo' }).click();
  await page.getByLabel('Nome completo do cliente').fill('André Gomes');
  await page.getByLabel('CPF do cliente').fill('00814668208');
  await page.getByLabel('RG do cliente').fill('MG-1234');
  await page.getByLabel('Telefone principal').fill('92981997796');
  await page.getByLabel('Telefone secundário').fill('92981776894');
  await page.getByLabel('Endereço residencial').fill('Rua Raimundo Sodré');
  await page.getByLabel('Endereço profissional').fill('Rua Lurdes');
  await page.getByLabel('Contato familiar', { exact: true }).fill('Mãe');
  await page.getByLabel('Telefone do contato familiar').fill('92934565217');
  await page.getByPlaceholder('Selecione a data').fill('23/10/2026');
  await page.getByPlaceholder('Selecione a data').press('Tab');
  await expect(page.getByPlaceholder('Selecione a data')).toHaveValue('23/10/2026');
  await page.getByPlaceholder('R$ 0,00').first().fill('1000');
  await page.getByLabel('Percentual de juros').fill('30');
  await page.getByLabel('Percentual de divisão dos CEOs').fill('30');
  await page.getByLabel('Parceiros envolvidos').click();
  await page.getByText(partner.name, { exact: true }).click();
  await page.getByLabel('Observações').fill('Empréstimo de teste');
}

test('[UI-FLOW-01] login e acesso ao dashboard', async ({ page }) => {
  const requests = await mockApi(page);

  await loginThroughUi(page);

  expect(requests.login).toEqual({
    email: profile.email,
    password: 'senha-de-teste',
  });
});

test('[UI-NEG-01] login inválido mantém o usuário na tela de acesso', async ({ page }) => {
  const requests = await mockApi(page, { loginError: 'Credenciais inválidas' });

  await submitLogin(page, 'senha-incorreta');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Credenciais inválidas')).toBeVisible();
  expect(requests.login).toEqual({
    email: profile.email,
    password: 'senha-incorreta',
  });
});

test('[UI-FLOW-02] login, cadastro e confirmação de parceiro', async ({ page }) => {
  const requests = await mockApi(page);

  await loginThroughUi(page);
  await page.getByRole('link', { name: 'Parceiros' }).click();
  await expect(page).toHaveURL(/\/partners$/);
  await expect(page.getByText('Nenhum parceiro encontrado.')).toBeVisible();

  await page.getByRole('button', { name: 'Novo parceiro' }).click();
  await page.getByPlaceholder('Nome', { exact: true }).fill('Parceiro Playwright');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByRole('row').filter({ hasText: 'Parceiro Playwright' })).toBeVisible();
  await expect(page.getByText('Parceiro criado')).toBeVisible();
  expect(requests.partner).toEqual({ name: 'Parceiro Playwright' });
});

test('[UI-NEG-02] cadastro de parceiro vazio mostra validação e não envia', async ({ page }) => {
  const requests = await mockApi(page);

  await loginThroughUi(page);
  await page.getByRole('link', { name: 'Parceiros' }).click();
  await page.getByRole('button', { name: 'Novo parceiro' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Nome obrigatório', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cadastrar parceiro' })).toBeVisible();
  expect(requests.partner).toBeNull();
});

test('[UI-FLOW-03] login, cadastro e exibição de empréstimo', async ({ page }) => {
  await page.clock.setFixedTime(manualTestDate);
  const requests = await mockApi(page, { partners: [partner] });

  await loginThroughUi(page);
  await page.getByRole('link', { name: 'Empréstimos' }).click();
  await expect(page).toHaveURL(/\/loans$/);
  await expect(page.getByText('Nenhum empréstimo encontrado.')).toBeVisible();

  await fillValidLoanForm(page);
  const createResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/loans' && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Cadastrar empréstimo' }).click();
  const response = await createResponse;
  expect(response.status()).toBe(201);

  await expect(page.getByText('Empréstimo criado com sucesso')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'André Gomes' })).toBeVisible();
  expect(requests.loan).toMatchObject({
    client: { fullName: 'André Gomes', cpf: '00814668208' },
    orgao: 'ORGAO_1',
    principal: 1000,
    interestPercent: 30,
    partnerIds: [partner.id],
    responsibleReceiverId: profile.id,
  });
});

test('[UI-NEG-03] empréstimo incompleto mostra validação e não envia', async ({ page }) => {
  await page.clock.setFixedTime(manualTestDate);
  const requests = await mockApi(page, { partners: [partner] });

  await loginThroughUi(page);
  await page.getByRole('link', { name: 'Empréstimos' }).click();
  await page.getByRole('button', { name: 'Novo empréstimo' }).click();
  await page.getByRole('button', { name: 'Cadastrar empréstimo' }).click();

  await expect(page.getByText('Nome obrigatório', { exact: true })).toBeVisible();
  await expect(page.getByText('CPF obrigatório', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Novo empréstimo' })).toBeVisible();
  expect(requests.loan).toBeNull();
});

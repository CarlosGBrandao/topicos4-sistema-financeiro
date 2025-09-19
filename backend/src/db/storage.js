const fs = require('fs/promises');
const path = require('path');

const DB_PATH = path.join(__dirname, '../../data/db.json');
const DEFAULT_DATA = {
  users: [],
  refreshTokens: [],
  securityEvents: [],
  partners: [],
  loans: [],
};

const ensureDatabase = async () => {
  try {
    await fs.access(DB_PATH);
  } catch (err) {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    await fs.writeFile(DB_PATH, JSON.stringify(DEFAULT_DATA, null, 2));
  }
};

const readData = async () => {
  await ensureDatabase();
  const content = await fs.readFile(DB_PATH, 'utf8');
  try {
    const parsed = JSON.parse(content);
    return { ...DEFAULT_DATA, ...parsed };
  } catch (err) {
    await fs.writeFile(DB_PATH, JSON.stringify(DEFAULT_DATA, null, 2));
    return { ...DEFAULT_DATA };
  }
};

const writeData = async (data) => {
  await ensureDatabase();
  await fs.writeFile(DB_PATH, JSON.stringify({ ...DEFAULT_DATA, ...data }, null, 2));
};

let currentQueue = Promise.resolve();

const withData = (mutator) => {
  currentQueue = currentQueue.then(async () => {
    const data = await readData();
    const cloned = JSON.parse(JSON.stringify(data));
    const result = await mutator(cloned);
    await writeData(cloned);
    return result;
  });
  return currentQueue;
};

const readOnly = async (selector) => {
  const data = await readData();
  const cloned = JSON.parse(JSON.stringify(data));
  return selector ? selector(cloned) : cloned;
};

module.exports = {
  withData,
  readOnly,
};

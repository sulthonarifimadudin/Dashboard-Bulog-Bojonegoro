import { readXlsx } from './xlsx.mjs';
import { sourceRequests } from '../config.mjs';
export async function extractExcel(config) {
  const requests = sourceRequests(config), result = {};
  for (const id of ['wetty','makloon']) {
    if (!requests[id].length) continue;
    try { result[id] = { ...readXlsx(config.files[id], requests[id]), extractedAt: new Date().toISOString(), requests: requests[id] }; }
    catch (e) { throw new Error(`${id.toUpperCase()}: ${e.message}`, { cause: e }); }
  }
  return result;
}

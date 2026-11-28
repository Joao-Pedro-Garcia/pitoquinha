// Quem está usando agora (cada pessoa tem os seus dados). O servidor roda cada pedido
// "como" a pessoa logada; tudo o que for lido/gravado durante o pedido vai para a pasta dela.
import { AsyncLocalStorage } from 'node:async_hooks';

const als = new AsyncLocalStorage();
export const runAs = (userId, fn) => als.run({ userId }, fn);
export const currentUserId = () => als.getStore()?.userId || null;

import { hasFirebase } from '../config/integration.js';
import { createDemoStore } from './demoStore.js';

// Firebase 환경변수가 있으면 Firestore, 없으면 데모(브라우저 저장)
export async function createStore() {
  if (hasFirebase) {
    const { createFirebaseStore } = await import('./firebaseStore.js');
    return createFirebaseStore();
  }
  return createDemoStore();
}

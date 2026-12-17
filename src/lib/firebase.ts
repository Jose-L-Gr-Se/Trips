import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  Timestamp,
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const message =
    'message' in error ? String((error as { message?: unknown }).message || '') : '';
  return (
    code === 'permission-denied' ||
    message.includes('Missing or insufficient permissions') ||
    message.includes('PERMISSION_DENIED')
  );
}

/** Convert structured FirestoreErrorInfo or Firebase errors into concise Spanish UI copy */
export function formatFirestoreUserMessage(
  error: unknown,
  fallback = 'No se pudo completar la operación. Inténtalo de nuevo.'
): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // Not a JSON-wrapped FirestoreErrorInfo
  }

  if (inner.includes('Quota exceeded')) {
    return 'Se ha alcanzado el límite diario gratuito de la base de datos. Se restablece automáticamente cada medianoche (hora del Pacífico).';
  }
  if (
    inner.includes('Missing or insufficient permissions') ||
    inner.includes('PERMISSION_DENIED')
  ) {
    return 'No tienes permiso para realizar esta acción o algún dato no es válido.';
  }
  if (inner.includes('the client is offline') || inner.includes('unavailable')) {
    return 'Parece que no hay conexión con la base de datos. Comprueba tu red e inténtalo de nuevo.';
  }
  if (inner.includes('auth/popup-closed-by-user')) {
    return 'Has cerrado la ventana de inicio de sesión antes de terminar.';
  }
  if (inner.includes('auth/popup-blocked')) {
    return 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para continuar.';
  }
  if (inner.includes('auth/cancelled-popup-request')) {
    return 'Ya hay una ventana de acceso abierta.';
  }
  if (inner.includes('auth/network-request-failed')) {
    return 'Error de conexión al iniciar sesión con Google. Revisa tu internet.';
  }
  if (raw === inner && raw.trim().length > 0 && !raw.startsWith('FirebaseError')) {
    return raw;
  }
  return fallback;
}

export function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

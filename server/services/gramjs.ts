// Lazy GramJS loader, mirroring the Baileys pattern in whatsapp.service.ts.
// GramJS costs ~300ms and ~37MB RSS at import; loading it only on first
// real Telegram need (connect, login, session validation) keeps idle
// memory low on the free Render plan. The module is cached after the
// first load and concurrent callers share one in-flight load.
import type { TelegramClient as TelegramClientClass, Api as ApiNamespace } from 'telegram';
import type { StringSession as StringSessionClass } from 'telegram/sessions';
import type { CustomFile as CustomFileClass } from 'telegram/client/uploads';
import type { computeCheck as computeCheckFn } from 'telegram/Password';

export type TelegramClient = InstanceType<typeof TelegramClientClass>;

export interface GramJsModule {
  TelegramClient: typeof TelegramClientClass;
  Api: typeof ApiNamespace;
  StringSession: typeof StringSessionClass;
  CustomFile: typeof CustomFileClass;
  computeCheck: typeof computeCheckFn;
}

let cachedGramJs: GramJsModule | null = null;
let gramJsPromise: Promise<GramJsModule> | null = null;

export function isGramJsLoaded(): boolean {
  return cachedGramJs !== null;
}

function tryRequireGramJs(): GramJsModule | null {
  if (cachedGramJs) return cachedGramJs;
  try {
    if (typeof require === 'function') {
      const main = require('telegram');
      const sessions = require('telegram/sessions');
      const uploads = require('telegram/client/uploads');
      const password = require('telegram/Password');
      cachedGramJs = {
        TelegramClient: main.TelegramClient,
        Api: main.Api,
        StringSession: sessions.StringSession,
        CustomFile: uploads.CustomFile,
        computeCheck: password.computeCheck,
      };
      return cachedGramJs;
    }
  } catch {
    // Fall through to native import() below.
  }
  return null;
}

export async function loadGramJs(): Promise<GramJsModule> {
  const sync = tryRequireGramJs();
  if (sync) return sync;
  if (!gramJsPromise) {
    const nativeImport = new Function('specifier', 'return import(specifier);') as (specifier: string) => Promise<any>;
    gramJsPromise = Promise.all([
      nativeImport('telegram'),
      nativeImport('telegram/sessions'),
      nativeImport('telegram/client/uploads'),
      nativeImport('telegram/Password'),
    ]).then(([main, sessions, uploads, password]) => {
      cachedGramJs = {
        TelegramClient: main.TelegramClient,
        Api: main.Api,
        StringSession: sessions.StringSession,
        CustomFile: uploads.CustomFile,
        computeCheck: password.computeCheck,
      };
      return cachedGramJs;
    }).catch(err => {
      gramJsPromise = null;
      throw err;
    });
  }
  return gramJsPromise;
}

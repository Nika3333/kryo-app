import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';

export type OAuthProviderId = 'google' | 'apple' | 'github' | 'microsoft';

export interface OAuthProviderInfo {
  id: OAuthProviderId;
  name: string;
  configured: boolean;
  envKeys: [string, string];
}

export interface OAuthProfile {
  provider: OAuthProviderId;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

const PROVIDER_META: Record<OAuthProviderId, { name: string; envKeys: [string, string] }> = {
  google: { name: 'Google', envKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] },
  apple: { name: 'Apple', envKeys: ['APPLE_CLIENT_ID', 'APPLE_CLIENT_SECRET'] },
  github: { name: 'GitHub', envKeys: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'] },
  microsoft: { name: 'Microsoft', envKeys: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'] }
};

interface PendingOAuthState {
  provider: OAuthProviderId;
  verifier: string;
  expiresAt: number;
}

const pendingStates = new Map<string, PendingOAuthState>();

const stateCleanup = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
}, 60_000);
stateCleanup.unref();

export function isValidProvider(id: string): id is OAuthProviderId {
  return id === 'google' || id === 'github' || id === 'apple' || id === 'microsoft';
}

export function getProviderCredentials(id: OAuthProviderId): {
  clientId: string;
  clientSecret: string;
} | null {
  const [idKey, secretKey] = PROVIDER_META[id].envKeys;
  const clientId = process.env[idKey]?.trim();
  const clientSecret = process.env[secretKey]?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function listOAuthProviders(): OAuthProviderInfo[] {
  return (['google', 'apple', 'github', 'microsoft'] as OAuthProviderId[]).map(id => ({
    id,
    name: PROVIDER_META[id].name,
    configured: Boolean(getProviderCredentials(id)),
    envKeys: PROVIDER_META[id].envKeys
  }));
}

export function getAppBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const host = req.headers.host || 'localhost:3001';
  return `${proto}://${host}`;
}

export function createOAuthState(provider: OAuthProviderId): { state: string; challenge: string } {
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  pendingStates.set(state, {
    provider,
    verifier,
    expiresAt: Date.now() + 10 * 60_000
  });
  return { state, challenge };
}

export function consumeOAuthState(
  state: string,
  expectedProvider: OAuthProviderId
): { verifier: string } | null {
  const entry = pendingStates.get(state);
  pendingStates.delete(state);
  if (!entry) return null;
  if (entry.provider !== expectedProvider) return null;
  if (entry.expiresAt <= Date.now()) return null;
  return { verifier: entry.verifier };
}

export function buildAuthorizeUrl(
  provider: OAuthProviderId,
  req: Request,
  state: string,
  codeChallenge: string
): string | null {
  const creds = getProviderCredentials(provider);
  if (!creds) return null;

  const redirectUri = `${getAppBaseUrl(req)}/v1/auth/oauth/${provider}/callback`;

  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account'
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  if (provider === 'github') {
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  if (provider === 'microsoft') {
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid profile email User.Read',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      response_mode: 'query'
    });
    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
  }

  if (provider === 'apple') {
    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'name email',
      response_mode: 'form_post',
      state
    });
    return `https://appleid.apple.com/auth/authorize?${params.toString()}`;
  }

  return null;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split('.');
  if (parts.length < 2) return {};
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function exchangeOAuthCode(
  provider: OAuthProviderId,
  req: Request,
  code: string,
  codeVerifier: string
): Promise<OAuthProfile> {
  const creds = getProviderCredentials(provider);
  if (!creds) {
    throw new Error(`${PROVIDER_META[provider].name} OAuth is not configured on this server`);
  }

  const redirectUri = `${getAppBaseUrl(req)}/v1/auth/oauth/${provider}/callback`;

  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier
      })
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error || 'Google token exchange failed');
    }

    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const info = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    if (!userRes.ok || !info.sub || !info.email) {
      throw new Error('Could not read Google profile');
    }
    return {
      provider: 'google',
      providerUserId: info.sub,
      email: info.email.toLowerCase(),
      emailVerified: Boolean(info.email_verified),
      name: info.name || info.email.split('@')[0]
    };
  }

  if (provider === 'github') {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: redirectUri
      })
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error || 'GitHub token exchange failed');
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'KRYO-App'
    };
    const [userRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: ghHeaders }),
      fetch('https://api.github.com/user/emails', { headers: ghHeaders })
    ]);
    const userInfo = (await userRes.json()) as {
      id?: number;
      name?: string;
      login?: string;
      email?: string;
    };
    const emails = (await emailsRes.json().catch(() => [])) as Array<{
      email: string;
      primary: boolean;
      verified: boolean;
    }>;

    const primaryVerified =
      emails.find(e => e.primary && e.verified) || emails.find(e => e.verified);
    const email = (primaryVerified?.email || userInfo.email || '').toLowerCase();
    if (!userRes.ok || !userInfo.id || !email) {
      throw new Error('GitHub account has no accessible verified email');
    }

    return {
      provider: 'github',
      providerUserId: String(userInfo.id),
      email,
      emailVerified: Boolean(primaryVerified?.verified),
      name: userInfo.name || userInfo.login || email.split('@')[0]
    };
  }

  if (provider === 'microsoft') {
    const tokenRes = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier
      })
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error || 'Microsoft token exchange failed');
    }

    const meRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const me = (await meRes.json()) as {
      id?: string;
      displayName?: string;
      mail?: string;
      userPrincipalName?: string;
    };
    const email = (me.mail || me.userPrincipalName || '').toLowerCase();
    if (!meRes.ok || !me.id || !email) {
      throw new Error('Could not read Microsoft profile');
    }
    return {
      provider: 'microsoft',
      providerUserId: me.id,
      email,
      emailVerified: true,
      name: me.displayName || email.split('@')[0]
    };
  }

  // Apple Sign In
  const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    })
  });
  const tokenData = (await tokenRes.json()) as { id_token?: string; error?: string };
  if (!tokenRes.ok || !tokenData.id_token) {
    throw new Error(tokenData.error || 'Apple token exchange failed');
  }
  const claims = decodeJwtPayload(tokenData.id_token);
  const sub = String(claims.sub || '');
  const email = String(claims.email || '').toLowerCase();
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  if (!sub || !email) {
    throw new Error('Could not read Apple identity claims');
  }
  return {
    provider: 'apple',
    providerUserId: sub,
    email,
    emailVerified,
    name: email.split('@')[0]
  };
}

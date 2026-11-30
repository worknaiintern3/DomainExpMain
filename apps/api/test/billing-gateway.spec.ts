import { BadRequestException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BillingService } from '../src/billing/billing.service';
import type { DatabaseService } from '../src/database/database.service';
import { GooglePlayCryptoService } from '../src/google-play/google-play-crypto.service';

interface BillingTestHarness {
  configDoc: Record<string, unknown> | null;
  plans: Array<Record<string, unknown>>;
  service: BillingService;
}

function createBillingHarness(): BillingTestHarness {
  const harness: {
    configDoc: Record<string, unknown> | null;
    plans: Array<Record<string, unknown>>;
  } = {
    configDoc: null,
    plans: [],
  };

  const billingConfig = {
    findOne: vi.fn(async () => harness.configDoc),
    insertOne: vi.fn(async (doc: Record<string, unknown>) => {
      harness.configDoc = { ...doc };
    }),
    updateOne: vi.fn(async (_filter: unknown, update: { $set: Record<string, unknown> }) => {
      harness.configDoc = { ...(harness.configDoc ?? {}), ...update.$set };
    }),
  };

  const billingPlans = {
    countDocuments: vi.fn(async () => harness.plans.length),
    insertMany: vi.fn(async (docs: Array<Record<string, unknown>>) => {
      harness.plans.push(...docs.map((d) => ({ ...d })));
    }),
    findOne: vi.fn(async (filter: { id?: string }) =>
      harness.plans.find((p) => p.id === filter.id) ?? null,
    ),
    find: vi.fn(() => ({
      sort: () => ({
        toArray: async () => harness.plans,
      }),
    })),
  };

  const fakeDatabase = {
    collections: {
      billingConfig,
      billingPlans,
      billingSubscriptions: {
        findOne: vi.fn(async () => null),
        find: vi.fn(() => ({ sort: () => ({ toArray: async () => [] }) })),
      },
      billingOrders: {
        findOne: vi.fn(async () => null),
        insertOne: vi.fn(async () => undefined),
      },
      users: {
        findOne: vi.fn(async () => ({
          id: 'user-1',
          email: 'user@example.test',
          displayName: 'Test User',
        })),
      },
      workspaceMembers: {
        find: vi.fn(() => ({ toArray: async () => [] })),
      },
      domains: { countDocuments: vi.fn(async () => 0) },
      servers: { countDocuments: vi.fn(async () => 0) },
    },
  } as unknown as DatabaseService;

  const crypto = new GooglePlayCryptoService();
  const service = new BillingService(fakeDatabase, crypto);
  return { ...harness, service };
}

describe('BillingService Razorpay gateway configuration', () => {
  const originalKeyId = process.env.RAZORPAY_KEY_ID;
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET;

  beforeEach(() => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
  });

  afterEach(() => {
    if (originalKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = originalKeyId;

    if (originalKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = originalKeySecret;

    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('throws descriptive 400 BadRequestException instead of 503 when gateway is unconfigured', async () => {
    const { service } = createBillingHarness();

    await expect(
      service.createRazorpayOrder('user-1', { planId: 'plan-pro', billingCycle: 'monthly' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const state = await service.getUserBillingState('user-1');
    expect(state.razorpayConfigured).toBe(false);
    expect(state.razorpayKeyId).toBeNull();
  });

  it('stores encrypted Razorpay credentials in Admin config without exposing plaintext secret', async () => {
    const harness = createBillingHarness();

    const updated = await harness.service.adminUpdateConfig({
      razorpayKeyId: 'rzp_test_admin_123',
      razorpayKeySecret: 'super_secret_value_456',
    });

    expect(updated.razorpayKeyId).toBe('rzp_test_admin_123');
    expect(updated.razorpaySecretConfigured).toBe(true);
    expect(updated.razorpaySource).toBe('database');
    expect(JSON.stringify(updated)).not.toContain('super_secret_value_456');

    const state = await harness.service.getUserBillingState('user-1');
    expect(state.razorpayConfigured).toBe(true);
    expect(state.razorpayKeyId).toBe('rzp_test_admin_123');
  });

  it('prefers environment variables over database fallback when both are set', async () => {
    const harness = createBillingHarness();
    await harness.service.adminUpdateConfig({
      razorpayKeyId: 'rzp_test_db',
      razorpayKeySecret: 'db_secret',
    });

    process.env.RAZORPAY_KEY_ID = 'rzp_test_env_override';
    process.env.RAZORPAY_KEY_SECRET = 'env_secret_override';

    const overview = await harness.service.adminGetBillingOverview();
    expect(overview.config.razorpayKeyId).toBe('rzp_test_env_override');
    expect(overview.config.razorpaySource).toBe('env');
    expect(overview.config.razorpaySecretConfigured).toBe(true);
  });
});


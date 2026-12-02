import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  BillingCycleDto,
  BillingPaywallConfigDto,
  BillingPlanDto,
  BillingSubscriptionDto,
  CreateBillingPlanRequest,
  CreateRazorpayOrderRequest,
  RazorpayOrderResponse,
  SubscribePlanRequest,
  UpdateBillingPaywallConfigRequest,
  UpdateBillingPlanRequest,
  VerifyRazorpayPaymentRequest,
} from '@domainpulse/contracts';
import type {
  BillingOrderRecord,
  BillingPaywallConfig,
  BillingPlan,
  BillingSubscriptionRecord,
} from '@domainpulse/database';

import { DatabaseService } from '../database/database.service';
import { GooglePlayCryptoService } from '../google-play/google-play-crypto.service';

const DEFAULT_CONFIG_ID = 'default';

@Injectable()
export class BillingService {
  private seedPromise: Promise<void> | null = null;
  private readonly crypto: GooglePlayCryptoService;

  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
    @Optional()
    @Inject(GooglePlayCryptoService)
    cryptoService?: GooglePlayCryptoService,
  ) {
    this.crypto = cryptoService ?? new GooglePlayCryptoService();
  }

  private async ensureSeeded(): Promise<void> {
    if (!this.seedPromise) {
      this.seedPromise = this.runSeed().finally(() => {
        this.seedPromise = null;
      });
    }
    await this.seedPromise;
  }

  private async runSeed(): Promise<void> {
    const { billingPlans, billingConfig } = this.database.collections;
    const now = new Date();

    const existingConfig = await billingConfig.findOne({ id: DEFAULT_CONFIG_ID });
    if (!existingConfig) {
      const defaultConfig: BillingPaywallConfig = {
        id: DEFAULT_CONFIG_ID,
        heading: 'Choose your plan',
        subtitle: 'Monitor more domains and unlock every Premium tool.',
        yearlyBadgeText: 'SAVE UP TO 67%',
        oneTimeDividerText: 'OR PAY ONCE',
        disclaimerText:
          'Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your store account settings. Lifetime is a one-time purchase.',
        termsUrl: 'https://domainpulse.app/terms',
        privacyUrl: 'https://domainpulse.app/privacy',
        updatedAt: now,
      };
      await billingConfig.insertOne(defaultConfig);
    }

    const planCount = await billingPlans.countDocuments();
    if (planCount === 0) {
      const defaults: BillingPlan[] = [
        {
          id: 'plan-starter',
          name: 'Starter',
          subtitle: 'Up to 50 domains',
          badgeText: null,
          planType: 'subscription',
          currencySymbol: '₹',
          monthlyPrice: 190,
          yearlyPrice: 750,
          oneTimePrice: null,
          domainLimit: 50,
          features: [
            'Monitor up to 50 domains',
            'Automated SSL & WHOIS expiry alerts',
            'DNS change detection & snapshots',
          ],
          sortOrder: 1,
          isActive: true,
          isDefaultSelected: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'plan-pro',
          name: 'Pro',
          subtitle: 'Up to 200 domains',
          badgeText: 'POPULAR',
          planType: 'subscription',
          currencySymbol: '₹',
          monthlyPrice: 380,
          yearlyPrice: 1900,
          oneTimePrice: null,
          domainLimit: 200,
          features: [
            'Monitor up to 200 domains',
            'Every Premium lookup & security tool',
            'Server uptime & SSL alerts',
            'Priority email & ticket support',
          ],
          sortOrder: 2,
          isActive: true,
          isDefaultSelected: true,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'plan-business',
          name: 'Business',
          subtitle: 'Up to 500 domains',
          badgeText: null,
          planType: 'subscription',
          currencySymbol: '₹',
          monthlyPrice: 690,
          yearlyPrice: 2900,
          oneTimePrice: null,
          domainLimit: 500,
          features: [
            'Monitor up to 500 domains',
            'Multi-workspace collaboration',
            'Advanced webhooks & alert routing',
            'Dedicated priority support',
          ],
          sortOrder: 3,
          isActive: true,
          isDefaultSelected: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'plan-lifetime',
          name: 'Lifetime',
          subtitle: '500 domains, forever · add more anytime',
          badgeText: null,
          planType: 'one_time',
          currencySymbol: '₹',
          monthlyPrice: null,
          yearlyPrice: null,
          oneTimePrice: 3850,
          domainLimit: 500,
          features: [
            '500 domains, forever',
            'Unlock every Premium tool permanently',
            'Add extra domain packs anytime',
            'One-time payment, zero renewals',
          ],
          sortOrder: 4,
          isActive: true,
          isDefaultSelected: false,
          createdAt: now,
          updatedAt: now,
        },
      ];
      await billingPlans.insertMany(defaults);
    }
  }

  private serializePlan(plan: BillingPlan): BillingPlanDto {
    return {
      id: plan.id,
      name: plan.name,
      subtitle: plan.subtitle,
      badgeText: plan.badgeText ?? null,
      planType: plan.planType,
      currencySymbol: plan.currencySymbol || '₹',
      monthlyPrice: plan.monthlyPrice ?? null,
      yearlyPrice: plan.yearlyPrice ?? null,
      oneTimePrice: plan.oneTimePrice ?? null,
      domainLimit: plan.domainLimit ?? null,
      features: Array.isArray(plan.features) ? plan.features : [],
      sortOrder: typeof plan.sortOrder === 'number' ? plan.sortOrder : 0,
      isActive: Boolean(plan.isActive),
      isDefaultSelected: Boolean(plan.isDefaultSelected),
      createdAt: new Date(plan.createdAt).toISOString(),
      updatedAt: new Date(plan.updatedAt).toISOString(),
    };
  }

  private resolveOptionalRazorpayCredentialsSync(cfg?: BillingPaywallConfig | null): {
    keyId: string | null;
    keySecret: string | null;
    source: 'env' | 'database' | 'none';
  } {
    const envKeyId = process.env.RAZORPAY_KEY_ID?.trim() || null;
    const envSecret = process.env.RAZORPAY_KEY_SECRET?.trim() || null;
    if (envKeyId && envSecret) {
      return { keyId: envKeyId, keySecret: envSecret, source: 'env' };
    }

    const dbKeyId = cfg?.razorpayKeyId?.trim() || null;
    let dbSecret: string | null = null;
    if (cfg?.razorpayKeySecretEncrypted) {
      try {
        dbSecret = this.crypto.decrypt(cfg.razorpayKeySecretEncrypted).trim() || null;
      } catch {
        dbSecret = null;
      }
    }

    if (dbKeyId && dbSecret) {
      return { keyId: dbKeyId, keySecret: dbSecret, source: 'database' };
    }

    return {
      keyId: envKeyId || dbKeyId,
      keySecret: null,
      source: 'none',
    };
  }

  private async resolveOptionalRazorpayCredentials(cfg?: BillingPaywallConfig | null) {
    const resolvedCfg =
      cfg !== undefined
        ? cfg
        : await this.database.collections.billingConfig.findOne({ id: DEFAULT_CONFIG_ID });
    return this.resolveOptionalRazorpayCredentialsSync(resolvedCfg);
  }

  private serializeConfig(cfg: BillingPaywallConfig): BillingPaywallConfigDto {
    const rp = this.resolveOptionalRazorpayCredentialsSync(cfg);
    return {
      id: cfg.id,
      heading: cfg.heading,
      subtitle: cfg.subtitle,
      yearlyBadgeText: cfg.yearlyBadgeText,
      oneTimeDividerText: cfg.oneTimeDividerText,
      disclaimerText: cfg.disclaimerText,
      termsUrl: cfg.termsUrl ?? null,
      privacyUrl: cfg.privacyUrl ?? null,
      razorpayKeyId: rp.keyId,
      razorpaySecretConfigured: Boolean(rp.keySecret),
      razorpaySource: rp.source,
      updatedAt: new Date(cfg.updatedAt).toISOString(),
    };
  }

  private serializeSubscription(sub: BillingSubscriptionRecord): BillingSubscriptionDto {
    return {
      id: sub.id,
      userId: sub.userId,
      userEmail: sub.userEmail,
      userName: sub.userName,
      planId: sub.planId,
      planName: sub.planName,
      billingCycle: sub.billingCycle,
      currencySymbol: sub.currencySymbol || '₹',
      amount: sub.amount,
      status: sub.status,
      paymentProvider: sub.paymentProvider,
      razorpayOrderId: sub.razorpayOrderId ?? null,
      razorpayPaymentId: sub.razorpayPaymentId ?? null,
      startedAt: new Date(sub.startedAt).toISOString(),
      expiresAt: sub.expiresAt ? new Date(sub.expiresAt).toISOString() : null,
      createdAt: new Date(sub.createdAt).toISOString(),
      updatedAt: new Date(sub.updatedAt).toISOString(),
    };
  }

  private async getRazorpayCredentials(): Promise<{ keyId: string; keySecret: string }> {
    const resolved = await this.resolveOptionalRazorpayCredentials();
    if (!resolved.keyId || !resolved.keySecret) {
      throw new BadRequestException(
        'Razorpay payment gateway is not configured on the API server yet. Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in server environment or Admin Panel -> Subscription & Billing.',
      );
    }
    return { keyId: resolved.keyId, keySecret: resolved.keySecret };
  }

  private currencyCodeForSymbol(symbol?: string | null): string {
    const clean = (symbol || '₹').trim();
    if (clean === '$') return 'USD';
    if (clean === '€') return 'EUR';
    if (clean === '£') return 'GBP';
    return 'INR';
  }

  private async resolvePlanAndAmount(
    planId: string,
    billingCycle: BillingCycleDto,
  ): Promise<{ plan: BillingPlan; amount: number; currency: string }> {
    const { billingPlans } = this.database.collections;
    const plan = await billingPlans.findOne({ id: planId });
    if (!plan || !plan.isActive) {
      throw new NotFoundException('Selected billing plan is unavailable.');
    }

    let amount: number | null | undefined;
    if (plan.planType === 'one_time') {
      if (billingCycle !== 'one_time') {
        throw new BadRequestException('One-time plans must use the one_time billing cycle.');
      }
      amount = plan.oneTimePrice;
    } else if (billingCycle === 'monthly') {
      amount = plan.monthlyPrice;
    } else if (billingCycle === 'yearly') {
      amount = plan.yearlyPrice;
    } else {
      throw new BadRequestException('Subscription plans require monthly or yearly billingCycle.');
    }

    if (typeof amount !== 'number' || Number.isNaN(amount) || amount < 0) {
      throw new BadRequestException('Price is not configured for the selected billing cycle.');
    }

    return {
      plan,
      amount,
      currency: this.currencyCodeForSymbol(plan.currencySymbol),
    };
  }

  private async activateSubscriptionRecord(input: {
    userId: string;
    plan: BillingPlan;
    billingCycle: BillingCycleDto;
    amount: number;
    paymentProvider: 'razorpay' | 'manual';
    razorpayOrderId?: string | null;
    razorpayPaymentId?: string | null;
  }) {
    const cols = this.database.collections;
    const user = await cols.users.findOne({ id: input.userId });
    const now = new Date();
    const expiresAt =
      input.billingCycle === 'monthly'
        ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
        : input.billingCycle === 'yearly'
          ? new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
          : null;

    await cols.billingSubscriptions.updateMany(
      { userId: input.userId, status: 'active' },
      { $set: { status: 'cancelled', updatedAt: now } },
    );

    const record: BillingSubscriptionRecord = {
      id: randomUUID(),
      userId: input.userId,
      userEmail: user?.email ?? '',
      userName: user?.displayName || user?.email?.split('@')[0] || 'User',
      planId: input.plan.id,
      planName: input.plan.name,
      billingCycle: input.billingCycle,
      currencySymbol: input.plan.currencySymbol || '₹',
      amount: input.amount,
      status: 'active',
      paymentProvider: input.paymentProvider,
      razorpayOrderId: input.razorpayOrderId ?? null,
      razorpayPaymentId: input.razorpayPaymentId ?? null,
      startedAt: now,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await cols.billingSubscriptions.insertOne(record);

    return {
      subscription: this.serializeSubscription(record),
      plan: this.serializePlan(input.plan),
      message: `Activated ${input.plan.name} (${input.billingCycle === 'one_time' ? 'Lifetime' : input.billingCycle}).`,
    };
  }

  async getPublicPaywall(activeOnly = true): Promise<{
    config: BillingPaywallConfigDto;
    plans: BillingPlanDto[];
  }> {
    await this.ensureSeeded();
    const { billingPlans, billingConfig } = this.database.collections;

    const [cfg, rawPlans] = await Promise.all([
      billingConfig.findOne({ id: DEFAULT_CONFIG_ID }),
      billingPlans
        .find(activeOnly ? { isActive: true } : {})
        .sort({ sortOrder: 1, createdAt: 1 })
        .toArray(),
    ]);

    const configDto = this.serializeConfig(
      cfg ?? {
        id: DEFAULT_CONFIG_ID,
        heading: 'Choose your plan',
        subtitle: 'Monitor more domains and unlock every Premium tool.',
        yearlyBadgeText: 'SAVE UP TO 67%',
        oneTimeDividerText: 'OR PAY ONCE',
        disclaimerText:
          'Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your store account settings. Lifetime is a one-time purchase.',
        termsUrl: 'https://domainpulse.app/terms',
        privacyUrl: 'https://domainpulse.app/privacy',
        updatedAt: new Date(),
      },
    );

    return {
      config: configDto,
      plans: rawPlans.map((p) => this.serializePlan(p)),
    };
  }

  async getUserBillingState(userId: string) {
    await this.ensureSeeded();
    const cols = this.database.collections;

    const [user, rawActiveSub, memberships] = await Promise.all([
      cols.users.findOne({ id: userId }),
      cols.billingSubscriptions.findOne(
        { userId, status: 'active' },
        { sort: { startedAt: -1 } },
      ),
      cols.workspaceMembers.find({ userId }).toArray(),
    ]);

    const workspaceIds = memberships.map((m) => m.workspaceId).filter(Boolean);
    const resourceScopeQuery = workspaceIds.length
      ? { $or: [{ workspaceId: { $in: workspaceIds } }, { userId }] }
      : { userId };

    const [domainsCount, serversCount, freeDomainDocs, freeServerDocs] = await Promise.all([
      cols.domains.countDocuments(resourceScopeQuery as any),
      cols.servers.countDocuments(resourceScopeQuery as any),
      cols.domains
        .find(
          { ...resourceScopeQuery, inventoryState: { $ne: 'ARCHIVED' } } as any,
          { projection: { id: 1 }, sort: { createdAt: 1, id: 1 } },
        )
        .limit(5)
        .toArray(),
      cols.servers
        .find(
          { ...resourceScopeQuery, inventoryState: { $ne: 'ARCHIVED' } } as any,
          { projection: { id: 1 }, sort: { createdAt: 1, id: 1 } },
        )
        .limit(5)
        .toArray(),
    ]);

    const FREE_TRIAL_DAYS = 7;
    const FREE_TRIAL_MS = FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;
    const nowDate = new Date();
    const nowMs = nowDate.getTime();
    const userAny = user as Record<string, any> | null;

    let trialStartedAt = userAny?.freeTrialStartedAt
      ? new Date(userAny.freeTrialStartedAt)
      : userAny?.createdAt
        ? new Date(userAny.createdAt)
        : null;
    let trialExpiresAt = userAny?.freeTrialExpiresAt ? new Date(userAny.freeTrialExpiresAt) : null;

    if (
      !trialStartedAt ||
      Number.isNaN(trialStartedAt.getTime()) ||
      !trialExpiresAt ||
      Number.isNaN(trialExpiresAt.getTime())
    ) {
      trialStartedAt =
        trialStartedAt && !Number.isNaN(trialStartedAt.getTime()) ? trialStartedAt : nowDate;
      trialExpiresAt = new Date(trialStartedAt.getTime() + FREE_TRIAL_MS);
      if (user) {
        await cols.users.updateOne(
          { id: userId },
          {
            $set: {
              freeTrialStartedAt: trialStartedAt,
              freeTrialExpiresAt: trialExpiresAt,
              updatedAt: nowDate,
            },
          } as any,
        );
      }
    }

    const searchedDomains: string[] = Array.isArray(userAny?.freeTrialSearchedDomains)
      ? userAny.freeTrialSearchedDomains.map((d: unknown) => String(d).toLowerCase())
      : [];

    const freeTrialActive = trialExpiresAt.getTime() > nowMs;
    const freeTrialExpired = !freeTrialActive;
    const daysRemaining = freeTrialActive
      ? Math.max(1, Math.ceil((trialExpiresAt.getTime() - nowMs) / (24 * 60 * 60 * 1000)))
      : 0;

    let validActiveSub = rawActiveSub;
    if (
      validActiveSub &&
      validActiveSub.expiresAt &&
      new Date(validActiveSub.expiresAt).getTime() <= Date.now()
    ) {
      await cols.billingSubscriptions.updateOne(
        { id: validActiveSub.id },
        { $set: { status: 'expired', updatedAt: new Date() } },
      );
      validActiveSub = null;
    }

    const currentPlan = validActiveSub
      ? await cols.billingPlans.findOne({ id: validActiveSub.planId })
      : null;

    const rp = await this.resolveOptionalRazorpayCredentials();

    return {
      billingEmail: user?.email ?? '',
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      razorpayConfigured: Boolean(rp.keyId && rp.keySecret),
      razorpayKeyId: rp.keyId,
      hasActivePlan: Boolean(validActiveSub),
      activeSubscription: validActiveSub ? this.serializeSubscription(validActiveSub) : null,
      activePlan: currentPlan ? this.serializePlan(currentPlan) : null,
      freeTrial: {
        active: freeTrialActive,
        expired: freeTrialExpired,
        startedAt: trialStartedAt.toISOString(),
        expiresAt: trialExpiresAt.toISOString(),
        daysRemaining,
        domainLimit: 5,
        serverLimit: 5,
        freeDomainIds: freeDomainDocs.map((d: any) => String(d.id)),
        freeServerIds: freeServerDocs.map((s: any) => String(s.id)),
        searchedDomains,
        canRenew: freeTrialExpired && !validActiveSub,
      },
      usage: {
        domainsCount,
        serversCount,
        workspacesCount: memberships.length,
      },
    };
  }

  async renewFreeTrial(userId: string) {
    await this.ensureSeeded();
    const cols = this.database.collections;
    const user = await cols.users.findOne({ id: userId });
    if (!user) {
      throw new NotFoundException('User not found.');
    }

    const userAny = user as Record<string, any>;
    const nowDate = new Date();
    const nowMs = nowDate.getTime();
    const existingExpiresAt = userAny?.freeTrialExpiresAt
      ? new Date(userAny.freeTrialExpiresAt)
      : null;

    if (
      existingExpiresAt &&
      !Number.isNaN(existingExpiresAt.getTime()) &&
      existingExpiresAt.getTime() > nowMs
    ) {
      throw new BadRequestException(
        'Your 7-day free access is still active. You can renew it after the 7-day period expires.',
      );
    }

    const nextExpiresAt = new Date(nowMs + 7 * 24 * 60 * 60 * 1000);
    await cols.users.updateOne(
      { id: userId },
      {
        $set: {
          freeTrialStartedAt: nowDate,
          freeTrialExpiresAt: nextExpiresAt,
          freeTrialRenewedAt: nowDate,
          updatedAt: nowDate,
        },
      } as any,
    );

    return this.getUserBillingState(userId);
  }

  async recordFreeTrialDomainLookup(userId: string, domainName: string) {
    const clean = domainName.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!clean) {
      return this.getUserBillingState(userId);
    }

    const state = await this.getUserBillingState(userId);
    if (
      state.hasActivePlan ||
      !state.freeTrial.active ||
      state.freeTrial.searchedDomains.includes(clean) ||
      state.freeTrial.searchedDomains.length >= state.freeTrial.domainLimit
    ) {
      return state;
    }

    await this.database.collections.users.updateOne(
      { id: userId },
      {
        $addToSet: { freeTrialSearchedDomains: clean },
        $set: { updatedAt: new Date() },
      } as any,
    );

    return this.getUserBillingState(userId);
  }

  async subscribeToPlan(userId: string, input: SubscribePlanRequest) {
    await this.ensureSeeded();
    const { plan, amount } = await this.resolvePlanAndAmount(input.planId, input.billingCycle);
    return this.activateSubscriptionRecord({
      userId,
      plan,
      billingCycle: input.billingCycle,
      amount,
      paymentProvider: 'manual',
    });
  }

  async createRazorpayOrder(
    userId: string,
    input: CreateRazorpayOrderRequest,
  ): Promise<RazorpayOrderResponse> {
    await this.ensureSeeded();
    const { keyId, keySecret } = await this.getRazorpayCredentials();
    const { plan, amount, currency } = await this.resolvePlanAndAmount(
      input.planId,
      input.billingCycle,
    );
    const cols = this.database.collections;
    const user = await cols.users.findOne({ id: userId });

    const amountPaise = Math.max(100, Math.round(amount * 100));
    const receipt = `dp_${Date.now()}_${userId.slice(0, 6)}`;
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    let rpResponse: Response;
    try {
      rpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency,
          receipt,
          notes: {
            userId,
            planId: plan.id,
            planName: plan.name,
            billingCycle: input.billingCycle,
          },
        }),
      });
    } catch {
      throw new BadRequestException(
        'Unable to reach Razorpay payment gateway from the API server. Please try again.',
      );
    }

    const rpBody = (await rpResponse.json().catch(() => ({}))) as {
      id?: string;
      error?: { description?: string; reason?: string };
    };

    if (!rpResponse.ok || !rpBody.id) {
      throw new BadRequestException(
        rpBody?.error?.description ||
          rpBody?.error?.reason ||
          'Unable to create Razorpay payment order. Please try again.',
      );
    }

    const now = new Date();
    const checkoutToken = randomUUID();
    const orderRecord: BillingOrderRecord = {
      id: randomUUID(),
      userId,
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      currencySymbol: plan.currencySymbol || '₹',
      currency,
      amount,
      amountPaise,
      razorpayOrderId: rpBody.id,
      razorpayPaymentId: null,
      checkoutToken,
      status: 'created',
      createdAt: now,
      updatedAt: now,
    };

    await cols.billingOrders.insertOne(orderRecord);

    return {
      orderId: rpBody.id,
      keyId,
      amount: amountPaise,
      currency,
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      checkoutToken,
      prefill: {
        name: user?.displayName || user?.email?.split('@')[0] || 'DomainExpert User',
        email: user?.email || '',
      },
    };
  }

  async verifyRazorpayPayment(
    input: VerifyRazorpayPaymentRequest,
    expectedUserId?: string,
  ) {
    await this.ensureSeeded();
    const { keySecret } = await this.getRazorpayCredentials();
    const cols = this.database.collections;

    const order = await cols.billingOrders.findOne({
      razorpayOrderId: input.razorpay_order_id,
    });
    if (!order) {
      throw new NotFoundException('Payment order not found.');
    }
    if (expectedUserId && order.userId !== expectedUserId) {
      throw new BadRequestException('Payment order does not belong to the signed-in user.');
    }

    const expectedHex = createHmac('sha256', keySecret)
      .update(`${input.razorpay_order_id}|${input.razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedHex, 'utf8');
    const providedBuf = Buffer.from(input.razorpay_signature.trim(), 'utf8');
    const isSignatureValid =
      expectedBuf.length === providedBuf.length &&
      timingSafeEqual(expectedBuf, providedBuf);

    if (!isSignatureValid) {
      await cols.billingOrders.updateOne(
        { id: order.id },
        { $set: { status: 'failed', updatedAt: new Date() } },
      );
      throw new BadRequestException('Invalid Razorpay payment signature.');
    }

    if (order.status === 'paid') {
      const existingSub = await cols.billingSubscriptions.findOne({
        userId: order.userId,
        razorpayOrderId: order.razorpayOrderId,
      });
      const plan = await cols.billingPlans.findOne({ id: order.planId });
      if (existingSub && plan) {
        return {
          verified: true,
          subscription: this.serializeSubscription(existingSub),
          plan: this.serializePlan(plan),
          message: `Activated ${plan.name}.`,
        };
      }
    }

    await cols.billingOrders.updateOne(
      { id: order.id },
      {
        $set: {
          status: 'paid',
          razorpayPaymentId: input.razorpay_payment_id,
          updatedAt: new Date(),
        },
      },
    );

    const plan = await cols.billingPlans.findOne({ id: order.planId });
    if (!plan) {
      throw new NotFoundException('Associated billing plan no longer exists.');
    }

    const activation = await this.activateSubscriptionRecord({
      userId: order.userId,
      plan,
      billingCycle: order.billingCycle,
      amount: order.amount,
      paymentProvider: 'razorpay',
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: input.razorpay_payment_id,
    });

    return {
      verified: true,
      ...activation,
    };
  }

  async verifyRazorpayBrowserCallback(
    orderId: string,
    checkoutToken: string,
    input: VerifyRazorpayPaymentRequest,
  ) {
    const { billingOrders } = this.database.collections;
    const order = await billingOrders.findOne({
      razorpayOrderId: orderId,
      checkoutToken,
    });
    if (!order) {
      throw new BadRequestException('Invalid or expired Razorpay checkout session.');
    }
    return this.verifyRazorpayPayment(input, order.userId);
  }

  async getRazorpayOrderStatus(userId: string, orderId: string) {
    const { billingOrders } = this.database.collections;
    const order = await billingOrders.findOne({
      userId,
      razorpayOrderId: orderId,
    });
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    return {
      orderId: order.razorpayOrderId,
      status: order.status,
      paymentId: order.razorpayPaymentId ?? null,
      hasActivePlan: order.status === 'paid',
    };
  }

  async renderMobileRazorpayCheckoutHtml(
    orderId: string,
    checkoutToken: string,
    redirectUrl?: string,
  ): Promise<string> {
    await this.ensureSeeded();
    const { keyId } = await this.getRazorpayCredentials();
    const cols = this.database.collections;
    const order = await cols.billingOrders.findOne({
      razorpayOrderId: orderId,
      checkoutToken,
    });
    if (!order) {
      throw new NotFoundException('Checkout session expired or invalid.');
    }

    const user = await cols.users.findOne({ id: order.userId });
    const safeRedirect =
      redirectUrl &&
      /^(domainpulse|exp|exps|https?):\/\//i.test(redirectUrl.trim())
        ? redirectUrl.trim()
        : '';

    const cycleLabel =
      order.billingCycle === 'one_time'
        ? 'Lifetime'
        : order.billingCycle === 'yearly'
          ? 'Yearly'
          : 'Monthly';

    const payloadJson = JSON.stringify({
      keyId,
      orderId: order.razorpayOrderId,
      checkoutToken: order.checkoutToken,
      amount: order.amountPaise,
      currency: order.currency,
      planName: `${order.planName} (${cycleLabel})`,
      prefillName: user?.displayName || 'DomainExpert User',
      prefillEmail: user?.email || '',
      redirectUrl: safeRedirect,
      alreadyPaid: order.status === 'paid',
    }).replace(/<\/script/gi, '<\\/script');

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
  <title>DomainExpert Payment</title>
  <style>
    body{margin:0;min-height:100vh;background:#13141B;color:#F5F6FA;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;}
    .card{max-width:420px;width:100%;background:#1A1C26;border:1px solid #292C3A;border-radius:20px;padding:28px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.45);}
    h1{font-size:20px;margin:0 0 8px;font-weight:700;}
    p{font-size:14px;color:#959CB0;margin:0 0 22px;line-height:1.5;}
    .btn{display:inline-block;width:100%;border:0;border-radius:999px;padding:14px 18px;font-size:15px;font-weight:700;background:#F3F4F6;color:#11131A;cursor:pointer;}
    .btn-secondary{margin-top:10px;background:transparent;color:#959CB0;border:1px solid #292C3A;}
    .status{margin-top:14px;font-size:13px;color:#34d399;font-weight:600;}
    .error{color:#fca5a5;}
  </style>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <div class="card">
    <h1 id="title">DomainExpert Checkout</h1>
    <p id="subtitle">Launching secure Razorpay payment for <strong id="planLabel">your plan</strong>...</p>
    <button id="payBtn" class="btn" type="button">Pay with Razorpay</button>
    <button id="cancelBtn" class="btn btn-secondary" type="button">Cancel &amp; Return</button>
    <div id="statusMsg" class="status"></div>
  </div>
  <script>
    const cfg = ${payloadJson};
    const statusEl = document.getElementById('statusMsg');
    document.getElementById('planLabel').textContent = cfg.planName;
    function goBack(status, extra) {
      if (!cfg.redirectUrl) return;
      const sep = cfg.redirectUrl.indexOf('?') >= 0 ? '&' : '?';
      window.location.href = cfg.redirectUrl + sep + 'status=' + encodeURIComponent(status) + '&orderId=' + encodeURIComponent(cfg.orderId) + (extra || '');
    }
    async function verifyAndFinish(rzpResp) {
      statusEl.className = 'status';
      statusEl.textContent = 'Verifying payment signature...';
      try {
        const res = await fetch('/api/v1/billing/razorpay/complete-browser', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            checkoutToken: cfg.checkoutToken,
            razorpay_order_id: rzpResp.razorpay_order_id,
            razorpay_payment_id: rzpResp.razorpay_payment_id,
            razorpay_signature: rzpResp.razorpay_signature
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.verified) {
          statusEl.className = 'status error';
          statusEl.textContent = data.message || data.detail || 'Payment verification failed.';
          return;
        }
        statusEl.textContent = 'Payment successful! Unlocking all features...';
        setTimeout(() => goBack('success'), 600);
      } catch (e) {
        statusEl.className = 'status error';
        statusEl.textContent = 'Network error while verifying payment.';
      }
    }
    function launchRazorpay() {
      if (cfg.alreadyPaid) {
        statusEl.textContent = 'Payment already completed!';
        goBack('success');
        return;
      }
      if (typeof Razorpay !== 'function') {
        statusEl.className = 'status error';
        statusEl.textContent = 'Razorpay script failed to load. Check internet connection.';
        return;
      }
      const rzp = new Razorpay({
        key: cfg.keyId,
        amount: cfg.amount,
        currency: cfg.currency,
        name: 'DomainExpert',
        description: cfg.planName,
        order_id: cfg.orderId,
        prefill: { name: cfg.prefillName, email: cfg.prefillEmail },
        theme: { color: '#2563EB' },
        handler: function (resp) { void verifyAndFinish(resp); },
        modal: {
          ondismiss: function () {
            statusEl.className = 'status';
            statusEl.textContent = 'Checkout closed.';
          }
        }
      });
      rzp.on('payment.failed', function (resp) {
        statusEl.className = 'status error';
        statusEl.textContent = (resp && resp.error && resp.error.description) || 'Payment failed.';
      });
      rzp.open();
    }
    document.getElementById('payBtn').addEventListener('click', launchRazorpay);
    document.getElementById('cancelBtn').addEventListener('click', () => goBack('cancelled'));
    window.addEventListener('load', () => { setTimeout(launchRazorpay, 250); });
  </script>
</body>
</html>`;
  }

  async restorePurchase(userId: string) {
    await this.ensureSeeded();
    const { billingSubscriptions } = this.database.collections;

    const latestActive = await billingSubscriptions.findOne(
      { userId, status: 'active' },
      { sort: { startedAt: -1 } },
    );

    if (!latestActive) {
      return {
        restored: false,
        subscription: null,
        message: 'No active subscription or lifetime purchase found for this account.',
      };
    }

    return {
      restored: true,
      subscription: this.serializeSubscription(latestActive),
      message: `Restored ${latestActive.planName} plan.`,
    };
  }

  async adminGetBillingOverview() {
    const { config, plans } = await this.getPublicPaywall(false);
    const { billingSubscriptions } = this.database.collections;

    const activeSubs = await billingSubscriptions
      .find({ status: 'active' })
      .sort({ startedAt: -1 })
      .toArray();

    return {
      config,
      plans,
      stats: {
        totalPlans: plans.length,
        activePlans: plans.filter((p) => p.isActive).length,
        activeSubscribers: activeSubs.length,
        lifetimeHolders: activeSubs.filter((s) => s.billingCycle === 'one_time').length,
      },
    };
  }

  async adminUpdateConfig(input: UpdateBillingPaywallConfigRequest): Promise<BillingPaywallConfigDto> {
    await this.ensureSeeded();
    const { billingConfig } = this.database.collections;
    const existing = await billingConfig.findOne({ id: DEFAULT_CONFIG_ID });
    const now = new Date();

    const trimmedKeyId =
      input.razorpayKeyId !== undefined
        ? input.razorpayKeyId?.trim() || null
        : (existing?.razorpayKeyId ?? null);

    let nextEncryptedSecret = existing?.razorpayKeySecretEncrypted ?? null;
    if (input.razorpayKeySecret === null) {
      nextEncryptedSecret = null;
    } else if (typeof input.razorpayKeySecret === 'string' && input.razorpayKeySecret.trim()) {
      nextEncryptedSecret = this.crypto.encrypt(input.razorpayKeySecret.trim());
    }

    const updated: BillingPaywallConfig = {
      id: DEFAULT_CONFIG_ID,
      heading: input.heading ?? existing?.heading ?? 'Choose your plan',
      subtitle:
        input.subtitle ??
        existing?.subtitle ??
        'Monitor more domains and unlock every Premium tool.',
      yearlyBadgeText: input.yearlyBadgeText ?? existing?.yearlyBadgeText ?? 'SAVE UP TO 67%',
      oneTimeDividerText: input.oneTimeDividerText ?? existing?.oneTimeDividerText ?? 'OR PAY ONCE',
      disclaimerText:
        input.disclaimerText ??
        existing?.disclaimerText ??
        'Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period.',
      termsUrl: input.termsUrl !== undefined ? input.termsUrl : (existing?.termsUrl ?? null),
      privacyUrl: input.privacyUrl !== undefined ? input.privacyUrl : (existing?.privacyUrl ?? null),
      razorpayKeyId: trimmedKeyId,
      razorpayKeySecretEncrypted: nextEncryptedSecret,
      updatedAt: now,
    };

    await billingConfig.updateOne(
      { id: DEFAULT_CONFIG_ID },
      { $set: updated },
      { upsert: true },
    );

    return this.serializeConfig(updated);
  }

  async adminCreatePlan(input: CreateBillingPlanRequest): Promise<BillingPlanDto> {
    await this.ensureSeeded();
    const { billingPlans } = this.database.collections;
    const now = new Date();

    if (input.isDefaultSelected) {
      await billingPlans.updateMany(
        { isDefaultSelected: true },
        { $set: { isDefaultSelected: false, updatedAt: now } },
      );
    }

    const plan: BillingPlan = {
      id: `plan-${randomUUID().slice(0, 8)}`,
      name: input.name.trim(),
      subtitle: input.subtitle.trim(),
      badgeText: input.badgeText ? input.badgeText.trim() : null,
      planType: input.planType,
      currencySymbol: input.currencySymbol || '₹',
      monthlyPrice: input.planType === 'subscription' ? (input.monthlyPrice ?? null) : null,
      yearlyPrice: input.planType === 'subscription' ? (input.yearlyPrice ?? null) : null,
      oneTimePrice: input.planType === 'one_time' ? (input.oneTimePrice ?? null) : null,
      domainLimit: input.domainLimit ?? null,
      features: input.features ?? [],
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
      isDefaultSelected: input.isDefaultSelected ?? false,
      createdAt: now,
      updatedAt: now,
    };

    await billingPlans.insertOne(plan);
    return this.serializePlan(plan);
  }

  async adminUpdatePlan(id: string, input: UpdateBillingPlanRequest): Promise<BillingPlanDto> {
    await this.ensureSeeded();
    const { billingPlans } = this.database.collections;
    const existing = await billingPlans.findOne({ id });
    if (!existing) {
      throw new NotFoundException('Billing plan not found.');
    }

    const now = new Date();
    if (input.isDefaultSelected === true) {
      await billingPlans.updateMany(
        { id: { $ne: id }, isDefaultSelected: true },
        { $set: { isDefaultSelected: false, updatedAt: now } },
      );
    }

    const nextType = input.planType ?? existing.planType;
    const updateDoc: Partial<BillingPlan> = {
      name: input.name !== undefined ? input.name.trim() : existing.name,
      subtitle: input.subtitle !== undefined ? input.subtitle.trim() : existing.subtitle,
      badgeText:
        input.badgeText !== undefined
          ? (input.badgeText ? input.badgeText.trim() : null)
          : (existing.badgeText ?? null),
      planType: nextType,
      currencySymbol: input.currencySymbol ?? existing.currencySymbol,
      monthlyPrice:
        nextType === 'subscription'
          ? (input.monthlyPrice !== undefined ? input.monthlyPrice : (existing.monthlyPrice ?? null))
          : null,
      yearlyPrice:
        nextType === 'subscription'
          ? (input.yearlyPrice !== undefined ? input.yearlyPrice : (existing.yearlyPrice ?? null))
          : null,
      oneTimePrice:
        nextType === 'one_time'
          ? (input.oneTimePrice !== undefined ? input.oneTimePrice : (existing.oneTimePrice ?? null))
          : null,
      domainLimit:
        input.domainLimit !== undefined ? input.domainLimit : (existing.domainLimit ?? null),
      features: input.features !== undefined ? input.features : existing.features,
      sortOrder: input.sortOrder !== undefined ? input.sortOrder : existing.sortOrder,
      isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
      isDefaultSelected:
        input.isDefaultSelected !== undefined
          ? input.isDefaultSelected
          : existing.isDefaultSelected,
      updatedAt: now,
    };

    await billingPlans.updateOne({ id }, { $set: updateDoc });
    const saved = await billingPlans.findOne({ id });
    if (!saved) {
      throw new NotFoundException('Billing plan not found after update.');
    }
    return this.serializePlan(saved);
  }

  async adminDeletePlan(id: string) {
    const { billingPlans } = this.database.collections;
    const res = await billingPlans.deleteOne({ id });
    if (!res.deletedCount) {
      throw new NotFoundException('Billing plan not found.');
    }
    return { deleted: true, id };
  }

  async adminListSubscriptions(limit = 50) {
    await this.ensureSeeded();
    const { billingSubscriptions } = this.database.collections;
    const items = await billingSubscriptions
      .find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return {
      items: items.map((s) => this.serializeSubscription(s)),
      total: items.length,
    };
  }
}


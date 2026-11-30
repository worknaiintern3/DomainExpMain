import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BillingPaywallConfigDto,
  BillingPlanDto,
  BillingSubscriptionDto,
  CreateBillingPlanRequest,
  SubscribePlanRequest,
  UpdateBillingPaywallConfigRequest,
  UpdateBillingPlanRequest,
} from '@domainpulse/contracts';
import type {
  BillingPaywallConfig,
  BillingPlan,
  BillingSubscriptionRecord,
} from '@domainpulse/database';

import { DatabaseService } from '../database/database.service';

const DEFAULT_CONFIG_ID = 'default';

@Injectable()
export class BillingService {
  private seedPromise: Promise<void> | null = null;

  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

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

  private serializeConfig(cfg: BillingPaywallConfig): BillingPaywallConfigDto {
    return {
      id: cfg.id,
      heading: cfg.heading,
      subtitle: cfg.subtitle,
      yearlyBadgeText: cfg.yearlyBadgeText,
      oneTimeDividerText: cfg.oneTimeDividerText,
      disclaimerText: cfg.disclaimerText,
      termsUrl: cfg.termsUrl ?? null,
      privacyUrl: cfg.privacyUrl ?? null,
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
      startedAt: new Date(sub.startedAt).toISOString(),
      expiresAt: sub.expiresAt ? new Date(sub.expiresAt).toISOString() : null,
      createdAt: new Date(sub.createdAt).toISOString(),
      updatedAt: new Date(sub.updatedAt).toISOString(),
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

    const [user, activeSub, memberships, domainsCount, serversCount] = await Promise.all([
      cols.users.findOne({ id: userId }),
      cols.billingSubscriptions.findOne(
        { userId, status: 'active' },
        { sort: { startedAt: -1 } },
      ),
      cols.workspaceMembers.find({ userId }).toArray(),
      cols.domains.countDocuments({ userId }),
      cols.servers.countDocuments({ userId }),
    ]);

    const currentPlan = activeSub
      ? await cols.billingPlans.findOne({ id: activeSub.planId })
      : null;

    return {
      billingEmail: user?.email ?? '',
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      activeSubscription: activeSub ? this.serializeSubscription(activeSub) : null,
      activePlan: currentPlan ? this.serializePlan(currentPlan) : null,
      usage: {
        domainsCount,
        serversCount,
        workspacesCount: memberships.length,
      },
    };
  }

  async subscribeToPlan(userId: string, input: SubscribePlanRequest) {
    await this.ensureSeeded();
    const cols = this.database.collections;

    const plan = await cols.billingPlans.findOne({ id: input.planId });
    if (!plan || !plan.isActive) {
      throw new NotFoundException('Selected billing plan is unavailable.');
    }

    let amount: number | null | undefined;
    if (plan.planType === 'one_time') {
      if (input.billingCycle !== 'one_time') {
        throw new BadRequestException('One-time plans must use the one_time billing cycle.');
      }
      amount = plan.oneTimePrice;
    } else {
      if (input.billingCycle === 'monthly') {
        amount = plan.monthlyPrice;
      } else if (input.billingCycle === 'yearly') {
        amount = plan.yearlyPrice;
      } else {
        throw new BadRequestException('Subscription plans require monthly or yearly billingCycle.');
      }
    }

    if (typeof amount !== 'number' || Number.isNaN(amount) || amount < 0) {
      throw new BadRequestException('Price is not configured for the selected billing cycle.');
    }

    const user = await cols.users.findOne({ id: userId });
    const now = new Date();
    const expiresAt =
      input.billingCycle === 'monthly'
        ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
        : input.billingCycle === 'yearly'
          ? new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
          : null;

    await cols.billingSubscriptions.updateMany(
      { userId, status: 'active' },
      { $set: { status: 'cancelled', updatedAt: now } },
    );

    const record: BillingSubscriptionRecord = {
      id: randomUUID(),
      userId,
      userEmail: user?.email ?? '',
      userName: user?.displayName || user?.email?.split('@')[0] || 'User',
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      currencySymbol: plan.currencySymbol || '₹',
      amount,
      status: 'active',
      startedAt: now,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await cols.billingSubscriptions.insertOne(record);

    return {
      subscription: this.serializeSubscription(record),
      plan: this.serializePlan(plan),
      message: `Activated ${plan.name} (${input.billingCycle === 'one_time' ? 'Lifetime' : input.billingCycle}).`,
    };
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


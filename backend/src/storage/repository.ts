import type {
  AiBudgetSnapshot,
  ApprovalMode,
  BeloDebitEntry,
  BeloTransactionAnalyticsSummary,
  FinancialCadence,
  FinancialCashflowItem,
  FinancialCashflowItemType,
  FinancialConfirmationStatus,
  FinancialDataSource,
  FinancialProfileRecord,
  FinancialUncertaintyLevel,
  IncomeStability,
  OperationLifecycleState,
  PayFrequency,
  StoredImmutableProposal,
  WorkModality,
} from "../../../src/domain/contracts";
import type {
  Commitment,
  ExpectedIncome,
  Goal,
  ProposalStatus,
} from "../../../src/demo/types";
import {
  addDecimalStrings,
  compareDecimalStrings,
  subDecimalStrings,
} from "../../../src/domain/decimalMoney";

export interface ISqlCursor<T> {
  toArray(): T[];
}

export interface ISqlExecutor {
  exec<T = Record<string, unknown>>(
    query: string,
    ...bindings: unknown[]
  ): ISqlCursor<T>;
}

interface ProposalRow {
  proposal_id: string;
  account_id: string;
  snapshot_version: number;
  kind: StoredImmutableProposal["kind"];
  belo_tx_id: string;
  amount_usd_cents: number;
  source_currency: string;
  source_amount_decimal: string;
  target_currency: string | null;
  target_amount_decimal: string | null;
  debits_json: string;
  fee_decimal: string | null;
  exchange_rate: string | null;
  recipient_label: string | null;
  recipient_address: string | null;
  recipient_rail: string | null;
  reason: string;
  lifecycle_state: OperationLifecycleState;
  status: ProposalStatus;
  approval_mode: ApprovalMode | null;
  approval_url: string | null;
  approval_expires_at: string | null;
  reference_id: string | null;
  block_reason: string | null;
  created_at_iso: string;
  expires_at_iso: string;
}

function rowToProposal(row: ProposalRow): StoredImmutableProposal {
  let debits: BeloDebitEntry[] = [];
  try {
    debits = JSON.parse(row.debits_json) as BeloDebitEntry[];
  } catch {
    debits = [];
  }
  return {
    proposalId: row.proposal_id,
    accountId: row.account_id,
    snapshotVersion: Number(row.snapshot_version),
    kind: row.kind,
    beloTransactionId: row.belo_tx_id,
    amountUsdCents: Number(row.amount_usd_cents),
    sourceCurrency: row.source_currency,
    sourceAmountDecimal: row.source_amount_decimal,
    targetCurrency: row.target_currency ?? undefined,
    targetAmountDecimal: row.target_amount_decimal ?? undefined,
    debits,
    feeDecimal: row.fee_decimal ?? undefined,
    exchangeRate: row.exchange_rate ?? undefined,
    recipientLabel: row.recipient_label ?? undefined,
    recipientAddress: row.recipient_address ?? undefined,
    recipientRail: row.recipient_rail ?? undefined,
    reason: row.reason,
    lifecycleState: row.lifecycle_state,
    status: row.status,
    approvalMode: row.approval_mode ?? undefined,
    approvalUrl: row.approval_url ?? undefined,
    approvalExpiresAt: row.approval_expires_at ?? undefined,
    referenceId: row.reference_id ?? undefined,
    blockReason: row.block_reason ?? undefined,
    createdAtIso: row.created_at_iso,
    expiresAtIso: row.expires_at_iso,
  };
}

export class AccountRepository {
  private readonly sql: ISqlExecutor;

  constructor(sql: ISqlExecutor) {
    this.sql = sql;
  }

  private ensureColumn(table: string, columnDef: string): void {
    try {
      this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
    } catch {
      // Column already exists in persisted Durable Object SQLite — ignore.
    }
  }

  initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS proposals (
        proposal_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        snapshot_version INTEGER NOT NULL,
        kind TEXT NOT NULL,
        belo_tx_id TEXT NOT NULL,
        amount_usd_cents INTEGER NOT NULL,
        source_currency TEXT NOT NULL,
        source_amount_decimal TEXT NOT NULL,
        target_currency TEXT,
        target_amount_decimal TEXT,
        debits_json TEXT NOT NULL,
        fee_decimal TEXT,
        exchange_rate TEXT,
        recipient_label TEXT,
        recipient_address TEXT,
        recipient_rail TEXT,
        reason TEXT NOT NULL,
        lifecycle_state TEXT NOT NULL,
        status TEXT NOT NULL,
        approval_mode TEXT,
        approval_url TEXT,
        approval_expires_at TEXT,
        reference_id TEXT,
        block_reason TEXT,
        created_at_iso TEXT NOT NULL,
        expires_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS idempotency_records (
        idempotency_key TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        proposal_id TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS ai_budget_ledger (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        spent_usd TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL,
        completion_tokens INTEGER NOT NULL,
        updated_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS pix_recipient_cache (
        pix_key TEXT PRIMARY KEY,
        recipient_name TEXT NOT NULL,
        cached_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS account_flags (
        flag_key TEXT PRIMARY KEY,
        flag_value TEXT NOT NULL,
        updated_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS audit_events (
        event_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        proposal_id TEXT,
        summary TEXT NOT NULL,
        created_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS offer_search_cache (
        cache_key TEXT PRIMARY KEY,
        response_json TEXT NOT NULL,
        cached_at_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS financial_profile (
        account_id TEXT PRIMARY KEY,
        occupation TEXT,
        work_modality TEXT NOT NULL,
        income_stability TEXT NOT NULL,
        pay_frequency TEXT NOT NULL,
        typical_pay_days_json TEXT NOT NULL,
        preferred_emergency_reserve_cents INTEGER,
        preferred_reserve_currency TEXT,
        has_external_accounts INTEGER,
        external_income_min_cents INTEGER,
        external_income_max_cents INTEGER,
        external_expense_cents INTEGER,
        family_obligations_note TEXT,
        preferences_json TEXT NOT NULL,
        source TEXT NOT NULL,
        confirmation_status TEXT NOT NULL,
        uncertainty_level TEXT NOT NULL,
        updated_at_iso TEXT NOT NULL,
        valid_until_iso TEXT NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS financial_cashflow_items (
        item_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        item_type TEXT NOT NULL,
        label TEXT NOT NULL,
        normalized_key TEXT NOT NULL,
        amount_decimal TEXT NOT NULL,
        currency TEXT NOT NULL,
        amount_usd_cents INTEGER NOT NULL,
        range_min_usd_cents INTEGER,
        range_max_usd_cents INTEGER,
        cadence TEXT NOT NULL,
        next_date_iso TEXT,
        remaining_installments INTEGER,
        is_external_to_belo INTEGER NOT NULL,
        status TEXT NOT NULL,
        source TEXT NOT NULL,
        confirmation_status TEXT NOT NULL,
        uncertainty_level TEXT NOT NULL,
        updated_at_iso TEXT NOT NULL,
        valid_until_iso TEXT NOT NULL,
        is_confirmed_none INTEGER
      )
    `);
    this.ensureColumn("financial_cashflow_items", "is_confirmed_none INTEGER");

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS belo_tx_analytics_cache (
        account_id TEXT PRIMARY KEY,
        summary_json TEXT NOT NULL,
        computed_at_iso TEXT NOT NULL,
        expires_at_iso TEXT NOT NULL
      )
    `);
  }

  nextSnapshotVersion(accountId: string): number {
    const rows = this.sql
      .exec<{ max_ver: number | null }>(
        "SELECT MAX(snapshot_version) AS max_ver FROM proposals WHERE account_id = ?",
        accountId
      )
      .toArray();
    const current = rows[0]?.max_ver ?? 0;
    return Number(current) + 1;
  }

  saveProposal(p: StoredImmutableProposal): void {
    this.sql.exec(
      `INSERT OR REPLACE INTO proposals (
        proposal_id, account_id, snapshot_version, kind, belo_tx_id,
        amount_usd_cents, source_currency, source_amount_decimal,
        target_currency, target_amount_decimal, debits_json,
        fee_decimal, exchange_rate, recipient_label, recipient_address,
        recipient_rail, reason, lifecycle_state, status,
        approval_mode, approval_url, approval_expires_at,
        reference_id, block_reason, created_at_iso, expires_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      p.proposalId,
      p.accountId,
      p.snapshotVersion,
      p.kind,
      p.beloTransactionId,
      p.amountUsdCents,
      p.sourceCurrency,
      p.sourceAmountDecimal,
      p.targetCurrency ?? null,
      p.targetAmountDecimal ?? null,
      JSON.stringify(p.debits),
      p.feeDecimal ?? null,
      p.exchangeRate ?? null,
      p.recipientLabel ?? null,
      p.recipientAddress ?? null,
      p.recipientRail ?? null,
      p.reason,
      p.lifecycleState,
      p.status,
      p.approvalMode ?? null,
      p.approvalUrl ?? null,
      p.approvalExpiresAt ?? null,
      p.referenceId ?? null,
      p.blockReason ?? null,
      p.createdAtIso,
      p.expiresAtIso
    );
  }

  getProposal(proposalId: string): StoredImmutableProposal | null {
    const rows = this.sql
      .exec<ProposalRow>(
        "SELECT * FROM proposals WHERE proposal_id = ? LIMIT 1",
        proposalId
      )
      .toArray();
    if (rows.length === 0) return null;
    return rowToProposal(rows[0]);
  }

  getProposalByBeloTxId(beloTxId: string): StoredImmutableProposal | null {
    const rows = this.sql
      .exec<ProposalRow>(
        "SELECT * FROM proposals WHERE belo_tx_id = ? ORDER BY created_at_iso DESC LIMIT 1",
        beloTxId
      )
      .toArray();
    if (rows.length === 0) return null;
    return rowToProposal(rows[0]);
  }

  getLatestActiveProposal(accountId: string): StoredImmutableProposal | null {
    const rows = this.sql
      .exec<ProposalRow>(
        `SELECT * FROM proposals
         WHERE account_id = ?
           AND status IN ('pendingApproval', 'awaiting_2fa', 'blocked', 'uncertain')
         ORDER BY snapshot_version DESC LIMIT 1`,
        accountId
      )
      .toArray();
    if (rows.length === 0) return null;
    return rowToProposal(rows[0]);
  }

  cancelActiveProposal(accountId: string): StoredImmutableProposal | null {
    const active = this.getLatestActiveProposal(accountId);
    if (!active) return null;
    const cancelled: StoredImmutableProposal = {
      ...active,
      status: "rejected",
      lifecycleState: "REJECTED",
    };
    this.saveProposal(cancelled);
    this.appendAudit(
      accountId,
      "proposal_cancelled",
      "Cotización cancelada a pedido del usuario; no se movió dinero.",
      active.proposalId
    );
    return cancelled;
  }

  getActiveReservationsCents(
    accountId: string,
    excludeProposalId?: string
  ): number {
    const rows = this.sql
      .exec<{ proposal_id: string; amount_usd_cents: number }>(
        `SELECT proposal_id, amount_usd_cents FROM proposals
         WHERE account_id = ?
           AND lifecycle_state IN ('SUBMITTING_TO_BELO', 'AWAITING_2FA', 'VERIFYING', 'PENDING', 'UNCERTAIN')`,
        accountId
      )
      .toArray();

    return rows
      .filter((r) => r.proposal_id !== excludeProposalId)
      .reduce((sum, r) => sum + Number(r.amount_usd_cents), 0);
  }

  getIdempotentResponse<T>(
    idempotencyKey: string,
    accountId: string
  ): T | null {
    const rows = this.sql
      .exec<{ response_json: string }>(
        "SELECT response_json FROM idempotency_records WHERE idempotency_key = ? AND account_id = ? LIMIT 1",
        idempotencyKey,
        accountId
      )
      .toArray();
    if (rows.length === 0) return null;
    return JSON.parse(rows[0].response_json) as T;
  }

  saveIdempotentResponse(
    idempotencyKey: string,
    accountId: string,
    proposalId: string,
    response: unknown
  ): void {
    this.sql.exec(
      `INSERT OR REPLACE INTO idempotency_records
       (idempotency_key, account_id, proposal_id, response_json, created_at_iso)
       VALUES (?, ?, ?, ?, ?)`,
      idempotencyKey,
      accountId,
      proposalId,
      JSON.stringify(response),
      new Date().toISOString()
    );
  }

  getAiBudget(maxLimitUsd: string): AiBudgetSnapshot {
    const rows = this.sql
      .exec<{ spent_usd: string }>(
        "SELECT spent_usd FROM ai_budget_ledger WHERE id = 1"
      )
      .toArray();
    const spentUsd = rows[0]?.spent_usd ?? "0";
    const remainingUsd =
      compareDecimalStrings(maxLimitUsd, spentUsd) > 0
        ? subDecimalStrings(maxLimitUsd, spentUsd, 6)
        : "0";
    return {
      spentUsd,
      limitUsd: maxLimitUsd,
      remainingUsd,
    };
  }

  recordAiSpend(
    costUsd: string,
    promptTokens: number,
    completionTokens: number
  ): string {
    const rows = this.sql
      .exec<{
        spent_usd: string;
        prompt_tokens: number;
        completion_tokens: number;
      }>("SELECT spent_usd, prompt_tokens, completion_tokens FROM ai_budget_ledger WHERE id = 1")
      .toArray();

    const prevSpent = rows[0]?.spent_usd ?? "0";
    const nextSpent = addDecimalStrings(prevSpent, costUsd, 8);
    const nextPrompt = Number(rows[0]?.prompt_tokens ?? 0) + promptTokens;
    const nextCompletion =
      Number(rows[0]?.completion_tokens ?? 0) + completionTokens;

    this.sql.exec(
      `INSERT OR REPLACE INTO ai_budget_ledger
       (id, spent_usd, prompt_tokens, completion_tokens, updated_at_iso)
       VALUES (1, ?, ?, ?, ?)`,
      nextSpent,
      nextPrompt,
      nextCompletion,
      new Date().toISOString()
    );
    return nextSpent;
  }

  getCachedPixRecipient(pixKey: string): string | null {
    const normalized = pixKey.trim().toLowerCase();
    const rows = this.sql
      .exec<{ recipient_name: string }>(
        "SELECT recipient_name FROM pix_recipient_cache WHERE pix_key = ? LIMIT 1",
        normalized
      )
      .toArray();
    return rows[0]?.recipient_name ?? null;
  }

  cachePixRecipient(pixKey: string, recipientName: string): void {
    const normalized = pixKey.trim().toLowerCase();
    this.sql.exec(
      `INSERT OR REPLACE INTO pix_recipient_cache (pix_key, recipient_name, cached_at_iso)
       VALUES (?, ?, ?)`,
      normalized,
      recipientName,
      new Date().toISOString()
    );
  }

  getFlag(key: string): string | null {
    const rows = this.sql
      .exec<{ flag_value: string }>(
        "SELECT flag_value FROM account_flags WHERE flag_key = ? LIMIT 1",
        key
      )
      .toArray();
    return rows[0]?.flag_value ?? null;
  }

  setFlag(key: string, value: string): void {
    this.sql.exec(
      `INSERT OR REPLACE INTO account_flags (flag_key, flag_value, updated_at_iso)
       VALUES (?, ?, ?)`,
      key,
      value,
      new Date().toISOString()
    );
  }

  getStoredGoals(): Goal[] {
    const rawList = this.getFlag("active_goals_list_json");
    if (rawList) {
      try {
        const parsed = JSON.parse(rawList);
        if (Array.isArray(parsed)) return parsed as Goal[];
      } catch {
        // Fallback below
      }
    }
    const legacySingle = this.getFlag("active_goal_json");
    if (legacySingle) {
      try {
        const g = JSON.parse(legacySingle) as Goal;
        if (g && g.id) return [g];
      } catch {
        return [];
      }
    }
    return [];
  }

  saveStoredGoals(goals: Goal[]): void {
    this.setFlag("active_goals_list_json", JSON.stringify(goals));
    const activeFirst = goals.find((g) => g.searchState !== "archived") ?? goals[0];
    if (activeFirst) {
      this.setFlag("active_goal_json", JSON.stringify(activeFirst));
    } else {
      this.setFlag("active_goal_json", "");
    }
  }

  getStoredCommitments(): Commitment[] {
    const raw = this.getFlag("active_commitments_list_json");
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as Commitment[]) : [];
    } catch {
      return [];
    }
  }

  saveStoredCommitments(commitments: Commitment[]): void {
    this.setFlag("active_commitments_list_json", JSON.stringify(commitments));
  }

  getStoredIncomes(): ExpectedIncome[] {
    const raw = this.getFlag("active_incomes_list_json");
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ExpectedIncome[]) : [];
    } catch {
      return [];
    }
  }

  saveStoredIncomes(incomes: ExpectedIncome[]): void {
    this.setFlag("active_incomes_list_json", JSON.stringify(incomes));
  }

  getStoredUserName(): string | null {
    const raw = this.getFlag("user_preferred_name")?.trim();
    return raw ? raw : null;
  }

  saveStoredUserName(name: string): string {
    const cleaned = name.trim().slice(0, 40);
    this.setFlag("user_preferred_name", cleaned);
    return cleaned;
  }

  getGateLastAsked(): { topic: string; atIso: string } | null {
    const raw = this.getFlag("gate_last_asked_json");
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { topic?: string; atIso?: string };
      if (
        parsed &&
        typeof parsed.topic === "string" &&
        typeof parsed.atIso === "string"
      ) {
        return { topic: parsed.topic, atIso: parsed.atIso };
      }
    } catch {
      // fall through
    }
    return null;
  }

  recordGateAsked(topic: string): void {
    this.setFlag(
      "gate_last_asked_json",
      JSON.stringify({ topic, atIso: new Date().toISOString() })
    );
  }

  getDeclinedGateTopics(): string[] {
    const raw = this.getFlag("gate_declined_topics_json");
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }

  addDeclinedGateTopic(topic: string): void {
    const current = this.getDeclinedGateTopics();
    if (current.includes(topic)) return;
    this.setFlag(
      "gate_declined_topics_json",
      JSON.stringify([...current, topic])
    );
  }

  getDismissedReconciliationIds(): Set<string> {
    const raw = this.getFlag("dismissed_reconciliation_ids_json");
    if (!raw) return new Set();
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  }

  dismissReconciliationId(matchId: string): void {
    const current = this.getDismissedReconciliationIds();
    current.add(matchId);
    this.setFlag(
      "dismissed_reconciliation_ids_json",
      JSON.stringify(Array.from(current).slice(-100))
    );
  }

  getCachedOfferSearch<T>(
    cacheKey: string,
    maxAgeMs = 6 * 60 * 60 * 1000
  ): T | null {
    const rows = this.sql
      .exec<{ response_json: string; cached_at_iso: string }>(
        "SELECT response_json, cached_at_iso FROM offer_search_cache WHERE cache_key = ? LIMIT 1",
        cacheKey
      )
      .toArray();
    if (rows.length === 0) return null;
    const ageMs = Date.now() - new Date(rows[0].cached_at_iso).getTime();
    if (Number.isNaN(ageMs) || ageMs > maxAgeMs) return null;
    try {
      return JSON.parse(rows[0].response_json) as T;
    } catch {
      return null;
    }
  }

  setCachedOfferSearch(cacheKey: string, value: unknown): void {
    this.sql.exec(
      `INSERT OR REPLACE INTO offer_search_cache (cache_key, response_json, cached_at_iso)
       VALUES (?, ?, ?)`,
      cacheKey,
      JSON.stringify(value),
      new Date().toISOString()
    );
  }

  appendAudit(
    accountId: string,
    eventType: string,
    summary: string,
    proposalId?: string
  ): void {
    this.sql.exec(
      `INSERT INTO audit_events (event_id, account_id, event_type, proposal_id, summary, created_at_iso)
       VALUES (?, ?, ?, ?, ?, ?)`,
      crypto.randomUUID(),
      accountId,
      eventType,
      proposalId ?? null,
      summary,
      new Date().toISOString()
    );
  }

  getFinancialProfile(
    accountId: string,
    nowMs = Date.now()
  ): FinancialProfileRecord | null {
    const rows = this.sql
      .exec<FinancialProfileRow>(
        "SELECT * FROM financial_profile WHERE account_id = ? LIMIT 1",
        accountId
      )
      .toArray();
    if (rows.length === 0) return null;
    return rowToFinancialProfile(rows[0], nowMs);
  }

  upsertFinancialProfile(
    accountId: string,
    patch: Partial<Omit<FinancialProfileRecord, "accountId" | "isStale">>,
    nowMs = Date.now()
  ): FinancialProfileRecord {
    const current = this.getFinancialProfile(accountId, nowMs);
    const nowIso = patch.updatedAtIso ?? new Date(nowMs).toISOString();

    const nextModality: WorkModality =
      patch.workModality ?? current?.workModality ?? "unknown";
    const nextStability: IncomeStability =
      patch.incomeStability ??
      current?.incomeStability ??
      (nextModality === "fixed_salary"
        ? "stable"
        : nextModality === "freelance"
          ? "variable"
          : nextModality === "mixed"
            ? "moderate"
            : "unknown");
    const nextFrequency: PayFrequency =
      patch.payFrequency ??
      current?.payFrequency ??
      (nextModality === "fixed_salary"
        ? "monthly"
        : nextModality === "freelance"
          ? "per_project"
          : "unknown");
    const nextSource: FinancialDataSource =
      patch.source ?? current?.source ?? "user_declared";
    const nextConfirmation: FinancialConfirmationStatus =
      patch.confirmationStatus ??
      current?.confirmationStatus ??
      (nextSource === "inferred" ? "pending_confirmation" : "confirmed");
    const nextUncertainty: FinancialUncertaintyLevel =
      patch.uncertaintyLevel ??
      (nextSource === "inferred"
        ? "medium"
        : nextStability === "variable"
          ? "medium"
          : "low");

    const ttlDays =
      nextSource === "inferred" || nextConfirmation === "pending_confirmation"
        ? 14
        : nextStability === "variable" || nextModality === "freelance"
          ? 35
          : 90;
    const validUntilIso =
      patch.validUntilIso ??
      new Date(nowMs + ttlDays * 86_400_000).toISOString();

    const cleanOccupation =
      patch.occupation !== undefined
        ? patch.occupation
          ? sanitizeFinancialFreeText(patch.occupation, 80)
          : null
        : current?.occupation ?? null;
    const cleanFamilyNote =
      patch.familyObligationsNote !== undefined
        ? patch.familyObligationsNote
          ? sanitizeFinancialFreeText(patch.familyObligationsNote, 140)
          : null
        : current?.familyObligationsNote ?? null;

    const merged: FinancialProfileRecord = {
      accountId,
      occupation: cleanOccupation,
      workModality: nextModality,
      incomeStability: nextStability,
      payFrequency: nextFrequency,
      typicalPayDays:
        patch.typicalPayDays ?? current?.typicalPayDays ?? [],
      preferredEmergencyReserveCents:
        patch.preferredEmergencyReserveCents !== undefined
          ? patch.preferredEmergencyReserveCents
          : current?.preferredEmergencyReserveCents ?? null,
      preferredReserveCurrency:
        patch.preferredReserveCurrency !== undefined
          ? patch.preferredReserveCurrency
          : current?.preferredReserveCurrency ?? null,
      hasExternalAccounts:
        patch.hasExternalAccounts !== undefined
          ? patch.hasExternalAccounts
          : current?.hasExternalAccounts ?? null,
      externalMonthlyIncomeMinCents:
        patch.externalMonthlyIncomeMinCents !== undefined
          ? patch.externalMonthlyIncomeMinCents
          : current?.externalMonthlyIncomeMinCents ?? null,
      externalMonthlyIncomeMaxCents:
        patch.externalMonthlyIncomeMaxCents !== undefined
          ? patch.externalMonthlyIncomeMaxCents
          : current?.externalMonthlyIncomeMaxCents ?? null,
      externalMonthlyExpenseCents:
        patch.externalMonthlyExpenseCents !== undefined
          ? patch.externalMonthlyExpenseCents
          : current?.externalMonthlyExpenseCents ?? null,
      familyObligationsNote: cleanFamilyNote,
      preferencesJson:
        patch.preferencesJson ?? current?.preferencesJson ?? {},
      source: nextSource,
      confirmationStatus: nextConfirmation,
      uncertaintyLevel: nextUncertainty,
      updatedAtIso: nowIso,
      validUntilIso,
      isStale: isValidityExpired(validUntilIso, nowMs),
    };

    this.sql.exec(
      `INSERT OR REPLACE INTO financial_profile (
        account_id, occupation, work_modality, income_stability, pay_frequency,
        typical_pay_days_json, preferred_emergency_reserve_cents, preferred_reserve_currency,
        has_external_accounts, external_income_min_cents, external_income_max_cents,
        external_expense_cents, family_obligations_note, preferences_json,
        source, confirmation_status, uncertainty_level, updated_at_iso, valid_until_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      merged.accountId,
      merged.occupation ?? null,
      merged.workModality,
      merged.incomeStability,
      merged.payFrequency,
      JSON.stringify(merged.typicalPayDays),
      merged.preferredEmergencyReserveCents ?? null,
      merged.preferredReserveCurrency ?? null,
      merged.hasExternalAccounts === null ||
        merged.hasExternalAccounts === undefined
        ? null
        : merged.hasExternalAccounts
          ? 1
          : 0,
      merged.externalMonthlyIncomeMinCents ?? null,
      merged.externalMonthlyIncomeMaxCents ?? null,
      merged.externalMonthlyExpenseCents ?? null,
      merged.familyObligationsNote ?? null,
      JSON.stringify(merged.preferencesJson ?? {}),
      merged.source,
      merged.confirmationStatus,
      merged.uncertaintyLevel,
      merged.updatedAtIso,
      merged.validUntilIso
    );

    return merged;
  }

  listFinancialCashflowItems(
    accountId: string,
    options: { includeInactive?: boolean; nowMs?: number } = {}
  ): FinancialCashflowItem[] {
    const nowMs = options.nowMs ?? Date.now();
    const rows = this.sql
      .exec<FinancialCashflowRow>(
        "SELECT * FROM financial_cashflow_items WHERE account_id = ? ORDER BY updated_at_iso DESC",
        accountId
      )
      .toArray();
    return rows
      .map((r) => rowToFinancialCashflowItem(r, nowMs))
      .filter((item) =>
        options.includeInactive ? true : item.status === "active"
      );
  }

  upsertFinancialCashflowItem(
    accountId: string,
    input: {
      itemId?: string;
      itemType: FinancialCashflowItemType;
      label: string;
      amountDecimal: string;
      currency: string;
      amountUsdCents: number;
      rangeMinUsdCents?: number | null;
      rangeMaxUsdCents?: number | null;
      cadence?: FinancialCadence;
      nextDateIso?: string | null;
      remainingInstallments?: number | null;
      isExternalToBelo?: boolean;
      status?: FinancialCashflowItem["status"];
      source?: FinancialDataSource;
      confirmationStatus?: FinancialConfirmationStatus;
      uncertaintyLevel?: FinancialUncertaintyLevel;
      updatedAtIso?: string;
      validUntilIso?: string;
      replacePrimaryIncome?: boolean;
      confirmedNone?: boolean;
    },
    nowMs = Date.now()
  ): FinancialCashflowItem {
    const cleanLabel = sanitizeFinancialFreeText(input.label, 90) || "Concepto financiero";
    const normKey = normalizeCashflowItemKey(cleanLabel);
    const existingAll = this.listFinancialCashflowItems(accountId, {
      includeInactive: true,
      nowMs,
    });

    // Smart deduplication & correction:
    // 1. Exact itemId match
    // 2. Same normalized label + compatible category (e.g. correcting salary or rent amount)
    // 3. Explicit primary salary replacement (e.g. user corrects "Ahora mi sueldo es US$ 1.400")
    const isPrimarySalaryLabel =
      (input.itemType === "income_fixed" || input.itemType === "income_variable") &&
      (input.replacePrimaryIncome === true ||
        /^(salario|sueldo|ingreso\s+principal|ingreso\s+mensual|cobro\s+mensual|trabajo)$/i.test(
          cleanLabel.trim()
        ));

    const matchedExisting = existingAll.find((e) => {
      if (input.itemId && e.itemId === input.itemId) return true;
      if (
        e.status === "active" &&
        normalizeCashflowItemKey(e.label) === normKey &&
        isSameCashflowDirection(e.itemType, input.itemType)
      ) {
        return true;
      }
      if (
        isPrimarySalaryLabel &&
        e.status === "active" &&
        (e.itemType === "income_fixed" || e.itemType === "income_variable") &&
        /salario|sueldo|ingreso\s+(principal|mensual|fijo)|trabajo/i.test(e.label)
      ) {
        return true;
      }
      return false;
    });

    const itemId =
      matchedExisting?.itemId ??
      input.itemId ??
      `fci-${crypto.randomUUID().slice(0, 12)}`;
    const source: FinancialDataSource =
      input.source ?? "user_declared";
    const confirmationStatus: FinancialConfirmationStatus =
      input.confirmationStatus ??
      (source === "inferred" ? "pending_confirmation" : "confirmed");
    const hasRange =
      typeof input.rangeMinUsdCents === "number" &&
      typeof input.rangeMaxUsdCents === "number" &&
      input.rangeMaxUsdCents > input.rangeMinUsdCents;
    const uncertaintyLevel: FinancialUncertaintyLevel =
      input.uncertaintyLevel ??
      (source === "inferred"
        ? "medium"
        : hasRange || input.itemType === "income_variable" || input.itemType === "expense_variable"
          ? "medium"
          : "low");

    const ttlDays =
      source === "inferred" || confirmationStatus === "pending_confirmation"
        ? 14
        : input.itemType === "income_fixed" ||
            input.itemType === "expense_essential" ||
            input.itemType === "family_obligation"
          ? 90
          : 35;

    const updatedAtIso = input.updatedAtIso ?? new Date(nowMs).toISOString();
    const validUntilIso =
      input.validUntilIso ??
      new Date(nowMs + ttlDays * 86_400_000).toISOString();

    const record: FinancialCashflowItem = {
      itemId,
      accountId,
      itemType: input.itemType,
      label: cleanLabel,
      amountDecimal: input.amountDecimal,
      currency: input.currency.trim() || "USD",
      amountUsdCents: Math.max(0, Math.round(input.amountUsdCents)),
      rangeMinUsdCents: input.rangeMinUsdCents ?? null,
      rangeMaxUsdCents: input.rangeMaxUsdCents ?? null,
      cadence: input.cadence ?? "monthly",
      nextDateIso: input.nextDateIso ?? matchedExisting?.nextDateIso ?? null,
      remainingInstallments:
        input.remainingInstallments ??
        matchedExisting?.remainingInstallments ??
        null,
      isExternalToBelo:
        input.isExternalToBelo ?? matchedExisting?.isExternalToBelo ?? false,
      status: input.status ?? "active",
      source,
      confirmationStatus,
      uncertaintyLevel,
      updatedAtIso,
      validUntilIso,
      isStale: isValidityExpired(validUntilIso, nowMs),
      confirmedNone: input.confirmedNone ?? matchedExisting?.confirmedNone ?? false,
    };

    this.sql.exec(
      `INSERT OR REPLACE INTO financial_cashflow_items (
        item_id, account_id, item_type, label, normalized_key,
        amount_decimal, currency, amount_usd_cents, range_min_usd_cents, range_max_usd_cents,
        cadence, next_date_iso, remaining_installments, is_external_to_belo,
        status, source, confirmation_status, uncertainty_level, updated_at_iso, valid_until_iso, is_confirmed_none
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.itemId,
      record.accountId,
      record.itemType,
      record.label,
      normKey,
      record.amountDecimal,
      record.currency,
      record.amountUsdCents,
      record.rangeMinUsdCents ?? null,
      record.rangeMaxUsdCents ?? null,
      record.cadence,
      record.nextDateIso ?? null,
      record.remainingInstallments ?? null,
      record.isExternalToBelo ? 1 : 0,
      record.status,
      record.source,
      record.confirmationStatus,
      record.uncertaintyLevel,
      record.updatedAtIso,
      record.validUntilIso,
      record.confirmedNone ? 1 : 0
    );

    return record;
  }

  removeFinancialCashflowItem(
    accountId: string,
    itemIdOrLabel: string
  ): boolean {
    const targetNorm = normalizeCashflowItemKey(itemIdOrLabel);
    const items = this.listFinancialCashflowItems(accountId, {
      includeInactive: true,
    });
    const found = items.find(
      (i) =>
        i.itemId === itemIdOrLabel ||
        normalizeCashflowItemKey(i.label) === targetNorm
    );
    if (!found) return false;
    this.sql.exec(
      "DELETE FROM financial_cashflow_items WHERE account_id = ? AND item_id = ?",
      accountId,
      found.itemId
    );
    return true;
  }

  clearFinancialProfileAndMemory(accountId: string): void {
    this.sql.exec(
      "DELETE FROM financial_profile WHERE account_id = ?",
      accountId
    );
    this.sql.exec(
      "DELETE FROM financial_cashflow_items WHERE account_id = ?",
      accountId
    );
    this.sql.exec(
      "DELETE FROM belo_tx_analytics_cache WHERE account_id = ?",
      accountId
    );
    this.setFlag(`agent_mem_${accountId}`, "");
    const goals = this.getStoredGoals();
    for (const g of goals) {
      this.setFlag(`agent_mem_${accountId}_goal_${g.id}`, "");
    }
    // Also clear the Financial Context Gate collection state so a reset is
    // fully clean: declined topics and the last asked question.
    this.setFlag("gate_last_asked_json", "");
    this.setFlag("gate_declined_topics_json", "");
    this.appendAudit(
      accountId,
      "financial_profile_cleared",
      "Perfil financiero, memoria conversacional y estado de recopilación eliminados a solicitud del usuario."
    );
  }

  getCachedBeloTxAnalytics(
    accountId: string,
    nowMs = Date.now()
  ): BeloTransactionAnalyticsSummary | null {
    const rows = this.sql
      .exec<{ summary_json: string; expires_at_iso: string }>(
        "SELECT summary_json, expires_at_iso FROM belo_tx_analytics_cache WHERE account_id = ? LIMIT 1",
        accountId
      )
      .toArray();
    if (rows.length === 0) return null;
    if (isValidityExpired(rows[0].expires_at_iso, nowMs)) return null;
    try {
      return JSON.parse(rows[0].summary_json) as BeloTransactionAnalyticsSummary;
    } catch {
      return null;
    }
  }

  setCachedBeloTxAnalytics(
    accountId: string,
    summary: BeloTransactionAnalyticsSummary,
    ttlMs = 15 * 60 * 1000,
    nowMs = Date.now()
  ): void {
    const computedAtIso = summary.computedAtIso || new Date(nowMs).toISOString();
    const expiresAtIso = new Date(nowMs + ttlMs).toISOString();
    this.sql.exec(
      `INSERT OR REPLACE INTO belo_tx_analytics_cache
       (account_id, summary_json, computed_at_iso, expires_at_iso)
       VALUES (?, ?, ?, ?)`,
      accountId,
      JSON.stringify(summary),
      computedAtIso,
      expiresAtIso
    );
  }

  invalidateBeloTxAnalytics(accountId: string): void {
    this.sql.exec(
      "DELETE FROM belo_tx_analytics_cache WHERE account_id = ?",
      accountId
    );
  }
}

interface FinancialProfileRow {
  account_id: string;
  occupation: string | null;
  work_modality: WorkModality;
  income_stability: IncomeStability;
  pay_frequency: PayFrequency;
  typical_pay_days_json: string;
  preferred_emergency_reserve_cents: number | null;
  preferred_reserve_currency: string | null;
  has_external_accounts: number | null;
  external_income_min_cents: number | null;
  external_income_max_cents: number | null;
  external_expense_cents: number | null;
  family_obligations_note: string | null;
  preferences_json: string;
  source: FinancialDataSource;
  confirmation_status: FinancialConfirmationStatus;
  uncertainty_level: FinancialUncertaintyLevel;
  updated_at_iso: string;
  valid_until_iso: string;
}

interface FinancialCashflowRow {
  item_id: string;
  account_id: string;
  item_type: FinancialCashflowItemType;
  label: string;
  normalized_key: string;
  amount_decimal: string;
  currency: string;
  amount_usd_cents: number;
  range_min_usd_cents: number | null;
  range_max_usd_cents: number | null;
  cadence: FinancialCadence;
  next_date_iso: string | null;
  remaining_installments: number | null;
  is_external_to_belo: number;
  status: FinancialCashflowItem["status"];
  source: FinancialDataSource;
  confirmation_status: FinancialConfirmationStatus;
  uncertainty_level: FinancialUncertaintyLevel;
  updated_at_iso: string;
  valid_until_iso: string;
  is_confirmed_none: number;
}

function isValidityExpired(validUntilIso: string, nowMs = Date.now()): boolean {
  const parsed = Date.parse(validUntilIso);
  if (Number.isNaN(parsed)) return true;
  return nowMs > parsed;
}

const SENSITIVE_CREDENTIAL_PATTERN =
  /\b(?:password|contrase[ñn]a|clave|pin|cvv|cvc|otp|2fa|seed|mnemonic|frase\s+semilla|private\s*key)\b\s*[:=]?\s*\S+/gi;
const CARD_OR_LONG_SECRET_DIGITS = /\b(?:\d[ -]*?){13,22}\b/g;

export function sanitizeFinancialFreeText(
  raw: string,
  maxLength = 120
): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(SENSITIVE_CREDENTIAL_PATTERN, "[DATO_SENSIBLE_OMITIDO]")
    .replace(CARD_OR_LONG_SECRET_DIGITS, "[NUMERO_OMITIDO]")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLength);
}

function normalizeCashflowItemKey(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function isSameCashflowDirection(
  a: FinancialCashflowItemType,
  b: FinancialCashflowItemType
): boolean {
  const aIncome = a === "income_fixed" || a === "income_variable";
  const bIncome = b === "income_fixed" || b === "income_variable";
  return aIncome === bIncome;
}

function rowToFinancialProfile(
  row: FinancialProfileRow,
  nowMs: number
): FinancialProfileRecord {
  let payDays: number[] = [];
  let prefs: Record<string, unknown> = {};
  try {
    const p = JSON.parse(row.typical_pay_days_json);
    if (Array.isArray(p)) {
      payDays = p.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 31);
    }
  } catch {}
  try {
    const pr = JSON.parse(row.preferences_json);
    if (pr && typeof pr === "object" && !Array.isArray(pr)) {
      prefs = pr as Record<string, unknown>;
    }
  } catch {}

  return {
    accountId: row.account_id,
    occupation: row.occupation,
    workModality: row.work_modality,
    incomeStability: row.income_stability,
    payFrequency: row.pay_frequency,
    typicalPayDays: payDays,
    preferredEmergencyReserveCents:
      row.preferred_emergency_reserve_cents !== null
        ? Number(row.preferred_emergency_reserve_cents)
        : null,
    preferredReserveCurrency: row.preferred_reserve_currency,
    hasExternalAccounts:
      row.has_external_accounts === null || row.has_external_accounts === undefined
        ? null
        : Number(row.has_external_accounts) === 1,
    externalMonthlyIncomeMinCents:
      row.external_income_min_cents !== null
        ? Number(row.external_income_min_cents)
        : null,
    externalMonthlyIncomeMaxCents:
      row.external_income_max_cents !== null
        ? Number(row.external_income_max_cents)
        : null,
    externalMonthlyExpenseCents:
      row.external_expense_cents !== null
        ? Number(row.external_expense_cents)
        : null,
    familyObligationsNote: row.family_obligations_note,
    preferencesJson: prefs,
    source: row.source,
    confirmationStatus: row.confirmation_status,
    uncertaintyLevel: row.uncertainty_level,
    updatedAtIso: row.updated_at_iso,
    validUntilIso: row.valid_until_iso,
    isStale: isValidityExpired(row.valid_until_iso, nowMs),
  };
}

function rowToFinancialCashflowItem(
  row: FinancialCashflowRow,
  nowMs: number
): FinancialCashflowItem {
  return {
    itemId: row.item_id,
    accountId: row.account_id,
    itemType: row.item_type,
    label: row.label,
    amountDecimal: row.amount_decimal,
    currency: row.currency,
    amountUsdCents: Number(row.amount_usd_cents),
    rangeMinUsdCents:
      row.range_min_usd_cents !== null ? Number(row.range_min_usd_cents) : null,
    rangeMaxUsdCents:
      row.range_max_usd_cents !== null ? Number(row.range_max_usd_cents) : null,
    cadence: row.cadence,
    nextDateIso: row.next_date_iso,
    remainingInstallments:
      row.remaining_installments !== null
        ? Number(row.remaining_installments)
        : null,
    isExternalToBelo: Number(row.is_external_to_belo) === 1,
    status: row.status,
    source: row.source,
    confirmationStatus: row.confirmation_status,
    uncertaintyLevel: row.uncertainty_level,
    updatedAtIso: row.updated_at_iso,
    validUntilIso: row.valid_until_iso,
    isStale: isValidityExpired(row.valid_until_iso, nowMs),
    confirmedNone: Number(row.is_confirmed_none) === 1,
  };
}
